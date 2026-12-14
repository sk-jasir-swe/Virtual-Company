import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type {
  AssetCategory,
  AssetCondition,
  AssetStatus,
  AttendanceBreakReason,
  AttendanceStatus,
  CompanySettings,
  EmployeeHrProfile,
  EmployeeStatus,
  ExpenseCategory,
  ExpenseStatus,
  GoalStatus,
  HrPolicyCategory,
  HrTicketCategory,
  HrTicketPriority,
  HrTicketStatus,
  HumanAvatarConfig,
  LeaveStatus,
  LeaveType,
  PayrollStatus,
  PermissionTargetType,
  RoomAccessType,
  RoomChatConfig,
  RoomFloorLayout,
  RoomType,
  RoomZone,
  StandupTaskItemDTO,
  WorkspacePermissions,
} from '@vo/shared';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_COMPANY_SETTINGS,
  DEFAULT_EMPLOYEE_HR_PROFILE,
  DEFAULT_HRMS_SETTINGS,
  DEFAULT_INTEGRATIONS_SETTINGS,
} from '@vo/shared';
import { tenantIsolationPlugin } from './tenantPlugin.js';

// ---------------------------------------------------------------------------
// 1. Company
// ---------------------------------------------------------------------------
export interface CompanyDoc extends Document {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  logoUrl: string | null;
  ownerUserId: Types.ObjectId;
  settings: CompanySettings;
  plan: 'FREE' | 'PRO' | 'ENTERPRISE';
  createdAt: Date;
  updatedAt: Date;
}

const companySchema = new Schema<CompanyDoc>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    logoUrl: { type: String, default: null },
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    settings: {
      knockTimeoutSeconds: { type: Number, default: DEFAULT_COMPANY_SETTINGS.knockTimeoutSeconds },
      knockRejectCooldownSeconds: {
        type: Number,
        default: DEFAULT_COMPANY_SETTINGS.knockRejectCooldownSeconds,
      },
      defaultJoinMutedInLargeRooms: {
        type: Boolean,
        default: DEFAULT_COMPANY_SETTINGS.defaultJoinMutedInLargeRooms,
      },
      largeRoomThreshold: { type: Number, default: DEFAULT_COMPANY_SETTINGS.largeRoomThreshold },
      allowAdminBypassRestricted: {
        type: Boolean,
        default: DEFAULT_COMPANY_SETTINGS.allowAdminBypassRestricted,
      },
      defaultChatRetentionDays: {
        type: Number,
        default: DEFAULT_COMPANY_SETTINGS.defaultChatRetentionDays,
      },
      attendance: {
        shiftStartTime: {
          type: String,
          default: DEFAULT_ATTENDANCE_SETTINGS.shiftStartTime,
        },
        shiftEndTime: {
          type: String,
          default: DEFAULT_ATTENDANCE_SETTINGS.shiftEndTime,
        },
        graceMinutes: {
          type: Number,
          default: DEFAULT_ATTENDANCE_SETTINGS.graceMinutes,
        },
        halfDayThresholdMinutes: {
          type: Number,
          default: DEFAULT_ATTENDANCE_SETTINGS.halfDayThresholdMinutes,
        },
        autoCheckoutMinutes: {
          type: Number,
          default: DEFAULT_ATTENDANCE_SETTINGS.autoCheckoutMinutes,
        },
        timezone: {
          type: String,
          default: DEFAULT_ATTENDANCE_SETTINGS.timezone,
        },
        promptOnFirstRoomJoin: {
          type: Boolean,
          default: DEFAULT_ATTENDANCE_SETTINGS.promptOnFirstRoomJoin,
        },
        weekOffDays: {
          type: [Number],
          default: () => [...(DEFAULT_ATTENDANCE_SETTINGS.weekOffDays ?? [0, 6])],
        },
        minBreakMinutes: {
          type: Number,
          default: DEFAULT_ATTENDANCE_SETTINGS.minBreakMinutes,
        },
        maxBreakMinutes: {
          type: Number,
          default: DEFAULT_ATTENDANCE_SETTINGS.maxBreakMinutes,
        },
        maxDailyBreakMinutes: {
          type: Number,
          default: DEFAULT_ATTENDANCE_SETTINGS.maxDailyBreakMinutes,
        },
        maxBreaksPerDay: {
          type: Number,
          default: DEFAULT_ATTENDANCE_SETTINGS.maxBreaksPerDay,
        },
        paidBreakMinutes: {
          type: Number,
          default: DEFAULT_ATTENDANCE_SETTINGS.paidBreakMinutes,
        },
      },
      integrations: {
        slackWebhookUrl: {
          type: String,
          default: DEFAULT_INTEGRATIONS_SETTINGS.slackWebhookUrl,
        },
        teamsWebhookUrl: {
          type: String,
          default: DEFAULT_INTEGRATIONS_SETTINGS.teamsWebhookUrl,
        },
        notifyAnnouncementsToWebhook: {
          type: Boolean,
          default: DEFAULT_INTEGRATIONS_SETTINGS.notifyAnnouncementsToWebhook,
        },
        notifyStatusToWebhook: {
          type: Boolean,
          default: DEFAULT_INTEGRATIONS_SETTINGS.notifyStatusToWebhook,
        },
        calendarIcsUrl: {
          type: String,
          default: DEFAULT_INTEGRATIONS_SETTINGS.calendarIcsUrl,
        },
        allowScreenShare: {
          type: Boolean,
          default: DEFAULT_INTEGRATIONS_SETTINGS.allowScreenShare,
        },
      },
      hrms: {
        currency: {
          type: String,
          enum: ['INR', 'USD', 'EUR', 'GBP'],
          default: DEFAULT_HRMS_SETTINGS.currency,
        },
        payCycleDay: {
          type: Number,
          default: DEFAULT_HRMS_SETTINGS.payCycleDay,
        },
        workingDaysPerMonth: {
          type: Number,
          default: DEFAULT_HRMS_SETTINGS.workingDaysPerMonth,
        },
        defaultPfPercent: {
          type: Number,
          default: DEFAULT_HRMS_SETTINGS.defaultPfPercent,
        },
        defaultProfessionalTax: {
          type: Number,
          default: DEFAULT_HRMS_SETTINGS.defaultProfessionalTax,
        },
        leaveQuotas: {
          CASUAL: { type: Number, default: DEFAULT_HRMS_SETTINGS.leaveQuotas.CASUAL },
          SICK: { type: Number, default: DEFAULT_HRMS_SETTINGS.leaveQuotas.SICK },
          EARNED: { type: Number, default: DEFAULT_HRMS_SETTINGS.leaveQuotas.EARNED },
          WFH: { type: Number, default: DEFAULT_HRMS_SETTINGS.leaveQuotas.WFH },
          UNPAID: { type: Number, default: DEFAULT_HRMS_SETTINGS.leaveQuotas.UNPAID },
        },
      },
    },
    plan: { type: String, enum: ['FREE', 'PRO', 'ENTERPRISE'], default: 'FREE' },
  },
  { timestamps: true, collection: 'companies' },
);

