'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Check,
  CheckSquare,
  FileText,
  Lock,
  Plus,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import type { RoomNoteActionItemDTO, RoomNoteDTO, RoomPollDTO } from '@vo/shared';
import { cn } from '@/lib/cn';

interface RoomNotesPanelProps {
  roomId: string;
  roomName: string;
  liveNoteUpdate: { roomId: string; note: RoomNoteDTO } | null;
  demoMode?: boolean;
  demoNote?: RoomNoteDTO | null;
  onDemoNoteSave?: (roomId: string, content: string, actionItems: RoomNoteActionItemDTO[]) => void;
}

export function RoomNotesPanel({
  roomId,
  roomName,
  liveNoteUpdate,
  demoMode = false,
  demoNote = null,
  onDemoNoteSave,
}: RoomNotesPanelProps) {
  const [content, setContent] = useState('');
  const [actionItems, setActionItems] = useState<RoomNoteActionItemDTO[]>([]);
  const [updatedByName, setUpdatedByName] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('');

  const loadNote = useCallback(async () => {
    if (demoMode) {
      setContent(demoNote?.content ?? '');
      setActionItems(demoNote?.actionItems ?? []);
      setUpdatedByName(demoNote?.updatedByName ?? 'Meridian Demo');
      setUpdatedAt(demoNote?.updatedAt ?? new Date().toISOString());
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/notes`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const d = await res.json();
        if (d.note) {
          setContent(d.note.content ?? '');
          setActionItems(d.note.actionItems ?? []);
          setUpdatedByName(d.note.updatedByName ?? '');
          setUpdatedAt(d.note.updatedAt ?? '');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [roomId, demoMode, demoNote]);

  useEffect(() => {
    void loadNote();
  }, [loadNote]);

  // Apply real-time SSE updates from other participants in the room
  useEffect(() => {
    if (!liveNoteUpdate || liveNoteUpdate.roomId !== roomId) return;
    setContent(liveNoteUpdate.note.content ?? '');
    setActionItems(liveNoteUpdate.note.actionItems ?? []);
    setUpdatedByName(liveNoteUpdate.note.updatedByName ?? '');
    setUpdatedAt(liveNoteUpdate.note.updatedAt ?? '');
  }, [liveNoteUpdate, roomId]);

  async function persist(nextContent: string, nextItems: RoomNoteActionItemDTO[]) {
    if (demoMode) {
      setUpdatedByName('You (Demo)');
      setUpdatedAt(new Date().toISOString());
      onDemoNoteSave?.(roomId, nextContent, nextItems);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/notes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: nextContent, actionItems: nextItems }),
      });
      if (res.ok) {
        const d = await res.json();
        if (d.note) {
          setUpdatedByName(d.note.updatedByName ?? '');
          setUpdatedAt(d.note.updatedAt ?? '');
        }
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 1800);
      }
    } finally {
      setSaving(false);
    }
  }

  function handleAddAction(e: FormEvent) {
    e.preventDefault();
    const text = newTaskText.trim();
    if (!text) return;
    const item: RoomNoteActionItemDTO = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      done: false,
      assigneeName: newTaskAssignee.trim(),
    };
    const next = [...actionItems, item];
    setActionItems(next);
    setNewTaskText('');
    setNewTaskAssignee('');
    void persist(content, next);
  }

  function handleToggleAction(id: string) {
    const next = actionItems.map((it) => (it.id === id ? { ...it, done: !it.done } : it));
    setActionItems(next);
    void persist(content, next);
  }

  function handleDeleteAction(id: string) {
    const next = actionItems.filter((it) => it.id !== id);
    setActionItems(next);
    void persist(content, next);
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center font-mono text-[11px] text-ink-400">
        Loading room notes...
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
      {/* Shared Meeting Minutes Notepad */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-500">
            <FileText className="h-3.5 w-3.5" />
            Meeting Minutes (MoM)
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void persist(content, actionItems)}
            className="inline-flex items-center gap-1 rounded bg-ink-900 px-2.5 py-1 text-[11px] font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
          >
            {savedNotice ? (
              <>
                <Check className="h-3 w-3 text-[#6EE7B7]" /> Saved
              </>
            ) : (
              <>
                <Save className="h-3 w-3" /> {saving ? 'Saving...' : 'Save'}
              </>
            )}
          </button>
        </div>

        <textarea
          rows={7}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={`Shared notes, agenda, and decisions for ${roomName}...`}
          className="w-full rounded-md border border-paper-300 bg-paper-50/70 p-2.5 text-xs text-ink-900 placeholder:text-ink-400 focus:bg-white focus:border-ink-900 focus:outline-none leading-relaxed"
        />
        {updatedByName && (
          <p className="font-mono text-[9.5px] text-ink-400">
            Last edited by {updatedByName}
            {updatedAt ? ` · ${new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
          </p>
        )}
      </div>

      {/* Action Items Checklist */}
      <div className="border-t border-paper-200 pt-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-500">
            Action Items ({actionItems.filter((i) => i.done).length}/{actionItems.length})
          </span>
        </div>

        <form onSubmit={handleAddAction} className="space-y-1.5">
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              placeholder="Add follow-up action item..."
              className="flex-1 rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newTaskText.trim()}
              className="rounded bg-ink-900 px-2.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            type="text"
            value={newTaskAssignee}
            onChange={(e) => setNewTaskAssignee(e.target.value)}
            placeholder="Owner (optional, e.g. Rohan)"
            className="w-full rounded border border-paper-200 bg-paper-50 px-2.5 py-1 text-[11px] text-ink-700 placeholder:text-ink-400 focus:bg-white focus:border-ink-900 focus:outline-none"
          />
        </form>

        <div className="space-y-1.5">
          {actionItems.length === 0 ? (
            <p className="text-[11px] text-ink-400 py-2 text-center">
              No action items yet. Decisions &amp; tasks saved here persist in MongoDB.
            </p>
          ) : (
            actionItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-md border border-paper-200 bg-paper-50/70 px-2.5 py-2"
              >
                <button
                  type="button"
                  onClick={() => handleToggleAction(item.id)}
                  className="flex items-start gap-2 text-left flex-1 min-w-0"
                >
                  {item.done ? (
                    <CheckSquare className="h-3.5 w-3.5 text-studio-emerald shrink-0 mt-0.5" />
                  ) : (
                    <Square className="h-3.5 w-3.5 text-ink-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-xs leading-snug',
                        item.done ? 'line-through text-ink-400' : 'text-ink-800',
                      )}
                    >
                      {item.text}
                    </p>
                    {item.assigneeName && (
                      <span className="inline-block mt-0.5 font-mono text-[9.5px] text-ink-500">
                        @{item.assigneeName}
                      </span>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteAction(item.id)}
                  className="text-ink-400 hover:text-studio-brick p-0.5 shrink-0"
                  title="Remove item"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

interface RoomPollsPanelProps {
  roomId: string;
  selfMembershipId: string;
  livePollUpdate: { roomId: string; poll: RoomPollDTO } | null;
  demoMode?: boolean;
  demoPolls?: RoomPollDTO[];
  onDemoPollsChange?: (roomId: string, nextPolls: RoomPollDTO[]) => void;
}

export function RoomPollsPanel({
  roomId,
  selfMembershipId,
  livePollUpdate,
  demoMode = false,
  demoPolls,
  onDemoPollsChange,
}: RoomPollsPanelProps) {
  const [polls, setPolls] = useState<RoomPollDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['Yes', 'No']);
  const [allowMultiple, setAllowMultiple] = useState(false);

  const loadPolls = useCallback(async () => {
    if (demoMode) {
      setPolls(demoPolls ?? []);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/polls`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const d = await res.json();
        setPolls((d.polls ?? []) as RoomPollDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, [roomId, demoMode, demoPolls]);

  useEffect(() => {
    void loadPolls();
  }, [loadPolls]);

  useEffect(() => {
    if (!livePollUpdate || livePollUpdate.roomId !== roomId) return;
    const incoming = livePollUpdate.poll;
    setPolls((prev) => {
      const idx = prev.findIndex((p) => p.id === incoming.id);
      if (idx === -1) return [incoming, ...prev];
      const next = [...prev];
      next[idx] = incoming;
      return next;
    });
  }, [livePollUpdate, roomId]);

  async function handleCreatePoll(e: FormEvent) {
    e.preventDefault();
    const cleaned = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim() || cleaned.length < 2 || creating) return;
    if (demoMode) {
      const created: RoomPollDTO = {
        id: `demo-poll-${Date.now()}`,
        companyId: 'demo-company',
        roomId,
        createdByMembershipId: selfMembershipId,
        createdByName: 'You',
        question: question.trim(),
        allowMultiple,
        closed: false,
        createdAt: new Date().toISOString(),
        options: cleaned.map((label, idx) => ({
          id: `opt-${Date.now()}-${idx}`,
          label,
          voterMembershipIds: [],
        })),
      };
      const next = [created, ...polls];
      setPolls(next);
      onDemoPollsChange?.(roomId, next);
      setQuestion('');
      setOptions(['Yes', 'No']);
      setAllowMultiple(false);
      setShowForm(false);
      return;
    }
    setCreating(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/polls`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: question.trim(), options: cleaned, allowMultiple }),
      });
      if (res.ok) {
        const d = await res.json();
        if (d.poll) {
          setPolls((prev) =>
            prev.some((p) => p.id === d.poll.id) ? prev : [d.poll as RoomPollDTO, ...prev],
          );
        }
        setQuestion('');
        setOptions(['Yes', 'No']);
        setAllowMultiple(false);
        setShowForm(false);
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleVote(poll: RoomPollDTO, optionId: string) {
    if (poll.closed) return;
    // 0ms Optimistic vote toggle
    const prevPolls = polls;
    const nextPolls = polls.map((p) => {
      if (p.id !== poll.id) return p;
      return {
        ...p,
        options: p.options.map((opt) => {
          const has = opt.voterMembershipIds.includes(selfMembershipId);
          if (!p.allowMultiple) {
            const filtered = opt.voterMembershipIds.filter((id) => id !== selfMembershipId);
            if (opt.id === optionId && !has) {
              return { ...opt, voterMembershipIds: [...filtered, selfMembershipId] };
            }
            return { ...opt, voterMembershipIds: filtered };
          }
          if (opt.id !== optionId) return opt;
          return {
            ...opt,
            voterMembershipIds: has
              ? opt.voterMembershipIds.filter((id) => id !== selfMembershipId)
              : [...opt.voterMembershipIds, selfMembershipId],
          };
        }),
      };
    });
    setPolls(nextPolls);
    if (demoMode) {
      onDemoPollsChange?.(roomId, nextPolls);
      return;
    }

    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/polls`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pollId: poll.id, optionId }),
    });
    if (!res.ok) {
      setPolls(prevPolls);
    }
  }

  async function handleClosePoll(pollId: string, closed: boolean) {
    const next = polls.map((p) => (p.id === pollId ? { ...p, closed } : p));
    setPolls(next);
    if (demoMode) {
      onDemoPollsChange?.(roomId, next);
      return;
    }
    await fetch(`/api/rooms/${encodeURIComponent(roomId)}/polls`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pollId, closed }),
    }).catch(() => {});
  }

  async function handleDeletePoll(pollId: string) {
    const prev = polls;
    const next = polls.filter((p) => p.id !== pollId);
    setPolls(next);
    if (demoMode) {
      onDemoPollsChange?.(roomId, next);
      return;
    }
    const res = await fetch(
      `/api/rooms/${encodeURIComponent(roomId)}/polls?pollId=${encodeURIComponent(pollId)}`,
      { method: 'DELETE' },
    );
    if (!res.ok) setPolls(prev);
  }

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-500">
          <BarChart3 className="h-3.5 w-3.5" />
          Live Room Polls
        </span>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-1 rounded bg-ink-900 px-2.5 py-1 text-[11px] font-medium text-paper-50 hover:bg-ink-700"
        >
          <Plus className="h-3 w-3" />
          {showForm ? 'Cancel' : 'New Poll'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreatePoll}
          className="rounded-lg border border-paper-300 bg-paper-50 p-3 space-y-2"
        >
          <input
            type="text"
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a quick question (e.g. Ship v2 today?)"
            className="w-full rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900 focus:border-ink-900 focus:outline-none"
          />
          <div className="space-y-1.5">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  required
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 rounded border border-paper-300 bg-white px-2 py-1 text-xs text-ink-900 focus:border-ink-900 focus:outline-none"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-ink-400 hover:text-studio-brick p-1"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2.5">
              {options.length < 5 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, ''])}
                  className="text-[11px] font-medium text-ink-700 hover:underline"
                >
                  + Add option
                </button>
              )}
              <label className="inline-flex items-center gap-1 text-[11px] text-ink-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowMultiple}
                  onChange={(e) => setAllowMultiple(e.target.checked)}
                />
                Multi-select
              </label>
            </div>
            <button
              type="submit"
              disabled={creating}
              className="rounded bg-studio-emerald px-3 py-1 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {creating ? 'Posting...' : 'Launch Poll'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="py-6 text-center font-mono text-[11px] text-ink-400">Loading polls...</p>
      ) : polls.length === 0 ? (
        <div className="rounded-lg border border-dashed border-paper-300 p-5 text-center text-xs text-ink-400">
          No polls in this room yet. Launch a quick 1-click vote for your team!
        </div>
      ) : (
        <div className="space-y-3">
          {polls.map((poll) => {
            const totalVotes = poll.options.reduce((s, o) => s + o.voterMembershipIds.length, 0);
            const isCreator = poll.createdByMembershipId === selfMembershipId;
            return (
              <div
                key={poll.id}
                className="rounded-lg border border-paper-300 bg-white p-3 space-y-2 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-ink-900">{poll.question}</p>
                    <p className="font-mono text-[9.5px] text-ink-400 mt-0.5">
                      by {poll.createdByName} · {totalVotes} vote{totalVotes === 1 ? '' : 's'}
                      {poll.closed ? ' · CLOSED' : ''}
                    </p>
                  </div>
                  {isCreator && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleClosePoll(poll.id, !poll.closed)}
                        title={poll.closed ? 'Reopen poll' : 'Close poll'}
                        className="rounded border border-paper-300 p-1 text-ink-500 hover:bg-paper-100"
                      >
                        <Lock className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePoll(poll.id)}
                        title="Delete poll"
                        className="rounded border border-paper-300 p-1 text-ink-400 hover:text-studio-brick"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  {poll.options.map((opt) => {
                    const count = opt.voterMembershipIds.length;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const voted = opt.voterMembershipIds.includes(selfMembershipId);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={poll.closed}
                        onClick={() => void handleVote(poll, opt.id)}
                        className={cn(
                          'relative w-full overflow-hidden rounded-md border px-2.5 py-1.5 text-left transition-colors disabled:cursor-default',
                          voted
                            ? 'border-studio-emerald bg-[#ECF6F0]/60'
                            : 'border-paper-300 bg-paper-50 hover:border-ink-500',
                        )}
                      >
                        <div
                          style={{ width: `${pct}%` }}
                          className={cn(
                            'absolute inset-y-0 left-0 transition-all duration-300',
                            voted ? 'bg-studio-emerald/20' : 'bg-paper-200/80',
                          )}
                        />
                        <div className="relative flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-ink-900 flex items-center gap-1.5 truncate">
                            {voted && <Check className="h-3 w-3 text-studio-emerald shrink-0" />}
                            <span className="truncate">{opt.label}</span>
                          </span>
                          <span className="font-mono text-[10px] text-ink-600 shrink-0">
                            {count} ({pct}%)
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
