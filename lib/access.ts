import { NextRequest } from 'next/server'
import prisma from '@/lib/prisma'
import { extractTokenFromHeader, TokenPayload, verifyToken } from '@/lib/auth'

const STAFF_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'STAFF']
const MANAGER_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER']

export function getAuth(request: NextRequest): TokenPayload | null {
    const token = extractTokenFromHeader(request.headers.get('Authorization'))
    return token ? verifyToken(token) : null
}

const roleOf = (payload: TokenPayload) => (payload.role || '').toUpperCase()

/** Anyone on Marina's side, including support staff. */
export const isStaff = (payload: TokenPayload) => STAFF_ROLES.includes(roleOf(payload))
/** Can assign reporters and approve work. */
export const isManager = (payload: TokenPayload) => MANAGER_ROLES.includes(roleOf(payload))
export const isReporter = (payload: TokenPayload) => roleOf(payload) === 'REPORTER'

export const isBookingClient = (
    booking: { contact?: { email: string } | null },
    payload: TokenPayload
) => !!payload.email && booking.contact?.email?.toLowerCase() === payload.email.toLowerCase()

export const isBookingReporter = (booking: { reporterId: string | null }, payload: TokenPayload) =>
    isReporter(payload) && !!booking.reporterId && booking.reporterId === payload.userId

/** The Contact record behind a client login. */
export async function findClientContact(payload: TokenPayload) {
    const user = await prisma.user.findUnique({
        where: { id: payload.userId || payload.id },
        include: { contact: true },
    })
    if (user?.contact) return user.contact
    return payload.email ? prisma.contact.findUnique({ where: { email: payload.email } }) : null
}

/** User fields that are safe to send to a browser (never the password hash or tax id). */
export const PUBLIC_REPORTER_SELECT = {
    id: true,
    firstName: true,
    lastName: true,
    certification: true,
    avatar: true,
} as const

export const PUBLIC_CONTACT_SELECT = {
    id: true,
    firstName: true,
    lastName: true,
    email: true,
    phone: true,
    companyName: true,
    clientType: true,
} as const

/** Drops what the viewer should not see: payout terms for clients, client pricing for reporters. */
export function redactBooking<T extends Record<string, any>>(booking: T, payload: TokenPayload) {
    if (isStaff(payload)) return booking
    const view: Record<string, any> = { ...booking }
    // `notes` holds internal integration metadata and staff notes
    delete view.notes
    delete view.internalNotes
    // A draft bill is still being prepared
    if (view.invoice?.status === 'DRAFT') view.invoice = null
    if (view.contact) {
        view.contact = Object.fromEntries(
            Object.keys(PUBLIC_CONTACT_SELECT)
                .filter((key) => key in booking.contact)
                .map((key) => [key, booking.contact[key]])
        )
    }
    const hidden = isReporter(payload)
        ? ['invoice', 'invoiceStatus', 'lockedPageRate', 'lockedAppearanceFee', 'lockedMinimumFee', 'lockedRealtimeFee']
        : ['lockedReporterPageRate', 'lockedReporterAppearanceFee', 'lockedReporterMinimumFee']
    hidden.forEach((key) => delete view[key])
    return view
}

export const escapeHtml = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
