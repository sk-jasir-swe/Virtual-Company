import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { consumeKnockAtomic, getRoomOccupants } from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const cancelSchema = z.object({
  knockId: z.string().min(1),
  roomId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await request.json();
  const parsed = cancelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
  }

  const companyId = auth.company._id.toString();
  const membershipId = auth.membership._id.toString();

  const consumed = await consumeKnockAtomic(companyId, parsed.data.knockId);
  if (consumed && consumed.knockerMembershipId === membershipId) {
    const occupants = await getRoomOccupants(companyId, consumed.roomId);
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
