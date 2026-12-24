import { Prisma } from '@prisma/client'
import { format } from 'date-fns'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { escapeHtml } from '@/lib/access'
import { notifyAdmins, resolveAdminEmail } from '@/lib/admin-notifications'
import { BookingRulesService } from '@/lib/booking-rules'
import { sendEmail, emailTemplates } from '@/lib/email'
import { integrationOrchestrator } from '@/lib/integration-orchestrator'
import { PricingEngine } from '@/lib/pricing-engine'

export const caseInfoSchema = z.object({
    caseName: z.string().max(300).optional(),
    participantNames: z.string().max(5000).optional(),
    keyTerms: z.string().max(5000).optional(),
    exhibitNotes: z.string().max(5000).optional(),
})

export const bookingDetailsSchema = z.object({
    serviceId: z.string().min(1),
    jurisdiction: z.string().optional(),
    state: z.string().optional(),
    bookingDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date'),
    bookingTime: z.string().min(1),
    location: z.string().optional(),
    venue: z.string().optional(),
    appearanceType: z.enum(['REMOTE', 'IN_PERSON']),
    turnaroundTime: z.string().optional(),
    specialRequirements: z.string().optional(),
    hasRough: z.boolean().optional(),
    hasRealtime: z.boolean().optional(),
    hasCart: z.boolean().optional(),
    hasVideographer: z.boolean().optional(),
    hasInterpreter: z.boolean().optional(),
    hasExpert: z.boolean().optional(),
}).merge(caseInfoSchema)

export type BookingDetails = z.infer<typeof bookingDetailsSchema>

/** A problem the caller should show to the user, with the HTTP status to use. */
export class BookingError extends Error {
    constructor(message: string, public status = 400, public reason?: string | null) {
        super(message)
    }
}

/** Next number after the highest one in use (a plain count repeats numbers after a delete). */
async function nextBookingNumber(offset: number) {
    const [count, latest] = await Promise.all([
        prisma.booking.count(),
        prisma.booking.findFirst({
            where: { bookingNumber: { startsWith: 'BK0' } },
            orderBy: { bookingNumber: 'desc' },
            select: { bookingNumber: true },
        }),
    ])
    const highest = Number(latest?.bookingNumber.match(/^BK(\d+)$/)?.[1] || 0)
    return `BK${String(Math.max(count, highest) + 1 + offset).padStart(6, '0')}`
}

/**
 * The one path that creates a booking: client portal, admin entry, and inquiries that
 * arrived by website, phone or email all come through here.
 */
