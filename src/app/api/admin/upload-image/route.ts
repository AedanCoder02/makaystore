import { requireAccess } from '@/lib/apiAuth';
import { NextRequest, NextResponse } from 'next/server';
import { fal } from '@fal-ai/client';
import sql from '@/lib/db';
import { ensureMediaTable, IMAGE_TYPES, MAX_IMAGE_BYTES } from '@/lib/mediaStore';

export async function POST(req: NextRequest) {
  const gate = await requireAccess('staff');
  if (gate instanceof NextResponse) return gate;

  let file: File | null;
  try {
    file = (await req.formData()).get('file') as File | null;
  } catch {
    return NextResponse.json({ error: 'Invalid upload' }, { status: 400 });
  }
  if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });

  // Images: stored in our own database, served from /api/media/<id>.
  if (IMAGE_TYPES.includes(file.type)) {
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Image is over 4 MB' }, { status: 413 });
    }
    try {
      await ensureMediaTable();
      const id = crypto.randomUUID();
      const data = Buffer.from(await file.arrayBuffer());
      await sql`INSERT INTO media_files (id, mime, data, size, created_by)
                VALUES (${id}, ${file.type}, ${data}, ${data.length}, ${gate.userId})`;
      return NextResponse.json({ url: `/api/media/${id}` });
    } catch (error) {
      console.error('[upload-image] db', error);
      return NextResponse.json({ error: 'Could not save the image' }, { status: 500 });
    }
  }

  // Other media (video): fal.ai storage.
  const falKey = process.env.FAL_KEY;
  if (!falKey) return NextResponse.json({ error: 'Video storage is not configured' }, { status: 503 });
  fal.config({ credentials: falKey });
  try {
    const url = await fal.storage.upload(file);
    return NextResponse.json({ url });
  } catch (error) {
    console.error('[upload-image] fal', error);
    const status = (error as { status?: number }).status;
    const msg = status === 401 || status === 403
      ? 'Video storage rejected the server key (FAL_KEY)'
      : error instanceof Error ? error.message : 'Upload failed';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
