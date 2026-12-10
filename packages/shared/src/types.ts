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
}

export interface AttendanceSettings {
  shiftStartTime: string; // "HH:mm" 24-hour format, e.g. "10:00"
  shiftEndTime: string; // "HH:mm" 24-hour format, e.g. "19:00"
  graceMinutes: number; // e.g. 15
  halfDayThresholdMinutes: number; // e.g. 240 (4 hours)
  autoCheckoutMinutes: number; // e.g. 20 (offline timeout for auto-close)
  timezone: string; // IANA timezone, e.g. "Asia/Kolkata"
  promptOnFirstRoomJoin: boolean;
}

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'HALF_DAY' | 'ABSENT';
export type AttendanceBreakReason = 'VERANDA' | 'CANTEEN' | 'MANUAL_BREAK';

export interface AttendanceBreakDTO {
  startedAt: string;
  endedAt: string | null;
  reason: AttendanceBreakReason;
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
