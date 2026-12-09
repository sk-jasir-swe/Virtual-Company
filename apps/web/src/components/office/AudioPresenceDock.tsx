'use client';

import { useState } from 'react';
import {
  ChevronUp,
  CornerUpLeft,
  Headphones,
  LogOut,
  Mic,
  MicOff,
  SlidersHorizontal,
  User,
  VolumeX,
} from 'lucide-react';
import type { EmployeeStatus, RoomDTO } from '@vo/shared';
import type { AudioConnectionStatus, AudioDeviceOption } from '@/lib/audioEngine';
import { cn, STATUS_META } from '@/lib/cn';

interface AudioPresenceDockProps {
  currentRoom: RoomDTO | null;
  lastWorkRoom: RoomDTO | null;
  audioStatus: AudioConnectionStatus;
  audioDetail: string;
  isMuted: boolean;
  isDeafened: boolean;
  status: EmployeeStatus;
  inputDevices: AudioDeviceOption[];
  outputDevices: AudioDeviceOption[];
  selectedInputId: string;
  selectedOutputId: string;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onStatusChange: (status: EmployeeStatus) => void;
  onSelectInput: (deviceId: string) => void;
  onSelectOutput: (deviceId: string) => void;
  onRefreshDevices: () => void;
  onReturnToWorkRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onOpenProfile: () => void;
}

const SELECTABLE_STATUSES: EmployeeStatus[] = [
  'WORKING',
  'AVAILABLE',
  'ON_BREAK',
  'IN_MEETING',
  'BUSY',
];

export function AudioPresenceDock({
  currentRoom,
  lastWorkRoom,
  audioStatus,
  audioDetail,
  isMuted,
  isDeafened,
  status,
  inputDevices,
  outputDevices,
  selectedInputId,
  selectedOutputId,
  onToggleMute,
  onToggleDeafen,
  onStatusChange,
  onSelectInput,
  onSelectOutput,
  onRefreshDevices,
  onReturnToWorkRoom,
  onLeaveRoom,
  onOpenProfile,
}: AudioPresenceDockProps) {
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);

  const isInBreakRoom =
    currentRoom?.type === 'VERANDA' || currentRoom?.type === 'CANTEEN';

  return (
    <div className="border-t border-paper-300 bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 z-30">
      {/* Left: Active Room & Audio Link State */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              'h-2 w-2 rounded-full shrink-0',
              audioStatus === 'connected'
                ? 'bg-studio-emerald'
                : audioStatus === 'connecting' || audioStatus === 'reconnecting'
                  ? 'bg-studio-amber animate-pulse'
                  : audioStatus === 'permission-denied' || audioStatus === 'error'
                    ? 'bg-studio-brick'
                    : 'bg-paper-400',
            )}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-900 truncate">
              {currentRoom ? currentRoom.name : 'Office Corridor (Not in a room)'}
            </p>
            <p className="font-mono text-[10px] text-ink-400 truncate">
              {currentRoom
                ? audioStatus === 'connected'
                  ? isMuted
                    ? 'AUDIO CONNECTED · MIC MUTED'
                    : 'LIVE AUDIO · MIC OPEN'
                  : audioDetail || audioStatus.toUpperCase()
                : 'Select any room to connect voice'}
            </p>
          </div>
        </div>

        {/* 1-Click Return from Break (Veranda / Canteen) */}
        {isInBreakRoom && lastWorkRoom && lastWorkRoom.id !== currentRoom?.id && (
          <button
            type="button"
            onClick={() => onReturnToWorkRoom(lastWorkRoom.id)}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-900 hover:bg-paper-200 transition-colors"
          >
            <CornerUpLeft className="h-3.5 w-3.5" />
            Return to {lastWorkRoom.name}
          </button>
        )}
      </div>

      {/* Center: Audio & Microphone Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleMute}
          disabled={!currentRoom}
          title="Toggle Microphone (M)"
          className={cn(
            'inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40',
            isMuted
              ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick hover:bg-[#F7E0DC]'
              : 'border-ink-900 bg-ink-900 text-paper-50 hover:bg-ink-700',
          )}
        >
          {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          <span>{isMuted ? 'Unmute' : 'Mic On'}</span>
          <kbd className="hidden sm:inline font-mono text-[10px] opacity-65">M</kbd>
        </button>

        <button
          type="button"
          onClick={onToggleDeafen}
          disabled={!currentRoom}
          title="Mute Incoming Audio (D)"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-40',
            isDeafened
              ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick'
              : 'border-paper-300 bg-paper-50 text-ink-700 hover:bg-paper-200',
          )}
        >
          {isDeafened ? <VolumeX className="h-3.5 w-3.5" /> : <Headphones className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{isDeafened ? 'Audio Off' : 'Audio On'}</span>
        </button>

        {/* Audio Device Selector Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !deviceMenuOpen;
              setDeviceMenuOpen(next);
              setStatusMenuOpen(false);
              if (next) onRefreshDevices();
            }}
            title="Audio Devices"
            className="rounded-md border border-paper-300 bg-paper-50 p-1.5 text-ink-700 hover:bg-paper-200"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          {deviceMenuOpen && (
            <div className="absolute bottom-11 right-0 w-72 rounded-lg border border-paper-300 bg-white p-3.5 shadow-dock space-y-3 z-50">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                Audio Devices (Zero Recording)
              </p>
              <div>
                <label className="block text-[11px] font-medium text-ink-700 mb-1">
                  Microphone
                </label>
                <select
                  value={selectedInputId}
                  onChange={(e) => onSelectInput(e.target.value)}
                  className="w-full rounded border border-paper-300 bg-paper-50 px-2 py-1.5 text-xs text-ink-900"
                >
                  <option value="">System Default Microphone</option>
                  {inputDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-ink-700 mb-1">Speaker</label>
                <select
                  value={selectedOutputId}
                  onChange={(e) => onSelectOutput(e.target.value)}
                  className="w-full rounded border border-paper-300 bg-paper-50 px-2 py-1.5 text-xs text-ink-900"
                >
                  <option value="">System Default Output</option>
                  {outputDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Manual Status Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setStatusMenuOpen((o) => !o);
              setDeviceMenuOpen(false);
            }}
            className="inline-flex items-center gap-2 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-900 hover:bg-paper-200"
          >
            <span className={cn('h-2 w-2 rounded-full', STATUS_META[status].dotClass)} />
            <span>{STATUS_META[status].label}</span>
            <ChevronUp className="h-3 w-3 text-ink-400" />
          </button>

          {statusMenuOpen && (
            <div className="absolute bottom-11 right-0 w-48 rounded-lg border border-paper-300 bg-white p-1.5 shadow-dock z-50">
              {SELECTABLE_STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    onStatusChange(s);
                    setStatusMenuOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center gap-2 rounded px-2.5 py-1.5 text-xs text-left hover:bg-paper-100',
                    status === s && 'bg-paper-100 font-semibold',
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full', STATUS_META[s].dotClass)} />
                  <span>{STATUS_META[s].label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Profile & Leave Room */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenProfile}
          title="Edit Profile"
          className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200"
        >
          <User className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Profile</span>
        </button>

        {currentRoom && (
          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-studio-brick hover:bg-[#FBEFED]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Leave room</span>
          </button>
        )}
      </div>
    </div>
  );
}
