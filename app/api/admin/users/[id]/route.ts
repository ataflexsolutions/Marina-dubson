import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { verifyToken } from '@/lib/auth'
import { BLOCKED_STATUSES } from '@/lib/account-block-text'

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const token = request.headers.get('authorization')?.replace('Bearer ', '')
        const viewer = token ? verifyToken(token) : null
        if (!viewer || !['ADMIN', 'MANAGER', 'SUPER_ADMIN', 'STAFF'].includes(String(viewer.role || '').toUpperCase())) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const id = params.id
        const user = await prisma.user.findUnique({
            where: { id },
            include: {
                assignedTasks: {
                    orderBy: { createdAt: 'desc' }
                },
                createdTasks: {
                    orderBy: { createdAt: 'desc' }
                },
                contact: true
            }
        })

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 })
        }

        const { password: _password, ...safeUser } = user
        return NextResponse.json(safeUser)
    } catch (error) {
        console.error('Fetch user error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}

export async function PATCH(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const token = request.headers.get('authorization')?.replace('Bearer ', '')
        const payload = token ? verifyToken(token) : null
        if (!payload || !['ADMIN', 'MANAGER', 'SUPER_ADMIN'].includes(String(payload.role || '').toUpperCase())) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const id = params.id
        const body = await request.json()
        const {
            firstName, lastName, email, avatar, certification, company, bio,
            portfolio, availability, basePageRate, baseAppearanceFee,
            baseMinimumFee, paymentPreference, taxId, approvalStatus
        } = body

        const updateData: any = {
            firstName,
            lastName,
            email,
            avatar,
            certification,
            company,
            bio,
            portfolio,
            availability,
            basePageRate: basePageRate !== undefined && basePageRate !== null && basePageRate !== '' ? parseFloat(basePageRate) : undefined,
            baseAppearanceFee: baseAppearanceFee !== undefined && baseAppearanceFee !== null && baseAppearanceFee !== '' ? parseFloat(baseAppearanceFee) : undefined,
            baseMinimumFee: baseMinimumFee !== undefined && baseMinimumFee !== null && baseMinimumFee !== '' ? parseFloat(baseMinimumFee) : undefined,
            paymentPreference,
            taxId,
        }

        if (approvalStatus && ['PENDING', 'APPROVED', 'REJECTED'].includes(approvalStatus)) {
            // Approve/reject is for reviewing sign-ups; a blocked account is only unblocked via /block
            const current = await prisma.user.findUnique({ where: { id }, select: { approvalStatus: true } })
            if (current && BLOCKED_STATUSES.includes(current.approvalStatus)) {
                return NextResponse.json({ error: 'Use Unblock for a blocked account.' }, { status: 400 })
            }
            updateData.approvalStatus = approvalStatus
        }

        // Drop undefined keys so partial updates (approve/reject) don't wipe fields
        Object.keys(updateData).forEach((key) => {
            if (updateData[key] === undefined) delete updateData[key]
        })

        if (body.contact) {
            updateData.contact = {
                update: {
                    rating: body.contact.rating ? parseInt(body.contact.rating) : undefined,
                    isBlacklisted: body.contact.isBlacklisted !== undefined ? body.contact.isBlacklisted : undefined,
                    blacklistReason: body.contact.blacklistReason,
                    internalStaffNotes: body.contact.internalStaffNotes,
                    customPricingEnabled: body.contact.customPricingEnabled,
                    rateTier: body.contact.rateTier,
                    pricingNotes: body.contact.pricingNotes
                }
            }
        }

        const updatedUser = await prisma.user.update({
            where: { id },
            data: updateData,
            include: {
                assignedTasks: {
                    orderBy: { createdAt: 'desc' }
                },
                createdTasks: {
                    orderBy: { createdAt: 'desc' }
                },
                contact: true
            }
        })

        const { password: _password, ...safeUpdated } = updatedUser
        return NextResponse.json(safeUpdated)
    } catch (error) {
        console.error('Update user error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
