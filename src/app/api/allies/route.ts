import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import sql from '@/lib/db';
import { effectiveTier, ensureMembershipSchema, TIER_RANK } from '@/lib/membership';

export async function GET() {
  const { userId } = await auth();

  let userTier = 'free';
  if (userId) {
    // Expired memberships no longer unlock partner codes.
    await ensureMembershipSchema();
    const rows = await sql`SELECT membership_tier, membership_expires_at FROM user_profiles WHERE clerk_id = ${userId}`;
    userTier = effectiveTier(rows[0]?.membership_tier, rows[0]?.membership_expires_at);
  }

  const allies = await sql`
    SELECT id, name, logo_url, description, discount_percent, discount_code, min_tier, display_order
    FROM allies
    WHERE active = true
    ORDER BY display_order ASC, id ASC
  `;

  const userRank = TIER_RANK[userTier] ?? 0;

  const result = allies.map(a => {
    const minRank = TIER_RANK[a.min_tier] ?? 1;
    const hasAccess = userRank >= minRank;
    return {
      id: a.id,
      name: a.name,
      logo_url: a.logo_url,
      description: a.description,
      discount_percent: a.discount_percent,
      discount_code: hasAccess ? a.discount_code : null,
      min_tier: a.min_tier,
      has_access: hasAccess,
    };
  });

  return NextResponse.json(result);
}
