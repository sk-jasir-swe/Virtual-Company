'use client';

import { useState } from 'react';
import {
  ChevronUp,
  Clock,
  Coffee,
  CornerUpLeft,
  Headphones,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  Monitor,
  SlidersHorizontal,
  User,
  VolumeX,
} from 'lucide-react';
import type {
  AttendanceRecordDTO,
  AttendanceSettings,
  EmployeeStatus,
  RoomDTO,
} from '@vo/shared';
import type { AudioConnectionStatus, AudioDeviceOption } from '@/lib/audioEngine';
import { cn, STATUS_META } from '@/lib/cn';
import { formatDurationCompact } from './AttendanceModal';
import { FocusTimerControl } from './FocusTimerControl';
import { TakeBreakControl } from './TakeBreakControl';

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
  attendanceToday?: AttendanceRecordDTO | null;
  attendanceSettings?: AttendanceSettings;
  attendanceWorkMinutes?: number;
  attendanceOnBreak?: boolean;
  missedClockOutCount?: number;
  onClockIn?: () => void;
  onClockOut?: () => void;
  onStartBreak?: (label: string) => Promise<{ ok: boolean; error?: string }>;
  onEndBreak?: (forceEnd?: boolean) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    remainingSeconds?: number;
  }>;
  onOpenAttendance?: () => void;
  isSharingScreen?: boolean;
  onToggleScreenShare?: () => void;
  focusActive?: boolean;
  focusRemainingSeconds?: number;
  onStartFocus?: (minutes: number) => void;
  onStopFocus?: () => void;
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
  attendanceToday,
  attendanceSettings,
  attendanceWorkMinutes = 0,
  attendanceOnBreak = false,
  missedClockOutCount = 0,
  onClockIn,
  onClockOut,
  onStartBreak,
  onEndBreak,
  onOpenAttendance,
  isSharingScreen = false,
  onToggleScreenShare,
  focusActive = false,
  focusRemainingSeconds = 0,
  onStartFocus,
  onStopFocus,
}: AudioPresenceDockProps) {
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [deviceMenuOpen, setDeviceMenuOpen] = useState(false);

  const isInBreakRoom =
    currentRoom?.type === 'VERANDA' || currentRoom?.type === 'CANTEEN';

  return (
    <div className="shrink-0 border-t border-paper-300 bg-white px-2.5 sm:px-4 3xl:px-6 py-2 sm:py-2.5 safe-pb flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 lg:gap-3 z-30">
      {/* Row 1 on <lg (Left + Center on lg+): Room Name & Primary Voice Controls */}
      <div className="flex items-center justify-between lg:justify-start gap-2 sm:gap-3 min-w-0 lg:flex-1">
        {/* Active Room & Audio Link State */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 lg:flex-initial lg:max-w-[260px] xl:max-w-xs">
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
                {currentRoom ? currentRoom.name : 'Office Corridor'}
              </p>
              <p className="hidden sm:block font-mono text-[10px] text-ink-400 truncate">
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
              className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-900 hover:bg-paper-200 transition-colors whitespace-nowrap shrink-0"
            >
              <CornerUpLeft className="h-3.5 w-3.5" />
              Return to {lastWorkRoom.name}
            </button>
          )}
        </div>

        {/* Core Audio & Microphone Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 lg:mx-auto">
          <button
            type="button"
            onClick={onToggleMute}
            disabled={!currentRoom}
            title="Toggle Microphone (M)"
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-2.5 sm:px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-40',
              isMuted
                ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick hover:bg-[#F7E0DC]'
                : 'border-ink-900 bg-ink-900 text-paper-50 hover:bg-ink-700',
            )}
          >
            {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            <span className="hidden xs:inline">{isMuted ? 'Unmute' : 'Mic On'}</span>
            <kbd className="hidden md:inline font-mono text-[10px] opacity-65">M</kbd>
          </button>

          <button
            type="button"
            onClick={onToggleDeafen}
            disabled={!currentRoom}
            title="Mute Incoming Audio (D)"
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-40',
              isDeafened
                ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick'
                : 'border-paper-300 bg-paper-50 text-ink-700 hover:bg-paper-200',
            )}
          >
            {isDeafened ? <VolumeX className="h-3.5 w-3.5" /> : <Headphones className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isDeafened ? 'Audio Off' : 'Audio On'}</span>
          </button>

          {onToggleScreenShare && currentRoom && !isInBreakRoom && (
            <button
              type="button"
              onClick={onToggleScreenShare}
              title="Share Screen (Ephemeral, Zero Recording)"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                isSharingScreen
                  ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                  : 'border-paper-300 bg-paper-50 text-ink-700 hover:bg-paper-200',
              )}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{isSharingScreen ? 'Sharing' : 'Share'}</span>
            </button>
          )}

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
              <div className="fixed inset-x-3 bottom-24 sm:inset-x-auto sm:absolute sm:bottom-11 sm:right-0 sm:w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-paper-300 bg-white p-3.5 shadow-dock space-y-3 z-50">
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

          {currentRoom && (
            <button
              type="button"
              onClick={onLeaveRoom}
              title="Leave room"
              className="lg:hidden inline-flex items-center gap-1 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-2 py-1.5 text-xs font-medium text-studio-brick"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">Leave</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2 on <lg (Right side on lg+): Status, Take a Break, Attendance Clock & Leave */}
      <div className="flex items-center justify-between lg:justify-end gap-2 pt-1.5 border-t border-paper-200 lg:pt-0 lg:border-0 shrink-0">
        {/* Manual Status Switcher */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setStatusMenuOpen((o) => !o);
              setDeviceMenuOpen(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-900 hover:bg-paper-200 whitespace-nowrap"
          >
            <span className={cn('h-2 w-2 rounded-full shrink-0', STATUS_META[status].dotClass)} />
            <span>{STATUS_META[status].label}</span>
            <ChevronUp className="h-3 w-3 text-ink-400" />
          </button>

          {statusMenuOpen && (
            <div className="fixed inset-x-3 bottom-24 sm:inset-x-auto sm:absolute sm:bottom-11 sm:left-0 lg:left-auto lg:right-0 sm:w-48 max-w-[calc(100vw-1.5rem)] rounded-lg border border-paper-300 bg-white p-1.5 shadow-dock z-50">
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

        <div className="flex items-center gap-1.5 sm:gap-2">
          {onStartFocus && onStopFocus && (
            <FocusTimerControl
              active={focusActive}
              remainingSeconds={focusRemainingSeconds}
              onStart={onStartFocus}
              onStop={onStopFocus}
            />
          )}

          {attendanceToday?.isClockedIn && attendanceSettings && onStartBreak && onEndBreak && (
            <TakeBreakControl
              attendanceToday={attendanceToday}
              settings={attendanceSettings}
              isOnBreak={attendanceOnBreak}
              onStartBreak={onStartBreak}
              onEndBreak={onEndBreak}
              placement="bottom"
            />
          )}

          {onOpenAttendance && onClockIn && onClockOut && (
            <div className="inline-flex items-center rounded-md border border-paper-300 bg-paper-50 overflow-hidden">
              <button
                type="button"
                onClick={onOpenAttendance}
                title="View Attendance & Break Log"
                className="relative inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-ink-800 hover:bg-paper-200 transition-colors whitespace-nowrap"
              >
                {attendanceOnBreak ? (
                  <Coffee className="h-3.5 w-3.5 text-studio-amber" />
                ) : (
                  <Clock
                    className={cn(
                      'h-3.5 w-3.5',
                      attendanceToday?.isClockedIn ? 'text-studio-emerald' : 'text-ink-400',
                    )}
                  />
                )}
                <span className="font-mono text-[11px]">
                  {attendanceToday?.checkInAt
                    ? formatDurationCompact(attendanceWorkMinutes)
                    : 'Shift'}
                </span>
                {missedClockOutCount > 0 && (
                  <span
                    title={`${missedClockOutCount} missed clock-out to regularize`}
                    className="h-2 w-2 rounded-full bg-studio-amber"
                  />
                )}
              </button>

              {attendanceToday?.isClockedIn ? (
                <button
                  type="button"
                  onClick={onClockOut}
                  title="Clock Out for today"
                  className="inline-flex items-center gap-1 border-l border-paper-300 bg-[#FBEFED] px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold text-studio-brick hover:bg-[#F7E0DC] transition-colors whitespace-nowrap"
                >
                  <LogOut className="h-3 w-3 shrink-0" />
                  <span className="hidden xs:inline">Clock Out</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClockIn}
                  title={attendanceToday?.checkOutAt ? 'Resume today shift' : 'Clock In for today'}
                  className="inline-flex items-center gap-1 border-l border-paper-300 bg-[#2F8F5B] px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#26784B] transition-colors whitespace-nowrap"
                >
                  <LogIn className="h-3 w-3 shrink-0" />
                  <span>{attendanceToday?.checkOutAt ? 'Resume' : 'Clock In'}</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenProfile}
            title="Edit Profile"
            className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 whitespace-nowrap"
          >
            <User className="h-3.5 w-3.5 shrink-0" />
            <span>Profile</span>
          </button>

          {currentRoom && (
            <button
              type="button"
              onClick={onLeaveRoom}
              title="Leave room"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-studio-brick hover:bg-[#FBEFED] whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span>Leave room</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
