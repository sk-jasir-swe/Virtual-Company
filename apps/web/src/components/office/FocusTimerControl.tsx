'use client';

import { useEffect, useRef, useState } from 'react';
import { BellOff, Flame, Square, X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface FocusTimerControlProps {
  remainingSeconds: number;
  active: boolean;
  onStart: (minutes: number) => void;
  onStop: () => void;
}

function fmtMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const PRESETS = [
  { minutes: 15, label: '15m Sprint', hint: 'Quick task' },
  { minutes: 25, label: '25m Pomodoro', hint: 'Classic focus' },
  { minutes: 50, label: '50m Deep Work', hint: 'Uninterrupted flow' },
];

export function FocusTimerControl({
  remainingSeconds,
  active,
  onStart,
  onStop,
}: FocusTimerControlProps) {
  const [open, setOpen] = useState(false);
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

  return (
    <div className="relative" ref={containerRef}>
      {active ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title="Deep Focus active — knocks silenced"
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D4B5E8] bg-[#F5EEFA] px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-[#5E347A] hover:bg-[#ECE0F5] whitespace-nowrap transition-colors"
        >
          <Flame className="h-3.5 w-3.5 text-[#7A3FA3] animate-pulse shrink-0" />
          <span className="font-mono text-[11px]">{fmtMMSS(remainingSeconds)}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title="Start Deep Focus / Pomodoro Timer (silences knocks)"
          className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 whitespace-nowrap transition-colors"
        >
          <Flame className="h-3.5 w-3.5 text-ink-500 shrink-0" />
          <span className="hidden 2xl:inline">Focus</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Focus and Pomodoro timer"
          className="fixed inset-x-3 bottom-20 sm:inset-x-auto sm:absolute sm:bottom-11 sm:right-0 sm:w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-paper-300 bg-white p-3.5 shadow-dock z-50 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-900">
              <Flame className="h-3.5 w-3.5 text-[#7A3FA3]" />
              Focus / Pomodoro
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-ink-400 hover:bg-paper-100 hover:text-ink-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="text-[11px] text-ink-500 flex items-start gap-1.5 leading-snug">
            <BellOff className="h-3.5 w-3.5 shrink-0 mt-0.5 text-ink-400" />
            Sets status to <strong>Busy · Deep Focus</strong> and silences door knocks until the
            timer ends.
          </p>

          {active ? (
            <div className="space-y-2">
              <div className="rounded-lg border border-[#D4B5E8] bg-[#F5EEFA] py-3 text-center">
                <p className="font-mono text-2xl font-bold text-[#4B2763]">
                  {fmtMMSS(remainingSeconds)}
                </p>
                <p className="text-[10.5px] text-[#6B3F8A] mt-0.5">Knocks silenced · Deep Focus</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onStop();
                  setOpen(false);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-3 py-1.5 text-xs font-semibold text-studio-brick hover:bg-[#F7E0DC]"
              >
                <Square className="h-3 w-3 fill-current" />
                End Focus Session
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.minutes}
                  type="button"
                  onClick={() => {
                    onStart(p.minutes);
                    setOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between rounded-md border border-paper-300 bg-paper-50 px-2.5 py-2 text-left hover:border-ink-900 hover:bg-white transition-colors',
                  )}
                >
                  <div>
                    <p className="text-xs font-semibold text-ink-900">{p.label}</p>
                    <p className="text-[10px] text-ink-500">{p.hint}</p>
                  </div>
                  <span className="font-mono text-[10.5px] font-semibold text-[#6B3F8A]">
                    Start →
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
