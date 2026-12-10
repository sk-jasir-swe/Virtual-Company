'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Clock,
  Download,
  FileSignature,
  Plus,
  Printer,
  Timer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  CompanyDTO,
  MembershipDTO,
  ShiftTemplateDTO,
  TimesheetEntryDTO,
} from '@vo/shared';
import { cn } from '@/lib/cn';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHIFT_COLORS = ['#2B5B84', '#2F8F5B', '#B4690E', '#6D547E', '#B8423A', '#374151'];

// ============================================================================
// 1. MULTI-SHIFT ROSTER PANEL (Morning / Evening / Night / Support Shifts)
// ============================================================================
export function HrmsShiftRosterPanel({
  canManageHrms,
  directory,
  selfMembershipId,
  onFlash,
}: {
  canManageHrms: boolean;
  directory: MembershipDTO[];
  selfMembershipId: string;
  onFlash: (tone: 'ok' | 'err', text: string) => void;
}) {
  const [shifts, setShifts] = useState<ShiftTemplateDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Create form
  const [name, setName] = useState('');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('18:30');
  const [graceMinutes, setGraceMinutes] = useState(15);
  const [weekOffDays, setWeekOffDays] = useState<number[]>([0, 6]);
  const [color, setColor] = useState('#2B5B84');
  const [assigningShiftId, setAssigningShiftId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/hrms/shifts', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        setShifts((d.shifts ?? []) as ShiftTemplateDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const memberNameById = useMemo(
    () => new Map(directory.map((m) => [m.id, m.user.fullName])),
    [directory],
  );

  const myShift = useMemo(
    () => shifts.find((s) => s.assignedMembershipIds.includes(selfMembershipId)) ?? null,
    [shifts, selfMembershipId],
  );

  async function handleCreateShift(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/hrms/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          startTime,
          endTime,
          graceMinutes: Number(graceMinutes) || 0,
          weekOffDays,
          color,
          assignedMembershipIds: [],
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        onFlash('err', d.error ?? 'Failed to create shift');
        return;
      }
      if (d.shift) setShifts((prev) => [...prev, d.shift as ShiftTemplateDTO]);
      setName('');
      onFlash('ok', `Created shift "${d.shift?.name}"`);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleAssign(shift: ShiftTemplateDTO, memberId: string) {
    const prev = shifts;
    const exists = shift.assignedMembershipIds.includes(memberId);
    const nextIds = exists
      ? shift.assignedMembershipIds.filter((id) => id !== memberId)
      : [...shift.assignedMembershipIds, memberId];

    // 0ms Optimistic assignment (removes member from other shifts too)
    setShifts((curr) =>
      curr.map((s) => {
        if (s.id === shift.id) return { ...s, assignedMembershipIds: nextIds };
        if (!exists) {
          return {
            ...s,
            assignedMembershipIds: s.assignedMembershipIds.filter((id) => id !== memberId),
          };
        }
        return s;
      }),
    );

    const res = await fetch('/api/hrms/shifts', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: shift.id, assignedMembershipIds: nextIds }),
    });
    if (!res.ok) {
      setShifts(prev);
      onFlash('err', 'Failed to update shift roster');
    } else {
      onFlash('ok', exists ? 'Removed from shift' : `Assigned to ${shift.name}`);
    }
  }

  async function handleDeleteShift(id: string) {
    const prev = shifts;
    setShifts((curr) => curr.filter((s) => s.id !== id));
    onFlash('ok', 'Shift removed');
    const res = await fetch(`/api/hrms/shifts?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      setShifts(prev);
      onFlash('err', 'Failed to delete shift');
    }
  }

  return (
    <div className="space-y-4">
      {!canManageHrms && (
        <div className="rounded-lg border border-paper-300 bg-white p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
            My Assigned Shift
          </p>
          {myShift ? (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: myShift.color }}
              />
              <span className="text-sm font-semibold text-ink-900">{myShift.name}</span>
              <span className="font-mono text-xs text-ink-600">
                {myShift.startTime} – {myShift.endTime} (+{myShift.graceMinutes}m grace)
              </span>
              <span className="text-xs text-ink-500">
                Week Off: {myShift.weekOffDays.map((d) => DAY_LABELS[d]).join(', ') || 'None'}
              </span>
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-ink-600">
              You follow the default company shift schedule configured in Attendance Settings.
            </p>
          )}
        </div>
      )}

      {canManageHrms && (
        <form
          onSubmit={handleCreateShift}
          className="rounded-lg border border-paper-300 bg-white p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-ink-700" />
              <h2 className="text-xs font-semibold text-ink-900">
                Create Multi-Shift Roster Template
              </h2>
            </div>
            <span className="font-mono text-[10px] text-ink-400 hidden sm:inline">
              AUTO-APPLIED ON EMPLOYEE CLOCK-IN
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-ink-700 mb-1">Shift Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Morning Support / Night US Shift"
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">Start Time</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">End Time</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">Grace (min)</label>
              <input
                type="number"
                min={0}
                max={120}
                value={graceMinutes}
                onChange={(e) => setGraceMinutes(Number(e.target.value))}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-ink-600">Week Offs:</span>
              {DAY_LABELS.map((lbl, idx) => {
                const active = weekOffDays.includes(idx);
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      setWeekOffDays((prev) =>
                        active ? prev.filter((d) => d !== idx) : [...prev, idx].sort(),
                      )
                    }
                    className={cn(
                      'rounded border px-2 py-0.5 text-[10.5px] font-mono transition-colors',
                      active
                        ? 'border-ink-900 bg-ink-900 text-paper-50'
                        : 'border-paper-300 bg-paper-50 text-ink-600 hover:bg-paper-200',
                    )}
                  >
                    {lbl}
                  </button>
                );
              })}

              <div className="flex items-center gap-1 ml-2">
                {SHIFT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{ backgroundColor: c }}
                    className={cn(
                      'h-4 w-4 rounded-full border-2',
                      color === c ? 'border-ink-900 scale-110' : 'border-white',
                    )}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {saving ? 'Adding...' : 'Add Shift'}
            </button>
          </div>
        </form>
      )}

      {/* Shifts Grid */}
      <div className="grid md:grid-cols-2 gap-4">
        {loading ? (
          <p className="text-xs text-ink-400 col-span-full py-6 text-center">Loading shifts...</p>
        ) : shifts.length === 0 ? (
          <div className="col-span-full rounded-lg border border-dashed border-paper-300 bg-white p-8 text-center text-xs text-ink-500">
            No custom shifts created yet. Create Morning, Evening, or Night shifts above and assign
            team members.
          </div>
        ) : (
          shifts.map((shift) => {
            const isAssigning = assigningShiftId === shift.id;
            return (
              <div
                key={shift.id}
                className="rounded-lg border border-paper-300 bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: shift.color }}
                    />
                    <div className="min-w-0">
                      <h3 className="text-xs font-semibold text-ink-900 truncate">{shift.name}</h3>
                      <p className="font-mono text-[10.5px] text-ink-500">
                        {shift.startTime} – {shift.endTime} · +{shift.graceMinutes}m grace · Off:{' '}
                        {shift.weekOffDays.map((d) => DAY_LABELS[d]).join('/') || 'None'}
                      </p>
                    </div>
                  </div>
                  {canManageHrms && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setAssigningShiftId(isAssigning ? null : shift.id)}
                        className="inline-flex items-center gap-1 rounded border border-paper-300 bg-paper-50 px-2 py-1 text-[11px] font-medium text-ink-700 hover:bg-paper-200"
                      >
                        <Users className="h-3 w-3" />
                        {isAssigning ? 'Done' : 'Assign'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteShift(shift.id)}
                        className="rounded border border-paper-300 p-1 text-ink-400 hover:text-studio-brick"
                        title="Delete shift"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Assigned Members Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {shift.assignedMembershipIds.length === 0 ? (
                    <span className="text-[11px] text-ink-400">No employees assigned yet</span>
                  ) : (
                    shift.assignedMembershipIds.map((mid) => (
                      <span
                        key={mid}
                        className="inline-flex items-center gap-1 rounded-full border border-paper-300 bg-paper-50 px-2 py-0.5 text-[10.5px] text-ink-800"
                      >
                        {memberNameById.get(mid) ?? 'Employee'}
                        {canManageHrms && (
                          <button
                            type="button"
                            onClick={() => void handleToggleAssign(shift, mid)}
                            className="text-ink-400 hover:text-studio-brick"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </span>
                    ))
                  )}
                </div>

                {/* Quick Employee Picker */}
                {canManageHrms && isAssigning && (
                  <div className="border-t border-paper-200 pt-2.5 max-h-40 overflow-y-auto space-y-1">
                    {directory.map((m) => {
                      const assigned = shift.assignedMembershipIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => void handleToggleAssign(shift, m.id)}
                          className={cn(
                            'w-full flex items-center justify-between rounded px-2 py-1 text-xs text-left transition-colors',
                            assigned
                              ? 'bg-[#ECF6F0] text-studio-emerald font-medium'
                              : 'hover:bg-paper-100 text-ink-700',
                          )}
                        >
                          <span className="truncate">
                            {m.user.fullName}{' '}
                            <span className="text-[10.5px] opacity-70">({m.jobTitle})</span>
                          </span>
                          {assigned && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. PROJECT-WISE TIMESHEETS PANEL + CSV EXPORT
// ============================================================================
export function HrmsTimesheetsPanel({
  canManageHrms,
  selfMembershipId,
  onFlash,
}: {
  canManageHrms: boolean;
  selfMembershipId: string;
  onFlash: (tone: 'ok' | 'err', text: string) => void;
}) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [projectFilter, setProjectFilter] = useState('');
  const [entries, setEntries] = useState<TimesheetEntryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Entry form
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [projectName, setProjectName] = useState('');
  const [taskSummary, setTaskSummary] = useState('');
  const [hours, setHours] = useState('2');
  const [billable, setBillable] = useState(true);

  const load = useCallback(async (targetMonth: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/hrms/timesheets?month=${encodeURIComponent(targetMonth)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const d = await res.json();
        setEntries((d.entries ?? []) as TimesheetEntryDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(month);
  }, [month, load]);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!projectName.trim() || !taskSummary.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/hrms/timesheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          projectName: projectName.trim(),
          taskSummary: taskSummary.trim(),
          hours: Number(hours),
          billable,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        onFlash('err', d.error ?? 'Failed to log hours');
        return;
      }
      if (d.entry && date.startsWith(month)) {
        setEntries((prev) => [d.entry as TimesheetEntryDTO, ...prev]);
      }
      setTaskSummary('');
      onFlash('ok', `Logged ${hours}h on ${projectName.trim()}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReview(id: string, status: 'APPROVED' | 'REJECTED') {
    const prev = entries;
    setEntries((curr) => curr.map((e) => (e.id === id ? { ...e, status } : e)));
    onFlash('ok', `Timesheet ${status.toLowerCase()}`);
    const res = await fetch('/api/hrms/timesheets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (!res.ok) {
      setEntries(prev);
      onFlash('err', 'Failed to update timesheet');
    }
  }

  async function handleDelete(id: string) {
    const prev = entries;
    setEntries((curr) => curr.filter((e) => e.id !== id));
    onFlash('ok', 'Timesheet entry deleted');
    const res = await fetch(`/api/hrms/timesheets?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      setEntries(prev);
      onFlash('err', 'Failed to delete entry');
    }
  }

  const filtered = useMemo(() => {
    const q = projectFilter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.projectName.toLowerCase().includes(q) ||
        e.employeeName.toLowerCase().includes(q) ||
        e.taskSummary.toLowerCase().includes(q),
    );
  }, [entries, projectFilter]);

  const totalHours = filtered.reduce((s, e) => s + e.hours, 0);
  const billableHours = filtered.filter((e) => e.billable).reduce((s, e) => s + e.hours, 0);

  function exportCsv() {
    const header = [
      'Date',
      'Employee',
      'Department',
      'Project',
      'Task Summary',
      'Hours',
      'Billable',
      'Status',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((e) =>
      [
        e.date,
        e.employeeName,
        e.departmentName ?? '',
        e.projectName,
        e.taskSummary,
        e.hours,
        e.billable ? 'Yes' : 'No',
        e.status,
      ]
        .map(esc)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `timesheets-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-paper-300 bg-white p-3.5">
          <p className="font-mono text-[10px] uppercase text-ink-400">Total Logged</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink-900">
            {totalHours.toFixed(1)}h
          </p>
        </div>
        <div className="rounded-lg border border-paper-300 bg-white p-3.5">
          <p className="font-mono text-[10px] uppercase text-ink-400">Billable Hours</p>
          <p className="mt-1 font-mono text-xl font-semibold text-studio-emerald">
            {billableHours.toFixed(1)}h
          </p>
        </div>
        <div className="rounded-lg border border-paper-300 bg-white p-3.5">
          <p className="font-mono text-[10px] uppercase text-ink-400">Internal / Non-Billable</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink-700">
            {(totalHours - billableHours).toFixed(1)}h
          </p>
        </div>
        <div className="rounded-lg border border-paper-300 bg-white p-3.5">
          <p className="font-mono text-[10px] uppercase text-ink-400">Entries ({month})</p>
          <p className="mt-1 font-mono text-xl font-semibold text-ink-900">{filtered.length}</p>
        </div>
      </div>

      {/* Log Hours Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-lg border border-paper-300 bg-white p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-ink-700" />
          <h2 className="text-xs font-semibold text-ink-900">Log Project / Client Hours</h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded border border-paper-300 bg-paper-50 px-2 py-1.5 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-700 mb-1">
              Project / Client
            </label>
            <input
              type="text"
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Acme Web App"
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Work Done</label>
            <input
              type="text"
              required
              value={taskSummary}
              onChange={(e) => setTaskSummary(e.target.value)}
              placeholder="Built auth flow, fixed API bugs..."
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Hours</label>
            <input
              type="number"
              required
              step="0.25"
              min="0.25"
              max="24"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
            />
          </div>
          <div className="flex flex-col justify-end gap-1.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-700 cursor-pointer">
              <input
                type="checkbox"
                checked={billable}
                onChange={(e) => setBillable(e.target.checked)}
              />
              Billable
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-ink-900 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
            >
              {submitting ? 'Logging...' : '+ Log Hours'}
            </button>
          </div>
        </div>
      </form>

      {/* Filter & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-mono"
          />
          <input
            type="text"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            placeholder="Filter by project or employee..."
            className="rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs w-52 max-w-full"
          />
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-800 hover:bg-paper-100 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {/* Entries Table */}
      <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
              <tr>
                <th className="sticky-col bg-paper-50 px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Employee</th>
                <th className="px-3 py-2.5">Project</th>
                <th className="px-3 py-2.5">Summary</th>
                <th className="px-3 py-2.5 text-right">Hours</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-ink-400">
                    Loading timesheets...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-ink-400">
                    No hours logged for {month}.
                  </td>
                </tr>
              ) : (
                filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-paper-50/70">
                    <td className="sticky-col bg-white px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">
                      {e.date}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <p className="font-medium text-ink-900">{e.employeeName}</p>
                      {e.departmentName && (
                        <p className="text-[10px] text-ink-400">{e.departmentName}</p>
                      )}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="font-medium text-ink-900">{e.projectName}</span>
                      <span
                        className={cn(
                          'ml-1.5 rounded px-1 py-0.5 font-mono text-[9px]',
                          e.billable
                            ? 'bg-[#ECF6F0] text-studio-emerald'
                            : 'bg-paper-200 text-ink-600',
                        )}
                      >
                        {e.billable ? 'BILLABLE' : 'INTERNAL'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-ink-600 max-w-xs truncate">{e.taskSummary}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-ink-900">
                      {e.hours.toFixed(2)}h
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'rounded border px-1.5 py-0.5 font-mono text-[9.5px]',
                          e.status === 'APPROVED'
                            ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                            : e.status === 'REJECTED'
                              ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick'
                              : 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
                        )}
                      >
                        {e.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canManageHrms && e.status === 'SUBMITTED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleReview(e.id, 'APPROVED')}
                              title="Approve"
                              className="rounded border border-[#C1DFCE] bg-[#ECF6F0] p-1 text-studio-emerald hover:bg-[#DCF0E4]"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleReview(e.id, 'REJECTED')}
                              title="Reject"
                              className="rounded border border-[#E5B8B3] bg-[#FBEFED] p-1 text-studio-brick hover:bg-[#F7E0DC]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </>
                        )}
                        {(canManageHrms || e.membershipId === selfMembershipId) && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(e.id)}
                            title="Delete entry"
                            className="rounded p-1 text-ink-400 hover:text-studio-brick"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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
    </div>
  );
}

