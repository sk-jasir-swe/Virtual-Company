import { NextResponse } from 'next/server';
import { touchAttendanceLastSeen } from '@/lib/attendance';
import { getAuthContext, resolveAuthClaims } from '@/lib/auth';
import {
  getCompanyPresence,
  getPresence,
  refreshPresenceTtl,
  upsertPresenceAndPublish,
} from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const claims = await resolveAuthClaims();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { companyId, membershipId } = claims;

  const [refreshed, initialPresence] = await Promise.all([
    refreshPresenceTtl(companyId, membershipId),
    getCompanyPresence(companyId),
    touchAttendanceLastSeen(companyId, membershipId),
  ]);

  if (refreshed) {
    return NextResponse.json({ ok: true, presence: initialPresence });
  }

  // Rare path: presence key expired — rebuild from DB auth context
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const existing = await getPresence(companyId, membershipId);
  const rebuilt = {
    membershipId,
    userId: auth.user._id.toString(),
    fullName: auth.user.fullName,
    avatarUrl: auth.user.avatarUrl ?? null,
    avatarConfig: auth.user.avatarConfig ?? null,
    jobTitle: auth.membership.jobTitle,
    roleName: auth.role.name,
    departmentName: auth.department?.name ?? null,
    online: true,
    roomId: existing?.roomId ?? null,
    seatId: existing?.seatId ?? null,
    entryMode: existing?.entryMode ?? null,
    joinedAt: existing?.joinedAt ?? null,
    lastWorkRoomId: existing?.lastWorkRoomId ?? null,
    status:
      existing?.status && existing.status !== 'OFFLINE'
        ? existing.status
        : ('AVAILABLE' as const),
    manualStatus: existing?.manualStatus ?? false,
    statusMessage: existing?.statusMessage ?? '',
    isMuted: existing?.isMuted ?? false,
    isDeafened: existing?.isDeafened ?? false,
    isSpeaking: false,
  };

  await upsertPresenceAndPublish(companyId, rebuilt);
  const presence = [
    ...initialPresence.filter((p) => p.membershipId !== membershipId),
    rebuilt,
  ];
  return NextResponse.json({ ok: true, presence });
}
