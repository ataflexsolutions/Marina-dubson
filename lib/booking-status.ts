/**
 * Booking status machine, shared by the API and all portals.
 *
 * SUBMITTED / PENDING  intake, or open for assignment (isMarketplace = on the job board)
 * ASSIGNED             Marina chose a reporter who has not accepted yet
 * ACCEPTED             approved by Marina, or the reporter agreed to cover it
 * CONFIRMED            the client confirmed the details
 * COMPLETED            job done and billed
 * CANCELLED / DECLINED closed
 *
 * The client can confirm from ASSIGNED or ACCEPTED. Payment is tracked on Invoice
 * and never moves a booking backwards.
 */
export const CLIENT_CONFIRMABLE_STATUSES = ['ASSIGNED', 'ACCEPTED']
export const CANCELLABLE_STATUSES = ['SUBMITTED', 'PENDING', 'MAYBE', 'ASSIGNED', 'ACCEPTED', 'CONFIRMED']
export const OPEN_STATUSES = ['SUBMITTED', 'ASSIGNED', 'ACCEPTED', 'CONFIRMED']
export const PRE_CONFIRMED_STATUSES = ['SUBMITTED', 'PENDING', 'MAYBE', 'ASSIGNED', 'ACCEPTED']
export const CLOSED_STATUSES = ['COMPLETED', 'CANCELLED', 'DECLINED']

export const isClientConfirmable = (status?: string | null) =>
    CLIENT_CONFIRMABLE_STATUSES.includes(status || '')

/** Booking fields to write when a reporter is put on a job. */
export function assignReporterData(options: {
    reporterId: string
    /** True when the reporter already agreed: they claimed the job, or took it themselves. */
    reporterAccepted: boolean
    /** True when the client has already confirmed; a new reporter does not undo that. */
    clientConfirmed: boolean
}) {
    return {
        reporterId: options.reporterId,
        reporterAcceptedAt: options.reporterAccepted ? new Date() : null,
        isMarketplace: false,
        bookingStatus: options.clientConfirmed
            ? 'CONFIRMED'
            : options.reporterAccepted
                ? 'ACCEPTED'
                : 'ASSIGNED',
    }
}

/** Booking fields to write when a job goes back to the open board. */
export const releaseReporterData = () => ({
    reporterId: null,
    reporterAcceptedAt: null,
    isMarketplace: true,
    bookingStatus: 'SUBMITTED',
})
