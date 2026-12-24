import { redirect } from 'next/navigation'

// Transcript delivery lives in the portal; this address is kept for old links.
export default function ReporterUploadPage() {
    redirect('/reporter/portal?tab=upload')
}
