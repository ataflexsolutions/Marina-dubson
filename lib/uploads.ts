import { randomUUID } from 'crypto'
import { mkdir, writeFile } from 'fs/promises'
import { basename, join } from 'path'

/**
 * Uploads live outside `public/`: a production Next server only serves the public files
 * that existed when it started, so anything uploaded later would 404. They are served by
 * app/uploads/[...path]/route.ts. In Docker this folder is the persistent volume.
 */
export const UPLOAD_ROOT = join(process.cwd(), 'uploads')
export const LEGACY_UPLOAD_ROOT = join(process.cwd(), 'public', 'uploads')

/** Saves a file under an unguessable name and returns its URL. */
export async function saveUpload(buffer: Buffer, originalName: string, folder = ''): Promise<string> {
    const safeName = basename(originalName).replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-120) || 'file'
    const fileName = `${randomUUID()}-${safeName}`
    const dir = join(UPLOAD_ROOT, folder)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, fileName), buffer)
    return ['/uploads', folder, fileName].filter(Boolean).join('/')
}
