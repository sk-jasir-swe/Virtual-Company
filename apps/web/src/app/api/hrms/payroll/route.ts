import { NextRequest, NextResponse } from 'next/server';
import {
  AttendanceRecordModel,
  AuditLogModel,
  DepartmentModel,
  LeaveRequestModel,
  MembershipModel,
  PayrollRecordModel,
  RoleModel,
  UserModel,
} from '@vo/db';
import { generatePayrollSchema, updatePayrollRecordSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import {
  resolveEmployeeHrProfile,
  resolveHrmsSettings,
  serializePayrollRecord,
} from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function recomputePayrollTotals(doc: {
  basicPay: number;
  hraPay: number;
  specialAllowance: number;
  bonus: number;
  pfDeduction: number;
  taxDeduction: number;
  otherDeductions: number;
  lopDeduction: number;
}) {
  const grossPay = Math.round(
    doc.basicPay + doc.hraPay + doc.specialAllowance + doc.bonus,
  );
  const totalDeductions = Math.round(
    doc.pfDeduction + doc.taxDeduction + doc.otherDeductions + doc.lopDeduction,
  );
  const netPay = Math.max(0, grossPay - totalDeductions);
  return { grossPay, totalDeductions, netPay };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const companyId = auth.company._id;
    const canManage = isHrmsManager(auth);
    const monthParam = request.nextUrl.searchParams.get('month');
    const month =
      monthParam && /^\d{4}-\d{2}$/.test(monthParam)
        ? monthParam
        : new Date().toISOString().slice(0, 7);

    const query: Record<string, unknown> = { companyId };
    if (canManage) {
      query.month = month;
    } else {
      query.membershipId = auth.membership._id;
      if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
        query.month = month;
      }
    }

    const [records, memberships, roles, departments] = await Promise.all([
      PayrollRecordModel.find(query).sort({ month: -1, createdAt: -1 }).limit(200),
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

    const serialized = records.map((r) => {
      const mem = memById.get(r.membershipId.toString());
      const u = mem ? userById.get(mem.userId.toString()) : undefined;
      const hr = resolveEmployeeHrProfile(mem?.hrProfile);
      return serializePayrollRecord(
        r,
        mem && u
          ? {
              fullName: u.fullName,
              email: u.email,
              jobTitle: mem.jobTitle,
              roleName: roleById.get(mem.roleId.toString())?.name ?? 'Member',
              departmentName: mem.departmentId
                ? (deptById.get(mem.departmentId.toString())?.name ?? null)
                : null,
              employeeCode: hr.employeeCode,
              bankAccountMasked: hr.salaryStructure.bankAccountMasked,
              panMasked: hr.salaryStructure.panMasked,
            }
          : undefined,
      );
    });

    return NextResponse.json({ month, records: serialized });
  } catch (err) {
    console.error('[GET /api/hrms/payroll]', err);
    return NextResponse.json({ error: 'Failed to load payroll records' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = generatePayrollSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid payroll month' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const { month } = parsed.data;
    const hrmsSettings = resolveHrmsSettings(auth.company.settings.hrms);
    const workingDays = Math.max(15, hrmsSettings.workingDaysPerMonth || 22);

    const startPrefix = `${month}-01`;
    const endPrefix = `${month}-31`;

    const [memberships, attRecords, unpaidLeaves, existingPayrolls] = await Promise.all([
      MembershipModel.find({ companyId, statusState: 'ACTIVE' }),
      AttendanceRecordModel.find({
        companyId,
        date: { $gte: startPrefix, $lte: endPrefix },
      }),
      LeaveRequestModel.find({
        companyId,
        type: 'UNPAID',
        status: 'APPROVED',
        startDate: { $lte: endPrefix },
        endDate: { $gte: startPrefix },
      }),
      PayrollRecordModel.find({ companyId, month }),
    ]);

    const existingByMember = new Map(existingPayrolls.map((p) => [p.membershipId.toString(), p]));
    const attByMember = new Map<string, typeof attRecords>();
    for (const r of attRecords) {
      const k = r.membershipId.toString();
      const arr = attByMember.get(k) ?? [];
      arr.push(r);
      attByMember.set(k, arr);
    }

    const unpaidByMember = new Map<string, number>();
    for (const lv of unpaidLeaves) {
      const k = lv.membershipId.toString();
      unpaidByMember.set(k, (unpaidByMember.get(k) ?? 0) + lv.daysCount);
    }

    let generatedCount = 0;
    let skippedPaidCount = 0;

    for (const mem of memberships) {
      const mid = mem._id.toString();
      const existing = existingByMember.get(mid);
      if (existing && existing.status === 'PAID') {
        skippedPaidCount += 1;
        continue;
      }

      const hr = resolveEmployeeHrProfile(mem.hrProfile);
      const sal = hr.salaryStructure;
      const memberAtt = attByMember.get(mid) ?? [];

      const presentDays = memberAtt.filter(
        (a) => a.status === 'PRESENT' || a.status === 'LATE',
      ).length;
      const halfDays = memberAtt.filter((a) => a.status === 'HALF_DAY').length;
      const absentDays = memberAtt.filter((a) => a.status === 'ABSENT').length;
      const unpaidLeaveDays = unpaidByMember.get(mid) ?? 0;

      const fixedGross = sal.basicMonthly + sal.hraMonthly + sal.specialAllowanceMonthly;
      const lopDays = Number((unpaidLeaveDays + halfDays * 0.5).toFixed(1));
      const perDayRate = workingDays > 0 ? fixedGross / workingDays : 0;
      const lopDeduction = Math.round(perDayRate * lopDays);

      const pfDeduction =
        sal.pfDeductionMonthly > 0
          ? sal.pfDeductionMonthly
          : Math.round((sal.basicMonthly * hrmsSettings.defaultPfPercent) / 100);
      const taxDeduction =
        sal.taxDeductionMonthly > 0
          ? sal.taxDeductionMonthly
          : fixedGross > 0
            ? hrmsSettings.defaultProfessionalTax
            : 0;
      const bonus = existing?.bonus ?? 0;
      const otherDeductions = existing?.otherDeductions ?? sal.otherDeductionsMonthly;

      const totals = recomputePayrollTotals({
        basicPay: sal.basicMonthly,
        hraPay: sal.hraMonthly,
        specialAllowance: sal.specialAllowanceMonthly,
        bonus,
        pfDeduction,
        taxDeduction,
        otherDeductions,
        lopDeduction,
      });

      await PayrollRecordModel.findOneAndUpdate(
        { companyId, membershipId: mem._id, month },
        {
          $set: {
            currency: hrmsSettings.currency,
            basicPay: sal.basicMonthly,
            hraPay: sal.hraMonthly,
            specialAllowance: sal.specialAllowanceMonthly,
            bonus,
            pfDeduction,
            taxDeduction,
            otherDeductions,
            lopDays,
            lopDeduction,
            ...totals,
            presentDays,
            halfDays,
            unpaidLeaveDays,
            absentDays,
            workingDays,
            status: existing?.status ?? 'DRAFT',
          },
        },
        { upsert: true, new: true },
      );
      generatedCount += 1;
    }

    await AuditLogModel.create({
      companyId,
      actorMembershipId: auth.membership._id,
      action: 'PAYROLL_RUN_GENERATED',
      targetType: 'PayrollRecord',
      targetId: month,
      metadata: { month, generatedCount, skippedPaidCount },
    });

    return NextResponse.json({ ok: true, month, generatedCount, skippedPaidCount });
  } catch (err) {
    console.error('[POST /api/hrms/payroll]', err);
    return NextResponse.json({ error: 'Failed to generate monthly payroll' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = updatePayrollRecordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid payroll update' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const record = await PayrollRecordModel.findOne({ _id: parsed.data.id, companyId });
    if (!record) return NextResponse.json({ error: 'Payroll record not found' }, { status: 404 });

    if (parsed.data.bonus !== undefined) record.bonus = parsed.data.bonus;
    if (parsed.data.otherDeductions !== undefined) {
      record.otherDeductions = parsed.data.otherDeductions;
    }
    if (parsed.data.notes !== undefined) record.notes = parsed.data.notes;
    if (parsed.data.status !== undefined) {
      record.status = parsed.data.status;
      if (parsed.data.status === 'PAID' && !record.paidAt) {
        record.paidAt = new Date();
      }
    }

    const totals = recomputePayrollTotals(record);
    record.grossPay = totals.grossPay;
    record.totalDeductions = totals.totalDeductions;
    record.netPay = totals.netPay;
    await record.save();

    await AuditLogModel.create({
      companyId,
      actorMembershipId: auth.membership._id,
      action: 'PAYROLL_RECORD_UPDATED',
      targetType: 'PayrollRecord',
      targetId: record._id.toString(),
      metadata: { month: record.month, status: record.status, netPay: record.netPay },
    });

    return NextResponse.json({ ok: true, record: serializePayrollRecord(record) });
  } catch (err) {
    console.error('[PATCH /api/hrms/payroll]', err);
    return NextResponse.json({ error: 'Failed to update payroll record' }, { status: 500 });
  }
}
