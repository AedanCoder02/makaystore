import sql from '@/lib/db';
import { ensurePaymentSchema, parseJsonArray } from '@/lib/payments';
import { ensureReservationSchema } from '@/lib/reservationPayments';
import {
  cancelReservation, createReservation, getSession, restaurantApiConfig, RestaurantApiError,
  type ReservationResponse,
} from '@/lib/restaurantApi';
import { normalizeDocument, paymentAmounts, stayEnd, toApiDate, toApiDateFromInstant } from '@/lib/restaurantApiFormat';

/** Methods where the customer pays in bolivares; the rest are USD. */
const BS_METHODS = ['pago_movil', 'transferencia'];

export type SyncResult = { ok: true; status: 'sent' | 'disabled' | 'skipped' } | { ok: false; error: string };

interface ReservationRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  party_size: number;
  reservation_date: Date | string;
  reservation_time: string;
  experience_key: string | null;
  experience_name: string | null;
  has_extra_addon: boolean | null;
  notes: string | null;
  status: string;
  document: string | null;
  address: string | null;
  order_id: string | null;
  reserva_externa_id: string | null;
  api_payload: Record<string, unknown> | null;
  sync_status: string | null;
  api_reserva_id: string | null;
  order_payments: unknown;
  payment_status: string | null;
  payment_verified_at: Date | null;
}

function dateISO(d: Date | string): string {
  // `reservation_date` is a DATE: postgres.js gives a Date at UTC midnight, so read it in UTC.
  return d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10);
}

async function buildPayload(r: ReservationRow): Promise<Record<string, unknown>> {
  const cfg = restaurantApiConfig();
  const session = await getSession();

  if (!r.document || !r.address) throw new Error('Falta el documento o la dirección del cliente');
  const zona = cfg.zones[String(r.experience_key)];
  if (!zona) throw new Error(`La experiencia "${r.experience_key}" no tiene zona asignada (RESTAURANT_API_ZONES)`);

  const day = dateISO(r.reservation_date);
  const pagos = parseJsonArray<{ method: string; amount: number; reference?: string }>(r.order_payments).map(p => {
    const id = cfg.paymentMethods[p.method];
    if (!id) throw new Error(`Método de pago sin id del restaurante: ${p.method} (RESTAURANT_API_PAYMENT_METHODS)`);
    const method = session.methods.find(m => m.paymentmethod_id === id);
    if (!method) throw new Error(`El restaurante no tiene el método de pago ${id}`);
    const a = paymentAmounts(Number(p.amount), session.rate, BS_METHODS.includes(p.method) ? 'VES' : 'USD');
    return {
      paymentmethod_id: id,
      currency_id: method.currency_id,
      amount: a.amount,
      amountref: a.amountref,
      amountcurrency: a.amountcurrency,
      convert_rate: session.rate,
      referenceno: String(p.reference ?? r.order_id ?? '').slice(0, 100),
      fecha: toApiDateFromInstant(r.payment_verified_at ?? new Date()),
    };
  });
  if (!pagos.length) throw new Error('La reserva no tiene pagos registrados');

  const notes = [r.experience_name, r.has_extra_addon ? '+ Extra' : '', r.notes].filter(Boolean).join(' · ');
  return {
    reserva_externa_id: r.reserva_externa_id,
    tasa_cambio: session.rate,
    ...(session.rateCollectionId ? { conversion_rate_collection_id: session.rateCollectionId } : {}),
    cliente: {
      documento: normalizeDocument(r.document),
      nombre: r.name,
      direccion: r.address,
      email: r.email,
      telefono: r.phone,
    },
    inicio: toApiDate(day, r.reservation_time),
    fin: stayEnd(day, r.reservation_time, cfg.endTime),
    adultos: r.party_size,
    ninos: 0,
    zona_id: zona,
    pagos,
    notas: notes.slice(0, 500),
  };
}

