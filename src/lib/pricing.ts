/**
 * Prices shared by the storefront UI and the order API. The server recomputes
 * every order from these values and the products table; client prices are
 * never trusted.
 */

import { PLAN_BY_PRODUCT } from '@/lib/membershipPlans';

export const SHIPPING_OPTIONS = [
  { id: 'standard', cost: 5 },
  { id: 'express', cost: 15 },
  { id: 'overnight', cost: 30 },
] as const;

export type ShippingMethodId = (typeof SHIPPING_OPTIONS)[number]['id'];

export function getShippingCost(method: string): number {
  return SHIPPING_OPTIONS.find(o => o.id === method)?.cost ?? 0;
}

/**
 * Membership periods. `mensual` is Signature's monthly payment (each payment
 * activates one month); trimestral and semestral remain for earlier tiers.
 */
export const MEMBERSHIP_DURATION_MONTHS: Record<string, number> = { mensual: 1, trimestral: 3, semestral: 6, anual: 12 };

/** Price (USD) of a membership product for a duration, or null if that plan is not sold for it. */
export function membershipPrice(productId: string, duration: string): number | null {
  const price = PLAN_BY_PRODUCT[productId]?.prices[duration as 'mensual' | 'anual'];
  return price === undefined ? null : price;
}

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}
