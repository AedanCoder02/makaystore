import { requireAccess } from '@/lib/apiAuth';
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { activateMembership } from '@/lib/membership';
import { membershipPrice } from '@/lib/pricing';
import { MEMBERSHIP_PLANS, PLAN_BY_KEY } from '@/lib/membershipPlans';

// Plans on sale, for the seller "sell membership" flow (single source: lib/membershipPlans).
export const MEMBERSHIP_TIERS = MEMBERSHIP_PLANS.map(p => ({
  key: p.key,
  label: p.name,
  price: p.prices[p.defaultDuration] ?? 0,
  duration: p.defaultDuration,
  prices: p.prices,
  description: p.beachDays === null
    ? `Uso personal frecuente con reserva, ${p.guestDays} días cedibles, ${p.fnbPercent}% en alimentos y bebidas, ${p.staysPercent}% en hospedajes y vehículos MAKAY.`
    : `${p.beachDays} días al año, hasta ${p.guestDays} cedibles, ${p.fnbPercent}% en alimentos y bebidas elegibles.`,
  color: p.color,
}));

async function ensureTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS membership_sales (
      id           SERIAL PRIMARY KEY,
      seller_id    TEXT,
      customer_id  TEXT,
      customer_email TEXT,
      customer_name  TEXT,
      tier         TEXT NOT NULL,
      price        NUMERIC(10,2),
      payment_method TEXT DEFAULT 'cash',
      notes        TEXT,
      sold_at      TIMESTAMPTZ DEFAULT NOW()
    )
  `;
}

// GET — membership products list (for sell flow)
export async function GET() {
  return NextResponse.json(MEMBERSHIP_TIERS);
}

// POST — sell a membership (seller → customer)
export async function POST(req: NextRequest) {
  const gate = await requireAccess('staff');
  if (gate instanceof NextResponse) return gate;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await ensureTable();

  const { tier, customer_id, customer_email, customer_name, payment_method, notes, price, duration } = await req.json();
  const plan = PLAN_BY_KEY[tier];
  if (!plan) return NextResponse.json({ error: 'Invalid tier' }, { status: 400 });
  const durationKey = typeof duration === 'string' && plan.prices[duration as 'mensual' | 'anual'] !== undefined
    ? duration : plan.defaultDuration;
  if (!customer_email && !customer_id) return NextResponse.json({ error: 'customer_email or customer_id required' }, { status: 400 });

  const finalPrice = price ?? membershipPrice(plan.productId, durationKey);

  // Record the sale
  const sale = await sql`
    INSERT INTO membership_sales (seller_id, customer_id, customer_email, customer_name, tier, price, payment_method, notes)
    VALUES (${userId}, ${customer_id ?? null}, ${customer_email ?? null}, ${customer_name ?? null}, ${tier}, ${finalPrice}, ${payment_method ?? 'cash'}, ${notes ?? ''})
    RETURNING *
  `;

  // Activate the customer's membership for the sold period (one year unless a duration is sent).
  if (customer_id) {
    await activateMembership(customer_id, tier, durationKey)
      .catch(e => console.error('[memberships POST] activation failed', customer_id, e));
  }

  return NextResponse.json(sale[0], { status: 201 });
}
