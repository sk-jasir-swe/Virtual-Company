import {
  CompanyModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
  type CompanyDoc,
  type MembershipDoc,
  type RoleDoc,
  type RoomDoc,
  type RoomPermissionDoc,
} from '@vo/db';
import { resolveRoomAccess, type RoomAccessDecision } from '@vo/rbac';
import type { PresenceStateDTO } from '@vo/shared';
import { evictFromAudioRoom } from './livekitServer';
import { publishCompanyEvent } from './redisClient';
import {
  getCompanyPresence,
  getPresence,
  hasValidKnockPass,
  removePresenceAndPublishOffline,
  revokeKnockPass,
  upsertPresenceAndPublish,
} from './realtimeState';

export function resolveLoadedRoomAccess(params: {
  company: CompanyDoc;
  membership: MembershipDoc;
  role: RoleDoc;
  room: RoomDoc;
  rules: RoomPermissionDoc[];
  hasActiveKnockPass?: boolean;
}): RoomAccessDecision {
  const { company, membership, role, room, rules, hasActiveKnockPass = false } = params;
  const companyId = company._id.toString();

  return resolveRoomAccess({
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
    hasActiveKnockPass,
  });
}

export async function evaluateMemberRoomAccess(
  companyId: string,
  membershipId: string,
  roomId: string,
) {
  const [company, membership, room, rules, hasPass] = await Promise.all([
    CompanyModel.findById(companyId),
    MembershipModel.findOne({ _id: membershipId, companyId }),
    RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
    RoomPermissionModel.find({ companyId, roomId }),
    hasValidKnockPass(companyId, roomId, membershipId),
  ]);

  if (!company || !membership || !room) {
    return null;
  }

  const role = await RoleModel.findOne({ _id: membership.roleId, companyId });
  if (!role) return null;

  const decision = resolveLoadedRoomAccess({
    company,
    membership,
    role,
    room,
    rules,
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
  const [, onlineMembers] = await Promise.all([
    broadcastRoomsUpdated(companyId),
    getCompanyPresence(companyId),
  ]);

  const candidates = onlineMembers.filter(
    (m) => m.roomId && (!roomId || m.roomId === roomId),
  );
  if (candidates.length === 0) return;

  const memberIds = candidates.map((m) => m.membershipId);
  const roomIds = Array.from(new Set(candidates.map((m) => m.roomId!)));

  const [company, memberships, rooms, rules, passFlags] = await Promise.all([
    CompanyModel.findById(companyId),
    MembershipModel.find({ _id: { $in: memberIds }, companyId }),
    RoomModel.find({ _id: { $in: roomIds }, companyId, isArchived: false }),
    RoomPermissionModel.find({ companyId, roomId: { $in: roomIds } }),
    Promise.all(candidates.map((m) => hasValidKnockPass(companyId, m.roomId!, m.membershipId))),
  ]);

  if (!company) return;

  const roleIds = Array.from(new Set(memberships.map((m) => m.roleId.toString())));
  const roles = roleIds.length > 0 ? await RoleModel.find({ _id: { $in: roleIds }, companyId }) : [];

  const membershipById = new Map(memberships.map((m) => [m._id.toString(), m]));
  const roomById = new Map(rooms.map((r) => [r._id.toString(), r]));
  const roleById = new Map(roles.map((r) => [r._id.toString(), r]));
  const rulesByRoomId = new Map<string, RoomPermissionDoc[]>();
  for (const rule of rules) {
    const rid = rule.roomId.toString();
    const list = rulesByRoomId.get(rid) ?? [];
    list.push(rule);
    rulesByRoomId.set(rid, list);
  }

  await Promise.all(
    candidates.map(async (member, idx) => {
      const evictedRoomId = member.roomId!;
      const membership = membershipById.get(member.membershipId);
      const room = roomById.get(evictedRoomId);
      const role = membership ? roleById.get(membership.roleId.toString()) : undefined;

      const allowed =
        membership && room && role
          ? resolveLoadedRoomAccess({
              company,
              membership,
              role,
              room,
              rules: rulesByRoomId.get(evictedRoomId) ?? [],
              hasActiveKnockPass: passFlags[idx] ?? false,
            }).allowedToEnter
          : false;

      if (!allowed) {
        const updated: PresenceStateDTO = {
          ...member,
          roomId: null,
          entryMode: null,
          joinedAt: null,
          isSpeaking: false,
        };

        await Promise.all([
          evictFromAudioRoom({
            companyId,
            roomId: evictedRoomId,
            membershipId: member.membershipId,
          }),
          upsertPresenceAndPublish(companyId, updated, {
            revokeKnockPassRoomId: evictedRoomId,
          }),
          publishCompanyEvent(companyId, {
            type: 'room:force_exit',
            targetMembershipIds: [member.membershipId],
            payload: {
              roomId: evictedRoomId,
              reason: 'Room access permissions were updated by an administrator.',
            },
          }),
        ]);
      }
    }),
  );
}

export async function evictSuspendedMember(
  companyId: string,
  membershipId: string,
  reason: string,
): Promise<void> {
  const cur = await getPresence(companyId, membershipId);
  const ops: Promise<unknown>[] = [removePresenceAndPublishOffline(companyId, membershipId)];

  if (cur?.roomId) {
    ops.push(
      evictFromAudioRoom({ companyId, roomId: cur.roomId, membershipId }),
      revokeKnockPass(companyId, cur.roomId, membershipId),
      publishCompanyEvent(companyId, {
        type: 'room:force_exit',
        targetMembershipIds: [membershipId],
        payload: { roomId: cur.roomId, reason },
      }),
    );
  }

  await Promise.all(ops);
}
