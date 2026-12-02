import sql from '@/lib/db';

export type SiteSettings = Record<string, string>;

/**
 * Studio settings live in their own table, `studio_settings` (one JSONB row,
 * id = 1). They used to share `theme_settings` with the reports code, which
 * created that table as key/value rows; whichever shape existed first won, so
 * on a database where reports ran first every Studio read and save failed.
 * The old JSONB row in theme_settings is still read once as a fallback and
 * copied over on the first save.
 */
let ensured: Promise<unknown> | null = null;
export function ensureStudioTable() {
  ensured ??= sql`
    CREATE TABLE IF NOT EXISTS studio_settings (
      id INT PRIMARY KEY,
      settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `.catch(err => { ensured = null; throw err; });
  return ensured;
}

/**
 * Handles three legacy corruptions: the blob stored as a JSON string, a
 * string spread into a char-index object, and the array shape below.
 */
function normalize(raw: unknown): SiteSettings {
  let settings = raw;
  // The old save stored its patch as a JSON string and `||` turned the row
  // into [{}, "<patch json>"]; recover what that last save held.
  if (Array.isArray(settings)) {
    return Object.assign({}, ...settings.map(el => normalize(el)));
  }
  if (typeof settings === 'string') {
    try { settings = JSON.parse(settings); } catch { settings = {}; }
  }
  if (!settings || typeof settings !== 'object' || Array.isArray(settings) || '0' in (settings as object)) return {};
  return settings as SiteSettings;
}

/** The pre-studio_settings blob (theme_settings.settings, id = 1), if that shape exists. */
export async function getLegacySettings(): Promise<SiteSettings> {
  const rows = await sql`SELECT settings FROM theme_settings WHERE id = 1`.catch(() => []);
  return normalize(rows[0]?.settings);
}

export async function getSiteSettings(): Promise<SiteSettings> {
  try {
    await ensureStudioTable();
    const rows = await sql`SELECT settings FROM studio_settings WHERE id = 1`;
    if (rows.length) return normalize(rows[0].settings);
    return await getLegacySettings();
  } catch (err) {
    console.error('[siteSettings] read failed', err);
    return {};
  }
}
