'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

const inputClass = 'w-full p-3 rounded-xl bg-muted/50 border border-border text-sm font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20'
const labelClass = 'text-[9px] font-black text-muted-foreground uppercase tracking-widest ml-1 block mb-1'

const authHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token')}`,
})

async function post(url: string, body: unknown) {
    const res = await fetch(url, { method: 'POST', headers: authHeaders(), body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Request failed')
    return data
}

function FormModal({ title, subtitle, submitLabel, onClose, onSubmit, children }: {
    title: string
    subtitle: string
    submitLabel: string
    onClose: () => void
    onSubmit: () => Promise<void>
    children: React.ReactNode
}) {
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    return (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-background/80 backdrop-blur-md" onClick={onClose} />
            <form
                role="dialog"
                aria-label={title}
                className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto bg-card rounded-[2rem] p-7 shadow-3xl border border-border"
                onSubmit={async (e) => {
                    e.preventDefault()
                    setSaving(true)
                    setError('')
                    try {
                        await onSubmit()
                    } catch (err: any) {
                        setError(err.message)
                        setSaving(false)
                    }
                }}
            >
                <div className="flex items-center justify-between mb-5">
                    <div>
                        <h3 className="text-sm font-black text-foreground uppercase tracking-tight">{title}</h3>
                        <p className="text-xs text-muted-foreground">{subtitle}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground">
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
                {error && <p className="text-xs font-semibold text-rose-500 mt-4">{error}</p>}
                <div className="flex gap-3 justify-end mt-6">
                    <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl bg-muted border border-border text-muted-foreground text-[10px] font-black uppercase tracking-widest">Cancel</button>
                    <button type="submit" disabled={saving} className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-widest disabled:opacity-60">
                        {saving ? 'Saving...' : submitLabel}
                    </button>
                </div>
            </form>
        </div>
    )
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
    return (
        <label className={wide ? 'sm:col-span-2' : ''}>
            <span className={labelClass}>{label}</span>
            {children}
        </label>
    )
}

/** Records a request that came in by phone or email, so it follows the same path as a website inquiry. */
export function LogRequestModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    const [form, setForm] = useState({ source: 'Phone', firstName: '', lastName: '', email: '', phone: '', message: '' })
    const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setForm((prev) => ({ ...prev, [key]: e.target.value }))

    return (
        <FormModal
            title="Log Phone / Email Request"
            subtitle="It will appear in this inbox, ready to become a booking."
            submitLabel="Log Request"
            onClose={onClose}
            onSubmit={async () => {
                await post('/api/contact-inquiries', form)
                onSaved()
            }}
        >
            <Field label="Received by" wide>
                <select className={inputClass} value={form.source} onChange={set('source')}>
                    <option value="Phone">Phone</option>
                    <option value="Email">Email</option>
                </select>
            </Field>
            <Field label="First name"><input required className={inputClass} value={form.firstName} onChange={set('firstName')} /></Field>
            <Field label="Last name"><input className={inputClass} value={form.lastName} onChange={set('lastName')} /></Field>
            <Field label="Email"><input required type="email" className={inputClass} value={form.email} onChange={set('email')} /></Field>
            <Field label="Phone"><input className={inputClass} value={form.phone} onChange={set('phone')} /></Field>
            <Field label="What they need" wide><textarea required rows={4} className={inputClass} value={form.message} onChange={set('message')} /></Field>
        </FormModal>
    )
}

export function ConvertInquiryModal({ inquiry, onClose, onConverted }: {
    inquiry: any
    onClose: () => void
    onConverted: (bookingNumber: string) => void
}) {
    const [services, setServices] = useState<any[]>([])
    const [form, setForm] = useState({
        serviceId: '',
        bookingDate: '',
        bookingTime: '09:00',
        appearanceType: 'REMOTE',
        location: '',
        clientType: 'PRIVATE',
        companyName: '',
        specialRequirements: inquiry.message || '',
        destination: 'REVIEW',
    })
    const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setForm((prev) => ({ ...prev, [key]: e.target.value }))

    useEffect(() => {
        fetch('/api/services', { headers: authHeaders() })
            .then((res) => res.json())
            .then((data) => setServices(Array.isArray(data.services) ? data.services : []))
            .catch(() => setServices([]))
    }, [])

    return (
        <FormModal
            title="Create Booking"
            subtitle={`${inquiry.firstName} ${inquiry.lastName || ''} • ${inquiry.email}`}
            submitLabel="Create Booking"
            onClose={onClose}
            onSubmit={async () => {
                const { booking } = await post(`/api/contact-inquiries/${inquiry.id}/convert`, form)
                onConverted(booking.bookingNumber)
            }}
        >
            <Field label="Service" wide>
                <select required className={inputClass} value={form.serviceId} onChange={set('serviceId')}>
                    <option value="">Select a service</option>
                    {services.map((s) => <option key={s.id} value={s.id}>{s.serviceName}</option>)}
                </select>
            </Field>
            <Field label="Date"><input required type="date" className={inputClass} value={form.bookingDate} onChange={set('bookingDate')} /></Field>
            <Field label="Time"><input required type="time" className={inputClass} value={form.bookingTime} onChange={set('bookingTime')} /></Field>
            <Field label="Appearance">
                <select className={inputClass} value={form.appearanceType} onChange={set('appearanceType')}>
                    <option value="REMOTE">Remote</option>
                    <option value="IN_PERSON">In person</option>
                </select>
            </Field>
            <Field label="Address or meeting link"><input className={inputClass} value={form.location} onChange={set('location')} /></Field>
            <Field label="Client type (new clients)">
                <select className={inputClass} value={form.clientType} onChange={set('clientType')}>
                    <option value="PRIVATE">Private</option>
                    <option value="AGENCY">Agency</option>
                </select>
            </Field>
            <Field label="Company (new clients)"><input className={inputClass} value={form.companyName} onChange={set('companyName')} /></Field>
            <Field label="Requirements" wide><textarea rows={3} className={inputClass} value={form.specialRequirements} onChange={set('specialRequirements')} /></Field>
            <Field label="What happens next" wide>
                <select className={inputClass} value={form.destination} onChange={set('destination')}>
                    <option value="REVIEW">Keep for review</option>
                    <option value="SELF">I will take this job</option>
                    <option value="MARKET">Post to the jobs board</option>
                </select>
            </Field>
        </FormModal>
    )
}

/** Emails a client a link to create their portal account. */
export function InviteButton({ contactId, className }: { contactId: string; className?: string }) {
    const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
    const invite = async () => {
        if (!confirm('Email this client an invitation to create their portal account?')) return
        setState('sending')
        try {
            await post('/api/admin/invites', { contactId })
            setState('sent')
        } catch (err: any) {
            alert(err.message)
            setState('idle')
        }
    }
    return (
        <button type="button" onClick={invite} disabled={state !== 'idle'} className={className}>
            {state === 'sent' ? 'Invitation Sent' : state === 'sending' ? 'Sending...' : 'Invite to Portal'}
        </button>
    )
}
