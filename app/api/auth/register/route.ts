export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import prisma from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { z } from 'zod'
import { sendEmail } from '@/lib/email'

const registerSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    // Public sign-up. Staff accounts are created by an admin in /api/admin/users.
    role: z.enum(['REPORTER', 'CLIENT', 'AGENCY']).default('CLIENT'),
    clientType: z.enum(['PRIVATE', 'AGENCY']).optional(),
    company: z.string().optional(),
    certification: z.string().optional(),
})

export async function POST(request: NextRequest) {
    try {
        if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) {
            return NextResponse.json(
                { error: 'Email service is not configured. Please contact the administrator.' },
                { status: 503 }
            )
        }

        const body = await request.json()
        const data = registerSchema.parse(body)

        const existingUser = await prisma.user.findUnique({
            where: { email: data.email },
        })

        if (existingUser) {
            return NextResponse.json({ error: 'Identity already exists under this email.' }, { status: 409 })
        }

        const hashedPassword = await hashPassword(data.password)
        const isReporter = data.role === 'REPORTER'
        const verifyToken = crypto.randomBytes(32).toString('hex')
        const verifyExpires = new Date(Date.now() + 1000 * 60 * 60 * 24) // 24h
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://dubsonstenoservices.com'
        const verifyLink = `${appUrl}/verify-email?token=${verifyToken}`

        const user = await prisma.user.create({
            data: {
                email: data.email,
                password: hashedPassword,
                firstName: data.firstName,
                lastName: data.lastName,
                role: data.role,
                company: data.company,
                certification: data.certification || null,
                approvalStatus: isReporter ? 'PENDING' : 'APPROVED',
                emailVerified: false,
                emailVerifyToken: verifyToken,
                emailVerifyExpires: verifyExpires,
            },
        })

        if (data.role === 'CLIENT' || data.role === 'AGENCY') {
            try {
                const existingContact = await prisma.contact.findUnique({
                    where: { email: data.email },
                })

                const contact =
                    existingContact ||
                    (await prisma.contact.create({
                        data: {
                            firstName: data.firstName,
                            lastName: data.lastName,
                            email: data.email,
                            companyName: data.company,
                            clientType: data.clientType || (data.role === 'AGENCY' ? 'AGENCY' : 'PRIVATE'),
                            status: 'Active',
                        },
                    }))

                await prisma.user.update({
                    where: { id: user.id },
                    data: { contactId: contact.id },
                })
            } catch (contactError) {
                console.error('Failed to create contact for new user:', contactError)
            }
        }

        const verifySent = await sendEmail({
            to: user.email,
            subject: 'Verify your email — Marina Dubson Stenographic Services',
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color:#0f172a;">Confirm your email</h2>
                <p>Hi ${user.firstName},</p>
                <p>Please verify this email address to continue your ${isReporter ? 'reporter application' : 'account setup'}.</p>
                <p style="margin: 28px 0;">
                  <a href="${verifyLink}" style="background:#059669;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700;">
                    Verify email
                  </a>
                </p>
                <p style="color:#64748b;font-size:13px;">This link expires in 24 hours. If you did not sign up, you can ignore this email.</p>
                <p style="color:#94a3b8;font-size:12px;">Or open: ${verifyLink}</p>
              </div>
            `,
        })

        if (!verifySent) {
            await prisma.user.delete({ where: { id: user.id } }).catch(() => null)
            return NextResponse.json(
                {
                    error: 'We could not send a verification email to that address. Please check the email and try again.',
                },
                { status: 400 }
            )
        }

        // Admin is notified only after the user verifies their email (see verify-email route).

        return NextResponse.json(
            {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role,
                approvalStatus: user.approvalStatus,
                pendingApproval: isReporter,
                emailVerificationRequired: true,
            },
            { status: 201 }
        )
    } catch (error: any) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Input validation failed.', details: error.errors }, { status: 400 })
        }
        console.error('Registration error details:', error)
        return NextResponse.json(
            {
                error: 'System synchronization error.',
                debug: error?.message || 'Unknown error',
            },
            { status: 500 }
        )
    }
}
