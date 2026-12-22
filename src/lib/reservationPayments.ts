import sql from '@/lib/db';

/**
 * Beach reservations are paid through the regular checkout pipeline: a reservation becomes
 * a one-line order with productId `reservation-<id>`, priced on the server from the
 * reservation row. Settlement (gateway webhook or staff verifying the proof) confirms it.
 */
export const RESERVATION_PRODUCT_RE = /^reservation-(\d+)$/;

export function parseReservationProductId(productId: string): number | null {
  const m = RESERVATION_PRODUCT_RE.exec(productId);
  return m ? Number(m[1]) : null;
}

let schemaReady: Promise<void> | null = null;

/** Idempotent runtime migration, same pattern as the other `ensure…Schema` helpers. */
export function ensureReservationSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS reservations (
          id               SERIAL PRIMARY KEY,
          name             TEXT NOT NULL,
          email            TEXT NOT NULL,
          phone            TEXT NOT NULL,
          party_size       INT NOT NULL,
          reservation_date DATE NOT NULL,
          reservation_time TEXT NOT NULL,
          zone             TEXT NOT NULL,
          notes            TEXT,
          status           TEXT DEFAULT 'confirmed',
          created_at       TIMESTAMPTZ DEFAULT NOW()
        )
      `;
      await sql`ALTER TABLE reservations ADD COLUMN IF NOT EXISTS experience_key TEXT`;
      await sql`ALTER TABLE reservations ADD COLUMN IF NOT EXISTS experience_name TEXT`;
      await sql`ALTER TABLE reservations ADD COLUMN IF NOT EXISTS total_price NUMERIC`;
      await sql`ALTER TABLE reservations ADD COLUMN IF NOT EXISTS has_extra_addon BOOLEAN DEFAULT FALSE`;
      await sql`ALTER TABLE reservations ADD COLUMN IF NOT EXISTS order_id TEXT`;
      // Customer data the restaurant system requires, and the link with its reservation.
      await sql`
        ALTER TABLE reservations
          ADD COLUMN IF NOT EXISTS document            TEXT,
          ADD COLUMN IF NOT EXISTS address             TEXT,
          ADD COLUMN IF NOT EXISTS reserva_externa_id  TEXT,
          ADD COLUMN IF NOT EXISTS api_reserva_id      TEXT,
          ADD COLUMN IF NOT EXISTS api_documentno      TEXT,
          ADD COLUMN IF NOT EXISTS external_status     TEXT,
          ADD COLUMN IF NOT EXISTS sync_status         TEXT,
          ADD COLUMN IF NOT EXISTS sync_attempts       INT NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS sync_error          TEXT,
          ADD COLUMN IF NOT EXISTS api_payload         JSONB,
          ADD COLUMN IF NOT EXISTS api_response        JSONB,
          ADD COLUMN IF NOT EXISTS synced_at           TIMESTAMPTZ
      `;
    })().catch(err => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}
