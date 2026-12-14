import type {
  CompanySettings,
  EffectiveAccessType,
  EntryMode,
  PermissionTargetType,
  RoomAccessType,
  WorkspacePermissions,
} from '@vo/shared';

export interface RbacMembershipContext {
  id: string;
  companyId: string;
  roleId: string;
  statusState: 'ACTIVE' | 'SUSPENDED';
  isSystemAdmin: boolean;
  workspacePermissions: WorkspacePermissions;
}

export interface RbacRoomContext {
  id: string;
  companyId: string;
  defaultAccess: RoomAccessType;
  isArchived: boolean;
  hideHistoryForKnockGuests: boolean;
}

export interface RbacPermissionRule {
  companyId: string;
  roomId: string;
  targetType: PermissionTargetType;
  targetId: string;
  accessType: RoomAccessType;
  canApproveKnocks: boolean;
}

export interface ResolveRoomAccessInput {
  membership: RbacMembershipContext;
  room: RbacRoomContext;
  rules: RbacPermissionRule[];
  companySettings: Pick<CompanySettings, 'allowAdminBypassRestricted'>;
  hasActiveKnockPass?: boolean;
}

export interface RoomAccessDecision {
  allowedToEnter: boolean;
  allowedToKnock: boolean;
  baseAccess: RoomAccessType;
  effectiveAccess: EffectiveAccessType;
  entryMode: EntryMode | null;
  canApproveKnocks: boolean;
  denialReason?: 'TENANT_MISMATCH' | 'MEMBER_SUSPENDED' | 'ROOM_ARCHIVED' | 'RESTRICTED' | 'KNOCK_REQUIRED';
}

/**
 * Pure, deterministic, backend-authoritative RBAC resolver for Virtual Office rooms.
 * Shared identically between Next.js REST APIs and the Socket.IO / LiveKit realtime gateway.
 */
export function resolveRoomAccess(input: ResolveRoomAccessInput): RoomAccessDecision {
  const { membership, room, rules, companySettings, hasActiveKnockPass = false } = input;

  // 1. Hard tenant isolation check
  if (membership.companyId !== room.companyId) {
    return {
      allowedToEnter: false,
      allowedToKnock: false,
      baseAccess: 'RESTRICTED',
      effectiveAccess: 'RESTRICTED',
      entryMode: null,
      canApproveKnocks: false,
      denialReason: 'TENANT_MISMATCH',
    };
  }

  // 2. Active membership & non-archived room checks
  if (membership.statusState !== 'ACTIVE') {
    return {
      allowedToEnter: false,
      allowedToKnock: false,
      baseAccess: 'RESTRICTED',
      effectiveAccess: 'RESTRICTED',
      entryMode: null,
      canApproveKnocks: false,
      denialReason: 'MEMBER_SUSPENDED',
    };
  }

  if (room.isArchived) {
    return {
      allowedToEnter: false,
      allowedToKnock: false,
      baseAccess: 'RESTRICTED',
      effectiveAccess: 'RESTRICTED',
      entryMode: null,
      canApproveKnocks: false,
      denialReason: 'ROOM_ARCHIVED',
    };
  }

  // Filter rules strictly to this company and room
  const relevantRules = rules.filter(
    (r) => r.companyId === room.companyId && r.roomId === room.id,
  );

  // 3. Precedence: Individual Membership Override > Role Rule > Room Default
  const memberOverride = relevantRules.find(
    (r) => r.targetType === 'MEMBERSHIP' && r.targetId === membership.id,
  );
  const roleRule = relevantRules.find(
    (r) => r.targetType === 'ROLE' && r.targetId === membership.roleId,
  );

  let baseAccess: RoomAccessType = room.defaultAccess;
  let canApproveKnocks = room.defaultAccess === 'DIRECT_ENTRY';

  if (memberOverride) {
    baseAccess = memberOverride.accessType;
    canApproveKnocks = memberOverride.canApproveKnocks;
  } else if (roleRule) {
    baseAccess = roleRule.accessType;
    canApproveKnocks = roleRule.canApproveKnocks;
  }

  // Optional workspace policy: allow system admins to knock on restricted rooms if explicitly enabled
  if (
    baseAccess === 'RESTRICTED' &&
    membership.isSystemAdmin &&
    companySettings.allowAdminBypassRestricted
  ) {
    baseAccess = 'KNOCK_REQUIRED';
  }

  // RESTRICTED can NEVER be bypassed by a knock pass
  if (baseAccess === 'RESTRICTED') {
    return {
      allowedToEnter: false,
      allowedToKnock: false,
      baseAccess,
      effectiveAccess: 'RESTRICTED',
      entryMode: null,
      canApproveKnocks: false,
      denialReason: 'RESTRICTED',
    };
  }

  if (baseAccess === 'DIRECT_ENTRY') {
    return {
      allowedToEnter: true,
      allowedToKnock: false,
      baseAccess,
      effectiveAccess: 'DIRECT_ENTRY',
      entryMode: 'DIRECT',
      canApproveKnocks,
    };
  }

  // baseAccess === 'KNOCK_REQUIRED'
  if (hasActiveKnockPass) {
    return {
      allowedToEnter: true,
      allowedToKnock: false,
      baseAccess,
      effectiveAccess: 'TEMP_GRANTED',
      entryMode: 'KNOCK_GUEST',
      canApproveKnocks: false, // Temporary knock visitors cannot approve other knockers
    };
  }

  return {
    allowedToEnter: false,
    allowedToKnock: true,
    baseAccess,
    effectiveAccess: 'KNOCK_REQUIRED',
    entryMode: null,
    canApproveKnocks: false,
    denialReason: 'KNOCK_REQUIRED',
  };
}

