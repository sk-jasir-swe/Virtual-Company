import { z } from 'zod';

export const roomTypeSchema = z.enum([
  'WORK',
  'CABIN',
  'MEETING',
  'CONFERENCE',
  'COMMON',
  'VERANDA',
  'CANTEEN',
]);

export const roomZoneSchema = z.enum([
  'EXECUTIVE',
  'WORKSPACE',
  'COLLABORATION',
  'SOCIAL',
]);

export const roomAccessTypeSchema = z.enum([
  'DIRECT_ENTRY',
  'KNOCK_REQUIRED',
  'RESTRICTED',
]);

export const employeeStatusSchema = z.enum([
  'WORKING',
  'ON_BREAK',
  'IN_MEETING',
  'BUSY',
  'AVAILABLE',
  'OFFLINE',
]);

export const registerWorkspaceSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  companyName: z.string().trim().min(2).max(80),
  companySlug: z
    .string()
    .trim()
    .min(2)
    .max(48)
    .regex(/^[a-z0-9-]+$/, 'Slug may contain only lowercase letters, numbers, and hyphens')
    .optional(),
  jobTitle: z.string().trim().min(2).max(80).default('Founder & CEO'),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1).max(128),
  companySlug: z.string().trim().optional(),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(16),
  fullName: z.string().trim().min(2).max(80),
  password: z.string().min(8).max(128),
  jobTitle: z.string().trim().min(2).max(80).optional(),
});

export const humanAvatarConfigSchema = z.object({
  presentation: z.enum(['feminine', 'masculine', 'neutral']).default('neutral'),
  skinTone: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#D8A882'),
  hairStyle: z
    .enum(['side-part', 'layered', 'bun', 'fade', 'bob', 'curls', 'long', 'ponytail'])
    .default('side-part'),
  hairColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#2A211C'),
  outfitStyle: z
    .enum(['blazer', 'shirt', 'sweater', 'smart-casual', 'polo'])
    .default('shirt'),
  outfitColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#2B4865'),
  glasses: z.boolean().default(false),
  facialHair: z.enum(['none', 'stubble', 'beard']).default('none'),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  avatarUrl: z.string().url().nullable().optional(),
  avatarConfig: humanAvatarConfigSchema.nullable().optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  jobTitle: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(240).optional(),
  defaultRoomId: z.string().nullable().optional(),
});

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(60),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#475569'),
  defaultRoomId: z.string().nullable().optional(),
});

export const workspacePermissionsSchema = z.object({
  manageCompany: z.boolean().default(false),
  manageEmployees: z.boolean().default(false),
  manageRoles: z.boolean().default(false),
  manageRooms: z.boolean().default(false),
  managePermissions: z.boolean().default(false),
  viewLiveDashboard: z.boolean().default(false),
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(50),
  hierarchyLevel: z.number().int().min(1).max(100).default(20),
  isDefault: z.boolean().default(false),
  workspacePermissions: workspacePermissionsSchema.optional(),
});

export const roomChatConfigSchema = z.object({
  enabled: z.boolean().default(true),
  retentionDays: z.number().int().min(1).max(365).nullable().default(30),
  hideHistoryForKnockGuests: z.boolean().default(true),
});

export const roomLayoutSchema = z.object({
  gridX: z.number().int().min(0).max(11).default(0),
  gridY: z.number().int().min(0).max(20).default(0),
  colSpan: z.number().int().min(2).max(12).default(4),
  rowSpan: z.number().int().min(1).max(4).default(2),
  roomCode: z.string().trim().min(2).max(10).default('RM-01'),
});

export const createRoomSchema = z.object({
  name: z.string().trim().min(2).max(60),
  type: roomTypeSchema,
  zone: roomZoneSchema.default('WORKSPACE'),
  departmentId: z.string().nullable().optional(),
  description: z.string().trim().max(200).default(''),
  capacity: z.number().int().min(1).max(200).default(16),
  seatCount: z.number().int().min(1).max(40).optional(),
  defaultAccess: roomAccessTypeSchema.default('DIRECT_ENTRY'),
  autoStatusOnEnter: employeeStatusSchema.nullable().default('WORKING'),
  chatConfig: roomChatConfigSchema.optional(),
  layout: roomLayoutSchema.optional(),
});

export const updateRoomSchema = createRoomSchema.partial();

export const upsertRoomPermissionSchema = z.object({
  roomId: z.string().min(1),
  targetType: z.enum(['ROLE', 'MEMBERSHIP']),
  targetId: z.string().min(1),
  accessType: roomAccessTypeSchema,
  canApproveKnocks: z.boolean().default(false),
});

