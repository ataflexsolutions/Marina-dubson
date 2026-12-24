export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
import { NextRequest, NextResponse } from 'next/server'
import { readFile } from 'fs/promises'
import { extname, resolve, sep } from 'path'
import { LEGACY_UPLOAD_ROOT, UPLOAD_ROOT } from '@/lib/uploads'

// Only these open in the browser; everything else downloads, so an uploaded HTML or SVG
// file can never run as a page on this site.
const INLINE_TYPES: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.webm': 'audio/webm',
    '.txt': 'text/plain; charset=utf-8',
}

export async function GET(_request: NextRequest, { params }: { params: { path: string[] } }) {
    for (const root of [UPLOAD_ROOT, LEGACY_UPLOAD_ROOT]) {
        const file = resolve(root, ...params.path)
        if (!file.startsWith(root + sep)) break
        try {
            const body = await readFile(file)
            const inlineType = INLINE_TYPES[extname(file).toLowerCase()]
            return new NextResponse(new Uint8Array(body), {
                headers: {
                    'Content-Type': inlineType || 'application/octet-stream',
                    'Content-Disposition': inlineType ? 'inline' : 'attachment',
                    'X-Content-Type-Options': 'nosniff',
                    'Cache-Control': 'private, max-age=3600',
                },
            })
        } catch {
            // try the next location
        }
    }
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
}
