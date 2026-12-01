import { requireAccess } from '@/lib/apiAuth';
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureMembershipSchema } from '@/lib/membership';

export async function GET() {
  const gate = await requireAccess('staff');
  if (gate instanceof NextResponse) return gate;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await ensureMembershipSchema();
  const rows = await sql`
    SELECT
      clerk_id,
      membership_tier,
      membership_expires_at,
      membership_duration,
      EXTRACT(DAY FROM (membership_expires_at - NOW()))::int AS days_remaining
    FROM user_profiles
    WHERE
      membership_expires_at IS NOT NULL
      AND membership_tier NOT IN ('free', 'member')
      AND membership_expires_at > NOW()
      AND membership_expires_at <= NOW() + INTERVAL '14 days'
    ORDER BY membership_expires_at ASC
  `;

  return NextResponse.json(rows);
}
