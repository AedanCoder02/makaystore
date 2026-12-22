import sql from '@/lib/db';

/**
 * Images uploaded from the back office are stored in Postgres and served from
 * /api/media/<id>, so uploads do not depend on an external storage key.
 */
let ready: Promise<unknown> | null = null;
export function ensureMediaTable() {
  ready ??= sql`
    CREATE TABLE IF NOT EXISTS media_files (
      id         TEXT PRIMARY KEY,
      mime       TEXT NOT NULL,
      data       BYTEA NOT NULL,
      size       INT NOT NULL,
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`.catch(err => { ready = null; throw err; });
  return ready;
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
