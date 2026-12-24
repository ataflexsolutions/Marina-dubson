import prisma from '@/lib/prisma'
import { CLOSED_STATUSES } from '@/lib/booking-status'

/**
 * Blocking an account (admin only). Nothing is deleted.
 *
 * BLOCKED          cannot sign in.
 * BLOCKED_ACTIVE   blocked, but still finishing work it already had: a reporter keeps their
 *                  assignments and payouts, a client their bookings and unpaid bills. They can
 *                  sign in to finish that work but see no new jobs and cannot book. Once nothing
 *                  is left the account becomes BLOCKED at the next sign-in.
 */
import { BLOCKED, BLOCKED_ACTIVE, BLOCKED_STATUSES } from '@/lib/account-block-text'
export * from '@/lib/account-block-text'

type AccountRef = { id: string; role: string; email: string; contactId?: string | null }

/** True when the account still has jobs, payouts or bills it must be able to finish. */
export async function hasOpenWork(user: AccountRef) {
    const role = String(user.role || '').toUpperCase()
    if (role === 'REPORTER') {
        const [jobs, payouts] = await Promise.all([
            prisma.booking.count({ where: { reporterId: user.id, bookingStatus: { notIn: CLOSED_STATUSES } } }),
            prisma.reporterInvoice.count({ where: { reporterId: user.id, status: { in: ['PENDING', 'ACCEPTED'] } } }),
        ])
        return jobs + payouts > 0
    }
    if (role === 'CLIENT' || role === 'AGENCY') {
        const contact = user.contactId
            ? { id: user.contactId }
            : await prisma.contact.findUnique({ where: { email: user.email }, select: { id: true } })
        const mine = contact ? [{ userId: user.id }, { contactId: contact.id }] : [{ userId: user.id }]
        const [jobs, bills] = await Promise.all([
            prisma.booking.count({ where: { OR: mine, bookingStatus: { notIn: CLOSED_STATUSES } } }),
            contact
                ? prisma.invoice.count({ where: { contactId: contact.id, status: { in: ['SENT', 'OVERDUE'] } } })
                : Promise.resolve(0),
        ])
        return jobs + bills > 0
    }
    return false // staff and admins are blocked at once; their work is reassigned in-house
}

/** The status a block should set right now. */
export async function blockStatusFor(user: AccountRef) {
    return (await hasOpenWork(user)) ? BLOCKED_ACTIVE : BLOCKED
}

/** Moves a BLOCKED_ACTIVE account to BLOCKED once its work is done. Returns the current status. */
export async function settleBlock(user: AccountRef & { approvalStatus: string }) {
    if (user.approvalStatus !== BLOCKED_ACTIVE || (await hasOpenWork(user))) return user.approvalStatus
    await prisma.user.update({ where: { id: user.id }, data: { approvalStatus: BLOCKED } })
    return BLOCKED
}

/** Current block status of a signed-in user ('' when not blocked). */
export async function blockStatusOf(userId?: string | null) {
    if (!userId) return ''
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { approvalStatus: true } })
    return user && BLOCKED_STATUSES.includes(user.approvalStatus) ? user.approvalStatus : ''
}
