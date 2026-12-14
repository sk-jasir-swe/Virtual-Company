import type {
  AttendanceSettings,
  CompanyHrmsSettings,
  CompanyIntegrationsSettings,
  CompanySettings,
  EmployeeHrProfile,
  EmployeeStatus,
  RoomAccessType,
  RoomChatConfig,
  RoomFloorLayout,
  RoomType,
  RoomZone,
  WorkspacePermissions,
} from './types.js';

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  shiftStartTime: '10:00',
  shiftEndTime: '19:00',
  graceMinutes: 15,
  halfDayThresholdMinutes: 240,
  autoCheckoutMinutes: 20,
  timezone: 'Asia/Kolkata',
  promptOnFirstRoomJoin: true,
  weekOffDays: [0, 6],
  minBreakMinutes: 5,
  maxBreakMinutes: 30,
  maxDailyBreakMinutes: 60,
  maxBreaksPerDay: 4,
  paidBreakMinutes: 30,
};

export const DEFAULT_HRMS_SETTINGS: CompanyHrmsSettings = {
  currency: 'INR',
  payCycleDay: 1,
  workingDaysPerMonth: 22,
  defaultPfPercent: 12,
  defaultProfessionalTax: 200,
  leaveQuotas: {
    CASUAL: 12,
    SICK: 8,
    EARNED: 15,
    WFH: 24,
    UNPAID: 30,
  },
};

export const DEFAULT_EMPLOYEE_HR_PROFILE: EmployeeHrProfile = {
  employeeCode: null,
  managerMembershipId: null,
  joiningDate: null,
  dateOfBirth: null,
  employmentType: 'FULL_TIME',
  workLocation: 'Remote',
  phone: '',
  emergencyContact: '',
  salaryStructure: {
    basicMonthly: 0,
    hraMonthly: 0,
    specialAllowanceMonthly: 0,
    pfDeductionMonthly: 0,
    taxDeductionMonthly: 0,
    otherDeductionsMonthly: 0,
    bankAccountMasked: '',
    panMasked: '',
  },
};

export const DEFAULT_ONBOARDING_TEMPLATE = [
  { title: 'Submit ID proof, PAN & bank details for payroll', category: 'Documents', ownerRole: 'EMPLOYEE' as const },
  { title: 'Sign offer letter & company handbook acknowledgement', category: 'Compliance', ownerRole: 'EMPLOYEE' as const },
  { title: 'Assign reporting manager & department work room', category: 'Workspace', ownerRole: 'HR' as const },
  { title: 'Configure work laptop / IT accounts & asset tag', category: 'IT & Assets', ownerRole: 'IT' as const },
  { title: 'Schedule Week-1 intro & 30-60-90 day goals', category: 'Culture', ownerRole: 'HR' as const },
];

export const DEFAULT_OFFBOARDING_TEMPLATE = [
  { title: 'Complete knowledge transfer & project handover', category: 'Handover', ownerRole: 'EMPLOYEE' as const },
  { title: 'Collect company laptop, ID card & assigned assets', category: 'IT & Assets', ownerRole: 'IT' as const },
  { title: 'Revoke workspace room access & external accounts', category: 'Security', ownerRole: 'IT' as const },
  { title: 'Conduct exit interview & collect feedback', category: 'HR', ownerRole: 'HR' as const },
  { title: 'Finalize attendance, leave encashment & F&F payroll', category: 'Payroll', ownerRole: 'HR' as const },
];

export const DEFAULT_INTEGRATIONS_SETTINGS: CompanyIntegrationsSettings = {
  slackWebhookUrl: null,
  teamsWebhookUrl: null,
  notifyAnnouncementsToWebhook: true,
  notifyStatusToWebhook: false,
  calendarIcsUrl: null,
  allowScreenShare: true,
};

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  knockTimeoutSeconds: 45,
  knockRejectCooldownSeconds: 30,
  defaultJoinMutedInLargeRooms: true,
  largeRoomThreshold: 8,
  allowAdminBypassRestricted: false,
  defaultChatRetentionDays: 30,
  attendance: DEFAULT_ATTENDANCE_SETTINGS,
  integrations: DEFAULT_INTEGRATIONS_SETTINGS,
  hrms: DEFAULT_HRMS_SETTINGS,
};

