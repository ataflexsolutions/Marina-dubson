'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
    Mail,
    Lock,
    User,
    Briefcase,
    Globe,
    ArrowRight,
    Loader2,
    CheckCircle2,
    ShieldCheck,
    AlertCircle,
    ChevronLeft,
    Eye,
    EyeOff,
} from 'lucide-react'

type ClientType = 'PRIVATE' | 'AGENCY'

const ROLE_LABEL: Record<string, string> = {
    PRIVATE: 'Private Client',
    AGENCY: 'Agency',
    REPORTER: 'Reporter',
}

export default function RegisterPage() {
    const router = useRouter()
    const [step, setStep] = useState(1)
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        role: 'CLIENT',
        clientType: 'PRIVATE' as ClientType,
    })
    const [showPassword, setShowPassword] = useState(false)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState(false)

    const selectedRoleKey = formData.role === 'REPORTER' ? 'REPORTER' : formData.clientType
    const selectedRoleLabel = ROLE_LABEL[selectedRoleKey]

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError('')

        if (formData.password.length < 8) {
            setError('Password must be at least 8 characters.')
            setLoading(false)
            return
        }

        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            })

            const data = await response.json()

            if (response.ok) {
                setSuccess(true)
            } else {
                setError(data.error || 'Registration failed. Please try again.')
            }
        } catch (err) {
            setError('Could not connect to the server. Please try again later.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-background flex flex-col justify-center items-center p-4 pb-28 font-poppins relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600"></div>

            <div className="w-full max-w-5xl relative z-10 animate-in fade-in slide-in-from-bottom-8 duration-700">
                <div className="text-center mb-8">
                    <Link
                        href="/"
                        className="inline-block px-6 py-2 rounded-2xl bg-card shadow-sm border border-border mb-6 font-black text-2xl bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent"
                    >
                        MARINA DUBSON
                    </Link>
                    <h1 className="text-3xl font-black text-foreground tracking-tight uppercase">Join the Platform</h1>
                    <p className="text-muted-foreground font-medium mt-2">Elite stenographic services for elite legal teams</p>
                </div>

                <div className="bg-card rounded-[3rem] shadow-2xl shadow-black/5 border border-border p-8 md:p-12">
                    {success ? (
                        <div className="text-center py-10 animate-in zoom-in-95">
                            <div className="h-24 w-24 bg-emerald-50 dark:bg-emerald-500/10 rounded-[2.5rem] flex items-center justify-center mx-auto mb-8 shadow-inner">
                                <CheckCircle2 className="h-12 w-12 text-emerald-500" />
                            </div>
                            <h2 className="text-2xl font-black text-foreground uppercase">Check Your Email</h2>
                            <p className="text-muted-foreground font-medium mt-3 max-w-sm mx-auto">
                                We sent a verification link. Confirm your email before signing in
                                {formData.role === 'REPORTER' ? ' — then admin can approve your application' : ''}.
                            </p>
                            <button
                                type="button"
                                onClick={() => router.push('/login')}
                                className="mt-8 text-blue-600 font-black text-xs uppercase tracking-widest hover:underline flex items-center justify-center gap-2 mx-auto"
                            >
                                Go to Login <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    ) : step === 1 ? (
                        <div className="space-y-8 animate-in fade-in transition-all duration-500">
                            <div className="text-center space-y-2">
                                <p className="text-[10px] font-black text-blue-600 uppercase tracking-[0.28em]">Step 1 of 2</p>
                                <h2 className="text-sm font-black text-muted-foreground uppercase tracking-[0.3em]">Select Your Account Purpose</h2>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
                                <RoleCard
                                    icon={<Globe className="h-10 w-10" />}
                                    title="Private Client"
                                    desc="Book reporters and manage case transcripts."
                                    active={formData.role === 'CLIENT' && formData.clientType === 'PRIVATE'}
                                    onClick={() => setFormData({ ...formData, role: 'CLIENT', clientType: 'PRIVATE' })}
                                    color="blue"
                                />
                                <RoleCard
                                    icon={<ShieldCheck className="h-10 w-10" />}
                                    title="Agency"
                                    desc="Manage coverage requests on behalf of your clients."
                                    active={formData.role === 'CLIENT' && formData.clientType === 'AGENCY'}
                                    onClick={() => setFormData({ ...formData, role: 'CLIENT', clientType: 'AGENCY' })}
                                    color="teal"
                                />
                                <RoleCard
                                    icon={<Briefcase className="h-10 w-10" />}
                                    title="Reporter"
                                    desc="Receive assignments and deliver excellence."
                                    active={formData.role === 'REPORTER'}
                                    onClick={() => setFormData({ ...formData, role: 'REPORTER' })}
                                    color="purple"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => setStep(2)}
                                className="w-full py-5 rounded-[1.5rem] bg-foreground text-background font-black text-xs uppercase tracking-[0.2em] hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center gap-4"
                            >
                                Continue to Information <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handleRegister} className="space-y-6 animate-in slide-in-from-right-8 duration-500">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-2">
                                <button
                                    type="button"
                                    onClick={() => { setStep(1); setError('') }}
                                    className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors group"
                                >
                                    <ChevronLeft className="h-4 w-4 group-hover:-translate-x-1 transition-transform" />
                                    Return to Role Selection
                                </button>
                                <p className="text-[10px] font-black uppercase tracking-[0.28em] text-blue-600">Step 2 of 2 · {selectedRoleLabel}</p>
                            </div>

                            {error && (
                                <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 flex items-center gap-3">
                                    <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0" />
                                    <p className="text-sm font-bold text-red-600 dark:text-red-400">{error}</p>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <label htmlFor="firstName" className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1">First Name</label>
                                    <div className="relative group">
                                        <User className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-focus-within:text-blue-500 transition-colors" />
                                        <input
                                            id="firstName"
                                            required
                                            autoComplete="given-name"
                                            value={formData.firstName}
                                            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                                            className="w-full pl-12 pr-4 py-4 rounded-2xl bg-muted border border-border text-foreground focus:bg-card focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-muted-foreground font-medium text-sm"
                                            placeholder="Jane"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor="lastName" className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1">Last Name</label>
                                    <input
                                        id="lastName"
                                        required
                                        autoComplete="family-name"
                                        value={formData.lastName}
                                        onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                                        className="w-full px-5 py-4 rounded-2xl bg-muted border border-border text-foreground focus:bg-card focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-muted-foreground font-medium text-sm"
                                        placeholder="Doe"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label htmlFor="email" className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1">Work Email</label>
                                <div className="relative group">
                                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-focus-within:text-blue-500 transition-colors" />
                                    <input
                                        id="email"
                                        type="email"
                                        required
                                        autoComplete="email"
                                        value={formData.email}
                                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                        className="w-full pl-12 pr-4 py-4 rounded-2xl bg-muted border border-border text-foreground focus:bg-card focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-muted-foreground font-medium text-sm"
                                        placeholder="jane.doe@firm.com"
                                    />
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label htmlFor="password" className="text-[10px] font-black text-muted-foreground uppercase tracking-widest ml-1">Secure Password</label>
                                <div className="relative group">
                                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground group-focus-within:text-blue-500 transition-colors" />
                                    <input
                                        id="password"
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        minLength={8}
                                        autoComplete="new-password"
                                        value={formData.password}
                                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                        className="w-full pl-12 pr-12 py-4 rounded-2xl bg-muted border border-border text-foreground focus:bg-card focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-muted-foreground font-medium text-sm"
                                        placeholder="At least 8 characters"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                                <p className="text-[9px] font-bold text-muted-foreground mt-2 uppercase tracking-tight text-right">Minimum 8 characters</p>
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full py-5 rounded-[1.5rem] bg-foreground text-background font-black text-xs uppercase tracking-[0.2em] hover:bg-blue-600 hover:text-white transition-all shadow-xl hover:shadow-blue-500/20 active:scale-95 disabled:opacity-50 flex items-center justify-center gap-4 mt-8"
                            >
                                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Complete Registration <ArrowRight className="h-4 w-4" /></>}
                            </button>
                        </form>
                    )}
                </div>

                <div className="mt-8 text-center pb-16">
                    <p className="text-sm font-medium text-muted-foreground capitalize">
                        Already have an account?{' '}
                        <Link href="/login" className="font-black text-blue-600 hover:text-blue-500 uppercase tracking-widest text-xs px-2">
                            Sign In
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    )
}

