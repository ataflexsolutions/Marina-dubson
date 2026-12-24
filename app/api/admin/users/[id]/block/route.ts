export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getAuth } from '@/lib/access'
import { BLOCKED_STATUSES, blockStatusFor } from '@/lib/account-block'

/** Block or unblock an account. Admins only, and never their own account. Nothing is deleted. */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const payload = getAuth(request)
        const role = String(payload?.role || '').toUpperCase()
        if (!payload || !['ADMIN', 'SUPER_ADMIN'].includes(role)) {
            return NextResponse.json({ error: 'Only an admin can block or unblock accounts.' }, { status: 403 })
        }
        if (params.id === payload.userId) {
            return NextResponse.json({ error: 'You cannot block your own account.' }, { status: 400 })
        }

        const { action } = await request.json().catch(() => ({}))
        if (action !== 'block' && action !== 'unblock') {
            return NextResponse.json({ error: 'Action must be block or unblock' }, { status: 400 })
        }

        const user = await prisma.user.findUnique({
            where: { id: params.id },
            select: { id: true, role: true, email: true, contactId: true, approvalStatus: true },
        })
        if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 })

        let approvalStatus: string
        if (action === 'block') {
            approvalStatus = await blockStatusFor(user)
        } else {
            if (!BLOCKED_STATUSES.includes(user.approvalStatus)) {
                return NextResponse.json({ error: 'This account is not blocked.' }, { status: 400 })
            }
            approvalStatus = 'APPROVED'
        }

        await prisma.user.update({ where: { id: user.id }, data: { approvalStatus } })
        return NextResponse.json({ id: user.id, approvalStatus })
    } catch (error) {
        console.error('Block user error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
