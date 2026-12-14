'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Coffee, Play, Timer, X } from 'lucide-react';
import type { AttendanceRecordDTO, AttendanceSettings } from '@vo/shared';
import { cn } from '@/lib/cn';

const BREAK_PRESETS = [
  { label: 'Tea / Coffee', hint: 'Quick refresh' },
  { label: 'Lunch Break', hint: 'Meal break' },
  { label: 'Short Rest', hint: 'Screen break' },
  { label: 'Personal', hint: 'Brief away' },
];

interface TakeBreakControlProps {
  attendanceToday: AttendanceRecordDTO | null;
  settings: AttendanceSettings;
  isOnBreak: boolean;
  onStartBreak: (label: string) => Promise<{ ok: boolean; error?: string }>;
  onEndBreak: (forceEnd?: boolean) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    remainingSeconds?: number;
  }>;
  placement?: 'top' | 'bottom';
}

function formatMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TakeBreakControl({
  attendanceToday,
  settings,
  isOnBreak,
  onStartBreak,
  onEndBreak,
  placement = 'top',
}: TakeBreakControlProps) {
  const [open, setOpen] = useState(false);
  const [selectedLabel, setSelectedLabel] = useState('Tea / Coffee');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [minNotMet, setMinNotMet] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!isOnBreak && !open) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isOnBreak, open]);

  if (!attendanceToday?.isClockedIn) return null;

  const minBreakMinutes = settings.minBreakMinutes ?? 5;
  const maxBreakMinutes = settings.maxBreakMinutes ?? 30;
  const maxDailyBreakMinutes = settings.maxDailyBreakMinutes ?? 60;
  const maxBreaksPerDay = settings.maxBreaksPerDay ?? 4;

  const openBreak = attendanceToday.breaks.find((b) => !b.endedAt) ?? null;
  const elapsedSeconds = openBreak
    ? Math.max(0, Math.floor((nowMs - new Date(openBreak.startedAt).getTime()) / 1000))
    : 0;
  const minSeconds = minBreakMinutes * 60;
  const remainingMinSeconds = Math.max(0, minSeconds - elapsedSeconds);
  const minMet = remainingMinSeconds === 0;
  const overSingleMax = elapsedSeconds > maxBreakMinutes * 60;
  const breaksUsed = attendanceToday.breaks.length;
  const totalBreakMinsUsed = attendanceToday.breakMinutes;

  async function handleStart(label: string) {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    setMinNotMet(false);
    try {
      const res = await onStartBreak(label);
      if (!res.ok) {
        setFeedback(res.error ?? 'Unable to start break');
      } else {
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleEnd(forceEnd = false) {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onEndBreak(forceEnd);
      if (!res.ok) {
        setFeedback(res.error ?? 'Unable to end break');
        if (res.code === 'MIN_BREAK_NOT_MET') {
          setMinNotMet(true);
        }
      } else {
        setMinNotMet(false);
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      {isOnBreak ? (
        <button
          type="button"
          onClick={() => {
            setOpen((o) => !o);
            setFeedback(null);
          }}
          title="Currently on Break — click to manage or resume work"
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors',
            overSingleMax
              ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick hover:bg-[#F7E0DC]'
              : 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber hover:bg-[#F9E9CC]',
          )}
        >
          <Coffee className="h-3.5 w-3.5 animate-pulse shrink-0" />
          <span className="font-mono text-[11px]">{formatMMSS(elapsedSeconds)}</span>
          <span className="hidden md:inline text-[11px]">
            {minMet ? 'Resume' : `Min ${minBreakMinutes}m`}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen((o) => !o);
            setFeedback(null);
            setMinNotMet(false);
          }}
          title={`Take a Break (Min ${minBreakMinutes}m · Max ${maxBreakMinutes}m)`}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#DFCEBC] bg-[#FAF4ED] px-2 sm:px-2.5 py-1.5 text-xs font-medium text-[#7F5225] hover:bg-[#F3E7DA] whitespace-nowrap transition-colors"
        >
          <Coffee className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline xl:hidden">Break</span>
          <span className="hidden xl:inline">Take a Break</span>
        </button>
      )}

      {open && (
        <div
          className={cn(
            'fixed inset-x-3 sm:inset-x-auto sm:absolute sm:right-0 sm:w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-paper-300 bg-white p-3.5 shadow-dock z-50 space-y-3',
            placement === 'top' ? 'top-14 sm:top-10' : 'bottom-20 sm:bottom-11',
          )}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Coffee className="h-3.5 w-3.5 text-[#7F5225]" />
              <span className="text-xs font-semibold text-ink-900">
                {isOnBreak ? `On ${openBreak?.label || 'Break'}` : 'Take a Break'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-ink-400 hover:bg-paper-100 hover:text-ink-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* HRMS Break Policy Summary Strip */}
          <div className="rounded-md border border-paper-200 bg-paper-50 px-2.5 py-2 text-[10.5px] text-ink-600 space-y-1">
            <div className="flex items-center justify-between font-mono text-[10px]">
              <span className="text-ink-400">HRMS BREAK RULES</span>
              <span className="text-ink-700 font-semibold">
                {breaksUsed}/{maxBreaksPerDay} breaks
              </span>
            </div>
            <p>
              Min: <strong>{minBreakMinutes}m</strong> · Max/break:{' '}
              <strong>{maxBreakMinutes}m</strong> · Daily cap:{' '}
              <strong>
                {totalBreakMinsUsed}/{maxDailyBreakMinutes}m
              </strong>
            </p>
          </div>

          {isOnBreak ? (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-[#E8D0AC] bg-[#FDF5E8] p-3 text-center">
                <p className="font-mono text-2xl font-bold text-ink-900">
                  {formatMMSS(elapsedSeconds)}
                </p>
                <p className="mt-1 text-[11px] text-ink-600 flex items-center justify-center gap-1">
                  <Timer className="h-3 w-3" />
                  {minMet
                    ? overSingleMax
                      ? `Exceeded ${maxBreakMinutes}m single-break limit`
                      : `Minimum ${minBreakMinutes}m met — ready to resume`
                    : `Minimum ${minBreakMinutes}m break (${formatMMSS(remainingMinSeconds)} left)`}
                </p>
              </div>

              {feedback && (
                <div className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-2.5 py-1.5 text-[11px] text-studio-brick flex items-start gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{feedback}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnd(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-studio-emerald px-3 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {busy ? 'Resuming...' : 'End Break & Resume Work'}
              </button>

              {minNotMet && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleEnd(true)}
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-[11px] font-medium text-ink-700 hover:bg-paper-200"
                >
                  End early anyway (urgent work)
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                {BREAK_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setSelectedLabel(p.label)}
                    className={cn(
                      'rounded-md border px-2.5 py-1.5 text-left transition-colors',
                      selectedLabel === p.label
                        ? 'border-ink-900 bg-ink-900 text-paper-50'
                        : 'border-paper-300 bg-paper-50 text-ink-800 hover:bg-paper-200',
                    )}
                  >
                    <p className="text-[11px] font-medium">{p.label}</p>
                    <p
                      className={cn(
                        'text-[9.5px]',
                        selectedLabel === p.label ? 'text-paper-300' : 'text-ink-400',
                      )}
                    >
                      {p.hint}
                    </p>
                  </button>
                ))}
              </div>

              {feedback && (
                <div className="rounded border border-[#E5B8B3] bg-[#FBEFED] px-2.5 py-1.5 text-[11px] text-studio-brick">
                  {feedback}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStart(selectedLabel)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-[#7F5225] px-3 py-2 text-xs font-semibold text-white hover:bg-[#6A431D] disabled:opacity-50"
              >
                <Coffee className="h-3.5 w-3.5" />
                {busy ? 'Starting...' : `Start ${selectedLabel}`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
