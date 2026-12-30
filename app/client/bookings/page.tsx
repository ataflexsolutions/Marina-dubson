'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function ClientBookingsPage() {
    const router = useRouter()

    useEffect(() => {
        router.replace('/client/portal?tab=bookings')
    }, [router])

    return (
        <div className="min-h-[50vh] flex items-center justify-center text-sm text-muted-foreground">
            Opening My Bookings…
        </div>
    )
}
