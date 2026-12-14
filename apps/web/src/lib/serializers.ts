import type {
  AnnouncementDoc,
  AttendanceRecordDoc,
  AuditLogDoc,
  CompanyAssetDoc,
  CompanyDoc,
  CompanyHolidayDoc,
  DepartmentDoc,
  DirectMessageDoc,
  ExpenseClaimDoc,
  GuestPassDoc,
  HrPolicyDocModelDoc,
  HrTicketDoc,
  InvitationDoc,
  LeaveRequestDoc,
  MembershipDoc,
  OnboardingChecklistDoc,
  PayrollRecordDoc,
  PerformanceGoalDoc,
  RoleDoc,
  RoomBookingDoc,
  RoomDoc,
  RoomMessageDoc,
  RoomNoteDoc,
  RoomPermissionDoc,
  RoomPollDoc,
  ShiftTemplateDoc,
  StandupEntryDoc,
  TimesheetEntryDoc,
  UserDoc,
} from '@vo/db';
import { canEnterFullRoom } from '@vo/rbac';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_EMPLOYEE_HR_PROFILE,
  DEFAULT_HRMS_SETTINGS,
  DEFAULT_INTEGRATIONS_SETTINGS,
  getDefaultSeatCountForRoomType,
  type AnnouncementDTO,
  type AttendanceRecordDTO,
  type AttendanceSettings,
  type AuditLogDTO,
  type CompanyAssetDTO,
  type CompanyDTO,
  type CompanyHolidayDTO,
  type CompanyHrmsSettings,
  type CompanyIntegrationsSettings,
  type DepartmentDTO,
  type DirectMessageDTO,
  type EmployeeHrProfile,
  type ExpenseClaimDTO,
  type GuestPassDTO,
  type HrPolicyDocDTO,
  type HrTicketDTO,
  type InvitationDTO,
  type LeaveRequestDTO,
  type MembershipDTO,
  type OnboardingChecklistDTO,
  type PayrollRecordDTO,
  type PerformanceGoalDTO,
  type RoleDTO,
  type RoomBookingDTO,
  type RoomDTO,
  type RoomMessageDTO,
  type RoomNoteDTO,
  type RoomPermissionDTO,
  type RoomPollDTO,
  type ShiftTemplateDTO,
  type StandupEntryDTO,
  type TimesheetEntryDTO,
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
    minBreakMinutes:
      typeof raw?.minBreakMinutes === 'number'
        ? raw.minBreakMinutes
        : (DEFAULT_ATTENDANCE_SETTINGS.minBreakMinutes ?? 5),
    maxBreakMinutes:
      typeof raw?.maxBreakMinutes === 'number'
        ? raw.maxBreakMinutes
        : (DEFAULT_ATTENDANCE_SETTINGS.maxBreakMinutes ?? 30),
    maxDailyBreakMinutes:
      typeof raw?.maxDailyBreakMinutes === 'number'
        ? raw.maxDailyBreakMinutes
        : (DEFAULT_ATTENDANCE_SETTINGS.maxDailyBreakMinutes ?? 60),
    maxBreaksPerDay:
      typeof raw?.maxBreaksPerDay === 'number'
        ? raw.maxBreaksPerDay
        : (DEFAULT_ATTENDANCE_SETTINGS.maxBreaksPerDay ?? 4),
    paidBreakMinutes:
      typeof raw?.paidBreakMinutes === 'number'
        ? raw.paidBreakMinutes
        : (DEFAULT_ATTENDANCE_SETTINGS.paidBreakMinutes ?? 30),
  };
}

export function resolveHrmsSettings(
  raw?: Partial<CompanyHrmsSettings> | null,
): CompanyHrmsSettings {
  return {
    currency: raw?.currency ?? DEFAULT_HRMS_SETTINGS.currency,
    payCycleDay:
      typeof raw?.payCycleDay === 'number' ? raw.payCycleDay : DEFAULT_HRMS_SETTINGS.payCycleDay,
    workingDaysPerMonth:
      typeof raw?.workingDaysPerMonth === 'number'
        ? raw.workingDaysPerMonth
        : DEFAULT_HRMS_SETTINGS.workingDaysPerMonth,
    defaultPfPercent:
      typeof raw?.defaultPfPercent === 'number'
        ? raw.defaultPfPercent
        : DEFAULT_HRMS_SETTINGS.defaultPfPercent,
    defaultProfessionalTax:
      typeof raw?.defaultProfessionalTax === 'number'
        ? raw.defaultProfessionalTax
        : DEFAULT_HRMS_SETTINGS.defaultProfessionalTax,
    leaveQuotas: {
      CASUAL:
        typeof raw?.leaveQuotas?.CASUAL === 'number'
          ? raw.leaveQuotas.CASUAL
          : DEFAULT_HRMS_SETTINGS.leaveQuotas.CASUAL,
      SICK:
        typeof raw?.leaveQuotas?.SICK === 'number'
          ? raw.leaveQuotas.SICK
          : DEFAULT_HRMS_SETTINGS.leaveQuotas.SICK,
      EARNED:
        typeof raw?.leaveQuotas?.EARNED === 'number'
          ? raw.leaveQuotas.EARNED
          : DEFAULT_HRMS_SETTINGS.leaveQuotas.EARNED,
      WFH:
        typeof raw?.leaveQuotas?.WFH === 'number'
          ? raw.leaveQuotas.WFH
          : DEFAULT_HRMS_SETTINGS.leaveQuotas.WFH,
      UNPAID:
        typeof raw?.leaveQuotas?.UNPAID === 'number'
          ? raw.leaveQuotas.UNPAID
          : DEFAULT_HRMS_SETTINGS.leaveQuotas.UNPAID,
    },
  };
}

