export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getAuth, isManager } from '@/lib/access'
import { getResponseDeadline } from '@/lib/compliance'

// Get all data subject requests
export async function GET(request: NextRequest) {
    try {
        const payload = getAuth(request)
        if (!payload || !isManager(payload)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        const requests = await prisma.dataSubjectRequest.findMany({
            orderBy: { requestedAt: 'desc' },
            take: 100
        })

        // Add days remaining for response
        const requestsWithDeadline = requests.map(req => ({
            ...req,
            daysRemaining: getResponseDeadline(new Date(req.requestedAt))
        }))

        return NextResponse.json(requestsWithDeadline)
    } catch (error) {
        console.error('Error fetching data requests:', error)
        return NextResponse.json(
            { error: 'Failed to fetch data requests' },
            { status: 500 }
        )
    }
}
