import { NextRequest, NextResponse } from 'next/server';
import { AttendanceRecordModel, CompanyModel, connectDB } from '@vo/db';
import { regularizeAttendanceSchema } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { formatDateInTimezone, getCompanyAttendanceSettings } from '@/lib/attendance';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeAttendanceRecord } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = regularizeAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid regularization request' },
        { status: 400 },
      );
    }

    const { companyId, membershipId } = claims;
    const { recordId, date, requestedCheckInAt, requestedCheckOutAt, reason } = parsed.data;

    if (!recordId && !date) {
      return NextResponse.json({ error: 'Either recordId or date is required' }, { status: 400 });
    }
    if (!requestedCheckInAt && !requestedCheckOutAt) {
      return NextResponse.json(
        { error: 'Please specify a corrected check-in or check-out time' },
        { status: 400 },
      );
    }

    await connectDB();

    const company = await CompanyModel.findById(companyId);
    if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 });

    const settings = getCompanyAttendanceSettings(company);
    const now = new Date();
    const todayDate = formatDateInTimezone(now, settings.timezone);

    let record = recordId
      ? await AttendanceRecordModel.findOne({ _id: recordId, companyId, membershipId })
      : await AttendanceRecordModel.findOne({ companyId, membershipId, date });

    if (!record) {
      if (!date || date > todayDate) {
        return NextResponse.json(
          { error: 'Cannot regularize a future date' },
          { status: 400 },
        );
      }
      record = new AttendanceRecordModel({
        companyId,
        membershipId,
        date,
        checkInAt: null,
        checkOutAt: null,
        lastSeenAt: null,
        workMinutes: 0,
        breakMinutes: 0,
        status: 'ABSENT',
        missedClockOut: false,
        autoClosedAt: null,
        breaks: [],
        regularization: null,
      });
    }

    const reqIn = requestedCheckInAt ? new Date(requestedCheckInAt) : record.checkInAt;
    const reqOut = requestedCheckOutAt ? new Date(requestedCheckOutAt) : record.checkOutAt;
    if (reqIn && reqOut && reqOut.getTime() < reqIn.getTime()) {
      return NextResponse.json(
        { error: 'Check-out time must be after check-in time' },
        { status: 400 },
      );
    }

    record.regularization = {
      status: 'PENDING',
      requestedCheckInAt: requestedCheckInAt ? new Date(requestedCheckInAt) : null,
      requestedCheckOutAt: requestedCheckOutAt ? new Date(requestedCheckOutAt) : null,
      reason,
      requestedAt: now,
      reviewedByMembershipId: null,
      reviewedByName: null,
      reviewedAt: null,
      reviewNote: null,
    };

    await record.save();

    const dto = serializeAttendanceRecord(record, undefined, now);
    await publishCompanyEvent(companyId, {
      type: 'attendance:updated',
      payload: { record: dto },
    });

    return NextResponse.json({ ok: true, record: dto });
  } catch (err) {
    console.error('[POST /api/attendance/regularize]', err);
    return NextResponse.json({ error: 'Failed to submit regularization' }, { status: 500 });
  }
}
