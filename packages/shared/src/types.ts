export type RoomType =
  | 'WORK'
  | 'CABIN'
  | 'MEETING'
  | 'CONFERENCE'
  | 'COMMON'
  | 'VERANDA'
  | 'CANTEEN';

export type RoomZone = 'EXECUTIVE' | 'WORKSPACE' | 'COLLABORATION' | 'SOCIAL';

export type RoomAccessType = 'DIRECT_ENTRY' | 'KNOCK_REQUIRED' | 'RESTRICTED';

export type EffectiveAccessType = RoomAccessType | 'TEMP_GRANTED';

export type EmployeeStatus =
  | 'WORKING'
  | 'ON_BREAK'
  | 'IN_MEETING'
  | 'BUSY'
  | 'AWAY'
  | 'AVAILABLE'
  | 'OFFLINE';

export type EntryMode = 'DIRECT' | 'KNOCK_GUEST';

export type PermissionTargetType = 'ROLE' | 'MEMBERSHIP';

export type HumanPresentation = 'feminine' | 'masculine' | 'neutral';

export type HumanHairStyle =
  | 'side-part'
  | 'layered'
  | 'bun'
  | 'fade'
  | 'bob'
  | 'curls'
  | 'long'
  | 'ponytail';

export type HumanOutfitStyle = 'blazer' | 'shirt' | 'sweater' | 'smart-casual' | 'polo';

export type HumanFacialHair = 'none' | 'stubble' | 'beard';

export interface HumanAvatarConfig {
  presentation: HumanPresentation;
  skinTone: string;
  hairStyle: HumanHairStyle;
  hairColor: string;
  outfitStyle: HumanOutfitStyle;
  outfitColor: string;
  glasses: boolean;
  facialHair: HumanFacialHair;
}

export interface WorkspacePermissions {
  manageCompany: boolean;
  manageEmployees: boolean;
  manageRoles: boolean;
  manageRooms: boolean;
  managePermissions: boolean;
  viewLiveDashboard: boolean;
  enterFullRooms?: boolean;
}

export interface AttendanceSettings {
  shiftStartTime: string; // "HH:mm" 24-hour format, e.g. "10:00"
  shiftEndTime: string; // "HH:mm" 24-hour format, e.g. "19:00"
  graceMinutes: number; // e.g. 15
  halfDayThresholdMinutes: number; // e.g. 240 (4 hours)
  autoCheckoutMinutes: number; // e.g. 20 (offline timeout for auto-close)
  timezone: string; // IANA timezone, e.g. "Asia/Kolkata"
  promptOnFirstRoomJoin: boolean;
  weekOffDays?: number[]; // 0=Sun..6=Sat, default [0, 6]
  minBreakMinutes?: number; // Minimum break duration per break (default 5)
  maxBreakMinutes?: number; // Max single break duration (default 30)
  maxDailyBreakMinutes?: number; // Max total break minutes per day (default 60)
  maxBreaksPerDay?: number; // Max breaks allowed per shift (default 4)
  paidBreakMinutes?: number; // Paid break allowance (default 30)
}

export interface CompanyHrmsSettings {
  currency: 'INR' | 'USD' | 'EUR' | 'GBP';
  payCycleDay: number; // 1..31
  workingDaysPerMonth: number; // default 22
  defaultPfPercent: number; // default 12
  defaultProfessionalTax: number; // default 200
  leaveQuotas: Record<LeaveType, number>;
}

export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERN';

export interface SalaryStructure {
  basicMonthly: number;
  hraMonthly: number;
  specialAllowanceMonthly: number;
  pfDeductionMonthly: number;
  taxDeductionMonthly: number;
  otherDeductionsMonthly: number;
  bankAccountMasked: string;
  panMasked: string;
}

export interface EmployeeHrProfile {
  employeeCode: string | null;
  managerMembershipId: string | null;
  joiningDate: string | null; // YYYY-MM-DD
  dateOfBirth: string | null; // YYYY-MM-DD
  employmentType: EmploymentType;
  workLocation: string;
  phone: string;
  emergencyContact: string;
  salaryStructure: SalaryStructure;
}

