'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  Check,
  Clock,
  Coffee,
  Download,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  type AttendanceRecordDTO,
  type AttendanceSettings,
  type AttendanceStatus,
  type CompanyDTO,
  type CompanyHolidayDTO,
  type EmployeeStatus,
  type LeaveRequestDTO,
} from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { formatDurationCompact } from '@/components/office/AttendanceModal';
import { cn, STATUS_META } from '@/lib/cn';
import { downloadCsv } from '@/lib/csvExport';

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
  ON_LEAVE: 'border-[#D7CBE8] bg-[#F5F1FA] text-[#6D547E]',
  HOLIDAY: 'border-[#C6D5C4] bg-[#F1F5F0] text-[#2E5438]',
  WEEK_OFF: 'border-paper-300 bg-paper-100 text-ink-500',
  ABSENT: 'border-[#E5C5C1] bg-[#FBEFED] text-studio-brick',
};

const WEEKDAYS = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
];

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
  const [view, setView] = useState<'daily' | 'monthly' | 'leaves' | 'settings'>('daily');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const [daily, setDaily] = useState<DailyPayload | null>(null);
  const [monthlySummary, setMonthlySummary] = useState<MonthlySummaryRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestDTO[]>([]);
  const [holidays, setHolidays] = useState<CompanyHolidayDTO[]>([]);
  const [newHolidayDate, setNewHolidayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newHolidayName, setNewHolidayName] = useState('');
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
  const [weekOffDays, setWeekOffDays] = useState<number[]>(initialSettings.weekOffDays ?? [0, 6]);
  const [minBreakMinutes, setMinBreakMinutes] = useState(initialSettings.minBreakMinutes ?? 5);
  const [maxBreakMinutes, setMaxBreakMinutes] = useState(initialSettings.maxBreakMinutes ?? 30);
  const [maxDailyBreakMinutes, setMaxDailyBreakMinutes] = useState(
    initialSettings.maxDailyBreakMinutes ?? 60,
  );
  const [maxBreaksPerDay, setMaxBreaksPerDay] = useState(initialSettings.maxBreaksPerDay ?? 4);
  const [paidBreakMinutes, setPaidBreakMinutes] = useState(initialSettings.paidBreakMinutes ?? 30);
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
        if (Array.isArray(s.weekOffDays)) setWeekOffDays(s.weekOffDays);
        if (typeof s.minBreakMinutes === 'number') setMinBreakMinutes(s.minBreakMinutes);
        if (typeof s.maxBreakMinutes === 'number') setMaxBreakMinutes(s.maxBreakMinutes);
        if (typeof s.maxDailyBreakMinutes === 'number') {
          setMaxDailyBreakMinutes(s.maxDailyBreakMinutes);
        }
        if (typeof s.maxBreaksPerDay === 'number') setMaxBreaksPerDay(s.maxBreaksPerDay);
        if (typeof s.paidBreakMinutes === 'number') setPaidBreakMinutes(s.paidBreakMinutes);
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

  const loadLeavesAndHolidays = useCallback(async () => {
    setLoadingSheet(true);
    setError('');
    try {
      const [lRes, hRes] = await Promise.all([
        fetch('/api/admin/leaves', { cache: 'no-store' }),
        fetch('/api/admin/holidays', { cache: 'no-store' }),
      ]);
      if (lRes.ok) {
        const d = await lRes.json();
        setLeaves((d.leaves ?? []) as LeaveRequestDTO[]);
      }
      if (hRes.ok) {
        const d = await hRes.json();
        setHolidays((d.holidays ?? []) as CompanyHolidayDTO[]);
      }
    } finally {
      setLoadingSheet(false);
    }
  }, []);

  useEffect(() => {
    if (view === 'daily') {
      void loadDaily(selectedDate);
    } else if (view === 'monthly') {
      void loadMonthly(selectedMonth);
    } else if (view === 'leaves') {
      void loadLeavesAndHolidays();
    }
  }, [view, selectedDate, selectedMonth, refreshSignal, loadDaily, loadMonthly, loadLeavesAndHolidays]);

  async function handleReviewLeave(leaveId: string, decision: 'APPROVE' | 'REJECT') {
    setLeaves((prev) =>
      prev.map((l) =>
        l.id === leaveId ? { ...l, status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' } : l,
      ),
    );
    const res = await fetch('/api/admin/leaves', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leaveId, decision }),
    });
    if (!res.ok) {
      onFlash('err', 'Failed to review leave request');
      void loadLeavesAndHolidays();
      return;
    }
    onFlash('ok', decision === 'APPROVE' ? 'Leave approved (synced to attendance)' : 'Leave declined');
  }

  async function handleAddHoliday(e: FormEvent) {
    e.preventDefault();
    if (!newHolidayName.trim()) return;
    const res = await fetch('/api/admin/holidays', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: newHolidayDate, name: newHolidayName.trim(), isOptional: false }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFlash('err', data.error ?? 'Failed to add holiday');
      return;
    }
    setNewHolidayName('');
    if (data.holiday) {
      const h = data.holiday as CompanyHolidayDTO;
      setHolidays((prev) =>
        [...prev.filter((x) => x.date !== h.date), h].sort((a, b) => a.date.localeCompare(b.date)),
      );
    }
    onFlash('ok', 'Public holiday added');
  }

  async function handleDeleteHoliday(id: string) {
    setHolidays((prev) => prev.filter((h) => h.id !== id));
    await fetch(`/api/admin/holidays?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(
      () => {},
    );
    onFlash('ok', 'Holiday removed');
  }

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
              weekOffDays,
              minBreakMinutes: Number(minBreakMinutes),
              maxBreakMinutes: Number(maxBreakMinutes),
              maxDailyBreakMinutes: Number(maxDailyBreakMinutes),
              maxBreaksPerDay: Number(maxBreaksPerDay),
              paidBreakMinutes: Number(paidBreakMinutes),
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
      <div className="rounded-lg border border-paper-300 bg-white p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-0.5 rounded-md border border-paper-300 bg-paper-50 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setView('daily')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-2.5 sm:px-3 py-1.5 font-medium whitespace-nowrap shrink-0 transition-colors',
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
              'inline-flex items-center gap-1.5 rounded px-2.5 sm:px-3 py-1.5 font-medium whitespace-nowrap shrink-0 transition-colors',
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
            onClick={() => setView('leaves')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-2.5 sm:px-3 py-1.5 font-medium whitespace-nowrap shrink-0 transition-colors',
              view === 'leaves'
                ? 'bg-ink-900 text-paper-50 shadow-sm'
                : 'text-ink-600 hover:text-ink-900',
            )}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Leaves &amp; Holidays
          </button>
          <button
            type="button"
            onClick={() => setView('settings')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded px-2.5 sm:px-3 py-1.5 font-medium whitespace-nowrap shrink-0 transition-colors',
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
                  <th className="sticky-col bg-paper-50 px-3 sm:px-4 py-2.5">Employee</th>
                  <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Live Office</th>
                  <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Check In</th>
                  <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Check Out</th>
                  <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Break</th>
                  <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Net Work</th>
                  <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Status</th>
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
                      <td className="sticky-col bg-white px-3 sm:px-4 py-2.5 whitespace-nowrap">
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
                <th className="sticky-col bg-paper-50 px-3 sm:px-4 py-2.5">Employee</th>
                <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Days</th>
                <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Present</th>
                <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Late</th>
                <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Half Day</th>
                <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Missed Out</th>
                <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Total Breaks</th>
                <th className="px-3 sm:px-4 py-2.5 whitespace-nowrap">Total Net Work</th>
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
                    <td className="sticky-col bg-white px-3 sm:px-4 py-2.5 whitespace-nowrap">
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

      {/* VIEW 2.5: LEAVES & COMPANY HOLIDAYS */}
      {view === 'leaves' && (
        <div className="space-y-5">
          <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-ink-900">
                Employee Leave Requests ({leaves.filter((l) => l.status === 'PENDING').length} Pending)
              </h2>
              <button
                type="button"
                disabled={leaves.length === 0}
                onClick={() => {
                  downloadCsv(
                    `leave-requests-${new Date().toISOString().slice(0, 10)}.csv`,
                    [
                      'Employee',
                      'Leave Type',
                      'Start Date',
                      'End Date',
                      'Days',
                      'Status',
                      'Reason',
                      'Submitted At',
                    ],
                    leaves.map((l) => [
                      l.member?.fullName ?? '',
                      l.type,
                      l.startDate,
                      l.endDate,
                      l.daysCount,
                      l.status,
                      l.reason,
                      l.createdAt ? new Date(l.createdAt).toISOString().slice(0, 10) : '',
                    ]),
                  );
                  onFlash('ok', `Exported ${leaves.length} leave request(s) to CSV`);
                }}
                className="inline-flex items-center gap-1 rounded border border-paper-300 bg-paper-50 px-2.5 py-1 text-[11px] font-medium text-ink-800 hover:bg-paper-200 disabled:opacity-45"
              >
                <Download className="h-3 w-3" />
                Export CSV
              </button>
            </div>
            {leaves.length === 0 ? (
              <p className="text-xs text-ink-400 py-4 text-center">No leave requests yet.</p>
            ) : (
              <div className="space-y-2">
                {leaves.map((l) => (
                  <div
                    key={l.id}
                    className="rounded-md border border-paper-200 bg-paper-50/50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink-900">
                          {l.member?.fullName ?? 'Employee'}
                        </span>
                        <span className="rounded border border-paper-300 bg-white px-1.5 py-0.5 font-mono text-[10px]">
                          {l.type}
                        </span>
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
                      <p className="mt-0.5 text-[11px] text-ink-600">{l.reason}</p>
                    </div>
                    {l.status === 'PENDING' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleReviewLeave(l.id, 'REJECT')}
                          className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2.5 py-1 text-xs text-ink-700 hover:bg-paper-100"
                        >
                          <X className="h-3 w-3" /> Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReviewLeave(l.id, 'APPROVE')}
                          className="inline-flex items-center gap-1 rounded bg-[#2F8F5B] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#26784B]"
                        >
                          <Check className="h-3 w-3" /> Approve
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-3">
            <h2 className="text-xs font-semibold text-ink-900">
              Company Public Holidays (Auto-Marked on Attendance Sheet)
            </h2>
            <form onSubmit={handleAddHoliday} className="flex flex-wrap gap-2">
              <input
                type="date"
                required
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
                className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={newHolidayName}
                onChange={(e) => setNewHolidayName(e.target.value)}
                placeholder="Holiday name (e.g. Diwali, Independence Day, New Year)"
                className="flex-1 min-w-[200px] rounded border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add Holiday
              </button>
            </form>

            {holidays.length === 0 ? (
              <p className="text-xs text-ink-400">No holidays added yet.</p>
            ) : (
              <div className="divide-y divide-paper-200 border border-paper-200 rounded-md">
                {holidays.map((h) => (
                  <div
                    key={h.id}
                    className="px-3.5 py-2 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-mono text-ink-500 mr-3">{h.date}</span>
                      <span className="font-medium text-ink-900">{h.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteHoliday(h.id)}
                      className="p-1 text-ink-400 hover:text-studio-brick"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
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

          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1.5">
              Weekly Off Days (Never marked Absent)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((w) => {
                const active = weekOffDays.includes(w.day);
                return (
                  <button
                    key={w.day}
                    type="button"
                    onClick={() =>
                      setWeekOffDays((prev) =>
                        prev.includes(w.day) ? prev.filter((d) => d !== w.day) : [...prev, w.day],
                      )
                    }
                    className={cn(
                      'rounded border px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'bg-ink-900 border-ink-900 text-paper-50'
                        : 'bg-paper-50 border-paper-300 text-ink-600 hover:bg-paper-200',
                    )}
                  >
                    {w.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* HRMS Break Time Configuration */}
          <div className="rounded-lg border border-[#DFCEBC] bg-[#FAF4ED]/70 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Coffee className="h-4 w-4 text-[#7F5225]" />
              <div>
                <h3 className="text-xs font-semibold text-ink-900">
                  Employee Break Time Configuration
                </h3>
                <p className="text-[11px] text-ink-500">
                  Controls the &ldquo;Take a Break&rdquo; timer, minimum break length, and daily break limits.
                </p>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink-700 mb-1">
                  Minimum Break Time (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  required
                  value={minBreakMinutes}
                  onChange={(e) => setMinBreakMinutes(Number(e.target.value))}
                  className="w-full rounded-md border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900 font-mono"
                />
                <p className="mt-1 text-[10px] text-ink-500">
                  Minimum duration per break (0 = no minimum).
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-700 mb-1">
                  Max Single Break (minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  required
                  value={maxBreakMinutes}
                  onChange={(e) => setMaxBreakMinutes(Number(e.target.value))}
                  className="w-full rounded-md border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900 font-mono"
                />
                <p className="mt-1 text-[10px] text-ink-500">
                  Flags timer red if one break crosses this limit.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-700 mb-1">
                  Max Daily Break Total (minutes)
                </label>
                <input
                  type="number"
                  min={10}
                  max={240}
                  required
                  value={maxDailyBreakMinutes}
                  onChange={(e) => setMaxDailyBreakMinutes(Number(e.target.value))}
                  className="w-full rounded-md border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900 font-mono"
                />
                <p className="mt-1 text-[10px] text-ink-500">
                  Total break allowance allowed across a full shift.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-700 mb-1">
                  Max Breaks per Day
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  required
                  value={maxBreaksPerDay}
                  onChange={(e) => setMaxBreaksPerDay(Number(e.target.value))}
                  className="w-full rounded-md border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-700 mb-1">
                  Paid Break Allowance (minutes)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={paidBreakMinutes}
                  onChange={(e) => setPaidBreakMinutes(Number(e.target.value))}
                  className="w-full rounded-md border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900 font-mono"
                />
              </div>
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
