export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { getAuth, isBookingReporter } from '@/lib/access'
import { notifyAdmins } from '@/lib/admin-notifications'
import { CLOSED_STATUSES, releaseReporterData } from '@/lib/booking-status'

const respondSchema = z.object({ action: z.enum(['ACCEPT', 'DECLINE']) })

/** The assigned reporter accepts the job, or sends it back to the open board. */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const { action } = respondSchema.parse(await request.json())

        const booking = await prisma.booking.findUnique({
            where: { id: params.id },
            include: {
                confirmation: { select: { id: true } },
                reporter: { select: { firstName: true, lastName: true } },
            },
        })
        if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
        if (!isBookingReporter(booking, payload)) {
            return NextResponse.json({ error: 'This job is not assigned to you' }, { status: 403 })
        }
        if (CLOSED_STATUSES.includes(booking.bookingStatus)) {
            return NextResponse.json(
                { error: `This job is already ${booking.bookingStatus.toLowerCase()}` },
                { status: 400 }
            )
        }

        const accepted = action === 'ACCEPT'
        const clientConfirmed = !!booking.confirmation || booking.bookingStatus === 'CONFIRMED'
        const data = accepted
            ? { reporterAcceptedAt: new Date(), bookingStatus: clientConfirmed ? 'CONFIRMED' : 'ACCEPTED' }
            : releaseReporterData()

        // Re-check reporter and status in the write, in case an admin changed the job meanwhile
        const result = await prisma.booking.updateMany({
            where: { id: booking.id, reporterId: payload.userId, bookingStatus: booking.bookingStatus },
            data,
        })
        if (result.count === 0) {
            return NextResponse.json({ error: 'This job was just changed. Please refresh.' }, { status: 409 })
        }

        if (!accepted) {
            await prisma.jobClaim.updateMany({
                where: { bookingId: booking.id, reporterId: payload.userId },
                data: { status: 'DECLINED' },
            })
        }

        const reporterName = `${booking.reporter?.firstName || ''} ${booking.reporter?.lastName || ''}`.trim()
        await notifyAdmins({
            type: accepted ? 'REPORTER_ACCEPTED' : 'REPORTER_DECLINED',
            title: `${reporterName} ${accepted ? 'accepted' : 'declined'} job ${booking.bookingNumber}`,
            body: accepted ? booking.proceedingType : `${booking.proceedingType} is back on the jobs board`,
            href: `/admin/bookings?id=${booking.id}`,
            entityType: 'booking',
            entityId: booking.id,
        })

        return NextResponse.json({ success: true, bookingStatus: data.bookingStatus })
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Invalid input', details: error.errors }, { status: 400 })
        }
        console.error('Reporter respond error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
