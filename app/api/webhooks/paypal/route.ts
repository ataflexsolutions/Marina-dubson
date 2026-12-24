export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { recordOnlinePayment } from '@/lib/record-payment'

const SIGNATURE_HEADERS = {
    auth_algo: 'paypal-auth-algo',
    cert_url: 'paypal-cert-url',
    transmission_id: 'paypal-transmission-id',
    transmission_sig: 'paypal-transmission-sig',
    transmission_time: 'paypal-transmission-time',
}

/** Asks PayPal whether it really sent this event. */
async function isFromPayPal(req: NextRequest, event: unknown, webhookId: string) {
    const signature = Object.fromEntries(
        Object.entries(SIGNATURE_HEADERS).map(([field, header]) => [field, req.headers.get(header)])
    )
    if (Object.values(signature).some((value) => !value)) return false

    const host = process.env.PAYPAL_MODE === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com'
    const credentials = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64')
    const tokenRes = await fetch(`${host}/v1/oauth2/token`, {
        method: 'POST',
        headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=client_credentials',
    })
    if (!tokenRes.ok) throw new Error(`PayPal sign-in failed (${tokenRes.status})`)
    const { access_token } = await tokenRes.json()

    const verifyRes = await fetch(`${host}/v1/notifications/verify-webhook-signature`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...signature, webhook_id: webhookId, webhook_event: event }),
    })
    if (!verifyRes.ok) throw new Error(`PayPal verification failed (${verifyRes.status})`)
    return (await verifyRes.json()).verification_status === 'SUCCESS'
}

/**
 * PayPal Webhook Handler
 * Requirement 7.2: Update Invoice -> Paid, Booking -> Confirmed on payment
 */
export async function POST(req: NextRequest) {
    const webhookId = process.env.PAYPAL_WEBHOOK_ID
    if (!webhookId || !process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET) {
        return NextResponse.json({ error: 'PayPal not configured' }, { status: 503 })
    }

    try {
        const event = await req.json()
        if (!(await isFromPayPal(req, event, webhookId))) {
            return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
        }

        // An approved order is not money received yet; only a completed capture is
        if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
            const { id, custom_id: bookingId, amount } = event.resource || {}
            if (bookingId && amount?.currency_code === 'USD') {
                await recordOnlinePayment({
                    bookingId,
                    amount: parseFloat(amount.value),
                    method: 'paypal',
                    transactionId: id,
                })
            }
        }
        return NextResponse.json({ received: true })
    } catch (error) {
        console.error('PayPal webhook error:', error)
        return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
    }
}