export interface DefaultRoleTemplate {
  name: string;
  slug: string;
  isSystemAdmin: boolean;
  isDefault: boolean;
  hierarchyLevel: number;
  workspacePermissions: WorkspacePermissions;
}

export const DEFAULT_ROLE_TEMPLATES: DefaultRoleTemplate[] = [
  {
    name: 'CEO / Founder',
    slug: 'ceo',
    isSystemAdmin: true,
    isDefault: false,
    hierarchyLevel: 100,
    workspacePermissions: {
      manageCompany: true,
      manageEmployees: true,
      manageRoles: true,
      manageRooms: true,
      managePermissions: true,
      viewLiveDashboard: true,
      enterFullRooms: true,
    },
  },
  {
    name: 'CTO',
    slug: 'cto',
    isSystemAdmin: true,
    isDefault: false,
    hierarchyLevel: 95,
    workspacePermissions: {
      manageCompany: false,
      manageEmployees: true,
      manageRoles: true,
      manageRooms: true,
      managePermissions: true,
      viewLiveDashboard: true,
      enterFullRooms: true,
    },
  },
  {
    name: 'HR Manager',
    slug: 'hr-manager',
    isSystemAdmin: false,
    isDefault: false,
    hierarchyLevel: 70,
    workspacePermissions: {
      manageCompany: false,
      manageEmployees: true,
      manageRoles: false,
      manageRooms: false,
      managePermissions: false,
      viewLiveDashboard: true,
      enterFullRooms: true,
    },
  },
  {
    name: 'Developer',
    slug: 'developer',
    isSystemAdmin: false,
    isDefault: true,
    hierarchyLevel: 40,
    workspacePermissions: {
      manageCompany: false,
      manageEmployees: false,
      manageRoles: false,
      manageRooms: false,
      managePermissions: false,
      viewLiveDashboard: false,
      enterFullRooms: false,
    },
  },
  {
    name: 'Designer',
    slug: 'designer',
    isSystemAdmin: false,
    isDefault: false,
    hierarchyLevel: 40,
    workspacePermissions: {
      manageCompany: false,
      manageEmployees: false,
      manageRoles: false,
      manageRooms: false,
      managePermissions: false,
      viewLiveDashboard: false,
      enterFullRooms: false,
    },
  },
  {
    name: 'Marketing',
    slug: 'marketing',
    isSystemAdmin: false,
    isDefault: false,
    hierarchyLevel: 40,
    workspacePermissions: {
      manageCompany: false,
      manageEmployees: false,
      manageRoles: false,
      manageRooms: false,
      managePermissions: false,
      viewLiveDashboard: false,
      enterFullRooms: false,
    },
  },
];

export interface DefaultDepartmentTemplate {
  name: string;
  color: string;
  defaultRoomSlug: string;
}

export const DEFAULT_DEPARTMENT_TEMPLATES: DefaultDepartmentTemplate[] = [
  { name: 'Executive', color: '#8C6239', defaultRoomSlug: 'ceo-cabin' },
  { name: 'Engineering', color: '#2B5B84', defaultRoomSlug: 'developer-room' },
  { name: 'Design', color: '#6D547E', defaultRoomSlug: 'designer-room' },
  { name: 'People & HR', color: '#8A4F57', defaultRoomSlug: 'hr-room' },
  { name: 'Marketing', color: '#9C6B2F', defaultRoomSlug: 'marketing-room' },
];

export interface DefaultRoomTemplate {
  name: string;
  slug: string;
  type: RoomType;
  zone: RoomZone;
  departmentName: string | null;
  description: string;
  capacity: number;
  seatCount: number;
  defaultAccess: RoomAccessType;
  autoStatusOnEnter: EmployeeStatus | null;
  chatConfig: RoomChatConfig;
  layout: RoomFloorLayout;
  roleRules: Array<{
    roleSlug: string;
    accessType: RoomAccessType;
    canApproveKnocks: boolean;
  }>;
}

export const MAX_ROOM_SEATS = 100;

export function getDefaultSeatCountForRoomType(type: RoomType): number {
  switch (type) {
    case 'CABIN':
      return 4;
    case 'WORK':
      return 10;
    case 'MEETING':
      return 8;
    case 'CONFERENCE':
      return 16;
    case 'COMMON':
      return 10;
    case 'VERANDA':
      return 8;
    case 'CANTEEN':
      return 12;
  }
}