// ---------------------------------------------------------------------------
// 2. User (Profile & Auth Data Only — Zero Audio/Video Storage)
// ---------------------------------------------------------------------------
export interface RefreshTokenRecord {
  tokenHash: string;
  expiresAt: Date;
  userAgent: string;
}

export interface UserDoc extends Document {
  _id: Types.ObjectId;
  email: string;
  passwordHash: string;
  fullName: string;
  avatarUrl: string | null;
  avatarConfig: HumanAvatarConfig | null;
  timezone: string;
  emailVerifiedAt: Date | null;
  passwordResetTokenHash?: string | null;
  passwordResetExpiresAt?: Date | null;
  refreshTokenHashes: RefreshTokenRecord[];
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    avatarUrl: { type: String, default: null },
    avatarConfig: { type: Schema.Types.Mixed, default: null },
    timezone: { type: String, default: 'UTC' },
    emailVerifiedAt: { type: Date, default: null },
    passwordResetTokenHash: { type: String, default: null, index: true },
    passwordResetExpiresAt: { type: Date, default: null },
    refreshTokenHashes: [
      {
        tokenHash: { type: String, required: true },
        expiresAt: { type: Date, required: true },
        userAgent: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true, collection: 'users' },
);

// ---------------------------------------------------------------------------
// 3. Department (Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface DepartmentDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  name: string;
  color: string;
  defaultRoomId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const departmentSchema = new Schema<DepartmentDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    color: { type: String, default: '#475569' },
    defaultRoomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
  },
  { timestamps: true, collection: 'departments' },
);
departmentSchema.index({ companyId: 1, name: 1 }, { unique: true });
departmentSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 4. Role (Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface RoleDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  name: string;
  slug: string;
  isSystemAdmin: boolean;
  isDefault: boolean;
  hierarchyLevel: number;
  workspacePermissions: WorkspacePermissions;
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<RoleDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    isSystemAdmin: { type: Boolean, default: false },
    isDefault: { type: Boolean, default: false },
    hierarchyLevel: { type: Number, default: 20 },
    workspacePermissions: {
      manageCompany: { type: Boolean, default: false },
      manageEmployees: { type: Boolean, default: false },
      manageRoles: { type: Boolean, default: false },
      manageRooms: { type: Boolean, default: false },
      managePermissions: { type: Boolean, default: false },
      viewLiveDashboard: { type: Boolean, default: false },
      enterFullRooms: { type: Boolean, default: undefined },
    },
  },
  { timestamps: true, collection: 'roles' },
);
roleSchema.index({ companyId: 1, slug: 1 }, { unique: true });
roleSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 5. Membership (Links User <-> Company, Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface MembershipDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  userId: Types.ObjectId;
  roleId: Types.ObjectId;
  departmentId: Types.ObjectId | null;
  jobTitle: string;
  bio: string;
  defaultRoomId: Types.ObjectId | null;
  statusState: 'ACTIVE' | 'SUSPENDED';
  joinedAt: Date;
  hrProfile?: Partial<EmployeeHrProfile>;
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<MembershipDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    jobTitle: { type: String, default: 'Team Member', trim: true },
    bio: { type: String, default: '', trim: true },
    defaultRoomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    statusState: { type: String, enum: ['ACTIVE', 'SUSPENDED'], default: 'ACTIVE' },
    joinedAt: { type: Date, default: () => new Date() },
    hrProfile: {
      employeeCode: { type: String, default: DEFAULT_EMPLOYEE_HR_PROFILE.employeeCode, trim: true },
      managerMembershipId: { type: String, default: DEFAULT_EMPLOYEE_HR_PROFILE.managerMembershipId },
      joiningDate: { type: String, default: DEFAULT_EMPLOYEE_HR_PROFILE.joiningDate },
      dateOfBirth: { type: String, default: DEFAULT_EMPLOYEE_HR_PROFILE.dateOfBirth },
      employmentType: {
        type: String,
        enum: ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'],
        default: DEFAULT_EMPLOYEE_HR_PROFILE.employmentType,
      },
      workLocation: { type: String, default: DEFAULT_EMPLOYEE_HR_PROFILE.workLocation, trim: true },
      phone: { type: String, default: '', trim: true },
      emergencyContact: { type: String, default: '', trim: true },
      salaryStructure: {
        basicMonthly: { type: Number, default: 0 },
        hraMonthly: { type: Number, default: 0 },
        specialAllowanceMonthly: { type: Number, default: 0 },
        pfDeductionMonthly: { type: Number, default: 0 },
        taxDeductionMonthly: { type: Number, default: 0 },
        otherDeductionsMonthly: { type: Number, default: 0 },
        bankAccountMasked: { type: String, default: '', trim: true },
        panMasked: { type: String, default: '', trim: true },
      },
    },
  },
  { timestamps: true, collection: 'memberships' },
);
membershipSchema.index({ companyId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ companyId: 1, roleId: 1 });
membershipSchema.index({ companyId: 1, departmentId: 1 });
membershipSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 6. Room (Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface RoomDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  name: string;
  slug: string;
  type: RoomType;
  zone: RoomZone;
  departmentId: Types.ObjectId | null;
  description: string;
  capacity: number;
  seatCount: number;
  defaultAccess: RoomAccessType;
  autoStatusOnEnter: EmployeeStatus | null;
  chatConfig: RoomChatConfig;
  layout: RoomFloorLayout;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const roomSchema = new Schema<RoomDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    type: {
      type: String,
      enum: ['WORK', 'CABIN', 'MEETING', 'CONFERENCE', 'COMMON', 'VERANDA', 'CANTEEN'],
      required: true,
    },
    zone: {
      type: String,
      enum: ['EXECUTIVE', 'WORKSPACE', 'COLLABORATION', 'SOCIAL'],
      default: 'WORKSPACE',
    },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    description: { type: String, default: '', trim: true },
    capacity: { type: Number, default: 16 },
    seatCount: { type: Number, default: 8 },
    defaultAccess: {
      type: String,
      enum: ['DIRECT_ENTRY', 'KNOCK_REQUIRED', 'RESTRICTED'],
      default: 'DIRECT_ENTRY',
    },
    autoStatusOnEnter: {
      type: String,
      enum: ['WORKING', 'ON_BREAK', 'IN_MEETING', 'BUSY', 'AVAILABLE', 'OFFLINE', null],
      default: 'WORKING',
    },
    chatConfig: {
      enabled: { type: Boolean, default: true },
      retentionDays: { type: Number, default: 30 },
      hideHistoryForKnockGuests: { type: Boolean, default: true },
    },
    layout: {
      gridX: { type: Number, default: 0 },
      gridY: { type: Number, default: 0 },
      colSpan: { type: Number, default: 4 },
      rowSpan: { type: Number, default: 2 },
      roomCode: { type: String, default: 'RM-01' },
    },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'rooms' },
);
roomSchema.index({ companyId: 1, slug: 1 }, { unique: true });
roomSchema.index({ companyId: 1, isArchived: 1 });
roomSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 7. RoomPermission (Tenant-Scoped RBAC Rules + Per-User Overrides)
// ---------------------------------------------------------------------------
export interface RoomPermissionDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  roomId: Types.ObjectId;
  targetType: PermissionTargetType;
  targetId: Types.ObjectId;
  accessType: RoomAccessType;
  canApproveKnocks: boolean;
  updatedByMembershipId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const roomPermissionSchema = new Schema<RoomPermissionDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    targetType: { type: String, enum: ['ROLE', 'MEMBERSHIP'], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    accessType: {
      type: String,
      enum: ['DIRECT_ENTRY', 'KNOCK_REQUIRED', 'RESTRICTED'],
      required: true,
    },
    canApproveKnocks: { type: Boolean, default: false },
    updatedByMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
  },
  { timestamps: true, collection: 'room_permissions' },
);
roomPermissionSchema.index(
  { companyId: 1, roomId: 1, targetType: 1, targetId: 1 },
  { unique: true },
);
roomPermissionSchema.index({ companyId: 1, targetType: 1, targetId: 1 });
roomPermissionSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 8. RoomMessage (Room-Scoped Chat Persisted in MongoDB + Optional TTL)
// ---------------------------------------------------------------------------
export interface RoomMessageDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  roomId: Types.ObjectId;
  senderMembershipId: Types.ObjectId;
  senderSnapshot: {
    fullName: string;
    avatarUrl: string | null;
    roleName: string;
  };
  type: 'TEXT' | 'SYSTEM';
  content: string;
  replyToMessageId: Types.ObjectId | null;
  replyPreview: {
    senderName: string;
    content: string;
  } | null;
  mentions: Types.ObjectId[];
  reactions: Array<{
    emoji: string;
    membershipIds: Types.ObjectId[];
  }>;
  editedAt: Date | null;
  deletedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const roomMessageSchema = new Schema<RoomMessageDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    senderMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    senderSnapshot: {
      fullName: { type: String, required: true },
      avatarUrl: { type: String, default: null },
      roleName: { type: String, default: 'Member' },
    },
    type: { type: String, enum: ['TEXT', 'SYSTEM'], default: 'TEXT' },
    content: { type: String, required: true, maxlength: 2000 },
    replyToMessageId: { type: Schema.Types.ObjectId, ref: 'RoomMessage', default: null },
    replyPreview: {
      type: {
        senderName: { type: String, required: true },
        content: { type: String, required: true },
      },
      default: null,
    },
    mentions: [{ type: Schema.Types.ObjectId, ref: 'Membership' }],
    reactions: [
      {
        emoji: { type: String, required: true },
        membershipIds: [{ type: Schema.Types.ObjectId, ref: 'Membership' }],
      },
    ],
    editedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'room_messages' },
);
roomMessageSchema.index({ companyId: 1, roomId: 1, createdAt: -1 });
roomMessageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
roomMessageSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 9. Invitation
// ---------------------------------------------------------------------------
export interface InvitationDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  email: string;
  roleId: Types.ObjectId;
  departmentId: Types.ObjectId | null;
  jobTitle: string;
  tokenHash: string;
  invitedByMembershipId: Types.ObjectId;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const invitationSchema = new Schema<InvitationDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    jobTitle: { type: String, default: 'Team Member', trim: true },
    tokenHash: { type: String, required: true, unique: true },
    invitedByMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED'],
      default: 'PENDING',
    },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'invitations' },
);
invitationSchema.index({ companyId: 1, email: 1, status: 1 });
invitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// ---------------------------------------------------------------------------
// 10. AuditLog (Tenant-Scoped, 90-day TTL)
// ---------------------------------------------------------------------------
export interface AuditLogDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  actorMembershipId: Types.ObjectId | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

