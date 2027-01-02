import { requireAccess } from '@/lib/apiAuth';
import { NextRequest, NextResponse } from 'next/server';
import { pushReservation } from '@/lib/restaurantReservations';

// POST — staff retry sending a paid reservation to the restaurant system.
export async function POST(req: NextRequest) {
  const gate = await requireAccess('staff');
  if (gate instanceof NextResponse) return gate;

  const { id } = await req.json().catch(() => ({}));
  if (!Number.isInteger(Number(id))) return NextResponse.json({ error: 'id requerido' }, { status: 400 });

  const result = await pushReservation(Number(id), true);
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
