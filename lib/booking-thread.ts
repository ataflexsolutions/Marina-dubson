import prisma from '@/lib/prisma'

const THREAD_STATUSES = ['ASSIGNED', 'ACCEPTED', 'CONFIRMED', 'COMPLETED']

/**
 * The client and reporter of a booking, who may message each other once Marina has
 * assigned the job. Returns null while there is no assigned reporter; clientUserId is
 * null when the client has no portal login yet.
 */
export async function getBookingThread(bookingId: string) {
    const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
            id: true,
            reporterId: true,
            bookingStatus: true,
            contact: { select: { email: true, user: { select: { id: true } } } },
        },
    })
    if (!booking?.reporterId || !THREAD_STATUSES.includes(booking.bookingStatus)) return null

    const clientUserId =
        booking.contact.user?.id ||
        (await prisma.user.findUnique({ where: { email: booking.contact.email }, select: { id: true } }))?.id ||
        null
    return { bookingId: booking.id, reporterId: booking.reporterId, clientUserId }
}

/** The other person in the thread, or null if this user is not part of it. */
export function threadCounterpart(
    thread: { reporterId: string; clientUserId: string | null },
    userId: string
): { recipientId: string | null } | null {
    if (userId === thread.reporterId) return { recipientId: thread.clientUserId }
    if (thread.clientUserId && userId === thread.clientUserId) return { recipientId: thread.reporterId }
    return null
}

export const bookingThreadWhere = { bookingStatus: { in: THREAD_STATUSES }, reporterId: { not: null } }
