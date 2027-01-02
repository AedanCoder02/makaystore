/**
 * Pure helpers for the restaurant reservation API (IT guide 2026-12-09, revised 2026-12-22).
 * No I/O here so they can be unit tested.
 */

/** Venezuela is UTC-4 all year with no DST, so local values are formatted as text, never via Date. */
export function toApiDate(dateISO: string, time: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateISO);
  const t = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!m || !t) throw new Error(`Fecha u hora inválida: ${dateISO} ${time}`);
  return `${m[3]}/${m[2]}/${m[1]} ${t[1].padStart(2, '0')}:${t[2]}:00`;
}

/** "V-12345678" and "v 12345678" both become "V12345678". */
export function normalizeDocument(doc: string): string {
  return String(doc ?? '').replace(/[\s-]+/g, '').toUpperCase();
}

export interface ApiPaymentAmounts {
  /** Fiscal currency (Bs), 2 decimals. */
  amount: number;
  /** Reference currency (USD), 4 decimals, never rounded to cents. */
  amountref: number;
  /** Currency of the payment method, 4 decimals. */
  amountcurrency: number;
}

/**
 * Splits a USD payment into the three amounts the API wants.
 * Integer math only: cents for Bs, ten-thousandths for USD, so 5000 Bs at 47 gives 106.3830.
 * `currency` is where the customer actually paid: USD methods (Zelle, Binance) or Bs (Pago Movil, transferencia).
 */
export function paymentAmounts(usd: number, rate: number, currency: 'USD' | 'VES'): ApiPaymentAmounts {
  if (!(usd > 0) || !(rate > 0)) throw new Error('Monto o tasa inválidos');
  const usdCents = Math.round(usd * 100);
  const rateScaled = Math.round(rate * 10000); // rate in 1e-4 units
  const bsCents = Math.round((usdCents * rateScaled) / 10000);
  const amountref = Math.round((bsCents * 1_000_000) / rateScaled) / 10000;
  return {
    amount: bsCents / 100,
    amountref,
    amountcurrency: currency === 'VES' ? bsCents / 100 : amountref,
  };
}

export interface ParsedApiError {
  http: number;
  code: string;
  message: string;
}

/** The backend wraps the real error as JSON text inside `message`; fall back to plain text. */
export function parseApiError(http: number, body: unknown): ParsedApiError {
  const b = (body && typeof body === 'object' ? body : {}) as { message?: unknown; code?: unknown };
  const raw = typeof b.message === 'string' ? b.message : '';
  try {
    const inner = JSON.parse(raw) as { code?: unknown; message?: unknown };
    if (inner && typeof inner === 'object') {
      return {
        http,
        code: typeof inner.code === 'string' ? inner.code : String(http),
        message: String(inner.message ?? raw).replace(/^Error:\s*/, ''),
      };
    }
  } catch { /* message is not JSON */ }
  return { http, code: typeof b.code === 'string' ? b.code : String(http), message: raw || `HTTP ${http}` };
}

/** Since the 2026-12-22 guide, an expired session is 400 INVALID_SESSION (401 now means "user lacks the permission"). */
export function isSessionExpired(err: { http: number; code: string }): boolean {
  return err.http === 400 && err.code === 'INVALID_SESSION';
}

/** Instant -> "DD/MM/AAAA HH:mm:ss" in Venezuela time (UTC-4, no DST). */
export function toApiDateFromInstant(d: Date): string {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Caracas', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(d).reduce<Record<string, string>>((a, x) => { a[x.type] = x.value; return a; }, {});
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

/**
 * End of a beach stay. The guide says a stay longer than 2 hours MUST send `fin`, otherwise the table is
 * released after 2 hours. The stay runs until `endTime` (default 18:00); an arrival at or after it gets +2 h.
 */
export function stayEnd(dateISO: string, time: string, endTime = '18:00'): string {
  const [h, m] = time.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (h * 60 + m < eh * 60 + em) return toApiDate(dateISO, endTime);
  const plus = h * 60 + m + 120;
  if (plus >= 24 * 60) return toApiDate(dateISO, '23:59');
  return toApiDate(dateISO, `${Math.floor(plus / 60)}:${String(plus % 60).padStart(2, '0')}`);
}

/** Errors worth retrying with the SAME reserva_externa_id (network, 5xx, in-progress). */
export function isRetryable(err: { http: number; code: string }): boolean {
  return err.http === 0 || err.http >= 500 || err.code === 'REQUEST_IN_PROGRESS';
}