// 12-column architectural floor plan layout with distinct spatial wings:
// Row 0-1: Executive Wing (CEO Cabin, CTO Cabin) + Collaboration Wing (Meeting, Conference)
// Row 2-5: Work Bays (Developer, Designer, HR, Marketing, Common Room)
// Row 6-7: Social & Break Wing (Veranda / Balcony, Canteen)
export const DEFAULT_ROOM_TEMPLATES: DefaultRoomTemplate[] = [
  {
    name: 'CEO Cabin',
    slug: 'ceo-cabin',
    type: 'CABIN',
    zone: 'EXECUTIVE',
    departmentName: 'Executive',
    description: 'Private executive office for leadership discussions and 1:1s.',
    capacity: 6,
    seatCount: 4,
    defaultAccess: 'KNOCK_REQUIRED',
    autoStatusOnEnter: 'IN_MEETING',
    chatConfig: { enabled: true, retentionDays: 7, hideHistoryForKnockGuests: true },
    layout: { gridX: 0, gridY: 0, colSpan: 3, rowSpan: 2, roomCode: 'CAB-01' },
    roleRules: [
      { roleSlug: 'ceo', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
      { roleSlug: 'cto', accessType: 'KNOCK_REQUIRED', canApproveKnocks: false },
    ],
  },
  {
    name: 'CTO Cabin',
    slug: 'cto-cabin',
    type: 'CABIN',
    zone: 'EXECUTIVE',
    departmentName: 'Executive',
    description: 'Architecture reviews, engineering leadership, and private syncs.',
    capacity: 6,
    seatCount: 4,
    defaultAccess: 'KNOCK_REQUIRED',
    autoStatusOnEnter: 'IN_MEETING',
    chatConfig: { enabled: true, retentionDays: 7, hideHistoryForKnockGuests: true },
    layout: { gridX: 3, gridY: 0, colSpan: 3, rowSpan: 2, roomCode: 'CAB-02' },
    roleRules: [
      { roleSlug: 'cto', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
      { roleSlug: 'ceo', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
    ],
  },
  {
    name: 'Meeting Room',
    slug: 'meeting-room',
    type: 'MEETING',
    zone: 'COLLABORATION',
    departmentName: null,
    description: 'Focused space for standups, sprint planning, and client syncs.',
    capacity: 12,
    seatCount: 8,
    defaultAccess: 'DIRECT_ENTRY',
    autoStatusOnEnter: 'IN_MEETING',
    chatConfig: { enabled: true, retentionDays: 30, hideHistoryForKnockGuests: false },
    layout: { gridX: 6, gridY: 0, colSpan: 3, rowSpan: 2, roomCode: 'MTG-01' },
    roleRules: [],
  },
  {
    name: 'Conference Room',
    slug: 'conference-room',
    type: 'CONFERENCE',
    zone: 'COLLABORATION',
    departmentName: null,
    description: 'All-hands room for town halls, demos, and cross-functional sessions.',
    capacity: 40,
    seatCount: 16,
    defaultAccess: 'DIRECT_ENTRY',
    autoStatusOnEnter: 'IN_MEETING',
    chatConfig: { enabled: true, retentionDays: 30, hideHistoryForKnockGuests: false },
    layout: { gridX: 9, gridY: 0, colSpan: 3, rowSpan: 2, roomCode: 'CNF-01' },
    roleRules: [],
  },
  {
    name: 'Developer Room',
    slug: 'developer-room',
    type: 'WORK',
    zone: 'WORKSPACE',
    departmentName: 'Engineering',
    description: 'Open engineering bay for pairing, shipping, and ambient teamwork.',
    capacity: 20,
    seatCount: 12,
    defaultAccess: 'KNOCK_REQUIRED',
    autoStatusOnEnter: 'WORKING',
    chatConfig: { enabled: true, retentionDays: 30, hideHistoryForKnockGuests: false },
    layout: { gridX: 0, gridY: 2, colSpan: 5, rowSpan: 2, roomCode: 'DEV-01' },
    roleRules: [
      { roleSlug: 'developer', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
      { roleSlug: 'cto', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
      { roleSlug: 'ceo', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
      { roleSlug: 'designer', accessType: 'DIRECT_ENTRY', canApproveKnocks: false },
    ],
  },
  {
    name: 'Designer Room',
    slug: 'designer-room',
    type: 'WORK',
    zone: 'WORKSPACE',
    departmentName: 'Design',
    description: 'Design studio for critiques, prototyping, and product craft.',
    capacity: 14,
    seatCount: 8,
    defaultAccess: 'DIRECT_ENTRY',
    autoStatusOnEnter: 'WORKING',
    chatConfig: { enabled: true, retentionDays: 30, hideHistoryForKnockGuests: false },
    layout: { gridX: 5, gridY: 2, colSpan: 4, rowSpan: 2, roomCode: 'DES-01' },
    roleRules: [
      { roleSlug: 'designer', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
    ],
  },
  {
    name: 'HR Room',
    slug: 'hr-room',
    type: 'CABIN',
    zone: 'WORKSPACE',
    departmentName: 'People & HR',
    description: 'Confidential space for people operations, interviews, and onboarding.',
    capacity: 8,
    seatCount: 4,
    defaultAccess: 'KNOCK_REQUIRED',
    autoStatusOnEnter: 'WORKING',
    chatConfig: { enabled: true, retentionDays: 7, hideHistoryForKnockGuests: true },
    layout: { gridX: 9, gridY: 2, colSpan: 3, rowSpan: 2, roomCode: 'HR-01' },
    roleRules: [
      { roleSlug: 'hr-manager', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
      { roleSlug: 'ceo', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
    ],
  },
  {
    name: 'Marketing Room',
    slug: 'marketing-room',
    type: 'WORK',
    zone: 'WORKSPACE',
    departmentName: 'Marketing',
    description: 'Campaign planning, brand storytelling, and growth desk.',
    capacity: 14,
    seatCount: 8,
    defaultAccess: 'DIRECT_ENTRY',
    autoStatusOnEnter: 'WORKING',
    chatConfig: { enabled: true, retentionDays: 30, hideHistoryForKnockGuests: false },
    layout: { gridX: 0, gridY: 4, colSpan: 5, rowSpan: 2, roomCode: 'MKT-01' },
    roleRules: [
      { roleSlug: 'marketing', accessType: 'DIRECT_ENTRY', canApproveKnocks: true },
    ],
  },
  {
    name: 'Common Room',
    slug: 'common-room',
    type: 'COMMON',
    zone: 'COLLABORATION',
    departmentName: null,
    description: 'Central office hub for cross-team catchups and open collaboration.',
    capacity: 30,
    seatCount: 10,
    defaultAccess: 'DIRECT_ENTRY',
    autoStatusOnEnter: 'AVAILABLE',
    chatConfig: { enabled: true, retentionDays: 14, hideHistoryForKnockGuests: false },
    layout: { gridX: 5, gridY: 4, colSpan: 7, rowSpan: 2, roomCode: 'COM-01' },
    roleRules: [],
  },
  {
    name: 'Veranda / Balcony',
    slug: 'veranda',
    type: 'VERANDA',
    zone: 'SOCIAL',
    departmentName: null,
    description: 'Fresh-air terrace for short breaks, stretching, and informal chats.',
    capacity: 20,
    seatCount: 8,
    defaultAccess: 'DIRECT_ENTRY',
    autoStatusOnEnter: 'ON_BREAK',
    chatConfig: { enabled: true, retentionDays: 1, hideHistoryForKnockGuests: false },
    layout: { gridX: 0, gridY: 6, colSpan: 6, rowSpan: 2, roomCode: 'VRD-01' },
    roleRules: [],
  },
  {
    name: 'Canteen',
    slug: 'canteen',
    type: 'CANTEEN',
    zone: 'SOCIAL',
    departmentName: null,
    description: 'Office dining area for breakfast, tea breaks, and lunch together.',
    capacity: 30,
    seatCount: 12,
    defaultAccess: 'DIRECT_ENTRY',
    autoStatusOnEnter: 'ON_BREAK',
    chatConfig: { enabled: true, retentionDays: 1, hideHistoryForKnockGuests: false },
    layout: { gridX: 6, gridY: 6, colSpan: 6, rowSpan: 2, roomCode: 'CNT-01' },
    roleRules: [],
  },
];