const auditLogSchema = new Schema<AuditLogDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    actorMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
    action: { type: String, required: true },
    targetType: { type: String, required: true },
    targetId: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: () => new Date(), expires: 60 * 60 * 24 * 90 },
  },
  { collection: 'audit_logs' },
);
auditLogSchema.index({ companyId: 1, createdAt: -1 });
auditLogSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 11. AttendanceRecord (Tenant-Scoped — 1 record per employee per day)
// ---------------------------------------------------------------------------
export interface AttendanceBreakSubdoc {
  startedAt: Date;
  endedAt: Date | null;
  reason: AttendanceBreakReason;
  label?: string;
  durationMinutes: number;
}

export interface AttendanceRegularizationSubdoc {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedCheckInAt: Date | null;
  requestedCheckOutAt: Date | null;
  reason: string;
  requestedAt: Date;
  reviewedByMembershipId: Types.ObjectId | null;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
}

export interface AttendanceRecordDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  date: string; // YYYY-MM-DD in company attendance timezone
  checkInAt: Date | null;
  checkOutAt: Date | null;
  lastSeenAt: Date | null;
  workMinutes: number;
  breakMinutes: number;
  status: AttendanceStatus;
  missedClockOut: boolean;
  autoClosedAt: Date | null;
  breaks: AttendanceBreakSubdoc[];
  regularization: AttendanceRegularizationSubdoc | null;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceRecordSchema = new Schema<AttendanceRecordDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
    date: { type: String, required: true, trim: true }, // YYYY-MM-DD
    checkInAt: { type: Date, default: null },
    checkOutAt: { type: Date, default: null },
    lastSeenAt: { type: Date, default: null },
    workMinutes: { type: Number, default: 0 },
    breakMinutes: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'ON_LEAVE', 'HOLIDAY', 'WEEK_OFF'],
      default: 'PRESENT',
    },
    missedClockOut: { type: Boolean, default: false },
    autoClosedAt: { type: Date, default: null },
    breaks: [
      {
        startedAt: { type: Date, required: true },
        endedAt: { type: Date, default: null },
        reason: {
          type: String,
          enum: ['VERANDA', 'CANTEEN', 'MANUAL_BREAK'],
          default: 'MANUAL_BREAK',
        },
        label: { type: String, default: '' },
        durationMinutes: { type: Number, default: 0 },
      },
    ],
    regularization: {
      type: {
        status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], required: true },
        requestedCheckInAt: { type: Date, default: null },
        requestedCheckOutAt: { type: Date, default: null },
        reason: { type: String, required: true, trim: true },
        requestedAt: { type: Date, required: true },
        reviewedByMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
        reviewedByName: { type: String, default: null },
        reviewedAt: { type: Date, default: null },
        reviewNote: { type: String, default: null },
      },
      default: null,
    },
  },
  { timestamps: true, collection: 'attendance_records' },
);
attendanceRecordSchema.index({ companyId: 1, membershipId: 1, date: 1 }, { unique: true });
attendanceRecordSchema.index({ companyId: 1, date: -1 });
attendanceRecordSchema.index({ companyId: 1, checkOutAt: 1, lastSeenAt: 1 });
attendanceRecordSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 12. LeaveRequest (Tenant-Scoped — Integrated with Attendance)
// ---------------------------------------------------------------------------
export interface LeaveRequestDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  type: LeaveType;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: LeaveStatus;
  reviewedByMembershipId: Types.ObjectId | null;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const leaveRequestSchema = new Schema<LeaveRequestDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
    type: {
      type: String,
      enum: ['CASUAL', 'SICK', 'EARNED', 'WFH', 'UNPAID'],
      default: 'CASUAL',
    },
    startDate: { type: String, required: true, trim: true },
    endDate: { type: String, required: true, trim: true },
    daysCount: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
      default: 'PENDING',
    },
    reviewedByMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
    reviewedByName: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: null },
  },
  { timestamps: true, collection: 'leave_requests' },
);
leaveRequestSchema.index({ companyId: 1, startDate: 1, endDate: 1 });
leaveRequestSchema.index({ companyId: 1, membershipId: 1, createdAt: -1 });
leaveRequestSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 13. CompanyHoliday (Tenant-Scoped Public Holidays)
// ---------------------------------------------------------------------------
export interface CompanyHolidayDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  date: string; // YYYY-MM-DD
  name: string;
  isOptional: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const companyHolidaySchema = new Schema<CompanyHolidayDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    date: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    isOptional: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'company_holidays' },
);
companyHolidaySchema.index({ companyId: 1, date: 1 }, { unique: true });
companyHolidaySchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 14. DirectMessage (1:1 Employee Direct Messaging — Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface DirectMessageDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  pairKey: string; // sorted `${minId}:${maxId}`
  senderMembershipId: Types.ObjectId;
  recipientMembershipId: Types.ObjectId;
  senderName: string;
  senderAvatarUrl: string | null;
  content: string;
  readAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const directMessageSchema = new Schema<DirectMessageDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    pairKey: { type: String, required: true, index: true },
    senderMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    recipientMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    senderName: { type: String, required: true },
    senderAvatarUrl: { type: String, default: null },
    content: { type: String, required: true, trim: true },
    readAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'direct_messages' },
);
directMessageSchema.index({ companyId: 1, pairKey: 1, createdAt: -1 });
directMessageSchema.index({ companyId: 1, recipientMembershipId: 1, readAt: 1 });
directMessageSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 15. Announcement (Company Notice Board — Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface AnnouncementDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  authorMembershipId: Types.ObjectId;
  authorName: string;
  authorRoleName: string;
  title: string;
  body: string;
  priority: 'INFO' | 'IMPORTANT' | 'URGENT';
  pinned: boolean;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<AnnouncementDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    authorMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    authorName: { type: String, required: true },
    authorRoleName: { type: String, default: 'Admin' },
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    priority: { type: String, enum: ['INFO', 'IMPORTANT', 'URGENT'], default: 'INFO' },
    pinned: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'announcements' },
);
announcementSchema.index({ companyId: 1, pinned: -1, createdAt: -1 });
announcementSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
announcementSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 16. StandupEntry (Daily Standup & Quick Tasks — Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface StandupEntryDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  date: string; // YYYY-MM-DD
  planToday: string;
  completedSummary: string;
  blockers: string;
  tasks: StandupTaskItemDTO[];
  createdAt: Date;
  updatedAt: Date;
}