export async function createBooking(
    data: BookingDetails,
    options: { contactId: string; userId: string; notifyAdmin: boolean }
) {
    const { contactId } = options

    const contact = await prisma.contact.findUnique({ where: { id: contactId } })
    if (!contact) throw new BookingError('Client record not found', 404)
    if (contact.isBlacklisted) {
        throw new BookingError(
            'Security Alert: This account has been flagged for administrative review. New booking clearance denied.',
            403,
            contact.blacklistReason
        )
    }

    const service = await prisma.service.findUnique({ where: { id: data.serviceId } })
    if (!service) throw new BookingError('Invalid service selected')

    let creator = await prisma.user.findUnique({ where: { id: options.userId }, select: { id: true } })
    if (!creator) {
        creator = await prisma.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } })
    }
    if (!creator) throw new BookingError('Invalid user identity')

    let rates
    try {
        rates = await PricingEngine.getApplicableRates(contactId, data.serviceId)
    } catch (rateError: any) {
        console.error('PricingEngine error:', rateError)
        throw new BookingError(rateError.message || 'Could not resolve pricing for this service.')
    }

    const bookingDate = new Date(data.bookingDate)
    const fields = {
        contactId,
        serviceId: data.serviceId,
        userId: creator.id,
        proceedingType: service.serviceName,
        jurisdiction: data.jurisdiction,
        state: data.state,
        bookingDate,
        bookingTime: data.bookingTime,
        location: data.location,
        venue: data.venue,
        appearanceType: data.appearanceType,
        turnaroundTime: data.turnaroundTime,
        specialRequirements: data.specialRequirements,
        caseName: data.caseName || null,
        participantNames: data.participantNames || null,
        keyTerms: data.keyTerms || null,
        exhibitNotes: data.exhibitNotes || null,
        hasRough: data.hasRough || false,
        hasRealtime: data.hasRealtime || false,
        hasCart: data.hasCart || false,
        hasVideographer: data.hasVideographer || false,
        hasInterpreter: data.hasInterpreter || false,
        hasExpert: data.hasExpert || false,
        bookingStatus: 'SUBMITTED',
        cancellationDeadline: BookingRulesService.calculateCancellationDeadline(bookingDate),
        lockedPageRate: rates.pageRate,
        lockedAppearanceFee: data.appearanceType === 'REMOTE'
            ? rates.appearanceFeeRemote
            : rates.appearanceFeeInPerson,
        lockedMinimumFee: rates.minimumFee,
        lockedRealtimeFee: rates.realtimeFee,
    }

    const insert = async (attempt: number) =>
        prisma.booking.create({
            data: { ...fields, bookingNumber: await nextBookingNumber(attempt) },
            include: { contact: true, service: true },
        })

    let booking: Awaited<ReturnType<typeof insert>> | null = null
    for (let attempt = 0; !booking; attempt++) {
        try {
            booking = await insert(attempt)
        } catch (error) {
            // Two requests can pick the same number at the same moment
            const taken = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
            if (!taken || attempt >= 4) throw error
        }
    }

    const clientName = `${contact.firstName} ${contact.lastName}`

    try {
        await integrationOrchestrator.syncToZohoCRM({
            bookingId: booking.id,
            contactEmail: contact.email,
            contactFirstName: contact.firstName,
            contactLastName: contact.lastName,
            contactPhone: contact.phone || undefined,
            companyName: contact.companyName || undefined,
            serviceName: service.serviceName,
            serviceAmount: booking.lockedAppearanceFee || rates.minimumFee,
            bookingDate: format(bookingDate, 'yyyy-MM-dd'),
            bookingNumber: booking.bookingNumber,
            proceedingType: booking.proceedingType,
        })
    } catch (syncError) {
        console.error('Integration sync failed:', syncError)
    }

    try {
        const template = emailTemplates.bookingPending(booking.bookingNumber, clientName)
        await sendEmail({ to: contact.email, subject: template.subject, html: template.html })
    } catch (emailError) {
        console.error('Booking received email failed:', emailError)
    }

    if (options.notifyAdmin) {
        try {
            const clientLabel = contact.companyName || clientName
            const yesNo = (value?: boolean) => (value ? 'YES' : 'NO')
            await sendEmail({
                to: resolveAdminEmail(),
                subject: `ALERT: New booking ${booking.bookingNumber} (${clientLabel})`,
                html: `
                    <div style="font-family: sans-serif;">
                        <h2>New Booking Strategy Detected</h2>
                        <p><strong>Booking Number:</strong> ${booking.bookingNumber}</p>
                        <p><strong>Service:</strong> ${escapeHtml(booking.proceedingType)}</p>
                        <p><strong>Client:</strong> ${escapeHtml(clientName)} (${escapeHtml(contact.email)})</p>
                        <p><strong>Company:</strong> ${escapeHtml(contact.companyName || 'Private Client')}</p>
                        <p><strong>Date:</strong> ${format(bookingDate, 'PPPP')} at ${escapeHtml(data.bookingTime)}</p>
                        <p><strong>Location:</strong> ${escapeHtml(data.location || 'Remote')}</p>
                        <hr />
                        <p><strong>Add-ons Flagged:</strong></p>
                        <ul>
                            <li>Rough Draft: ${yesNo(data.hasRough)}</li>
                            <li>Real-time: ${yesNo(data.hasRealtime)}</li>
                            <li>CART Services: ${yesNo(data.hasCart)}</li>
                            <li>Videographer: ${yesNo(data.hasVideographer)}</li>
                            <li>Interpreter: ${yesNo(data.hasInterpreter)}</li>
                        </ul>
                        <p><strong>Special Requirements:</strong></p>
                        <pre>${escapeHtml(data.specialRequirements || 'None')}</pre>
                        <br />
                        <a href="${process.env.NEXT_PUBLIC_APP_URL}/admin/bookings?id=${booking.id}" style="background: #0284c7; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">View in Admin Portal</a>
                    </div>
                `,
            })
            await notifyAdmins({
                type: 'BOOKING_NEW',
                title: `New booking ${booking.bookingNumber}`,
                body: `${booking.proceedingType} — ${clientLabel}`,
                href: `/admin/bookings?id=${booking.id}`,
                entityType: 'booking',
                entityId: booking.id,
            })
        } catch (adminNotifyErr) {
            console.error('New booking admin notification failed:', adminNotifyErr)
        }
    }

    return booking
}
