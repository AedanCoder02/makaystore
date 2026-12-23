import sql from '@/lib/db';
import { STORE_LOCATION } from '@/lib/location';
import { getShippingCost, membershipPrice, needsShipping, roundMoney } from '@/lib/pricing';
import { ensureMembershipProducts } from '@/lib/membership';
import { PLAN_BY_PRODUCT } from '@/lib/membershipPlans';
import { ensureEventsSchema, parseEventProductId, UPCOMING_GRACE } from '@/lib/events';
import { ensureReservationSchema, parseReservationProductId } from '@/lib/reservationPayments';

export interface IncomingItem {
  productId?: unknown;
  variantId?: unknown;
  quantity?: unknown;
  duration?: unknown;
}

export interface PricedItem {
  productId: string;
  variantId: string;
  quantity: number;
  price: number;
  title: string;
  category: string;
  duration?: string;
}

export interface PricedCart {
  items: PricedItem[];
  subtotal: number;
  /** Member discount in dollars, already taken off `total`. */
  discount: number;
  discountPercent: number;
  shippingCost: number;
  total: number;
}

export class PricingError extends Error {}

interface Variant { id?: string | number; price?: number | string }

/**
 * Rebuilds the cart from the database: product title, category and price
 * (variant price when the variant carries one), membership price from the
 * duration table. Throws PricingError for unknown, inactive or out-of-scope
 * products and invalid quantities.
 */
export async function priceCart(items: IncomingItem[], shippingMethod: string, discountPercent = 0): Promise<PricedCart> {
  if (items.length === 0 || items.length > 50) throw new PricingError('Carrito inválido');

  const allIds = [...new Set(items.map(i => String(i.productId ?? '')))].filter(Boolean);
  const eventIds = allIds.map(parseEventProductId).filter((n): n is number => n !== null);
  const reservationIds = allIds.map(parseReservationProductId).filter((n): n is number => n !== null);
  const ids = allIds.filter(id => parseEventProductId(id) === null && parseReservationProductId(id) === null);

  // A beach reservation is paid on its own: one line, priced from its row, no shipping.
  if (reservationIds.length && items.length > 1) throw new PricingError('La reserva se paga por separado');
  const reservationsById = new Map<string, { title: string; price: number }>();
  if (reservationIds.length) {
    await ensureReservationSchema();
    const rRows = await sql`
      SELECT r.id, r.experience_name, r.reservation_date, r.reservation_time, r.total_price
      FROM reservations r
      LEFT JOIN orders o ON o.id = r.order_id
      WHERE r.id IN ${sql(reservationIds)} AND r.status = 'pending_payment'
        AND (r.order_id IS NULL OR o.payment_status = 'awaiting_payment')
    `;
    for (const r of rRows) {
      reservationsById.set(`reservation-${r.id}`, {
        title: `${r.experience_name ?? 'Reserva'} · ${String(r.reservation_date).slice(0, 10)} ${r.reservation_time}`,
        price: Number(r.total_price),
      });
    }
  }

  // Event tickets are priced from the events table and capped by remaining capacity.
  const eventsById = new Map<string, { title: string; price: number; remaining: number }>();
  if (eventIds.length) {
    await ensureEventsSchema();
    const evRows = await sql`
      SELECT e.id, e.title, e.price, e.capacity,
        COALESCE((SELECT SUM(quantity) FROM event_tickets WHERE event_id = e.id), 0)::int AS sold
      FROM events e
      WHERE e.id IN ${sql(eventIds)} AND e.status = 'active'
        AND (e.event_date IS NULL OR e.event_date >= NOW() - ${UPCOMING_GRACE}::interval)
    `;
    for (const r of evRows) {
      eventsById.set(`event-${r.id}`, {
        title: String(r.title), price: Number(r.price), remaining: Number(r.capacity) - Number(r.sold),
      });
    }
  }
  if (ids.some(id => id.startsWith('membership-'))) await ensureMembershipProducts();
  const rows = ids.length
    ? await sql`
        SELECT p.id, p.title, p.category, p.variants,
               COALESCE(po.price, p.price)::numeric AS price
        FROM products p
        LEFT JOIN product_overrides po ON po.product_id = p.id
        WHERE p.id IN ${sql(ids)} AND p.status = 'active' AND p.location = ${STORE_LOCATION}
      `
    : [];
  const byId = new Map(rows.map(r => [String(r.id), r]));

  const priced: PricedItem[] = items.map(raw => {
    const productId = String(raw.productId ?? '');
    const quantity = Number(raw.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new PricingError('Cantidad inválida');
    }
    const ev = eventsById.get(productId);
    if (ev) {
      if (quantity > ev.remaining) throw new PricingError(`Solo quedan ${Math.max(0, ev.remaining)} entradas para ${ev.title}`);
      return {
        productId, variantId: productId, quantity, price: roundMoney(ev.price),
        title: ev.title, category: 'event',
      };
    }
    const reservation = reservationsById.get(productId);
    if (reservation) {
      if (!(reservation.price > 0)) throw new PricingError('Precio inválido');
      return {
        productId, variantId: productId, quantity: 1, price: roundMoney(reservation.price),
        title: reservation.title, category: 'reservation',
      };
    }
    const row = byId.get(productId);
    if (!row) throw new PricingError('Un producto del carrito ya no está disponible');

    const variantId = String(raw.variantId ?? productId);
    let unit = Number(row.price);

    if (productId.startsWith('membership-')) {
      const duration = String(raw.duration ?? PLAN_BY_PRODUCT[productId]?.defaultDuration ?? 'anual');
      const p = membershipPrice(productId, duration);
      if (p === null) throw new PricingError('Duración de membresía inválida');
      return {
        productId, variantId, quantity: 1, price: p,
        title: String(row.title), category: String(row.category ?? ''), duration,
      };
    }

    const variants: Variant[] = typeof row.variants === 'string' ? JSON.parse(row.variants) : (row.variants ?? []);
    const variant = Array.isArray(variants) ? variants.find(v => String(v.id) === variantId) : undefined;
    if (variant?.price !== undefined && variant.price !== null && !Number.isNaN(Number(variant.price))) {
      unit = Number(variant.price);
    }
    if (!(unit >= 0)) throw new PricingError('Precio inválido');

    return {
      productId, variantId, quantity, price: roundMoney(unit),
      title: String(row.title), category: String(row.category ?? ''),
    };
  });

  const subtotal = roundMoney(priced.reduce((s, i) => s + i.price * i.quantity, 0));
  const shippingCost = reservationIds.length || !needsShipping(priced) ? 0 : getShippingCost(shippingMethod);
  const discount = roundMoney(memberDiscount(priced, discountPercent));
  return {
    items: priced, subtotal, discount, discountPercent: discount > 0 ? discountPercent : 0,
    shippingCost, total: roundMoney(subtotal - discount + shippingCost),
  };
}

/** Member discount applies to store products only, not memberships, event tickets or reservations. */
export function memberDiscount(
  items: Array<{ productId: string; price: number; quantity: number }>,
  discountPercent: number,
): number {
  if (!(discountPercent > 0)) return 0;
  const eligible = items
    .filter(i => !i.productId.startsWith('membership-') && parseEventProductId(i.productId) === null && parseReservationProductId(i.productId) === null)
    .reduce((s, i) => s + i.price * i.quantity, 0);
  return eligible * discountPercent / 100;
}
