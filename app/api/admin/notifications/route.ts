export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { extractTokenFromHeader, verifyToken } from '@/lib/auth'

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER']

function requireAdmin(request: NextRequest) {
    const token = extractTokenFromHeader(request.headers.get('Authorization'))
    const payload = token ? verifyToken(token) : null
    if (!payload || !ADMIN_ROLES.includes(String(payload.role || '').toUpperCase())) {
        return null
    }
    return payload
}

export async function GET(request: NextRequest) {
    const authorized = requireAdmin(request)
    if (!authorized) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    try {
        const { searchParams } = new URL(request.url)
        const unreadOnly = searchParams.get('unread') === 'true'
        const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10) || 20, 50)
        const userId = authorized.userId || authorized.id

        const where: any = {
            OR: [{ userId }, { userId: null }],
        }
        if (unreadOnly) where.isRead = false

        const [notifications, unreadCount] = await Promise.all([
            prisma.adminNotification.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                take: limit,
            }),
            prisma.adminNotification.count({
                where: {
                    OR: [{ userId }, { userId: null }],
                    isRead: false,
                },
            }),
        ])

        return NextResponse.json({ notifications, unreadCount })
    } catch (error) {
        console.error('[ADMIN_NOTIFICATIONS_GET]', error)
        return NextResponse.json({ error: 'Failed to load notifications' }, { status: 500 })
    }
}

export async function PATCH(request: NextRequest) {
    const authorized = requireAdmin(request)
    if (!authorized) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    try {
        const body = await request.json().catch(() => ({}))
        const userId = authorized.userId || authorized.id

        if (body.markAllRead) {
            await prisma.adminNotification.updateMany({
                where: {
                    OR: [{ userId }, { userId: null }],
                    isRead: false,
                },
                data: { isRead: true, readAt: new Date() },
            })
            return NextResponse.json({ success: true })
        }

        const id = typeof body.id === 'string' ? body.id : null
        if (!id) {
            return NextResponse.json({ error: 'Missing notification id' }, { status: 400 })
        }

        const existing = await prisma.adminNotification.findFirst({
            where: {
                id,
                OR: [{ userId }, { userId: null }],
            },
        })
        if (!existing) {
            return NextResponse.json({ error: 'Not found' }, { status: 404 })
        }

        const updated = await prisma.adminNotification.update({
            where: { id },
            data: {
                isRead: true,
                readAt: new Date(),
            },
        })

        return NextResponse.json({ notification: updated })
    } catch (error) {
        console.error('[ADMIN_NOTIFICATIONS_PATCH]', error)
        return NextResponse.json({ error: 'Failed to update notification' }, { status: 500 })
    }
}
