export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { escapeHtml, getAuth, isStaff } from '@/lib/access'
import { portalInviteLink } from '@/lib/booking-emails'
import { sendEmail } from '@/lib/email'

const inviteSchema = z.object({ contactId: z.string().min(1) })

/**
 * Invites an existing client to the portal. The link opens the normal sign-up form with
 * their details filled in; registering with the same email links the account to their
 * existing bookings, and the client chooses their own password.
 */
export async function POST(request: NextRequest) {
    try {
        const payload = getAuth(request)
        if (!payload || !isStaff(payload)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { contactId } = inviteSchema.parse(await request.json())
        const contact = await prisma.contact.findUnique({ where: { id: contactId }, include: { user: true } })
        if (!contact) return NextResponse.json({ error: 'Client not found' }, { status: 404 })

        const existing = contact.user || (await prisma.user.findFirst({
            where: { email: { equals: contact.email, mode: 'insensitive' } },
        }))
        if (existing) {
            return NextResponse.json({ error: 'This client already has a portal account' }, { status: 409 })
        }

        const link = portalInviteLink(contact)

        const sent = await sendEmail({
            to: contact.email,
            subject: 'Your client portal — Marina Dubson Stenographic Services',
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px;">
                    <p>Dear ${escapeHtml(contact.firstName)},</p>
                    <p>You can now manage your bookings online: schedule proceedings, share case
                    information, download transcripts and view invoices.</p>
                    <p style="margin: 28px 0;">
                        <a href="${escapeHtml(link)}" style="background:#059669;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;">Create your account</a>
                    </p>
                    <p>Please keep the same email address so your existing bookings appear in your account.</p>
                    <p>Marina Dubson Stenographic Services</p>
                </div>`,
        })
        if (!sent) {
            return NextResponse.json({ error: 'The invitation email could not be sent' }, { status: 502 })
        }
        return NextResponse.json({ success: true, email: contact.email })
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Invalid input', details: error.errors }, { status: 400 })
        }
        console.error('Portal invite error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
