/**
 * MAKAY membership plans (Escape, Lifestyle, Signature), from the commercial
 * proposal of 22 Dec 2026. Client-safe: no database access here.
 *
 * Bronze, Silver, Gold and VIP are the earlier tiers. Members who already hold
 * one keep it until it expires; they are no longer sold.
 */

export type PlanKey = 'escape' | 'lifestyle' | 'signature';

export interface MembershipPlan {
  key: PlanKey;
  productId: `membership-${PlanKey}`;
  name: string;
  /** Price in USD by duration key (see MEMBERSHIP_DURATION_MONTHS). */
  prices: Partial<Record<'mensual' | 'anual', number>>;
  defaultDuration: 'mensual' | 'anual';
  /** Beach days per year for the member; null = frequent personal use with a reservation. */
  beachDays: number | null;
  /** Days the member can hand to authorized guests (within beachDays for Escape and Lifestyle). */
  guestDays: number;
  /** Location upgrades per year, subject to availability. */
  upgrades: number;
  /** Food and drink discount on eligible items, in percent. */
  fnbPercent: number;
  /** Signature only: discount on MAKAY stays and vehicle rental. */
  staysPercent: number;
  vehiclesPercent: number;
  color: string;
  glow: string;
  deep: string;
}

export const MEMBERSHIP_PLANS: MembershipPlan[] = [
  {
    key: 'escape', productId: 'membership-escape', name: 'MAKAY Escape',
    prices: { anual: 300 }, defaultDuration: 'anual',
    beachDays: 36, guestDays: 12, upgrades: 0, fnbPercent: 20, staysPercent: 0, vehiclesPercent: 0,
    color: '#6FA3A0', glow: '#A9D3CF', deep: '#13282a',
  },
  {
    key: 'lifestyle', productId: 'membership-lifestyle', name: 'MAKAY Lifestyle',
    prices: { anual: 480 }, defaultDuration: 'anual',
    beachDays: 72, guestDays: 24, upgrades: 1, fnbPercent: 20, staysPercent: 0, vehiclesPercent: 0,
    color: '#C9A27E', glow: '#EBCBA9', deep: '#2b1f15',
  },
  {
    key: 'signature', productId: 'membership-signature', name: 'MAKAY Signature',
    prices: { mensual: 60, anual: 600 }, defaultDuration: 'anual',
    beachDays: null, guestDays: 36, upgrades: 2, fnbPercent: 20, staysPercent: 25, vehiclesPercent: 25,
    color: '#B98D5E', glow: '#E6BE8E', deep: '#2a1c10',
  },
];

/** MAKAY Signature paid yearly gets 3 extra months at no extra cost. */
export function freeMonths(tier: string, duration: string): number {
  return tier === 'signature' && duration === 'anual' ? 3 : 0;
}

export const PLAN_BY_KEY: Record<string, MembershipPlan> = Object.fromEntries(MEMBERSHIP_PLANS.map(p => [p.key, p]));
export const PLAN_BY_PRODUCT: Record<string, MembershipPlan> = Object.fromEntries(MEMBERSHIP_PLANS.map(p => [p.productId, p]));

/** Earlier tiers shown with the nearest current plan's benefits. */
export const LEGACY_TIER_PLAN: Record<string, PlanKey> = {
  bronze: 'escape', silver: 'lifestyle', gold: 'signature', vip: 'signature',
};

/** The current plan a stored tier corresponds to, or null for free/member. */
export function planForTier(tier: string | null | undefined): MembershipPlan | null {
  if (!tier) return null;
  return PLAN_BY_KEY[tier] ?? PLAN_BY_KEY[LEGACY_TIER_PLAN[tier] ?? ''] ?? null;
}

/** Lowest price of a plan and the duration it belongs to (for "from" labels). */
export function planEntryPrice(plan: MembershipPlan): { price: number; duration: 'mensual' | 'anual' } {
  const anual = plan.prices.anual;
  return anual !== undefined ? { price: anual, duration: 'anual' } : { price: plan.prices.mensual ?? 0, duration: 'mensual' };
}

/** Benefits shown on the site and profile, in display order. */
export type PlanBenefitId =
  | 'beachDays' | 'guestDays' | 'fnb' | 'awning' | 'digital' | 'allies' | 'welcome'
  | 'presales' | 'upgrades' | 'concierge' | 'stays' | 'vehicles';

export const PLAN_BENEFIT_IDS: PlanBenefitId[] = [
  'beachDays', 'guestDays', 'fnb', 'awning', 'digital', 'allies', 'welcome',
  'presales', 'upgrades', 'concierge', 'stays', 'vehicles',
];

/** Cheapest plan that includes each benefit. */
export const BENEFIT_MIN_PLAN: Record<PlanBenefitId, PlanKey> = {
  beachDays: 'escape', guestDays: 'escape', fnb: 'escape', awning: 'escape', digital: 'escape',
  allies: 'escape', welcome: 'escape', presales: 'lifestyle', upgrades: 'lifestyle',
  concierge: 'signature', stays: 'signature', vehicles: 'signature',
};

const PLAN_RANK: Record<PlanKey, number> = { escape: 1, lifestyle: 2, signature: 3 };

export function planHasBenefit(plan: MembershipPlan, id: PlanBenefitId): boolean {
  return PLAN_RANK[plan.key] >= PLAN_RANK[BENEFIT_MIN_PLAN[id]];
}

/** Values a benefit's text needs (days, percents) for one plan. */
export function benefitValues(plan: MembershipPlan) {
  return {
    days: plan.beachDays ?? 0,
    guest: plan.guestDays,
    pct: plan.fnbPercent,
    upgrades: plan.upgrades,
    stays: plan.staysPercent,
    vehicles: plan.vehiclesPercent,
  };
}
