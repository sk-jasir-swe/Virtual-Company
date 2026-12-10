import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveAuthClaims } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { consumeKnockAtomic, getRoomOccupants } from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cancelSchema = z.object({
  knockId: z.string().min(1),
  roomId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
  if (!claims) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const { companyId, membershipId } = claims;
  const { knockId, roomId } = parsed.data;

  const [consumed, occupants] = await Promise.all([
    consumeKnockAtomic(companyId, knockId),
    getRoomOccupants(companyId, roomId),
  ]);

  if (consumed && consumed.knockerMembershipId === membershipId) {
    await publishCompanyEvent(companyId, {
      type: 'knock:resolved',
      targetMembershipIds: occupants.map((o) => o.membershipId),
      payload: {
        knockId: consumed.knockId,
        roomId: consumed.roomId,
        decision: 'CANCELLED',
      },
    });
  }

  return NextResponse.json({ ok: true });
}
