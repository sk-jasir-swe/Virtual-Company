import { NextResponse } from 'next/server';
import { AttendanceRecordModel, CompanyModel, connectDB } from '@vo/db';
import { resolveAuthClaims } from '@/lib/auth';
import {
  formatDateInTimezone,
  getCompanyAttendanceSettings,
  recalculateAttendanceRecord,
} from '@/lib/attendance';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeAttendanceRecord } from '@/lib/serializers';
import { dispatchCompanyWebhook } from '@/lib/webhooks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { companyId, membershipId } = claims;
    await connectDB();

    const company = await CompanyModel.findById(companyId);
    if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 });

    const settings = getCompanyAttendanceSettings(company);
    const now = new Date();
    const todayDate = formatDateInTimezone(now, settings.timezone);

    // Prefer today's open record, or any currently open session
    let record = await AttendanceRecordModel.findOne({
      companyId,
      membershipId,
      date: todayDate,
    });

    if (!record || !record.checkInAt) {
      record = await AttendanceRecordModel.findOne({
        companyId,
        membershipId,
        checkInAt: { $ne: null },
        checkOutAt: null,
      }).sort({ date: -1 });
    }

    if (!record || !record.checkInAt) {
      return NextResponse.json(
        { ok: false, error: 'You are not clocked in today' },
        { status: 400 },
      );
    }

    if (!record.checkOutAt) {
      record.checkOutAt = now;
      record.lastSeenAt = now;
      record.missedClockOut = false;
      record.autoClosedAt = null;
      recalculateAttendanceRecord(record, settings, now);
      await record.save();
    }

    const dto = serializeAttendanceRecord(record, undefined, now);
    await Promise.all([
      publishCompanyEvent(companyId, {
        type: 'attendance:updated',
        payload: { record: dto },
      }),
      dispatchCompanyWebhook({
        integrations: company.settings.integrations,
        category: 'status',
        title: 'Employee clocked out',
        message: `Net work logged: ${Math.floor(dto.workMinutes / 60)}h ${dto.workMinutes % 60}m (${dto.status})`,
      }),
    ]);

    return NextResponse.json({ ok: true, record: dto });
  } catch (err) {
    console.error('[POST /api/attendance/clock-out]', err);
    return NextResponse.json({ ok: false, error: 'Failed to clock out' }, { status: 500 });
  }
}
