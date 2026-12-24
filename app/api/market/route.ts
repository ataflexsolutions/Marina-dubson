import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getAuth, isReporter, isStaff } from '@/lib/access'
import { blockStatusOf, NO_NEW_WORK_MESSAGE } from '@/lib/account-block'
import { MARKET_JOB_SELECT, toMarketJob } from '@/lib/market-view'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
    try {
        const payload = getAuth(request)

        if (!payload) {
            console.error('[Market API] Unauthorized access attempt')
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }
        if (!isReporter(payload) && !isStaff(payload)) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
        }

        if (isReporter(payload) && (await blockStatusOf(payload.userId))) {
            return NextResponse.json({ success: true, jobs: [], bookings: [], blocked: true, message: NO_NEW_WORK_MESSAGE })
        }

        const openJobs = await prisma.booking.findMany({
            where: {
                isMarketplace: true,
                bookingStatus: { notIn: ['COMPLETED', 'CANCELLED', 'DECLINED'] },
            },
            select: MARKET_JOB_SELECT,
            orderBy: { createdAt: 'desc' }
        })

        const marketplaceJobs = openJobs.map(toMarketJob)

        return NextResponse.json({
            success: true,
            jobs: marketplaceJobs,
            bookings: marketplaceJobs
        })
    } catch (error) {
        console.error('Fetch marketplace jobs error:', error)
        return NextResponse.json({
            success: false,
            error: 'Internal server error',
            details: error instanceof Error ? error.message : String(error)
        }, { status: 500 })
    }
}
