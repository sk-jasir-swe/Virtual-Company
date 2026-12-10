import {
  AttendanceRecordModel,
  CompanyModel,
  connectDB,
  type AttendanceRecordDoc,
  type CompanyDoc,
} from '@vo/db';
import type {
  AttendanceBreakReason,
  AttendanceRecordDTO,
  AttendanceSettings,
} from '@vo/shared';
import { getRedisClient, publishCompanyEvent } from './redisClient';
import { resolveAttendanceSettings, serializeAttendanceRecord } from './serializers';

const LAST_SEEN_THROTTLE_SECONDS = 90;

export function getCompanyAttendanceSettings(company?: CompanyDoc | null): AttendanceSettings {
  return resolveAttendanceSettings(company?.settings?.attendance);
}

/**
 * Formats a Date into YYYY-MM-DD in the company's configured attendance timezone.
 */
export function formatDateInTimezone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Returns minutes elapsed since 00:00 (0..1439) in the company's configured timezone.
 */
export function getMinutesOfDayInTimezone(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return hour * 60 + minute;
  } catch {
    return date.getUTCHours() * 60 + date.getUTCMinutes();
  }
}

export function parseHHMM(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 10 * 60;
  return h * 60 + m;
}

/**
 * Recomputes breakMinutes, net workMinutes, and status (PRESENT / LATE / HALF_DAY / ABSENT)
 * cleanly in-place on an AttendanceRecord document.
 */
export function recalculateAttendanceRecord(
  doc: AttendanceRecordDoc,
  settings: AttendanceSettings,
  now = new Date(),
): void {
  if (!doc.checkInAt) {
    doc.breakMinutes = 0;
    doc.workMinutes = 0;
    doc.status = 'ABSENT';
    return;
  }

  const effectiveEnd = doc.checkOutAt ?? now;
  const checkInMs = doc.checkInAt.getTime();
  const effectiveEndMs = Math.max(checkInMs, effectiveEnd.getTime());

  let totalBreakMs = 0;
  for (const b of doc.breaks ?? []) {
    const startMs = Math.max(checkInMs, b.startedAt.getTime());
    if (doc.checkOutAt && !b.endedAt) {
      b.endedAt = new Date(Math.max(startMs, effectiveEndMs));
    }
    const endMs = b.endedAt
      ? Math.min(effectiveEndMs, Math.max(startMs, b.endedAt.getTime()))
      : Math.max(startMs, effectiveEndMs);
    const durMs = Math.max(0, endMs - startMs);
    b.durationMinutes = Math.round(durMs / 60_000);
    totalBreakMs += durMs;
  }

  const breakMinutes = Math.round(totalBreakMs / 60_000);
  const grossMinutes = Math.round((effectiveEndMs - checkInMs) / 60_000);
  const workMinutes = Math.max(0, grossMinutes - breakMinutes);

  doc.breakMinutes = breakMinutes;
  doc.workMinutes = workMinutes;

  const checkInMinuteOfDay = getMinutesOfDayInTimezone(doc.checkInAt, settings.timezone);
  const lateCutoff = parseHHMM(settings.shiftStartTime) + settings.graceMinutes;
  const isLate = checkInMinuteOfDay > lateCutoff;

  if (doc.checkOutAt && workMinutes < settings.halfDayThresholdMinutes) {
    doc.status = 'HALF_DAY';
  } else if (isLate) {
    doc.status = 'LATE';
  } else {
    doc.status = 'PRESENT';
  }
}

/**
 * Serverless-native stale attendance sweeper:
 * Automatically closes open sessions when an employee stayed offline past `autoCheckoutMinutes`
 * (or forgot to clock out on a previous day), stamping `checkOutAt = lastSeenAt` and setting
 * `missedClockOut = true` so the employee can submit a 1-click regularization request.
 */
