import sql from '@/lib/db';
import { MEMBERSHIP_DURATION_MONTHS } from '@/lib/pricing';
import { MEMBERSHIP_PLANS, planEntryPrice, freeMonths } from '@/lib/membershipPlans';
import { STORE_LOCATION } from '@/lib/location';

/**
 * Tiers that count as a membership (free/member are the default, non-member states).
 * escape/lifestyle/signature are the plans on sale; bronze/silver/gold/vip are earlier
 * tiers that existing members keep until they expire.
 */
export const PAID_TIERS = ['escape', 'lifestyle', 'signature', 'bronze', 'silver', 'gold', 'vip'] as const;
export const TIER_RANK: Record<string, number> = {
  free: 0, member: 0, escape: 1, bronze: 1, lifestyle: 2, silver: 2, signature: 3, gold: 3, vip: 4,
};

export function isPaidTier(tier: string | null | undefined): boolean {
  return !!tier && (PAID_TIERS as readonly string[]).includes(tier);
}

/**
 * A membership is active when the tier is a paid tier and it has not expired.
 * Tiers without an expiry date (set by an admin or by lifetime spend) stay active.
 */
export function isMembershipActive(tier: string | null | undefined, expiresAt: Date | string | null | undefined): boolean {
  if (!isPaidTier(tier)) return false;
  if (!expiresAt) return true;
  return new Date(expiresAt).getTime() > Date.now();
}

/** Tier that grants benefits right now: the stored tier when active, otherwise 'free'. */
export function effectiveTier(tier: string | null | undefined, expiresAt: Date | string | null | undefined): string {
  return isMembershipActive(tier, expiresAt) ? (tier as string) : 'free';
}

let schemaReady: Promise<void> | null = null;
/** The membership period columns were added by hand in production; make sure they exist everywhere. */
/**
 * One-time cleanup: memberships used to be handed out by lifetime store spend
 * (100/300/700/1500 -> bronze/silver/gold/vip) with no expiry, so they showed as
 * active without being bought. Resets those rows to 'free'. A row is treated as
 * spend-assigned only when it has no expiry and its tier equals the tier its
 * settled spend would have produced. Recorded in app_migrations so it runs once.
 */
async function clearSpendTiers(): Promise<void> {
  await sql`CREATE TABLE IF NOT EXISTS app_migrations (id TEXT PRIMARY KEY, ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  const done = await sql`SELECT 1 FROM app_migrations WHERE id = 'clear-spend-membership-tiers'`;
  if (done.length) return;
  await sql`
    UPDATE user_profiles up SET membership_tier = 'free', updated_at = NOW()
    FROM (
      SELECT customer_id, COALESCE(SUM(total), 0)::numeric AS spend
      FROM orders
      WHERE payment_status IS NULL OR payment_status IN ('paid', 'verified')
      GROUP BY customer_id
    ) s
    WHERE s.customer_id = up.clerk_id
      AND up.membership_expires_at IS NULL
      AND up.membership_tier = CASE
        WHEN s.spend >= 1500 THEN 'vip'
        WHEN s.spend >= 700 THEN 'gold'
        WHEN s.spend >= 300 THEN 'silver'
        WHEN s.spend >= 100 THEN 'bronze'
      END
  `;
  await sql`INSERT INTO app_migrations (id) VALUES ('clear-spend-membership-tiers') ON CONFLICT (id) DO NOTHING`;
}

export function ensureMembershipSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS membership_started_at TIMESTAMPTZ`;
      await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS membership_expires_at TIMESTAMPTZ`;
      await sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS membership_duration TEXT`;
      await clearSpendTiers().catch(e => console.error('[membership] spend tier cleanup failed', e));
    })().catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}

/**
 * Starts or renews a membership. Renewing the same or a higher tier while the
 * current one is still active adds the new months on top of the remaining time;
 * otherwise the period starts now. Returns the new expiry date.
 */
export async function activateMembership(clerkId: string, tier: string, duration: string): Promise<Date> {
  if (!isPaidTier(tier)) throw new Error(`Invalid membership tier: ${tier}`);
  const durationKey = MEMBERSHIP_DURATION_MONTHS[duration] ? duration : 'anual';
  const months = (MEMBERSHIP_DURATION_MONTHS[duration] ?? 12) + freeMonths(tier, durationKey);
  await ensureMembershipSchema();

  const rows = await sql`
    SELECT membership_tier, membership_expires_at FROM user_profiles WHERE clerk_id = ${clerkId}
  `;
  const current = rows[0];
  const extend = current
    && isMembershipActive(current.membership_tier as string, current.membership_expires_at as Date | null)
    && current.membership_expires_at
    && (TIER_RANK[tier] ?? 0) >= (TIER_RANK[current.membership_tier as string] ?? 0);

  const base = extend ? new Date(current.membership_expires_at as Date) : new Date();
  const expiresAt = new Date(base);
  expiresAt.setMonth(expiresAt.getMonth() + months);

  await sql`
    INSERT INTO user_profiles (clerk_id, membership_tier, membership_started_at, membership_expires_at, membership_duration)
    VALUES (${clerkId}, ${tier}, NOW(), ${expiresAt.toISOString()}, ${durationKey})
    ON CONFLICT (clerk_id) DO UPDATE SET
      membership_tier = ${tier},
      membership_started_at = ${extend ? sql`user_profiles.membership_started_at` : sql`NOW()`},
      membership_expires_at = ${expiresAt.toISOString()},
      membership_duration = ${durationKey},
      updated_at = NOW()
  `;
  return expiresAt;
}

