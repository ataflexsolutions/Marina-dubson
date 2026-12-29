export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import {
    escapeHtml,
    findClientContact,
    getAuth,
    isBookingClient,
    isBookingReporter,
    isReporter,
    isStaff,
} from '@/lib/access'
import { notifyAdmins } from '@/lib/admin-notifications'
import {
    CLIENT_UPLOAD_CATEGORIES,
    DOCUMENT_CATEGORIES,
    documentCategoryLabel,
    REPORTER_UPLOAD_CATEGORIES,
    TRANSCRIPT_CATEGORIES,
} from '@/lib/document-categories'
import { sendEmail } from '@/lib/email'
import { draftReporterInvoice } from '@/lib/reporter-payout'
import { saveUpload } from '@/lib/uploads'

export async function GET(request: NextRequest) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const { searchParams } = new URL(request.url)
        const category = searchParams.get('category')
        const bookingId = searchParams.get('bookingId')

        const where: any = {}

        if (isReporter(payload)) {
            // Their own uploads, plus case material for jobs assigned to them
            where.OR = [
                { uploadedBy: payload.userId },
                {
                    booking: { reporterId: payload.userId },
                    category: { in: [...CLIENT_UPLOAD_CATEGORIES, ...TRANSCRIPT_CATEGORIES] },
                },
            ]
        } else if (!isStaff(payload)) {
            // Clients see their own documents, anything attached to their bookings (older
            // transcripts carry only a bookingId), and the general rate sheets
            const contact = await findClientContact(payload)
            where.OR = [
                { category: 'RATE_SHEET', contactId: null, bookingId: null },
                { uploadedBy: payload.userId || payload.id },
                ...(contact ? [{ contactId: contact.id }, { booking: { contactId: contact.id } }] : []),
            ]
        }

        if (category) where.category = category
        if (bookingId) where.bookingId = bookingId

        const documents = await prisma.document.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            include: {
                booking: {
                    select: {
                        id: true,
                        bookingNumber: true,
                        proceedingType: true,
                    }
                }
            }
        })

        return NextResponse.json({ documents })
    } catch (error) {
        console.error('Fetch documents error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function POST(request: NextRequest) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const formData = await request.formData()
        const file = formData.get('file')
        const category = String(formData.get('category') || '')
        const bookingId = String(formData.get('bookingId') || '')
        const requestedContactId = String(formData.get('contactId') || '')

        if (!(file instanceof File) || file.size === 0) {
            return NextResponse.json({ error: 'No file uploaded' }, { status: 400 })
        }

        const allowed = isStaff(payload)
            ? DOCUMENT_CATEGORIES
            : isReporter(payload)
                ? REPORTER_UPLOAD_CATEGORIES
                : CLIENT_UPLOAD_CATEGORIES
        if (!allowed.includes(category)) {
            return NextResponse.json({ error: 'This document type is not allowed' }, { status: 400 })
        }

        const isTranscript = TRANSCRIPT_CATEGORIES.includes(category)
        if (isTranscript && !bookingId) {
            return NextResponse.json({ error: 'Select the booking this transcript belongs to' }, { status: 400 })
        }

        const booking = bookingId
            ? await prisma.booking.findUnique({ where: { id: bookingId }, include: { contact: true } })
            : null
        if (bookingId && !booking) {
            return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
        }
        if (
            booking &&
            !isStaff(payload) &&
            !isBookingClient(booking, payload) &&
            !isBookingReporter(booking, payload)
        ) {
            return NextResponse.json({ error: 'You do not have access to this booking' }, { status: 403 })
        }

        // The booking decides who the document belongs to
        const contactId =
            booking?.contactId ||
            (isStaff(payload)
                ? requestedContactId || null
                : isReporter(payload)
                    ? null
                    : (await findClientContact(payload))?.id || null)

        const fileUrl = await saveUpload(Buffer.from(await file.arrayBuffer()), file.name)

        const document = await prisma.document.create({
            data: {
                fileName: file.name,
                fileType: file.type || 'application/octet-stream',
                fileUrl,
                category,
                bookingId: booking?.id || null,
                contactId,
                uploadedBy: payload.userId || payload.id
            },
            include: {
                booking: { select: { id: true, bookingNumber: true, proceedingType: true } }
            }
        })

        if (booking && isTranscript) {
            // The file is saved; a failed notification must not fail the upload
            try {
                await announceTranscript(booking, category)
            } catch (notifyError) {
                console.error('Transcript notification failed:', notifyError)
            }
        }

        return NextResponse.json(document, { status: 201 })
    } catch (error) {
        console.error('Upload document error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

async function announceTranscript(
    booking: {
        id: string
        bookingNumber: string
        proceedingType: string
        contact: { firstName: string; email: string }
    },
    category: string
) {
    const label = documentCategoryLabel(category)
    const isFinal = category !== 'ROUGH_DRAFT'
    const payoutDrafted = isFinal && !!(await draftReporterInvoice(booking.id))

    await notifyAdmins({
        type: 'TRANSCRIPT_UPLOADED',
        title: `${label} uploaded — ${booking.bookingNumber}`,
        body: isFinal
            ? `Ready to bill the client.${payoutDrafted ? ' A draft reporter payout is waiting for your review.' : ''}`
            : booking.proceedingType,
        href: `/admin/bookings?id=${booking.id}`,
        entityType: 'booking',
        entityId: booking.id,
    })

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://dubsonstenoservices.com'
    await sendEmail({
        to: booking.contact.email,
        subject: `${label} available — booking ${booking.bookingNumber}`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px;">
                <p>Dear ${escapeHtml(booking.contact.firstName)},</p>
                <p>The ${label.toLowerCase()} for booking <strong>#${booking.bookingNumber}</strong>
                (${escapeHtml(booking.proceedingType)}) is now available in your client portal.</p>
                ${isFinal ? '' : '<p>This is an uncertified rough draft. The certified transcript will follow.</p>'}
                <p><a href="${appUrl}/client/portal?tab=documents">View your documents</a></p>
                <p>Marina Dubson Stenographic Services</p>
            </div>`,
    })
}
