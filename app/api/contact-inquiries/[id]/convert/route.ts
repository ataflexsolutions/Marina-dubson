export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import prisma from '@/lib/prisma'
import { getAuth, isManager, isStaff } from '@/lib/access'
import { announceBookingChange } from '@/lib/booking-emails'
import { assignReporterData } from '@/lib/booking-status'
import { BookingError, bookingDetailsSchema, createBooking } from '@/lib/create-booking'

const convertSchema = bookingDetailsSchema.extend({
    clientType: z.enum(['PRIVATE', 'AGENCY']).default('PRIVATE'),
    companyName: z.string().max(200).optional(),
    // REVIEW: leave in the intake queue | SELF: Marina takes it | MARKET: post to the jobs board
    destination: z.enum(['REVIEW', 'SELF', 'MARKET']).default('REVIEW'),
})

/** Turns an inquiry (website, phone or email) into a booking. */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const payload = getAuth(request)
        if (!payload || !isStaff(payload)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { clientType, companyName, destination, ...details } = convertSchema.parse(await request.json())
        // Assigning jobs is limited to managers, as in /api/bookings/assign
        if (destination === 'SELF' && !isManager(payload)) {
            return NextResponse.json({ error: 'Only a manager can take this job' }, { status: 403 })
        }

        const inquiry = await prisma.contactInquiry.findUnique({ where: { id: params.id } })
        if (!inquiry) return NextResponse.json({ error: 'Inquiry not found' }, { status: 404 })

        // Claim the inquiry first, so a double click cannot create two bookings
        const claimed = await prisma.contactInquiry.updateMany({
            where: { id: inquiry.id, bookingId: null, status: { not: 'CONVERTED' } },
            data: { status: 'CONVERTED' },
        })
        if (claimed.count === 0) {
            return NextResponse.json({ error: 'A booking was already created from this inquiry' }, { status: 409 })
        }

        let booking
        try {
            const contact =
                (await prisma.contact.findFirst({
                    where: { email: { equals: inquiry.email.trim(), mode: 'insensitive' } },
                })) ||
                (await prisma.contact.create({
                    data: {
                        firstName: inquiry.firstName,
                        lastName: inquiry.lastName || '',
                        email: inquiry.email.trim().toLowerCase(),
                        phone: inquiry.phone,
                        companyName: companyName || null,
                        clientType,
                    },
                }))

            booking = await createBooking(
                { ...details, specialRequirements: details.specialRequirements ?? inquiry.message },
                { contactId: contact.id, userId: payload.userId, notifyAdmin: false }
            )
        } catch (error) {
            await prisma.contactInquiry.update({ where: { id: inquiry.id }, data: { status: inquiry.status } })
            throw error
        }

        await prisma.contactInquiry.update({ where: { id: inquiry.id }, data: { bookingId: booking.id } })

        if (destination !== 'REVIEW') {
            await prisma.booking.update({
                where: { id: booking.id },
                data: destination === 'MARKET'
                    ? { isMarketplace: true }
                    : assignReporterData({
                        reporterId: payload.userId,
                        reporterAccepted: true,
                        clientConfirmed: false,
                    }),
            })
        }

        await announceBookingChange(booking.id, { bookingStatus: 'SUBMITTED', reporterId: null }, payload.userId)

        return NextResponse.json(
            { booking: { id: booking.id, bookingNumber: booking.bookingNumber, contactId: booking.contactId } },
            { status: 201 }
        )
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Invalid input', details: error.errors }, { status: 400 })
        }
        if (error instanceof BookingError) {
            return NextResponse.json({ error: error.message }, { status: error.status })
        }
        console.error('Convert inquiry error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
