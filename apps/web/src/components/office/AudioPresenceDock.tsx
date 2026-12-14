'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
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
  RefreshCw,
  SlidersHorizontal,
  User,
  Volume2,
  VolumeX,
  X,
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
  onOpenProfile?: () => void;
  hideProfileButton?: boolean;
  onRetryAudio?: () => Promise<unknown> | void;
  joinMutedByDefault?: boolean;
  onToggleJoinMuted?: (next: boolean) => void;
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
  hideProfileButton = false,
  onRetryAudio,
  joinMutedByDefault = false,
  onToggleJoinMuted,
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
  const [bannerDismissedForKey, setBannerDismissedForKey] = useState<string | null>(null);
  const [micTesting, setMicTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micTestError, setMicTestError] = useState('');
  const [speakerTestPlaying, setSpeakerTestPlaying] = useState(false);
  const [retryingAudio, setRetryingAudio] = useState(false);

  const deviceMenuRef = useRef<HTMLDivElement | null>(null);
  const statusMenuRef = useRef<HTMLDivElement | null>(null);

  const isInBreakRoom =
    currentRoom?.type === 'VERANDA' || currentRoom?.type === 'CANTEEN';

  // Close popovers on outside click or Escape key
  useEffect(() => {
    if (!statusMenuOpen && !deviceMenuOpen) return;

    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node | null;
      if (deviceMenuOpen && deviceMenuRef.current && !deviceMenuRef.current.contains(target)) {
        setDeviceMenuOpen(false);
      }
      if (statusMenuOpen && statusMenuRef.current && !statusMenuRef.current.contains(target)) {
        setStatusMenuOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDeviceMenuOpen(false);
        setStatusMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [statusMenuOpen, deviceMenuOpen]);

  // Stop mic test automatically if Audio Devices popover closes
  useEffect(() => {
    if (!deviceMenuOpen && micTesting) {
      setMicTesting(false);
      setMicLevel(0);
    }
  }, [deviceMenuOpen, micTesting]);

  // Live microphone level meter inside Audio Devices popover
  useEffect(() => {
    if (!micTesting) {
      setMicLevel(0);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    async function startMeter() {
      setMicTestError('');
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setMicTestError('Your browser does not support microphone testing.');
          setMicTesting(false);
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: selectedInputId ? { deviceId: { exact: selectedInputId } } : true,
          video: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new Ctx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const sample = () => {
          if (cancelled) return;
          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i++) {
            const norm = (data[i]! - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / data.length);
          setMicLevel(Math.min(100, Math.round(rms * 320)));
          rafId = requestAnimationFrame(sample);
        };
        sample();
      } catch {
        if (!cancelled) {
          setMicTestError('Microphone blocked or unavailable. Check browser site permissions.');
          setMicTesting(false);
        }
      }
    }

    void startMeter();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
      if (audioCtx) void audioCtx.close().catch(() => {});
    };
  }, [micTesting, selectedInputId]);

  function handleTestSpeaker() {
    if (speakerTestPlaying || typeof window === 'undefined') return;
    setSpeakerTestPlaying(true);
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const now = ctx.currentTime;

      const playTone = (freq: number, startOffset: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.12, now + startOffset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur);
      };

      playTone(523.25, 0, 0.22); // C5
      playTone(659.25, 0.2, 0.3); // E5
      setTimeout(() => {
        void ctx.close().catch(() => {});
        setSpeakerTestPlaying(false);
      }, 600);
    } catch {
      setSpeakerTestPlaying(false);
    }
  }

  async function handleRetryClick() {
    if (!onRetryAudio || retryingAudio) return;
    setRetryingAudio(true);
    const minDelay = new Promise((r) => setTimeout(r, 350));
    try {
      await Promise.all([Promise.resolve(onRetryAudio()), minDelay]);
    } finally {
      setRetryingAudio(false);
    }
  }

  const audioIssueKey = currentRoom ? `${currentRoom.id}:${audioStatus}:${audioDetail}` : null;
  const showAudioRecoveryBanner =
    Boolean(currentRoom) &&
    (audioStatus === 'permission-denied' || audioStatus === 'error') &&
    bannerDismissedForKey !== audioIssueKey;

  const statusText = currentRoom
    ? audioStatus === 'connected'
      ? isMuted
        ? 'HD Voice · Mic Muted'
        : 'HD Voice Live · Mic Open'
      : audioStatus === 'connecting'
        ? 'Connecting voice...'
        : audioStatus === 'reconnecting'
          ? 'Reconnecting voice...'
          : audioStatus === 'permission-denied'
            ? 'Mic blocked · Listening only'
            : audioDetail || 'Voice connection issue'
    : 'Click any room to connect voice';

  return (
    <div className="shrink-0 z-30 flex flex-col">
      {/* Actionable Audio / Mic Permission Recovery Banner (visible on mobile & desktop) */}
      {showAudioRecoveryBanner && (
        <div
          role="alert"
          className="border-t border-[#E5B8B3] bg-[#FBEFED] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-studio-brick"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-medium leading-snug">
              {audioDetail ||
                (audioStatus === 'permission-denied'
                  ? 'Microphone access is blocked. Allow mic access in your browser address bar, then click Retry Audio.'
                  : 'Voice connection interrupted. Click Retry Audio to reconnect.')}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onRetryAudio && (
              <button
                type="button"
                onClick={() => void handleRetryClick()}
                disabled={retryingAudio}
                className="inline-flex items-center gap-1.5 rounded-md bg-studio-brick px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-65 transition-opacity"
              >
                <RefreshCw className={cn('h-3 w-3', retryingAudio && 'animate-spin')} />
                {retryingAudio ? 'Retrying...' : 'Retry Audio'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setBannerDismissedForKey(audioIssueKey)}
              aria-label="Dismiss audio warning"
              className="rounded p-1 hover:bg-[#F7E0DC]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="border-t border-paper-300 bg-white px-2.5 sm:px-4 3xl:px-6 py-2 sm:py-2.5 safe-pb flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 lg:gap-3">
        {/* Row 1 on <lg (Left + Center on lg+): Room Name & Primary Voice Controls */}
        <div className="flex items-center justify-between lg:justify-start gap-2 sm:gap-3 min-w-0 lg:flex-1">
          {/* Active Room & Audio Link State */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 lg:flex-initial lg:max-w-[260px] xl:max-w-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  'h-2.5 w-2.5 rounded-full shrink-0',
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
                <p className="text-[11px] text-ink-500 truncate">{statusText}</p>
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
              aria-label={isMuted ? 'Unmute microphone (M)' : 'Mute microphone (M)'}
              title="Toggle Microphone (M)"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-40',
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
              aria-label={isDeafened ? 'Turn incoming audio on (D)' : 'Mute incoming audio (D)'}
              title="Mute Incoming Audio (D)"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 sm:py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-40',
                isDeafened
                  ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick'
                  : 'border-paper-300 bg-paper-50 text-ink-700 hover:bg-paper-200',
              )}
            >
              {isDeafened ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Headphones className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{isDeafened ? 'Audio Off' : 'Audio On'}</span>
            </button>

            {onToggleScreenShare && currentRoom && !isInBreakRoom && (
              <button
                type="button"
                onClick={onToggleScreenShare}
                aria-label={isSharingScreen ? 'Stop screen share' : 'Share your screen'}
                title="Share Screen (Live only, zero recording)"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 sm:py-1.5 text-xs font-medium whitespace-nowrap transition-colors',
                  isSharingScreen
                    ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                    : 'border-paper-300 bg-paper-50 text-ink-700 hover:bg-paper-200',
                )}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{isSharingScreen ? 'Sharing' : 'Share'}</span>
              </button>
            )}

            {/* Audio Device & Mic Test Popover */}
            <div className="relative" ref={deviceMenuRef}>
              <button
                type="button"
                onClick={() => {
                  const next = !deviceMenuOpen;
                  setDeviceMenuOpen(next);
                  setStatusMenuOpen(false);
                  if (next) onRefreshDevices();
                }}
                aria-label="Audio settings and mic test"
                aria-expanded={deviceMenuOpen}
                title="Audio Devices & Mic Test"
                className={cn(
                  'rounded-md border p-2 sm:p-1.5 transition-colors',
                  deviceMenuOpen
                    ? 'border-ink-900 bg-ink-900 text-paper-50'
                    : 'border-paper-300 bg-paper-50 text-ink-700 hover:bg-paper-200',
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>

              {deviceMenuOpen && (
                <div
                  role="dialog"
                  aria-label="Audio Devices and Mic Test"
                  className="fixed inset-x-3 bottom-24 sm:inset-x-auto sm:absolute sm:bottom-11 sm:right-0 sm:w-80 max-w-[calc(100vw-1.5rem)] rounded-lg border border-paper-300 bg-white p-4 shadow-dock space-y-3.5 z-50"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-ink-500">
                      Audio Setup · Zero Recording
                    </p>
                    <button
                      type="button"
                      onClick={() => setDeviceMenuOpen(false)}
                      aria-label="Close audio settings"
                      className="rounded p-1 text-ink-400 hover:bg-paper-100 hover:text-ink-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="dock-mic-select"
                      className="block text-xs font-medium text-ink-700 mb-1"
                    >
                      Microphone
                    </label>
                    <select
                      id="dock-mic-select"
                      value={selectedInputId}
                      onChange={(e) => onSelectInput(e.target.value)}
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-900"
                    >
                      <option value="">System Default Microphone</option>
                      {inputDevices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Live Mic Test & Level Bar */}
                  <div className="rounded-md border border-paper-200 bg-paper-50 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-ink-700">Microphone Check</span>
                      <button
                        type="button"
                        onClick={() => setMicTesting((v) => !v)}
                        className={cn(
                          'rounded px-2.5 py-1 text-[11px] font-medium transition-colors',
                          micTesting
                            ? 'bg-studio-brick text-white'
                            : 'bg-white border border-paper-300 text-ink-800 hover:bg-paper-100',
                        )}
                      >
                        {micTesting ? 'Stop Test' : 'Test Mic'}
                      </button>
                    </div>
                    <div className="h-2 w-full rounded-full bg-paper-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-studio-emerald transition-[width] duration-75"
                        style={{ width: `${micTesting ? Math.max(4, micLevel) : 0}%` }}
                      />
                    </div>
                    {micTestError ? (
                      <p className="text-[11px] text-studio-brick">{micTestError}</p>
                    ) : (
                      <p className="text-[11px] text-ink-500">
                        {micTesting
                          ? 'Speak normally — green bar moves when your mic picks up audio.'
                          : 'Check your microphone before speaking in a room.'}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="dock-speaker-select" className="text-xs font-medium text-ink-700">
                        Speaker
                      </label>
                      <button
                        type="button"
                        onClick={handleTestSpeaker}
                        disabled={speakerTestPlaying}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-studio-emerald hover:underline disabled:opacity-50"
                      >
                        <Volume2 className="h-3 w-3" />
                        {speakerTestPlaying ? 'Playing chime...' : 'Test Speaker'}
                      </button>
                    </div>
                    <select
                      id="dock-speaker-select"
                      value={selectedOutputId}
                      onChange={(e) => onSelectOutput(e.target.value)}
                      className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-900"
                    >
                      <option value="">System Default Output</option>
                      {outputDevices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {onToggleJoinMuted && (
                    <label className="pt-2 border-t border-paper-200 flex items-center justify-between gap-2 text-xs text-ink-700 cursor-pointer select-none">
                      <span>Join rooms muted by default</span>
                      <input
                        type="checkbox"
                        checked={joinMutedByDefault}
                        onChange={(e) => onToggleJoinMuted(e.target.checked)}
                        className="rounded border-paper-300 text-ink-900 focus:ring-ink-900"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            {currentRoom && (
              <button
                type="button"
                onClick={onLeaveRoom}
                aria-label="Leave current room"
                title="Leave room"
                className="lg:hidden inline-flex items-center gap-1 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-2.5 py-2 text-xs font-medium text-studio-brick"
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
          <div className="relative" ref={statusMenuRef}>
            <button
              type="button"
              onClick={() => {
                setStatusMenuOpen((o) => !o);
                setDeviceMenuOpen(false);
              }}
              aria-expanded={statusMenuOpen}
              aria-label={`Change availability status (currently ${STATUS_META[status].label})`}
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-2 sm:py-1.5 text-xs font-medium text-ink-900 hover:bg-paper-200 whitespace-nowrap"
            >
              <span className={cn('h-2 w-2 rounded-full shrink-0', STATUS_META[status].dotClass)} />
              <span>{STATUS_META[status].label}</span>
              <ChevronUp className="h-3 w-3 text-ink-400" />
            </button>

            {statusMenuOpen && (
              <div
                role="menu"
                aria-label="Availability status"
                className="fixed inset-x-3 bottom-24 sm:inset-x-auto sm:absolute sm:bottom-11 sm:left-0 lg:left-auto lg:right-0 sm:w-48 max-w-[calc(100vw-1.5rem)] rounded-lg border border-paper-300 bg-white p-1.5 shadow-dock z-50"
              >
                {SELECTABLE_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onStatusChange(s);
                      setStatusMenuOpen(false);
                    }}
                    className={cn(
                      'w-full flex items-center gap-2 rounded px-2.5 py-2 sm:py-1.5 text-xs text-left hover:bg-paper-100',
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
                  className="relative inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-2 sm:py-1.5 text-xs font-medium text-ink-800 hover:bg-paper-200 transition-colors whitespace-nowrap"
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
                    className="inline-flex items-center gap-1 border-l border-paper-300 bg-[#FBEFED] px-2 sm:px-2.5 py-2 sm:py-1.5 text-xs font-semibold text-studio-brick hover:bg-[#F7E0DC] transition-colors whitespace-nowrap"
                  >
                    <LogOut className="h-3 w-3 shrink-0" />
                    <span className="hidden xs:inline">Clock Out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClockIn}
                    title={attendanceToday?.checkOutAt ? 'Resume today shift' : 'Clock In for today'}
                    className="inline-flex items-center gap-1 border-l border-paper-300 bg-[#2F8F5B] px-2 sm:px-2.5 py-2 sm:py-1.5 text-xs font-semibold text-white hover:bg-[#26784B] transition-colors whitespace-nowrap"
                  >
                    <LogIn className="h-3 w-3 shrink-0" />
                    <span>{attendanceToday?.checkOutAt ? 'Resume' : 'Clock In'}</span>
                  </button>
                )}
              </div>
            )}

            {!hideProfileButton && onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                title="Edit Profile"
                className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 whitespace-nowrap"
              >
                <User className="h-3.5 w-3.5 shrink-0" />
                <span>Profile</span>
              </button>
            )}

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
    </div>
  );
}