export interface LeaveBalanceDTO {
  type: LeaveType;
  quota: number;
  used: number;
  pending: number;
  remaining: number;
}

export type PayrollStatus = 'DRAFT' | 'APPROVED' | 'PAID';

export interface PayrollRecordDTO {
  id: string;
  companyId: string;
  membershipId: string;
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
  paidAt: string | null;
  notes: string;
  createdAt: string;
  member?: {
    fullName: string;
    email: string;
    jobTitle: string;
    roleName: string;
    departmentName: string | null;
    employeeCode: string | null;
    bankAccountMasked: string;
    panMasked: string;
  };
}

export type ExpenseCategory = 'TRAVEL' | 'FOOD' | 'EQUIPMENT' | 'INTERNET' | 'SOFTWARE' | 'OTHER';
export type ExpenseStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REIMBURSED';

export interface ExpenseClaimDTO {
  id: string;
  companyId: string;
  membershipId: string;
  category: ExpenseCategory;
  title: string;
  description: string;
  amount: number;
  currency: string;
  expenseDate: string; // YYYY-MM-DD
  receiptRef: string;
  status: ExpenseStatus;
  reviewedByMembershipId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  member?: {
    fullName: string;
    email: string;
    jobTitle: string;
    departmentName: string | null;
  };
}

export type AssetCategory = 'LAPTOP' | 'MONITOR' | 'PHONE' | 'ACCESSORY' | 'ID_CARD' | 'OTHER';
export type AssetCondition = 'NEW' | 'GOOD' | 'FAIR' | 'REPAIR';
export type AssetStatus = 'AVAILABLE' | 'ASSIGNED' | 'MAINTENANCE' | 'RETIRED';

export interface CompanyAssetDTO {
  id: string;
  companyId: string;
  assetTag: string;
  name: string;
  category: AssetCategory;
  serialNumber: string;
  condition: AssetCondition;
  status: AssetStatus;
  assignedMembershipId: string | null;
  assignedMemberName: string | null;
  assignedAt: string | null;
  notes: string;
  createdAt: string;
}

export interface ChecklistItemDTO {
  id: string;
  title: string;
  category: string;
  ownerRole: 'HR' | 'EMPLOYEE' | 'IT';
  completed: boolean;
  completedAt: string | null;
}

export interface OnboardingChecklistDTO {
  id: string;
  companyId: string;
  membershipId: string;
  memberName: string;
  memberJobTitle: string;
  type: 'ONBOARDING' | 'OFFBOARDING';
  targetDate: string | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
  items: ChecklistItemDTO[];
  createdAt: string;
}

export type GoalStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'DEFERRED';

export interface PerformanceGoalDTO {
  id: string;
  companyId: string;
  membershipId: string;
  memberName: string;
  memberJobTitle: string;
  cycle: string; // e.g. "2026-Q4"
  title: string;
  description: string;
  targetMetric: string;
  progressPercent: number;
  status: GoalStatus;
  selfReview: string;
  managerRating: number | null; // 1..5
  managerFeedback: string;
  reviewedByName: string | null;
  updatedAt: string;
}

export type HrPolicyCategory =
  | 'GENERAL'
  | 'LEAVE'
  | 'ATTENDANCE'
  | 'PAYROLL'
  | 'CODE_OF_CONDUCT'
  | 'REMOTE_WORK';

export interface HrPolicyDocDTO {
  id: string;
  companyId: string;
  title: string;
  category: HrPolicyCategory;
  version: string;
  summary: string;
  content: string;
  effectiveDate: string;
  updatedByName: string;
  updatedAt: string;
}

export type HrTicketCategory =
  | 'PAYROLL'
  | 'LEAVE'
  | 'ATTENDANCE'
  | 'ASSET_IT'
  | 'POLICY'
  | 'GRIEVANCE'
  | 'OTHER';