export const inviteEmployeeSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  roleId: z.string().min(1),
  departmentId: z.string().nullable().optional(),
  jobTitle: z.string().trim().min(2).max(80).default('Team Member'),
});

export const updateMemberSchema = z.object({
  roleId: z.string().min(1).optional(),
  departmentId: z.string().nullable().optional(),
  jobTitle: z.string().trim().min(2).max(80).optional(),
  statusState: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

export const attendanceSettingsSchema = z.object({
  shiftStartTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Shift start must be in HH:mm 24-hour format')
    .optional(),
  shiftEndTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Shift end must be in HH:mm 24-hour format')
    .optional(),
  graceMinutes: z.number().int().min(0).max(120).optional(),
  halfDayThresholdMinutes: z.number().int().min(60).max(600).optional(),
  autoCheckoutMinutes: z.number().int().min(10).max(120).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  promptOnFirstRoomJoin: z.boolean().optional(),
  weekOffDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
});

export const companyIntegrationsSchema = z.object({
  slackWebhookUrl: z.string().trim().url().max(512).nullable().optional(),
  teamsWebhookUrl: z.string().trim().url().max(512).nullable().optional(),
  notifyAnnouncementsToWebhook: z.boolean().optional(),
  notifyStatusToWebhook: z.boolean().optional(),
  calendarIcsUrl: z.string().trim().url().max(1024).nullable().optional(),
  allowScreenShare: z.boolean().optional(),
});

export const createLeaveRequestSchema = z.object({
  type: z.enum(['CASUAL', 'SICK', 'EARNED', 'WFH', 'UNPAID']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD'),
  reason: z.string().trim().min(3, 'Please add a short reason').max(300),
});

export const reviewLeaveRequestSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reviewNote: z.string().trim().max(240).optional().default(''),
});

export const createHolidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  name: z.string().trim().min(2).max(80),
  isOptional: z.boolean().optional().default(false),
});

export const sendDirectMessageSchema = z.object({
  recipientMembershipId: z.string().min(1),
  content: z.string().trim().min(1).max(2000),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(1500),
  priority: z.enum(['INFO', 'IMPORTANT', 'URGENT']).default('INFO'),
  pinned: z.boolean().default(true),
  expiresHours: z.number().int().min(1).max(720).nullable().optional(),
});

export const upsertStandupSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  planToday: z.string().trim().max(600).optional(),
  completedSummary: z.string().trim().max(600).optional(),
  blockers: z.string().trim().max(400).optional(),
  tasks: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        title: z.string().trim().min(1).max(160),
        done: z.boolean(),
      }),
    )
    .max(25)
    .optional(),
});

export const createRoomBookingSchema = z.object({
  roomId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
});

export const createGuestPassSchema = z.object({
  label: z.string().trim().min(2).max(80).default('External Guest'),
  requiresApproval: z.boolean().default(true),
  expiresHours: z.number().int().min(1).max(168).default(24),
  maxUses: z.number().int().min(1).max(50).default(5),
});

export const regularizeAttendanceSchema = z.object({
  recordId: z.string().min(1).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .optional(),
  requestedCheckInAt: z.string().datetime().nullable().optional(),
  requestedCheckOutAt: z.string().datetime().nullable().optional(),
  reason: z.string().trim().min(3, 'Please provide a short reason').max(300),
});

export const reviewRegularizationSchema = z.object({
  recordId: z.string().min(1),
  decision: z.enum(['APPROVE', 'REJECT']),
  reviewNote: z.string().trim().max(240).optional().default(''),
});

export const updateCompanySettingsSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  logoUrl: z.string().url().nullable().optional(),
  settings: z
    .object({
      knockTimeoutSeconds: z.number().int().min(10).max(180).optional(),
      knockRejectCooldownSeconds: z.number().int().min(5).max(300).optional(),
      defaultJoinMutedInLargeRooms: z.boolean().optional(),
      largeRoomThreshold: z.number().int().min(2).max(50).optional(),
      allowAdminBypassRestricted: z.boolean().optional(),
      defaultChatRetentionDays: z.number().int().min(1).max(365).nullable().optional(),
      attendance: attendanceSettingsSchema.optional(),
      integrations: companyIntegrationsSchema.optional(),
    })
    .optional(),
});

export const sendChatMessageSchema = z.object({
  roomId: z.string().min(1),
  content: z.string().trim().min(1).max(2000),
  replyToMessageId: z.string().nullable().optional(),
});

export const knockRequestSchema = z.object({
  roomId: z.string().min(1),
  note: z.string().trim().max(140).optional().default(''),
});

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
