export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { amountDue } from '@/lib/billing'
import { getAuth, isBookingClient, isStaff } from '@/lib/access'
import { cardPaymentsEnabled } from '@/lib/online-payments'
import { recordOnlinePayment } from '@/lib/record-payment'

/** One-click "Settle Bill" used while card payments (Stripe) are switched off. */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const payload = getAuth(request)
        if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

        const invoice = await prisma.invoice.findUnique({
            where: { id: params.id },
            include: { contact: true },
        })
        if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
        if (!isStaff(payload) && !isBookingClient(invoice, payload)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }
        if (cardPaymentsEnabled()) {
            return NextResponse.json({ error: 'Please pay this bill by card.' }, { status: 409 })
        }
        if (invoice.status === 'PAID') return NextResponse.json({ error: 'This bill is already paid.' }, { status: 409 })
        if (!['SENT', 'OVERDUE'].includes(invoice.status) || !invoice.bookingId) {
            return NextResponse.json({ error: 'This bill cannot be paid yet.' }, { status: 400 })
        }

        await recordOnlinePayment({
            bookingId: invoice.bookingId,
            amount: amountDue(invoice),
            method: 'portal',
            transactionId: `portal-${invoice.id}`,
        })
        const updated = await prisma.invoice.findUnique({ where: { id: invoice.id } })
        return NextResponse.json({ status: updated?.status, paidAt: updated?.paidAt })
    } catch (error) {
        console.error('Portal payment failed:', error)
        return NextResponse.json({ error: 'Payment could not be recorded' }, { status: 500 })
    }
}
