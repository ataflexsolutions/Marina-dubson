/**
 * Card payments run through Stripe only once real Stripe keys are set. Until then a client
 * settles a bill with one click on the bill page and the office confirms the money arrived.
 */
export function cardPaymentsEnabled() {
    const key = process.env.STRIPE_SECRET_KEY || ''
    return /^sk_(test|live)_/.test(key) && !/your|xxx|placeholder|change/i.test(key)
}
