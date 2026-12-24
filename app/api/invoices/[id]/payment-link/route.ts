/**
 * Stripe Checkout Payment Link Generator
 * Generates a per-invoice Stripe Checkout session and stores the link
 */

export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import Stripe from 'stripe'
import { amountDue, cardFee } from '@/lib/billing'
import { getAuth, isBookingClient, isStaff } from '@/lib/access'
import { cardPaymentsEnabled } from '@/lib/online-payments'

export async function POST(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        if (!cardPaymentsEnabled()) {
            return NextResponse.json({ error: 'Stripe not configured' }, { status: 503 })
        }

        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
            apiVersion: '2023-10-16' as any,
        })

        const invoice = await prisma.invoice.findUnique({
            where: { id: params.id },
            include: {
                contact: true,
                booking: { include: { service: true } },
            },
        })

        if (!invoice) {
            return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
        }
        if (!isStaff(payload) && !isBookingClient(invoice, payload)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        if (invoice.status === 'PAID') {
            return NextResponse.json({ error: 'Invoice already paid' }, { status: 400 })
        }

        if (invoice.status === 'DRAFT' && !isStaff(payload)) {
            return NextResponse.json({ error: 'This bill has not been issued yet' }, { status: 400 })
        }

        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://dubsonstenoservices.com'

        // Charge exactly what the bill says, plus the card fee it announces
        const line = (name: string, amount: number, description?: string) => ({
            price_data: {
                currency: 'usd',
                product_data: { name, description },
                unit_amount: Math.round(amount * 100),
            },
            quantity: 1,
        })
        const lineItems = [
            line(
                `Bill ${invoice.invoiceNumber}`,
                amountDue(invoice),
                `${invoice.booking.proceedingType} — booking ${invoice.booking.bookingNumber}`
            ),
            line('Card processing fee (3.5%)', cardFee(invoice)),
        ]

        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: lineItems,
            mode: 'payment',
            customer_email: invoice.contact.email,
            metadata: {
                invoiceId: invoice.id,
                invoiceNumber: invoice.invoiceNumber,
                bookingId: invoice.bookingId,
                contactId: invoice.contactId,
            },
            success_url: `${appUrl}/client/invoices/${invoice.id}?paid=1`,
            cancel_url: `${appUrl}/client/invoices/${invoice.id}`,
            payment_intent_data: {
                metadata: {
                    bookingId: invoice.bookingId,
                    invoiceId: invoice.id,
                },
            },
        })

        return NextResponse.json({
            url: session.url,
            sessionId: session.id,
        })

    } catch (error: any) {
        console.error('Stripe checkout session error:', error)
        return NextResponse.json({ error: error.message || 'Failed to create payment link' }, { status: 500 })
    }
}

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    // Return existing payment URL if already stored
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        const invoice = await prisma.invoice.findUnique({
            where: { id: params.id },
            include: { contact: { select: { email: true } } },
        })
        if (!invoice) return NextResponse.json({ error: 'Not found' }, { status: 404 })
        if (!isStaff(payload) && !isBookingClient(invoice, payload)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
        return NextResponse.json({ status: invoice.status, total: invoice.total })
    } catch (error) {
        return NextResponse.json({ error: 'Server error' }, { status: 500 })
    }
}
