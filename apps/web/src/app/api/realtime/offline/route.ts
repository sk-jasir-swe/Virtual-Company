import { NextResponse } from 'next/server';
import { touchAttendanceLastSeen } from '@/lib/attendance';
import { getFastAuthClaims } from '@/lib/auth';
import { removePresenceAndPublishOffline } from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const claims = await getFastAuthClaims();
  if (!claims) return NextResponse.json({ ok: true });

  await Promise.all([
    removePresenceAndPublishOffline(claims.companyId, claims.membershipId),
    touchAttendanceLastSeen(claims.companyId, claims.membershipId, { force: true }),
  ]);
  return NextResponse.json({ ok: true });
}
