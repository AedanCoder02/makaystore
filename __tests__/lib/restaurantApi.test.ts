/** @jest-environment node */
const ENV = process.env;

const loginBody = (token: string) => ({
  token,
  user_system: { username: 'web_guacuco' },
  metodos_pago: [{ paymentmethod_id: 'ZELLE', name: 'Zelle', currency_id: 'USD_ID' }],
  conversion: { conversion_rate_collection_id: 'RC1', tasas: [{ iso_code: 'USD', tasa: 36.5 }] },
});
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const fail = (http: number, code: string, message = 'x') => ({
  ok: false,
  status: http,
  json: async () => ({ status: 'ERROR', code: http, message: JSON.stringify({ error: true, message, code }) }),
});

let fetchMock: jest.Mock;

beforeEach(() => {
  jest.resetModules();
  process.env = {
    ...ENV,
    RESTAURANT_API_ENABLED: 'true',
    RESTAURANT_API_BASE_URL: 'https://rest.example:8443/',
    RESTAURANT_API_USERNAME: 'web_guacuco',
    RESTAURANT_API_PASSWORD: 'pw',
    RESTAURANT_API_STATION_ID: 'ST1',
  };
  fetchMock = jest.fn();
  (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void) => { fn(); return 0; }) as never);
});
afterEach(() => { process.env = ENV; jest.restoreAllMocks(); });

describe('restaurantApi', () => {
  it('is off unless enabled and fully configured', async () => {
    delete process.env.RESTAURANT_API_PASSWORD;
    const { restaurantApiConfig } = await import('@/lib/restaurantApi');
    expect(restaurantApiConfig().enabled).toBe(false);
  });

  it('logs in once, sends user and token headers, and caches the session', async () => {
    fetchMock.mockResolvedValueOnce(ok(loginBody('T1'))).mockResolvedValue(ok({ reserva_id: 'R1', estado: 'pending' }));
    const { createReservation } = await import('@/lib/restaurantApi');
    await createReservation({ reserva_externa_id: 'WEB-GUA-R-1' });
    await createReservation({ reserva_externa_id: 'WEB-GUA-R-2' });
    const urls = fetchMock.mock.calls.map(c => c[0]);
    expect(urls.filter(u => u.endsWith('/externalLogin'))).toHaveLength(1);
    const call = fetchMock.mock.calls[1];
    expect(call[0]).toBe('https://rest.example:8443/externalRestaurantReservation');
    expect(call[1].headers).toMatchObject({ user: 'web_guacuco', token: 'T1' });
  });

  it('adds Cloudflare Access headers only when both variables are set', async () => {
    process.env.RESTAURANT_API_CF_ID = 'id1';
    process.env.RESTAURANT_API_CF_SECRET = 'sec1';
    fetchMock.mockResolvedValueOnce(ok(loginBody('T1'))).mockResolvedValue(ok({ reserva_id: 'R1' }));
    const { createReservation } = await import('@/lib/restaurantApi');
    await createReservation({ reserva_externa_id: 'WEB-GUA-R-1' });
    for (const c of fetchMock.mock.calls) {
      expect(c[1].headers).toMatchObject({ 'CF-Access-Client-Id': 'id1', 'CF-Access-Client-Secret': 'sec1' });
    }
    expect(fetchMock.mock.calls[1][1].headers).toMatchObject({ user: 'web_guacuco', token: 'T1' });
  });

  it('logs in again once on 400 INVALID_SESSION and repeats the request', async () => {
    fetchMock
      .mockResolvedValueOnce(ok(loginBody('T1')))
      .mockResolvedValueOnce(fail(400, 'INVALID_SESSION'))
      .mockResolvedValueOnce(ok(loginBody('T2')))
      .mockResolvedValueOnce(ok({ reserva_id: 'R1', estado: 'pending' }));
    const { createReservation } = await import('@/lib/restaurantApi');
    await expect(createReservation({ reserva_externa_id: 'A' })).resolves.toMatchObject({ reserva_id: 'R1' });
    expect(fetchMock.mock.calls[3][1].headers.token).toBe('T2');
  });

  it('does not log in again on 401 (missing permission)', async () => {
    fetchMock.mockResolvedValueOnce(ok(loginBody('T1'))).mockResolvedValueOnce(fail(401, 'ACTION_INVALID_USER'));
    const { createReservation } = await import('@/lib/restaurantApi');
    await expect(createReservation({})).rejects.toMatchObject({ http: 401, code: 'ACTION_INVALID_USER' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries a 500 with the same payload, and never retries a 400', async () => {
    const payload = { reserva_externa_id: 'WEB-GUA-R-9' };
    fetchMock
      .mockResolvedValueOnce(ok(loginBody('T1')))
      .mockResolvedValueOnce(fail(500, '500'))
      .mockResolvedValueOnce(fail(409, 'REQUEST_IN_PROGRESS'))
      .mockResolvedValueOnce(ok({ reserva_id: 'R9', estado: 'pending', repetida: true }));
    const { createReservation } = await import('@/lib/restaurantApi');
    await expect(createReservation(payload)).resolves.toMatchObject({ repetida: true });
    const bodies = fetchMock.mock.calls.slice(1).map(c => c[1].body);
    expect(new Set(bodies).size).toBe(1);

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(fail(400, 'PAYMENT_AMOUNTS'));
    await expect(createReservation(payload)).rejects.toMatchObject({ code: 'PAYMENT_AMOUNTS' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports a network failure as NETWORK', async () => {
    fetchMock.mockRejectedValue(new Error('connect ECONNREFUSED'));
    const { getSession } = await import('@/lib/restaurantApi');
    await expect(getSession()).rejects.toMatchObject({ http: 0, code: 'NETWORK' });
  });
});
