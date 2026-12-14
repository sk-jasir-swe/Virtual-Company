'use client';

import { useState, type FormEvent } from 'react';
import { User, X } from 'lucide-react';
import type {
  HumanAvatarConfig,
  HumanFacialHair,
  HumanHairStyle,
  HumanOutfitStyle,
  HumanPresentation,
  MembershipDTO,
  RoomDTO,
} from '@vo/shared';
import {
  HAIR_COLOR_PRESETS,
  HAIR_STYLE_OPTIONS,
  OUTFIT_COLOR_PRESETS,
  OUTFIT_STYLE_OPTIONS,
  resolveHumanAvatarConfig,
  SKIN_TONE_PRESETS,
} from '@/components/office3d/avatarPresets';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

interface ProfileModalProps {
  open: boolean;
  membership: MembershipDTO;
  rooms: RoomDTO[];
  onClose: () => void;
  onSaved: (updated?: MembershipDTO) => void;
}

export function ProfileModal({ open, membership, rooms, onClose, onSaved }: ProfileModalProps) {
  const [tab, setTab] = useState<'profile' | 'avatar3d'>('profile');
  const [fullName, setFullName] = useState(membership.user.fullName);
  const [jobTitle, setJobTitle] = useState(membership.jobTitle);
  const [bio, setBio] = useState(membership.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(membership.user.avatarUrl ?? '');
  const [defaultRoomId, setDefaultRoomId] = useState(membership.defaultRoomId ?? '');

  const [avatarConfig, setAvatarConfig] = useState<HumanAvatarConfig>(() =>
    resolveHumanAvatarConfig({
      membershipId: membership.id,
      fullName: membership.user.fullName,
      roleName: membership.role?.name ?? 'Member',
      jobTitle: membership.jobTitle,
      avatarConfig: membership.user.avatarConfig ?? null,
    }),
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEscapeKey(open, onClose);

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
          avatarConfig,
          defaultRoomId: defaultRoomId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to save profile');
        setSaving(false);
        return;
      }
      onSaved(data.membership as MembershipDTO | undefined);
      onClose();
    } catch {
      setError('Network error saving profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your Profile and 3D Avatar"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[92dvh] rounded-lg border border-paper-300 bg-white shadow-dock flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-paper-300 bg-paper-50 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">Your Profile &amp; 3D Avatar</h2>
            <p className="text-[11px] text-ink-500">
              Customize how coworkers see you seated in the 3D virtual office.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="rounded p-1.5 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-5 pt-3 border-b border-paper-200 flex items-center gap-2 bg-white">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={cn(
              'pb-2.5 px-1 text-xs font-medium border-b-2 transition-colors',
              tab === 'profile'
                ? 'border-ink-900 text-ink-900'
                : 'border-transparent text-ink-500 hover:text-ink-900',
            )}
          >
            Profile Details
          </button>
          <button
            type="button"
            onClick={() => setTab('avatar3d')}
            className={cn(
              'pb-2.5 px-1 text-xs font-medium border-b-2 transition-colors inline-flex items-center gap-1.5',
              tab === 'avatar3d'
                ? 'border-ink-900 text-ink-900'
                : 'border-transparent text-ink-500 hover:text-ink-900',
            )}
          >
            <User className="h-3.5 w-3.5" />
            3D Human Look
          </button>
        </div>

        <form onSubmit={handleSave} className="p-4 sm:p-5 space-y-3.5 flex-1 overflow-y-auto">
          {error && (
            <div className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick">
              {error}
            </div>
          )}

          {tab === 'profile' ? (
            <>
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
                  Photo Avatar URL <span className="text-ink-400 font-normal">(optional)</span>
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
            </>
          ) : (
            <div className="space-y-4">
              {/* Compact Visual Swatch Summary */}
              <div className="rounded-lg border border-paper-200 bg-[#FAF8F4] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="relative h-10 w-10 rounded-full border border-black/15 flex items-center justify-center overflow-hidden shadow-sm" style={{ backgroundColor: avatarConfig.outfitColor }}>
                    <span
                      className="h-5 w-5 rounded-full border border-black/10 -mt-2"
                      style={{ backgroundColor: avatarConfig.skinTone }}
                    />
                    <span
                      className="absolute top-0.5 h-2.5 w-6 rounded-t-full"
                      style={{ backgroundColor: avatarConfig.hairColor }}
                    />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-ink-900">{fullName}</p>
                    <p className="text-[11px] text-ink-500">
                      {OUTFIT_STYLE_OPTIONS.find((o) => o.value === avatarConfig.outfitStyle)?.label} ·{' '}
                      {HAIR_STYLE_OPTIONS.find((h) => h.value === avatarConfig.hairStyle)?.label}
                      {avatarConfig.glasses ? ' · Glasses' : ''}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[9.5px] uppercase rounded bg-studio-emerald/15 text-studio-emerald px-2 py-0.5">
                  3D Live Sync
                </span>
              </div>

              {/* Build / Presentation */}
              <div>
                <label className="block text-[11px] font-medium text-ink-700 mb-1.5">
                  Character Style
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'masculine', label: 'Masculine' },
                      { value: 'feminine', label: 'Feminine' },
                      { value: 'neutral', label: 'Neutral' },
                    ] as Array<{ value: HumanPresentation; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setAvatarConfig((prev) => ({ ...prev, presentation: opt.value }))
                      }
                      className={cn(
                        'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                        avatarConfig.presentation === opt.value
                          ? 'bg-ink-900 border-ink-900 text-paper-50'
                          : 'bg-paper-50 border-paper-300 text-ink-700 hover:bg-paper-100',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Skin Tone Swatches */}
              <div>
                <label className="block text-[11px] font-medium text-ink-700 mb-1.5">Skin Tone</label>
                <div className="flex flex-wrap items-center gap-2">
                  {SKIN_TONE_PRESETS.map((tone) => (
                    <button
                      key={tone.hex}
                      type="button"
                      title={tone.label}
                      onClick={() => setAvatarConfig((prev) => ({ ...prev, skinTone: tone.hex }))}
                      style={{ backgroundColor: tone.hex }}
                      className={cn(
                        'h-7 w-7 rounded-full border-2 transition-transform',
                        avatarConfig.skinTone.toLowerCase() === tone.hex.toLowerCase()
                          ? 'border-ink-900 scale-110 ring-2 ring-ink-900/20'
                          : 'border-black/15 hover:scale-105',
                      )}
                    />
                  ))}
                </div>
              </div>

              {/* Hairstyle & Hair Color */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">Hairstyle</label>
                  <select
                    value={avatarConfig.hairStyle}
                    onChange={(e) =>
                      setAvatarConfig((prev) => ({
                        ...prev,
                        hairStyle: e.target.value as HumanHairStyle,
                      }))
                    }
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  >
                    {HAIR_STYLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1.5">
                    Hair Color
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {HAIR_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() =>
                          setAvatarConfig((prev) => ({ ...prev, hairColor: c.hex }))
                        }
                        style={{ backgroundColor: c.hex }}
                        className={cn(
                          'h-6 w-6 rounded-full border-2 transition-transform',
                          avatarConfig.hairColor.toLowerCase() === c.hex.toLowerCase()
                            ? 'border-ink-900 scale-110'
                            : 'border-black/15',
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Office Attire & Color */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Office Attire
                  </label>
                  <select
                    value={avatarConfig.outfitStyle}
                    onChange={(e) =>
                      setAvatarConfig((prev) => ({
                        ...prev,
                        outfitStyle: e.target.value as HumanOutfitStyle,
                      }))
                    }
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  >
                    {OUTFIT_STYLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1.5">
                    Outfit Color
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {OUTFIT_COLOR_PRESETS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.label}
                        onClick={() =>
                          setAvatarConfig((prev) => ({ ...prev, outfitColor: c.hex }))
                        }
                        style={{ backgroundColor: c.hex }}
                        className={cn(
                          'h-6 w-6 rounded-full border-2 transition-transform',
                          avatarConfig.outfitColor.toLowerCase() === c.hex.toLowerCase()
                            ? 'border-ink-900 scale-110'
                            : 'border-black/15',
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Glasses & Facial Hair */}
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-ink-700 mb-1">
                    Facial Hair
                  </label>
                  <select
                    value={avatarConfig.facialHair}
                    onChange={(e) =>
                      setAvatarConfig((prev) => ({
                        ...prev,
                        facialHair: e.target.value as HumanFacialHair,
                      }))
                    }
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs"
                  >
                    <option value="none">Clean Shaven</option>
                    <option value="stubble">Light Stubble</option>
                    <option value="beard">Full Beard</option>
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={avatarConfig.glasses}
                      onChange={(e) =>
                        setAvatarConfig((prev) => ({ ...prev, glasses: e.target.checked }))
                      }
                      className="h-4 w-4 accent-ink-900 rounded"
                    />
                    Wear Eyeglasses
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-paper-200 flex justify-end gap-2">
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
              {saving ? 'Saving...' : 'Save profile & 3D look'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
