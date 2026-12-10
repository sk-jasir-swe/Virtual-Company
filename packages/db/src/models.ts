import mongoose, { Schema, type Document, type Model, type Types } from 'mongoose';
import type {
  AttendanceBreakReason,
  AttendanceStatus,
  CompanySettings,
  EmployeeStatus,
  HumanAvatarConfig,
  PermissionTargetType,
  RoomAccessType,
  RoomChatConfig,
  RoomFloorLayout,
  RoomType,
  RoomZone,
  WorkspacePermissions,
} from '@vo/shared';
import { DEFAULT_ATTENDANCE_SETTINGS, DEFAULT_COMPANY_SETTINGS } from '@vo/shared';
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
      enum: ['PRESENT', 'LATE', 'HALF_DAY', 'ABSENT'],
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
