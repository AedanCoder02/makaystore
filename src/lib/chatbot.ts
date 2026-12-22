import { timingSafeEqual } from 'crypto';
import sql from '@/lib/db';
import { STORE_LOCATION } from '@/lib/location';
import { ensureEventsSchema, EVENT_CLUB, UPCOMING_GRACE } from '@/lib/events';
import { getPaymentSettings, enabledMethods } from '@/lib/payments';
import { MEMBERSHIP_DURATION_MONTHS, SHIPPING_OPTIONS } from '@/lib/pricing';
import { MEMBERSHIP_PLANS, type MembershipPlan } from '@/lib/membershipPlans';
import { DEFAULT_MEMBER_DISCOUNT_PERCENT } from '@/lib/membership';
import { EXPERIENCES, EXTRA_ADDON } from '@/lib/reservationExperiences';

/** New plans use the Bronze/Silver/Gold store discount rates unless they have their own row. */
const LEGACY_RATE_TIER: Record<string, string> = { escape: 'bronze', lifestyle: 'silver', signature: 'gold' };

/**
 * Sales chatbot support. The chat itself runs in n8n (webhook -> AI agent);
 * this app only proxies widget messages to n8n and serves n8n the catalog.
 *
 * Env:
 *  - N8N_CHAT_WEBHOOK_URL   production URL of the n8n chat webhook. Unset = widget hidden.
 *  - CHATBOT_SHARED_SECRET  sent to n8n on every chat call and required by /api/chatbot/catalog.
 */
export const CHATBOT_SECRET_HEADER = 'x-makay-chatbot-secret';

export function chatbotEnabled(): boolean {
  return !!process.env.N8N_CHAT_WEBHOOK_URL && !!process.env.CHATBOT_SHARED_SECRET;
}

