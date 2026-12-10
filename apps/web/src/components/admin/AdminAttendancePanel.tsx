'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Coffee,
  Download,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  type AttendanceRecordDTO,
  type AttendanceSettings,
  type AttendanceStatus,
  type CompanyDTO,
  type EmployeeStatus,
} from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { formatDurationCompact } from '@/components/office/AttendanceModal';
import { cn, STATUS_META } from '@/lib/cn';

interface DailyRow {
  membershipId: string;
  member: NonNullable<AttendanceRecordDTO['member']>;
  record: AttendanceRecordDTO | null;
  effectiveStatus: AttendanceStatus;
  liveOnline: boolean;
  liveStatus: EmployeeStatus;
  liveRoomName: string | null;
  isOnBreakNow: boolean;
}

interface DailyPayload {
  date: string;
  todayDate: string;
  settings: AttendanceSettings;
  counts: {
    totalEmployees: number;
    present: number;
    late: number;
    halfDay: number;
    absent: number;
    onBreak: number;
    clockedInNow: number;
    missedClockOut: number;
    pendingRegularizations: number;
  };
  rows: DailyRow[];
  pendingRegularizations: AttendanceRecordDTO[];
}

interface MonthlySummaryRow {
  membershipId: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  jobTitle: string;
  roleName: string;
  departmentName: string | null;
  daysLogged: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  missedClockOuts: number;
  totalWorkMinutes: number;
  totalBreakMinutes: number;
}

interface AdminAttendancePanelProps {
  company: CompanyDTO | null;
  refreshSignal: number;
  onCompanyUpdated: (company: CompanyDTO) => void;
  onFlash: (tone: 'ok' | 'err', text: string) => void;
}

const ATTENDANCE_BADGE: Record<AttendanceStatus, string> = {
  PRESENT: 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald',
  LATE: 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
  HALF_DAY: 'border-[#D4DCE8] bg-[#F1F5FA] text-[#355A8A]',
  ABSENT: 'border-[#E5C5C1] bg-[#FBEFED] text-studio-brick',
};

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Australia/Sydney',
];

