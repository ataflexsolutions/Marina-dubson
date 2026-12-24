export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { recordOnlinePayment } from '@/lib/record-payment'

export async function POST(req: NextRequest) {
    const secretKey = process.env.STRIPE_SECRET_KEY
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
    if (!secretKey || !webhookSecret) {
        return NextResponse.json({ error: 'Stripe not configured' }, { status: 503 })
    }

    const body = await req.text()
    const signature = req.headers.get('stripe-signature') || ''
    let event: Stripe.Event
    try {
        const stripe = new Stripe(secretKey, { apiVersion: '2023-10-16' as any })
        event = stripe.webhooks.constructEvent(body, signature, webhookSecret)
    } catch (err: any) {
        console.error(`Webhook signature verification failed: ${err.message}`)
        return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
    }

    if (event.type === 'payment_intent.succeeded') {
        const paymentIntent = event.data.object as Stripe.PaymentIntent
        const bookingId = paymentIntent.metadata.bookingId
        if (bookingId) {
            try {
                await recordOnlinePayment({
                    bookingId,
                    amount: paymentIntent.amount / 100, // Convert from cents
                    method: 'stripe',
                    transactionId: paymentIntent.id,
                })
            } catch (error) {
                console.error(`Failed to record payment for booking ${bookingId}:`, error)
                // A non-2xx answer makes Stripe retry
                return NextResponse.json({ error: 'Payment could not be recorded' }, { status: 500 })
            }
        }
    }

    return NextResponse.json({ received: true })
}
