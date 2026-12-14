import { z } from 'zod';
import { MAX_ROOM_SEATS } from './defaults.js';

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
  'AWAY',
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
  enterFullRooms: z.boolean().optional(),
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
  seatCount: z.number().int().min(1).max(MAX_ROOM_SEATS).optional(),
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
  minBreakMinutes: z.number().int().min(0).max(60).optional(),
  maxBreakMinutes: z.number().int().min(5).max(180).optional(),
  maxDailyBreakMinutes: z.number().int().min(10).max(240).optional(),
  maxBreaksPerDay: z.number().int().min(1).max(12).optional(),
  paidBreakMinutes: z.number().int().min(0).max(120).optional(),
});

export const companyHrmsSettingsSchema = z.object({
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
  payCycleDay: z.number().int().min(1).max(31).optional(),
  workingDaysPerMonth: z.number().int().min(15).max(31).optional(),
  defaultPfPercent: z.number().min(0).max(30).optional(),
  defaultProfessionalTax: z.number().min(0).max(10000).optional(),
  leaveQuotas: z
    .object({
      CASUAL: z.number().int().min(0).max(60).optional(),
      SICK: z.number().int().min(0).max(60).optional(),
      EARNED: z.number().int().min(0).max(90).optional(),
      WFH: z.number().int().min(0).max(365).optional(),
      UNPAID: z.number().int().min(0).max(365).optional(),
    })
    .optional(),
});

export const takeBreakSchema = z.object({
  action: z.enum(['START', 'END']),
  label: z.string().trim().max(40).optional(),
  forceEnd: z.boolean().optional(),
});

export const updateEmployeeHrProfileSchema = z.object({
  membershipId: z.string().min(1),
  jobTitle: z.string().trim().min(2).max(80).optional(),
  departmentId: z.string().nullable().optional(),
  employeeCode: z.string().trim().max(32).nullable().optional(),
  managerMembershipId: z.string().nullable().optional(),
  joiningDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Joining date must be YYYY-MM-DD')
    .nullable()
    .optional(),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be YYYY-MM-DD')
    .nullable()
    .optional(),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN']).optional(),
  workLocation: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(32).optional(),
  emergencyContact: z.string().trim().max(120).optional(),
  salaryStructure: z
    .object({
      basicMonthly: z.number().min(0).max(50_000_000).optional(),
      hraMonthly: z.number().min(0).max(50_000_000).optional(),
      specialAllowanceMonthly: z.number().min(0).max(50_000_000).optional(),
      pfDeductionMonthly: z.number().min(0).max(5_000_000).optional(),
      taxDeductionMonthly: z.number().min(0).max(20_000_000).optional(),
      otherDeductionsMonthly: z.number().min(0).max(5_000_000).optional(),
      bankAccountMasked: z.string().trim().max(40).optional(),
      panMasked: z.string().trim().max(40).optional(),
    })
    .optional(),
});

export const generatePayrollSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Month must be YYYY-MM'),
});

export const updatePayrollRecordSchema = z.object({
  id: z.string().min(1),
  bonus: z.number().min(0).max(50_000_000).optional(),
  otherDeductions: z.number().min(0).max(50_000_000).optional(),
  status: z.enum(['DRAFT', 'APPROVED', 'PAID']).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const createExpenseClaimSchema = z.object({
  category: z.enum(['TRAVEL', 'FOOD', 'EQUIPMENT', 'INTERNET', 'SOFTWARE', 'OTHER']),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional().default(''),
  amount: z.number().positive().max(10_000_000),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  receiptRef: z.string().trim().max(200).optional().default(''),
});

export const reviewExpenseClaimSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['APPROVED', 'REJECTED', 'REIMBURSED']),
  reviewNote: z.string().trim().max(240).optional().default(''),
});

export const createAssetSchema = z.object({
  assetTag: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(100),
  category: z.enum(['LAPTOP', 'MONITOR', 'PHONE', 'ACCESSORY', 'ID_CARD', 'OTHER']),
  serialNumber: z.string().trim().max(80).optional().default(''),
  condition: z.enum(['NEW', 'GOOD', 'FAIR', 'REPAIR']).optional().default('GOOD'),
  assignedMembershipId: z.string().nullable().optional(),
  notes: z.string().trim().max(240).optional().default(''),
});