// ============================================================================
// 3. 1-CLICK OFFER LETTER & EXPERIENCE LETTER GENERATOR (PRINT / SAVE AS PDF)
// ============================================================================
export function HrmsLetterGeneratorPanel({
  company,
  directory,
  currency,
}: {
  company: CompanyDTO | null;
  directory: MembershipDTO[];
  currency: string;
}) {
  const [letterType, setLetterType] = useState<'OFFER' | 'EXPERIENCE'>('OFFER');
  const [selectedId, setSelectedId] = useState(() => directory[0]?.id ?? '');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lastWorkingDate, setLastWorkingDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [signatoryName, setSignatoryName] = useState('Head of People & HR');
  const [customClause, setCustomClause] = useState('');

  const emp = useMemo(
    () => directory.find((m) => m.id === selectedId) ?? directory[0] ?? null,
    [directory, selectedId],
  );

  const monthlyGross = emp
    ? (emp.hrProfile?.salaryStructure.basicMonthly ?? 0) +
      (emp.hrProfile?.salaryStructure.hraMonthly ?? 0) +
      (emp.hrProfile?.salaryStructure.specialAllowanceMonthly ?? 0)
    : 0;
  const annualCtc = monthlyGross * 12;
  const joiningDate = emp?.hrProfile?.joiningDate || emp?.joinedAt.slice(0, 10) || issueDate;
  const companyName = company?.name ?? 'Company';

  return (
    <div className="space-y-4">
      {/* Controls Bar (hidden when printing!) */}
      <div className="rounded-lg border border-paper-300 bg-white p-4 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSignature className="h-4 w-4 text-ink-700" />
            <h2 className="text-xs font-semibold text-ink-900">
              1-Click Offer &amp; Experience Letter Generator
            </h2>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-3.5 py-1.5 text-xs font-semibold text-paper-50 hover:bg-ink-700"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Letter Type</label>
            <select
              value={letterType}
              onChange={(e) => setLetterType(e.target.value as 'OFFER' | 'EXPERIENCE')}
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            >
              <option value="OFFER">Employment Offer Letter</option>
              <option value="EXPERIENCE">Experience &amp; Relieving Letter</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Employee</label>
            <select
              value={emp?.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
            >
              {directory.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user.fullName} ({m.jobTitle})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-ink-700 mb-1">Issue Date</label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
            />
          </div>
          {letterType === 'EXPERIENCE' ? (
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">
                Last Working Day
              </label>
              <input
                type="date"
                value={lastWorkingDate}
                onChange={(e) => setLastWorkingDate(e.target.value)}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-medium text-ink-700 mb-1">
                Authorized Signatory
              </label>
              <input
                type="text"
                value={signatoryName}
                onChange={(e) => setSignatoryName(e.target.value)}
                className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-medium text-ink-700 mb-1">
            Additional Note / Custom Clause (optional)
          </label>
          <input
            type="text"
            value={customClause}
            onChange={(e) => setCustomClause(e.target.value)}
            placeholder="e.g. Probation period is 3 months from date of joining..."
            className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Printable A4 Letterhead Preview */}
      {emp && (
        <article className="mx-auto max-w-[780px] rounded-lg border border-paper-300 bg-white p-6 sm:p-10 shadow-room print:shadow-none print:border-0 print:p-2 text-ink-900 space-y-6">
          {/* Letterhead */}
          <div className="border-b-2 border-ink-900 pb-4 flex items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-ink-900">{companyName}</h1>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink-500 mt-0.5">
                Human Resources Department · Official Letterhead
              </p>
            </div>
            <div className="text-right font-mono text-[11px] text-ink-600">
              <p>Date: {issueDate}</p>
              {emp.hrProfile?.employeeCode && <p>Ref: {emp.hrProfile.employeeCode}</p>}
            </div>
          </div>

          <div className="text-center">
            <h2 className="text-sm font-bold uppercase tracking-[0.1em] underline underline-offset-4">
              {letterType === 'OFFER'
                ? 'Letter of Employment Offer'
                : 'Experience & Relieving Certificate'}
            </h2>
          </div>

          {letterType === 'OFFER' ? (
            <div className="space-y-4 text-xs sm:text-[13px] leading-relaxed text-ink-800">
              <p>
                Dear <strong>{emp.user.fullName}</strong>,
              </p>
              <p>
                We are pleased to offer you the position of <strong>{emp.jobTitle}</strong>
                {emp.department ? ` in the ${emp.department.name} department` : ''} at{' '}
                <strong>{companyName}</strong>. Your expected date of joining is{' '}
                <strong>{joiningDate}</strong>, working from{' '}
                <strong>{emp.hrProfile?.workLocation || 'Remote'}</strong> (
                {(emp.hrProfile?.employmentType ?? 'FULL_TIME').replace('_', ' ')}).
              </p>

              {monthlyGross > 0 && (
                <div className="rounded-md border border-paper-300 bg-paper-50 p-4 space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-500">
                    Compensation Summary ({currency})
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    <span>Basic Monthly Pay:</span>
                    <span className="font-mono text-right">
                      {currency} {(emp.hrProfile?.salaryStructure.basicMonthly ?? 0).toLocaleString()}
                    </span>
                    <span>House Rent Allowance (HRA):</span>
                    <span className="font-mono text-right">
                      {currency} {(emp.hrProfile?.salaryStructure.hraMonthly ?? 0).toLocaleString()}
                    </span>
                    <span>Special Allowance:</span>
                    <span className="font-mono text-right">
                      {currency}{' '}
                      {(emp.hrProfile?.salaryStructure.specialAllowanceMonthly ?? 0).toLocaleString()}
                    </span>
                    <span className="font-semibold border-t border-paper-300 pt-1">
                      Gross Monthly / Annual CTC:
                    </span>
                    <span className="font-mono font-semibold text-right border-t border-paper-300 pt-1">
                      {currency} {monthlyGross.toLocaleString()}/mo ({currency}{' '}
                      {annualCtc.toLocaleString()}/yr)
                    </span>
                  </div>
                </div>
              )}

              <p>
                You will be governed by {companyName}&apos;s workplace policies, confidentiality
                terms, and attendance guidelines accessible anytime inside your HRMS portal.
              </p>
              {customClause.trim() && <p>{customClause.trim()}</p>}
              <p>
                We are excited to welcome you aboard and look forward to building great work
                together.
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-xs sm:text-[13px] leading-relaxed text-ink-800">
              <p className="font-semibold">TO WHOMSOEVER IT MAY CONCERN,</p>
              <p>
                This is to certify that <strong>{emp.user.fullName}</strong>
                {emp.hrProfile?.employeeCode ? ` (Employee ID: ${emp.hrProfile.employeeCode})` : ''}{' '}
                was employed with <strong>{companyName}</strong> from <strong>{joiningDate}</strong>{' '}
                to <strong>{lastWorkingDate}</strong>.
              </p>
              <p>
                At the time of relieving, their designation was <strong>{emp.jobTitle}</strong>
                {emp.department ? ` (${emp.department.name} Department)` : ''}. During their tenure
                with us, we found them sincere, collaborative, and committed to their
                responsibilities.
              </p>
              <p>
                They have been relieved of all duties and obligations with effect from close of
                business on <strong>{lastWorkingDate}</strong>.
              </p>
              {customClause.trim() && <p>{customClause.trim()}</p>}
              <p>We wish {emp.user.fullName} every success in their future endeavors.</p>
            </div>
          )}

          {/* Signatures */}
          <div className="pt-8 grid grid-cols-2 gap-8 text-xs">
            <div>
              <p className="text-ink-500">For {companyName},</p>
              <div className="mt-10 border-t border-ink-400 pt-1.5">
                <p className="font-semibold text-ink-900">{signatoryName}</p>
                <p className="text-[11px] text-ink-500">{companyName} · Authorized Signatory</p>
              </div>
            </div>
            {letterType === 'OFFER' && (
              <div>
                <p className="text-ink-500">Accepted &amp; Agreed:</p>
                <div className="mt-10 border-t border-ink-400 pt-1.5">
                  <p className="font-semibold text-ink-900">{emp.user.fullName}</p>
                  <p className="text-[11px] text-ink-500">Candidate Signature &amp; Date</p>
                </div>
              </div>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
