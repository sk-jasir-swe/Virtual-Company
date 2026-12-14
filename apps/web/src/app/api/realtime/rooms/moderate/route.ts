import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  AuditLogModel,
  CompanyModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
  UserModel,
  connectDB,
} from '@vo/db';
import type { PresenceStateDTO } from '@vo/shared';
import { resolveLoadedRoomAccess } from '@/lib/accessEvaluator';
import { resolveAuthClaims } from '@/lib/auth';
import { evictFromAudioRoom } from '@/lib/livekitServer';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';
import {
  getPresence,
  upsertPresenceAndPublish,
} from '@/lib/realtimeState';
import { publishCompanyEvent } from '@/lib/redisClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const moderateSchema = z.object({
  roomId: z.string().min(1),
  targetMembershipId: z.string().min(1),
  action: z.enum(['MUTE', 'MOVE_TO_CORRIDOR']),
  reason: z.string().trim().max(180).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit({
      bucket: 'rooms-moderate',
      identifier: `${claims.companyId}:${claims.membershipId}`,
      limit: 30,
      windowSeconds: 60,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const parsed = moderateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid moderation payload' },
        { status: 400 },
      );
    }

    const { companyId, membershipId, userId } = claims;
    const { roomId, targetMembershipId, action, reason } = parsed.data;

    if (targetMembershipId === membershipId) {
      return NextResponse.json(
        { ok: false, error: 'You cannot moderate yourself.' },
        { status: 400 },
      );
    }

    await connectDB();

    const [actorUser, company, actorMembership, room, rules, targetPresence] = await Promise.all([
      UserModel.findById(userId),
      CompanyModel.findById(companyId),
      MembershipModel.findOne({ _id: membershipId, companyId, userId }),
      RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
      RoomPermissionModel.find({ companyId, roomId }),
      getPresence(companyId, targetMembershipId),
    ]);

    if (!actorUser || !company || !actorMembership || actorMembership.statusState !== 'ACTIVE') {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    if (!room) {
      return NextResponse.json({ ok: false, error: 'Room not found' }, { status: 404 });
    }

    const actorRole = await RoleModel.findOne({
      _id: actorMembership.roleId,
      companyId: company._id,
    });
    if (!actorRole) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const accessDecision = resolveLoadedRoomAccess({
      company,
      membership: actorMembership,
      role: actorRole,
      room,
      rules,
      hasActiveKnockPass: false,
    });

    const canModerate =
      Boolean(actorRole.isSystemAdmin) ||
      Boolean(actorRole.workspacePermissions?.manageRooms) ||
      Boolean(actorRole.workspacePermissions?.managePermissions) ||
      accessDecision.canApproveKnocks;

    if (!canModerate) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Only room hosts or workspace admins can mute or move people in this room.',
        },
        { status: 403 },
      );
    }

    if (!targetPresence || !targetPresence.online || targetPresence.roomId !== roomId) {
      return NextResponse.json(
        { ok: false, error: 'That member is no longer inside this room.' },
        { status: 409 },
      );
    }

    const actorName = actorUser.fullName || 'A room host';

    if (action === 'MUTE') {
      const updated: PresenceStateDTO = {
        ...targetPresence,
        isMuted: true,
        isSpeaking: false,
      };

      await Promise.all([
        upsertPresenceAndPublish(companyId, updated),
        publishCompanyEvent(companyId, {
          type: 'room:force_mute',
          targetMembershipIds: [targetMembershipId],
          payload: {
            roomId,
            roomName: room.name,
            byName: actorName,
            reason: reason || `Your microphone was muted by ${actorName}.`,
          },
        }),
        AuditLogModel.create({
          companyId: company._id,
          actorMembershipId: actorMembership._id,
          action: 'ROOM_MEMBER_MUTED',
          targetType: 'Room',
          targetId: roomId,
          metadata: {
            roomName: room.name,
            targetMembershipId,
            targetName: targetPresence.fullName,
            reason: reason || null,
          },
        }).catch(() => {}),
      ]);

      return NextResponse.json({ ok: true, action: 'MUTE', member: updated });
    }

    // MOVE_TO_CORRIDOR: release seat, disconnect live audio, and notify target immediately
    const updated: PresenceStateDTO = {
      ...targetPresence,
      roomId: null,
      seatId: null,
      entryMode: null,
      joinedAt: null,
      isSpeaking: false,
      status: targetPresence.manualStatus ? targetPresence.status : 'AVAILABLE',
    };

    const exitReason = reason || `Moved to the corridor from ${room.name} by ${actorName}.`;

    await Promise.all([
      evictFromAudioRoom({
        companyId,
        roomId,
        membershipId: targetMembershipId,
      }),
      upsertPresenceAndPublish(companyId, updated, {
        revokeKnockPassRoomId: roomId,
      }),
      publishCompanyEvent(companyId, {
        type: 'room:force_exit',
        targetMembershipIds: [targetMembershipId],
        payload: {
          roomId,
          reason: exitReason,
        },
      }),
      AuditLogModel.create({
        companyId: company._id,
        actorMembershipId: actorMembership._id,
        action: 'ROOM_MEMBER_REMOVED',
        targetType: 'Room',
        targetId: roomId,
        metadata: {
          roomName: room.name,
          targetMembershipId,
          targetName: targetPresence.fullName,
          reason: exitReason,
        },
      }).catch(() => {}),
    ]);

    return NextResponse.json({ ok: true, action: 'MOVE_TO_CORRIDOR', member: updated });
  } catch (err) {
    console.error('[POST /api/realtime/rooms/moderate]', err);
    return NextResponse.json({ ok: false, error: 'Unable to moderate room member' }, { status: 500 });
  }
}
