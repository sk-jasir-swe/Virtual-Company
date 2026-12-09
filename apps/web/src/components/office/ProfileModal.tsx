'use client';

import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { MembershipDTO, RoomDTO } from '@vo/shared';

interface ProfileModalProps {
  open: boolean;
  membership: MembershipDTO;
  rooms: RoomDTO[];
  onClose: () => void;
  onSaved: () => void;
}

export function ProfileModal({ open, membership, rooms, onClose, onSaved }: ProfileModalProps) {
  const [fullName, setFullName] = useState(membership.user.fullName);
  const [jobTitle, setJobTitle] = useState(membership.jobTitle);
  const [bio, setBio] = useState(membership.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(membership.user.avatarUrl ?? '');
  const [defaultRoomId, setDefaultRoomId] = useState(membership.defaultRoomId ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          jobTitle,
          bio,
          avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
          defaultRoomId: defaultRoomId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to save profile');
        setSaving(false);
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError('Network error saving profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-ink-900/35 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border border-paper-300 bg-white shadow-dock overflow-hidden">
        <div className="px-5 py-3.5 border-b border-paper-300 bg-paper-50 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">Your Profile</h2>
            <p className="text-[11px] text-ink-500">
              Profile details stored in MongoDB · No audio or call data is recorded.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-ink-400 hover:text-ink-900">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-3.5">
          {error && (
            <div className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">Job Title</label>
            <input
              type="text"
              required
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">
              Avatar Image URL <span className="text-ink-400 font-normal">(optional)</span>
            </label>
            <input
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">Default Work Room</label>
            <select
              value={defaultRoomId}
              onChange={(e) => setDefaultRoomId(e.target.value)}
              className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
            >
              <option value="">None (enter manually)</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.layout.roomCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">Short Bio</label>
            <textarea
              rows={2}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-paper-300 px-3.5 py-2 text-xs font-medium text-ink-700 hover:bg-paper-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
