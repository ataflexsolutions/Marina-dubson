'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Calendar, Clock, Download, FileText, MapPin, User } from 'lucide-react'
import { format } from 'date-fns'
import { documentCategoryLabel } from '@/lib/document-categories'
import { isClientConfirmable } from '@/lib/booking-status'

export default function ClientBookingDetailPage() {
    const params = useParams()
    const router = useRouter()
    const bookingId = String(params.id || '')
    const [booking, setBooking] = useState<any>(null)
    const [documents, setDocuments] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    useEffect(() => {
        const load = async () => {
            const token = localStorage.getItem('token')
            if (!token) {
                router.push('/login')
                return
            }
            try {
                const [bookingRes, docsRes] = await Promise.all([
                    fetch(`/api/bookings/${bookingId}`, {
                        cache: 'no-store',
                        headers: { Authorization: `Bearer ${token}` },
                    }),
                    fetch(`/api/documents?bookingId=${bookingId}`, {
                        cache: 'no-store',
                        headers: { Authorization: `Bearer ${token}` },
                    }),
                ])
                const bookingData = await bookingRes.json()
                const docsData = await docsRes.json()
                if (!bookingRes.ok) {
                    setError(bookingData.error || 'This case could not be loaded.')
                    return
                }
                setBooking(bookingData)
                setDocuments(Array.isArray(docsData.documents) ? docsData.documents : [])
            } catch {
                setError('This case could not be loaded.')
            } finally {
                setLoading(false)
            }
        }
        if (bookingId) load()
    }, [bookingId, router])

    if (loading) {
        return (
            <div className="min-h-[50vh] flex items-center justify-center text-sm text-muted-foreground">
                Loading case details…
            </div>
        )
    }

    if (error || !booking) {
        return (
            <div className="max-w-3xl mx-auto px-6 py-16 text-center space-y-4">
                <p className="text-sm text-muted-foreground">{error || 'Case not found.'}</p>
                <Link href="/client/portal?tab=bookings" className="text-primary text-sm font-semibold hover:underline">
                    Back to My Bookings
                </Link>
            </div>
        )
    }

    const details = [
        { label: 'Date', value: booking.bookingDate ? format(new Date(booking.bookingDate), 'EEEE, MMMM d, yyyy') : 'TBD', icon: Calendar },
        { label: 'Time', value: booking.bookingTime || 'TBD', icon: Clock },
        { label: 'Location', value: booking.location || booking.venue || booking.appearanceType || 'TBD', icon: MapPin },
        {
            label: 'Reporter',
            value: booking.reporter ? `${booking.reporter.firstName} ${booking.reporter.lastName}` : 'Pending assignment',
            icon: User,
        },
    ]

    return (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <Link href="/client/portal?tab=bookings" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-4 w-4" /> Back to My Bookings
            </Link>

            <div className="bg-card border border-border rounded-3xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-primary">{booking.bookingNumber}</p>
                        <h1 className="text-3xl font-black text-foreground uppercase tracking-tight mt-1">
                            {booking.service?.serviceName || booking.proceedingType}
                        </h1>
                        <p className="text-sm text-muted-foreground mt-2">{booking.caseName || 'Case details and documents'}</p>
                    </div>
                    <span className="px-4 py-2 rounded-xl bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest border border-primary/20">
                        {booking.bookingStatus}
                    </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {details.map((item) => (
                        <div key={item.label} className="p-4 rounded-2xl bg-muted/40 border border-border">
                            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mb-1">{item.label}</p>
                            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <item.icon className="h-4 w-4 text-primary" />
                                {item.value}
                            </p>
                        </div>
                    ))}
                </div>

                {(booking.participantNames || booking.keyTerms || booking.exhibitNotes || booking.specialRequirements) && (
                    <div className="space-y-3">
                        <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Case information</h2>
                        {booking.participantNames && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{booking.participantNames}</p>}
                        {booking.keyTerms && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{booking.keyTerms}</p>}
                        {booking.exhibitNotes && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{booking.exhibitNotes}</p>}
                        {booking.specialRequirements && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{booking.specialRequirements}</p>}
                    </div>
                )}

                {isClientConfirmable(booking.bookingStatus) && (
                    <Link href={`/client/confirm/${booking.id}`} className="inline-flex text-sm font-semibold text-primary hover:underline">
                        Confirm this case
                    </Link>
                )}
            </div>

            <div className="bg-card border border-border rounded-3xl p-6 sm:p-8 space-y-4">
                <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Documents</h2>
                {documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No documents are attached to this case yet.</p>
                ) : (
                    <div className="space-y-3">
                        {documents.map((doc) => (
                            <div key={doc.id} className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-border">
                                <div className="flex items-center gap-3 min-w-0">
                                    <FileText className="h-5 w-5 text-primary shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold text-foreground truncate">{doc.fileName}</p>
                                        <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{documentCategoryLabel(doc.category)}</p>
                                    </div>
                                </div>
                                <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-primary inline-flex items-center gap-1">
                                    Download <Download className="h-4 w-4" />
                                </a>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}