/** Highest membership product in a list of order items, e.g. `membership-gold`. */
export function membershipFromItems(
  items: Array<{ productId?: unknown; id?: unknown; duration?: unknown }>,
): { tier: string; duration: string } | null {
  let best: { tier: string; duration: string } | null = null;
  for (const item of items) {
    const pid = String(item.productId ?? item.id ?? '');
    if (!pid.startsWith('membership-')) continue;
    const tier = pid.slice('membership-'.length);
    if (!isPaidTier(tier)) continue;
    if (!best || (TIER_RANK[tier] ?? 0) > (TIER_RANK[best.tier] ?? 0)) {
      best = { tier, duration: String(item.duration ?? 'anual') };
    }
  }
  return best;
}

/** Member discount when no admin setting applies. */
export const DEFAULT_MEMBER_DISCOUNT_PERCENT = 10;

/**
 * Store discount (percent) for a client: 0 unless their paid membership is active.
 * The admin's per-client override wins, then the tier rate from membership_tier_config,
 * then DEFAULT_MEMBER_DISCOUNT_PERCENT. Escape, Lifestyle and Signature use the
 * Bronze, Silver and Gold rates unless the admin gives them their own row.
 */
export async function getMemberDiscountPercent(clerkId: string | null | undefined): Promise<number> {
  if (!clerkId) return 0;
  await ensureMembershipSchema();
  await ensureMembershipProducts().catch(() => {});
  const rows = await sql`
    SELECT up.membership_tier, up.membership_expires_at, up.discount_override, mtc.discount_percent
    FROM user_profiles up
    LEFT JOIN membership_tier_config mtc ON mtc.tier = COALESCE(
      (SELECT tier FROM membership_tier_config WHERE tier = up.membership_tier),
      CASE up.membership_tier WHEN 'escape' THEN 'bronze' WHEN 'lifestyle' THEN 'silver' WHEN 'signature' THEN 'gold' END
    )
    WHERE up.clerk_id = ${clerkId}
    LIMIT 1
  `;
  const p = rows[0];
  if (!p || !isMembershipActive(p.membership_tier as string, p.membership_expires_at as Date | null)) return 0;
  const raw = p.discount_override ?? p.discount_percent ?? DEFAULT_MEMBER_DISCOUNT_PERCENT;
  const pct = Number(raw);
  return Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
}

const PLAN_PRODUCT_COPY: Record<string, { title: string; description: string; sku: string; image: string }> = {
  'membership-escape': {
    title: 'MAKAY Escape',
    description: 'Tu lugar en la isla, también para los tuyos. 36 días de playa al año, hasta 12 cedibles a tus autorizados, toldo para cuatro, 20% en alimentos y bebidas elegibles. US$300 al año.',
    sku: 'MEM-ESCAPE',
    image: 'https://d8j0ntlcm91z4.cloudfront.net/user_3EB2I1ekVpQy4uJr8950nm5Jt41/hf_20260719_025011_3811970f-3e59-49fb-9c36-e9d66f33d8ad.png',
  },
  'membership-lifestyle': {
    title: 'MAKAY Lifestyle',
    description: 'Cada regreso, una nueva razón para quedarte. 72 días de playa al año, hasta 24 cedibles, 20% en alimentos y bebidas elegibles, preventas y una mejora de ubicación anual. US$480 al año.',
    sku: 'MEM-LIFESTYLE',
    image: 'https://d8j0ntlcm91z4.cloudfront.net/user_3EB2I1ekVpQy4uJr8950nm5Jt41/hf_20260719_025018_a90c7985-632b-45b3-af61-3982b4a580e6.png',
  },
  'membership-signature': {
    title: 'MAKAY Signature',
    description: 'La vida de club, frente al mar. Uso personal frecuente con reserva, 36 días cedibles, atención personal, 20% en alimentos y bebidas elegibles, 25% en hospedajes y vehículos MAKAY. US$60 al mes o US$600 al año.',
    sku: 'MEM-SIGNATURE',
    image: 'https://d8j0ntlcm91z4.cloudfront.net/user_3EB2I1ekVpQy4uJr8950nm5Jt41/hf_20260719_025024_d50b049e-ae8b-481e-a3d8-e015ab48c01c.png',
  },
};

let productsReady: Promise<void> | null = null;
/**
 * Makes sure the Escape, Lifestyle and Signature products exist for this store,
 * retires the earlier Bronze/Silver/Gold products from sale (status 'archived',
 * existing members keep their tier). Runs once per server instance.
 */
export function ensureMembershipProducts(): Promise<void> {
  if (!productsReady) {
    productsReady = (async () => {
      for (const plan of MEMBERSHIP_PLANS) {
        const c = PLAN_PRODUCT_COPY[plan.productId];
        const price = planEntryPrice(plan).price;
        await sql`
          INSERT INTO products (id, title, description, price, image, sku, category, stock, status, variants, location)
          VALUES (${plan.productId}, ${c.title}, ${c.description}, ${price}, ${c.image}, ${c.sku}, 'membership', 9999, 'active', '[]', ${STORE_LOCATION})
          ON CONFLICT (id) DO NOTHING
        `;
      }
      await sql`
        UPDATE products SET status = 'archived', updated_at = NOW()
        WHERE id IN ('membership-bronze', 'membership-silver', 'membership-gold') AND status = 'active'
      `;
      // Undo the 20% rows an earlier version seeded for the new tiers, only where an admin hasn't edited them.
      for (const plan of MEMBERSHIP_PLANS) {
        await sql`
          DELETE FROM membership_tier_config
          WHERE tier = ${plan.key} AND discount_percent = 20 AND label = ${plan.name} AND description = ${'Membresía ' + plan.name}
        `.catch(e => console.error('[membership] tier config cleanup failed', plan.key, e));
      }
    })().catch(e => { productsReady = null; throw e; });
  }
  return productsReady;
}
