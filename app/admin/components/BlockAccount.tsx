'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Ban, Loader2, ShieldCheck, X } from 'lucide-react'
import { BLOCKED_ACTIVE, BLOCKED_STATUSES } from '@/lib/account-block-text'

/** Signed-in admin's id, or null when the viewer is not an admin (only admins may block). */
function useAdminId() {
    const [adminId, setAdminId] = useState<string | null>(null)
    useEffect(() => {
        try {
            const user = JSON.parse(localStorage.getItem('user') || '{}')
            if (['ADMIN', 'SUPER_ADMIN'].includes(String(user.role || '').toUpperCase())) setAdminId(user.id || '')
        } catch { /* not signed in */ }
    }, [])
    return adminId
}

export const isBlocked = (status?: string | null) => BLOCKED_STATUSES.includes(status || '')

export function BlockBadge({ status }: { status?: string | null }) {
    if (!isBlocked(status)) return null
    return (
        <span
            title={status === BLOCKED_ACTIVE ? 'Blocked for new work; can still finish current jobs' : 'Blocked: cannot sign in'}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-500/10 text-[9px] font-semibold text-rose-600 uppercase tracking-wide border border-rose-200 dark:border-rose-500/20 whitespace-nowrap"
        >
            <Ban className="h-2.5 w-2.5" />
            {status === BLOCKED_ACTIVE ? 'Blocked · finishing jobs' : 'Blocked'}
        </span>
    )
}

/**
 * Block / Unblock with an "are you sure" step. Renders nothing for non-admins and on the
 * admin's own account.
 */
export function BlockButton({
    userId,
    name,
    status,
    onChange,
    variant = 'button',
}: {
    userId?: string | null
    name: string
    status?: string | null
    onChange: (status: string) => void
    variant?: 'button' | 'menu'
}) {
    const adminId = useAdminId()
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    if (adminId === null || !userId || userId === adminId) return null

    const blocked = isBlocked(status)
    const action = blocked ? 'unblock' : 'block'

    const submit = async () => {
        setBusy(true)
        setError('')
        try {
            const res = await fetch(`/api/admin/users/${userId}/block`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
                body: JSON.stringify({ action }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(data.error || `Could not ${action} this account.`)
            onChange(data.approvalStatus)
            setOpen(false)
        } catch (e: any) {
            setError(e.message)
        } finally {
            setBusy(false)
        }
    }

    const trigger =
        variant === 'menu' ? (
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setError(''); setOpen(true) }}
                className={`w-full flex items-center gap-2 px-3 py-2.5 text-left text-[10px] font-black uppercase tracking-widest ${blocked ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10' : 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10'}`}
            >
                {blocked ? <ShieldCheck className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />} {blocked ? 'Unblock' : 'Block'}
            </button>
        ) : (
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setError(''); setOpen(true) }}
                className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 px-3 py-2 rounded-lg border text-[10px] font-black uppercase tracking-widest transition-colors ${blocked ? 'border-emerald-200 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10' : 'border-rose-200 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10'}`}
            >
                {blocked ? <ShieldCheck className="h-3 w-3" /> : <Ban className="h-3 w-3" />} {blocked ? 'Unblock' : 'Block'}
            </button>
        )

    const modal = open && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-4" onClick={(e) => e.stopPropagation()}>
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !busy && setOpen(false)} />
            <div role="dialog" aria-modal="true" className="relative w-full max-w-md bg-card rounded-3xl p-8 shadow-2xl border border-border">
                <div className="flex items-start justify-between gap-4 mb-4">
                    <h2 className="text-lg font-black text-foreground uppercase tracking-tight">
                        {blocked ? 'Unblock' : 'Block'} {name}?
                    </h2>
                    <button type="button" onClick={() => setOpen(false)} disabled={busy} className="p-2 rounded-xl bg-muted text-muted-foreground"><X className="h-4 w-4" /></button>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">
                    {blocked
                        ? 'Are you sure? This account will be able to sign in and use the portal normally again.'
                        : 'Are you sure? If this account still has current jobs or unpaid bills, it can sign in only to finish them and will not see new jobs or make new bookings. Otherwise it cannot sign in at all. Nothing is deleted, and you can unblock it at any time.'}
                </p>
                {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
                <div className="mt-6 flex gap-3">
                    <button type="button" onClick={() => setOpen(false)} disabled={busy} className="flex-1 py-3 rounded-2xl bg-muted text-muted-foreground font-black text-[10px] uppercase tracking-widest border border-border">
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={submit}
                        disabled={busy}
                        className={`flex-1 py-3 rounded-2xl text-white font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50 ${blocked ? 'bg-emerald-600' : 'bg-rose-600'}`}
                    >
                        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Yes, {blocked ? 'Unblock' : 'Block'}
                    </button>
                </div>
            </div>
        </div>
    )

    return (
        <>
            {trigger}
            {modal && createPortal(modal, document.body)}
        </>
    )
}
