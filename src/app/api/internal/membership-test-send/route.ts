import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { sendMembershipWelcomeEmail, sendMembershipContractEmail } from '@/lib/email';

// TEMPORARY: one-time send of the membership emails to two fixed addresses. Remove after use.
const RECIPIENTS = ['ingresos@makaybeachclub.com', 'molinamendozaar@gmail.com'];

export async function GET(req: NextRequest) {
  const expected = process.env.MEMBERSHIP_TEST_TOKEN ?? '';
  const given = req.nextUrl.searchParams.get('token') ?? '';
  if (!expected || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const expires = new Date();
  expires.setFullYear(expires.getFullYear() + 1);
  try {
    for (const to of RECIPIENTS) {
      const data = {
        to, name: 'Cliente de Prueba', tier: 'lifestyle', duration: 'anual', amount: 480,
        orderId: 'PRUEBA-0001', expiresAt: expires.toISOString(), locale: 'es',
      };
      await Promise.all([sendMembershipWelcomeEmail(data), sendMembershipContractEmail(data)]);
    }
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Send failed' }, { status: 502 });
  }
  return NextResponse.json({ ok: true, sent: RECIPIENTS });
}
