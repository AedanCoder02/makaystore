import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureReservationSchema } from '@/lib/reservationPayments';
import { getStaffRole } from '@/lib/payments';
import { normalizeDocument } from '@/lib/restaurantApiFormat';
import { EXPERIENCES, totalPrice } from '@/lib/reservationExperiences';

export async function POST(req: NextRequest) {
  const { name, email, phone, partySize, date, time, experienceKey, experienceName, hasExtraAddon, notes, document, address } = await req.json();

  if (!name || !email || !phone || !partySize || !date || !time || !experienceKey) {
    return NextResponse.json({ error: 'Faltan campos requeridos' }, { status: 400 });
  }

  // The price is always recomputed here; the client total is ignored.
  const experience = EXPERIENCES.find(e => e.key === experienceKey);
  const guests = Number(partySize);
  if (!experience || !Number.isInteger(guests) || guests < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    return NextResponse.json({ error: 'Reserva inválida' }, { status: 400 });
  }
  const total = totalPrice(experience, String(date), guests, !!hasExtraAddon);

  // Staff booking walk-ins or phone reservations are confirmed right away (they can backfill past dates);
  // everyone else gets a reservation that waits for payment.
  const staff = await getStaffRole();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Caracas' });
  if (!staff && String(date) < today) {
    return NextResponse.json({ error: 'La fecha no puede estar en el pasado' }, { status: 400 });
  }
  const status = staff ? 'confirmed' : 'pending_payment';
  // The restaurant system needs the customer's document and fiscal address for every paid web reservation.
  const doc = normalizeDocument(String(document ?? ''));
  const addr = String(address ?? '').trim();
  if (!staff && (doc.length < 5 || addr.length < 5)) {
    return NextResponse.json({ error: 'Ingresa tu cédula, RIF o pasaporte y tu dirección' }, { status: 400 });
  }

  try {
    await ensureReservationSchema();
    const row = await sql`
      INSERT INTO reservations (
        name, email, phone, party_size, reservation_date, reservation_time, zone, notes,
        experience_key, experience_name, total_price, has_extra_addon, status, document, address
      )
      VALUES (
        ${name}, ${email}, ${phone}, ${guests}, ${date}, ${time}, ${experienceKey}, ${notes ?? ''},
        ${experienceKey}, ${experienceName ?? experience.nameEs}, ${total}, ${!!hasExtraAddon}, ${status}, ${doc || null}, ${addr || null}
      )
      RETURNING id, reservation_date, reservation_time, total_price, status
    `;
    return NextResponse.json(row[0]);
  } catch (e: any) {
    console.error('[POST /api/reservations]', e?.message);
    return NextResponse.json({ error: 'No se pudo crear la reserva' }, { status: 500 });
  }
}
