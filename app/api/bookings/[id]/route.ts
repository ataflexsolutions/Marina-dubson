export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { blockStatusOf } from '@/lib/account-block'
import { sendEmail } from '@/lib/email'
import { notifyAdmins, resolveAdminEmail } from '@/lib/admin-notifications'
import {
    getAuth,
    isBookingClient,
    isBookingReporter,
    isStaff,
    PUBLIC_REPORTER_SELECT,
    redactBooking,
} from '@/lib/access'
import { announceBookingChange } from '@/lib/booking-emails'
import { assignReporterData, CLOSED_STATUSES, PRE_CONFIRMED_STATUSES } from '@/lib/booking-status'
import { caseInfoSchema } from '@/lib/create-booking'
import { z } from 'zod'

// Number inputs arrive as strings, and empty when cleared
const optionalRate = z.preprocess(
    (value) => (value === '' ? null : value),
    z.coerce.number().min(0).nullable().optional()
)

const updateSchema = z.object({
    specialRequirements: z.string().optional(),
    reporterId: z.string().optional().nullable(),
    bookingStatus: z.string().optional(),
    isMarketplace: z.boolean().optional(),
    isOpened: z.boolean().optional(),
    serviceId: z.string().optional(),
    proceedingType: z.string().optional(),
    lockedAppearanceFee: z.number().optional(),
    lockedPageRate: z.number().optional(),
    lockedMinimumFee: z.number().optional(),
    lockedRealtimeFee: z.number().optional(),
    internalNotes: z.string().max(5000).optional(),
    lockedReporterPageRate: optionalRate,
    lockedReporterAppearanceFee: optionalRate,
}).merge(caseInfoSchema)

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const booking = await prisma.booking.findUnique({
            where: { id: params.id },
            include: {
                contact: true,
                service: true,
                reporter: { select: PUBLIC_REPORTER_SELECT },
                invoice: true,
            }
        })

        if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
        if (!isStaff(payload) && !isBookingClient(booking, payload) && !isBookingReporter(booking, payload)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
        return NextResponse.json(redactBooking(booking, payload))
    } catch (error) {
        console.error('Get booking (id) error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const bookingId = params?.id
        if (!bookingId) return NextResponse.json({ error: 'Booking ID missing' }, { status: 400 })

        const body = await request.json()
        const data = updateSchema.parse(body)

        const booking = await prisma.booking.findUnique({
            where: { id: bookingId },
            include: { invoice: true, contact: true, confirmation: { select: { id: true } } }
        })
        if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })

        // Removed restriction: Admin and client can add add-ons even after billing/payment
        /*
        if (booking.invoice?.status?.toUpperCase() === 'PAID') {
            return NextResponse.json({ error: 'Add-ons can no longer be edited after payment.' }, { status: 403 })
        }
        */

        // Authorization
        // Reporters accept or decline through /api/bookings/[id]/respond
        const isAdmin = isStaff(payload)
        const isOwner = isBookingClient(booking, payload)
        if (!isAdmin && !isOwner) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        const updateData: any = {
            specialRequirements: data.specialRequirements ?? booking.specialRequirements,
            // undefined leaves the stored value alone
            caseName: data.caseName,
            participantNames: data.participantNames,
            keyTerms: data.keyTerms,
            exhibitNotes: data.exhibitNotes,
        }

        if (isAdmin) {
            if (data.reporterId !== undefined) updateData.reporterId = data.reporterId
            if (data.bookingStatus !== undefined) updateData.bookingStatus = data.bookingStatus
            if (data.isMarketplace !== undefined) updateData.isMarketplace = data.isMarketplace
            if (data.isOpened !== undefined) updateData.isOpened = data.isOpened
            if (data.serviceId !== undefined) updateData.serviceId = data.serviceId
            if (data.proceedingType !== undefined) updateData.proceedingType = data.proceedingType
            if (data.lockedAppearanceFee !== undefined) updateData.lockedAppearanceFee = data.lockedAppearanceFee
            if (data.lockedPageRate !== undefined) updateData.lockedPageRate = data.lockedPageRate
            if (data.lockedMinimumFee !== undefined) updateData.lockedMinimumFee = data.lockedMinimumFee
            if (data.lockedRealtimeFee !== undefined) updateData.lockedRealtimeFee = data.lockedRealtimeFee
            if (data.internalNotes !== undefined) updateData.internalNotes = data.internalNotes
            if (data.lockedReporterPageRate !== undefined) updateData.lockedReporterPageRate = data.lockedReporterPageRate
            if (data.lockedReporterAppearanceFee !== undefined) updateData.lockedReporterAppearanceFee = data.lockedReporterAppearanceFee

            const reporterChanged = data.reporterId !== undefined && data.reporterId !== booking.reporterId
            if (reporterChanged && data.reporterId && (await blockStatusOf(data.reporterId))) {
            return NextResponse.json({ error: 'This reporter is blocked and cannot take new jobs.' }, { status: 400 })
            }
            if (reporterChanged && data.reporterId) {
                const assignment = assignReporterData({
                    reporterId: data.reporterId,
                    reporterAccepted: data.reporterId === payload.userId,
                    clientConfirmed: !!booking.confirmation || booking.bookingStatus === 'CONFIRMED',
                })
                updateData.isMarketplace = assignment.isMarketplace
                updateData.reporterAcceptedAt = assignment.reporterAcceptedAt
                // An explicit later status (e.g. COMPLETED) chosen by the admin wins
                const status = data.bookingStatus ?? booking.bookingStatus
                if (PRE_CONFIRMED_STATUSES.includes(status)) updateData.bookingStatus = assignment.bookingStatus
            } else if (reporterChanged) {
                updateData.reporterAcceptedAt = null
                // Nobody is assigned any more, so the job is open again
                const status = data.bookingStatus ?? booking.bookingStatus
                if (status === 'ASSIGNED') updateData.bookingStatus = 'SUBMITTED'
                await prisma.jobClaim.updateMany({
                    where: { bookingId, reporterId: booking.reporterId!, status: 'ACCEPTED' },
                    data: { status: 'DECLINED' },
                })
            }

            // A job with a reporter, or a closed one, is never on the open board
            const finalStatus = updateData.bookingStatus ?? booking.bookingStatus
            const finalReporter = updateData.reporterId !== undefined ? updateData.reporterId : booking.reporterId
            if (finalReporter || CLOSED_STATUSES.includes(finalStatus)) updateData.isMarketplace = false
        }

        const updated = await prisma.booking.update({
            where: { id: bookingId },
            data: updateData,
            include: { reporter: { select: PUBLIC_REPORTER_SELECT }, service: true, invoice: true, contact: true }
        })

        if (isAdmin) await announceBookingChange(bookingId, booking, payload.userId)

        // Notifications
        if (data.specialRequirements !== undefined) {
            // Client submitted add-ons -> notify admin
            if (!isAdmin) {
                try {
                    const clientLabel =
                        booking.contact?.companyName ||
                        (booking.contact
                            ? `${booking.contact.firstName} ${booking.contact.lastName}`
                            : 'Unknown')
                    await sendEmail({
                        to: resolveAdminEmail(),
                        subject: `Add-on update for booking ${booking.bookingNumber} (${clientLabel})`,
                        html: `
                            <p>A client updated add-ons/special requirements for their booking.</p>
                            <p><strong>Booking:</strong> ${booking.bookingNumber}</p>
                            <p><strong>Client:</strong> ${booking.contact?.firstName || ''} ${booking.contact?.lastName || ''} (${booking.contact?.email || ''})</p>
                            <p><strong>Company:</strong> ${booking.contact?.companyName || 'Private Client'}</p>
                            <p><strong>New Notes:</strong></p>
                            <pre>${(data.specialRequirements || '').replace(/</g, '&lt;')}</pre>
                        `
                    })
                    await notifyAdmins({
                        type: 'BOOKING_ADDON',
                        title: `Add-on update — ${booking.bookingNumber}`,
                        body: clientLabel,
                        href: `/admin/bookings?id=${bookingId}`,
                        entityType: 'booking',
                        entityId: bookingId,
                    })
                } catch (notifyErr) {
                    console.error('Admin notification failed (non-fatal):', notifyErr)
                }
            } else if (booking.contact?.email) {
                // Admin accepted/updated add-ons -> notify client
                try {
                    await sendEmail({
                        to: booking.contact.email,
                        subject: `Add-ons accepted for booking ${booking.bookingNumber}`,
                        html: `
                            <p>Your add-on request has been accepted.</p>
                            <p><strong>Booking:</strong> ${booking.bookingNumber}</p>
                            <p><strong>Details:</strong></p>
                            <pre>${(data.specialRequirements || '').replace(/</g, '&lt;')}</pre>
                            <p>These items will be included on the upcoming invoice.</p>
                        `
                    })
                } catch (notifyErr) {
                    console.error('Client notification failed (non-fatal):', notifyErr)
                }
            }
        }

        return NextResponse.json(redactBooking(updated, payload))
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Invalid input', details: error.errors }, { status: 400 })
        }
        console.error('Update booking error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
