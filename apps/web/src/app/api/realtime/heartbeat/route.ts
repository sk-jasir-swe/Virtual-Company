import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import {
  getCompanyPresence,
  getPresence,
  refreshPresenceTtl,
  upsertPresence,
} from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const companyId = auth.company._id.toString();
  const membershipId = auth.membership._id.toString();

  const refreshed = await refreshPresenceTtl(companyId, membershipId);
  if (!refreshed) {
    const existing = await getPresence(companyId, membershipId);
    const rebuilt = {
      membershipId,
      userId: auth.user._id.toString(),
      fullName: auth.user.fullName,
      avatarUrl: auth.user.avatarUrl ?? null,
      jobTitle: auth.membership.jobTitle,
      roleName: auth.role.name,
      departmentName: auth.department?.name ?? null,
      online: true,
      roomId: existing?.roomId ?? null,
      entryMode: existing?.entryMode ?? null,
      joinedAt: existing?.joinedAt ?? null,
      lastWorkRoomId: existing?.lastWorkRoomId ?? null,
      status: existing?.status && existing.status !== 'OFFLINE' ? existing.status : ('AVAILABLE' as const),
      manualStatus: existing?.manualStatus ?? false,
      statusMessage: existing?.statusMessage ?? '',
      isMuted: existing?.isMuted ?? false,
      isDeafened: existing?.isDeafened ?? false,
      isSpeaking: false,
    };
    await upsertPresence(companyId, rebuilt);
    await publishCompanyEvent(companyId, {
      type: 'office:presence_delta',
      payload: { member: rebuilt },
    });
  }

  const presence = await getCompanyPresence(companyId);
  return NextResponse.json({ ok: true, presence });
}
