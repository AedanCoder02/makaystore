import { isRetryable, isSessionExpired, parseApiError } from '@/lib/restaurantApiFormat';

/**
 * Client for the restaurant reservation API (IT guide revised 2026-12-22). Server-side only:
 * credentials and the token never reach the browser (no NEXT_PUBLIC_ variables).
 *
 * Env (Guacuco only for now; the restaurant has one server per company):
 *  - RESTAURANT_API_ENABLED     "true" turns the integration on. Anything else = off, nothing is sent.
 *  - RESTAURANT_API_BASE_URL    http(s)://host:port as given by the restaurant.
 *  - RESTAURANT_API_USERNAME / RESTAURANT_API_PASSWORD / RESTAURANT_API_STATION_ID
 *  - RESTAURANT_API_ZONES       JSON { "<experience key>": "<zona_id>" }
 *  - RESTAURANT_API_PAYMENT_METHODS  JSON { "<our method>": "<paymentmethod_id>" }
 *  - RESTAURANT_API_CF_ID / RESTAURANT_API_CF_SECRET  optional Cloudflare Access service token, sent on every
 *    request when the API sits behind a Cloudflare Tunnel protected by Access.
 *  - RESTAURANT_API_END_TIME    optional "HH:mm", end of the beach stay (default 18:00)
 *  - RESTAURANT_API_RATE_MAX_AGE_MIN  optional, re-login to refresh rates (default 30)
 */
export class RestaurantApiError extends Error {
  constructor(public http: number, public code: string, message: string) {
    super(message);
    this.name = 'RestaurantApiError';
  }
}

export function restaurantApiConfig() {
  const env = process.env;
  const baseUrl = (env.RESTAURANT_API_BASE_URL ?? '').trim().replace(/\/$/, '');
  const username = env.RESTAURANT_API_USERNAME ?? '';
  const password = env.RESTAURANT_API_PASSWORD ?? '';
  const stationId = env.RESTAURANT_API_STATION_ID ?? '';
  return {
    enabled: env.RESTAURANT_API_ENABLED === 'true' && !!(baseUrl && username && password && stationId),
    baseUrl, username, password, stationId,
    zones: readMap(env.RESTAURANT_API_ZONES),
    paymentMethods: readMap(env.RESTAURANT_API_PAYMENT_METHODS),
    endTime: /^\d{1,2}:\d{2}$/.test(env.RESTAURANT_API_END_TIME ?? '') ? String(env.RESTAURANT_API_END_TIME) : '18:00',
    rateMaxAgeMs: (Number(env.RESTAURANT_API_RATE_MAX_AGE_MIN) > 0 ? Number(env.RESTAURANT_API_RATE_MAX_AGE_MIN) : 30) * 60_000,
  };
}