export function isValidChatbotSecret(value: string | null): boolean {
  const expected = process.env.CHATBOT_SHARED_SECRET;
  if (!expected || !value) return false;
  const a = Buffer.from(value);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Public plan benefits (proposal of 22 Dec 2026). Values come from lib/membershipPlans. */
function planBenefits(p: MembershipPlan): string[] {
  const out = [
    p.beachDays === null
      ? `Uso personal frecuente con reserva y ${p.guestDays} días cedibles adicionales para autorizados`
      : `${p.beachDays} días de playa al año; hasta ${p.guestDays} cedibles a autorizados dentro del total`,
    'Toldo estándar para hasta cuatro personas, toallas, baños y duchas habilitados',
    `${p.fnbPercent}% en alimentos y bebidas elegibles para el grupo registrado`,
    'Credencial digital, reservas y autorizaciones en la web; aliados activos y agenda del club; bienvenida de miembro',
  ];
  if (p.key !== 'escape') out.push(`Preventas, preferencias registradas y ${p.upgrades} mejora(s) de ubicación al año según disponibilidad`);
  if (p.key === 'signature') out.push(`Atención personal; ${p.staysPercent}% en hospedajes MAKAY y ${p.vehiclesPercent}% en alquiler de vehículos MAKAY`);
  return out;
}

const MEMBERSHIP_RULES_ES = [
  'Un día equivale a una reserva para hasta cuatro personas. Cuatro autorizados no son cuatro toldos; un segundo toldo se contrata aparte.',
  'Con titular: el socio viene con hasta tres invitados y usa una visita personal. Sin titular: envía hasta cuatro personas y usa un día cedible.',
  'Primera línea, tipis, consumos y eventos especiales se contratan según sus condiciones. La membresía no incluye alojamiento, vehículo ni consumo ilimitado.',
  'Signature mensual: US$60 al mes con compromiso de doce meses (US$720); pago anual US$600.',
];

const MANUAL_METHOD_LABELS: Record<string, string> = {
  stripe: 'Tarjeta (Stripe)',
  binance: 'Binance Pay',
  pago_movil: 'Pago Móvil',
  transferencia: 'Transferencia bancaria (Venezuela)',
  zelle: 'Zelle',
  binance_pay_id: 'Binance Pay ID (manual)',
};

/** Reservation hold and refund policy (Aedan, 2026-12-17). Quoted by the agent; it cannot promise exceptions. */
const RESERVATION_POLICY_ES = [
  'La reserva se paga al 100% por adelantado en la web, con los mismos metodos de pago del Checkout; con pago manual se adjunta la captura del comprobante y el equipo la verifica. La reserva queda confirmada cuando el pago se verifica.',
  'La reserva se respeta hasta las 2:00 pm (hora de Venezuela) del dia de la visita.',
  'Si el cliente no avisa que llegara despues de esa hora, la reserva se pasa a otra fecha.',
  'Para llegar despues de las 2:00 pm, el cliente debe avisar al equipo de Makay antes de esa hora.',
  'Los reembolsos solo se hacen en situaciones especificas y quedan a criterio de Makay, que se reserva el derecho de reembolsar. No prometas reembolsos: indica que el equipo evaluara cada caso.',
];

function clip(text: unknown, max: number): string {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

async function memberDiscounts(): Promise<Record<string, number>> {
  try {
    const rows = await sql`SELECT tier, discount_percent FROM membership_tier_config`;
    return Object.fromEntries(rows.map((r: any) => [String(r.tier), Number(r.discount_percent)]));
  } catch {
    return {};
  }
}

/**
 * Everything the sales agent may quote: products, memberships, upcoming events,
 * beach reservations, payment methods and how to buy. Prices are USD.
 * Bank/wallet account details are left out on purpose: the bot sends customers
 * to checkout, which shows them with the order reference.
 */
export async function buildChatbotCatalog() {
  await ensureEventsSchema();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://guacuco.makaybeachclub.com').replace(/\/$/, '');

  const [productRows, eventRows, discounts, payments] = await Promise.all([
    sql`
      SELECT
        p.id, p.title, p.description, p.category, p.variants,
        COALESCE(po.price, p.price)::numeric AS price,
        COALESCE(SUM(ps.quantity), p.stock)::int AS stock
      FROM products p
      LEFT JOIN product_overrides po ON po.product_id = p.id
      LEFT JOIN product_stock ps ON ps.product_id = p.id
      WHERE p.status = 'active' AND p.location = ${STORE_LOCATION}
      GROUP BY p.id, p.title, p.description, p.category, p.variants, p.stock, po.price
      ORDER BY p.category ASC, p.id ASC
    `,
    sql`
      SELECT e.id, e.title, e.description, e.event_date, e.location, e.price, e.capacity, e.tags,
        COALESCE((SELECT SUM(quantity) FROM event_tickets WHERE event_id = e.id), 0)::int AS tickets_sold
      FROM events e
      WHERE e.status = 'active'
        AND (e.club = ${EVENT_CLUB} OR e.club IS NULL)
        AND (e.event_date IS NULL OR e.event_date >= NOW() - ${UPCOMING_GRACE}::interval)
      ORDER BY e.event_date ASC NULLS LAST
      LIMIT 30
    `,
    memberDiscounts(),
    getPaymentSettings(),
  ]);

  const products = productRows
    .filter((r: any) => !String(r.id).startsWith('membership-'))
    .map((r: any) => {
      const variants = typeof r.variants === 'string' ? safeJson(r.variants) : r.variants;
      const options = Array.isArray(variants)
        ? variants
            .map((v: any) => ({
              name: clip([v?.name, v?.type].filter(Boolean).join(' '), 60),
              price_usd: Number.isFinite(Number(v?.price)) ? Number(v.price) : null,
            }))
            .filter(v => v.name)
        : [];
      return {
        id: String(r.id),
        title: clip(r.title, 120),
        category: r.category ?? '',
        price_usd: Number(r.price),
        in_stock: Number(r.stock) > 0,
        options,
        description: clip(r.description, 280),
        url: `${siteUrl}/products/${encodeURIComponent(String(r.id))}`,
      };
    });

  const memberships = MEMBERSHIP_PLANS.map(p => ({
    tier: p.key,
    name: p.name,
    product_id: p.productId,
    plans: Object.entries(p.prices).map(([duration, total]) => ({
      duration,
      months: MEMBERSHIP_DURATION_MONTHS[duration],
      total_usd: total,
    })),
    store_member_discount_percent: discounts[p.key] ?? discounts[LEGACY_RATE_TIER[p.key]] ?? DEFAULT_MEMBER_DISCOUNT_PERCENT,
    benefits: planBenefits(p),
    url: `${siteUrl}/products/${p.productId}`,
  }));

  const events = eventRows.map((e: any) => {
    const capacity = Number(e.capacity ?? 0);
    const sold = Number(e.tickets_sold ?? 0);
    return {
      id: e.id,
      title: clip(e.title, 120),
      date: e.event_date ? new Date(e.event_date).toISOString() : null,
      location: e.location ?? '',
      price_usd: Number(e.price ?? 0),
      seats_left: capacity > 0 ? Math.max(0, capacity - sold) : null,
      description: clip(e.description, 280),
      url: `${siteUrl}/events/${e.id}`,
    };
  });

  const reservations = {
    url: `${siteUrl}/reservations`,
    experiences: EXPERIENCES.map(x => ({
      key: x.key,
      name: x.nameEs,
      name_en: x.nameEn,
      price_usd: x.price ?? null,
      price_weekday_usd: x.priceWeekday ?? null,
      price_weekend_usd: x.priceWeekend ?? null,
      guests_included: x.paxIncluded,
      extra_guest_usd: x.extraPaxPrice,
      note: x.tierNoteEs ?? '',
      includes: x.benefitsEs,
    })),
    extra_per_guest_addon: { price_usd: EXTRA_ADDON.pricePerPax, includes: EXTRA_ADDON.descEs },
    policy: RESERVATION_POLICY_ES,
  };

  return {
    generated_at: new Date().toISOString(),
    store: {
      name: 'Makay Beach Club',
      location: STORE_LOCATION,
      site_url: siteUrl,
      currency: 'USD',
      ves_per_usd: payments.ves_rate || null,
    },
    how_to_buy: [
      `Productos: abrir el producto, elegir opción, "Agregar al carrito", luego ${siteUrl}/cart y Checkout.`,
      `Membresías: abrir la membresía (Escape US$300/año, Lifestyle US$480/año, Signature US$60/mes o US$600/año) y pagar en Checkout. El descuento de miembro aplica en compras posteriores, una vez confirmado el pago de la membresía.`,
      `Eventos: abrir el evento y comprar las entradas; se pagan en Checkout.`,
      `Reservas de playa (tipis, sombras, Oro, Plata, Lobby): reservar en ${siteUrl}/reservations eligiendo fecha y número de personas; se paga el 100% en la misma pagina para asegurarla.`,
      'Pagos manuales (Pago Móvil, transferencia, Zelle, Binance Pay ID): el Checkout muestra los datos de pago; el cliente paga y sube el comprobante, y el equipo lo verifica.',
    ],
    payment_methods: enabledMethods(payments).map(m => MANUAL_METHOD_LABELS[m] ?? m),
    payment_instructions: clip(payments.instructions, 500),
    shipping_usd: Object.fromEntries(SHIPPING_OPTIONS.map(o => [o.id, o.cost])),
    memberships,
    membership_rules: MEMBERSHIP_RULES_ES,
    products,
    events,
    reservations,
  };
}

function safeJson(s: string): unknown {
  try { return JSON.parse(s); } catch { return null; }
}