export const updateAssetSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(100).optional(),
  condition: z.enum(['NEW', 'GOOD', 'FAIR', 'REPAIR']).optional(),
  status: z.enum(['AVAILABLE', 'ASSIGNED', 'MAINTENANCE', 'RETIRED']).optional(),
  assignedMembershipId: z.string().nullable().optional(),
  notes: z.string().trim().max(240).optional(),
});

export const createChecklistSchema = z.object({
  membershipId: z.string().min(1),
  type: z.enum(['ONBOARDING', 'OFFBOARDING']),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  items: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        category: z.string().trim().max(40).default('General'),
        ownerRole: z.enum(['HR', 'EMPLOYEE', 'IT']).default('HR'),
      }),
    )
    .min(1)
    .max(30)
    .optional(),
});

export const updateChecklistSchema = z.object({
  id: z.string().min(1),
  toggleItemId: z.string().optional(),
  addItem: z
    .object({
      title: z.string().trim().min(2).max(160),
      category: z.string().trim().max(40).default('General'),
      ownerRole: z.enum(['HR', 'EMPLOYEE', 'IT']).default('HR'),
    })
    .optional(),
});

export const createGoalSchema = z.object({
  membershipId: z.string().min(1),
  cycle: z.string().trim().min(2).max(32),
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(500).optional().default(''),
  targetMetric: z.string().trim().max(120).optional().default(''),
});

export const updateGoalSchema = z.object({
  id: z.string().min(1),
  progressPercent: z.number().int().min(0).max(100).optional(),
  status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'DEFERRED']).optional(),
  selfReview: z.string().trim().max(600).optional(),
  managerRating: z.number().int().min(1).max(5).nullable().optional(),
  managerFeedback: z.string().trim().max(600).optional(),
});

export const upsertHrPolicySchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2).max(140),
  category: z.enum(['GENERAL', 'LEAVE', 'ATTENDANCE', 'PAYROLL', 'CODE_OF_CONDUCT', 'REMOTE_WORK']),
  version: z.string().trim().min(1).max(24).default('1.0'),
  summary: z.string().trim().min(2).max(240),
  content: z.string().trim().min(5).max(8000),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Effective date must be YYYY-MM-DD'),
});

export const createHrTicketSchema = z.object({
  category: z.enum(['PAYROLL', 'LEAVE', 'ATTENDANCE', 'ASSET_IT', 'POLICY', 'GRIEVANCE', 'OTHER']),
  subject: z.string().trim().min(3).max(140),
  description: z.string().trim().min(5).max(1500),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional().default('MEDIUM'),
});

export const updateHrTicketSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
  resolutionNote: z.string().trim().max(600).optional().default(''),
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
      hrms: companyHrmsSettingsSchema.optional(),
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

export const roomInviteSchema = z.object({
  targetMembershipId: z.string().min(1),
  roomId: z.string().min(1),
  note: z.string().trim().max(140).optional().default(''),
});

export const roomReactionSchema = z.object({
  roomId: z.string().min(1),
  emoji: z.string().trim().min(1).max(16),
  raisedHand: z.boolean().nullable().optional(),
});

export const upsertRoomNoteSchema = z.object({
  content: z.string().max(12000).default(''),
  actionItems: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        text: z.string().trim().min(1).max(240),
        done: z.boolean().default(false),
        assigneeName: z.string().trim().max(80).optional().default(''),
      }),
    )
    .max(60)
    .default([]),
});

export const createRoomPollSchema = z.object({
  question: z.string().trim().min(2).max(240),
  options: z.array(z.string().trim().min(1).max(120)).min(2).max(6),
  allowMultiple: z.boolean().optional().default(false),
});

export const updateRoomPollSchema = z.object({
  pollId: z.string().min(1),
  optionId: z.string().min(1).optional(),
  closed: z.boolean().optional(),
});

export const shiftTemplateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
  graceMinutes: z.number().int().min(0).max(120).optional().default(15),
  halfDayThresholdMinutes: z.number().int().min(60).max(480).optional().default(240),
  weekOffDays: z.array(z.number().int().min(0).max(6)).max(7).optional().default([0, 6]),
  color: z.string().trim().min(4).max(24).optional().default('#2B5B84'),
  assignedMembershipIds: z.array(z.string().min(1)).optional().default([]),
  isDefault: z.boolean().optional().default(false),
});

export const timesheetEntrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  projectName: z.string().trim().min(1).max(100),
  taskSummary: z.string().trim().min(1).max(300),
  hours: z.number().min(0.25).max(24),
  billable: z.boolean().optional().default(true),
});

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
