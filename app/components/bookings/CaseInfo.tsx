'use client'

import { useState } from 'react'
import { X } from 'lucide-react'

export const CASE_INFO_FIELDS = [
    { key: 'caseName', label: 'Case Name', placeholder: 'Smith v. Jones', multiline: false },
    { key: 'participantNames', label: 'Names & Spellings', placeholder: 'Attorneys, witnesses, parties — one per line', multiline: true },
    { key: 'keyTerms', label: 'Key Terms', placeholder: 'Technical, medical or industry terms', multiline: true },
    { key: 'exhibitNotes', label: 'Exhibits', placeholder: 'List of exhibits. Files can be uploaded under Documents.', multiline: true },
] as const

export type CaseInfo = Record<(typeof CASE_INFO_FIELDS)[number]['key'], string>

export const toCaseInfo = (booking?: any): CaseInfo => ({
    caseName: booking?.caseName || '',
    participantNames: booking?.participantNames || '',
    keyTerms: booking?.keyTerms || '',
    exhibitNotes: booking?.exhibitNotes || '',
})

export function CaseInfoFields({ value, onChange }: { value: CaseInfo; onChange: (value: CaseInfo) => void }) {
    return (
        <div className="grid grid-cols-1 gap-4">
            {CASE_INFO_FIELDS.map((field) => {
                const props = {
                    id: `case-info-${field.key}`,
                    value: value[field.key],
                    placeholder: field.placeholder,
                    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                        onChange({ ...value, [field.key]: e.target.value }),
                    className: `w-full p-4 rounded-2xl bg-muted/50 border border-border text-sm font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20 ${field.multiline ? 'min-h-[140px] resize-y' : ''}`,
                }
                return (
                    <div key={field.key} className="space-y-2">
                        <label htmlFor={props.id} className="text-[9px] font-black text-muted-foreground uppercase tracking-widest ml-2 block">{field.label}</label>
                        {field.multiline ? <textarea rows={6} {...props} /> : <input {...props} />}
                    </div>
                )
            })}
        </div>
    )
}

/** Read-only view. Renders nothing when the client has not shared anything yet. */
export function CaseInfoSummary({ booking }: { booking: any }) {
    const filled = CASE_INFO_FIELDS.filter((field) => booking?.[field.key])
    if (filled.length === 0) return null
    return (
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filled.map((field) => (
                <div key={field.key}>
                    <dt className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">{field.label}</dt>
                    <dd className="text-sm text-foreground whitespace-pre-line mt-1 break-words">{booking[field.key]}</dd>
                </div>
            ))}
        </dl>
    )
}

export function CaseInfoModal({ booking, onClose, onSaved }: {
    booking: any
    onClose: () => void
    onSaved: (updated: any) => void
}) {
    const [value, setValue] = useState(() => toCaseInfo(booking))
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')

    const save = async () => {
        setSaving(true)
        setError('')
        try {
            const res = await fetch(`/api/bookings/${booking.id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('token')}`,
                },
                body: JSON.stringify(value),
            })
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Unable to save case information')
            onSaved(data)
        } catch (err: any) {
            setError(err.message)
        } finally {
            setSaving(false)
        }
    }

    return (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="absolute inset-0 bg-background/80 backdrop-blur-md" onClick={onClose} />
            <div role="dialog" aria-label="Case information" className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-card rounded-[2rem] shadow-3xl border border-border overflow-hidden">
                <div className="flex items-center justify-between px-7 pt-7 pb-4 shrink-0">
                    <div>
                        <h3 className="text-sm font-black text-foreground uppercase tracking-tight">Case Information</h3>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">#{booking.bookingNumber} • Shared with your assigned reporter</p>
                    </div>
                    <button onClick={onClose} aria-label="Close" className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-all">
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto px-7 pb-2">
                    <CaseInfoFields value={value} onChange={setValue} />
                    {error && <p className="text-xs font-semibold text-rose-500 mt-3">{error}</p>}
                </div>
                <div className="flex gap-3 justify-end px-7 py-5 shrink-0 border-t border-border">
                    <button onClick={onClose} className="px-4 py-2.5 rounded-xl bg-muted border border-border text-muted-foreground text-[10px] font-black uppercase tracking-widest">Cancel</button>
                    <button onClick={save} disabled={saving} className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-widest disabled:opacity-60">
                        {saving ? 'Saving...' : 'Save'}
                    </button>
                </div>
            </div>
        </div>
    )
}
