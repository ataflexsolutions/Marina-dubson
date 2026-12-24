export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { z } from 'zod'
import { getAuth, findClientContact, isManager, isReporter, isStaff, redactBooking } from '@/lib/access'
import { blockStatusOf, NO_NEW_WORK_MESSAGE } from '@/lib/account-block'
import { BookingError, bookingDetailsSchema, createBooking } from '@/lib/create-booking'

// Unknown extra client fields (addOns, selectedAddOns, ...) are ignored
const bookingSchema = bookingDetailsSchema.extend({ contactId: z.string().optional() })

// GET all bookings
export async function GET(request: NextRequest) {
    try {
        const payload = getAuth(request)

        if (!payload) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const { searchParams } = new URL(request.url)
        const contactIdParam = searchParams.get('contactId')
        const status = searchParams.get('status')
        const limit = parseInt(searchParams.get('limit') || '50')
        const offset = parseInt(searchParams.get('offset') || '0')

        const where: any = {}

        // Role-based filtering
        const userRole = payload.role?.toUpperCase() || 'CLIENT' 

        if (['ADMIN', 'MANAGER', 'SUPER_ADMIN', 'STAFF'].includes(userRole)) {
            if (contactIdParam) where.contactId = contactIdParam
        } else if (userRole === 'REPORTER') {
            where.reporterId = payload.userId
        } else {
            if (!payload.email) {
                return NextResponse.json({ bookings: [], total: 0, limit, offset, message: 'No email in token.' })
            }
            const contact = await prisma.contact.findUnique({
                where: { email: payload.email }
            })

            if (!contact) {
                return NextResponse.json({
                    bookings: [],
                    total: 0,
                    limit,
                    offset,
                    message: "No associated contact record found."
                })
            }
            where.contactId = contact.id
        }

        // Accepts one status or a comma-separated list
        if (status) where.bookingStatus = { in: status.split(',') }

        const [bookings, total] = await Promise.all([
            prisma.booking.findMany({
                where,
                include: {
                    contact: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true,
                            phone: true,
                            companyName: true,
                        },
                    },
                    service: {
                        select: {
                            id: true,
                            serviceName: true,
                            category: true,
                        },
                    },
                    user: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                        },
                    },
                    reporter: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            certification: true,
                        },
                    },
                    invoice: {
                        select: {
                            id: true,
                            invoiceNumber: true,
                            status: true,
                            total: true,
                        }
                    }
                },
                orderBy: { bookingDate: 'desc' },
                take: limit,
                skip: offset,
            }),
            prisma.booking.count({ where }),
        ])

        return NextResponse.json({
            bookings: bookings.map((booking) => redactBooking(booking, payload)),
            total,
            limit,
            offset,
        })
    } catch (error) {
        console.error('Get bookings error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

// POST create new booking
export async function POST(request: NextRequest) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (isReporter(payload)) {
            return NextResponse.json({ error: 'Reporters cannot create bookings' }, { status: 403 })
        }
        if (!isStaff(payload) && (await blockStatusOf(payload.userId))) {
            return NextResponse.json({ error: NO_NEW_WORK_MESSAGE }, { status: 403 })
        }

        const { contactId: requestedContactId, ...details } = bookingSchema.parse(await request.json())

        // Only staff may book on behalf of someone else
        const contactId = (isStaff(payload) && requestedContactId) || (await findClientContact(payload))?.id
        if (!contactId) {
            return NextResponse.json({ error: 'Contact identity required' }, { status: 400 })
        }

        const booking = await createBooking(details, {
            contactId,
            userId: payload.userId,
            notifyAdmin: true,
        })
        return NextResponse.json(redactBooking(booking, payload), { status: 201 })
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Invalid input', details: error.errors }, { status: 400 })
        }
        if (error instanceof BookingError) {
            return NextResponse.json({ error: error.message, reason: error.reason }, { status: error.status })
        }
        console.error('Create booking error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

// DELETE a booking entered by mistake. Clients cancel instead, so that the cancellation terms apply.
export async function DELETE(request: NextRequest) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        if (!isManager(payload)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

        const id = new URL(request.url).searchParams.get('id')
        if (!id) return NextResponse.json({ error: 'Booking ID required' }, { status: 400 })

        const booking = await prisma.booking.findUnique({ where: { id }, include: { invoice: true } })
        if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 })
        if (booking.invoice) {
            return NextResponse.json(
                { error: 'This booking has a bill and must be kept for your records. Cancel it instead.' },
                { status: 409 }
            )
        }

        await prisma.booking.delete({ where: { id } })
        return NextResponse.json({ message: 'Booking deleted successfully' })
    } catch (error) {
        console.error('Delete booking error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
