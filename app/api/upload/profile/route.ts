export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server';
import { getAuth } from '@/lib/access';
import { saveUpload } from '@/lib/uploads';

export async function POST(req: NextRequest) {
    try {
        if (!getAuth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const formData = await req.json();
        const { image, name } = formData;

        if (!image) {
            return NextResponse.json({ error: 'No image data provided' }, { status: 400 });
        }

        // Handle base64 image
        const base64Data = image.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(base64Data, 'base64');

        try {
            return NextResponse.json({
                url: await saveUpload(buffer, name || 'profile', 'profiles'),
                success: true
            });
        } catch (fsError) {
            console.error('Local filesystem upload failed, falling back to Base64 storage:', fsError);

            // On read-only filesystems (like Vercel), we return the base64 data itself.
            // This will be stored in the database and rendered directly.
            return NextResponse.json({
                url: image, // Original data URL (base64)
                success: true,
                isFallback: true
            });
        }
    } catch (error) {
        console.error('Upload catch-all error:', error);
        return NextResponse.json({ error: 'Failed to upload image' }, { status: 500 });
    }
}
