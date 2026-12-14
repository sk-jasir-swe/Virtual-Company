'use client';

import { useState, type FormEvent } from 'react';
import { Armchair, Plus, X } from 'lucide-react';
import {
  getDefaultSeatCountForRoomType,
  MAX_ROOM_SEATS,
  type EmployeeStatus,
  type RoomAccessType,
  type RoomDTO,
  type RoomType,
  type RoomZone,
} from '@vo/shared';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (room: RoomDTO) => void;
}

const SEAT_QUICK_PRESETS = [4, 8, 12, 16, 24, 40, 60, 100];

export function describeSeatLayout(type: RoomType, seatCount: number): string {
  switch (type) {
    case 'CABIN':
      return seatCount <= 3
        ? `1 executive walnut desk chair + ${Math.max(0, seatCount - 1)} visitor armchair${seatCount - 1 === 1 ? '' : 's'}`
        : `1 executive desk + 2 visitor chairs + ${seatCount - 3}-seat private lounge/meeting area`;
    case 'WORK':
      return `${seatCount} ergonomic workstations with monitors, laptops & office chairs`;
    case 'MEETING':
      return `Walnut meeting table sized for ${seatCount} seated participants + presentation screen`;
    case 'CONFERENCE':
      return seatCount <= 20
        ? `Grand boardroom table with ${seatCount} chairs + 75" display wall`
        : `20-seat boardroom table + ${seatCount - 20} rear gallery seats`;
    case 'COMMON':
      return `Plush lounge sofa seating + high coworking bar (${seatCount} total seats)`;
    case 'VERANDA':
      return `Open-air terrace bistro tables & timber bench (${seatCount} outdoor seats)`;
    case 'CANTEEN':
      return `Espresso bar stools + round cafe dining tables (${seatCount} dining seats)`;
  }
}

