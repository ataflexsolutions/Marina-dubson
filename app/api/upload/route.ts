import { NextRequest, NextResponse } from 'next/server';
import { verifyToken, extractTokenFromHeader } from '@/lib/auth';
import { saveUpload } from '@/lib/uploads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const token = extractTokenFromHeader(req.headers.get('Authorization'));
        if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const payload = await verifyToken(token);
        if (!payload) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

        const formData = await req.formData();
        const file = formData.get('file') as File | null;

        if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);

        try {
            const url = await saveUpload(buffer, file.name);
            return NextResponse.json({ url }, { status: 201 });
        } catch (fsError) {
            console.error('Filesystem upload failed, using Base64 fallback:', fsError);
            // On read-only systems like Vercel, return base64 data URL
            const base64 = buffer.toString('base64');
            const dataUrl = `data:${file.type || 'application/octet-stream'};base64,${base64}`;
            return NextResponse.json({ url: dataUrl }, { status: 201 });
        }
    } catch (error: any) {
        console.error('Upload catch-all error:', error);
        return NextResponse.json({ error: 'Upload failed', message: error.message }, { status: 500 });
    }
}
