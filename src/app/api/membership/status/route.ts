import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureMembershipSchema, getMemberDiscountPercent, isMembershipActive, isPaidTier } from '@/lib/membership';

export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await ensureMembershipSchema();
  const rows = await sql`
    SELECT membership_tier, membership_expires_at, membership_started_at, membership_duration
    FROM user_profiles
    WHERE clerk_id = ${userId}
    LIMIT 1
  `;

  const profile = rows[0];
  if (!profile) {
    return NextResponse.json({
      tier: 'free', active: false, expired: false, duration: null,
      started_at: null, expires_at: null, days_remaining: null, expiry_warning: false, discount_percent: 0,
    });
  }

  const tier = (profile.membership_tier as string | null) ?? 'free';
  const expiresAt = profile.membership_expires_at as Date | null;
  const startedAt = profile.membership_started_at as Date | null;
  const duration = profile.membership_duration as string | null;
  const active = isMembershipActive(tier, expiresAt);

  let daysRemaining: number | null = null;
  if (expiresAt) {
    daysRemaining = Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
  }

  return NextResponse.json({
    tier,
    active,
    expired: isPaidTier(tier) && !active,
    duration,
    started_at: startedAt ? startedAt.toISOString() : null,
    expires_at: expiresAt ? expiresAt.toISOString() : null,
    days_remaining: daysRemaining,
    expiry_warning: active && daysRemaining !== null && daysRemaining <= 14,
    discount_percent: active ? await getMemberDiscountPercent(userId) : 0,
  });
}
