import { canManageHrms } from '@vo/rbac';
import type { LeaveBalanceDTO, LeaveType } from '@vo/shared';
import type { AuthContext } from './auth';

export const LEAVE_TYPES_ORDER: LeaveType[] = ['CASUAL', 'SICK', 'EARNED', 'WFH', 'UNPAID'];

export function isHrmsManager(auth: AuthContext): boolean {
  return canManageHrms({
    statusState: auth.membership.statusState,
    isSystemAdmin: auth.role.isSystemAdmin,
    workspacePermissions: auth.role.workspacePermissions,
    roleName: auth.role.name,
    roleSlug: auth.role.slug,
    hierarchyLevel: auth.role.hierarchyLevel,
  });
}

export function computeLeaveBalances(
  leaves: Array<{ type: LeaveType; status: string; daysCount: number; startDate: string }>,
  quotas: Record<LeaveType, number>,
  year: string,
): LeaveBalanceDTO[] {
  return LEAVE_TYPES_ORDER.map((type) => {
    const quota = Math.max(0, Number(quotas[type] ?? 0));
    let used = 0;
    let pending = 0;
    for (const l of leaves) {
      if (l.type !== type) continue;
      if (!l.startDate.startsWith(year)) continue;
      if (l.status === 'APPROVED') used += l.daysCount;
      else if (l.status === 'PENDING') pending += l.daysCount;
    }
    const remaining = Math.max(0, quota - used - pending);
    return { type, quota, used, pending, remaining };
  });
}