const standupEntrySchema = new Schema<StandupEntryDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    date: { type: String, required: true, trim: true },
    planToday: { type: String, default: '', trim: true },
    completedSummary: { type: String, default: '', trim: true },
    blockers: { type: String, default: '', trim: true },
    tasks: [
      {
        id: { type: String, required: true },
        title: { type: String, required: true, trim: true },
        done: { type: Boolean, default: false },
      },
    ],
  },
  { timestamps: true, collection: 'standup_entries' },
);
standupEntrySchema.index({ companyId: 1, membershipId: 1, date: 1 }, { unique: true });
standupEntrySchema.index({ companyId: 1, date: -1 });
standupEntrySchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 17. RoomBooking (Native + Google/Outlook ICS Room Schedule — Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface RoomBookingDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  roomId: Types.ObjectId;
  title: string;
  organizerMembershipId: Types.ObjectId | null;
  organizerName: string;
  startsAt: Date;
  endsAt: Date;
  source: 'NATIVE' | 'GOOGLE_ICS' | 'OUTLOOK_ICS';
  externalEventId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const roomBookingSchema = new Schema<RoomBookingDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    title: { type: String, required: true, trim: true },
    organizerMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
    organizerName: { type: String, required: true },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    source: {
      type: String,
      enum: ['NATIVE', 'GOOGLE_ICS', 'OUTLOOK_ICS'],
      default: 'NATIVE',
    },
    externalEventId: { type: String, default: null },
  },
  { timestamps: true, collection: 'room_bookings' },
);
roomBookingSchema.index({ companyId: 1, roomId: 1, startsAt: 1 });
roomBookingSchema.index({ companyId: 1, endsAt: 1 });
roomBookingSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 18. GuestPass (Zero-Signup External Client / Interviewee Room Links)
// ---------------------------------------------------------------------------
export interface GuestPassDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  roomId: Types.ObjectId;
  tokenHash: string;
  label: string;
  createdByMembershipId: Types.ObjectId;
  requiresApproval: boolean;
  maxUses: number;
  usedCount: number;
  expiresAt: Date;
  isRevoked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const guestPassSchema = new Schema<GuestPassDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    label: { type: String, default: 'External Guest', trim: true },
    createdByMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    requiresApproval: { type: Boolean, default: true },
    maxUses: { type: Number, default: 5, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, required: true },
    isRevoked: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'guest_passes' },
);
guestPassSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
guestPassSchema.index({ companyId: 1, roomId: 1, createdAt: -1 });
guestPassSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 19. PayrollRecord (HRMS Monthly Payroll, Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface PayrollRecordDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  month: string; // YYYY-MM
  currency: string;
  basicPay: number;
  hraPay: number;
  specialAllowance: number;
  bonus: number;
  grossPay: number;
  pfDeduction: number;
  taxDeduction: number;
  otherDeductions: number;
  lopDays: number;
  lopDeduction: number;
  totalDeductions: number;
  netPay: number;
  presentDays: number;
  halfDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  workingDays: number;
  status: PayrollStatus;
  paidAt: Date | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const payrollRecordSchema = new Schema<PayrollRecordDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
    month: { type: String, required: true, trim: true },
    currency: { type: String, default: 'INR' },
    basicPay: { type: Number, default: 0 },
    hraPay: { type: Number, default: 0 },
    specialAllowance: { type: Number, default: 0 },
    bonus: { type: Number, default: 0 },
    grossPay: { type: Number, default: 0 },
    pfDeduction: { type: Number, default: 0 },
    taxDeduction: { type: Number, default: 0 },
    otherDeductions: { type: Number, default: 0 },
    lopDays: { type: Number, default: 0 },
    lopDeduction: { type: Number, default: 0 },
    totalDeductions: { type: Number, default: 0 },
    netPay: { type: Number, default: 0 },
    presentDays: { type: Number, default: 0 },
    halfDays: { type: Number, default: 0 },
    unpaidLeaveDays: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    workingDays: { type: Number, default: 22 },
    status: { type: String, enum: ['DRAFT', 'APPROVED', 'PAID'], default: 'DRAFT' },
    paidAt: { type: Date, default: null },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'payroll_records' },
);
payrollRecordSchema.index({ companyId: 1, membershipId: 1, month: 1 }, { unique: true });
payrollRecordSchema.index({ companyId: 1, month: 1 });
payrollRecordSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 20. ExpenseClaim (HRMS Reimbursements, Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface ExpenseClaimDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  category: ExpenseCategory;
  title: string;
  description: string;
  amount: number;
  currency: string;
  expenseDate: string;
  receiptRef: string;
  status: ExpenseStatus;
  reviewedByMembershipId: Types.ObjectId | null;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const expenseClaimSchema = new Schema<ExpenseClaimDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
    category: {
      type: String,
      enum: ['TRAVEL', 'FOOD', 'EQUIPMENT', 'INTERNET', 'SOFTWARE', 'OTHER'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    expenseDate: { type: String, required: true, trim: true },
    receiptRef: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'REIMBURSED'],
      default: 'PENDING',
    },
    reviewedByMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
    reviewedByName: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: null },
  },
  { timestamps: true, collection: 'expense_claims' },
);
expenseClaimSchema.index({ companyId: 1, status: 1, createdAt: -1 });
expenseClaimSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 21. CompanyAsset (HRMS IT & Office Assets, Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface CompanyAssetDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  assetTag: string;
  name: string;
  category: AssetCategory;
  serialNumber: string;
  condition: AssetCondition;
  status: AssetStatus;
  assignedMembershipId: Types.ObjectId | null;
  assignedAt: Date | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const companyAssetSchema = new Schema<CompanyAssetDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    assetTag: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['LAPTOP', 'MONITOR', 'PHONE', 'ACCESSORY', 'ID_CARD', 'OTHER'],
      required: true,
    },
    serialNumber: { type: String, default: '', trim: true },
    condition: { type: String, enum: ['NEW', 'GOOD', 'FAIR', 'REPAIR'], default: 'GOOD' },
    status: {
      type: String,
      enum: ['AVAILABLE', 'ASSIGNED', 'MAINTENANCE', 'RETIRED'],
      default: 'AVAILABLE',
    },
    assignedMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
    assignedAt: { type: Date, default: null },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'company_assets' },
);
companyAssetSchema.index({ companyId: 1, assetTag: 1 }, { unique: true });
companyAssetSchema.index({ companyId: 1, assignedMembershipId: 1 });
companyAssetSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 22. OnboardingChecklist (HRMS Onboarding & Exit, Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface ChecklistItemSubdoc {
  id: string;
  title: string;
  category: string;
  ownerRole: 'HR' | 'EMPLOYEE' | 'IT';
  completed: boolean;
  completedAt: Date | null;
}

export interface OnboardingChecklistDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  type: 'ONBOARDING' | 'OFFBOARDING';
  targetDate: string | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
  items: ChecklistItemSubdoc[];
  createdAt: Date;
  updatedAt: Date;
}

