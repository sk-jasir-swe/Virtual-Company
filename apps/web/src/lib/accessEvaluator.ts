import {
  CompanyModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
} from '@vo/db';
import { resolveRoomAccess } from '@vo/rbac';
import type { PresenceStateDTO } from '@vo/shared';
import { evictFromAudioRoom } from './livekitServer';
import { publishCompanyEvent } from './redisClient';
import {
  getCompanyPresence,
  getPresence,
  hasValidKnockPass,
  removePresence,
  revokeKnockPass,
  upsertPresence,
} from './realtimeState';

export async function evaluateMemberRoomAccess(
  companyId: string,
  membershipId: string,
  roomId: string,
) {
  const [company, membership, room, rules] = await Promise.all([
    CompanyModel.findById(companyId),
    MembershipModel.findOne({ _id: membershipId, companyId }),
    RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
    RoomPermissionModel.find({ companyId, roomId }),
  ]);

  if (!company || !membership || !room) {
    return null;
  }

  const role = await RoleModel.findOne({ _id: membership.roleId, companyId });
  if (!role) return null;

  const hasPass = await hasValidKnockPass(companyId, roomId, membershipId);

  const decision = resolveRoomAccess({
    membership: {
      id: membership._id.toString(),
      companyId,
      roleId: role._id.toString(),
      statusState: membership.statusState,
      isSystemAdmin: role.isSystemAdmin,
      workspacePermissions: role.workspacePermissions,
    },
    room: {
      id: room._id.toString(),
      companyId,
      defaultAccess: room.defaultAccess,
      isArchived: room.isArchived,
      hideHistoryForKnockGuests: room.chatConfig.hideHistoryForKnockGuests,
    },
    rules: rules.map((r) => ({
      companyId: r.companyId.toString(),
      roomId: r.roomId.toString(),
      targetType: r.targetType,
      targetId: r.targetId.toString(),
      accessType: r.accessType,
      canApproveKnocks: r.canApproveKnocks,
    })),
    companySettings: {
      allowAdminBypassRestricted: company.settings.allowAdminBypassRestricted,
    },
    hasActiveKnockPass: hasPass,
  });

  return { company, membership, role, room, decision };
}

/**
 * Broadcasts room/permission changes across Vercel serverless instances via Redis Pub/Sub
 * and immediately evicts anyone whose live room access was downgraded to RESTRICTED.
 */
export async function broadcastRoomsUpdated(companyId: string): Promise<void> {
  await publishCompanyEvent(companyId, {
    type: 'office:rooms_updated',
    payload: {},
  });
}

export async function enforceRoomPermissionChanges(
  companyId: string,
  roomId?: string,
): Promise<void> {
  await broadcastRoomsUpdated(companyId);

  const onlineMembers = await getCompanyPresence(companyId);
  for (const member of onlineMembers) {
    if (!member.roomId) continue;
    if (roomId && member.roomId !== roomId) continue;

    const evalRes = await evaluateMemberRoomAccess(companyId, member.membershipId, member.roomId);
    if (!evalRes || !evalRes.decision.allowedToEnter) {
      const evictedRoomId = member.roomId;
      await evictFromAudioRoom({
        companyId,
        roomId: evictedRoomId,
        membershipId: member.membershipId,
      });
      await revokeKnockPass(companyId, evictedRoomId, member.membershipId);

      const updated: PresenceStateDTO = {
        ...member,
        roomId: null,
        entryMode: null,
        joinedAt: null,
        isSpeaking: false,
      };
      await upsertPresence(companyId, updated);

      await publishCompanyEvent(companyId, {
        type: 'room:force_exit',
        targetMembershipIds: [member.membershipId],
        payload: {
          roomId: evictedRoomId,
          reason: 'Room access permissions were updated by an administrator.',
        },
      });
      await publishCompanyEvent(companyId, {
        type: 'office:presence_delta',
        payload: { member: updated },
      });
    }
  }
}

export async function evictSuspendedMember(
  companyId: string,
  membershipId: string,
  reason: string,
): Promise<void> {
  const cur = await getPresence(companyId, membershipId);
  if (cur?.roomId) {
    await evictFromAudioRoom({ companyId, roomId: cur.roomId, membershipId });
    await revokeKnockPass(companyId, cur.roomId, membershipId);
    await publishCompanyEvent(companyId, {
      type: 'room:force_exit',
      targetMembershipIds: [membershipId],
      payload: { roomId: cur.roomId, reason },
    });
  }

  await removePresence(companyId, membershipId);

  if (cur) {
    await publishCompanyEvent(companyId, {
      type: 'office:presence_delta',
      payload: {
        member: {
          ...cur,
          online: false,
          roomId: null,
          entryMode: null,
          joinedAt: null,
          isSpeaking: false,
          status: 'OFFLINE',
        },
      },
    });
  }
}
