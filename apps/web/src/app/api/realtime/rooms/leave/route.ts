import { NextResponse } from 'next/server';
import type { PresenceStateDTO } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { getPresence, revokeKnockPass, upsertPresence } from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const companyId = auth.company._id.toString();
  const membershipId = auth.membership._id.toString();

  const current = await getPresence(companyId, membershipId);
  if (!current || !current.roomId) {
    return NextResponse.json({ ok: true });
  }

  await revokeKnockPass(companyId, current.roomId, membershipId);

  const updated: PresenceStateDTO = {
    ...current,
    roomId: null,
    entryMode: null,
    joinedAt: null,
    isSpeaking: false,
    status: current.manualStatus ? current.status : 'AVAILABLE',
  };
  await upsertPresence(companyId, updated);
  await publishCompanyEvent(companyId, {
    type: 'office:presence_delta',
    payload: { member: updated },
  });

  return NextResponse.json({ ok: true });
}
