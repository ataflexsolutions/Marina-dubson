export const CARD_FEE_RATE = 0.035

type InvoiceAmounts = { total: number; processingFee?: number | null }

const cents = (value: number) => Math.round(value * 100) / 100

/**
 * What the bill costs before any card fee. Based on the stored total, because that is the
 * only figure that includes the minimum booking fee, late fees and manual adjustments.
 */
export const amountDue = (invoice: InvoiceAmounts) => cents(invoice.total - (invoice.processingFee || 0))

export const cardFee = (invoice: InvoiceAmounts) => cents(amountDue(invoice) * CARD_FEE_RATE)

const BASE_FEES = ['appearanceFee', 'congestionFee', 'extraCertOriginalFee']
const EXTRA_FEES = [
    'realtimeFee', 'roughFee', 'videographerFee', 'interpreterFee', 'expertFee', 'readAndSignFee', 'miniFee',
    'indexFee', 'afterHoursFee', 'waitTimeFee', 'cartFee', 'paperDeliveryFee', 'locationBaseFee',
    'preBilledReviewFee', 'expediteFee', 'cancellationFee',
]

/** Changes fees on a bill and moves the subtotal and total by the same amount. */
export function applyBillEdit<T extends Record<string, any>>(bill: T, changes: Partial<T>): T {
    const num = (value: unknown) => Number(value) || 0
    const sum = (item: Record<string, any>, keys: string[]) => keys.reduce((total, key) => total + num(item[key]), 0)
    const baseOf = (item: Record<string, any>) =>
        num(item.pages) * (num(item.pageRate) * num(item.originalCopies) + num(item.copyRate) * num(item.additionalCopies)) +
        sum(item, BASE_FEES)
    const minimumGap = (item: Record<string, any>) => Math.max(0, num(item.minimumFee) - baseOf(item))

    const next = { ...bill, ...changes }
    const change = baseOf(next) + sum(next, EXTRA_FEES) - baseOf(bill) - sum(bill, EXTRA_FEES)
    return {
        ...next,
        subtotal: cents(num(bill.subtotal) + change),
        total: cents(num(bill.total) + change + minimumGap(next) - minimumGap(bill)),
    }
}