function formatTimeShort(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AdminAttendancePanel({
  company,
  refreshSignal,
  onCompanyUpdated,
  onFlash,
}: AdminAttendancePanelProps) {
  const [view, setView] = useState<'daily' | 'monthly' | 'settings'>('daily');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const [daily, setDaily] = useState<DailyPayload | null>(null);
  const [monthlySummary, setMonthlySummary] = useState<MonthlySummaryRow[]>([]);
  const [loadingSheet, setLoadingSheet] = useState(true);
  const [error, setError] = useState('');

  // Editable company shift settings
  const initialSettings = company?.settings?.attendance ?? DEFAULT_ATTENDANCE_SETTINGS;
  const [shiftStartTime, setShiftStartTime] = useState(initialSettings.shiftStartTime);
  const [shiftEndTime, setShiftEndTime] = useState(initialSettings.shiftEndTime);
  const [graceMinutes, setGraceMinutes] = useState(initialSettings.graceMinutes);
  const [halfDayMinutes, setHalfDayMinutes] = useState(initialSettings.halfDayThresholdMinutes);
  const [autoCheckoutMinutes, setAutoCheckoutMinutes] = useState(
    initialSettings.autoCheckoutMinutes,
  );
  const [timezone, setTimezone] = useState(initialSettings.timezone);
  const [promptOnFirstRoomJoin, setPromptOnFirstRoomJoin] = useState(
    initialSettings.promptOnFirstRoomJoin,
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const loadDaily = useCallback(async (date: string) => {
    setLoadingSheet(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/attendance?mode=daily&date=${encodeURIComponent(date)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Unable to load daily attendance sheet');
        return;
      }
      setDaily(data as DailyPayload);
      if (data.settings) {
        const s = data.settings as AttendanceSettings;
        setShiftStartTime(s.shiftStartTime);
        setShiftEndTime(s.shiftEndTime);
        setGraceMinutes(s.graceMinutes);
        setHalfDayMinutes(s.halfDayThresholdMinutes);
        setAutoCheckoutMinutes(s.autoCheckoutMinutes);
        setTimezone(s.timezone);
        setPromptOnFirstRoomJoin(s.promptOnFirstRoomJoin);
      }
    } catch {
      setError('Network error loading attendance sheet');
    } finally {
      setLoadingSheet(false);
    }
  }, []);

  const loadMonthly = useCallback(async (month: string) => {
    setLoadingSheet(true);
    setError('');
    try {
      const res = await fetch(
        `/api/admin/attendance?mode=monthly&month=${encodeURIComponent(month)}`,
        { cache: 'no-store' },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Unable to load monthly attendance');
        return;
      }
      setMonthlySummary((data.summary ?? []) as MonthlySummaryRow[]);
    } catch {
      setError('Network error loading monthly summary');
    } finally {
      setLoadingSheet(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'daily') {
      void loadDaily(selectedDate);
    } else if (view === 'monthly') {
      void loadMonthly(selectedMonth);
    }
  }, [view, selectedDate, selectedMonth, refreshSignal, loadDaily, loadMonthly]);

  async function handleReviewRegularization(recordId: string, decision: 'APPROVE' | 'REJECT') {
    if (!daily) return;
    const prevPending = daily.pendingRegularizations;

    // Optimistic removal from pending queue
    setDaily({
      ...daily,
      counts: {
        ...daily.counts,
        pendingRegularizations: Math.max(0, daily.counts.pendingRegularizations - 1),
      },
      pendingRegularizations: daily.pendingRegularizations.filter((r) => r.id !== recordId),
    });

    try {
      const res = await fetch('/api/admin/attendance/regularize', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId, decision }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDaily((curr) =>
          curr
            ? {
                ...curr,
                counts: { ...curr.counts, pendingRegularizations: prevPending.length },
                pendingRegularizations: prevPending,
              }
            : curr,
        );
        onFlash('err', data.error ?? 'Failed to review regularization');
        return;
      }
      onFlash(
        'ok',
        decision === 'APPROVE'
          ? 'Regularization approved & shift hours updated'
          : 'Regularization request declined',
      );
      void loadDaily(selectedDate);
    } catch {
      setDaily((curr) => (curr ? { ...curr, pendingRegularizations: prevPending } : curr));
      onFlash('err', 'Network error reviewing regularization');
    }
  }

  async function handleSaveShiftSettings(e: FormEvent) {
    e.preventDefault();
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/company', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            attendance: {
              shiftStartTime,
              shiftEndTime,
              graceMinutes: Number(graceMinutes),
              halfDayThresholdMinutes: Number(halfDayMinutes),
              autoCheckoutMinutes: Number(autoCheckoutMinutes),
              timezone,
              promptOnFirstRoomJoin,
            },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFlash('err', data.error ?? 'Failed to save attendance policy');
        return;
      }
      if (data.company) {
        onCompanyUpdated(data.company as CompanyDTO);
      }
      onFlash('ok', 'Shift timings & attendance rules saved');
    } finally {
      setSavingSettings(false);
    }
  }

  function handleExportCsv() {
    window.location.href = `/api/admin/attendance?mode=monthly&month=${encodeURIComponent(selectedMonth)}&format=csv`;
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Mode Switcher + Date/Month Pickers + Export CSV */}
      <div className="rounded-lg border border-paper-300 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-0.5 rounded-md border border-paper-300 bg-paper-50 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setView('daily')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors',
              view === 'daily'
                ? 'bg-ink-900 text-paper-50 shadow-sm'
                : 'text-ink-600 hover:text-ink-900',
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            Live Daily Sheet
          </button>
          <button
            type="button"
            onClick={() => setView('monthly')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors',
              view === 'monthly'
                ? 'bg-ink-900 text-paper-50 shadow-sm'
                : 'text-ink-600 hover:text-ink-900',
            )}
          >
            <Calendar className="h-3.5 w-3.5" />
            Monthly Report
          </button>
          <button
            type="button"
            onClick={() => setView('settings')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors',
              view === 'settings'
                ? 'bg-ink-900 text-paper-50 shadow-sm'
                : 'text-ink-600 hover:text-ink-900',
            )}
          >
            <Settings className="h-3.5 w-3.5" />
            Shift Policy
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {view === 'daily' && (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 font-mono text-xs text-ink-900"
            />
          )}

          {view === 'monthly' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 font-mono text-xs text-ink-900"
            />
          )}

          {view !== 'settings' && (
            <button
              type="button"
              onClick={() =>
                view === 'daily' ? void loadDaily(selectedDate) : void loadMonthly(selectedMonth)
              }
              title="Refresh attendance"
              className="inline-flex items-center gap-1 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-700 hover:bg-paper-200"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loadingSheet && 'animate-spin')} />
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV ({selectedMonth})
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-4 py-3 text-xs text-studio-brick">
          {error}
        </div>
      )}

      {/* VIEW 1: LIVE DAILY ATTENDANCE SHEET */}
      {view === 'daily' && (
        <div className="space-y-5">
          {/* KPI Strip */}
          {daily && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div className="rounded-lg border border-paper-300 bg-white p-3.5">
                <p className="font-mono text-[9.5px] uppercase text-ink-400">Present</p>
                <p className="mt-1 font-mono text-xl font-semibold text-studio-emerald">
                  {daily.counts.present}
                </p>
              </div>
              <div className="rounded-lg border border-paper-300 bg-white p-3.5">
                <p className="font-mono text-[9.5px] uppercase text-ink-400">Late</p>
                <p className="mt-1 font-mono text-xl font-semibold text-studio-amber">
                  {daily.counts.late}
                </p>
              </div>
              <div className="rounded-lg border border-paper-300 bg-white p-3.5">
                <p className="font-mono text-[9.5px] uppercase text-ink-400">On Break Now</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#9C6B2F]">
                  {daily.counts.onBreak}
                </p>
              </div>
              <div className="rounded-lg border border-paper-300 bg-white p-3.5">
                <p className="font-mono text-[9.5px] uppercase text-ink-400">Half Day</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[#355A8A]">
                  {daily.counts.halfDay}
                </p>
              </div>
              <div className="rounded-lg border border-paper-300 bg-white p-3.5">
                <p className="font-mono text-[9.5px] uppercase text-ink-400">Absent / Not In</p>
                <p className="mt-1 font-mono text-xl font-semibold text-studio-brick">
                  {daily.counts.absent}
                </p>
              </div>
              <div className="rounded-lg border border-paper-300 bg-white p-3.5">
                <p className="font-mono text-[9.5px] uppercase text-ink-400">Missed Punch</p>
                <p className="mt-1 font-mono text-xl font-semibold text-ink-900">
                  {daily.counts.missedClockOut}
                </p>
              </div>
            </div>
          )}

          {/* Pending Regularization Requests Queue */}
          {daily && daily.pendingRegularizations.length > 0 && (
            <div className="rounded-lg border border-[#E8D0AC] bg-[#FFFDF8] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#7D4B09]">
                <AlertTriangle className="h-4 w-4 text-studio-amber" />
                <span>
                  Pending Attendance Regularization Requests ({daily.pendingRegularizations.length})
                </span>
              </div>
              <div className="space-y-2">
                {daily.pendingRegularizations.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-md border border-paper-300 bg-white p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink-900">
                        {rec.member?.fullName ?? 'Employee'}{' '}
                        <span className="font-mono text-[11px] font-normal text-ink-500">
                          · {rec.date}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-600">
                        Requested:{' '}
                        <span className="font-mono font-medium text-ink-900">
                          {formatTimeShort(rec.regularization?.requestedCheckInAt ?? rec.checkInAt)}{' '}
                          →{' '}
                          {formatTimeShort(
                            rec.regularization?.requestedCheckOutAt ?? rec.checkOutAt,
                          )}
                        </span>{' '}
                        · Reason: &ldquo;{rec.regularization?.reason}&rdquo;
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleReviewRegularization(rec.id, 'REJECT')}
                        className="inline-flex items-center gap-1 rounded border border-paper-300 bg-paper-50 px-2.5 py-1 text-xs font-medium text-ink-700 hover:bg-paper-200"
                      >
                        <X className="h-3 w-3" /> Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReviewRegularization(rec.id, 'APPROVE')}
                        className="inline-flex items-center gap-1 rounded bg-[#2F8F5B] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#26784B]"
                      >
                        <Check className="h-3 w-3" /> Approve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live Daily Attendance Table */}
          <div className="rounded-lg border border-paper-300 bg-white overflow-x-auto">
            <div className="px-4 py-3 border-b border-paper-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-ink-900">
                  Daily Attendance Sheet — {daily?.date ?? selectedDate}
                </h2>
                <p className="text-[11px] text-ink-500">
                  Shift starts {shiftStartTime} (+{graceMinutes}m grace) · Auto-checkout after{' '}
                  {autoCheckoutMinutes}m offline
                </p>
              </div>
              <span className="font-mono text-[10px] text-ink-400">
                {daily ? `${daily.counts.clockedInNow} CLOCKED IN NOW` : 'LOADING...'}
              </span>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
                <tr>
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Live Office</th>
                  <th className="px-4 py-2.5">Check In</th>
                  <th className="px-4 py-2.5">Check Out</th>
                  <th className="px-4 py-2.5">Break</th>
                  <th className="px-4 py-2.5">Net Work</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-200">
                {!daily || daily.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-ink-400">
                      {loadingSheet ? 'Loading daily attendance...' : 'No active employees found.'}
                    </td>
                  </tr>
                ) : (
                  daily.rows.map((row) => (
                    <tr key={row.membershipId} className="hover:bg-paper-50/70">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar
                            name={row.member.fullName}
                            avatarUrl={row.member.avatarUrl}
                            seed={row.membershipId}
                            size="xs"
                            status={row.liveStatus}
                          />
                          <div>
                            <p className="font-medium text-ink-900">{row.member.fullName}</p>
                            <p className="text-[10.5px] text-ink-500">
                              {row.member.roleName}
                              {row.member.departmentName ? ` · ${row.member.departmentName}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        {row.isOnBreakNow ? (
                          <span className="inline-flex items-center gap-1 rounded border border-[#E8D0AC] bg-[#FDF5E8] px-2 py-0.5 text-[10.5px] font-medium text-studio-amber">
                            <Coffee className="h-3 w-3" />
                            {row.liveRoomName ? `Break · ${row.liveRoomName}` : 'On Break'}
                          </span>
                        ) : row.liveOnline ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-700">
                            <span
                              className={cn(
                                'h-2 w-2 rounded-full',
                                STATUS_META[row.liveStatus].dotClass,
                              )}
                            />
                            {row.liveRoomName ?? 'Corridor'}
                          </span>
                        ) : (
                          <span className="text-[11px] text-ink-400">Offline</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-ink-800">
                        {formatTimeShort(row.record?.checkInAt ?? null)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-ink-800">
                        {row.record?.isClockedIn ? (
                          <span className="text-studio-emerald font-medium">Active</span>
                        ) : (
                          formatTimeShort(row.record?.checkOutAt ?? null)
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-ink-500">
                        {row.record ? formatDurationCompact(row.record.breakMinutes) : '—'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] font-semibold text-ink-900">
                        {row.record ? formatDurationCompact(row.record.workMinutes) : '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-flex rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold',
                              ATTENDANCE_BADGE[row.effectiveStatus],
                            )}
                          >
                            {row.effectiveStatus.replace('_', ' ')}
                          </span>
                          {row.record?.missedClockOut && (
                            <span className="rounded border border-[#E8D0AC] bg-[#FDF5E8] px-1.5 py-0.5 font-mono text-[9px] text-studio-amber">
                              MISSED OUT
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: MONTHLY SUMMARY REPORT */}
      {view === 'monthly' && (
        <div className="rounded-lg border border-paper-300 bg-white overflow-x-auto">
          <div className="px-4 py-3 border-b border-paper-200 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-ink-900">
                Monthly Attendance Summary — {selectedMonth}
              </h2>
              <p className="text-[11px] text-ink-500">
                Includes daily breakdown &amp; totals when exported as CSV.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-900 hover:bg-paper-200"
            >
              <Download className="h-3.5 w-3.5" />
              Download CSV
            </button>
          </div>

          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
              <tr>
                <th className="px-4 py-2.5">Employee</th>
                <th className="px-4 py-2.5">Days</th>
                <th className="px-4 py-2.5">Present</th>
                <th className="px-4 py-2.5">Late</th>
                <th className="px-4 py-2.5">Half Day</th>
                <th className="px-4 py-2.5">Missed Out</th>
                <th className="px-4 py-2.5">Total Breaks</th>
                <th className="px-4 py-2.5">Total Net Work</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-200">
              {monthlySummary.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-ink-400">
                    {loadingSheet ? 'Loading monthly summary...' : 'No records for this month.'}
                  </td>
                </tr>
              ) : (
                monthlySummary.map((row) => (
                  <tr key={row.membershipId} className="hover:bg-paper-50/70">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-ink-900">{row.fullName}</p>
                      <p className="text-[10.5px] text-ink-500">
                        {row.roleName}
                        {row.departmentName ? ` · ${row.departmentName}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 font-mono">{row.daysLogged}</td>
                    <td className="px-4 py-2.5 font-mono text-studio-emerald font-semibold">
                      {row.presentDays}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-studio-amber font-semibold">
                      {row.lateDays}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#355A8A]">{row.halfDays}</td>
                    <td className="px-4 py-2.5 font-mono text-ink-600">{row.missedClockOuts}</td>
                    <td className="px-4 py-2.5 font-mono text-ink-500">
                      {formatDurationCompact(row.totalBreakMinutes)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-ink-900">
                      {formatDurationCompact(row.totalWorkMinutes)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* VIEW 3: COMPANY SHIFT TIMINGS & GRACE SETTINGS */}
      {view === 'settings' && (
        <form
          onSubmit={handleSaveShiftSettings}
          className="rounded-lg border border-paper-300 bg-white p-5 max-w-2xl space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-ink-900">
              Company Shift Timings &amp; Attendance Rules
            </h2>
            <p className="text-[11px] text-ink-500 mt-0.5">
              Applies to all employees in {company?.name ?? 'your workspace'}. Breaks auto-track
              when visiting Veranda or Canteen.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">
                Shift Start Time (24h)
              </label>
              <input
                type="time"
                required
                value={shiftStartTime}
                onChange={(e) => setShiftStartTime(e.target.value)}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">
                Shift End Time (24h)
              </label>
              <input
                type="time"
                required
                value={shiftEndTime}
                onChange={(e) => setShiftEndTime(e.target.value)}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">
                Late Grace Period (minutes)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                required
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(Number(e.target.value))}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
              />
              <p className="mt-1 text-[10.5px] text-ink-400">
                Clock-ins after {shiftStartTime} + {graceMinutes}m are automatically marked Late.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">
                Half-Day Threshold (minutes)
              </label>
              <input
                type="number"
                min={60}
                max={600}
                required
                value={halfDayMinutes}
                onChange={(e) => setHalfDayMinutes(Number(e.target.value))}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
              />
              <p className="mt-1 text-[10.5px] text-ink-400">
                Clocking out with under {formatDurationCompact(halfDayMinutes)} net work marks Half
                Day.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">
                Offline Auto-Checkout Timeout (minutes)
              </label>
              <input
                type="number"
                min={10}
                max={120}
                required
                value={autoCheckoutMinutes}
                onChange={(e) => setAutoCheckoutMinutes(Number(e.target.value))}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
              />
              <p className="mt-1 text-[10.5px] text-ink-400">
                Auto-closes at last-seen time &amp; flags Missed Clock-Out if tab closes without
                clocking out.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">
                Company Timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-2 text-xs text-ink-900"
              >
                {!COMMON_TIMEZONES.includes(timezone) && (
                  <option value={timezone}>{timezone}</option>
                )}
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-ink-700 pt-1">
            <input
              type="checkbox"
              checked={promptOnFirstRoomJoin}
              onChange={(e) => setPromptOnFirstRoomJoin(e.target.checked)}
              className="rounded border-paper-300 accent-ink-900"
            />
            Prompt employees to clock in when they enter their first room of the day
          </label>

          <div className="pt-2">
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
            >
              {savingSettings ? 'Saving Policy...' : 'Save Shift & Attendance Policy'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
