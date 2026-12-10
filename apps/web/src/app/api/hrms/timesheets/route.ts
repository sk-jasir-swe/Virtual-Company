import { NextRequest, NextResponse } from 'next/server';
import {
  DepartmentModel,
  MembershipModel,
  TimesheetEntryModel,
  UserModel,
  type TimesheetEntryDoc,
} from '@vo/db';
import { timesheetEntrySchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { serializeTimesheetEntry } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const companyId = auth.company._id;
    const canManage = isHrmsManager(auth);
    const month = request.nextUrl.searchParams.get('month'); // YYYY-MM

    const filter: Record<string, unknown> = { companyId };
    if (!canManage) {
      filter.membershipId = auth.membership._id;
    }
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      filter.date = { $regex: `^${month}-` };
    }

    const [entries, memberships, departments] = await Promise.all([
      TimesheetEntryModel.find(filter).sort({ date: -1, createdAt: -1 }).limit(300).lean(),
      MembershipModel.find({ companyId }).select('userId jobTitle departmentId').lean(),
      DepartmentModel.find({ companyId }).select('name').lean(),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users =
      userIds.length > 0
        ? await UserModel.find({ _id: { $in: userIds } }).select('fullName').lean()
        : [];
    const userById = new Map(users.map((u) => [u._id.toString(), u.fullName]));
    const deptById = new Map(departments.map((d) => [d._id.toString(), d.name]));
    const memberById = new Map(
      memberships.map((m) => [
        m._id.toString(),
        {
          name: userById.get(m.userId.toString()) ?? 'Employee',
          jobTitle: m.jobTitle ?? '',
          deptName: m.departmentId ? (deptById.get(m.departmentId.toString()) ?? null) : null,
        },
      ]),
    );

    return NextResponse.json({
      entries: entries.map((e) => {
        const info = memberById.get(e.membershipId.toString());
        return serializeTimesheetEntry(
          e as unknown as TimesheetEntryDoc,
          info?.name ?? 'Employee',
          info?.jobTitle ?? '',
          info?.deptName ?? null,
        );
      }),
    });
  } catch (err) {
    console.error('[GET /api/hrms/timesheets]', err);
    return NextResponse.json({ error: 'Failed to load timesheets' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = timesheetEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid timesheet entry' },
        { status: 400 },
      );
    }

    const created = await TimesheetEntryModel.create({
      companyId: auth.company._id,
      membershipId: auth.membership._id,
      date: parsed.data.date,
      projectName: parsed.data.projectName,
      taskSummary: parsed.data.taskSummary,
      hours: parsed.data.hours,
      billable: parsed.data.billable,
      status: 'SUBMITTED',
      reviewedByName: null,
    });

    return NextResponse.json(
      {
        entry: serializeTimesheetEntry(
          created,
          auth.user.fullName,
          auth.membership.jobTitle,
          auth.department?.name ?? null,
        ),
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/hrms/timesheets]', err);
    return NextResponse.json({ error: 'Failed to log timesheet entry' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO role required' }, { status: 403 });
    }

    const id = typeof body?.id === 'string' ? body.id : '';
    const status = body?.status;
    if (!id || (status !== 'APPROVED' && status !== 'REJECTED')) {
      return NextResponse.json({ error: 'Valid id and status required' }, { status: 400 });
    }

    const updated = await TimesheetEntryModel.findOneAndUpdate(
      { _id: id, companyId: auth.company._id },
      { $set: { status, reviewedByName: auth.user.fullName } },
      { new: true },
    );
    if (!updated) return NextResponse.json({ error: 'Timesheet entry not found' }, { status: 404 });

    return NextResponse.json({ ok: true, id: updated._id.toString(), status: updated.status });
  } catch (err) {
    console.error('[PATCH /api/hrms/timesheets]', err);
    return NextResponse.json({ error: 'Failed to update timesheet' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const id = request.nextUrl.searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Timesheet entry id required' }, { status: 400 });

    const filter: Record<string, unknown> = { _id: id, companyId: auth.company._id };
    if (!isHrmsManager(auth)) {
      filter.membershipId = auth.membership._id;
    }

    await TimesheetEntryModel.deleteOne(filter);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/hrms/timesheets]', err);
    return NextResponse.json({ error: 'Failed to delete timesheet entry' }, { status: 500 });
  }
}