const onboardingChecklistSchema = new Schema<OnboardingChecklistDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
    type: { type: String, enum: ['ONBOARDING', 'OFFBOARDING'], required: true },
    targetDate: { type: String, default: null },
    status: { type: String, enum: ['IN_PROGRESS', 'COMPLETED'], default: 'IN_PROGRESS' },
    items: [
      {
        id: { type: String, required: true },
        title: { type: String, required: true, trim: true },
        category: { type: String, default: 'General', trim: true },
        ownerRole: { type: String, enum: ['HR', 'EMPLOYEE', 'IT'], default: 'HR' },
        completed: { type: Boolean, default: false },
        completedAt: { type: Date, default: null },
      },
    ],
  },
  { timestamps: true, collection: 'onboarding_checklists' },
);
onboardingChecklistSchema.index({ companyId: 1, membershipId: 1, type: 1 });
onboardingChecklistSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 23. PerformanceGoal (HRMS OKRs & Appraisals, Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface PerformanceGoalDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  cycle: string;
  title: string;
  description: string;
  targetMetric: string;
  progressPercent: number;
  status: GoalStatus;
  selfReview: string;
  managerRating: number | null;
  managerFeedback: string;
  reviewedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const performanceGoalSchema = new Schema<PerformanceGoalDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
    cycle: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    targetMetric: { type: String, default: '', trim: true },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    status: {
      type: String,
      enum: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'DEFERRED'],
      default: 'IN_PROGRESS',
    },
    selfReview: { type: String, default: '', trim: true },
    managerRating: { type: Number, default: null },
    managerFeedback: { type: String, default: '', trim: true },
    reviewedByName: { type: String, default: null },
  },
  { timestamps: true, collection: 'performance_goals' },
);
performanceGoalSchema.index({ companyId: 1, membershipId: 1, cycle: 1 });
performanceGoalSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 24. HrPolicyDoc (Company HR Handbook, Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface HrPolicyDocModelDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  title: string;
  category: HrPolicyCategory;
  version: string;
  summary: string;
  content: string;
  effectiveDate: string;
  updatedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const hrPolicyDocSchema = new Schema<HrPolicyDocModelDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['GENERAL', 'LEAVE', 'ATTENDANCE', 'PAYROLL', 'CODE_OF_CONDUCT', 'REMOTE_WORK'],
      default: 'GENERAL',
    },
    version: { type: String, default: '1.0', trim: true },
    summary: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    effectiveDate: { type: String, required: true, trim: true },
    updatedByName: { type: String, required: true, trim: true },
  },
  { timestamps: true, collection: 'hr_policy_docs' },
);
hrPolicyDocSchema.index({ companyId: 1, category: 1, updatedAt: -1 });
hrPolicyDocSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 25. HrTicket (Employee HR Helpdesk, Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface HrTicketDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  category: HrTicketCategory;
  subject: string;
  description: string;
  priority: HrTicketPriority;
  status: HrTicketStatus;
  resolutionNote: string;
  resolvedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const hrTicketSchema = new Schema<HrTicketDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
    category: {
      type: String,
      enum: ['PAYROLL', 'LEAVE', 'ATTENDANCE', 'ASSET_IT', 'POLICY', 'GRIEVANCE', 'OTHER'],
      required: true,
    },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
    status: {
      type: String,
      enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
      default: 'OPEN',
    },
    resolutionNote: { type: String, default: '', trim: true },
    resolvedByName: { type: String, default: null },
  },
  { timestamps: true, collection: 'hr_tickets' },
);
hrTicketSchema.index({ companyId: 1, status: 1, createdAt: -1 });
hrTicketSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 26. RoomNote (Shared Meeting Minutes / MoM & Action Items — Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface RoomNoteDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  roomId: Types.ObjectId;
  content: string;
  actionItems: Array<{
    id: string;
    text: string;
    done: boolean;
    assigneeName: string;
  }>;
  updatedByMembershipId: Types.ObjectId | null;
  updatedByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const roomNoteSchema = new Schema<RoomNoteDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    content: { type: String, default: '' },
    actionItems: [
      {
        id: { type: String, required: true },
        text: { type: String, required: true, trim: true },
        done: { type: Boolean, default: false },
        assigneeName: { type: String, default: '', trim: true },
      },
    ],
    updatedByMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
    updatedByName: { type: String, default: '' },
  },
  { timestamps: true, collection: 'room_notes' },
);
roomNoteSchema.index({ companyId: 1, roomId: 1 }, { unique: true });
roomNoteSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 27. RoomPoll (Quick Live Polls in Room Chat — Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface RoomPollDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  roomId: Types.ObjectId;
  question: string;
  options: Array<{
    id: string;
    label: string;
    voterMembershipIds: string[];
  }>;
  allowMultiple: boolean;
  closed: boolean;
  createdByMembershipId: Types.ObjectId;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const roomPollSchema = new Schema<RoomPollDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    question: { type: String, required: true, trim: true },
    options: [
      {
        id: { type: String, required: true },
        label: { type: String, required: true, trim: true },
        voterMembershipIds: { type: [String], default: [] },
      },
    ],
    allowMultiple: { type: Boolean, default: false },
    closed: { type: Boolean, default: false },
    createdByMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    createdByName: { type: String, required: true },
  },
  { timestamps: true, collection: 'room_polls' },
);
roomPollSchema.index({ companyId: 1, roomId: 1, createdAt: -1 });
roomPollSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 28. ShiftTemplate (HRMS Multi-Shift Roster — Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface ShiftTemplateDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  halfDayThresholdMinutes: number;
  weekOffDays: number[];
  color: string;
  assignedMembershipIds: string[];
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const shiftTemplateSchema = new Schema<ShiftTemplateDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    startTime: { type: String, required: true, default: '10:00' },
    endTime: { type: String, required: true, default: '19:00' },
    graceMinutes: { type: Number, default: 15, min: 0, max: 120 },
    halfDayThresholdMinutes: { type: Number, default: 240, min: 60, max: 480 },
    weekOffDays: { type: [Number], default: [0, 6] },
    color: { type: String, default: '#2B5B84' },
    assignedMembershipIds: { type: [String], default: [] },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'shift_templates' },
);
shiftTemplateSchema.index({ companyId: 1, name: 1 });
shiftTemplateSchema.plugin(tenantIsolationPlugin);

