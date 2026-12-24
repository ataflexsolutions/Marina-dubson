import { redirect } from 'next/navigation'

// Offers, payouts and claims live in the portal; this address is kept for old links.
export default function ReporterEarningsPage() {
    redirect('/reporter/portal?tab=rates')
}
