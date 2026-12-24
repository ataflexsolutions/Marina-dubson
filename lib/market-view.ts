/**
 * What reporters may see of a job before Marina assigns it to them: date, place and type.
 * No client identity, no pricing, no free-text notes, and no meeting links.
 */
export const MARKET_JOB_SELECT = {
    id: true,
    bookingNumber: true,
    proceedingType: true,
    jurisdiction: true,
    state: true,
    bookingDate: true,
    bookingTime: true,
    location: true,
    appearanceType: true,
    turnaroundTime: true,
    bookingStatus: true,
    isMarketplace: true,
    hasRough: true,
    hasRealtime: true,
    hasCart: true,
    hasVideographer: true,
    hasInterpreter: true,
    hasExpert: true,
    createdAt: true,
    service: { select: { id: true, serviceName: true, category: true, subService: true } },
} as const

/** For remote jobs `location` is usually a Zoom/Webex link, which must stay private. */
export function toMarketJob<T extends { appearanceType: string; location: string | null }>(job: T): T {
    const isPrivate = job.appearanceType === 'REMOTE' || /https?:|www\.|zoom|webex|teams/i.test(job.location || '')
    return isPrivate ? { ...job, location: job.appearanceType === 'REMOTE' ? 'Remote' : null } : job
}
