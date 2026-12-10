import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { employeeStatusSchema, type PresenceStateDTO } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { getPresence, upsertPresence } from '@/lib/realtimeState';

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
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid presence update' }, { status: 400 });
  }

  const companyId = auth.company._id.toString();
  const membershipId = auth.membership._id.toString();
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

  await upsertPresence(companyId, updated);
  await publishCompanyEvent(companyId, {
    type: 'office:presence_delta',
    payload: { member: updated },
  });

  return NextResponse.json({ ok: true, member: updated });
}
