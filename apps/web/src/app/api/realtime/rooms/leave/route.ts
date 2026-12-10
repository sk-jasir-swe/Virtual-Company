import { NextResponse } from 'next/server';
import type { PresenceStateDTO } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { getPresence, upsertPresenceAndPublish } from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const claims = await resolveAuthClaims();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { companyId, membershipId } = claims;

  const current = await getPresence(companyId, membershipId);
  if (!current || !current.roomId) {
    return NextResponse.json({ ok: true });
  }

  const prevRoomId = current.roomId;
  const updated: PresenceStateDTO = {
    ...current,
    roomId: null,
    seatId: null,
    entryMode: null,
    joinedAt: null,
    isSpeaking: false,
    status: current.manualStatus ? current.status : 'AVAILABLE',
  };

  await upsertPresenceAndPublish(companyId, updated, {
    revokeKnockPassRoomId: prevRoomId,
  });

  return NextResponse.json({ ok: true, member: updated });
}
