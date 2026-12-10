import { NextRequest, NextResponse } from 'next/server';
import {
  CompanyModel,
  DepartmentModel,
  MembershipModel,
  RoleModel,
  StandupEntryModel,
  UserModel,
  connectDB,
} from '@vo/db';
import { upsertStandupSchema } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { formatDateInTimezone, getCompanyAttendanceSettings } from '@/lib/attendance';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeStandupEntry } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await connectDB();
    const { companyId, membershipId } = claims;

    const company = await CompanyModel.findById(companyId);
    const settings = getCompanyAttendanceSettings(company);
    const todayDate = formatDateInTimezone(new Date(), settings.timezone);
    const dateParam = request.nextUrl.searchParams.get('date');
    const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayDate;

    const [entries, memberships, roles, departments] = await Promise.all([
      StandupEntryModel.find({ companyId, date }).sort({ updatedAt: -1 }),
      MembershipModel.find({ companyId, statusState: 'ACTIVE' }),
      RoleModel.find({ companyId }),
      DepartmentModel.find({ companyId }),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];

    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const roleById = new Map(roles.map((r) => [r._id.toString(), r]));
    const deptById = new Map(departments.map((d) => [d._id.toString(), d]));
    const memById = new Map(memberships.map((m) => [m._id.toString(), m]));

    const serialized = entries.map((e) => {
      const mem = memById.get(e.membershipId.toString());
      const usr = mem ? userById.get(mem.userId.toString()) : undefined;
      return serializeStandupEntry(
        e,
        mem && usr
          ? {
              fullName: usr.fullName,
              avatarUrl: usr.avatarUrl ?? null,
              jobTitle: mem.jobTitle,
              roleName: roleById.get(mem.roleId.toString())?.name ?? 'Member',
              departmentName: mem.departmentId
                ? (deptById.get(mem.departmentId.toString())?.name ?? null)
                : null,
            }
          : undefined,
      );
    });

    const mine = serialized.find((s) => s.membershipId === membershipId) ?? null;

    return NextResponse.json({ date, todayDate, mine, entries: serialized });
  } catch (err) {
    console.error('[GET /api/standups]', err);
    return NextResponse.json({ error: 'Failed to load standups' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = upsertStandupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid standup update' },
        { status: 400 },
      );
    }

    await connectDB();
    const { companyId, membershipId } = claims;
    const company = await CompanyModel.findById(companyId);
    const settings = getCompanyAttendanceSettings(company);
    const date = parsed.data.date ?? formatDateInTimezone(new Date(), settings.timezone);

    const setFields: Record<string, unknown> = {};
    if (parsed.data.planToday !== undefined) setFields.planToday = parsed.data.planToday;
    if (parsed.data.completedSummary !== undefined) {
      setFields.completedSummary = parsed.data.completedSummary;
    }
    if (parsed.data.blockers !== undefined) setFields.blockers = parsed.data.blockers;
    if (parsed.data.tasks !== undefined) setFields.tasks = parsed.data.tasks;

    const saved = await StandupEntryModel.findOneAndUpdate(
      { companyId, membershipId, date },
      { $set: setFields },
      { upsert: true, new: true },
    );

    const dto = serializeStandupEntry(saved);
    await publishCompanyEvent(companyId, {
      type: 'standup:updated',
      payload: { entry: dto },
    });

    return NextResponse.json({ ok: true, entry: dto });
  } catch (err) {
    console.error('[POST /api/standups]', err);
    return NextResponse.json({ error: 'Failed to save standup' }, { status: 500 });
  }
}
