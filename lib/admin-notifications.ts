import prisma from '@/lib/prisma'

export function resolveAdminEmail(): string {
    return (
        process.env.ADMIN_EMAIL ||
        process.env.CONTACT_NOTIFY_EMAIL ||
        'marina@dubsonstenoservices.com'
    )
}

/**
 * The admin account that receives the office's messages: the one whose email is ADMIN_EMAIL,
 * or the oldest admin if there is no such account. Roles default to admins only.
 */
export async function findOfficeAdmin(roles: string[] = ['ADMIN', 'SUPER_ADMIN']) {
    const email = resolveAdminEmail()
    return (
        (await prisma.user.findFirst({
            where: { email: { equals: email, mode: 'insensitive' }, role: { in: roles } },
        })) ||
        (await prisma.user.findFirst({ where: { role: { in: roles } }, orderBy: { createdAt: 'asc' } }))
    )
}

export type AdminNotifyInput = {
    type: string
    title: string
    body: string
    href?: string
    entityType?: string
    entityId?: string
}

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER']

/** Create in-app bell notifications for every admin (and optionally a specific user). */
export async function notifyAdmins(input: AdminNotifyInput): Promise<number> {
    try {
        const admins = await prisma.user.findMany({
            where: { role: { in: ADMIN_ROLES } },
            select: { id: true },
        })

        if (admins.length === 0) {
            // Still create a global (userId null) row so the bell can show something
            await prisma.adminNotification.create({
                data: {
                    userId: null,
                    type: input.type,
                    title: input.title,
                    body: input.body,
                    href: input.href || null,
                    entityType: input.entityType || null,
                    entityId: input.entityId || null,
                },
            })
            return 1
        }

        await prisma.adminNotification.createMany({
            data: admins.map((a) => ({
                userId: a.id,
                type: input.type,
                title: input.title,
                body: input.body,
                href: input.href || null,
                entityType: input.entityType || null,
                entityId: input.entityId || null,
            })),
        })

        return admins.length
    } catch (e) {
        console.error('[notifyAdmins] failed:', e)
        return 0
    }
}
