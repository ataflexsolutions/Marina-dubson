export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { extractTokenFromHeader, verifyToken } from '@/lib/auth'
import { BLOCKED, BLOCKED_MESSAGE, BLOCKED_STATUSES, settleBlock } from '@/lib/account-block'

export async function GET(request: NextRequest) {
    try {
        const token = extractTokenFromHeader(request.headers.get('Authorization'))
        const payload = token ? verifyToken(token) : null

        if (!payload) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const user = await prisma.user.findUnique({
            where: { id: payload.id || payload.userId }
        })

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 })
        }

        if (BLOCKED_STATUSES.includes(user.approvalStatus) && (await settleBlock(user)) === BLOCKED) {
            return NextResponse.json({ error: BLOCKED_MESSAGE, blocked: true }, { status: 403 })
        }

        // Manually fetch contact to avoid stale Prisma client type error
        const contact = await prisma.contact.findUnique({
            where: { email: user.email }
        })

        const { password: _password, ...safeUser } = user
        return NextResponse.json({
            user: {
                ...safeUser,
                contact
            }
        })
    } catch (error) {
        console.error('Fetch user error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
