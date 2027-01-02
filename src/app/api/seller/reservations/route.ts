import { requireAccess } from '@/lib/apiAuth';
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureReservationSchema } from '@/lib/reservationPayments';
import { ensurePaymentSchema, parseJsonArray } from '@/lib/payments';
import { cancelInRestaurant } from '@/lib/restaurantReservations';

export async function GET(req: NextRequest) {
  const gate = await requireAccess('staff');
  if (gate instanceof NextResponse) return gate;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const range = req.nextUrl.searchParams.get('range') ?? 'upcoming';

  try {
    await ensureReservationSchema();
    await ensurePaymentSchema();
    let rows;
    if (range === 'month') {
      rows = await sql`
        SELECT r.*, o.payment_status, o.payment_methods AS order_payments FROM reservations r LEFT JOIN orders o ON o.id = r.order_id
        WHERE r.reservation_date >= date_trunc('month', CURRENT_DATE)
          AND r.reservation_date < date_trunc('month', CURRENT_DATE) + INTERVAL '1 month'
        ORDER BY r.reservation_date ASC, r.reservation_time ASC
      `;
    } else if (range === 'all') {
      rows = await sql`SELECT r.*, o.payment_status, o.payment_methods AS order_payments FROM reservations r LEFT JOIN orders o ON o.id = r.order_id ORDER BY r.reservation_date DESC, r.reservation_time DESC LIMIT 500`;
    } else {
      rows = await sql`
        SELECT r.*, o.payment_status, o.payment_methods AS order_payments FROM reservations r LEFT JOIN orders o ON o.id = r.order_id
        WHERE r.reservation_date >= CURRENT_DATE AND r.status != 'cancelled'
        ORDER BY r.reservation_date ASC, r.reservation_time ASC
      `;
    }
    return NextResponse.json(rows.map(r => ({
      ...r,
      order_payments: parseJsonArray(r.order_payments),
    })));
  } catch (e: any) {
    console.error('[GET /api/seller/reservations]', e?.message);
    return NextResponse.json({ error: 'No se pudieron cargar las reservas' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const gate = await requireAccess('staff');
  if (gate instanceof NextResponse) return gate;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id, status } = await req.json();
  if (!id || !['confirmed', 'attended', 'cancelled'].includes(status)) {
    return NextResponse.json({ error: 'id y status válido son requeridos' }, { status: 400 });
  }

  try {
    // A reservation the restaurant already holds is cancelled there first, so both systems agree.
    if (status === 'cancelled') {
      const r = await cancelInRestaurant(Number(id), 'Cancelada por Makay');
      if (!r.ok) return NextResponse.json({ error: `No se pudo cancelar en el restaurante: ${r.error}` }, { status: 502 });
    }
    await sql`UPDATE reservations SET status = ${status} WHERE id = ${Number(id)}`;
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error('[PATCH /api/seller/reservations]', e?.message);
    return NextResponse.json({ error: 'No se pudo actualizar la reserva' }, { status: 500 });
  }
}