export function hasWorkspacePermission(
  membership: Pick<RbacMembershipContext, 'statusState' | 'isSystemAdmin' | 'workspacePermissions'>,
  permission: keyof WorkspacePermissions,
): boolean {
  if (membership.statusState !== 'ACTIVE') return false;
  if (membership.isSystemAdmin) return true;
  return Boolean(membership.workspacePermissions[permission]);
}

export function hasAnyAdminPermission(
  membership: Pick<RbacMembershipContext, 'statusState' | 'isSystemAdmin' | 'workspacePermissions'>,
): boolean {
  if (membership.statusState !== 'ACTIVE') return false;
  if (membership.isSystemAdmin) return true;
  const wp = membership.workspacePermissions;
  return Boolean(
    wp.manageCompany ||
      wp.manageEmployees ||
      wp.manageRoles ||
      wp.manageRooms ||
      wp.managePermissions ||
      wp.viewLiveDashboard,
  );
}

const HRMS_LEADERSHIP_ROLE_REGEX =
  /\b(ceo|founder|owner|hr|human\s*resource|people|manager|director|vp|chief|head|admin|cto|coo|cfo)\b/i;

/**
 * Determines whether a member has full HRMS Management access (HR, Managers, CEO, System Admins).
 * Regular employees still have Self-Service ("My HR") access to their own payslips, leaves, goals, etc.
 */
export function canManageHrms(
  membership: Pick<RbacMembershipContext, 'statusState' | 'isSystemAdmin' | 'workspacePermissions'> & {
    roleName?: string | null;
    roleSlug?: string | null;
    hierarchyLevel?: number | null;
  },
): boolean {
  if (membership.statusState !== 'ACTIVE') return false;
  if (membership.isSystemAdmin) return true;
  if (membership.workspacePermissions.manageCompany || membership.workspacePermissions.manageEmployees) {
    return true;
  }
  if (typeof membership.hierarchyLevel === 'number' && membership.hierarchyLevel >= 60) {
    return true;
  }
  const combinedRole = `${membership.roleName ?? ''} ${membership.roleSlug ?? ''}`;
  return HRMS_LEADERSHIP_ROLE_REGEX.test(combinedRole);
}

const DEFAULT_FULL_ROOM_ROLE_REGEX = /\b(ceo|founder|owner|cto|hr|human\s*resource)\b/i;

/**
 * Determines whether a role is allowed to enter a room even when all physical seats are occupied
 * (they enter standing inside the room).
 * Explicit `workspacePermissions.enterFullRooms` always takes precedence when configured;
 * otherwise defaults to true for CEO, CTO, HR, and System Admins, and false for regular employees.
 */
export function canEnterFullRoom(role: {
  isSystemAdmin?: boolean;
  slug?: string | null;
  name?: string | null;
  workspacePermissions?: Partial<WorkspacePermissions> | null;
}): boolean {
  if (typeof role.workspacePermissions?.enterFullRooms === 'boolean') {
    return role.workspacePermissions.enterFullRooms;
  }
  if (role.isSystemAdmin) return true;
  const combined = `${role.slug ?? ''} ${role.name ?? ''}`;
  return DEFAULT_FULL_ROOM_ROLE_REGEX.test(combined);
}

/**
 * Computes the lower-bound timestamp for room chat visibility.
 * For temporary knock guests in private cabins, history before joinedAt is hidden at the DB query layer.
 */
export function computeChatVisibleFrom(params: {
  entryMode: EntryMode;
  joinedAt: Date;
  hideHistoryForKnockGuests: boolean;
}): Date | null {
  if (params.entryMode === 'KNOCK_GUEST' && params.hideHistoryForKnockGuests) {
    return params.joinedAt;
  }
  return null;
}
