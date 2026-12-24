export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { announceBookingChange } from '@/lib/booking-emails'
import { getAuth, isManager } from '@/lib/access'
import { blockStatusOf } from '@/lib/account-block'
import { assignReporterData, CLOSED_STATUSES } from '@/lib/booking-status'

export async function POST(request: NextRequest) {
    try {
        const payload = getAuth(request)
        if (!payload || !isManager(payload)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { bookingId, reporterId } = await request.json()
        if (!bookingId) {
            return NextResponse.json({ error: 'Booking ID required' }, { status: 400 })
        }

        const booking = await prisma.booking.findUnique({
            where: { id: bookingId },
            include: { confirmation: { select: { id: true } } }
        })
        if (!booking) {
            return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
        }
        if (CLOSED_STATUSES.includes(booking.bookingStatus)) {
            return NextResponse.json({ error: `Booking is already ${booking.bookingStatus.toLowerCase()}` }, { status: 400 })
        }

        const targetReporterId = reporterId?.trim() || payload.userId
        if (!targetReporterId) {
            return NextResponse.json({ error: 'Reporter identity required' }, { status: 400 })
        }
        if (targetReporterId !== booking.reporterId && (await blockStatusOf(targetReporterId))) {
            return NextResponse.json({ error: 'This reporter is blocked and cannot take new jobs.' }, { status: 400 })
        }

        await prisma.booking.update({
            where: { id: bookingId },
            data: assignReporterData({
                reporterId: targetReporterId,
                // Marina taking the job herself needs no further acceptance
                reporterAccepted: targetReporterId === payload.userId,
                clientConfirmed: !!booking.confirmation || booking.bookingStatus === 'CONFIRMED'
            })
        })

        await announceBookingChange(booking.id, booking, payload.userId)

        return NextResponse.json({ success: true })
    } catch (error) {
        console.error('Assign job error:', error)
        return NextResponse.json({ error: 'Unable to assign job' }, { status: 500 })
    }
}