export function CreateRoomModal({ open, onClose, onCreated }: CreateRoomModalProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<RoomType>('WORK');
  const [zone, setZone] = useState<RoomZone>('WORKSPACE');
  const [seatCount, setSeatCount] = useState<number>(getDefaultSeatCountForRoomType('WORK'));
  const [capacity, setCapacity] = useState<number>(16);
  const [defaultAccess, setDefaultAccess] = useState<RoomAccessType>('DIRECT_ENTRY');
  const [autoStatus, setAutoStatus] = useState<EmployeeStatus>('WORKING');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEscapeKey(open, onClose);

  if (!open) return null;

  function handleTypeChange(nextType: RoomType) {
    setType(nextType);
    const defaultSeats = getDefaultSeatCountForRoomType(nextType);
    setSeatCount(defaultSeats);
    setCapacity(Math.max(defaultSeats, defaultSeats + 4));

    if (nextType === 'VERANDA' || nextType === 'CANTEEN') {
      setZone('SOCIAL');
      setAutoStatus('ON_BREAK');
      setDefaultAccess('DIRECT_ENTRY');
    } else if (nextType === 'CABIN') {
      setZone('EXECUTIVE');
      setAutoStatus('IN_MEETING');
      setDefaultAccess('KNOCK_REQUIRED');
    } else if (nextType === 'MEETING' || nextType === 'CONFERENCE') {
      setZone('COLLABORATION');
      setAutoStatus('IN_MEETING');
      setDefaultAccess('DIRECT_ENTRY');
    } else {
      setZone('WORKSPACE');
      setAutoStatus('WORKING');
      setDefaultAccess('DIRECT_ENTRY');
    }
  }

  function updateSeats(next: number) {
    const clamped = Math.min(
      MAX_ROOM_SEATS,
      Math.max(1, Number.isFinite(next) ? Math.round(next) : 1),
    );
    setSeatCount(clamped);
    setCapacity((prev) => Math.max(prev, clamped));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/admin/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          type,
          zone,
          seatCount,
          capacity: Math.max(capacity, seatCount),
          defaultAccess,
          autoStatusOnEnter: autoStatus,
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Failed to create room');
        setSaving(false);
        return;
      }
      setName('');
      setDescription('');
      onCreated(data.room as RoomDTO);
      onClose();
    } catch {
      setError('Network error creating room');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create new office room"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[92dvh] rounded-lg border border-paper-300 bg-white shadow-dock flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-paper-300 bg-paper-50 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-ink-900 flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Create 3D Office Room
            </h2>
            <p className="text-[11px] text-ink-500">
              Choose the room style and exact number of 3D seats to generate inside your office.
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

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick">
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">Room Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sales Pod, Product War Room"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">Room Type</label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as RoomType)}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
              >
                <option value="WORK">Work Room (Desks &amp; Monitors)</option>
                <option value="CABIN">Private Cabin (Executive Desk)</option>
                <option value="MEETING">Meeting Room (Boardroom Table)</option>
                <option value="CONFERENCE">Conference Hall (Large Table + Gallery)</option>
                <option value="COMMON">Common Lounge (Sofa &amp; Work Bar)</option>
                <option value="VERANDA">Veranda / Terrace (Outdoor Seats)</option>
                <option value="CANTEEN">Canteen / Cafe (Bistro &amp; Espresso Bar)</option>
              </select>
            </div>
          </div>

          {/* Dedicated Seat Count Selector */}
          <div className="rounded-lg border border-paper-300 bg-[#FAF8F4] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-ink-900 flex items-center gap-1.5">
                <Armchair className="h-3.5 w-3.5 text-studio-emerald" />
                Number of Seats in Room (1–{MAX_ROOM_SEATS})
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateSeats(seatCount - 1)}
                  className="h-7 w-7 rounded border border-paper-300 bg-white text-xs font-semibold text-ink-700 hover:bg-paper-200"
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={MAX_ROOM_SEATS}
                  required
                  value={seatCount}
                  onChange={(e) => updateSeats(Number(e.target.value))}
                  className="w-16 rounded border border-paper-300 bg-white px-2 py-1 text-center font-mono text-xs font-semibold text-ink-900 focus:border-ink-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => updateSeats(seatCount + 1)}
                  className="h-7 w-7 rounded border border-paper-300 bg-white text-xs font-semibold text-ink-700 hover:bg-paper-200"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {SEAT_QUICK_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateSeats(n)}
                  className={cn(
                    'rounded px-2 py-0.5 font-mono text-[10.5px] border transition-colors',
                    seatCount === n
                      ? 'bg-ink-900 border-ink-900 text-paper-50'
                      : 'bg-white border-paper-300 text-ink-600 hover:border-ink-500',
                  )}
                >
                  {n} seats
                </button>
              ))}
            </div>

            <p className="text-[11px] text-ink-500">
              3D Preview: <span className="text-ink-800 font-medium">{describeSeatLayout(type, seatCount)}</span>
            </p>
            {seatCount > 30 && (
              <p className="text-[10.5px] text-ink-500">
                Tip: For clearest voice in large teams, 8–25 seats per pod works best — or split into multiple rooms (e.g. Design Studio 1 &amp; 2).
              </p>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">Default Access</label>
              <select
                value={defaultAccess}
                onChange={(e) => setDefaultAccess(e.target.value as RoomAccessType)}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-2.5 py-2 text-xs text-ink-900"
              >
                <option value="DIRECT_ENTRY">Direct Entry (Open Door)</option>
                <option value="KNOCK_REQUIRED">Knock Required (Private Door)</option>
                <option value="RESTRICTED">Restricted (Locked)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">
                Max Room Capacity
              </label>
              <input
                type="number"
                min={seatCount}
                max={200}
                value={Math.max(capacity, seatCount)}
                onChange={(e) => setCapacity(Math.max(seatCount, Number(e.target.value)))}
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-700 mb-1">
              Description <span className="text-ink-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Purpose of this room..."
              className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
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
              {saving ? 'Creating 3D Room...' : `Create ${seatCount}-Seat Room`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
