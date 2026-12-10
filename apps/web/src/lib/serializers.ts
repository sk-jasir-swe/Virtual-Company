import type {
  AnnouncementDoc,
  AttendanceRecordDoc,
  AuditLogDoc,
  CompanyDoc,
  CompanyHolidayDoc,
  DepartmentDoc,
  DirectMessageDoc,
  GuestPassDoc,
  InvitationDoc,
  LeaveRequestDoc,
  MembershipDoc,
  RoleDoc,
  RoomBookingDoc,
  RoomDoc,
  RoomMessageDoc,
  RoomPermissionDoc,
  StandupEntryDoc,
  UserDoc,
} from '@vo/db';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_INTEGRATIONS_SETTINGS,
  getDefaultSeatCountForRoomType,
  type AnnouncementDTO,
  type AttendanceRecordDTO,
  type AttendanceSettings,
  type AuditLogDTO,
  type CompanyDTO,
  type CompanyHolidayDTO,
  type CompanyIntegrationsSettings,
  type DepartmentDTO,
  type DirectMessageDTO,
  type GuestPassDTO,
  type InvitationDTO,
  type LeaveRequestDTO,
  type MembershipDTO,
  type RoleDTO,
  type RoomBookingDTO,
  type RoomDTO,
  type RoomMessageDTO,
  type RoomPermissionDTO,
  type StandupEntryDTO,
  type UserProfileDTO,
} from '@vo/shared';

export function resolveAttendanceSettings(
  raw?: Partial<AttendanceSettings> | null,
): AttendanceSettings {
  return {
    shiftStartTime: raw?.shiftStartTime || DEFAULT_ATTENDANCE_SETTINGS.shiftStartTime,
    shiftEndTime: raw?.shiftEndTime || DEFAULT_ATTENDANCE_SETTINGS.shiftEndTime,
    graceMinutes:
      typeof raw?.graceMinutes === 'number'
        ? raw.graceMinutes
        : DEFAULT_ATTENDANCE_SETTINGS.graceMinutes,
    halfDayThresholdMinutes:
      typeof raw?.halfDayThresholdMinutes === 'number'
        ? raw.halfDayThresholdMinutes
        : DEFAULT_ATTENDANCE_SETTINGS.halfDayThresholdMinutes,
    autoCheckoutMinutes:
      typeof raw?.autoCheckoutMinutes === 'number'
        ? raw.autoCheckoutMinutes
        : DEFAULT_ATTENDANCE_SETTINGS.autoCheckoutMinutes,
    timezone: raw?.timezone || DEFAULT_ATTENDANCE_SETTINGS.timezone,
    promptOnFirstRoomJoin:
      typeof raw?.promptOnFirstRoomJoin === 'boolean'
        ? raw.promptOnFirstRoomJoin
        : DEFAULT_ATTENDANCE_SETTINGS.promptOnFirstRoomJoin,
    weekOffDays: Array.isArray(raw?.weekOffDays)
      ? raw.weekOffDays
      : [...(DEFAULT_ATTENDANCE_SETTINGS.weekOffDays ?? [0, 6])],
  };
}

export function resolveIntegrationsSettings(
  raw?: Partial<CompanyIntegrationsSettings> | null,
): CompanyIntegrationsSettings {
  return {
    slackWebhookUrl: raw?.slackWebhookUrl ?? DEFAULT_INTEGRATIONS_SETTINGS.slackWebhookUrl,
    teamsWebhookUrl: raw?.teamsWebhookUrl ?? DEFAULT_INTEGRATIONS_SETTINGS.teamsWebhookUrl,
    notifyAnnouncementsToWebhook:
      typeof raw?.notifyAnnouncementsToWebhook === 'boolean'
        ? raw.notifyAnnouncementsToWebhook
        : DEFAULT_INTEGRATIONS_SETTINGS.notifyAnnouncementsToWebhook,
    notifyStatusToWebhook:
      typeof raw?.notifyStatusToWebhook === 'boolean'
        ? raw.notifyStatusToWebhook
        : DEFAULT_INTEGRATIONS_SETTINGS.notifyStatusToWebhook,
    calendarIcsUrl: raw?.calendarIcsUrl ?? DEFAULT_INTEGRATIONS_SETTINGS.calendarIcsUrl,
    allowScreenShare:
      typeof raw?.allowScreenShare === 'boolean'
        ? raw.allowScreenShare
        : DEFAULT_INTEGRATIONS_SETTINGS.allowScreenShare,
  };
}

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
      attendance: resolveAttendanceSettings(doc.settings.attendance),
      integrations: resolveIntegrationsSettings(doc.settings.integrations),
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

