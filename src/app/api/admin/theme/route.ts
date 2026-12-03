import { auth, currentUser } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureStudioTable, getLegacySettings } from '@/lib/siteSettings';
import { canEditStudio } from '@/lib/studioAccess';

const MAX_KEYS = 500;
const MAX_VALUE = 20_000;

export async function PATCH(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // publicMetadata only: unsafeMetadata is rewritable by the user's own
  // browser session and must never gate a write endpoint.
  const user = await currentUser();
  if (!canEditStudio(user?.publicMetadata)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Expected an object of settings' }, { status: 400 });
  }
  const entries = Object.entries(body as Record<string, unknown>);
  if (entries.length > MAX_KEYS) return NextResponse.json({ error: 'Too many settings in one save' }, { status: 400 });

  // Merge on the server so two editors saving different sections don't
  // overwrite each other. A null value deletes that key.
  const set: Record<string, string> = {};
  const remove: string[] = [];
  for (const [k, v] of entries) {
    if (v === null) { remove.push(k); continue; }
    const s = String(v);
    if (s.length > MAX_VALUE) return NextResponse.json({ error: `Value too long: ${k}` }, { status: 400 });
    set[k] = s;
  }

  try {
    await ensureStudioTable();
    // First save on this table: carry over anything saved under the old table.
    const existing = await sql`SELECT 1 FROM studio_settings WHERE id = 1`;
    if (!existing.length) {
      const legacy = await getLegacySettings();
      await sql`
        INSERT INTO studio_settings (id, settings) VALUES (1, ${sql.json(legacy)})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    // sql.json, not JSON.stringify(...)::jsonb: the driver serializes a jsonb
    // parameter itself, so a pre-stringified value is stored as a JSON string
    // and `||` then turns the blob into an array (reads come back empty).
    await sql`
      UPDATE studio_settings
      SET settings = (
            CASE WHEN jsonb_typeof(settings) = 'object' THEN settings ELSE '{}'::jsonb END
            || ${sql.json(set)}
          ) - ${sql.array(remove)}::text[],
          updated_at = NOW()
      WHERE id = 1
    `;
  } catch (err) {
    console.error('[admin/theme] save failed', err);
    return NextResponse.json({ error: 'Could not save to the database' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
