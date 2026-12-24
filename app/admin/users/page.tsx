'use client'

import { useCallback, useEffect, useState } from 'react'
import {
    Loader2,
    Search,
    UserPlus,
    ShieldCheck,
    Users,
} from 'lucide-react'
import { BlockBadge, BlockButton } from '../components/BlockAccount'

const ROLE_FILTERS = ['All Roles', 'CLIENT', 'AGENCY', 'REPORTER', 'STAFF', 'MANAGER', 'ADMIN']
const CLIENT_TYPE_FILTERS = ['All Clients', 'PRIVATE', 'AGENCY']
const ADMIN_ROLE_OPTIONS = ['CLIENT', 'AGENCY', 'REPORTER', 'STAFF', 'MANAGER', 'ADMIN']

const DEFAULT_FORM = {
    firstName: '',
    lastName: '',
    email: '',
    company: '',
    role: 'CLIENT',
    clientType: 'PRIVATE',
    password: '',
}

type FormState = typeof DEFAULT_FORM

export default function AdminUserRegistryPage() {
    const [users, setUsers] = useState<any[]>([])
    const [filters, setFilters] = useState({
        role: 'All Roles',
        clientType: 'All Clients',
        search: '',
    })
    const [loadingUsers, setLoadingUsers] = useState(true)
    const [creating, setCreating] = useState(false)
    const [form, setForm] = useState<FormState>({ ...DEFAULT_FORM })
    const [statusHint, setStatusHint] = useState('')
    const [errorMessage, setErrorMessage] = useState('')
    const [tempPassword, setTempPassword] = useState<string | null>(null)

    const showClientTypeSelect = form.role === 'CLIENT' || form.role === 'AGENCY'

    const fetchUsers = useCallback(async () => {
        setLoadingUsers(true)
        setErrorMessage('')
        try {
            const token = localStorage.getItem('token')
            if (!token) {
                window.location.href = '/login'
                return
            }
            const query = new URLSearchParams()
            if (filters.role !== 'All Roles') query.set('role', filters.role)
            if (filters.clientType !== 'All Clients') query.set('clientType', filters.clientType)
            if (filters.search.trim()) query.set('search', filters.search.trim())

            const resp = await fetch(`/api/admin/users?${query.toString()}`, {
                headers: { Authorization: `Bearer ${token}` },
            })

            if (!resp.ok) {
                if (resp.status === 401) {
                    window.location.href = '/login'
                    return
                }
                const body = await resp.json().catch(() => null)
                throw new Error(body?.error || 'Unable to load user directory.')
            }

            const data = await resp.json()
            setUsers(Array.isArray(data.users) ? data.users : [])
        } catch (error: any) {
            console.error('User fetch failure:', error)
            setErrorMessage(error.message || 'Unable to load user directory.')
        } finally {
            setLoadingUsers(false)
        }
    }, [filters.role, filters.clientType, filters.search])

    useEffect(() => {
        fetchUsers()
    }, [fetchUsers])

    const handleFormChange = (field: keyof FormState, value: string) => {
        setForm((prev) => ({ ...prev, [field]: value }))
        setStatusHint('')
        setTempPassword(null)
    }

    const handleRoleChange = (value: string) => {
        setForm((prev) => ({
            ...prev,
            role: value,
            clientType: value === 'AGENCY' ? 'AGENCY' : prev.clientType || 'PRIVATE',
        }))
        setStatusHint('')
        setTempPassword(null)
    }

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault()
        setCreating(true)
        setErrorMessage('')
        setStatusHint('')
        setTempPassword(null)

        try {
            const token = localStorage.getItem('token')
            if (!token) {
                window.location.href = '/login'
                return
            }

            const payload: Record<string, unknown> = {
                firstName: form.firstName.trim(),
                lastName: form.lastName.trim(),
                email: form.email.trim(),
                role: form.role,
                company: form.company.trim() || undefined,
            }
            if (showClientTypeSelect) payload.clientType = form.clientType
            if (form.password.trim()) payload.password = form.password.trim()

            const resp = await fetch('/api/admin/users', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(payload),
            })
            const body = await resp.json().catch(() => ({}))
            if (!resp.ok) throw new Error(body.error || 'Unable to create this account.')

            setStatusHint(`Created ${form.firstName} ${form.lastName}.`)
            if (body.temporaryPassword) setTempPassword(body.temporaryPassword)
            setForm({ ...DEFAULT_FORM })
            await fetchUsers()
        } catch (error: any) {
            setErrorMessage(error.message || 'Unable to create this account.')
        } finally {
            setCreating(false)
        }
    }

    return (
        <div className="portal-page">
            <header className="space-y-1">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">CRM</p>
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground flex items-center gap-2">
                    <ShieldCheck className="h-6 w-6 text-primary" /> User Accounts
                </h1>
                <p className="text-sm text-muted-foreground max-w-2xl">
                    Create and find reporters, clients, agencies, and staff.
                </p>
            </header>

            <div className="grid gap-6 lg:grid-cols-[320px,minmax(0,1fr)]">
                <section className="portal-card p-5 space-y-4 h-fit">
                    <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                        <UserPlus className="h-4 w-4" />
                        Create account
                    </div>

                    <form className="space-y-3" onSubmit={handleSubmit}>
                        <div className="grid grid-cols-2 gap-2">
                            <input value={form.firstName} onChange={(e) => handleFormChange('firstName', e.target.value)} placeholder="First name" required className="luxury-input" />
                            <input value={form.lastName} onChange={(e) => handleFormChange('lastName', e.target.value)} placeholder="Last name" required className="luxury-input" />
                        </div>
                        <input value={form.email} onChange={(e) => handleFormChange('email', e.target.value)} placeholder="Email" type="email" required className="luxury-input" />
                        <input value={form.company} onChange={(e) => handleFormChange('company', e.target.value)} placeholder="Company (optional)" className="luxury-input" />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <select value={form.role} onChange={(e) => handleRoleChange(e.target.value)} className="portal-select">
                                {ADMIN_ROLE_OPTIONS.map((role) => (
                                    <option key={role} value={role}>{role}</option>
                                ))}
                            </select>
                            {showClientTypeSelect ? (
                                <select value={form.clientType} onChange={(e) => handleFormChange('clientType', e.target.value)} className="portal-select">
                                    <option value="PRIVATE">Private</option>
                                    <option value="AGENCY">Agency</option>
                                </select>
                            ) : (
                                <div className="text-xs text-muted-foreground py-3 px-3 rounded-xl border border-border bg-muted/50 text-center">
                                    No client type
                                </div>
                            )}
                        </div>
                        <input value={form.password} onChange={(e) => handleFormChange('password', e.target.value)} type="password" placeholder="Temp password (optional)" className="luxury-input" />
                        <p className="text-xs text-muted-foreground">Leave password blank to auto-generate.</p>
                        <button type="submit" disabled={creating} className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2">
                            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create account'}
                        </button>
                        {statusHint && <p className="text-sm text-emerald-600 dark:text-emerald-400">{statusHint}</p>}
                        {tempPassword && (
                            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-sm text-emerald-700 dark:text-emerald-300">
                                Temporary password: <span className="font-semibold">{tempPassword}</span>
                            </div>
                        )}
                        {errorMessage && <p className="text-sm text-rose-500">{errorMessage}</p>}
                    </form>
                </section>

                <section className="space-y-3">
                    <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
                        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                            <Users className="h-4 w-4" /> Directory
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-[minmax(220px,1fr)_160px_160px] 2xl:grid-cols-[minmax(260px,1fr)_170px_170px] gap-2 w-full 2xl:w-auto">
                            <div className="flex items-center gap-2 border border-border rounded-xl px-3 py-2 bg-card min-w-0">
                                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                                <input
                                    value={filters.search}
                                    onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                                    placeholder="Search name or email"
                                    className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none w-full"
                                />
                            </div>
                            <select value={filters.role} onChange={(e) => setFilters((prev) => ({ ...prev, role: e.target.value }))} className="portal-select">
                                {ROLE_FILTERS.map((role) => (
                                    <option key={role} value={role}>{role}</option>
                                ))}
                            </select>
                            <select value={filters.clientType} onChange={(e) => setFilters((prev) => ({ ...prev, clientType: e.target.value }))} className="portal-select">
                                {CLIENT_TYPE_FILTERS.map((type) => (
                                    <option key={type} value={type}>{type}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="portal-card overflow-hidden">
                        <div className="hidden md:grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] gap-3 px-5 py-3 bg-muted/50 border-b border-border text-xs font-semibold text-muted-foreground">
                            <span>User</span>
                            <span>Role</span>
                            <span>Client</span>
                            <span>Company</span>
                            <span>Joined</span>
                            <span>Access</span>
                        </div>

                        {loadingUsers ? (
                            <div className="flex items-center justify-center p-10">
                                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                            </div>
                        ) : users.length === 0 ? (
                            <div className="p-8 text-center text-sm text-muted-foreground">No accounts match the current filters.</div>
                        ) : (
                            <div>
                                {users.map((user) => (
                                    <div key={user.id} className="portal-list-row md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] md:gap-3 md:items-center">
                                        <div className="min-w-0">
                                            <p className="portal-list-title truncate">{user.firstName} {user.lastName}</p>
                                            <p className="portal-list-meta truncate">{user.email}</p>
                                            {user.approvalStatus?.startsWith('BLOCKED') && <div className="mt-1"><BlockBadge status={user.approvalStatus} /></div>}
                                        </div>
                                        <p className="text-sm text-foreground"><span className="md:hidden text-muted-foreground">Role · </span>{user.role}</p>
                                        <p className="text-sm text-foreground"><span className="md:hidden text-muted-foreground">Client · </span>{user.contact?.clientType || '—'}</p>
                                        <p className="text-sm text-muted-foreground truncate"><span className="md:hidden">Company · </span>{user.contact?.companyName || user.company || '—'}</p>
                                        <p className="text-sm text-muted-foreground">
                                            {new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                        </p>
                                        <div className="flex items-center mt-2 md:mt-0">
                                            <BlockButton
                                                userId={user.id}
                                                name={`${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email}
                                                status={user.approvalStatus}
                                                onChange={(approvalStatus) => setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, approvalStatus } : u)))}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </div>
    )
}
