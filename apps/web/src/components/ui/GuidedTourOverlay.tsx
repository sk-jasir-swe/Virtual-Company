'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, Compass, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface TourStep {
  id: string;
  /** CSS selector (e.g. `[data-tour="audio-controls"]`) to spotlight. Omit for centered welcome step. */
  target?: string;
  /** Optional fallback selector when the primary target is hidden on smaller viewports. */
  mobileTarget?: string;
  badge?: string;
  title: string;
  description: string;
  /** Optional bullet-point feature breakdown for detailed walkthrough steps. */
  details?: string[];
  tip?: string;
  icon?: ReactNode;
  /** When true, highlights target with a subtle box but centers the card (ideal for full-canvas targets). */
  centerCard?: boolean;
}

interface GuidedTourOverlayProps {
  open: boolean;
  steps: TourStep[];
  tourLabel?: string;
  onComplete: () => void;
  onSkip: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTarget(selector?: string): HTMLElement | null {
  if (!selector || typeof document === 'undefined') return null;
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return null;
  }
  return el;
}

export function GuidedTourOverlay({
  open,
  steps,
  tourLabel = 'Guided Tour',
  onComplete,
  onSkip,
}: GuidedTourOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [spotRect, setSpotRect] = useState<SpotlightRect | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const step = steps[stepIndex] ?? null;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= steps.length - 1;

  // Reset to step 0 whenever reopened
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  const recomputePosition = useCallback(() => {
    if (!open || !step || typeof window === 'undefined') {
      setSpotRect(null);
      setCardPos(null);
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const el = findVisibleTarget(step.target) ?? findVisibleTarget(step.mobileTarget);

    const cardWidth = Math.min(step.details?.length ? 392 : 352, vw - 24);
    const measuredH = cardRef.current?.offsetHeight ?? (step.details?.length ? 320 : 230);
    const cardHeight = Math.min(measuredH, vh - 24);

    if (!el) {
      setSpotRect(null);
      setCardPos({
        top: Math.max(12, Math.round((vh - cardHeight) / 2)),
        left: Math.max(12, Math.round((vw - cardWidth) / 2)),
      });
      return;
    }

    const raw = el.getBoundingClientRect();
    const pad = 6;
    const top = Math.max(4, raw.top - pad);
    const left = Math.max(4, raw.left - pad);
    const width = Math.min(vw - left - 4, raw.width + pad * 2);
    const height = Math.min(vh - top - 4, raw.height + pad * 2);

    setSpotRect({ top, left, width, height });

    // For large canvas targets or explicitly centered steps, place card cleanly in center
    const isHugeTarget = width > vw * 0.65 && height > vh * 0.45;
    if (step.centerCard || isHugeTarget) {
      setCardPos({
        top: Math.max(12, Math.round((vh - cardHeight) / 2)),
        left: Math.max(12, Math.round((vw - cardWidth) / 2)),
      });
      return;
    }

    const gap = 14;
    const spaceBelow = vh - (top + height);
    const spaceAbove = top;

    let cardTop: number;
    if (spaceBelow >= cardHeight + gap + 12) {
      cardTop = top + height + gap;
    } else if (spaceAbove >= cardHeight + gap + 12) {
      cardTop = top - cardHeight - gap;
    } else {
      cardTop = Math.max(12, Math.min(vh - cardHeight - 12, Math.round((vh - cardHeight) / 2)));
    }

    // Center horizontally on target, strictly clamped inside viewport
    const idealLeft = left + width / 2 - cardWidth / 2;
    const cardLeft = Math.max(12, Math.min(vw - cardWidth - 12, Math.round(idealLeft)));

    setCardPos({ top: Math.round(cardTop), left: cardLeft });
  }, [open, step]);

  // Scroll target into view gently if off-screen, then measure
  useEffect(() => {
    if (!open || !step) return;
    const el = findVisibleTarget(step.target) ?? findVisibleTarget(step.mobileTarget);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    }
  }, [open, step, stepIndex]);

  useLayoutEffect(() => {
    if (!open) return;
    recomputePosition();
    const raf = requestAnimationFrame(recomputePosition);
    const timer = setTimeout(recomputePosition, 220);

    window.addEventListener('resize', recomputePosition);
    window.addEventListener('scroll', recomputePosition, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', recomputePosition);
      window.removeEventListener('scroll', recomputePosition, true);
    };
  }, [open, stepIndex, recomputePosition]);

  // Keyboard navigation: Right/Enter = Next, Left = Back, Escape = Skip
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        if (stepIndex >= steps.length - 1) {
          onComplete();
        } else {
          setStepIndex((i) => Math.min(steps.length - 1, i + 1));
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStepIndex((i) => Math.max(0, i - 1));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepIndex, steps.length, onComplete, onSkip]);

  if (!open || !step) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tourLabel}
      aria-labelledby="guided-tour-title"
      aria-describedby="guided-tour-desc"
      className="fixed inset-0 z-[80]"
    >
      {/* Clickable transparent shield to catch clicks outside the card */}
      <div
        aria-hidden="true"
        onClick={onSkip}
        className={cn(
          'fixed inset-0 transition-colors duration-200',
          spotRect ? 'bg-transparent' : 'bg-ink-900/55 backdrop-blur-[2px]',
        )}
      />

      {/* Smoothly gliding Spotlight Cutout around the highlighted UI element */}
      {spotRect && (
        <div
          aria-hidden="true"
          style={{
            top: spotRect.top,
            left: spotRect.left,
            width: spotRect.width,
            height: spotRect.height,
            boxShadow: '0 0 0 9999px rgba(23, 22, 20, 0.56)',
          }}
          className="pointer-events-none fixed rounded-lg ring-2 ring-studio-emerald ring-offset-2 ring-offset-white/90 transition-all duration-250 ease-out"
        />
      )}

      {/* Floating Guide Card */}
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={
          cardPos
            ? {
                top: cardPos.top,
                left: cardPos.left,
                width: step.details?.length
                  ? 'min(392px, calc(100vw - 24px))'
                  : 'min(352px, calc(100vw - 24px))',
              }
            : {
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: step.details?.length
                  ? 'min(392px, calc(100vw - 24px))'
                  : 'min(352px, calc(100vw - 24px))',
              }
        }
        className="fixed z-10 max-h-[calc(100dvh-24px)] flex flex-col rounded-xl border border-paper-300 bg-white shadow-[0_24px_60px_rgba(23,22,20,0.28)] overflow-hidden transition-all duration-200 ease-out"
      >
        {/* Top Progress Strip */}
        <div className="h-1 w-full bg-paper-200 shrink-0">
          <div
            className="h-full bg-studio-emerald transition-all duration-300"
            style={{ width: `${((stepIndex + 1) / Math.max(1, steps.length)) * 100}%` }}
          />
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-7 w-7 rounded-md border border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald flex items-center justify-center shrink-0">
                {step.icon ?? <Compass className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-studio-emerald font-semibold">
                  {step.badge ?? tourLabel} · Step {stepIndex + 1} of {steps.length}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onSkip}
                className="rounded px-2 py-1 text-[11px] font-medium text-ink-500 hover:bg-paper-100 hover:text-ink-900"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={onSkip}
                aria-label="Skip guided tour"
                title="Skip tour (Esc)"
                className="rounded p-1 text-ink-400 hover:bg-paper-100 hover:text-ink-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <h2
            id="guided-tour-title"
            className="mt-2.5 text-[15px] font-semibold tracking-[-0.015em] text-ink-900 leading-snug"
          >
            {step.title}
          </h2>

          <p
            id="guided-tour-desc"
            className="mt-1.5 text-xs text-ink-600 leading-relaxed"
          >
            {step.description}
          </p>

          {step.details && step.details.length > 0 && (
            <ul className="mt-3 space-y-1.5 rounded-md border border-paper-200 bg-paper-50/75 px-3 py-2.5 text-[11.5px] text-ink-700">
              {step.details.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 leading-snug">
                  <Check className="h-3.5 w-3.5 text-studio-emerald shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {step.tip && (
            <div className="mt-3 rounded-md border border-paper-200 bg-paper-50 px-2.5 py-2 text-[11px] text-ink-600 leading-snug">
              <span className="font-semibold text-ink-800">Tip: </span>
              {step.tip}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-4 sm:px-5 py-3 bg-paper-50 border-t border-paper-200 flex items-center justify-between gap-2 shrink-0">
          {/* Progress Dots */}
          <div className="flex items-center gap-1" aria-hidden="true">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                tabIndex={-1}
                onClick={() => setStepIndex(idx)}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  idx === stepIndex
                    ? 'w-4 bg-ink-900'
                    : idx < stepIndex
                      ? 'w-1.5 bg-studio-emerald'
                      : 'w-1.5 bg-paper-300',
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {isFirst ? (
              <button
                type="button"
                onClick={onSkip}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-ink-500 hover:bg-paper-200 hover:text-ink-900"
              >
                Skip
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100"
              >
                <ArrowLeft className="h-3 w-3" />
                Back
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onComplete}
                className="inline-flex items-center gap-1 rounded-md bg-studio-emerald px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
              >
                <Check className="h-3.5 w-3.5" />
                Finish Tour
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-md bg-ink-900 px-3 py-1.5 text-xs font-semibold text-paper-50 hover:bg-ink-700 transition-colors"
              >
                Next
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
