'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'

type VerifyResult = {
    ok: boolean
    data: {
        error?: string
        pendingApproval?: boolean
    }
}

/** Cache parsed JSON — Response.body can only be read once (Strict Mode remount). */
const verifyCache = new Map<string, Promise<VerifyResult>>()

function verifyEmail(token: string): Promise<VerifyResult> {
    const existing = verifyCache.get(token)
    if (existing) return existing

    const promise = fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
    })
        .then(async (res) => {
            const data = await res.json().catch(() => ({}))
            return { ok: res.ok, data }
        })
        .catch((err) => {
            verifyCache.delete(token)
            throw err
        })

    verifyCache.set(token, promise)
    return promise
}

function VerifyEmailInner() {
    const searchParams = useSearchParams()
    const token = searchParams.get('token')
    const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading')
    const [message, setMessage] = useState('Verifying your email…')
    const [pendingApproval, setPendingApproval] = useState(false)

    useEffect(() => {
        if (!token) {
            setStatus('error')
            setMessage('Missing verification token.')
            return
        }

        const cacheKey = `email-verified:${token}`
        try {
            const cached = sessionStorage.getItem(cacheKey)
            if (cached) {
                const parsed = JSON.parse(cached)
                setPendingApproval(Boolean(parsed.pendingApproval))
                setStatus('ok')
                setMessage(
                    parsed.pendingApproval
                        ? 'Email verified. Your reporter application is now waiting for admin approval.'
                        : 'Email verified. You can sign in to your account.'
                )
                return
            }
        } catch {
            /* ignore */
        }

        let alive = true

        ;(async () => {
            try {
                const result = await verifyEmail(token)
                if (!alive) return

                if (!result.ok) {
                    setStatus('error')
                    setMessage(result.data.error || 'Verification failed.')
                    return
                }

                try {
                    sessionStorage.setItem(
                        cacheKey,
                        JSON.stringify({ pendingApproval: Boolean(result.data.pendingApproval) })
                    )
                } catch {
                    /* ignore */
                }

                setPendingApproval(Boolean(result.data.pendingApproval))
                setStatus('ok')
                setMessage(
                    result.data.pendingApproval
                        ? 'Email verified. Your reporter application is now waiting for admin approval.'
                        : 'Email verified. You can sign in to your account.'
                )
            } catch {
                if (alive) {
                    setStatus('error')
                    setMessage('Could not reach the server. Please try again.')
                }
            }
        })()

        return () => {
            alive = false
        }
    }, [token])

    return (
        <div className="min-h-screen bg-[#020617] flex items-center justify-center p-6 font-poppins">
            <div className="w-full max-w-md rounded-[2rem] bg-white p-10 text-center shadow-2xl">
                {status === 'loading' && (
                    <>
                        <Loader2 className="mx-auto mb-6 h-10 w-10 animate-spin text-emerald-600" />
                        <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">Verifying</h1>
                        <p className="mt-3 text-sm font-medium text-slate-500">{message}</p>
                    </>
                )}
                {status === 'ok' && (
                    <>
                        <CheckCircle2 className="mx-auto mb-6 h-12 w-12 text-emerald-600" />
                        <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">Email verified</h1>
                        <p className="mt-3 text-sm font-medium text-slate-500">{message}</p>
                        <Link
                            href="/login"
                            className="mt-8 inline-flex rounded-xl bg-emerald-600 px-6 py-3 text-[10px] font-black uppercase tracking-widest text-white"
                        >
                            {pendingApproval ? 'Back to login' : 'Sign in'}
                        </Link>
                    </>
                )}
                {status === 'error' && (
                    <>
                        <AlertCircle className="mx-auto mb-6 h-12 w-12 text-rose-500" />
                        <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">Verification failed</h1>
                        <p className="mt-3 text-sm font-medium text-slate-500">{message}</p>
                        <Link
                            href="/register"
                            className="mt-8 inline-flex rounded-xl bg-slate-900 px-6 py-3 text-[10px] font-black uppercase tracking-widest text-white"
                        >
                            Try signup again
                        </Link>
                    </>
                )}
            </div>
        </div>
    )
}

export default function VerifyEmailPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#020617] flex items-center justify-center text-white">
                    <Loader2 className="h-8 w-8 animate-spin" />
                </div>
            }
        >
            <VerifyEmailInner />
        </Suspense>
    )
}
