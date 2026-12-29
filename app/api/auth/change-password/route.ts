export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { hashPassword, verifyPassword } from '@/lib/auth'
import { getAuth } from '@/lib/access'
import { z } from 'zod'

const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
})

export async function POST(request: NextRequest) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const data = schema.parse(await request.json())
        if (data.currentPassword === data.newPassword) {
            return NextResponse.json({ error: 'Choose a new password that is different from the current one.' }, { status: 400 })
        }

        const user = await prisma.user.findUnique({
            where: { id: payload.userId || payload.id },
        })
        if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 })

        const matches = await verifyPassword(data.currentPassword, user.password)
        if (!matches) {
            return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 400 })
        }

        await prisma.user.update({
            where: { id: user.id },
            data: { password: await hashPassword(data.newPassword) },
        })

        return NextResponse.json({ success: true })
    } catch (error: any) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 })
        }
        console.error('Change password error:', error)
        return NextResponse.json({ error: 'Could not update password.' }, { status: 500 })
    }
}
