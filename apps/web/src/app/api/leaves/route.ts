import { NextRequest, NextResponse } from 'next/server';
import { CompanyHolidayModel, CompanyModel, LeaveRequestModel, connectDB } from '@vo/db';
import { createLeaveRequestSchema } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { computeLeaveBalances } from '@/lib/hrms';
import { publishCompanyEvent } from '@/lib/redisClient';
import {
  resolveHrmsSettings,
  serializeCompanyHoliday,
  serializeLeaveRequest,
} from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function diffDaysInclusive(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.floor((e - s) / 86_400_000) + 1;
}

export async function GET() {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await connectDB();
    const { companyId, membershipId } = claims;

    const [leaves, holidays, company] = await Promise.all([
      LeaveRequestModel.find({ companyId, membershipId }).sort({ startDate: -1 }).limit(60),
      CompanyHolidayModel.find({ companyId }).sort({ date: 1 }),
      CompanyModel.findById(companyId),
    ]);

    const hrmsSettings = resolveHrmsSettings(company?.settings?.hrms);
    const currentYear = String(new Date().getFullYear());
    const balances = computeLeaveBalances(leaves, hrmsSettings.leaveQuotas, currentYear);

    return NextResponse.json({
      leaves: leaves.map((l) => serializeLeaveRequest(l)),
      holidays: holidays.map(serializeCompanyHoliday),
      balances,
      quotas: hrmsSettings.leaveQuotas,
    });
  } catch (err) {
    console.error('[GET /api/leaves]', err);
    return NextResponse.json({ error: 'Failed to load leaves' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = createLeaveRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid leave request' },
        { status: 400 },
      );
    }

    const { type, startDate, endDate, reason } = parsed.data;
    const daysCount = diffDaysInclusive(startDate, endDate);
    if (daysCount <= 0 || daysCount > 60) {
      return NextResponse.json(
        { error: 'End date must be on or after start date (max 60 days per request).' },
        { status: 400 },
      );
    }

    await connectDB();
    const { companyId, membershipId } = claims;

    const overlapping = await LeaveRequestModel.exists({
      companyId,
      membershipId,
      status: { $in: ['PENDING', 'APPROVED'] },
      startDate: { $lte: endDate },
      endDate: { $gte: startDate },
    });
    if (overlapping) {
      return NextResponse.json(
        { error: 'You already have a pending or approved leave overlapping these dates.' },
        { status: 409 },
      );
    }

    const created = await LeaveRequestModel.create({
      companyId,
      membershipId,
      type,
      startDate,
      endDate,
      daysCount,
      reason,
      status: 'PENDING',
    });

    await publishCompanyEvent(companyId, {
      type: 'attendance:updated',
      payload: { leaveId: created._id.toString() },
    });

    return NextResponse.json({ ok: true, leave: serializeLeaveRequest(created) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/leaves]', err);
    return NextResponse.json({ error: 'Failed to apply for leave' }, { status: 500 });
  }
}
