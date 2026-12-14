'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coffee,
  History,
  LogIn,
  LogOut,
  Plus,
  Send,
  Trees,
  X,
} from 'lucide-react';
import type {
  AttendanceRecordDTO,
  AttendanceSettings,
  CompanyHolidayDTO,
  LeaveRequestDTO,
  LeaveType,
} from '@vo/shared';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

interface AttendanceModalProps {
  open: boolean;
  today: AttendanceRecordDTO | null;
  recent: AttendanceRecordDTO[];
  settings: AttendanceSettings;
  todayDate: string;
  onClose: () => void;
  onClockIn: () => Promise<void>;
  onClockOut: () => Promise<void>;
  onRecordUpdated: (record: AttendanceRecordDTO) => void;
}

export function formatDurationCompact(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function computeLiveAttendanceMinutes(
  record: AttendanceRecordDTO | null,
  nowMs: number,
): { workMinutes: number; breakMinutes: number; isOnBreak: boolean } {
  if (!record || !record.checkInAt) {
    return { workMinutes: 0, breakMinutes: 0, isOnBreak: false };
  }
  if (!record.isClockedIn || record.checkOutAt) {
    return {
      workMinutes: record.workMinutes,
      breakMinutes: record.breakMinutes,
      isOnBreak: false,
    };
  }

  const checkInMs = new Date(record.checkInAt).getTime();
  const effectiveEndMs = Math.max(checkInMs, nowMs);
  let breakMs = 0;
  let isOnBreak = false;

  for (const b of record.breaks) {
    const startMs = Math.max(checkInMs, new Date(b.startedAt).getTime());
    const endMs = b.endedAt ? new Date(b.endedAt).getTime() : effectiveEndMs;
    breakMs += Math.max(0, endMs - startMs);
    if (!b.endedAt) isOnBreak = true;
  }

  const breakMinutes = Math.round(breakMs / 60_000);
  const grossMinutes = Math.round((effectiveEndMs - checkInMs) / 60_000);
  const workMinutes = Math.max(0, grossMinutes - breakMinutes);
  return { workMinutes, breakMinutes, isOnBreak };
}

function formatTimeDisplay(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function toLocalHHMM(iso: string | null, fallback: string): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function combineDateAndHHMM(dateStr: string, hhmm: string): string | null {
  if (!dateStr || !hhmm) return null;
  const local = new Date(`${dateStr}T${hhmm}:00`);
  if (Number.isNaN(local.getTime())) return null;
  return local.toISOString();
}

const STATUS_BADGE: Record<string, string> = {
  PRESENT: 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald',
  LATE: 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
  HALF_DAY: 'border-[#D4DCE8] bg-[#F1F5FA] text-[#355A8A]',
  ABSENT: 'border-[#E5C5C1] bg-[#FBEFED] text-studio-brick',
};

export function AttendanceModal({
  open,
  today,
  recent,
  settings,
  todayDate,
  onClose,
  onClockIn,
  onClockOut,
  onRecordUpdated,
}: AttendanceModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [modalTab, setModalTab] = useState<'attendance' | 'leaves'>('attendance');
  const [leaves, setLeaves] = useState<LeaveRequestDTO[]>([]);
  const [holidays, setHolidays] = useState<CompanyHolidayDTO[]>([]);
  const [leaveType, setLeaveType] = useState<LeaveType>('CASUAL');
  const [leaveStart, setLeaveStart] = useState(todayDate);
  const [leaveEnd, setLeaveEnd] = useState(todayDate);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveSaving, setLeaveSaving] = useState(false);
  const [leaveError, setLeaveError] = useState('');
  const [regTarget, setRegTarget] = useState<{
    recordId?: string;
    date: string;
    checkInHHMM: string;
    checkOutHHMM: string;
  } | null>(null);
  const [regReason, setRegReason] = useState('');
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState('');
  const [regNotice, setRegNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    fetch('/api/leaves', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setLeaves((data.leaves ?? []) as LeaveRequestDTO[]);
        setHolidays((data.holidays ?? []) as CompanyHolidayDTO[]);
      })
      .catch(() => {});
    return () => clearInterval(id);
  }, [open]);

  async function handleApplyLeave(e: FormEvent) {
    e.preventDefault();
    if (leaveSaving) return;
    setLeaveError('');
    setLeaveSaving(true);
    try {
      const res = await fetch('/api/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: leaveType,
          startDate: leaveStart,
          endDate: leaveEnd,
          reason: leaveReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLeaveError(data.error ?? 'Failed to apply for leave');
        return;
      }
      if (data.leave) {
        setLeaves((prev) => [data.leave as LeaveRequestDTO, ...prev]);
      }
      setLeaveReason('');
    } catch {
      setLeaveError('Network error submitting leave request.');
    } finally {
      setLeaveSaving(false);
    }
  }

  async function handleCancelLeave(id: string) {
    setLeaves((prev) => prev.map((l) => (l.id === id ? { ...l, status: 'CANCELLED' } : l)));
    await fetch(`/api/leaves/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  }

  useEscapeKey(open, onClose);

  if (!open) return null;

  const live = computeLiveAttendanceMinutes(today, nowMs);
  const missedRecords = recent.filter(
    (r) => r.missedClockOut && r.regularization?.status !== 'APPROVED',
  );

  function openRegularizeForRecord(rec: AttendanceRecordDTO) {
    setRegError('');
    setRegNotice('');
    setRegReason(
      rec.missedClockOut
        ? 'Forgot to clock out before closing browser tab'
        : '',
    );
    setRegTarget({
      recordId: rec.id,
      date: rec.date,
      checkInHHMM: toLocalHHMM(rec.checkInAt, settings.shiftStartTime),
      checkOutHHMM: toLocalHHMM(rec.checkOutAt, settings.shiftEndTime),
    });
  }

  function openRegularizeMissedDay() {
    setRegError('');
    setRegNotice('');
    setRegReason('');
    setRegTarget({
      date: todayDate,
      checkInHHMM: settings.shiftStartTime,
      checkOutHHMM: settings.shiftEndTime,
    });
  }

  async function handleRegularizeSubmit(e: FormEvent) {
    e.preventDefault();
    if (!regTarget || regSubmitting) return;
    setRegError('');
    setRegNotice('');

    const requestedCheckInAt = combineDateAndHHMM(regTarget.date, regTarget.checkInHHMM);
    const requestedCheckOutAt = combineDateAndHHMM(regTarget.date, regTarget.checkOutHHMM);

    if (!requestedCheckInAt || !requestedCheckOutAt) {
      setRegError('Please choose valid check-in and check-out times.');
      return;
    }

    setRegSubmitting(true);
    try {
      const res = await fetch('/api/attendance/regularize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recordId: regTarget.recordId,
          date: regTarget.date,
          requestedCheckInAt,
          requestedCheckOutAt,
          reason: regReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRegError(data.error ?? 'Could not submit request');
        return;
      }
      if (data.record) {
        onRecordUpdated(data.record as AttendanceRecordDTO);
      }
      setRegTarget(null);
      setRegReason('');
      setRegNotice('Regularization request sent to your workspace admin.');
    } catch {
      setRegError('Network error submitting regularization request.');
    } finally {
      setRegSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="My Attendance and Shift Log"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] rounded-lg border border-paper-300 bg-white shadow-dock flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-paper-300 bg-paper-50 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink-900 flex items-center gap-2">
              <Clock className="h-4 w-4 text-studio-emerald" />
              My Attendance &amp; Shift Log
            </h2>
            <p className="text-[11px] text-ink-500">
              Shift {settings.shiftStartTime}–{settings.shiftEndTime} · {settings.graceMinutes}m
              grace · Auto-breaks via Veranda / Canteen · Auto-close after{' '}
              {settings.autoCheckoutMinutes}m offline
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-Tabs: Shift & Attendance vs Leaves & Holidays */}
        <div className="px-5 pt-2.5 border-b border-paper-200 flex items-center gap-4 bg-white">
          <button
            type="button"
            onClick={() => setModalTab('attendance')}
            className={cn(
              'pb-2 text-xs font-medium border-b-2 transition-colors inline-flex items-center gap-1.5',
              modalTab === 'attendance'
                ? 'border-ink-900 text-ink-900'
                : 'border-transparent text-ink-500 hover:text-ink-900',
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            Shift &amp; Attendance
          </button>
          <button
            type="button"
            onClick={() => setModalTab('leaves')}
            className={cn(
              'pb-2 text-xs font-medium border-b-2 transition-colors inline-flex items-center gap-1.5',
              modalTab === 'leaves'
                ? 'border-ink-900 text-ink-900'
                : 'border-transparent text-ink-500 hover:text-ink-900',
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Leaves &amp; Holidays ({leaves.filter((l) => l.status === 'PENDING').length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {modalTab === 'leaves' ? (
            <div className="space-y-5">
              <form
                onSubmit={handleApplyLeave}
                className="rounded-lg border border-paper-300 bg-[#FAF8F4] p-4 space-y-3"
              >
                <h3 className="text-xs font-semibold text-ink-900">Apply for Leave / WFH</h3>
                {leaveError && (
                  <p className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-2.5 py-1.5 text-[11px] text-studio-brick">
                    {leaveError}
                  </p>
                )}
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-ink-600 mb-1">Type</label>
                    <select
                      value={leaveType}
                      onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                      className="w-full rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900"
                    >
                      <option value="CASUAL">Casual Leave</option>
                      <option value="SICK">Sick Leave</option>
                      <option value="EARNED">Earned / Paid Leave</option>
                      <option value="WFH">Work From Home</option>
                      <option value="UNPAID">Unpaid Leave</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-600 mb-1">From</label>
                    <input
                      type="date"
                      required
                      value={leaveStart}
                      onChange={(e) => {
                        setLeaveStart(e.target.value);
                        if (e.target.value > leaveEnd) setLeaveEnd(e.target.value);
                      }}
                      className="w-full rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-ink-600 mb-1">To</label>
                    <input
                      type="date"
                      required
                      min={leaveStart}
                      value={leaveEnd}
                      onChange={(e) => setLeaveEnd(e.target.value)}
                      className="w-full rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={300}
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Reason (e.g. Family function / medical appointment)"
                    className="w-full sm:flex-1 min-w-0 rounded border border-paper-300 bg-white px-3 py-1.5 text-xs text-ink-900"
                  />
                  <button
                    type="submit"
                    disabled={leaveSaving}
                    className="inline-flex items-center gap-1 rounded bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {leaveSaving ? 'Applying...' : 'Apply Leave'}
                  </button>
                </div>
              </form>

              <div>
                <h3 className="text-xs font-semibold text-ink-900 mb-2">My Leave Requests</h3>
                {leaves.length === 0 ? (
                  <p className="text-xs text-ink-400">No leave requests submitted yet.</p>
                ) : (
                  <div className="space-y-2">
                    {leaves.map((l) => (
                      <div
                        key={l.id}
                        className="rounded-md border border-paper-300 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-ink-900">{l.type}</span>
                            <span className="font-mono text-[11px] text-ink-600">
                              {l.startDate === l.endDate
                                ? l.startDate
                                : `${l.startDate} → ${l.endDate}`}{' '}
                              ({l.daysCount}d)
                            </span>
                            <span
                              className={cn(
                                'rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold',
                                l.status === 'APPROVED'
                                  ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                                  : l.status === 'REJECTED'
                                    ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick'
                                    : l.status === 'PENDING'
                                      ? 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber'
                                      : 'border-paper-300 bg-paper-100 text-ink-500',
                              )}
                            >
                              {l.status}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-ink-500">{l.reason}</p>
                        </div>
                        {l.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => void handleCancelLeave(l.id)}
                            className="rounded border border-paper-300 px-2 py-1 text-[10.5px] text-ink-600 hover:bg-paper-100"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-ink-900 mb-2">
                  Company Public Holidays ({holidays.length})
                </h3>
                {holidays.length === 0 ? (
                  <p className="text-xs text-ink-400">No company holidays configured yet.</p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2">
                    {holidays.map((h) => (
                      <div
                        key={h.id}
                        className="rounded-md border border-paper-300 bg-paper-50 px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-ink-900">{h.name}</span>
                        <span className="font-mono text-[11px] text-ink-500">{h.date}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
          <>
          {/* Today's Live Shift Card */}
          <div className="rounded-lg border border-paper-300 bg-[#FAF8F4] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                    TODAY · {todayDate}
                  </span>
                  {today ? (
                    <span
                      className={cn(
                        'rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold',
                        STATUS_BADGE[today.status] ?? STATUS_BADGE.PRESENT,
                      )}
                    >
                      {today.status.replace('_', ' ')}
                    </span>
                  ) : (
                    <span className="rounded border border-paper-300 bg-white px-1.5 py-0.5 font-mono text-[9.5px] text-ink-500">
                      NOT CLOCKED IN
                    </span>
                  )}
                  {live.isOnBreak && (
                    <span className="inline-flex items-center gap-1 rounded border border-[#E8D0AC] bg-[#FDF5E8] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-studio-amber">
                      <Coffee className="h-2.5 w-2.5" />
                      ON BREAK
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-baseline gap-5">
                  <div>
                    <p className="text-[10px] font-mono uppercase text-ink-400">Net Work</p>
                    <p className="text-xl font-semibold font-mono text-ink-900">
                      {formatDurationCompact(live.workMinutes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase text-ink-400">Breaks</p>
                    <p className="text-sm font-semibold font-mono text-studio-amber">
                      {formatDurationCompact(live.breakMinutes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase text-ink-400">Clock In</p>
                    <p className="text-xs font-mono text-ink-700">
                      {formatTimeDisplay(today?.checkInAt ?? null)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase text-ink-400">Clock Out</p>
                    <p className="text-xs font-mono text-ink-700">
                      {today?.isClockedIn
                        ? 'Active'
                        : formatTimeDisplay(today?.checkOutAt ?? null)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {today?.isClockedIn ? (
                  <button
                    type="button"
                    onClick={() => void onClockOut()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-3.5 py-2 text-xs font-semibold text-studio-brick hover:bg-[#F7E0DC] transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Clock Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onClockIn()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#2F8F5B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#26784B] transition-colors"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    {today?.checkOutAt ? 'Resume Shift' : 'Clock In Now'}
                  </button>
                )}
              </div>
            </div>

            {/* Configured Break Policy Strip */}
            <div className="mt-3 pt-2.5 border-t border-paper-200 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-ink-500">
              <span className="inline-flex items-center gap-1 font-medium text-ink-700">
                <Coffee className="h-3 w-3 text-[#7F5225]" />
                Break Policy: Min {settings.minBreakMinutes ?? 5}m · Max {settings.maxBreakMinutes ?? 30}m/break · Daily cap {settings.maxDailyBreakMinutes ?? 60}m ({settings.maxBreaksPerDay ?? 4} breaks/day)
              </span>
            </div>

            {/* Today's Auto-Tracked Breaks */}
            {today && today.breaks.length > 0 && (
              <div className="mt-2.5 pt-2.5 border-t border-paper-200">
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-400 mb-1.5">
                  Breaks Logged Today ({today.breaks.length}/{settings.maxBreaksPerDay ?? 4})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {today.breaks.map((b, i) => (
                    <span
                      key={`${b.startedAt}-${i}`}
                      className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2 py-0.5 text-[10.5px] text-ink-700"
                    >
                      {b.reason === 'VERANDA' ? (
                        <Trees className="h-3 w-3 text-studio-emerald" />
                      ) : (
                        <Coffee className="h-3 w-3 text-studio-amber" />
                      )}
                      <span>
                        {b.label
                          ? b.label
                          : b.reason === 'VERANDA'
                            ? 'Veranda'
                            : b.reason === 'CANTEEN'
                              ? 'Canteen'
                              : 'Break'}
                      </span>
                      <span className="font-mono text-ink-400">
                        {formatTimeDisplay(b.startedAt)}–
                        {b.endedAt ? formatTimeDisplay(b.endedAt) : 'now'}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Missed Clock-Out Alert Banner */}
          {missedRecords.length > 0 && (
            <div className="rounded-md border border-[#E8D0AC] bg-[#FDF5E8] p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-studio-amber shrink-0 mt-0.5" />
                <div className="text-xs text-[#7D4B09]">
                  <p className="font-semibold">
                    {missedRecords.length} missed clock-out
                    {missedRecords.length > 1 ? 's' : ''} auto-closed at last-seen time
                  </p>
                  <p className="text-[11px] opacity-85">
                    Submit a regularization request so your admin can adjust your shift hours.
                  </p>
                </div>
              </div>
              {missedRecords[0] && missedRecords[0].regularization?.status !== 'PENDING' && (
                <button
                  type="button"
                  onClick={() => openRegularizeForRecord(missedRecords[0]!)}
                  className="rounded-md bg-[#8A500B] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#6E3E07]"
                >
                  Fix {missedRecords[0].date}
                </button>
              )}
            </div>
          )}

          {regNotice && (
            <div className="rounded-md border border-[#C1DFCE] bg-[#ECF6F0] px-3 py-2 text-xs text-studio-emerald flex items-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {regNotice}
            </div>
          )}

          {/* Inline Regularization Request Form */}
          {regTarget && (
            <form
              onSubmit={handleRegularizeSubmit}
              className="rounded-lg border border-ink-900 bg-white p-4 space-y-3 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ink-900">
                  Request Attendance Regularization ({regTarget.date})
                </h3>
                <button
                  type="button"
                  onClick={() => setRegTarget(null)}
                  className="text-ink-400 hover:text-ink-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {regError && (
                <p className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-2.5 py-1.5 text-[11px] text-studio-brick">
                  {regError}
                </p>
              )}

              <div className="grid sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-ink-600 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    max={todayDate}
                    disabled={Boolean(regTarget.recordId)}
                    value={regTarget.date}
                    onChange={(e) => setRegTarget({ ...regTarget, date: e.target.value })}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-900 disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-600 mb-1">
                    Corrected Check-In
                  </label>
                  <input
                    type="time"
                    required
                    value={regTarget.checkInHHMM}
                    onChange={(e) => setRegTarget({ ...regTarget, checkInHHMM: e.target.value })}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-ink-600 mb-1">
                    Corrected Check-Out
                  </label>
                  <input
                    type="time"
                    required
                    value={regTarget.checkOutHHMM}
                    onChange={(e) => setRegTarget({ ...regTarget, checkOutHHMM: e.target.value })}
                    className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-ink-600 mb-1">Reason</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={300}
                  value={regReason}
                  onChange={(e) => setRegReason(e.target.value)}
                  placeholder="e.g. Forgot to clock out after client call / network disconnect"
                  className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRegTarget(null)}
                  className="rounded border border-paper-300 px-3 py-1.5 text-xs text-ink-600 hover:bg-paper-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={regSubmitting}
                  className="inline-flex items-center gap-1.5 rounded bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                >
                  <Send className="h-3 w-3" />
                  {regSubmitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          )}

          {/* Recent Attendance Log */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-ink-900 flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-ink-400" />
                Recent Attendance (Last 15 Days)
              </h3>
              <button
                type="button"
                onClick={openRegularizeMissedDay}
                className="text-[11px] font-medium text-ink-600 underline underline-offset-2 hover:text-ink-900"
              >
                + Regularize a missed day
              </button>
            </div>

            <div className="rounded-lg border border-paper-300 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">In</th>
                    <th className="px-3 py-2">Out</th>
                    <th className="px-3 py-2">Break</th>
                    <th className="px-3 py-2">Net Work</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-200">
                  {recent.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-ink-400">
                        No attendance logs yet. Click <strong>Clock In Now</strong> to start your
                        first day.
                      </td>
                    </tr>
                  ) : (
                    recent.map((rec) => {
                      const mins =
                        rec.date === todayDate && rec.isClockedIn
                          ? live
                          : { workMinutes: rec.workMinutes, breakMinutes: rec.breakMinutes };
                      return (
                        <tr key={rec.id} className="hover:bg-paper-50/70">
                          <td className="px-3 py-2 font-mono text-[11px] text-ink-900 whitespace-nowrap">
                            {rec.date}
                            {rec.missedClockOut && (
                              <span className="ml-1.5 rounded bg-[#FDF5E8] border border-[#E8D0AC] px-1 py-0.5 text-[9px] text-studio-amber">
                                MISSED OUT
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={cn(
                                'inline-flex rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium',
                                STATUS_BADGE[rec.status] ?? STATUS_BADGE.PRESENT,
                              )}
                            >
                              {rec.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-ink-700">
                            {formatTimeDisplay(rec.checkInAt)}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-ink-700">
                            {rec.isClockedIn ? (
                              <span className="text-studio-emerald">Live</span>
                            ) : (
                              formatTimeDisplay(rec.checkOutAt)
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-ink-500">
                            {formatDurationCompact(mins.breakMinutes)}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] font-semibold text-ink-900">
                            {formatDurationCompact(mins.workMinutes)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            {rec.regularization?.status === 'PENDING' ? (
                              <span className="font-mono text-[10px] text-studio-amber">
                                Pending review
                              </span>
                            ) : rec.regularization?.status === 'APPROVED' ? (
                              <span className="font-mono text-[10px] text-studio-emerald">
                                Regularized
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openRegularizeForRecord(rec)}
                                className="rounded border border-paper-300 bg-paper-50 px-2 py-0.5 text-[10.5px] font-medium text-ink-700 hover:bg-paper-200"
                              >
                                Regularize
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </>
          )}
        </div>
      </div>
    </div>
  );
}