export function resolveEmployeeHrProfile(
  raw?: Partial<EmployeeHrProfile> | null,
): EmployeeHrProfile {
  return {
    employeeCode: raw?.employeeCode ?? null,
    managerMembershipId: raw?.managerMembershipId ?? null,
    joiningDate: raw?.joiningDate ?? null,
    dateOfBirth: raw?.dateOfBirth ?? null,
    employmentType: raw?.employmentType ?? DEFAULT_EMPLOYEE_HR_PROFILE.employmentType,
    workLocation: raw?.workLocation ?? DEFAULT_EMPLOYEE_HR_PROFILE.workLocation,
    phone: raw?.phone ?? '',
    emergencyContact: raw?.emergencyContact ?? '',
    salaryStructure: {
      basicMonthly: Number(raw?.salaryStructure?.basicMonthly ?? 0),
      hraMonthly: Number(raw?.salaryStructure?.hraMonthly ?? 0),
      specialAllowanceMonthly: Number(raw?.salaryStructure?.specialAllowanceMonthly ?? 0),
      pfDeductionMonthly: Number(raw?.salaryStructure?.pfDeductionMonthly ?? 0),
      taxDeductionMonthly: Number(raw?.salaryStructure?.taxDeductionMonthly ?? 0),
      otherDeductionsMonthly: Number(raw?.salaryStructure?.otherDeductionsMonthly ?? 0),
      bankAccountMasked: raw?.salaryStructure?.bankAccountMasked ?? '',
      panMasked: raw?.salaryStructure?.panMasked ?? '',
    },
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
      hrms: resolveHrmsSettings(doc.settings.hrms),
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
    workspacePermissions: {
      ...doc.workspacePermissions,
      enterFullRooms: canEnterFullRoom(doc),
    },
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
    hrProfile: resolveEmployeeHrProfile(doc.hrProfile),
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
      label: b.label || undefined,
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

export function serializePayrollRecord(
  doc: PayrollRecordDoc,
  member?: PayrollRecordDTO['member'],
): PayrollRecordDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    month: doc.month,
    currency: doc.currency || 'INR',
    basicPay: doc.basicPay,
    hraPay: doc.hraPay,
    specialAllowance: doc.specialAllowance,
    bonus: doc.bonus,
    grossPay: doc.grossPay,
    pfDeduction: doc.pfDeduction,
    taxDeduction: doc.taxDeduction,
    otherDeductions: doc.otherDeductions,
    lopDays: doc.lopDays,
    lopDeduction: doc.lopDeduction,
    totalDeductions: doc.totalDeductions,
    netPay: doc.netPay,
    presentDays: doc.presentDays,
    halfDays: doc.halfDays,
    unpaidLeaveDays: doc.unpaidLeaveDays,
    absentDays: doc.absentDays,
    workingDays: doc.workingDays,
    status: doc.status,
    paidAt: doc.paidAt ? doc.paidAt.toISOString() : null,
    notes: doc.notes ?? '',
    createdAt: doc.createdAt.toISOString(),
    ...(member ? { member } : {}),
  };
}

export function serializeExpenseClaim(
  doc: ExpenseClaimDoc,
  member?: ExpenseClaimDTO['member'],
): ExpenseClaimDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    category: doc.category,
    title: doc.title,
    description: doc.description ?? '',
    amount: doc.amount,
    currency: doc.currency || 'INR',
    expenseDate: doc.expenseDate,
    receiptRef: doc.receiptRef ?? '',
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

