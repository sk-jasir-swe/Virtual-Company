import { NextResponse } from 'next/server';
import { getFastAuthClaims } from '@/lib/auth';
import { removePresenceAndPublishOffline } from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const claims = await getFastAuthClaims();
  if (!claims) return NextResponse.json({ ok: true });

  await removePresenceAndPublishOffline(claims.companyId, claims.membershipId);
  return NextResponse.json({ ok: true });
}
