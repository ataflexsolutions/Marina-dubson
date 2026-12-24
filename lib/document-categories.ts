export const DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
    RESUME: 'Résumé (public site)',
    RATE_SHEET: 'Rate Sheet',
    CONTRACT: 'Contract',
    INVOICE: 'Invoice',
    CLIENT_UPLOAD: 'Client Upload',
    CASE_INFO: 'Case Info / Exhibits',
    ROUGH_DRAFT: 'Rough Draft',
    CERTIFIED_TRANSCRIPT: 'Certified Transcript',
    TRANSCRIPT: 'Transcript',
    DOCUMENT: 'General Document',
}

export const DOCUMENT_CATEGORIES = Object.keys(DOCUMENT_CATEGORY_LABELS)

/** Must always be attached to a booking, otherwise the client could never see them. */
export const TRANSCRIPT_CATEGORIES = ['ROUGH_DRAFT', 'CERTIFIED_TRANSCRIPT', 'TRANSCRIPT']

export const CLIENT_UPLOAD_CATEGORIES = ['CLIENT_UPLOAD', 'CASE_INFO']
export const REPORTER_UPLOAD_CATEGORIES = [...TRANSCRIPT_CATEGORIES, 'CLIENT_UPLOAD', 'DOCUMENT']

export const documentCategoryLabel = (category: string) =>
    DOCUMENT_CATEGORY_LABELS[category] || category.replace(/_/g, ' ')
