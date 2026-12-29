import { NextRequest, NextResponse } from 'next/server';
import { requireAccess } from '@/lib/apiAuth';
import { sendMembershipWelcomeEmail, sendMembershipContractEmail } from '@/lib/email';
import { mailConfigured } from '@/lib/mailer';

// Sends both membership emails with sample data, so admins can preview them in a real inbox.
export async function POST(req: NextRequest) {
  const gate = await requireAccess('admin');
  if (gate instanceof NextResponse) return gate;
  if (!mailConfigured()) return NextResponse.json({ error: 'Email is not configured' }, { status: 500 });

  const body = await req.json().catch(() => ({}));
  const emails: string[] = (Array.isArray(body.emails) ? body.emails : [])
    .map((e: unknown) => String(e).trim())
    .filter((e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    .slice(0, 5);
  if (emails.length === 0) return NextResponse.json({ error: 'No valid email' }, { status: 400 });

  const tier = ['escape', 'lifestyle', 'signature'].includes(body.tier) ? body.tier : 'lifestyle';
  const amount = tier === 'escape' ? 300 : tier === 'signature' ? 600 : 480;
  const expires = new Date();
  expires.setFullYear(expires.getFullYear() + 1);

  try {
    for (const to of emails) {
      const data = {
        to, name: 'Cliente de Prueba', tier, duration: 'anual', amount,
        orderId: 'PRUEBA-0001', expiresAt: expires.toISOString(), locale: 'es',
      };
      await Promise.all([sendMembershipWelcomeEmail(data), sendMembershipContractEmail(data)]);
    }
  } catch (err) {
    console.error('membership-test-email error:', err);
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Send failed' }, { status: 502 });
  }
  return NextResponse.json({ ok: true, sent: emails });
}
