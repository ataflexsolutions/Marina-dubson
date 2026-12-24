import { format } from 'date-fns'
import prisma from '@/lib/prisma'
import { escapeHtml } from '@/lib/access'
import { isClientConfirmable } from '@/lib/booking-status'
import { emailTemplates, sendEmail } from '@/lib/email'

const appUrl = () => process.env.NEXT_PUBLIC_APP_URL || 'https://dubsonstenoservices.com'

/** Sign-up form with the client's details filled in; the same email links their existing bookings. */
export function portalInviteLink(contact: {
    email: string
    firstName: string
    lastName: string
    companyName: string | null
}) {
    const query = new URLSearchParams({
        email: contact.email,
        firstName: contact.firstName,
        lastName: contact.lastName,
        company: contact.companyName || '',
    })
    return `${appUrl()}/register/client?${query}`
}

async function loadBooking(bookingId: string) {
    return prisma.booking.findUnique({
        where: { id: bookingId },
        include: {
            contact: { include: { user: { select: { id: true } } } },
            service: { select: { serviceName: true } },
            reporter: { select: { id: true, email: true, firstName: true } },
            confirmation: { select: { id: true } },
        },
    })
}

/**
 * Emails the people affected by a status or reporter change. Call after saving, with the values
 * from before the change. Never throws: the booking itself is already saved.
 */
export async function announceBookingChange(
    bookingId: string,
    before: { bookingStatus: string; reporterId: string | null },
    actorId: string
) {
    try {
        const booking = await loadBooking(bookingId)
        if (!booking) return
        const { contact, reporter, bookingStatus } = booking
        const clientName = escapeHtml(`${contact.firstName} ${contact.lastName}`)
        const when = `${format(booking.bookingDate, 'MMMM d, yyyy')} at ${booking.bookingTime}`

        if (!isClientConfirmable(before.bookingStatus) && isClientConfirmable(bookingStatus) && !booking.confirmation) {
            const template = emailTemplates.bookingAccepted(
                booking.bookingNumber,
                clientName,
                {
                    date: format(booking.bookingDate, 'MMMM d, yyyy'),
                    time: booking.bookingTime,
                    service: escapeHtml(booking.service.serviceName),
                    location: escapeHtml(booking.location || 'Remote'),
                },
                // Clients who booked by phone or email need an account first
                contact.user ? `${appUrl()}/client/confirm/${booking.id}` : portalInviteLink(contact)
            )
            await sendEmail({ to: contact.email, ...template })
        }

        if (bookingStatus === 'DECLINED' && before.bookingStatus !== 'DECLINED') {
            await sendEmail({
                to: contact.email,
                ...emailTemplates.bookingDeclined(booking.bookingNumber, clientName),
            })
        }

        const reporterEmail = (subject: string, body: string) =>
            reporter &&
            reporter.id !== actorId &&
            sendEmail({
                to: reporter.email,
                subject,
                html: `
                    <div style="font-family: Arial, sans-serif; max-width: 600px;">
                        <p>Dear ${escapeHtml(reporter.firstName)},</p>
                        <p>${body}</p>
                        <p><strong>${escapeHtml(booking.proceedingType)}</strong> — ${escapeHtml(when)}</p>
                        <p><a href="${appUrl()}/reporter/portal?tab=jobs">Open your assignments</a></p>
                        <p>Marina Dubson Stenographic Services</p>
                    </div>`,
            })

        if (bookingStatus === 'CANCELLED' && before.bookingStatus !== 'CANCELLED') {
            await reporterEmail(
                `Job cancelled — ${booking.bookingNumber}`,
                `Job #${booking.bookingNumber} has been cancelled. You no longer need to attend.`
            )
        } else if (reporter && reporter.id !== before.reporterId) {
            await reporterEmail(
                `New assignment — ${booking.bookingNumber}`,
                booking.reporterAcceptedAt
                    ? `Your claim was accepted: job #${booking.bookingNumber} is yours.`
                    : `You have been assigned job #${booking.bookingNumber}. Please confirm or decline it in your portal.`
            )
        }
    } catch (error) {
        console.error('Booking change email failed:', error)
    }
}
