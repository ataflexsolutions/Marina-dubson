export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getAuth, isStaff } from '@/lib/access'
import { integrationOrchestrator } from '@/lib/integration-orchestrator'

/** Issues a reviewed draft bill to the client, or emails an issued one again. */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const payload = getAuth(request)
        if (!payload || !isStaff(payload)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }
        const invoice = await prisma.invoice.findUnique({ where: { id: params.id } })
        if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
        if (invoice.status === 'PAID') {
            return NextResponse.json({ error: 'This bill is already paid' }, { status: 400 })
        }

        const { emailed } = await integrationOrchestrator.issueInvoice(invoice.id)
        const updated = await prisma.invoice.findUnique({
            where: { id: invoice.id },
            include: { contact: true, booking: true },
        })
        return NextResponse.json({ invoice: updated, emailed })
    } catch (error) {
        console.error('Send invoice error:', error)
        return NextResponse.json({ error: 'The bill could not be sent' }, { status: 500 })
    }
}
