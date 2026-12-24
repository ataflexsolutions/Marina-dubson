export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { extractTokenFromHeader, verifyToken } from '@/lib/auth'
import { z } from 'zod'
import { isManager, isStaff } from '@/lib/access'
import { getBookingThread, threadCounterpart } from '@/lib/booking-thread'

const messageSchema = z.object({
    content: z.string().min(1),
    recipientId: z.string().optional(),
    bookingId: z.string().optional(),
    contactId: z.string().optional(),
    claimId: z.string().optional()
})

export async function GET(request: NextRequest) {
    try {
        const token = extractTokenFromHeader(request.headers.get('Authorization'))
        const payload = token ? verifyToken(token) : null

        if (!payload) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const userId = payload.userId || payload.id
        if (!userId) {
            return NextResponse.json({ error: 'Invalid token payload' }, { status: 400 })
        }

        // Verify the current user actually exists in DB
        const currentUser = await prisma.user.findUnique({ where: { id: userId } })
        if (!currentUser) {
            return NextResponse.json({ error: 'Authenticated user not found in database', code: 'USER_NOT_FOUND' }, { status: 404 })
        }

        const { searchParams } = new URL(request.url)
        const claimId = searchParams.get('claimId')
        const bookingId = claimId ? null : searchParams.get('bookingId')
        const recipientId = claimId || bookingId ? null : searchParams.get('recipientId')
        const limit = parseInt(searchParams.get('limit') || '50')
        const offset = parseInt(searchParams.get('offset') || '0')

        let where: any
        if (claimId) {
            const claim = await prisma.jobClaim.findUnique({ where: { id: claimId } })
            if (!claim) {
                return NextResponse.json({ error: 'Claim not found' }, { status: 404 })
            }

            const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'MANAGER'].includes((payload.role || '').toUpperCase())
            if (!isAdmin && claim.reporterId !== userId) {
                return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
            }

            where = {
                claimId,
                OR: [
                    { senderId: userId },
                    { recipientId: userId }
                ]
            }
        } else if (bookingId) {
            // Client <-> reporter thread. Managers can read it; everyone else sees only
            // messages they sent or received.
            where = isManager(payload)
                ? { bookingId }
                : { bookingId, OR: [{ senderId: userId }, { recipientId: userId }] }
        } else {
            // Build the where clause: get the conversation thread between two users
            where = recipientId
                ? {
                    bookingId: null, // those belong to the booking's own thread
                    OR: [
                        { senderId: userId, recipientId: recipientId },
                        { senderId: recipientId, recipientId: userId },
                    ]
                }
                : {
                    OR: [
                        { senderId: userId },
                        { recipientId: userId }
                    ]
                }
        }

        const messages = await prisma.message.findMany({
            where,
            include: {
                sender: {
                    select: { id: true, firstName: true, lastName: true, role: true }
                },
                recipient: {
                    select: { id: true, firstName: true, lastName: true, role: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            take: limit,
            skip: offset
        })

        return NextResponse.json({ messages })
    } catch (error) {
        console.error('Fetch messages error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function POST(request: NextRequest) {
    try {
        const token = extractTokenFromHeader(request.headers.get('Authorization'))
        const payload = token ? verifyToken(token) : null

        if (!payload) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const userId = payload.userId || payload.id
        const userRole = (payload.role || '').toUpperCase()

        if (!userId) {
            return NextResponse.json({ error: 'Invalid token: no user ID' }, { status: 400 })
        }

        // ✅ CRITICAL FIX: Verify sender actually exists before creating a message
        const senderUser = await prisma.user.findUnique({ where: { id: userId } })
        if (!senderUser) {
            console.error(`[MSG-POST] Sender ${userId} not found in DB. Token role: ${userRole}`)
            return NextResponse.json({
                error: 'Your account could not be verified. Please log out and log in again.',
                code: 'SENDER_NOT_FOUND'
            }, { status: 403 })
        }

        const body = await request.json()
        const data = messageSchema.parse(body)

        // Find recipient: use provided ID or default to an admin node for client/reporter/staff.
        let recipientId = data.recipientId
        let claimRecord = null
        const defaultAdmin = await prisma.user.findFirst({
            where: {
                role: { in: ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'STAFF'] }
            },
            orderBy: { createdAt: 'asc' }
        })

        if (data.claimId) {
            claimRecord = await prisma.jobClaim.findUnique({ where: { id: data.claimId } })
            if (!claimRecord) {
                return NextResponse.json({ error: 'Claim not found' }, { status: 404 })
            }

            const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'MANAGER'].includes(userRole)
            if (!isAdmin && claimRecord.reporterId !== senderUser.id) {
                return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
            }
        }

        if (!recipientId && (userRole === 'CLIENT' || userRole === 'REPORTER' || userRole === 'STAFF')) {
            recipientId = defaultAdmin?.id
        }

        if (claimRecord) {
            const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'MANAGER'].includes(userRole)
            const targetId = isAdmin ? claimRecord.reporterId : (defaultAdmin?.id ?? claimRecord.reporterId)
            recipientId = targetId
        }

        const isBookingMessage = !!data.bookingId && !claimRecord
        if (isBookingMessage) {
            const thread = await getBookingThread(data.bookingId!)
            const counterpart = thread && threadCounterpart(thread, senderUser.id)
            if (!counterpart) {
                return NextResponse.json({ error: 'Messaging is not available for this booking' }, { status: 403 })
            }
            if (!counterpart.recipientId) {
                return NextResponse.json(
                    { error: 'This client has no portal account yet. Please message the office instead.' },
                    { status: 400 }
                )
            }
            recipientId = counterpart.recipientId
        }

        if (!recipientId) {
            console.error('[MSG-POST] No recipient could be identified. Payload:', { userId, userRole })
            return NextResponse.json({ error: 'Recipient not found. Please select a valid contact.' }, { status: 400 })
        }

        // Verify recipient also exists
        const recipientUser = await prisma.user.findUnique({ where: { id: recipientId } })
        if (!recipientUser) {
            return NextResponse.json({ error: 'Recipient user not found in database.' }, { status: 404 })
        }
        // Outside a booking thread, clients and reporters can only write to the office
        if (!isBookingMessage && !isStaff(payload) && !isStaff({ ...payload, role: recipientUser.role })) {
            return NextResponse.json({ error: 'You can only message the office here' }, { status: 403 })
        }

        const message = await prisma.message.create({
            data: {
                senderId: senderUser.id,        // Use verified DB id
                recipientId: recipientUser.id,  // Use verified DB id
                content: data.content,
                contactId: data.contactId ?? null,
                claimId: claimRecord?.id ?? null,
                bookingId: isBookingMessage ? data.bookingId : null,
            },
            include: {
                sender: {
                    select: { id: true, firstName: true, lastName: true, role: true }
                },
                recipient: {
                    select: { id: true, firstName: true, lastName: true, role: true }
                }
            }
        })

        // Mark any unread incoming messages from this recipient as read
        await prisma.message.updateMany({
            where: {
                senderId: recipientUser.id,
                recipientId: senderUser.id,
                bookingId: isBookingMessage ? data.bookingId : null,
                isRead: false
            },
            data: { isRead: true }
        })

        // Optional CRM logging - fire and forget, don't block response
        try {
            const contact = await prisma.contact.findUnique({ where: { email: senderUser.email } })
            if (contact?.notes) {
                const metadata = JSON.parse(contact.notes)
                if (metadata.zohoCRMContactId) {
                    const { zohoCRM } = await import('@/lib/zoho-crm')
                    await zohoCRM.addNote(metadata.zohoCRMContactId, 'Contacts', `[Portal Message] ${senderUser.firstName}: ${data.content}`)
                }
            }
        } catch (crmErr) {
            console.error('CRM Logging failed (non-fatal):', crmErr)
        }

        return NextResponse.json(message, { status: 201 })
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Invalid input', details: error.errors }, { status: 400 })
        }
        console.error('Send message error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
