import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { employeeStatusSchema, type PresenceStateDTO } from '@vo/shared';
import { syncAttendanceBreakState } from '@/lib/attendance';
import { resolveAuthClaims } from '@/lib/auth';
import { getPresence, upsertPresenceAndPublish } from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  status: employeeStatusSchema.optional(),
  manualStatus: z.boolean().optional(),
  statusMessage: z.string().max(100).optional(),
  seatId: z.string().max(64).nullable().optional(),
  isMuted: z.boolean().optional(),
  isDeafened: z.boolean().optional(),
  isSpeaking: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid presence update' }, { status: 400 });
  }

  const { companyId, membershipId } = claims;
  const current = await getPresence(companyId, membershipId);
  if (!current) {
    return NextResponse.json({ ok: false, error: 'Not online' }, { status: 409 });
  }

  const patch = parsed.data;
  const nextMuted = patch.isMuted ?? current.isMuted;

  const updated: PresenceStateDTO = {
    ...current,
    status: patch.status ?? current.status,
    manualStatus: patch.manualStatus ?? current.manualStatus,
    statusMessage: patch.statusMessage ?? current.statusMessage,
    seatId: patch.seatId !== undefined ? patch.seatId : (current.seatId ?? null),
    isMuted: nextMuted,
    isDeafened: patch.isDeafened ?? current.isDeafened,
    isSpeaking: nextMuted ? false : (patch.isSpeaking ?? current.isSpeaking),
  };

  const statusChanged = patch.status !== undefined && patch.status !== 'OFFLINE';
  await Promise.all([
    upsertPresenceAndPublish(companyId, updated),
    statusChanged
      ? syncAttendanceBreakState({
          companyId,
          membershipId,
          isBreak: patch.status === 'ON_BREAK',
          reason: patch.status === 'ON_BREAK' ? 'MANUAL_BREAK' : undefined,
        })
      : Promise.resolve(),
  ]);

  return NextResponse.json({ ok: true, member: updated });
}
