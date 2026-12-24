import prisma from '@/lib/prisma'

/**
 * Prepares the reporter's payout once the final transcript is delivered. It stays a DRAFT,
 * visible to admins only, until Marina reviews the rates and sends it as an offer.
 * Returns null when there is nothing to draft.
 */
export async function draftReporterInvoice(bookingId: string) {
    const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: { reporter: true, reporterInvoice: { select: { id: true } }, invoice: { select: { pages: true } } },
    })
    // No payout when Marina covered the job herself
    if (!booking?.reporter || booking.reporter.role !== 'REPORTER' || booking.reporterInvoice) return null

    const { reporter } = booking
    const pageRate = booking.lockedReporterPageRate ?? reporter.basePageRate ?? 0
    const appearanceFee = booking.lockedReporterAppearanceFee ?? reporter.baseAppearanceFee ?? 0
    const minimumFee = booking.lockedReporterMinimumFee ?? reporter.baseMinimumFee ?? 0
    const pages = booking.invoice?.pages || 0

    return prisma.reporterInvoice.create({
        data: {
            invoiceNumber: `RI-${booking.bookingNumber}`,
            bookingId,
            reporterId: reporter.id,
            pageRate,
            appearanceFee,
            minimumFee,
            total: Math.max(appearanceFee + pages * pageRate, minimumFee),
            status: 'DRAFT',
        },
    })
}
