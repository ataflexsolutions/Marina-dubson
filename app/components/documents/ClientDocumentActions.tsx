'use client'

import { useEffect, useState } from 'react'
import { Download, Eye, FileText, X } from 'lucide-react'

type ClientDocument = {
    id?: string
    fileName?: string
    fileType?: string
    fileUrl?: string
}

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp']
const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i
const PDF_EXT = /\.pdf$/i
const TEXT_EXT = /\.(txt|rtf)$/i

function isImage(doc: ClientDocument) {
    return IMAGE_TYPES.includes((doc.fileType || '').toLowerCase()) || IMAGE_EXT.test(doc.fileName || doc.fileUrl || '')
}

function isPdf(doc: ClientDocument) {
    return (doc.fileType || '').toLowerCase().includes('pdf') || PDF_EXT.test(doc.fileName || doc.fileUrl || '')
}

function isText(doc: ClientDocument) {
    return (doc.fileType || '').toLowerCase().startsWith('text/') || TEXT_EXT.test(doc.fileName || doc.fileUrl || '')
}

export async function downloadClientDocument(doc: ClientDocument) {
    if (!doc.fileUrl) {
        alert('This file is not available to download.')
        return
    }
    try {
        const res = await fetch(doc.fileUrl)
        if (!res.ok) throw new Error('missing')
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = doc.fileName || 'document'
        document.body.appendChild(link)
        link.click()
        link.remove()
        URL.revokeObjectURL(url)
    } catch {
        alert('This file could not be downloaded.')
    }
}

export function ClientDocumentActions({ doc, compact = false }: { doc: ClientDocument; compact?: boolean }) {
    const [open, setOpen] = useState(false)
    const [textPreview, setTextPreview] = useState('')
    const [previewError, setPreviewError] = useState('')

    useEffect(() => {
        if (!open || !isText(doc) || !doc.fileUrl) return
        let cancelled = false
        setTextPreview('')
        setPreviewError('')
        fetch(doc.fileUrl)
            .then(async (res) => {
                if (!res.ok) throw new Error('missing')
                const text = await res.text()
                if (!cancelled) setTextPreview(text)
            })
            .catch(() => {
                if (!cancelled) setPreviewError('This file could not be opened.')
            })
        return () => {
            cancelled = true
        }
    }, [open, doc])

    const actionClass = compact
        ? 'text-xs font-semibold text-primary inline-flex items-center gap-1 hover:underline'
        : 'text-[10px] font-black uppercase tracking-widest text-primary hover:underline flex items-center gap-2'

    return (
        <>
            <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => setOpen(true)} className={actionClass}>
                    View
                    <Eye className={compact ? 'h-4 w-4' : 'h-4 w-4'} />
                </button>
                <button type="button" onClick={() => downloadClientDocument(doc)} className={actionClass}>
                    Download
                    <Download className="h-4 w-4" />
                </button>
            </div>

            {open && (
                <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="absolute inset-0 bg-background/80 backdrop-blur-md" onClick={() => setOpen(false)} />
                    <div role="dialog" aria-label={doc.fileName || 'Document preview'} className="relative w-full max-w-4xl max-h-[90vh] flex flex-col bg-card rounded-[2rem] border border-border shadow-3xl overflow-hidden">
                        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-border shrink-0">
                            <div className="min-w-0">
                                <p className="text-sm font-black text-foreground uppercase tracking-tight truncate">{doc.fileName || 'Document'}</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Preview</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => downloadClientDocument(doc)}
                                    className="px-3 py-2 rounded-xl bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest"
                                >
                                    Download
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    aria-label="Close preview"
                                    className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 min-h-0 overflow-auto bg-muted/30 p-4">
                            {isImage(doc) && doc.fileUrl ? (
                                <img src={doc.fileUrl} alt={doc.fileName || 'Uploaded image'} className="mx-auto max-h-[70vh] w-auto max-w-full rounded-xl object-contain" />
                            ) : isPdf(doc) && doc.fileUrl ? (
                                <iframe src={doc.fileUrl} title={doc.fileName || 'PDF preview'} className="h-[70vh] w-full rounded-xl bg-background" />
                            ) : isText(doc) ? (
                                previewError ? (
                                    <p className="text-sm text-muted-foreground text-center py-16">{previewError}</p>
                                ) : (
                                    <pre className="whitespace-pre-wrap text-sm text-foreground p-4">{textPreview || 'Loading preview…'}</pre>
                                )
                            ) : (
                                <div className="py-16 text-center space-y-3">
                                    <FileText className="h-10 w-10 text-muted-foreground mx-auto" />
                                    <p className="text-sm text-muted-foreground">This file type opens best as a download.</p>
                                    <button
                                        type="button"
                                        onClick={() => downloadClientDocument(doc)}
                                        className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-widest"
                                    >
                                        Download file
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}