export function serializeCompanyAsset(
  doc: CompanyAssetDoc,
  assignedMemberName: string | null = null,
): CompanyAssetDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    assetTag: doc.assetTag,
    name: doc.name,
    category: doc.category,
    serialNumber: doc.serialNumber ?? '',
    condition: doc.condition,
    status: doc.status,
    assignedMembershipId: doc.assignedMembershipId ? doc.assignedMembershipId.toString() : null,
    assignedMemberName,
    assignedAt: doc.assignedAt ? doc.assignedAt.toISOString() : null,
    notes: doc.notes ?? '',
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeOnboardingChecklist(
  doc: OnboardingChecklistDoc,
  memberName = 'Employee',
  memberJobTitle = 'Team Member',
): OnboardingChecklistDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    memberName,
    memberJobTitle,
    type: doc.type,
    targetDate: doc.targetDate ?? null,
    status: doc.status,
    items: (doc.items ?? []).map((it) => ({
      id: it.id,
      title: it.title,
      category: it.category,
      ownerRole: it.ownerRole,
      completed: Boolean(it.completed),
      completedAt: it.completedAt ? it.completedAt.toISOString() : null,
    })),
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializePerformanceGoal(
  doc: PerformanceGoalDoc,
  memberName = 'Employee',
  memberJobTitle = 'Team Member',
): PerformanceGoalDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    memberName,
    memberJobTitle,
    cycle: doc.cycle,
    title: doc.title,
    description: doc.description ?? '',
    targetMetric: doc.targetMetric ?? '',
    progressPercent: doc.progressPercent,
    status: doc.status,
    selfReview: doc.selfReview ?? '',
    managerRating: doc.managerRating ?? null,
    managerFeedback: doc.managerFeedback ?? '',
    reviewedByName: doc.reviewedByName ?? null,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializeHrPolicyDoc(doc: HrPolicyDocModelDoc): HrPolicyDocDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    title: doc.title,
    category: doc.category,
    version: doc.version,
    summary: doc.summary,
    content: doc.content,
    effectiveDate: doc.effectiveDate,
    updatedByName: doc.updatedByName,
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializeHrTicket(
  doc: HrTicketDoc,
  memberName = 'Employee',
  memberEmail = '',
): HrTicketDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    memberName,
    memberEmail,
    category: doc.category,
    subject: doc.subject,
    description: doc.description,
    priority: doc.priority,
    status: doc.status,
    resolutionNote: doc.resolutionNote ?? '',
    resolvedByName: doc.resolvedByName ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializeRoomNote(doc: RoomNoteDoc): RoomNoteDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    roomId: doc.roomId.toString(),
    content: doc.content ?? '',
    actionItems: (doc.actionItems ?? []).map((it) => ({
      id: it.id,
      text: it.text,
      done: Boolean(it.done),
      assigneeName: it.assigneeName ?? '',
    })),
    updatedByName: doc.updatedByName ?? '',
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
  };
}

export function serializeRoomPoll(doc: RoomPollDoc): RoomPollDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    roomId: doc.roomId.toString(),
    question: doc.question,
    options: (doc.options ?? []).map((opt) => ({
      id: opt.id,
      label: opt.label,
      voterMembershipIds: Array.isArray(opt.voterMembershipIds) ? opt.voterMembershipIds : [],
    })),
    allowMultiple: Boolean(doc.allowMultiple),
    closed: Boolean(doc.closed),
    createdByMembershipId: doc.createdByMembershipId.toString(),
    createdByName: doc.createdByName,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
  };
}

export function serializeShiftTemplate(doc: ShiftTemplateDoc): ShiftTemplateDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    name: doc.name,
    startTime: doc.startTime,
    endTime: doc.endTime,
    graceMinutes: doc.graceMinutes,
    halfDayThresholdMinutes: doc.halfDayThresholdMinutes,
    weekOffDays: Array.isArray(doc.weekOffDays) ? doc.weekOffDays : [0, 6],
    color: doc.color || '#2B5B84',
    assignedMembershipIds: Array.isArray(doc.assignedMembershipIds)
      ? doc.assignedMembershipIds
      : [],
    isDefault: Boolean(doc.isDefault),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
  };
}

export function serializeTimesheetEntry(
  doc: TimesheetEntryDoc,
  employeeName = 'Employee',
  employeeJobTitle = '',
  departmentName: string | null = null,
): TimesheetEntryDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    membershipId: doc.membershipId.toString(),
    employeeName,
    employeeJobTitle,
    departmentName,
    date: doc.date,
    projectName: doc.projectName,
    taskSummary: doc.taskSummary,
    hours: Number(doc.hours),
    billable: Boolean(doc.billable),
    status: doc.status,
    reviewedByName: doc.reviewedByName ?? null,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
  };
}