function readMap(raw: string | undefined): Record<string, string> {
  try {
    const v = JSON.parse(raw ?? '{}');
    return v && typeof v === 'object' ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export interface RestaurantSession {
  token: string;
  username: string;
  /** Bs per USD from the login. */
  rate: number;
  rateCollectionId: string | null;
  methods: Array<{ paymentmethod_id: string; name: string; currency_id: string; isactive?: boolean }>;
  obtainedAt: number;
}

const TIMEOUT_MS = 8000;
let sessionPromise: Promise<RestaurantSession> | null = null;

async function rawFetch(path: string, init: RequestInit): Promise<unknown> {
  const { baseUrl } = restaurantApiConfig();
  const cfId = process.env.RESTAURANT_API_CF_ID;
  const cfSecret = process.env.RESTAURANT_API_CF_SECRET;
  const headers = cfId && cfSecret
    ? { ...(init.headers as Record<string, string>), 'CF-Access-Client-Id': cfId, 'CF-Access-Client-Secret': cfSecret }
    : init.headers;
  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, { ...init, headers, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
  } catch (e) {
    throw new RestaurantApiError(0, 'NETWORK', e instanceof Error ? e.message : 'Sin conexión con el restaurante');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || (body && typeof body === 'object' && (body as { status?: unknown }).status === 'ERROR')) {
    const err = parseApiError(res.ok ? Number((body as { code?: unknown })?.code) || 500 : res.status, body);
    throw new RestaurantApiError(err.http, err.code, err.message);
  }
  return body;
}

async function login(): Promise<RestaurantSession> {
  const c = restaurantApiConfig();
  const body = (await rawFetch('/externalLogin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: c.username, password: c.password, station_id: c.stationId }),
  })) as {
    token?: string;
    user_system?: { username?: string };
    metodos_pago?: RestaurantSession['methods'];
    conversion?: { conversion_rate_collection_id?: string; tasas?: Array<{ iso_code?: string; tasa?: number }> };
  };
  const rate = Number(body.conversion?.tasas?.find(t => t.iso_code === 'USD')?.tasa);
  if (!body.token || !(rate > 0)) throw new RestaurantApiError(502, 'INVALID_LOGIN_RESPONSE', 'El login del restaurante no devolvió token o tasa USD');
  return {
    token: body.token,
    username: body.user_system?.username ?? c.username,
    rate,
    rateCollectionId: body.conversion?.conversion_rate_collection_id ?? null,
    methods: body.metodos_pago ?? [],
    obtainedAt: Date.now(),
  };
}

/** One shared in-flight login per instance; refreshed when old so the rate stays current. */
export function getSession(force = false): Promise<RestaurantSession> {
  if (force) sessionPromise = null;
  if (sessionPromise) {
    return sessionPromise.then(s => {
      if (Date.now() - s.obtainedAt > restaurantApiConfig().rateMaxAgeMs) return getSession(true);
      return s;
    });
  }
  const p = login();
  sessionPromise = p;
  p.catch(() => { if (sessionPromise === p) sessionPromise = null; });
  return p;
}

async function call<T>(method: 'GET' | 'POST', path: string, payload?: unknown): Promise<T> {
  for (let relogin = 0; ; relogin++) {
    const s = await getSession(relogin > 0);
    try {
      return (await rawFetch(path, {
        method,
        headers: { 'Content-Type': 'application/json', user: s.username, token: s.token },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      })) as T;
    } catch (e) {
      // 400 INVALID_SESSION: log in again and repeat once. 401 means missing permission, never retried.
      if (e instanceof RestaurantApiError && isSessionExpired(e) && relogin === 0) continue;
      throw e;
    }
  }
}

export interface ReservationResponse {
  reserva_id: string;
  documentno?: string;
  reserva_externa_id?: string;
  estado: string;
  repetida?: boolean;
  mesa?: { mesa_id?: string; nombre?: string; zona?: string } | null;
  sobreventa?: boolean;
  pagos?: Array<{ payment_id?: string; documentno?: string; monto_ref?: number; estado?: string }>;
  avisos?: string[];
}

const BACKOFF_MS = [0, 1000, 3000, 7000];

/** Retries network errors, 5xx and 409 REQUEST_IN_PROGRESS with the SAME payload (same reserva_externa_id). */
export async function createReservation(payload: object): Promise<ReservationResponse> {
  let last: unknown;
  for (const wait of BACKOFF_MS) {
    if (wait) await new Promise(r => setTimeout(r, wait));
    try {
      return await call<ReservationResponse>('POST', '/externalRestaurantReservation', payload);
    } catch (e) {
      last = e;
      if (!(e instanceof RestaurantApiError) || !isRetryable(e)) throw e;
    }
  }
  throw last;
}

export function getReservation(reservaId: string) {
  return call<ReservationResponse>('GET', `/externalRestaurantReservation/${encodeURIComponent(reservaId)}`);
}

export function cancelReservation(reservaId: string, motivo: string) {
  return call<ReservationResponse>('POST', '/externalRestaurantReservation/cancel', { reserva_id: reservaId, motivo });
}
