export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { differenceInMonths } from 'date-fns'
import { getAuth, isManager } from '@/lib/access'
import { amountDue } from '@/lib/billing'

/** Run by a scheduler sending "Authorization: Bearer <CRON_SECRET>", or by a signed-in manager. */
export async function GET(request: NextRequest) {
    const secret = process.env.CRON_SECRET
    const isCron = !!secret && request.headers.get('Authorization') === `Bearer ${secret}`
    const payload = isCron ? null : getAuth(request)
    if (!isCron && !(payload && isManager(payload))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    try {
        const policy = await prisma.systemPolicy.findUnique({ where: { key: 'late_fee_percent' } })
        const lateFeePercent = parseFloat(policy?.value || '1.5') / 100

        // Find unpaid invoices that are past their due date
        const overdueInvoices = await prisma.invoice.findMany({
            where: {
                status: { in: ['SENT', 'OVERDUE'] },
                dueDate: { lt: new Date() }
            }
        })

        let updatedCount = 0

        for (const invoice of overdueInvoices) {
            if (!invoice.dueDate) continue
            const monthsOverdue = differenceInMonths(new Date(), new Date(invoice.dueDate))
            
            if (monthsOverdue > 0) {
                // Compound the 1.5% late fee per month on the amount billed.
                // From the total, so the minimum booking fee stays included
                const originalPrincipal = amountDue(invoice) - (invoice.lateFee || 0)
                const calculatedLateFee = originalPrincipal * Math.pow(1 + lateFeePercent, monthsOverdue) - originalPrincipal

                // Only update if it grew
                // @ts-ignore
                if (calculatedLateFee > (invoice.lateFee || 0)) {
                    await prisma.invoice.update({
                        where: { id: invoice.id },
                        data: {
                            status: 'OVERDUE',
                            // @ts-ignore
                            lateFee: calculatedLateFee,
                            total: originalPrincipal + calculatedLateFee
                        }
                    })
                    updatedCount++
                }
            }
        }

        return NextResponse.json({ 
            success: true, 
            message: `Processed late fees. Updated ${updatedCount} overdue invoices.` 
        })
    } catch (error: any) {
        console.error('Failed to process late fees:', error)
        return NextResponse.json({ error: error.message }, { status: 500 })
    }
}
