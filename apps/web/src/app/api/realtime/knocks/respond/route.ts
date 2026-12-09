import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { evaluateMemberRoomAccess } from '@/lib/accessEvaluator';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import {
  consumeKnockAtomic,
  getPresence,
  getRoomOccupants,
  grantKnockPass,
  setKnockCooldown,
} from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const respondSchema = z.object({
  knockId: z.string().min(1),
  roomId: z.string().min(1),
  decision: z.enum(['ACCEPT', 'REJECT']),
  reason: z.string().max(140).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const parsed = respondSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid response payload' }, { status: 400 });
    }

    const companyId = auth.company._id.toString();
    const membershipId = auth.membership._id.toString();
    const { knockId, roomId, decision, reason } = parsed.data;

    const responderPresence = await getPresence(companyId, membershipId);
    if (!responderPresence || responderPresence.roomId !== roomId) {
      return NextResponse.json(
        { ok: false, error: 'You must be inside the room to respond to knocks' },
        { status: 403 },
      );
    }

    const evalResult = await evaluateMemberRoomAccess(companyId, membershipId, roomId);
    if (!evalResult || !evalResult.decision.canApproveKnocks) {
      return NextResponse.json(
        { ok: false, error: 'You are not authorized to approve knocks in this room' },
        { status: 403 },
      );
    }

    const knock = await consumeKnockAtomic(companyId, knockId);
    if (!knock || knock.companyId !== companyId || knock.roomId !== roomId) {
      return NextResponse.json(
        { ok: false, error: 'Knock request already handled or expired' },
        { status: 409 },
      );
    }

    const occupants = await getRoomOccupants(companyId, roomId);
    await publishCompanyEvent(companyId, {
      type: 'knock:resolved',
      targetMembershipIds: occupants.map((o) => o.membershipId),
      payload: {
        knockId: knock.knockId,
        roomId,
        decision,
        resolvedByName: auth.user.fullName,
        reason,
      },
    });

    if (decision === 'ACCEPT') {
      const entryWindowSeconds = 45;
      await grantKnockPass({
        companyId,
        roomId,
        membershipId: knock.knockerMembershipId,
        approvedByName: auth.user.fullName,
        entryWindowSeconds,
      });

      await publishCompanyEvent(companyId, {
        type: 'knock:accepted',
        targetMembershipIds: [knock.knockerMembershipId],
        payload: {
          knockId: knock.knockId,
          roomId,
          roomName: knock.roomName,
          approvedByName: auth.user.fullName,
          expiresInSeconds: entryWindowSeconds,
        },
      });
    } else {
      const cooldownSeconds = evalResult.company.settings.knockRejectCooldownSeconds || 30;
      await setKnockCooldown(companyId, roomId, knock.knockerMembershipId, cooldownSeconds);

      await publishCompanyEvent(companyId, {
        type: 'knock:rejected',
        targetMembershipIds: [knock.knockerMembershipId],
        payload: {
          knockId: knock.knockId,
          roomId,
          roomName: knock.roomName,
          reason,
          cooldownSeconds,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/realtime/knocks/respond]', err);
    return NextResponse.json({ ok: false, error: 'Failed to respond to knock' }, { status: 500 });
  }
}
