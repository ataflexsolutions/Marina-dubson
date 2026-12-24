'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

/** Signs out an account an admin has blocked, even if its session is still open. */
async function signOutIfBlocked(router: ReturnType<typeof useRouter>) {
    const token = localStorage.getItem('token')
    if (!token) return
    try {
        const res = await fetch('/api/auth/me', { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } })
        if (res.status !== 403) return
        const data = await res.json().catch(() => ({}))
        if (!data.blocked) return
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        router.replace('/login?blocked=1')
    } catch { /* offline: check again later */ }
}

export default function ProtectedRoute({
    children,
    allowedRoles
}: {
    children: React.ReactNode,
    allowedRoles?: string[]
}) {
    const router = useRouter()
    const [authorized, setAuthorized] = useState(false)

    useEffect(() => {
        const checkAuth = () => {
            const token = localStorage.getItem('token')
            const userStr = localStorage.getItem('user')

            if (!token || !userStr) {
                console.log('No auth found, redirecting...')
                router.push('/login')
                return
            }

            try {
                const user = JSON.parse(userStr)
                const role = user.role?.toUpperCase() || ''

                if (allowedRoles && !allowedRoles.includes(role)) {
                    console.log(`Role ${role} not authorized. Expected: ${allowedRoles}`)
                    // Send to the correct portal instead of /login (avoids redirect blink loops)
                    if (role === 'ADMIN' || role === 'MANAGER' || role === 'SUPER_ADMIN') {
                        router.replace('/admin/dashboard')
                    } else if (role === 'REPORTER') {
                        router.replace('/reporter/portal')
                    } else if (role === 'STAFF') {
                        router.replace('/staff/portal')
                    } else if (role === 'CLIENT' || role === 'AGENCY') {
                        router.replace('/client/portal')
                    } else {
                        router.replace('/login')
                    }
                    return
                }

                setAuthorized(true)
                signOutIfBlocked(router)
            } catch (e) {
                console.error('Auth parsing error:', e)
                router.push('/login')
            }
        }

        checkAuth()
        const interval = setInterval(() => signOutIfBlocked(router), 60000)
        return () => clearInterval(interval)
    }, [router, allowedRoles])

    if (!authorized) {
        return (
            <div className="h-screen w-screen flex items-center justify-center bg-white dark:bg-[#00120d]">
                <div className="h-16 w-16 rounded-full border-t-2 border-b-2 border-primary animate-spin"></div>
            </div>
        )
    }

    return <>{children}</>
}
