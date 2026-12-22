import { NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureMembershipSchema } from '@/lib/membership';

// Public — no auth needed. Returns aggregate counts for the membership page hero stats.
export async function GET() {
  await ensureMembershipSchema().catch(() => {});
  const [members, allies, events] = await Promise.all([
    sql`SELECT COUNT(*) AS count FROM user_profiles WHERE membership_tier IN ('escape', 'lifestyle', 'signature', 'bronze', 'silver', 'gold', 'vip') AND (membership_expires_at IS NULL OR membership_expires_at > NOW())`.catch(() => [{ count: 0 }]),
    sql`SELECT COUNT(*) AS count FROM allies WHERE active = true`.catch(() => [{ count: 0 }]),
    sql`SELECT COUNT(*) AS count FROM events WHERE event_date >= NOW()`.catch(() => [{ count: 0 }]),
  ]);

  return NextResponse.json({
    members: Number(members[0]?.count ?? 0),
    allies:  Number(allies[0]?.count  ?? 0),
    events:  Number(events[0]?.count  ?? 0),
  });
}
