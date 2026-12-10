import { NextResponse } from 'next/server';
import { AttendanceRecordModel, CompanyModel, RoomModel, ShiftTemplateModel, connectDB } from '@vo/db';
import { resolveAuthClaims } from '@/lib/auth';
import {
  autoCloseStaleAttendanceRecords,
  formatDateInTimezone,
  getCompanyAttendanceSettings,
  recalculateAttendanceRecord,
} from '@/lib/attendance';
import { publishCompanyEvent } from '@/lib/redisClient';
import { getPresence } from '@/lib/realtimeState';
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

    const [company, livePresence, assignedShift] = await Promise.all([
      CompanyModel.findById(companyId),
      getPresence(companyId, membershipId),
      ShiftTemplateModel.findOne({ companyId, assignedMembershipIds: membershipId }).lean(),
    ]);
    if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 });

    const baseSettings = getCompanyAttendanceSettings(company);
    const settings = assignedShift
      ? {
          ...baseSettings,
          shiftStartTime: assignedShift.startTime,
          shiftEndTime: assignedShift.endTime,
          graceMinutes: assignedShift.graceMinutes,
          halfDayThresholdMinutes: assignedShift.halfDayThresholdMinutes,
          weekOffDays: assignedShift.weekOffDays,
        }
      : baseSettings;
    const now = new Date();
    const todayDate = formatDateInTimezone(now, settings.timezone);

    // Close any unclosed previous-day attendance record cleanly before today's clock-in
    await autoCloseStaleAttendanceRecords({
      companyId,
      settings,
      onlineMembershipIds: new Set([membershipId]),
      membershipId,
      now,
    });

    const [existing, currentRoom] = await Promise.all([
      AttendanceRecordModel.findOne({ companyId, membershipId, date: todayDate }),
      livePresence?.roomId
        ? RoomModel.findOne({ _id: livePresence.roomId, companyId })
        : Promise.resolve(null),
    ]);

    const currentlyOnBreak =
      livePresence?.status === 'ON_BREAK' ||
      currentRoom?.type === 'VERANDA' ||
      currentRoom?.type === 'CANTEEN';
    const breakReason =
      currentRoom?.type === 'VERANDA'
        ? ('VERANDA' as const)
        : currentRoom?.type === 'CANTEEN'
          ? ('CANTEEN' as const)
          : ('MANUAL_BREAK' as const);

    let record = existing;
    if (!record) {
      record = new AttendanceRecordModel({
        companyId,
        membershipId,
        date: todayDate,
        checkInAt: now,
        checkOutAt: null,
        lastSeenAt: now,
        workMinutes: 0,
        breakMinutes: 0,
        status: 'PRESENT',
        missedClockOut: false,
        autoClosedAt: null,
        breaks: currentlyOnBreak
          ? [{ startedAt: now, endedAt: null, reason: breakReason, durationMinutes: 0 }]
          : [],
        regularization: null,
      });
    } else if (!record.checkInAt) {
      record.checkInAt = now;
      record.checkOutAt = null;
      record.lastSeenAt = now;
      record.missedClockOut = false;
      record.autoClosedAt = null;
    } else if (record.checkOutAt) {
      // Same-day resume after earlier clock-out or auto-close: record gap as break so net work time stays accurate
      const prevCheckOut = record.checkOutAt;
      if (now.getTime() - prevCheckOut.getTime() >= 60_000) {
        record.breaks.push({
          startedAt: prevCheckOut,
          endedAt: now,
          reason: 'MANUAL_BREAK',
          durationMinutes: Math.round((now.getTime() - prevCheckOut.getTime()) / 60_000),
        });
      }
      record.checkOutAt = null;
      record.lastSeenAt = now;
      record.missedClockOut = false;
      record.autoClosedAt = null;
      if (currentlyOnBreak && !record.breaks.some((b) => !b.endedAt)) {
        record.breaks.push({
          startedAt: now,
          endedAt: null,
          reason: breakReason,
          durationMinutes: 0,
        });
      }
    } else {
      // Already clocked in today — idempotent refresh
      record.lastSeenAt = now;
    }

    recalculateAttendanceRecord(record, settings, now);
    await record.save();

    const dto = serializeAttendanceRecord(record, undefined, now);
    await Promise.all([
      publishCompanyEvent(companyId, {
        type: 'attendance:updated',
        payload: { record: dto },
      }),
      dispatchCompanyWebhook({
        integrations: company.settings.integrations,
        category: 'status',
        title: `${livePresence?.fullName ?? 'Employee'} clocked in`,
        message: `Status: ${dto.status} · Shift started at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      }),
    ]);

    return NextResponse.json({ ok: true, record: dto });
  } catch (err) {
    console.error('[POST /api/attendance/clock-in]', err);
    return NextResponse.json({ ok: false, error: 'Failed to clock in' }, { status: 500 });
  }
}
