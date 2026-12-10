import { NextRequest, NextResponse } from 'next/server';
import { AttendanceRecordModel, CompanyModel, connectDB } from '@vo/db';
import { takeBreakSchema, type PresenceStateDTO } from '@vo/shared';
import {
  formatDateInTimezone,
  getCompanyAttendanceSettings,
  recalculateAttendanceRecord,
} from '@/lib/attendance';
import { resolveAuthClaims } from '@/lib/auth';
import { getPresence, upsertPresenceAndPublish } from '@/lib/realtimeState';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeAttendanceRecord } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Dedicated Employee "Take a Break" / "Resume Work" endpoint.
 * Enforces HRMS Break Time Configuration:
 * - minBreakMinutes (minimum break length before ending)
 * - maxBreakMinutes (single break ceiling warning)
 * - maxDailyBreakMinutes (daily total break allowance)
 * - maxBreaksPerDay (maximum breaks per shift)
 */
export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = takeBreakSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid break request' },
        { status: 400 },
      );
    }

    await connectDB();
    const { companyId, membershipId } = claims;
    const now = new Date();

    const company = await CompanyModel.findById(companyId);
    if (!company) return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });

    const settings = getCompanyAttendanceSettings(company);
    const minBreakMinutes = settings.minBreakMinutes ?? 5;
    const maxBreakMinutes = settings.maxBreakMinutes ?? 30;
    const maxDailyBreakMinutes = settings.maxDailyBreakMinutes ?? 60;
    const maxBreaksPerDay = settings.maxBreaksPerDay ?? 4;

    const todayStr = formatDateInTimezone(now, settings.timezone);
    const record = await AttendanceRecordModel.findOne({
      companyId,
      membershipId,
      date: todayStr,
    });

    if (!record || !record.checkInAt || record.checkOutAt) {
      return NextResponse.json(
        { ok: false, error: 'Please Clock In first before taking a break.' },
        { status: 400 },
      );
    }

    const openBreak = record.breaks.find((b) => !b.endedAt);

    if (parsed.data.action === 'START') {
      if (openBreak) {
        const dto = serializeAttendanceRecord(record, undefined, now);
        return NextResponse.json({ ok: true, record: dto, settings });
      }

      if (record.breaks.length >= maxBreaksPerDay) {
        return NextResponse.json(
          {
            ok: false,
            code: 'MAX_BREAKS_REACHED',
            error: `Daily break limit reached (max ${maxBreaksPerDay} breaks per shift).`,
            settings,
          },
          { status: 400 },
        );
      }

      recalculateAttendanceRecord(record, settings, now);
      if (record.breakMinutes >= maxDailyBreakMinutes) {
        return NextResponse.json(
          {
            ok: false,
            code: 'MAX_DAILY_BREAK_REACHED',
            error: `Daily break allowance reached (${record.breakMinutes}m / ${maxDailyBreakMinutes}m max).`,
            settings,
          },
          { status: 400 },
        );
      }

      const label = (parsed.data.label ?? 'Break').trim() || 'Break';
      record.breaks.push({
        startedAt: now,
        endedAt: null,
        reason: 'MANUAL_BREAK',
        label,
        durationMinutes: 0,
      });
      record.lastSeenAt = now;
      recalculateAttendanceRecord(record, settings, now);
      await record.save();

      const dto = serializeAttendanceRecord(record, undefined, now);
      const currentPresence = await getPresence(companyId, membershipId);
      const jobs: Promise<unknown>[] = [
        publishCompanyEvent(companyId, {
          type: 'attendance:updated',
          payload: { record: dto },
        }),
      ];
      if (currentPresence) {
        const nextPresence: PresenceStateDTO = {
          ...currentPresence,
          status: 'ON_BREAK',
          manualStatus: true,
          statusMessage: `On ${label}`,
        };
        jobs.push(upsertPresenceAndPublish(companyId, nextPresence));
      }
      await Promise.all(jobs);

      return NextResponse.json({ ok: true, record: dto, settings });
    }

    // action === 'END'
    if (!openBreak) {
      const dto = serializeAttendanceRecord(record, undefined, now);
      return NextResponse.json({ ok: true, record: dto, settings });
    }

    const elapsedSeconds = Math.max(
      0,
      Math.floor((now.getTime() - openBreak.startedAt.getTime()) / 1000),
    );
    const minSeconds = minBreakMinutes * 60;

    if (minSeconds > 0 && elapsedSeconds < minSeconds && !parsed.data.forceEnd) {
      const remainingSeconds = minSeconds - elapsedSeconds;
      const remM = Math.floor(remainingSeconds / 60);
      const remS = remainingSeconds % 60;
      return NextResponse.json(
        {
          ok: false,
          code: 'MIN_BREAK_NOT_MET',
          minBreakMinutes,
          remainingSeconds,
          error: `Minimum break is ${minBreakMinutes} min (${remM}m ${remS}s remaining).`,
          settings,
        },
        { status: 400 },
      );
    }

    openBreak.endedAt = now;
    const durMin = Math.max(1, Math.round((now.getTime() - openBreak.startedAt.getTime()) / 60_000));
    openBreak.durationMinutes = durMin;
    record.lastSeenAt = now;
    recalculateAttendanceRecord(record, settings, now);
    await record.save();

    const exceededSingleMax = durMin > maxBreakMinutes;
    const dto = serializeAttendanceRecord(record, undefined, now);

    const currentPresence = await getPresence(companyId, membershipId);
    const jobs: Promise<unknown>[] = [
      publishCompanyEvent(companyId, {
        type: 'attendance:updated',
        payload: { record: dto },
      }),
    ];
    if (currentPresence) {
      const nextPresence: PresenceStateDTO = {
        ...currentPresence,
        status: 'WORKING',
        manualStatus: false,
        statusMessage: currentPresence.statusMessage?.startsWith('On ') ? '' : currentPresence.statusMessage,
      };
      jobs.push(upsertPresenceAndPublish(companyId, nextPresence));
    }
    await Promise.all(jobs);

    return NextResponse.json({
      ok: true,
      record: dto,
      settings,
      exceededSingleMax,
      breakDurationMinutes: durMin,
    });
  } catch (err) {
    console.error('[POST /api/attendance/break]', err);
    return NextResponse.json({ ok: false, error: 'Failed to update break status' }, { status: 500 });
  }
}