/**
 * Sends a paid reservation to the restaurant system. Called when its payment settles (a gateway confirms,
 * or staff verify the deposit in the back office) and from the "retry" button. Never throws.
 *
 * The payload is built once and stored: a retry resends the same bytes with the same reserva_externa_id,
 * so the restaurant never duplicates it. It is rebuilt only after a 4xx, which means the data was wrong.
 * `force` (manual retry) also retakes a row stuck in 'sending' after a crash; resending is safe.
 */
export async function pushReservation(id: number, force = false): Promise<SyncResult> {
  if (!restaurantApiConfig().enabled) return { ok: true, status: 'disabled' };
  try {
    await ensureReservationSchema();
    await ensurePaymentSchema();

    // Claim the row so a webhook and a manual retry cannot send at the same time.
    const claimed = await sql`
      UPDATE reservations
      SET sync_status = 'sending', sync_attempts = sync_attempts + 1,
          reserva_externa_id = COALESCE(reserva_externa_id, ${`WEB-GUA-R-${id}`})
      WHERE id = ${id} AND status = 'confirmed' AND order_id IS NOT NULL
        AND (sync_status IS NULL OR sync_status IN ('failed', 'not_sent')
             OR (${force} AND sync_status = 'sending'))
      RETURNING id
    `;
    if (!claimed[0]) return { ok: true, status: 'skipped' };

    const rows = await sql`
      SELECT r.*, o.payment_methods AS order_payments, o.payment_status, o.payment_verified_at
      FROM reservations r JOIN orders o ON o.id = r.order_id
      WHERE r.id = ${id}
    `;
    const r = rows[0] as unknown as ReservationRow | undefined;
    if (!r) throw new Error('Reserva sin pedido');
    if (r.payment_status !== 'paid' && r.payment_status !== 'verified') throw new Error('El pago aún no está confirmado');

    const payload = r.api_payload ?? (await buildPayload(r));
    if (!r.api_payload) await sql`UPDATE reservations SET api_payload = ${JSON.stringify(payload)} WHERE id = ${id}`;

    let res: ReservationResponse;
    try {
      res = await createReservation(payload);
    } catch (e) {
      if (e instanceof RestaurantApiError && e.http >= 400 && e.http < 500 && e.http !== 409) {
        await sql`UPDATE reservations SET api_payload = NULL WHERE id = ${id}`;
      }
      throw e;
    }

    await sql`
      UPDATE reservations
      SET sync_status = 'sent', sync_error = NULL, synced_at = NOW(),
          api_reserva_id = ${res.reserva_id}, api_documentno = ${res.documentno ?? null},
          external_status = ${res.estado}, api_response = ${JSON.stringify(res)}
      WHERE id = ${id}
    `;
    return { ok: true, status: 'sent' };
  } catch (e) {
    const msg = e instanceof RestaurantApiError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : 'Error desconocido';
    console.error('[pushReservation]', id, msg);
    await sql`UPDATE reservations SET sync_status = 'failed', sync_error = ${msg.slice(0, 500)} WHERE id = ${id}`.catch(() => {});
    return { ok: false, error: msg };
  }
}

/** Cancels the reservation in the restaurant system first; only then should it be cancelled here. */
export async function cancelInRestaurant(id: number, reason: string): Promise<SyncResult> {
  if (!restaurantApiConfig().enabled) return { ok: true, status: 'disabled' };
  try {
    await ensureReservationSchema();
    const rows = await sql`SELECT api_reserva_id FROM reservations WHERE id = ${id}`;
    const apiId = rows[0]?.api_reserva_id as string | null | undefined;
    if (!apiId) return { ok: true, status: 'skipped' };
    const res = await cancelReservation(apiId, reason.slice(0, 200));
    await sql`UPDATE reservations SET external_status = ${res.estado} WHERE id = ${id}`;
    return { ok: true, status: 'sent' };
  } catch (e) {
    const msg = e instanceof RestaurantApiError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : 'Error desconocido';
    return { ok: false, error: msg };
  }
}
