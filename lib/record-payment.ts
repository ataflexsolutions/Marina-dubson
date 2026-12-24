import prisma from '@/lib/prisma'
import { notifyAdmins } from '@/lib/admin-notifications'
import { amountDue } from '@/lib/billing'
import { PRE_CONFIRMED_STATUSES } from '@/lib/booking-status'
import { integrationOrchestrator } from '@/lib/integration-orchestrator'

/**
 * Records an online payment reported by a verified Stripe or PayPal webhook, or a client's
 * one-click "Settle Bill" while card payments are off ('portal': the office confirms the money). Throws if our own
 * database cannot be updated, so the provider sends the event again; a Zoho failure is only logged.
 */
export async function recordOnlinePayment(payment: {
    bookingId: string
    amount: number
    method: 'stripe' | 'paypal' | 'portal'
    transactionId: string
}) {
    const { bookingId, amount, method, transactionId } = payment
    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { invoice: true } })
    if (!booking) {
        console.error(`Payment ${transactionId} is for an unknown booking: ${bookingId}`)
        return
    }

    const alert = (title: string, body: string) =>
        notifyAdmins({
            type: 'PAYMENT',
            title,
            body,
            href: booking.invoice ? `/admin/invoices/${booking.invoice.id}` : `/admin/bookings?id=${bookingId}`,
            entityType: 'booking',
            entityId: bookingId,
        })

    const { invoice } = booking
    let due = amount
    if (invoice) {
        if (invoice.status === 'PAID') {
            // Providers repeat events, so only a different transaction is worth a warning
            if (![invoice.stripePaymentId, invoice.paypalPaymentId].includes(transactionId)) {
                await alert(`Second payment on ${invoice.invoiceNumber}`, `$${amount.toFixed(2)} via ${method}. This bill was already paid.`)
            }
            return
        }

        due = amountDue(invoice)
        if (amount < due) {
            await alert(
                `Payment does not cover ${invoice.invoiceNumber}`,
                `$${amount.toFixed(2)} received via ${method}, $${due.toFixed(2)} due. The bill was left open.`
            )
            return
        }

        await prisma.invoice.update({
            where: { id: invoice.id },
            data: {
                status: 'PAID',
                paidAt: new Date(),
                paymentMethod: method,
                processingFee: Math.round((amount - due) * 100) / 100,
                total: amount,
                ...(method === 'stripe' ? { stripePaymentId: transactionId } : method === 'paypal' ? { paypalPaymentId: transactionId } : {}),
            },
        })
    }

    await prisma.booking.update({ where: { id: bookingId }, data: { invoiceStatus: 'PAID' } })
    // Requirement 7.2: Booking -> Confirmed, but only forwards: a payment must not reopen a
    // COMPLETED job or revive a CANCELLED one.
    await prisma.booking.updateMany({
        where: { id: bookingId, bookingStatus: { in: PRE_CONFIRMED_STATUSES } },
        data: { bookingStatus: 'CONFIRMED' },
    })
    if (method === 'portal') {
        await alert(
            `Client marked ${invoice?.invoiceNumber || booking.bookingNumber} as paid`,
            `$${amount.toFixed(2)} settled from the client portal. Please confirm the money arrived (check/ACH).`
        )
        return // unverified, so it is not posted to Zoho Books
    }
    await alert(`Payment received — ${invoice?.invoiceNumber || booking.bookingNumber}`, `$${amount.toFixed(2)} via ${method}`)

    try {
        // Zoho holds the bill without the card fee and rejects an overpayment
        await integrationOrchestrator.recordPayment(bookingId, {
            amount: due,
            paymentMethod: method,
            transactionId,
            paidAt: new Date().toISOString(),
        })
    } catch (error) {
        console.error(`Zoho payment sync failed for booking ${bookingId}:`, error)
    }
}