export function serializeAttendanceRecord(
  doc: AttendanceRecordDoc,
  member?: AttendanceRecordDTO['member'],
  now = new Date(),
): AttendanceRecordDTO {
  const isClockedIn = Boolean(doc.checkInAt && !doc.checkOutAt);
  const effectiveEnd = doc.checkOutAt ?? now;

  let breakMs = 0;
  let isOnBreak = false;
  const serializedBreaks = (doc.breaks ?? []).map((b) => {
    const end = b.endedAt ?? (isClockedIn ? now : effectiveEnd);
    const ms = Math.max(0, end.getTime() - b.startedAt.getTime());
    breakMs += ms;
    if (!b.endedAt && isClockedIn) {
      isOnBreak = true;
    }
    return {
      startedAt: b.startedAt.toISOString(),
      endedAt: b.endedAt ? b.endedAt.toISOString() : null,
      reason: b.reason,
      durationMinutes: Math.round(ms / 60_000),
    };
  });

  const liveBreakMinutes = isClockedIn ? Math.round(breakMs / 60_000) : doc.breakMinutes;
  const grossMs = doc.checkInAt
    ? Math.max(0, effectiveEnd.getTime() - doc.checkInAt.getTime())
    : 0;
  const liveWorkMinutes = isClockedIn
    ? Math.max(0, Math.round(grossMs / 60_000) - liveBreakMinutes)
    : doc.workMinutes;

  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    date: doc.date,
    checkInAt: doc.checkInAt ? doc.checkInAt.toISOString() : null,
    checkOutAt: doc.checkOutAt ? doc.checkOutAt.toISOString() : null,
    lastSeenAt: doc.lastSeenAt ? doc.lastSeenAt.toISOString() : null,
    workMinutes: liveWorkMinutes,
    breakMinutes: liveBreakMinutes,
    status: doc.status,
    isClockedIn,
    isOnBreak,
    missedClockOut: Boolean(doc.missedClockOut),
    autoClosedAt: doc.autoClosedAt ? doc.autoClosedAt.toISOString() : null,
    breaks: serializedBreaks,
    regularization: doc.regularization
      ? {
          status: doc.regularization.status,
          requestedCheckInAt: doc.regularization.requestedCheckInAt
            ? doc.regularization.requestedCheckInAt.toISOString()
            : null,
          requestedCheckOutAt: doc.regularization.requestedCheckOutAt
            ? doc.regularization.requestedCheckOutAt.toISOString()
            : null,
          reason: doc.regularization.reason,
          requestedAt: doc.regularization.requestedAt.toISOString(),
          reviewedByMembershipId: doc.regularization.reviewedByMembershipId
            ? doc.regularization.reviewedByMembershipId.toString()
            : null,
          reviewedByName: doc.regularization.reviewedByName ?? null,
          reviewedAt: doc.regularization.reviewedAt
            ? doc.regularization.reviewedAt.toISOString()
            : null,
          reviewNote: doc.regularization.reviewNote ?? null,
        }
      : null,
    ...(member ? { member } : {}),
  };
}

export function serializeLeaveRequest(
  doc: LeaveRequestDoc,
  member?: LeaveRequestDTO['member'],
): LeaveRequestDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    type: doc.type,
    startDate: doc.startDate,
    endDate: doc.endDate,
    daysCount: doc.daysCount,
    reason: doc.reason,
    status: doc.status,
    reviewedByMembershipId: doc.reviewedByMembershipId
      ? doc.reviewedByMembershipId.toString()
      : null,
    reviewedByName: doc.reviewedByName ?? null,
    reviewedAt: doc.reviewedAt ? doc.reviewedAt.toISOString() : null,
    reviewNote: doc.reviewNote ?? null,
    createdAt: doc.createdAt.toISOString(),
    ...(member ? { member } : {}),
  };
}

export function serializeCompanyHoliday(doc: CompanyHolidayDoc): CompanyHolidayDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    date: doc.date,
    name: doc.name,
    isOptional: Boolean(doc.isOptional),
  };
}

export function serializeDirectMessage(doc: DirectMessageDoc): DirectMessageDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    pairKey: doc.pairKey,
    senderMembershipId: doc.senderMembershipId.toString(),
    recipientMembershipId: doc.recipientMembershipId.toString(),
    senderName: doc.senderName,
    senderAvatarUrl: doc.senderAvatarUrl ?? null,
    content: doc.deletedAt ? 'Message deleted' : doc.content,
    readAt: doc.readAt ? doc.readAt.toISOString() : null,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeAnnouncement(doc: AnnouncementDoc): AnnouncementDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    authorMembershipId: doc.authorMembershipId.toString(),
    authorName: doc.authorName,
    authorRoleName: doc.authorRoleName,
    title: doc.title,
    body: doc.body,
    priority: doc.priority,
    pinned: Boolean(doc.pinned),
    expiresAt: doc.expiresAt ? doc.expiresAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeStandupEntry(
  doc: StandupEntryDoc,
  member?: StandupEntryDTO['member'],
): StandupEntryDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    date: doc.date,
    planToday: doc.planToday ?? '',
    completedSummary: doc.completedSummary ?? '',
    blockers: doc.blockers ?? '',
    tasks: (doc.tasks ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      done: Boolean(t.done),
    })),
    updatedAt: doc.updatedAt.toISOString(),
    ...(member ? { member } : {}),
  };
}

export function serializeRoomBooking(
  doc: RoomBookingDoc,
  roomName?: string,
): RoomBookingDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    roomId: doc.roomId.toString(),
    roomName,
    title: doc.title,
    organizerMembershipId: doc.organizerMembershipId
      ? doc.organizerMembershipId.toString()
      : null,
    organizerName: doc.organizerName,
    startsAt: doc.startsAt.toISOString(),
    endsAt: doc.endsAt.toISOString(),
    source: doc.source,
    externalEventId: doc.externalEventId ?? null,
  };
}

export function serializeGuestPass(
  doc: GuestPassDoc,
  inviteUrl?: string,
  roomName?: string,
): GuestPassDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    roomId: doc.roomId.toString(),
    roomName,
    label: doc.label,
    requiresApproval: Boolean(doc.requiresApproval),
    maxUses: doc.maxUses,
    usedCount: doc.usedCount,
    expiresAt: doc.expiresAt.toISOString(),
    isRevoked: Boolean(doc.isRevoked),
    createdAt: doc.createdAt.toISOString(),
    inviteUrl,
  };
}

export function serializeAuditLog(
  doc: AuditLogDoc,
  actorName: string | null = null,
): AuditLogDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    actorMembershipId: doc.actorMembershipId ? doc.actorMembershipId.toString() : null,
    actorName,
    action: doc.action,
    targetType: doc.targetType,
    targetId: doc.targetId,
    metadata: doc.metadata ?? {},
    createdAt: doc.createdAt.toISOString(),
  };
}
