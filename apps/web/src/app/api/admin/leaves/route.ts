import { NextRequest, NextResponse } from 'next/server';
import {
  AuditLogModel,
  DepartmentModel,
  LeaveRequestModel,
  MembershipModel,
  RoleModel,
  UserModel,
} from '@vo/db';
import { hasWorkspacePermission } from '@vo/rbac';
import { reviewLeaveRequestSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeLeaveRequest } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rbacCtx = {
      statusState: auth.membership.statusState,
      isSystemAdmin: auth.role.isSystemAdmin,
      workspacePermissions: auth.role.workspacePermissions,
    };
    if (
      !isHrmsManager(auth) &&
      !hasWorkspacePermission(rbacCtx, 'manageEmployees') &&
      !hasWorkspacePermission(rbacCtx, 'viewLiveDashboard')
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const companyId = auth.company._id;
    const [leaves, memberships, roles, departments] = await Promise.all([
      LeaveRequestModel.find({ companyId }).sort({ createdAt: -1 }).limit(100),
      MembershipModel.find({ companyId }),
      RoleModel.find({ companyId }),
      DepartmentModel.find({ companyId }),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];

    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const roleById = new Map(roles.map((r) => [r._id.toString(), r]));
    const deptById = new Map(departments.map((d) => [d._id.toString(), d]));
    const memById = new Map(memberships.map((m) => [m._id.toString(), m]));

    return NextResponse.json({
      leaves: leaves.map((l) => {
        const mem = memById.get(l.membershipId.toString());
        const usr = mem ? userById.get(mem.userId.toString()) : undefined;
        return serializeLeaveRequest(
          l,
          mem && usr
            ? {
                fullName: usr.fullName,
                email: usr.email,
                jobTitle: mem.jobTitle,
                roleName: roleById.get(mem.roleId.toString())?.name ?? 'Member',
                departmentName: mem.departmentId
                  ? (deptById.get(mem.departmentId.toString())?.name ?? null)
                  : null,
              }
            : undefined,
        );
      }),
    });
  } catch (err) {
    console.error('[GET /api/admin/leaves]', err);
    return NextResponse.json({ error: 'Failed to load leave requests' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO role required' }, { status: 403 });
    }

    const leaveId = typeof body?.leaveId === 'string' ? body.leaveId : '';
    const parsed = reviewLeaveRequestSchema.safeParse(body);
    if (!leaveId || !parsed.success) {
      return NextResponse.json({ error: 'Invalid leave review payload' }, { status: 400 });
    }

    const companyId = auth.company._id;
    const leave = await LeaveRequestModel.findOne({ _id: leaveId, companyId });
    if (!leave) return NextResponse.json({ error: 'Leave request not found' }, { status: 404 });
    if (leave.status !== 'PENDING') {
      return NextResponse.json({ error: 'Leave request already reviewed' }, { status: 409 });
    }

    leave.status = parsed.data.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    leave.reviewedByMembershipId = auth.membership._id;
    leave.reviewedByName = auth.user.fullName;
    leave.reviewedAt = new Date();
    leave.reviewNote = parsed.data.reviewNote || null;
    await leave.save();

    await Promise.all([
      AuditLogModel.create({
        companyId,
        actorMembershipId: auth.membership._id,
        action: parsed.data.decision === 'APPROVE' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
        targetType: 'LeaveRequest',
        targetId: leave._id.toString(),
        metadata: { startDate: leave.startDate, endDate: leave.endDate, type: leave.type },
      }),
      publishCompanyEvent(companyId.toString(), {
        type: 'attendance:updated',
        payload: { leaveId: leave._id.toString() },
      }),
    ]);

    return NextResponse.json({ ok: true, leave: serializeLeaveRequest(leave) });
  } catch (err) {
    console.error('[PATCH /api/admin/leaves]', err);
    return NextResponse.json({ error: 'Failed to review leave' }, { status: 500 });
  }
}