export type HrTicketPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type HrTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface HrTicketDTO {
  id: string;
  companyId: string;
  membershipId: string;
  memberName: string;
  memberEmail: string;
  category: HrTicketCategory;
  subject: string;
  description: string;
  priority: HrTicketPriority;
  status: HrTicketStatus;
  resolutionNote: string;
  resolvedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyIntegrationsSettings {
  slackWebhookUrl: string | null;
  teamsWebhookUrl: string | null;
  notifyAnnouncementsToWebhook: boolean;
  notifyStatusToWebhook: boolean;
  calendarIcsUrl: string | null;
  allowScreenShare: boolean;
}

export type AttendanceStatus =
  | 'PRESENT'
  | 'LATE'
  | 'HALF_DAY'
  | 'ABSENT'
  | 'ON_LEAVE'
  | 'HOLIDAY'
  | 'WEEK_OFF';
export type AttendanceBreakReason = 'VERANDA' | 'CANTEEN' | 'MANUAL_BREAK';
export type LeaveType = 'CASUAL' | 'SICK' | 'EARNED' | 'WFH' | 'UNPAID';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface LeaveRequestDTO {
  id: string;
  companyId: string;
  membershipId: string;
  type: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  daysCount: number;
  reason: string;
  status: LeaveStatus;
  reviewedByMembershipId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  member?: {
    fullName: string;
    email: string;
    jobTitle: string;
    roleName: string;
    departmentName: string | null;
  };
}

export interface CompanyHolidayDTO {
  id: string;
  companyId: string;
  date: string; // YYYY-MM-DD
  name: string;
  isOptional: boolean;
}

export interface DirectMessageDTO {
  id: string;
  companyId: string;
  pairKey: string;
  senderMembershipId: string;
  recipientMembershipId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  content: string;
  readAt: string | null;
  deletedAt: string | null;
  createdAt: string;
}

export interface AnnouncementDTO {
  id: string;
  companyId: string;
  authorMembershipId: string;
  authorName: string;
  authorRoleName: string;
  title: string;
  body: string;
  priority: 'INFO' | 'IMPORTANT' | 'URGENT';
  pinned: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface StandupTaskItemDTO {
  id: string;
  title: string;
  done: boolean;
}

export interface StandupEntryDTO {
  id: string;
  companyId: string;
  membershipId: string;
  date: string; // YYYY-MM-DD
  planToday: string;
  completedSummary: string;
  blockers: string;
  tasks: StandupTaskItemDTO[];
  updatedAt: string;
  member?: {
    fullName: string;
    avatarUrl: string | null;
    jobTitle: string;
    roleName: string;
    departmentName: string | null;
  };
}

export interface RoomBookingDTO {
  id: string;
  companyId: string;
  roomId: string;
  roomName?: string;
  title: string;
  organizerMembershipId: string | null;
  organizerName: string;
  startsAt: string;
  endsAt: string;
  source: 'NATIVE' | 'GOOGLE_ICS' | 'OUTLOOK_ICS';
  externalEventId: string | null;
}

export interface GuestPassDTO {
  id: string;
  companyId: string;
  roomId: string;
  roomName?: string;
  label: string;
  requiresApproval: boolean;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  isRevoked: boolean;
  createdAt: string;
  inviteUrl?: string;
}

export interface AuditLogDTO {
  id: string;
  companyId: string;
  actorMembershipId: string | null;
  actorName: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface WhiteboardStrokeDTO {
  id: string;
  roomId: string;
  authorMembershipId: string;
  color: string;
  width: number;
  tool: 'pen' | 'highlighter' | 'eraser';
  points: Array<{ x: number; y: number }>;
}

export interface AttendanceBreakDTO {
  startedAt: string;
  endedAt: string | null;
  reason: AttendanceBreakReason;
  label?: string;
  durationMinutes: number;
}

export interface AttendanceRegularizationDTO {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedCheckInAt: string | null;
  requestedCheckOutAt: string | null;
  reason: string;
  requestedAt: string;
  reviewedByMembershipId: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}

export interface AttendanceRecordDTO {
  id: string;
  companyId: string;
  membershipId: string;
  date: string; // YYYY-MM-DD in company attendance timezone
  checkInAt: string | null;
  checkOutAt: string | null;
  lastSeenAt: string | null;
  workMinutes: number;
  breakMinutes: number;
  status: AttendanceStatus;
  isClockedIn: boolean;
  isOnBreak: boolean;
  missedClockOut: boolean;
  autoClosedAt: string | null;
  breaks: AttendanceBreakDTO[];
  regularization: AttendanceRegularizationDTO | null;
  member?: {
    fullName: string;
    email: string;
    avatarUrl: string | null;
    jobTitle: string;
    roleName: string;
    departmentName: string | null;
  };
}

export interface CompanySettings {
  knockTimeoutSeconds: number;
  knockRejectCooldownSeconds: number;
  defaultJoinMutedInLargeRooms: boolean;
  largeRoomThreshold: number;
  allowAdminBypassRestricted: boolean;
  defaultChatRetentionDays: number | null;
  attendance?: AttendanceSettings;
  integrations?: CompanyIntegrationsSettings;
  hrms?: CompanyHrmsSettings;
}

export interface RoomChatConfig {
  enabled: boolean;
  retentionDays: number | null;
  hideHistoryForKnockGuests: boolean;
}

export interface RoomFloorLayout {
  gridX: number;
  gridY: number;
  colSpan: number;
  rowSpan: number;
  roomCode: string;
}

export interface CompanyDTO {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  settings: CompanySettings;
  plan: 'FREE' | 'PRO' | 'ENTERPRISE';
  createdAt: string;
}

export interface UserProfileDTO {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  avatarConfig?: HumanAvatarConfig | null;
  timezone: string;
}

export interface DepartmentDTO {
  id: string;
  companyId: string;
  name: string;
  color: string;
  defaultRoomId: string | null;
}

export interface RoleDTO {
  id: string;
  companyId: string;
  name: string;
  slug: string;
  isSystemAdmin: boolean;
  isDefault: boolean;
  hierarchyLevel: number;
  workspacePermissions: WorkspacePermissions;
}

export interface MembershipDTO {
  id: string;
  companyId: string;
  userId: string;
  roleId: string;
  departmentId: string | null;
  jobTitle: string;
  bio: string;
  defaultRoomId: string | null;
  statusState: 'ACTIVE' | 'SUSPENDED';
  joinedAt: string;
  hrProfile?: EmployeeHrProfile;
  user: UserProfileDTO;
  role?: RoleDTO;
  department?: DepartmentDTO | null;
}

export interface RoomDTO {
  id: string;
  companyId: string;
  name: string;
  slug: string;
  type: RoomType;
  zone: RoomZone;
  departmentId: string | null;
  description: string;
  capacity: number;
  seatCount: number;
  defaultAccess: RoomAccessType;
  autoStatusOnEnter: EmployeeStatus | null;
  chatConfig: RoomChatConfig;
  layout: RoomFloorLayout;
  isArchived: boolean;
  // Computed per requesting member
  effectiveAccess?: EffectiveAccessType;
  baseAccess?: RoomAccessType;
  canApproveKnocks?: boolean;
}

export interface RoomPermissionDTO {
  id: string;
  companyId: string;
  roomId: string;
  targetType: PermissionTargetType;
  targetId: string;
  accessType: RoomAccessType;
  canApproveKnocks: boolean;
}

export interface InvitationDTO {
  id: string;
  companyId: string;
  email: string;
  roleId: string;
  departmentId: string | null;
  jobTitle: string;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
  inviteUrl?: string;
}

export interface PresenceStateDTO {
  membershipId: string;
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  avatarConfig?: HumanAvatarConfig | null;
  jobTitle: string;
  roleName: string;
  departmentName: string | null;
  online: boolean;
  roomId: string | null;
  seatId?: string | null;
  entryMode: EntryMode | null;
  joinedAt: string | null;
  lastWorkRoomId: string | null;
  status: EmployeeStatus;
  manualStatus: boolean;
  statusMessage: string;
  isMuted: boolean;
  isDeafened: boolean;
  isSpeaking: boolean;
}

export interface KnockRequestDTO {
  knockId: string;
  companyId: string;
  roomId: string;
  roomName: string;
  knockerMembershipId: string;
  knockerName: string;
  knockerAvatarUrl: string | null;
  knockerRoleName: string;
  knockerJobTitle: string;
  note: string;
  createdAt: string;
  expiresAt: string;
}

export interface RoomMessageReactionDTO {
  emoji: string;
  membershipIds: string[];
}

export interface RoomMessageDTO {
  id: string;
  companyId: string;
  roomId: string;
  senderMembershipId: string;
  senderSnapshot: {
    fullName: string;
    avatarUrl: string | null;
    roleName: string;
  };
  type: 'TEXT' | 'SYSTEM';
  content: string;
  replyToMessageId: string | null;
  replyPreview?: {
    senderName: string;
    content: string;
  } | null;
  mentions: string[];
  reactions: RoomMessageReactionDTO[];
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
}

export interface AudioConnectionPayload {
  mode: 'livekit' | 'webrtc-mesh';
  livekitUrl: string | null;
  livekitToken: string | null;
  audioRoomName: string;
  autoMutedOnJoin: boolean;
  peerMembershipIds: string[];
}

export interface RoomEnterResult {
  ok: boolean;
  error?: string;
  code?: 'FORBIDDEN' | 'KNOCK_REQUIRED' | 'ROOM_FULL' | 'NOT_FOUND' | 'UNAUTHORIZED';
  room?: RoomDTO;
  entryMode?: EntryMode;
  chatVisibleFrom?: string | null;
  audio?: AudioConnectionPayload;
  occupants?: PresenceStateDTO[];
  messages?: RoomMessageDTO[];
}

export interface KnockActionResult {
  ok: boolean;
  status?: 'PENDING' | 'UNAVAILABLE' | 'COOLDOWN' | 'DIRECT_ALLOWED' | 'RESTRICTED';
  knock?: KnockRequestDTO;
  retryAfterSeconds?: number;
  error?: string;
}

export interface AuthSessionPayload {
  user: UserProfileDTO;
  activeCompany: CompanyDTO;
  activeMembership: MembershipDTO;
  companies: Array<{
    company: CompanyDTO;
    membershipId: string;
    roleName: string;
    isSystemAdmin: boolean;
  }>;
  realtimeToken: string;
}

// Socket.IO typed event contracts
export interface ClientToServerEvents {
  'office:heartbeat': (payload: { status?: EmployeeStatus }) => void;
  'room:enter': (
    payload: { roomId: string },
    callback: (result: RoomEnterResult) => void,
  ) => void;
  'room:leave': (callback?: (result: { ok: boolean }) => void) => void;
  'room:knock': (
    payload: { roomId: string; note?: string },
    callback: (result: KnockActionResult) => void,
  ) => void;
  'room:knock:cancel': (
    payload: { knockId: string; roomId: string },
    callback?: (result: { ok: boolean }) => void,
  ) => void;
  'room:knock:respond': (
    payload: { knockId: string; roomId: string; decision: 'ACCEPT' | 'REJECT'; reason?: string },
    callback: (result: { ok: boolean; error?: string }) => void,
  ) => void;
  'presence:update': (payload: {
    status?: EmployeeStatus;
    manualStatus?: boolean;
    statusMessage?: string;
    seatId?: string | null;
    isMuted?: boolean;
    isDeafened?: boolean;
    isSpeaking?: boolean;
  }) => void;
  'chat:send': (
    payload: { roomId: string; content: string; replyToMessageId?: string | null },
    callback: (result: { ok: boolean; message?: RoomMessageDTO; error?: string }) => void,
  ) => void;
  'chat:react': (
    payload: { roomId: string; messageId: string; emoji: string },
    callback?: (result: { ok: boolean; error?: string }) => void,
  ) => void;
  'chat:delete': (
    payload: { roomId: string; messageId: string },
    callback?: (result: { ok: boolean; error?: string }) => void,
  ) => void;
  // WebRTC audio signaling fallback when LIVEKIT_URL is not configured in local dev
  'webrtc:signal': (payload: {
    roomId: string;
    targetMembershipId: string;
    signalType: 'offer' | 'answer' | 'ice-candidate';
    data: unknown;
  }) => void;
}

export interface ServerToClientEvents {
  'office:snapshot': (payload: {
    presence: PresenceStateDTO[];
    pendingKnocks: KnockRequestDTO[];
    audioMode: 'livekit' | 'webrtc-mesh';
  }) => void;
  'office:presence_delta': (payload: {
    member: PresenceStateDTO;
  }) => void;
  'office:rooms_updated': () => void;
  'knock:incoming': (knock: KnockRequestDTO) => void;
  'knock:resolved': (payload: {
    knockId: string;
    roomId: string;
    decision: 'ACCEPT' | 'REJECT' | 'EXPIRED' | 'CANCELLED';
    resolvedByName?: string;
    reason?: string;
  }) => void;
  'knock:accepted': (payload: {
    knockId: string;
    roomId: string;
    roomName: string;
    approvedByName: string;
    expiresInSeconds: number;
  }) => void;
  'knock:rejected': (payload: {
    knockId: string;
    roomId: string;
    roomName: string;
    reason?: string;
    cooldownSeconds: number;
  }) => void;
  'knock:expired': (payload: { knockId: string; roomId: string; roomName: string }) => void;
  'room:force_exit': (payload: { roomId: string; reason: string }) => void;
  'chat:message': (message: RoomMessageDTO) => void;
  'chat:updated': (message: RoomMessageDTO) => void;
  'webrtc:signal': (payload: {
    roomId: string;
    fromMembershipId: string;
    signalType: 'offer' | 'answer' | 'ice-candidate';
    data: unknown;
  }) => void;
  'webrtc:peer_joined': (payload: { roomId: string; membershipId: string }) => void;
  'webrtc:peer_left': (payload: { roomId: string; membershipId: string }) => void;
}

// ---------------------------------------------------------------------------
// Alive Virtual Office: Room Invites, Reactions, Hand Raise, Notes, Polls
// ---------------------------------------------------------------------------
export interface RoomInviteDTO {
  inviteId: string;
  roomId: string;
  roomName: string;
  fromMembershipId: string;
  fromName: string;
  fromAvatarUrl: string | null;
  fromJobTitle: string;
  note: string;
  createdAt: string;
  expiresAt: string;
}

export interface RoomReactionDTO {
  id: string;
  roomId: string;
  membershipId: string;
  fullName: string;
  emoji: string;
  raisedHand?: boolean | null;
  createdAt: string;
}

export interface RoomNoteActionItemDTO {
  id: string;
  text: string;
  done: boolean;
  assigneeName: string;
}

export interface RoomNoteDTO {
  id: string;
  companyId: string;
  roomId: string;
  content: string;
  actionItems: RoomNoteActionItemDTO[];
  updatedByName: string;
  updatedAt: string;
}

export interface RoomPollOptionDTO {
  id: string;
  label: string;
  voterMembershipIds: string[];
}

export interface RoomPollDTO {
  id: string;
  companyId: string;
  roomId: string;
  question: string;
  options: RoomPollOptionDTO[];
  allowMultiple: boolean;
  closed: boolean;
  createdByMembershipId: string;
  createdByName: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// HRMS Upgrades: Multi-Shift Roster, Timesheets & Celebrations
// ---------------------------------------------------------------------------
export interface ShiftTemplateDTO {
  id: string;
  companyId: string;
  name: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  graceMinutes: number;
  halfDayThresholdMinutes: number;
  weekOffDays: number[]; // 0=Sun..6=Sat
  color: string;
  assignedMembershipIds: string[];
  isDefault: boolean;
  createdAt: string;
}

export type TimesheetStatus = 'SUBMITTED' | 'APPROVED' | 'REJECTED';

export interface TimesheetEntryDTO {
  id: string;
  companyId: string;
  membershipId: string;
  employeeName: string;
  employeeJobTitle: string;
  departmentName: string | null;
  date: string; // YYYY-MM-DD
  projectName: string;
  taskSummary: string;
  hours: number;
  billable: boolean;
  status: TimesheetStatus;
  reviewedByName: string | null;
  createdAt: string;
}

export interface UpcomingCelebrationDTO {
  membershipId: string;
  fullName: string;
  avatarUrl: string | null;
  jobTitle: string;
  departmentName: string | null;
  kind: 'BIRTHDAY' | 'ANNIVERSARY';
  date: string; // MM-DD
  daysUntil: number;
  years?: number;
}