// ---------------------------------------------------------------------------
// 29. TimesheetEntry (HRMS Project-Wise Hours — Tenant-Scoped)
// ---------------------------------------------------------------------------
export interface TimesheetEntryDoc extends Document {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  membershipId: Types.ObjectId;
  date: string;
  projectName: string;
  taskSummary: string;
  hours: number;
  billable: boolean;
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  reviewedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const timesheetEntrySchema = new Schema<TimesheetEntryDoc>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true, index: true },
    date: { type: String, required: true, trim: true },
    projectName: { type: String, required: true, trim: true },
    taskSummary: { type: String, required: true, trim: true },
    hours: { type: Number, required: true, min: 0.25, max: 24 },
    billable: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['SUBMITTED', 'APPROVED', 'REJECTED'],
      default: 'SUBMITTED',
    },
    reviewedByName: { type: String, default: null },
  },
  { timestamps: true, collection: 'timesheet_entries' },
);
timesheetEntrySchema.index({ companyId: 1, date: -1, membershipId: 1 });
timesheetEntrySchema.plugin(tenantIsolationPlugin);

// Helper to prevent Next.js HMR OverwriteModelError
function getOrCreateModel<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}

export const CompanyModel = getOrCreateModel<CompanyDoc>('Company', companySchema);
export const UserModel = getOrCreateModel<UserDoc>('User', userSchema);
export const DepartmentModel = getOrCreateModel<DepartmentDoc>('Department', departmentSchema);
export const RoleModel = getOrCreateModel<RoleDoc>('Role', roleSchema);
export const MembershipModel = getOrCreateModel<MembershipDoc>('Membership', membershipSchema);
export const RoomModel = getOrCreateModel<RoomDoc>('Room', roomSchema);
export const RoomPermissionModel = getOrCreateModel<RoomPermissionDoc>(
  'RoomPermission',
  roomPermissionSchema,
);
export const RoomMessageModel = getOrCreateModel<RoomMessageDoc>('RoomMessage', roomMessageSchema);
export const InvitationModel = getOrCreateModel<InvitationDoc>('Invitation', invitationSchema);
export const AuditLogModel = getOrCreateModel<AuditLogDoc>('AuditLog', auditLogSchema);
export const AttendanceRecordModel = getOrCreateModel<AttendanceRecordDoc>(
  'AttendanceRecord',
  attendanceRecordSchema,
);
export const LeaveRequestModel = getOrCreateModel<LeaveRequestDoc>(
  'LeaveRequest',
  leaveRequestSchema,
);
export const CompanyHolidayModel = getOrCreateModel<CompanyHolidayDoc>(
  'CompanyHoliday',
  companyHolidaySchema,
);
export const DirectMessageModel = getOrCreateModel<DirectMessageDoc>(
  'DirectMessage',
  directMessageSchema,
);
export const AnnouncementModel = getOrCreateModel<AnnouncementDoc>(
  'Announcement',
  announcementSchema,
);
export const StandupEntryModel = getOrCreateModel<StandupEntryDoc>(
  'StandupEntry',
  standupEntrySchema,
);
export const RoomBookingModel = getOrCreateModel<RoomBookingDoc>(
  'RoomBooking',
  roomBookingSchema,
);
export const GuestPassModel = getOrCreateModel<GuestPassDoc>('GuestPass', guestPassSchema);
export const PayrollRecordModel = getOrCreateModel<PayrollRecordDoc>(
  'PayrollRecord',
  payrollRecordSchema,
);
export const ExpenseClaimModel = getOrCreateModel<ExpenseClaimDoc>(
  'ExpenseClaim',
  expenseClaimSchema,
);
export const CompanyAssetModel = getOrCreateModel<CompanyAssetDoc>(
  'CompanyAsset',
  companyAssetSchema,
);
export const OnboardingChecklistModel = getOrCreateModel<OnboardingChecklistDoc>(
  'OnboardingChecklist',
  onboardingChecklistSchema,
);
export const PerformanceGoalModel = getOrCreateModel<PerformanceGoalDoc>(
  'PerformanceGoal',
  performanceGoalSchema,
);
export const HrPolicyDocModel = getOrCreateModel<HrPolicyDocModelDoc>(
  'HrPolicyDoc',
  hrPolicyDocSchema,
);
export const HrTicketModel = getOrCreateModel<HrTicketDoc>('HrTicket', hrTicketSchema);
export const RoomNoteModel = getOrCreateModel<RoomNoteDoc>('RoomNote', roomNoteSchema);
export const RoomPollModel = getOrCreateModel<RoomPollDoc>('RoomPoll', roomPollSchema);
export const ShiftTemplateModel = getOrCreateModel<ShiftTemplateDoc>(
  'ShiftTemplate',
  shiftTemplateSchema,
);
export const TimesheetEntryModel = getOrCreateModel<TimesheetEntryDoc>(
  'TimesheetEntry',
  timesheetEntrySchema,
);
