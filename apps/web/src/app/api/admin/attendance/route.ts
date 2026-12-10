import { NextRequest, NextResponse } from 'next/server';
import {
  AttendanceRecordModel,
  CompanyHolidayModel,
  DepartmentModel,
  LeaveRequestModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  UserModel,
} from '@vo/db';
import { hasWorkspacePermission } from '@vo/rbac';
import type { AttendanceRecordDTO, AttendanceStatus } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import {
  autoCloseStaleAttendanceRecords,
  formatDateInTimezone,
  getCompanyAttendanceSettings,
} from '@/lib/attendance';
import { getCompanyPresence } from '@/lib/realtimeState';
import { serializeAttendanceRecord } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function csvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatTimeInTz(iso: string | null, timeZone: string): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatHoursMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rbacCtx = {
      statusState: auth.membership.statusState,
      isSystemAdmin: auth.role.isSystemAdmin,
      workspacePermissions: auth.role.workspacePermissions,
    };
    const allowed =
      isHrmsManager(auth) ||
      hasWorkspacePermission(rbacCtx, 'viewLiveDashboard') ||
      hasWorkspacePermission(rbacCtx, 'manageEmployees');
    if (!allowed) {
      return NextResponse.json(
        { error: 'Missing required workspace permission: viewLiveDashboard or manageEmployees' },
        { status: 403 },
      );
    }

    const companyId = auth.company._id;
    const companyIdStr = companyId.toString();
    const settings = getCompanyAttendanceSettings(auth.company);
    const now = new Date();
    const todayDate = formatDateInTimezone(now, settings.timezone);

    const search = request.nextUrl.searchParams;
    const mode = search.get('mode') === 'monthly' ? 'monthly' : 'daily';
    const format = search.get('format');
    const dateParam = search.get('date');
    const monthParam = search.get('month');

    const selectedDate =
      dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayDate;
    const selectedMonth =
      monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : todayDate.slice(0, 7);

    // Fetch active directory & live presence in parallel
    const [memberships, roles, departments, rooms, livePresence] = await Promise.all([
      MembershipModel.find({ companyId, statusState: 'ACTIVE' }).sort({ joinedAt: 1 }),
      RoleModel.find({ companyId }),
      DepartmentModel.find({ companyId }),
      RoomModel.find({ companyId, isArchived: false }),
      getCompanyPresence(companyIdStr),
    ]);

    const onlineMembershipIds = new Set(
      livePresence.filter((p) => p.online).map((p) => p.membershipId),
    );

    // Auto-close any stale offline sessions before reporting live/monthly sheets
    await autoCloseStaleAttendanceRecords({
      companyId: companyIdStr,
      settings,
      onlineMembershipIds,
      now,
    });

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];

    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const roleById = new Map(roles.map((r) => [r._id.toString(), r]));
    const deptById = new Map(departments.map((d) => [d._id.toString(), d]));
    const roomById = new Map(rooms.map((r) => [r._id.toString(), r]));
    const presenceByMemberId = new Map(livePresence.map((p) => [p.membershipId, p]));

    const buildMemberMeta = (mid: string): AttendanceRecordDTO['member'] | undefined => {
      const m = memberships.find((x) => x._id.toString() === mid);
      if (!m) return undefined;
      const u = userById.get(m.userId.toString());
      if (!u) return undefined;
      return {
        fullName: u.fullName,
        email: u.email,
        avatarUrl: u.avatarUrl ?? null,
        jobTitle: m.jobTitle,
        roleName: roleById.get(m.roleId.toString())?.name ?? 'Member',
        departmentName: m.departmentId
          ? (deptById.get(m.departmentId.toString())?.name ?? null)
          : null,
      };
    };

    if (mode === 'monthly') {
      const monthStart = `${selectedMonth}-01`;
      const monthEnd = `${selectedMonth}-31`;
      const records = await AttendanceRecordModel.find({
        companyId,
        date: { $gte: monthStart, $lte: monthEnd },
      }).sort({ date: 1 });

      const recordsByMemberId = new Map<string, AttendanceRecordDTO[]>();
      const allSerialized: AttendanceRecordDTO[] = [];

      for (const doc of records) {
        const mid = doc.membershipId.toString();
        const dto = serializeAttendanceRecord(doc, buildMemberMeta(mid), now);
        allSerialized.push(dto);
        const arr = recordsByMemberId.get(mid) ?? [];
        arr.push(dto);
        recordsByMemberId.set(mid, arr);
      }

      const summary = memberships
        .map((m) => {
          const mid = m._id.toString();
          const meta = buildMemberMeta(mid);
          if (!meta) return null;
          const list = recordsByMemberId.get(mid) ?? [];
          let presentDays = 0;
          let lateDays = 0;
          let halfDays = 0;
          let absentDays = 0;
          let missedClockOuts = 0;
          let totalWorkMinutes = 0;
          let totalBreakMinutes = 0;

          for (const rec of list) {
            if (rec.status === 'PRESENT') presentDays += 1;
            else if (rec.status === 'LATE') lateDays += 1;
            else if (rec.status === 'HALF_DAY') halfDays += 1;
            else absentDays += 1;

            if (rec.missedClockOut) missedClockOuts += 1;
            totalWorkMinutes += rec.workMinutes;
            totalBreakMinutes += rec.breakMinutes;
          }

          return {
            membershipId: mid,
            ...meta,
            daysLogged: list.filter((r) => Boolean(r.checkInAt)).length,
            presentDays,
            lateDays,
            halfDays,
            absentDays,
            missedClockOuts,
            totalWorkMinutes,
            totalBreakMinutes,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      if (format === 'csv') {
        const header = [
          'Date',
          'Employee Name',
          'Email',
          'Department',
          'Role',
          'Status',
          'Check In',
          'Check Out',
          'Break (mins)',
          'Net Work (mins)',
          'Net Work (hrs)',
          'Missed Clock-Out',
          'Regularization',
        ];
        const lines = [header.map(csvCell).join(',')];

        for (const rec of allSerialized) {
          lines.push(
            [
              rec.date,
              rec.member?.fullName ?? '',
              rec.member?.email ?? '',
              rec.member?.departmentName ?? '',
              rec.member?.roleName ?? '',
              rec.status,
              formatTimeInTz(rec.checkInAt, settings.timezone),
              formatTimeInTz(rec.checkOutAt, settings.timezone),
              rec.breakMinutes,
              rec.workMinutes,
              formatHoursMinutes(rec.workMinutes),
              rec.missedClockOut ? 'YES' : 'NO',
              rec.regularization ? rec.regularization.status : '',
            ]
              .map(csvCell)
              .join(','),
          );
        }

        // Blank separator + Monthly Summary Totals section
        lines.push('');
        lines.push(
          [
            'MONTHLY SUMMARY',
            'Employee Name',
            'Email',
            'Department',
            'Days Logged',
            'Present',
            'Late',
            'Half Day',
            'Missed Clock-Outs',
            'Total Break (mins)',
            'Total Work (mins)',
            'Total Work (hrs)',
          ]
            .map(csvCell)
            .join(','),
        );
        for (const row of summary) {
          lines.push(
            [
              selectedMonth,
              row.fullName,
              row.email,
              row.departmentName ?? '',
              row.daysLogged,
              row.presentDays,
              row.lateDays,
              row.halfDays,
              row.missedClockOuts,
              row.totalBreakMinutes,
              row.totalWorkMinutes,
              formatHoursMinutes(row.totalWorkMinutes),
            ]
              .map(csvCell)
              .join(','),
          );
        }

        const csvBody = `\uFEFF${lines.join('\r\n')}\r\n`;
        return new Response(csvBody, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="attendance-${selectedMonth}.csv"`,
            'Cache-Control': 'no-store',
          },
        });
      }

      return NextResponse.json({
        mode: 'monthly',
        month: selectedMonth,
        settings,
        summary,
        records: allSerialized,
      });
    }

    // DAILY LIVE SHEET (integrated with Approved Leaves, Company Holidays & Week-Offs)
    const [dayDocs, pendingRegDocs, approvedDayLeaves, dayHoliday] = await Promise.all([
      AttendanceRecordModel.find({ companyId, date: selectedDate }),
      AttendanceRecordModel.find({
        companyId,
        'regularization.status': 'PENDING',
      })
        .sort({ date: -1 })
        .limit(50),
      LeaveRequestModel.find({
        companyId,
        status: 'APPROVED',
        startDate: { $lte: selectedDate },
        endDate: { $gte: selectedDate },
      }),
      CompanyHolidayModel.findOne({ companyId, date: selectedDate }),
    ]);

    const dayDocByMemberId = new Map(dayDocs.map((d) => [d.membershipId.toString(), d]));
    const leaveByMemberId = new Map(approvedDayLeaves.map((l) => [l.membershipId.toString(), l]));

    const weekOffDays = settings.weekOffDays ?? [0, 6];
    const selectedDayOfWeek = new Date(`${selectedDate}T12:00:00Z`).getUTCDay();
    const isWeekOff = weekOffDays.includes(selectedDayOfWeek);

    const counts = {
      totalEmployees: 0,
      present: 0,
      late: 0,
      halfDay: 0,
      onLeave: 0,
      holiday: 0,
      weekOff: 0,
      absent: 0,
      onBreak: 0,
      clockedInNow: 0,
      missedClockOut: 0,
      pendingRegularizations: pendingRegDocs.length,
    };

    const dailyRows = memberships
      .map((m) => {
        const mid = m._id.toString();
        const meta = buildMemberMeta(mid);
        if (!meta) return null;

        counts.totalEmployees += 1;
        const doc = dayDocByMemberId.get(mid);
        const record = doc ? serializeAttendanceRecord(doc, meta, now) : null;
        const approvedLeave = leaveByMemberId.get(mid) ?? null;
        const pres = presenceByMemberId.get(mid) ?? null;
        const currentRoomName =
          pres?.online && pres.roomId ? (roomById.get(pres.roomId)?.name ?? null) : null;

        let effectiveStatus: AttendanceStatus;
        if (record && record.checkInAt) {
          effectiveStatus = record.status;
        } else if (approvedLeave) {
          effectiveStatus = 'ON_LEAVE';
        } else if (dayHoliday && !dayHoliday.isOptional) {
          effectiveStatus = 'HOLIDAY';
        } else if (isWeekOff) {
          effectiveStatus = 'WEEK_OFF';
        } else {
          effectiveStatus = 'ABSENT';
        }

        if (effectiveStatus === 'PRESENT') counts.present += 1;
        else if (effectiveStatus === 'LATE') counts.late += 1;
        else if (effectiveStatus === 'HALF_DAY') counts.halfDay += 1;
        else if (effectiveStatus === 'ON_LEAVE') counts.onLeave += 1;
        else if (effectiveStatus === 'HOLIDAY') counts.holiday += 1;
        else if (effectiveStatus === 'WEEK_OFF') counts.weekOff += 1;
        else counts.absent += 1;

        const isOnBreakNow = Boolean(
          record?.isOnBreak || (selectedDate === todayDate && pres?.online && pres.status === 'ON_BREAK'),
        );
        if (isOnBreakNow) counts.onBreak += 1;
        if (record?.isClockedIn) counts.clockedInNow += 1;
        if (record?.missedClockOut) counts.missedClockOut += 1;

        return {
          membershipId: mid,
          member: meta,
          record,
          effectiveStatus,
          leaveType: approvedLeave?.type ?? null,
          holidayName: dayHoliday?.name ?? null,
          liveOnline: Boolean(pres?.online),
          liveStatus: pres?.online ? pres.status : 'OFFLINE',
          liveRoomName: currentRoomName,
          isOnBreakNow,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const pendingRegularizations = pendingRegDocs.map((doc) =>
      serializeAttendanceRecord(doc, buildMemberMeta(doc.membershipId.toString()), now),
    );

    return NextResponse.json({
      mode: 'daily',
      date: selectedDate,
      todayDate,
      holidayName: dayHoliday?.name ?? null,
      isWeekOff,
      settings,
      counts,
      rows: dailyRows,
      pendingRegularizations,
    });
  } catch (err) {
    console.error('[GET /api/admin/attendance]', err);
    return NextResponse.json({ error: 'Failed to load attendance sheet' }, { status: 500 });
  }
}
