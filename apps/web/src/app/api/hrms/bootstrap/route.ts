import { NextResponse } from 'next/server';
import {
  AttendanceRecordModel,
  CompanyAssetModel,
  DepartmentModel,
  ExpenseClaimModel,
  HrTicketModel,
  LeaveRequestModel,
  MembershipModel,
  OnboardingChecklistModel,
  PayrollRecordModel,
  PerformanceGoalModel,
  RoleModel,
  RoomModel,
  UserModel,
} from '@vo/db';
import { getAuthContext } from '@/lib/auth';
import { formatDateInTimezone, getCompanyAttendanceSettings } from '@/lib/attendance';
import { computeLeaveBalances, isHrmsManager } from '@/lib/hrms';
import {
  resolveHrmsSettings,
  serializeCompany,
  serializeDepartment,
  serializeMembership,
  serializeRole,
  serializeRoom,
} from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const companyId = auth.company._id;
    const canManage = isHrmsManager(auth);
    const attSettings = getCompanyAttendanceSettings(auth.company);
    const hrmsSettings = resolveHrmsSettings(auth.company.settings.hrms);
    const now = new Date();
    const todayDate = formatDateInTimezone(now, attSettings.timezone);
    const currentYear = todayDate.slice(0, 4);
    const currentMonth = todayDate.slice(0, 7);

    const [
      memberships,
      roles,
      departments,
      rooms,
      myLeaves,
      todayAttendance,
      pendingLeavesCount,
      pendingExpensesCount,
      openTicketsCount,
      activeChecklistsCount,
      assignedAssetsCount,
      totalAssetsCount,
      activeGoalsCount,
      currentMonthPayrollCount,
    ] = await Promise.all([
      MembershipModel.find({ companyId, statusState: 'ACTIVE' }).sort({ joinedAt: 1 }),
      RoleModel.find({ companyId }).sort({ hierarchyLevel: -1 }),
      DepartmentModel.find({ companyId }).sort({ name: 1 }),
      RoomModel.find({ companyId, isArchived: false }).sort({
        'layout.gridY': 1,
        'layout.gridX': 1,
      }),
      LeaveRequestModel.find({ companyId, membershipId: auth.membership._id }),
      AttendanceRecordModel.find({ companyId, date: todayDate }),
      canManage
        ? LeaveRequestModel.countDocuments({ companyId, status: 'PENDING' })
        : LeaveRequestModel.countDocuments({
            companyId,
            membershipId: auth.membership._id,
            status: 'PENDING',
          }),
      canManage
        ? ExpenseClaimModel.countDocuments({ companyId, status: 'PENDING' })
        : ExpenseClaimModel.countDocuments({
            companyId,
            membershipId: auth.membership._id,
            status: 'PENDING',
          }),
      canManage
        ? HrTicketModel.countDocuments({ companyId, status: { $in: ['OPEN', 'IN_PROGRESS'] } })
        : HrTicketModel.countDocuments({
            companyId,
            membershipId: auth.membership._id,
            status: { $in: ['OPEN', 'IN_PROGRESS'] },
          }),
      canManage
        ? OnboardingChecklistModel.countDocuments({ companyId, status: 'IN_PROGRESS' })
        : OnboardingChecklistModel.countDocuments({
            companyId,
            membershipId: auth.membership._id,
            status: 'IN_PROGRESS',
          }),
      canManage
        ? CompanyAssetModel.countDocuments({ companyId, status: 'ASSIGNED' })
        : CompanyAssetModel.countDocuments({
            companyId,
            assignedMembershipId: auth.membership._id,
          }),
      CompanyAssetModel.countDocuments({ companyId }),
      canManage
        ? PerformanceGoalModel.countDocuments({ companyId, status: { $in: ['NOT_STARTED', 'IN_PROGRESS'] } })
        : PerformanceGoalModel.countDocuments({
            companyId,
            membershipId: auth.membership._id,
            status: { $in: ['NOT_STARTED', 'IN_PROGRESS'] },
          }),
      PayrollRecordModel.countDocuments({ companyId, month: currentMonth }),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];
    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const roleById = new Map(roles.map((r) => [r._id.toString(), r]));
    const deptById = new Map(departments.map((d) => [d._id.toString(), d]));

    const directory = memberships
      .map((m) => {
        const u = userById.get(m.userId.toString());
        if (!u) return null;
        const serialized = serializeMembership(
          m,
          u,
          roleById.get(m.roleId.toString()) ?? null,
          m.departmentId ? (deptById.get(m.departmentId.toString()) ?? null) : null,
        );
        // Hide other employees' private salary/bank info for non-HRMS managers
        if (!canManage && serialized.id !== auth.membership._id.toString() && serialized.hrProfile) {
          return {
            ...serialized,
            hrProfile: {
              ...serialized.hrProfile,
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
            },
          };
        }
        return serialized;
      })
      .filter(Boolean);

    const clockedInToday = todayAttendance.filter((r) => Boolean(r.checkInAt && !r.checkOutAt)).length;
    const onBreakToday = todayAttendance.filter(
      (r) => Boolean(r.checkInAt && !r.checkOutAt) && (r.breaks ?? []).some((b) => !b.endedAt),
    ).length;
    const pendingRegularizations = todayAttendance.filter(
      (r) => r.regularization?.status === 'PENDING',
    ).length;

    const myLeaveBalances = computeLeaveBalances(myLeaves, hrmsSettings.leaveQuotas, currentYear);

    return NextResponse.json({
      canManageHrms: canManage,
      company: serializeCompany(auth.company),
      selfMembership: serializeMembership(auth.membership, auth.user, auth.role, auth.department),
      directory,
      departments: departments.map(serializeDepartment),
      roles: roles.map(serializeRole),
      rooms: rooms.map(serializeRoom),
      myLeaveBalances,
      overview: {
        headcount: directory.length,
        departmentsCount: departments.length,
        clockedInToday,
        onBreakToday,
        pendingLeavesCount,
        pendingExpensesCount,
        pendingRegularizations,
        openTicketsCount,
        activeChecklistsCount,
        assignedAssetsCount,
        totalAssetsCount,
        activeGoalsCount,
        currentMonth,
        currentMonthPayrollCount,
      },
    });
  } catch (err) {
    console.error('[GET /api/hrms/bootstrap]', err);
    return NextResponse.json({ error: 'Failed to load HRMS console' }, { status: 500 });
  }
}
