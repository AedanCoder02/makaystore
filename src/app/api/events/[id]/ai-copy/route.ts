import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { requireAccess } from '@/lib/apiAuth';
import { getPanelLocation } from '@/lib/location.server';
import { ensureEventsSchema } from '@/lib/events';
import { downloadDriveImage, extractFlyerData, flyerContent, flyerTimestamp } from '@/lib/flyerSync';

const MAX_BYTES = 8 * 1024 * 1024;

/** Fetches a public https flyer image. No IP literals or localhost, images only. */
async function fetchFlyer(url: string): Promise<{ base64: string; mimeType: string }> {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.hostname === 'localhost' || /^[\d.]+$|:/.test(u.hostname)) {
    throw new Error('Flyer URL must be a public https address');
  }
  const res = await fetch(u, { redirect: 'follow' });
  const mimeType = res.headers.get('content-type') ?? '';
  if (!res.ok || !mimeType.startsWith('image/')) throw new Error(`Could not load the flyer image (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('Flyer image is larger than 8 MB');
  return { base64: buf.toString('base64'), mimeType: mimeType.split(';')[0] };
}

// POST — reads the event's flyer with AI and returns suggested copy. Nothing is saved;
// the editor fills its fields and staff review before saving.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAccess('admin', { orPermission: 'events' });
  if (gate instanceof NextResponse) return gate;
  await ensureEventsSchema();
  await sql`ALTER TABLE events ADD COLUMN IF NOT EXISTS drive_file_id TEXT`;

  const { id } = await params;
  const club = await getPanelLocation();
  const rows = await sql`
    SELECT image_url, drive_file_id FROM events
    WHERE id = ${Number(id)} AND (club = ${club} OR club IS NULL)
  `;
  const ev = rows[0];
  if (!ev) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!ev.drive_file_id && !ev.image_url) {
    return NextResponse.json({ error: 'This event has no flyer image to read' }, { status: 400 });
  }

  try {
    const image = ev.drive_file_id
      ? await downloadDriveImage(String(ev.drive_file_id))
      : await fetchFlyer(String(ev.image_url));
    const f = await extractFlyerData(image.base64, image.mimeType, club);
    return NextResponse.json({
      title: f.title,
      description: f.description,
      content: flyerContent(f),
      event_date: flyerTimestamp(f.event_date, f.start_time),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[events/ai-copy]', msg);
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
