'use client';

import { useState, type FormEvent } from 'react';
import { Calendar, ExternalLink, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import type { RoomBookingDTO, RoomDTO } from '@vo/shared';
import { useEscapeKey } from '@/lib/useEscapeKey';

interface RoomScheduleModalProps {
  open: boolean;
  rooms: RoomDTO[];
  bookings: RoomBookingDTO[];
  selfMembershipId: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

function toGoogleCalLink(b: RoomBookingDTO): string {
  const fmt = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const url = new URL('https://calendar.google.com/calendar/render');
  url.searchParams.set('action', 'TEMPLATE');
  url.searchParams.set('text', b.title);
  url.searchParams.set('dates', `${fmt(b.startsAt)}/${fmt(b.endsAt)}`);
  url.searchParams.set('location', b.roomName ? `Virtual Office · ${b.roomName}` : 'Virtual Office');
  return url.toString();
}

export function RoomScheduleModal({
  open,
  rooms,
  bookings,
  selfMembershipId,
  onClose,
  onRefresh,
}: RoomScheduleModalProps) {
  const meetingRooms = rooms.filter(
    (r) => r.type === 'MEETING' || r.type === 'CONFERENCE' || r.type === 'CABIN' || r.type === 'WORK',
  );
  const defaultRoomId = meetingRooms[0]?.id ?? rooms[0]?.id ?? '';

  const [roomId, setRoomId] = useState(defaultRoomId);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('11:30');
  const [saving, setSaving] = useState(false);

  // External Google / Outlook .ics feed sync
  const [icsUrl, setIcsUrl] = useState('');
  const [icsProvider, setIcsProvider] = useState<'GOOGLE_ICS' | 'OUTLOOK_ICS'>('GOOGLE_ICS');
  const [syncingIcs, setSyncingIcs] = useState(false);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [deletedIds, setDeletedIds] = useState<string[]>([]);

  useEscapeKey(open, onClose);

  if (!open) return null;

  const visibleBookings = bookings.filter((b) => !deletedIds.includes(b.id));

  const activeRoomId = roomId || defaultRoomId;

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    if (!activeRoomId || saving) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const startsAt = new Date(`${date}T${startTime}:00`).toISOString();
      const endsAt = new Date(`${date}T${endTime}:00`).toISOString();
      const res = await fetch('/api/calendar/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: activeRoomId, title, startsAt, endsAt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not book room');
        return;
      }
      setTitle('');
      setNotice('Meeting room booked!');
      await onRefresh();
    } catch {
      setError('Network error booking room');
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncIcs(e: FormEvent) {
    e.preventDefault();
    if (!activeRoomId || syncingIcs) return;
    setError('');
    setNotice('');
    setSyncingIcs(true);
    try {
      const res = await fetch('/api/calendar/sync-ics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: activeRoomId, icsUrl: icsUrl.trim() || undefined, provider: icsProvider }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Calendar sync failed');
        return;
      }
      setNotice(`Synced ${data.syncedCount} upcoming events from calendar.`);
      await onRefresh();
    } catch {
      setError('Network error syncing calendar');
    } finally {
      setSyncingIcs(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    const res = await fetch(`/api/calendar/bookings?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }).catch(() => null);
    if (!res || !res.ok) {
      setDeletedIds((prev) => prev.filter((x) => x !== id));
      setError('Failed to cancel booking');
      return;
    }
    void onRefresh();
  }

  const nowMs = Date.now();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Room Schedule and Calendar Sync"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] rounded-lg border border-paper-300 bg-white shadow-dock flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-paper-300 bg-paper-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-studio-slate" />
            <div>
              <h2 className="text-sm font-semibold text-ink-900">
                Room Schedule &amp; Calendar Sync
              </h2>
              <p className="text-[11px] text-ink-500">
                Book virtual meeting rooms or import events from Google Calendar / Outlook (.ics).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {error && (
            <div className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded border border-[#C1DFCE] bg-[#ECF6F0] px-3 py-2 text-xs text-studio-emerald">
              {notice}
            </div>
          )}

          {/* Native Book Room Form */}
          <form
            onSubmit={handleBook}
            className="rounded-lg border border-paper-300 bg-paper-50/70 p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-ink-900">Book a Virtual Room</p>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                minLength={2}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Meeting title (e.g. Sprint Standup)"
                className="rounded border border-paper-300 bg-white px-3 py-1.5 text-xs text-ink-900"
              />
              <select
                value={activeRoomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900"
              >
                {meetingRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.type})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="col-span-2 sm:col-span-1 rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900"
              />
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900"
              />
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900"
              />
              <button
                type="submit"
                disabled={saving}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 rounded bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {saving ? 'Booking...' : 'Book'}
              </button>
            </div>
          </form>

          {/* Google Calendar / Outlook .ics Sync */}
          <form
            onSubmit={handleSyncIcs}
            className="rounded-lg border border-paper-300 bg-white p-4 space-y-2.5"
          >
            <p className="text-xs font-semibold text-ink-900">
              Sync Google Calendar / Outlook (.ics Feed)
            </p>
            <div className="flex flex-wrap gap-2">
              <select
                value={icsProvider}
                onChange={(e) => setIcsProvider(e.target.value as 'GOOGLE_ICS' | 'OUTLOOK_ICS')}
                className="rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-900"
              >
                <option value="GOOGLE_ICS">Google Calendar</option>
                <option value="OUTLOOK_ICS">Microsoft Outlook</option>
              </select>
              <input
                type="url"
                value={icsUrl}
                onChange={(e) => setIcsUrl(e.target.value)}
                placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                className="w-full sm:flex-1 min-w-0 rounded border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs text-ink-900"
              />
              <button
                type="submit"
                disabled={syncingIcs}
                className="inline-flex items-center gap-1 rounded border border-ink-900 px-3 py-1.5 text-xs font-medium text-ink-900 hover:bg-paper-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${syncingIcs ? 'animate-spin' : ''}`} />
                Sync
              </button>
            </div>
          </form>

          {/* Upcoming Bookings List */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-ink-900">
              Upcoming Room Bookings ({bookings.length})
            </h3>
            {visibleBookings.length === 0 ? (
              <p className="text-xs text-ink-400 py-4 text-center">
                No rooms booked for the next 7 days.
              </p>
            ) : (
              visibleBookings.map((b) => {
                const isLive =
                  new Date(b.startsAt).getTime() <= nowMs && new Date(b.endsAt).getTime() >= nowMs;
                return (
                  <div
                    key={b.id}
                    className="rounded-md border border-paper-300 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        {isLive && (
                          <span className="rounded bg-[#ECF6F0] border border-[#C1DFCE] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-studio-emerald">
                            LIVE NOW
                          </span>
                        )}
                        <p className="text-xs font-semibold text-ink-900">{b.title}</p>
                        <span className="rounded bg-paper-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-600">
                          {b.roomName ?? 'Room'}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[10.5px] text-ink-500">
                        {new Date(b.startsAt).toLocaleString([], {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        –{' '}
                        {new Date(b.endsAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · by {b.organizerName}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={toGoogleCalLink(b)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-paper-300 bg-paper-50 px-2 py-1 text-[10.5px] text-ink-700 hover:bg-paper-200"
                      >
                        <ExternalLink className="h-3 w-3" /> GCal
                      </a>
                      {b.organizerMembershipId === selfMembershipId && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(b.id)}
                          className="p-1 text-ink-400 hover:text-studio-brick"
                          title="Cancel booking"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
