import { NextRequest, NextResponse } from 'next/server';
import { AttendanceRecordModel, AuditLogModel } from '@vo/db';
import { reviewRegularizationSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import {
  getCompanyAttendanceSettings,
  recalculateAttendanceRecord,
} from '@/lib/attendance';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeAttendanceRecord } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO role required' }, { status: 403 });
    }

    const parsed = reviewRegularizationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid review payload' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const { recordId, decision, reviewNote } = parsed.data;

    const record = await AttendanceRecordModel.findOne({ _id: recordId, companyId });
    if (!record || !record.regularization) {
      return NextResponse.json({ error: 'Regularization request not found' }, { status: 404 });
    }
    if (record.regularization.status !== 'PENDING') {
      return NextResponse.json(
        { error: 'This regularization request was already reviewed' },
        { status: 409 },
      );
    }

    const now = new Date();
    const settings = getCompanyAttendanceSettings(auth.company);

    if (decision === 'APPROVE') {
      if (record.regularization.requestedCheckInAt) {
        record.checkInAt = record.regularization.requestedCheckInAt;
      }
      if (record.regularization.requestedCheckOutAt) {
        record.checkOutAt = record.regularization.requestedCheckOutAt;
        record.lastSeenAt = record.regularization.requestedCheckOutAt;
      }
      record.missedClockOut = false;
      record.autoClosedAt = null;
      record.regularization.status = 'APPROVED';
      recalculateAttendanceRecord(record, settings, now);
    } else {
      record.regularization.status = 'REJECTED';
    }

    record.regularization.reviewedByMembershipId = auth.membership._id;
    record.regularization.reviewedByName = auth.user.fullName;
    record.regularization.reviewedAt = now;
    record.regularization.reviewNote = reviewNote || null;

    await record.save();

    const dto = serializeAttendanceRecord(record, undefined, now);

    await Promise.all([
      AuditLogModel.create({
        companyId,
        actorMembershipId: auth.membership._id,
        action:
          decision === 'APPROVE'
            ? 'ATTENDANCE_REGULARIZATION_APPROVED'
            : 'ATTENDANCE_REGULARIZATION_REJECTED',
        targetType: 'AttendanceRecord',
        targetId: record._id.toString(),
        metadata: { date: record.date, reviewNote },
      }),
      publishCompanyEvent(companyId.toString(), {
        type: 'attendance:updated',
        payload: { record: dto },
      }),
    ]);

    return NextResponse.json({ ok: true, record: dto });
  } catch (err) {
    console.error('[PATCH /api/admin/attendance/regularize]', err);
    return NextResponse.json({ error: 'Failed to review regularization' }, { status: 500 });
  }
}
