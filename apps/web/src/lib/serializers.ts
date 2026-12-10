import type {
  CompanyDoc,
  DepartmentDoc,
  InvitationDoc,
  MembershipDoc,
  RoleDoc,
  RoomDoc,
  RoomMessageDoc,
  RoomPermissionDoc,
  UserDoc,
} from '@vo/db';
import {
  getDefaultSeatCountForRoomType,
  type CompanyDTO,
  type DepartmentDTO,
  type InvitationDTO,
  type MembershipDTO,
  type RoleDTO,
  type RoomDTO,
  type RoomMessageDTO,
  type RoomPermissionDTO,
  type UserProfileDTO,
} from '@vo/shared';

export function serializeCompany(doc: CompanyDoc): CompanyDTO {
  return {
    id: doc._id.toString(),
    name: doc.name,
    slug: doc.slug,
    logoUrl: doc.logoUrl ?? null,
    settings: {
      knockTimeoutSeconds: doc.settings.knockTimeoutSeconds,
      knockRejectCooldownSeconds: doc.settings.knockRejectCooldownSeconds,
      defaultJoinMutedInLargeRooms: doc.settings.defaultJoinMutedInLargeRooms,
      largeRoomThreshold: doc.settings.largeRoomThreshold,
      allowAdminBypassRestricted: doc.settings.allowAdminBypassRestricted,
      defaultChatRetentionDays: doc.settings.defaultChatRetentionDays ?? null,
    },
    plan: doc.plan,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeUser(doc: UserDoc): UserProfileDTO {
  return {
    id: doc._id.toString(),
    email: doc.email,
    fullName: doc.fullName,
    avatarUrl: doc.avatarUrl ?? null,
    avatarConfig: doc.avatarConfig ?? null,
    timezone: doc.timezone,
  };
}

export function serializeDepartment(doc: DepartmentDoc): DepartmentDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    name: doc.name,
    color: doc.color,
    defaultRoomId: doc.defaultRoomId ? doc.defaultRoomId.toString() : null,
  };
}

export function serializeRole(doc: RoleDoc): RoleDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    name: doc.name,
    slug: doc.slug,
    isSystemAdmin: doc.isSystemAdmin,
    isDefault: doc.isDefault,
    hierarchyLevel: doc.hierarchyLevel,
    workspacePermissions: { ...doc.workspacePermissions },
  };
}

export function serializeMembership(
  doc: MembershipDoc,
  user: UserDoc,
  role?: RoleDoc | null,
  department?: DepartmentDoc | null,
): MembershipDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    userId: doc.userId.toString(),
    roleId: doc.roleId.toString(),
    departmentId: doc.departmentId ? doc.departmentId.toString() : null,
    jobTitle: doc.jobTitle,
    bio: doc.bio ?? '',
    defaultRoomId: doc.defaultRoomId ? doc.defaultRoomId.toString() : null,
    statusState: doc.statusState,
    joinedAt: doc.joinedAt.toISOString(),
    user: serializeUser(user),
    role: role ? serializeRole(role) : undefined,
    department: department ? serializeDepartment(department) : null,
  };
}

export function serializeRoom(doc: RoomDoc): RoomDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    name: doc.name,
    slug: doc.slug,
    type: doc.type,
    zone: doc.zone,
    departmentId: doc.departmentId ? doc.departmentId.toString() : null,
    description: doc.description ?? '',
    capacity: doc.capacity,
    seatCount:
      typeof doc.seatCount === 'number' && doc.seatCount >= 1
        ? doc.seatCount
        : Math.min(Math.max(1, doc.capacity || 8), getDefaultSeatCountForRoomType(doc.type)),
    defaultAccess: doc.defaultAccess,
    autoStatusOnEnter: doc.autoStatusOnEnter ?? null,
    chatConfig: {
      enabled: doc.chatConfig.enabled,
      retentionDays: doc.chatConfig.retentionDays ?? null,
      hideHistoryForKnockGuests: doc.chatConfig.hideHistoryForKnockGuests,
    },
    layout: {
      gridX: doc.layout.gridX,
      gridY: doc.layout.gridY,
      colSpan: doc.layout.colSpan,
      rowSpan: doc.layout.rowSpan,
      roomCode: doc.layout.roomCode,
    },
    isArchived: doc.isArchived,
  };
}

export function serializeRoomPermission(doc: RoomPermissionDoc): RoomPermissionDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    roomId: doc.roomId.toString(),
    targetType: doc.targetType,
    targetId: doc.targetId.toString(),
    accessType: doc.accessType,
    canApproveKnocks: doc.canApproveKnocks,
  };
}

export function serializeRoomMessage(doc: RoomMessageDoc): RoomMessageDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    roomId: doc.roomId.toString(),
    senderMembershipId: doc.senderMembershipId.toString(),
    senderSnapshot: {
      fullName: doc.senderSnapshot.fullName,
      avatarUrl: doc.senderSnapshot.avatarUrl ?? null,
      roleName: doc.senderSnapshot.roleName,
    },
    type: doc.type,
    content: doc.deletedAt ? 'Message deleted' : doc.content,
    replyToMessageId: doc.replyToMessageId ? doc.replyToMessageId.toString() : null,
    replyPreview: doc.replyPreview ?? null,
    mentions: (doc.mentions ?? []).map((m) => m.toString()),
    reactions: (doc.reactions ?? []).map((r) => ({
      emoji: r.emoji,
      membershipIds: r.membershipIds.map((m) => m.toString()),
    })),
    editedAt: doc.editedAt ? doc.editedAt.toISOString() : null,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeInvitation(doc: InvitationDoc, inviteUrl?: string): InvitationDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    email: doc.email,
    roleId: doc.roleId.toString(),
    departmentId: doc.departmentId ? doc.departmentId.toString() : null,
    jobTitle: doc.jobTitle,
    status: doc.status,
    expiresAt: doc.expiresAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    inviteUrl,
  };
}
