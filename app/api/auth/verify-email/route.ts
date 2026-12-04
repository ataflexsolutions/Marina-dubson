export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { sendEmail } from '@/lib/email'
import { notifyAdmins, resolveAdminEmail } from '@/lib/admin-notifications'

async function verifyToken(token: string) {
    const user = await prisma.user.findFirst({
        where: { emailVerifyToken: token },
    })

    if (!user) {
        return { error: 'Invalid or already used verification link.', status: 400 as const }
    }

    if (user.emailVerifyExpires && user.emailVerifyExpires.getTime() < Date.now()) {
        return { error: 'Verification link has expired. Please sign up again.', status: 400 as const }
    }

    const alreadyVerified = user.emailVerified

    // Keep the token until expiry so repeat opens (React Strict Mode, email
    // prefetch, double-click) stay idempotent and still show success.
    if (!alreadyVerified) {
        await prisma.user.update({
            where: { id: user.id },
            data: { emailVerified: true },
        })

        try {
            const adminEmail = resolveAdminEmail()
            const isReporter = user.role === 'REPORTER'
            if (isReporter) {
                const subject = `Reporter email verified — approval needed: ${user.firstName} ${user.lastName}`
                await sendEmail({
                    to: adminEmail,
                    subject,
                    html: `<p>A reporter verified their email and is waiting for approval.</p>
                           <ul>
                             <li>Name: ${user.firstName} ${user.lastName}</li>
                             <li>Email: ${user.email}</li>
                             <li>Certification: ${user.certification || 'Not provided'}</li>
                           </ul>
                           <p>Review under Admin → Reporters.</p>`,
                })
                await notifyAdmins({
                    type: 'REPORTER_APPROVAL',
                    title: 'Reporter awaiting approval',
                    body: `${user.firstName} ${user.lastName} (${user.email}) verified their email.`,
                    href: '/admin/reporters',
                    entityType: 'user',
                    entityId: user.id,
                })
            } else {
                const subject = `New signup verified: ${user.firstName} ${user.lastName}`
                await sendEmail({
                    to: adminEmail,
                    subject,
                    html: `<p>A new ${user.role.toLowerCase()} verified their email.</p>
                           <ul>
                             <li>Name: ${user.firstName} ${user.lastName}</li>
                             <li>Email: ${user.email}</li>
                             <li>Role: ${user.role}</li>
                           </ul>`,
                })
                await notifyAdmins({
                    type: 'SIGNUP_VERIFIED',
                    title: 'New signup verified',
                    body: `${user.firstName} ${user.lastName} (${user.role}) verified ${user.email}.`,
                    href: '/admin/clients',
                    entityType: 'user',
                    entityId: user.id,
                })
            }
        } catch (e) {
            console.error('Admin notify after verify failed:', e)
        }
    }

    return {
        success: true,
        role: user.role,
        approvalStatus: user.approvalStatus,
        pendingApproval: user.role === 'REPORTER' && user.approvalStatus === 'PENDING',
    }
}

export async function GET(request: NextRequest) {
    try {
        const token = request.nextUrl.searchParams.get('token')?.trim()
        if (!token) {
            return NextResponse.json({ error: 'Missing verification token.' }, { status: 400 })
        }

        const result = await verifyToken(token)
        if ('error' in result) {
            return NextResponse.json({ error: result.error }, { status: result.status })
        }
        return NextResponse.json(result)
    } catch (error) {
        console.error('[VERIFY_EMAIL_ERROR]', error)
        return NextResponse.json({ error: 'Verification failed. Please try again.' }, { status: 500 })
    }
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json().catch(() => ({}))
        const token =
            (typeof body.token === 'string' ? body.token.trim() : '') ||
            request.nextUrl.searchParams.get('token')?.trim() ||
            ''

        if (!token) {
            return NextResponse.json({ error: 'Missing verification token.' }, { status: 400 })
        }

        const result = await verifyToken(token)
        if ('error' in result) {
            return NextResponse.json({ error: result.error }, { status: result.status })
        }
        return NextResponse.json(result)
    } catch (error) {
        console.error('[VERIFY_EMAIL_ERROR]', error)
        return NextResponse.json({ error: 'Verification failed. Please try again.' }, { status: 500 })
    }
}
