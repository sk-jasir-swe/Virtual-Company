import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  knockRequestSchema,
  type KnockActionResult,
  type KnockRequestDTO,
} from '@vo/shared';
import { evaluateMemberRoomAccess } from '@/lib/accessEvaluator';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import {
  createPendingKnock,
  getKnockCooldownRemaining,
  getRoomOccupants,
} from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json<KnockActionResult>({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = knockRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json<KnockActionResult>({ ok: false, error: 'Invalid knock request' }, { status: 400 });
    }

    const companyId = auth.company._id.toString();
    const membershipId = auth.membership._id.toString();
    const { roomId, note } = parsed.data;

    const evalResult = await evaluateMemberRoomAccess(companyId, membershipId, roomId);
    if (!evalResult) {
      return NextResponse.json<KnockActionResult>({ ok: false, error: 'Room not found' }, { status: 404 });
    }

    const { company, room, decision } = evalResult;
    if (decision.allowedToEnter) {
      return NextResponse.json<KnockActionResult>({ ok: true, status: 'DIRECT_ALLOWED' });
    }
    if (!decision.allowedToKnock) {
      return NextResponse.json<KnockActionResult>(
        { ok: false, status: 'RESTRICTED', error: 'This room is restricted and does not accept knocks.' },
        { status: 403 },
      );
    }

    const cooldown = await getKnockCooldownRemaining(companyId, roomId, membershipId);
    if (cooldown > 0) {
      return NextResponse.json<KnockActionResult>(
        {
          ok: false,
          status: 'COOLDOWN',
          retryAfterSeconds: cooldown,
          error: `Please wait ${cooldown}s before knocking again.`,
        },
        { status: 429 },
      );
    }

    const occupants = await getRoomOccupants(companyId, roomId);
    const approverIds: string[] = [];

    for (const occ of occupants) {
      if (occ.status === 'BUSY') continue;
      const occEval = await evaluateMemberRoomAccess(companyId, occ.membershipId, roomId);
      if (occEval?.decision.canApproveKnocks) {
        approverIds.push(occ.membershipId);
      }
    }

    if (approverIds.length === 0) {
      const allBusy = occupants.length > 0;
      return NextResponse.json<KnockActionResult>(
        {
          ok: false,
          status: 'UNAVAILABLE',
          error: allBusy
            ? `Occupants inside ${room.name} are currently set to Busy / DND.`
            : `No authorized occupant is currently inside ${room.name} to accept your knock.`,
        },
        { status: 409 },
      );
    }

    const timeoutSeconds = company.settings.knockTimeoutSeconds || 45;
    const now = Date.now();
    const candidate: KnockRequestDTO = {
      knockId: randomUUID(),
      companyId,
      roomId,
      roomName: room.name,
      knockerMembershipId: membershipId,
      knockerName: auth.user.fullName,
      knockerAvatarUrl: auth.user.avatarUrl ?? null,
      knockerRoleName: auth.role.name,
      knockerJobTitle: auth.membership.jobTitle,
      note: note ?? '',
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + timeoutSeconds * 1000).toISOString(),
    };

    const { created, knock } = await createPendingKnock(candidate, timeoutSeconds);
    if (created) {
      // Deliver knock popup exclusively to authorized approvers inside the room
      await publishCompanyEvent(companyId, {
        type: 'knock:incoming',
        targetMembershipIds: approverIds,
        payload: knock,
      });
    }

    return NextResponse.json<KnockActionResult>({ ok: true, status: 'PENDING', knock });
  } catch (err) {
    console.error('[POST /api/realtime/knocks]', err);
    return NextResponse.json<KnockActionResult>(
      { ok: false, error: 'Failed to send knock request' },
      { status: 500 },
    );
  }
}