export async function autoCloseStaleAttendanceRecords(params: {
  companyId: string;
  settings: AttendanceSettings;
  onlineMembershipIds?: Set<string>;
  membershipId?: string;
  now?: Date;
}): Promise<number> {
  const { companyId, settings, onlineMembershipIds, membershipId, now = new Date() } = params;
  const todayStr = formatDateInTimezone(now, settings.timezone);

  const query: Record<string, unknown> = {
    companyId,
    checkInAt: { $ne: null },
    checkOutAt: null,
  };
  if (membershipId) {
    query.membershipId = membershipId;
  }

  const openRecords = await AttendanceRecordModel.find(query);
  if (openRecords.length === 0) return 0;

  let closedCount = 0;
  const saves: Promise<unknown>[] = [];

  for (const record of openRecords) {
    const mid = record.membershipId.toString();
    const isPreviousDay = record.date < todayStr;
    const isOnline = onlineMembershipIds ? onlineMembershipIds.has(mid) : false;
    const lastSeen = record.lastSeenAt ?? record.checkInAt!;
    const offlineMinutes = (now.getTime() - lastSeen.getTime()) / 60_000;

    if (isPreviousDay || (!isOnline && offlineMinutes >= settings.autoCheckoutMinutes)) {
      const closeTime = new Date(
        Math.max(record.checkInAt!.getTime(), lastSeen.getTime()),
      );
      record.checkOutAt = closeTime;
      record.missedClockOut = true;
      record.autoClosedAt = now;
      recalculateAttendanceRecord(record, settings, now);
      closedCount += 1;
      saves.push(record.save());
    }
  }

  if (saves.length > 0) {
    await Promise.all(saves);
  }

  return closedCount;
}

/**
 * Automatically starts or stops a break segment on today's active AttendanceRecord
 * when an employee enters Veranda/Canteen, sets ON_BREAK status, or returns to a work room/status.
 */
export async function syncAttendanceBreakState(params: {
  companyId: string;
  membershipId: string;
  isBreak: boolean;
  reason?: AttendanceBreakReason;
  company?: CompanyDoc | null;
  now?: Date;
}): Promise<AttendanceRecordDTO | null> {
  try {
    await connectDB();
    const { companyId, membershipId, isBreak, reason, now = new Date() } = params;

    const company = params.company ?? (await CompanyModel.findById(companyId));
    const settings = getCompanyAttendanceSettings(company);
    const todayStr = formatDateInTimezone(now, settings.timezone);

    const record = await AttendanceRecordModel.findOne({
      companyId,
      membershipId,
      date: todayStr,
      checkInAt: { $ne: null },
      checkOutAt: null,
    });

    if (!record) return null;

    record.lastSeenAt = now;
    const openBreak = record.breaks.find((b) => !b.endedAt);
    let breakChanged = false;

    if (isBreak) {
      if (!openBreak) {
        record.breaks.push({
          startedAt: now,
          endedAt: null,
          reason: reason ?? 'MANUAL_BREAK',
          durationMinutes: 0,
        });
        breakChanged = true;
      } else if (reason && openBreak.reason !== reason) {
        openBreak.reason = reason;
        breakChanged = true;
      }
    } else if (openBreak) {
      openBreak.endedAt = now;
      openBreak.durationMinutes = Math.max(
        0,
        Math.round((now.getTime() - openBreak.startedAt.getTime()) / 60_000),
      );
      breakChanged = true;
    }

    recalculateAttendanceRecord(record, settings, now);
    await record.save();

    const dto = serializeAttendanceRecord(record, undefined, now);
    if (breakChanged) {
      await publishCompanyEvent(companyId, {
        type: 'attendance:updated',
        payload: { record: dto },
      });
    }
    return dto;
  } catch (err) {
    console.error('[syncAttendanceBreakState]', err);
    return null;
  }
}

/**
 * Refreshes `lastSeenAt` on the member's currently open AttendanceRecord.
 * Throttled via Redis to at most once every 90s during periodic heartbeats so MongoDB stays light.
 */
export async function touchAttendanceLastSeen(
  companyId: string,
  membershipId: string,
  options?: { force?: boolean },
): Promise<void> {
  try {
    if (!options?.force) {
      const redis = await getRedisClient();
      if (redis) {
        const key = `t:${companyId}:attseen:${membershipId}`;
        const acquired = await redis.set(key, '1', 'EX', LAST_SEEN_THROTTLE_SECONDS, 'NX');
        if (acquired !== 'OK') return;
      }
    }

    await connectDB();
    await AttendanceRecordModel.updateOne(
      { companyId, membershipId, checkInAt: { $ne: null }, checkOutAt: null },
      { $set: { lastSeenAt: new Date() } },
    );
  } catch {
    // non-fatal background telemetry
  }
}
