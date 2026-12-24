'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Mail, Phone, Loader2, Inbox, CheckCircle2, Archive, CalendarPlus, Plus } from 'lucide-react'
import { format } from 'date-fns'
import { ConvertInquiryModal, InviteButton, LogRequestModal } from '@/app/components/bookings/InquiryForms'

const STATUS_LABELS: Record<string, string> = {
    NEW: 'New',
    READ: 'Read',
    RESPONDED: 'Responded',
    CONVERTED: 'Booking Created',
    ARCHIVED: 'Archived',
}

interface Inquiry {
    id: string
    firstName: string
    lastName: string | null
    email: string
    phone: string | null
    message: string
    source: string | null
    status: string
    createdAt: string
    booking: { id: string; bookingNumber: string; contactId: string } | null
}

function statusBadgeClass(status: string) {
    switch (status) {
        case 'NEW':
            return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
        case 'READ':
            return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
        case 'RESPONDED':
        case 'CONVERTED':
            return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
        case 'ARCHIVED':
            return 'bg-muted text-muted-foreground border border-border'
        default:
            return 'bg-muted text-muted-foreground border border-border'
    }
}

export default function AdminInquiriesPage() {
    const [inquiries, setInquiries] = useState<Inquiry[]>([])
    const [loading, setLoading] = useState(true)
    const [statusFilter, setStatusFilter] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [logging, setLogging] = useState(false)
    const [converting, setConverting] = useState<Inquiry | null>(null)

    const fetchInquiries = async () => {
        setLoading(true)
        setError(null)
        try {
            const token = localStorage.getItem('token')
            const res = await fetch('/api/contact-inquiries', {
                headers: { Authorization: `Bearer ${token}` },
            })
            if (!res.ok) throw new Error('Unable to load inquiries.')
            const data = await res.json()
            setInquiries(Array.isArray(data.inquiries) ? data.inquiries : [])
        } catch (err) {
            console.error('Fetch inquiries failed:', err)
            setError('Failed to load website inquiries.')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchInquiries()
    }, [])

    const updateStatus = async (id: string, status: string) => {
        try {
            const token = localStorage.getItem('token')
            const res = await fetch(`/api/contact-inquiries/${id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ status }),
            })
            if (!res.ok) throw new Error('Update failed')
            setInquiries((prev) => prev.map((i) => (i.id === id ? { ...i, status } : i)))
        } catch (err) {
            console.error('Update inquiry status failed:', err)
        }
    }

    const visibleInquiries = useMemo(() => {
        return statusFilter ? inquiries.filter((i) => i.status === statusFilter) : inquiries
    }, [inquiries, statusFilter])

    const newCount = inquiries.filter((i) => i.status === 'NEW').length

    return (
        <div className="max-w-6xl mx-auto px-4 py-10 space-y-8">
            <header className="space-y-2">
                <p className="text-[10px] uppercase tracking-[0.5em] text-muted-foreground font-black">Website</p>
                <h1 className="text-3xl font-black text-foreground uppercase tracking-tight flex items-center gap-3">
                    <Inbox className="h-6 w-6 text-primary" /> Website Inquiries
                </h1>
                <p className="text-sm text-muted-foreground max-w-2xl">
                    Submissions from the public site&apos;s Contact, Request Coverage, and Request a Court Reporter forms land here. Log phone and email requests too, so every request follows the same path to a booking.
                </p>
                <button
                    onClick={() => setLogging(true)}
                    className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.3em] px-4 py-3 rounded-xl bg-primary text-primary-foreground"
                >
                    <Plus className="h-3.5 w-3.5" /> Log Phone / Email Request
                </button>
            </header>

            <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:flex lg:items-center">
                <div className="flex items-center gap-3 rounded-2xl border border-border p-4 bg-card min-w-[180px]">
                    <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                        <Mail className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                        <p className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">Total</p>
                        <p className="text-2xl font-black text-foreground">{inquiries.length}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border border-border p-4 bg-card min-w-[180px]">
                    <div className="h-10 w-10 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0">
                        <Inbox className="h-5 w-5 text-amber-600 dark:text-amber-300" />
                    </div>
                    <div>
                        <p className="text-[10px] uppercase tracking-[0.4em] text-muted-foreground">New</p>
                        <p className="text-2xl font-black text-foreground">{newCount}</p>
                    </div>
                </div>
                </div>
                <div className="flex items-center lg:justify-end">
                    <label className="relative w-full lg:w-[220px]">
                        <span className="sr-only">Filter by status</span>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="portal-select !py-3 !text-[11px] !font-semibold !tracking-wide"
                        >
                            <option value="">All statuses</option>
                            {Object.entries(STATUS_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>
                    </label>
                </div>
            </section>

            <section className="rounded-[2.5rem] p-6 border border-border bg-card space-y-4">
                {error && (
                    <div className="px-4 py-3 rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
                        {error}
                    </div>
                )}
                {notice && (
                    <div className="px-4 py-3 rounded-2xl text-sm font-semibold bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                        {notice}
                    </div>
                )}
                {loading ? (
                    <div className="py-12 flex items-center justify-center gap-3 text-sm text-muted-foreground uppercase tracking-[0.3em] font-black">
                        <Loader2 className="h-5 w-5 animate-spin text-primary" />
                        Loading inquiries...
                    </div>
                ) : visibleInquiries.length === 0 ? (
                    <div className="py-16 text-center text-sm text-muted-foreground uppercase tracking-[0.3em] font-black border border-dashed border-border rounded-[2rem]">
                        No inquiries yet.
                    </div>
                ) : (
                    <div className="grid gap-4">
                        {visibleInquiries.map((inquiry) => (
                            <div key={inquiry.id} className="flex flex-col gap-4 bg-background/60 dark:bg-background/40 border border-border rounded-2xl p-5">
                                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-black text-foreground uppercase tracking-tight">
                                            {inquiry.firstName} {inquiry.lastName || ''}
                                        </p>
                                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                                            <a href={`mailto:${inquiry.email}`} className="flex items-center gap-1 hover:text-primary hover:underline">
                                                <Mail className="h-3.5 w-3.5 text-primary/80" /> {inquiry.email}
                                            </a>
                                            {inquiry.phone && (
                                                <a href={`tel:${inquiry.phone}`} className="flex items-center gap-1 hover:text-primary hover:underline">
                                                    <Phone className="h-3.5 w-3.5 text-primary/80" /> {inquiry.phone}
                                                </a>
                                            )}
                                            <span>{format(new Date(inquiry.createdAt), 'MMM dd, yyyy h:mm a')}</span>
                                            {inquiry.source && <span>via {inquiry.source}</span>}
                                        </div>
                                    </div>
                                    <span className={`shrink-0 text-[9px] font-black uppercase tracking-[0.3em] px-3 py-1.5 rounded-full ${statusBadgeClass(inquiry.status)}`}>
                                        {STATUS_LABELS[inquiry.status] || inquiry.status}
                                    </span>
                                </div>
                                <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">{inquiry.message}</p>
                                <div className="flex flex-wrap gap-2">
                                    {inquiry.booking ? (
                                        <>
                                            <Link
                                                href={`/admin/bookings/${inquiry.booking.id}`}
                                                className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.3em] px-3 py-2 rounded-xl bg-primary text-primary-foreground"
                                            >
                                                View #{inquiry.booking.bookingNumber}
                                            </Link>
                                            <InviteButton
                                                contactId={inquiry.booking.contactId}
                                                className="text-[10px] font-black uppercase tracking-[0.3em] px-3 py-2 rounded-xl border border-border text-foreground hover:bg-muted disabled:opacity-60"
                                            />
                                        </>
                                    ) : (
                                        <button
                                            onClick={() => setConverting(inquiry)}
                                            className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.3em] px-3 py-2 rounded-xl bg-primary text-primary-foreground"
                                        >
                                            <CalendarPlus className="h-3.5 w-3.5" /> Create Booking
                                        </button>
                                    )}
                                    {!['READ', 'CONVERTED'].includes(inquiry.status) && (
                                        <button
                                            onClick={() => updateStatus(inquiry.id, 'READ')}
                                            className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.3em] px-3 py-2 rounded-xl border border-border text-foreground hover:bg-muted"
                                        >
                                            <CheckCircle2 className="h-3.5 w-3.5 text-sky-500" /> Mark Read
                                        </button>
                                    )}
                                    {!['RESPONDED', 'CONVERTED'].includes(inquiry.status) && (
                                        <button
                                            onClick={() => updateStatus(inquiry.id, 'RESPONDED')}
                                            className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.3em] px-3 py-2 rounded-xl border border-border text-foreground hover:bg-muted"
                                        >
                                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Mark Responded
                                        </button>
                                    )}
                                    {inquiry.status !== 'ARCHIVED' && (
                                        <button
                                            onClick={() => updateStatus(inquiry.id, 'ARCHIVED')}
                                            className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.3em] px-3 py-2 rounded-xl border border-border text-foreground hover:bg-muted"
                                        >
                                            <Archive className="h-3.5 w-3.5 text-muted-foreground" /> Archive
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {logging && (
                <LogRequestModal
                    onClose={() => setLogging(false)}
                    onSaved={() => {
                        setLogging(false)
                        setNotice('Request logged.')
                        fetchInquiries()
                    }}
                />
            )}
            {converting && (
                <ConvertInquiryModal
                    inquiry={converting}
                    onClose={() => setConverting(null)}
                    onConverted={(bookingNumber) => {
                        setConverting(null)
                        setNotice(`Booking #${bookingNumber} created.`)
                        fetchInquiries()
                    }}
                />
            )}
        </div>
    )
}
