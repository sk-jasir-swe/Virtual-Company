'use client';

import { useState, type FormEvent } from 'react';
import { Megaphone, Pin, Plus, Trash2, X } from 'lucide-react';
import type { AnnouncementDTO } from '@vo/shared';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

interface AnnouncementsModalProps {
  open: boolean;
  announcements: AnnouncementDTO[];
  canPost: boolean;
  onClose: () => void;
  onCreated: (item: AnnouncementDTO) => void;
  onDeleted: (id: string) => void;
}

const PRIORITY_STYLE: Record<AnnouncementDTO['priority'], string> = {
  INFO: 'border-paper-300 bg-paper-50 text-ink-700',
  IMPORTANT: 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
  URGENT: 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick',
};

export function AnnouncementsModal({
  open,
  announcements,
  canPost,
  onClose,
  onCreated,
  onDeleted,
}: AnnouncementsModalProps) {
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<AnnouncementDTO['priority']>('INFO');
  const [pinned, setPinned] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEscapeKey(open, onClose);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, body, priority, pinned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to post announcement');
        return;
      }
      if (data.announcement) {
        onCreated(data.announcement as AnnouncementDTO);
      }
      setTitle('');
      setBody('');
      setComposerOpen(false);
    } catch {
      setError('Network error posting announcement');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    onDeleted(id);
    await fetch(`/api/announcements?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(
      () => {},
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Company Notice Board"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92dvh] rounded-lg border border-paper-300 bg-white shadow-dock flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-paper-300 bg-paper-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-studio-amber" />
            <div>
              <h2 className="text-sm font-semibold text-ink-900">Company Notice Board</h2>
              <p className="text-[11px] text-ink-500">
                Broadcasts from leadership &amp; HR (synced to Slack / Teams webhooks when enabled).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canPost && (
              <button
                type="button"
                onClick={() => setComposerOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md bg-ink-900 px-2.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Post
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {composerOpen && canPost && (
            <form
              onSubmit={handleSubmit}
              className="rounded-lg border border-ink-900 bg-paper-50/70 p-4 space-y-3"
            >
              {error && (
                <p className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-2.5 py-1.5 text-xs text-studio-brick">
                  {error}
                </p>
              )}
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Announcement headline (e.g. Town Hall at 4 PM in Conference Room)"
                className="w-full rounded border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900"
              />
              <textarea
                required
                rows={3}
                minLength={2}
                maxLength={1500}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write announcement details..."
                className="w-full rounded border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as AnnouncementDTO['priority'])}
                    className="rounded border border-paper-300 bg-white px-2.5 py-1 text-xs text-ink-900"
                  >
                    <option value="INFO">Info</option>
                    <option value="IMPORTANT">Important</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-xs text-ink-700">
                    <input
                      type="checkbox"
                      checked={pinned}
                      onChange={(e) => setPinned(e.target.checked)}
                      className="accent-ink-900"
                    />
                    Pin banner to top of office
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
                >
                  {saving ? 'Posting...' : 'Publish'}
                </button>
              </div>
            </form>
          )}

          {announcements.length === 0 ? (
            <div className="py-10 text-center text-xs text-ink-400">
              No company announcements yet.
            </div>
          ) : (
            announcements.map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-paper-300 bg-white p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold',
                        PRIORITY_STYLE[a.priority],
                      )}
                    >
                      {a.priority}
                    </span>
                    {a.pinned && (
                      <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-ink-500">
                        <Pin className="h-2.5 w-2.5" /> PINNED
                      </span>
                    )}
                    <h3 className="text-xs font-semibold text-ink-900">{a.title}</h3>
                  </div>
                  {canPost && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(a.id)}
                      className="p-1 text-ink-400 hover:text-studio-brick"
                      title="Delete announcement"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-ink-700 leading-relaxed whitespace-pre-wrap">{a.body}</p>
                <p className="font-mono text-[10px] text-ink-400">
                  {a.authorName} ({a.authorRoleName}) ·{' '}
                  {new Date(a.createdAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