function RoleCard({ icon, title, desc, active, onClick, color }: any) {
    const themes: any = {
        blue: active ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-500/10 shadow-lg shadow-blue-500/10' : 'border-border hover:border-blue-300 dark:hover:border-blue-500/40 bg-card',
        purple: active ? 'border-purple-500 bg-purple-50/50 dark:bg-purple-500/10 shadow-lg shadow-purple-500/10' : 'border-border hover:border-purple-300 dark:hover:border-purple-500/40 bg-card',
        teal: active ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-500/10 shadow-lg shadow-emerald-500/10' : 'border-border hover:border-emerald-300 dark:hover:border-emerald-500/40 bg-card',
    }
    const iconThemes: any = {
        blue: active ? 'text-blue-600' : 'text-muted-foreground',
        purple: active ? 'text-purple-600' : 'text-muted-foreground',
        teal: active ? 'text-emerald-600' : 'text-muted-foreground',
    }

    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={active}
            className={`p-8 rounded-[2rem] border-2 transition-all text-left flex flex-col group ${themes[color]}`}
        >
            <div className={`mb-6 transition-transform group-hover:scale-110 ${iconThemes[color]}`}>
                {icon}
            </div>
            <h3 className={`text-lg font-black uppercase tracking-tight mb-2 ${active ? 'text-foreground' : 'text-muted-foreground'}`}>{title}</h3>
            <p className="text-sm text-muted-foreground font-medium leading-relaxed">{desc}</p>
            {active && (
                <div className="mt-4 h-6 w-6 bg-card rounded-full flex items-center justify-center shadow-sm border border-border">
                    <CheckCircle2 className={`h-4 w-4 ${iconThemes[color]}`} />
                </div>
            )}
        </button>
    )
}
