import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  CompanyModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
  UserModel,
  connectDB,
} from '@vo/db';
import { resolveLoadedRoomAccess } from '@/lib/accessEvaluator';
import { resolveAuthClaims } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import {
  consumeKnockAtomic,
  getCompanyPresence,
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
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const parsed = respondSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid response payload' }, { status: 400 });
    }

    const { userId, companyId, membershipId } = claims;
    const { knockId, roomId, decision, reason } = parsed.data;

    await connectDB();

    // Roundtrip 1: Load auth entities, room, RBAC rules, and live presence in parallel
    const [user, company, membership, room, rules, companyPresence] = await Promise.all([
      UserModel.findById(userId),
      CompanyModel.findById(companyId),
      MembershipModel.findOne({ _id: membershipId, companyId, userId }),
      RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
      RoomPermissionModel.find({ companyId, roomId }),
      getCompanyPresence(companyId),
    ]);

    if (!user || !company || !membership || membership.statusState !== 'ACTIVE') {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const responderPresence = companyPresence.find((p) => p.membershipId === membershipId);
    if (!responderPresence || responderPresence.roomId !== roomId) {
      return NextResponse.json(
        { ok: false, error: 'You must be inside the room to respond to knocks' },
        { status: 403 },
      );
    }

    if (!room) {
      return NextResponse.json(
        { ok: false, error: 'You are not authorized to approve knocks in this room' },
        { status: 403 },
      );
    }

    const role = await RoleModel.findOne({ _id: membership.roleId, companyId: company._id });
    if (!role) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const rbacDecision = resolveLoadedRoomAccess({
      company,
      membership,
      role,
      room,
      rules,
      hasActiveKnockPass: false,
    });
    if (!rbacDecision.canApproveKnocks) {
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

    const occupants = companyPresence.filter((o) => o.online && o.roomId === roomId);

    const resolvedBroadcast = publishCompanyEvent(companyId, {
      type: 'knock:resolved',
      targetMembershipIds: occupants.map((o) => o.membershipId),
      payload: {
        knockId: knock.knockId,
        roomId,
        decision,
        resolvedByName: user.fullName,
        reason,
      },
    });

    if (decision === 'ACCEPT') {
      const entryWindowSeconds = 45;
      // Grant pass first so the knocker's immediate /enter request sees it, while resolving room cards in parallel
      await Promise.all([
        resolvedBroadcast,
        grantKnockPass({
          companyId,
          roomId,
          membershipId: knock.knockerMembershipId,
          approvedByName: user.fullName,
          entryWindowSeconds,
        }),
      ]);

      await publishCompanyEvent(companyId, {
        type: 'knock:accepted',
        targetMembershipIds: [knock.knockerMembershipId],
        payload: {
          knockId: knock.knockId,
          roomId,
          roomName: knock.roomName,
          approvedByName: user.fullName,
          expiresInSeconds: entryWindowSeconds,
        },
      });
    } else {
      const cooldownSeconds = company.settings.knockRejectCooldownSeconds || 30;
      await Promise.all([
        resolvedBroadcast,
        setKnockCooldown(companyId, roomId, knock.knockerMembershipId, cooldownSeconds),
        publishCompanyEvent(companyId, {
          type: 'knock:rejected',
          targetMembershipIds: [knock.knockerMembershipId],
          payload: {
            knockId: knock.knockId,
            roomId,
            roomName: knock.roomName,
            reason,
            cooldownSeconds,
          },
        }),
      ]);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/realtime/knocks/respond]', err);
    return NextResponse.json({ ok: false, error: 'Failed to respond to knock' }, { status: 500 });
  }
}
