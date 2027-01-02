import { toApiDate, normalizeDocument, paymentAmounts, parseApiError, isRetryable, isSessionExpired, toApiDateFromInstant, stayEnd } from '@/lib/restaurantApiFormat';

describe('toApiDate', () => {
  it('formats local Venezuela time as text', () => {
    expect(toApiDate('2026-12-21', '9:30')).toBe('21/12/2026 09:30:00');
    expect(toApiDate('2026-12-21T00:00:00.000Z', '14:00')).toBe('21/12/2026 14:00:00');
  });
  it('rejects bad input', () => {
    expect(() => toApiDate('21/12/2026', '10:00')).toThrow();
    expect(() => toApiDate('2026-12-21', 'noon')).toThrow();
  });
});

describe('normalizeDocument', () => {
  it('drops dashes and spaces and uppercases', () => {
    expect(normalizeDocument('V-12345678')).toBe('V12345678');
    expect(normalizeDocument(' v 12 345-678 ')).toBe('V12345678');
  });
});

describe('paymentAmounts', () => {
  it('matches the IT example (100 USD at 36.50)', () => {
    expect(paymentAmounts(100, 36.5, 'USD')).toEqual({ amount: 3650, amountref: 100, amountcurrency: 100 });
  });
  it('derives amountref from the rounded Bs amount, with 4 decimals', () => {
    const p = paymentAmounts(10, 36.4567, 'USD');
    expect(p.amount).toBe(364.57);
    expect(p.amountref).toBe(10.0001);
    expect(p.amountcurrency).toBe(10.0001);
  });
  it('uses the Bs amount as method currency for Bs methods', () => {
    const p = paymentAmounts(60, 47.1234, 'VES');
    expect(p.amountcurrency).toBe(p.amount);
    expect(p.amount).toBe(2827.4);
  });
  it('rejects invalid input', () => {
    expect(() => paymentAmounts(0, 36.5, 'USD')).toThrow();
    expect(() => paymentAmounts(10, 0, 'USD')).toThrow();
  });
});

describe('parseApiError', () => {
  it('reads the JSON hidden inside message', () => {
    const body = { status: 'ERROR', code: 400, message: '{"error":true,"message":"Error: fin debe ser mayor que inicio","code":"INVALID_DATES"}' };
    expect(parseApiError(400, body)).toEqual({ http: 400, code: 'INVALID_DATES', message: 'fin debe ser mayor que inicio' });
  });
  it('falls back to plain text', () => {
    expect(parseApiError(500, { message: 'boom' })).toEqual({ http: 500, code: '500', message: 'boom' });
    expect(parseApiError(502, null)).toEqual({ http: 502, code: '502', message: 'HTTP 502' });
  });
});

describe('isRetryable', () => {
  it('retries network, 5xx and in-progress only', () => {
    expect(isRetryable({ http: 0, code: 'NETWORK' })).toBe(true);
    expect(isRetryable({ http: 500, code: '500' })).toBe(true);
    expect(isRetryable({ http: 409, code: 'REQUEST_IN_PROGRESS' })).toBe(true);
    expect(isRetryable({ http: 400, code: 'PAYMENT_AMOUNTS' })).toBe(false);
  });
});

describe('isSessionExpired', () => {
  it('is a 400 INVALID_SESSION, not a 401', () => {
    expect(isSessionExpired({ http: 400, code: 'INVALID_SESSION' })).toBe(true);
    expect(isSessionExpired({ http: 401, code: 'ACTION_INVALID_USER' })).toBe(false);
    expect(isSessionExpired({ http: 400, code: 'INVALID_DATA' })).toBe(false);
  });
});

describe('toApiDateFromInstant', () => {
  it('converts UTC to Venezuela time', () => {
    expect(toApiDateFromInstant(new Date('2026-12-22T18:05:09Z'))).toBe('22/12/2026 14:05:09');
    expect(toApiDateFromInstant(new Date('2026-12-23T02:00:00Z'))).toBe('22/12/2026 22:00:00');
  });
});

describe('stayEnd', () => {
  it('ends the stay at the closing time', () => {
    expect(stayEnd('2026-12-21', '10:00')).toBe('21/12/2026 18:00:00');
    expect(stayEnd('2026-12-21', '17:00', '19:00')).toBe('21/12/2026 19:00:00');
  });
  it('adds 2 hours for a late arrival', () => {
    expect(stayEnd('2026-12-21', '18:00')).toBe('21/12/2026 20:00:00');
  });
});
