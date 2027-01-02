import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureMediaTable } from '@/lib/mediaStore';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/.test(id)) return new NextResponse('Not found', { status: 404 });
  try {
    await ensureMediaTable();
    const [row] = await sql<{ mime: string; data: Buffer }[]>`SELECT mime, data FROM media_files WHERE id = ${id}`;
    if (!row) return new NextResponse('Not found', { status: 404 });
    return new NextResponse(new Uint8Array(row.data), {
      headers: {
        'Content-Type': row.mime,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('[media]', err);
    return new NextResponse('Error', { status: 500 });
  }
}
