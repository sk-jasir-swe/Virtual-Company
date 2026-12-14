'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckSquare, ClipboardList, Plus, Square, Trash2, Users, X } from 'lucide-react';
import type { StandupEntryDTO, StandupTaskItemDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

interface StandupTasksModalProps {
  open: boolean;
  onClose: () => void;
}

export function StandupTasksModal({ open, onClose }: StandupTasksModalProps) {
  const [tab, setTab] = useState<'mine' | 'team'>('mine');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [entries, setEntries] = useState<StandupEntryDTO[]>([]);
  const [planToday, setPlanToday] = useState('');
  const [completedSummary, setCompletedSummary] = useState('');
  const [blockers, setBlockers] = useState('');
  const [tasks, setTasks] = useState<StandupTaskItemDTO[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEscapeKey(open, onClose);

  const loadStandups = useCallback(async (targetDate: string) => {
    try {
      const res = await fetch(`/api/standups?date=${encodeURIComponent(targetDate)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      setEntries((data.entries ?? []) as StandupEntryDTO[]);
      const mine = data.mine as StandupEntryDTO | null;
      setPlanToday(mine?.planToday ?? '');
      setCompletedSummary(mine?.completedSummary ?? '');
      setBlockers(mine?.blockers ?? '');
      setTasks(mine?.tasks ?? []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadStandups(date);
    }
  }, [open, date, loadStandups]);

  if (!open) return null;

  async function saveStandup(nextTasks = tasks) {
    setSaving(true);
    setSavedNotice('');
    try {
      const res = await fetch('/api/standups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          planToday,
          completedSummary,
          blockers,
          tasks: nextTasks,
        }),
      });
      if (res.ok) {
        setSavedNotice('Saved & shared with your team');
        setTimeout(() => setSavedNotice(''), 2500);
        void loadStandups(date);
      }
    } finally {
      setSaving(false);
    }
  }

  function handleAddTask(e: FormEvent) {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return;
    const next: StandupTaskItemDTO[] = [
      ...tasks,
      { id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, title, done: false },
    ];
    setTasks(next);
    setNewTaskTitle('');
    void saveStandup(next);
  }

  function toggleTask(id: string) {
    const next = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    setTasks(next);
    void saveStandup(next);
  }

  function removeTask(id: string) {
    const next = tasks.filter((t) => t.id !== id);
    setTasks(next);
    void saveStandup(next);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Daily Standup and Quick Tasks"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] rounded-lg border border-paper-300 bg-white shadow-dock flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-paper-300 bg-paper-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-studio-emerald" />
            <div>
              <h2 className="text-sm font-semibold text-ink-900">Daily Standup &amp; Quick Tasks</h2>
              <p className="text-[11px] text-ink-500">
                Share your focus for the day &amp; track tasks with your remote team.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded border border-paper-300 bg-white px-2 py-1 font-mono text-[11px] text-ink-800"
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="px-5 pt-3 border-b border-paper-200 flex items-center gap-4 bg-white">
          <button
            type="button"
            onClick={() => setTab('mine')}
            className={cn(
              'pb-2.5 text-xs font-medium border-b-2 transition-colors',
              tab === 'mine'
                ? 'border-ink-900 text-ink-900'
                : 'border-transparent text-ink-500 hover:text-ink-900',
            )}
          >
            My Standup &amp; Tasks
          </button>
          <button
            type="button"
            onClick={() => setTab('team')}
            className={cn(
              'pb-2.5 text-xs font-medium border-b-2 transition-colors inline-flex items-center gap-1.5',
              tab === 'team'
                ? 'border-ink-900 text-ink-900'
                : 'border-transparent text-ink-500 hover:text-ink-900',
            )}
          >
            <Users className="h-3.5 w-3.5" />
            Team Feed ({entries.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {tab === 'mine' ? (
            <>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-ink-700 mb-1">
                    What are you working on today?
                  </label>
                  <textarea
                    rows={2}
                    value={planToday}
                    onChange={(e) => setPlanToday(e.target.value)}
                    placeholder="e.g. Shipping API optimizations and reviewing PR #42"
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-ink-700 mb-1">
                      Completed / End-of-Day Summary
                    </label>
                    <textarea
                      rows={2}
                      value={completedSummary}
                      onChange={(e) => setCompletedSummary(e.target.value)}
                      placeholder="What shipped today?"
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-ink-700 mb-1">
                      Blockers / Need Help With
                    </label>
                    <textarea
                      rows={2}
                      value={blockers}
                      onChange={(e) => setBlockers(e.target.value)}
                      placeholder="Optional — tag a teammate or blocker"
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-studio-emerald">{savedNotice}</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveStandup()}
                    className="rounded-md bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Standup'}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-paper-200 space-y-2.5">
                <p className="text-xs font-semibold text-ink-900">Quick Daily Tasks</p>
                <form onSubmit={handleAddTask} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add a quick task..."
                    className="flex-1 rounded border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>

                <div className="space-y-1.5">
                  {tasks.length === 0 ? (
                    <p className="text-xs text-ink-400">No tasks added for {date}.</p>
                  ) : (
                    tasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2 rounded border border-paper-200 bg-paper-50/60 px-2.5 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => toggleTask(t.id)}
                          className="flex items-center gap-2 text-left text-xs text-ink-800 flex-1 min-w-0"
                        >
                          {t.done ? (
                            <CheckSquare className="h-3.5 w-3.5 text-studio-emerald shrink-0" />
                          ) : (
                            <Square className="h-3.5 w-3.5 text-ink-400 shrink-0" />
                          )}
                          <span className={cn('truncate', t.done && 'line-through text-ink-400')}>
                            {t.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeTask(t.id)}
                          className="text-ink-400 hover:text-studio-brick"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          ) : entries.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-400">
              No team standups posted for {date} yet.
            </p>
          ) : (
            <div className="space-y-3">
              {entries.map((e) => (
                <div
                  key={e.id}
                  className="rounded-lg border border-paper-300 bg-paper-50/50 p-3.5 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <Avatar
                      name={e.member?.fullName ?? 'Member'}
                      avatarUrl={e.member?.avatarUrl ?? null}
                      seed={e.membershipId}
                      size="xs"
                    />
                    <div>
                      <p className="text-xs font-semibold text-ink-900">
                        {e.member?.fullName ?? 'Employee'}
                      </p>
                      <p className="text-[10px] text-ink-500">
                        {e.member?.roleName}
                        {e.member?.departmentName ? ` · ${e.member.departmentName}` : ''}
                      </p>
                    </div>
                  </div>
                  {e.planToday && (
                    <p className="text-xs text-ink-800">
                      <strong className="text-ink-500 font-medium">Focus:</strong> {e.planToday}
                    </p>
                  )}
                  {e.completedSummary && (
                    <p className="text-xs text-studio-emerald">
                      <strong className="font-medium">Done:</strong> {e.completedSummary}
                    </p>
                  )}
                  {e.blockers && (
                    <p className="text-xs text-studio-brick">
                      <strong className="font-medium">Blocker:</strong> {e.blockers}
                    </p>
                  )}
                  {e.tasks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {e.tasks.map((t) => (
                        <span
                          key={t.id}
                          className={cn(
                            'rounded border px-2 py-0.5 text-[10.5px]',
                            t.done
                              ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald line-through'
                              : 'border-paper-300 bg-white text-ink-700',
                          )}
                        >
                          {t.title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
