'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Headphones,
  Mic,
  MicOff,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

type BrowserPermState = 'prompt' | 'denied' | 'granted' | 'unknown';

interface MicPermissionModalProps {
  open: boolean;
  roomName?: string | null;
  detail?: string;
  onRetryAudio: () => Promise<boolean | void> | boolean | void;
  onClose: () => void;
}

export function MicPermissionModal({
  open,
  roomName,
  detail,
  onRetryAudio,
  onClose,
}: MicPermissionModalProps) {
  const [permState, setPermState] = useState<BrowserPermState>('unknown');
  const [retrying, setRetrying] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [highlightChromeSteps, setHighlightChromeSteps] = useState(false);
  const autoRecoveredRef = useRef(false);
  const onRetryRef = useRef(onRetryAudio);
  onRetryRef.current = onRetryAudio;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEscapeKey(open, onClose);

  // Watch Chrome/browser microphone permission state live & auto-reconnect when user flips to Allow
  useEffect(() => {
    if (!open) {
      setFeedback('');
      setHighlightChromeSteps(false);
      autoRecoveredRef.current = false;
      return;
    }

    let cancelled = false;
    let statusObj: PermissionStatus | null = null;

    const handleChange = () => {
      if (cancelled || !statusObj) return;
      const next = statusObj.state as BrowserPermState;
      setPermState(next);

      if (next === 'granted' && !autoRecoveredRef.current) {
        autoRecoveredRef.current = true;
        setFeedback('Microphone allowed! Connecting your audio...');
        void Promise.resolve(onRetryRef.current()).then((ok) => {
          if (!cancelled && ok !== false) {
            onCloseRef.current();
          }
        });
      } else if (next === 'prompt') {
        setHighlightChromeSteps(false);
        setFeedback('Permission reset! Click "Allow Microphone" below to open the browser prompt.');
      }
    };

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          if (cancelled) return;
          statusObj = status;
          setPermState(status.state as BrowserPermState);
          status.addEventListener('change', handleChange);
        })
        .catch(() => {
          if (!cancelled) setPermState('unknown');
        });
    }

    return () => {
      cancelled = true;
      if (statusObj) {
        statusObj.removeEventListener('change', handleChange);
      }
    };
  }, [open]);

  if (!open) return null;

  async function handleAllowClick() {
    if (retrying) return;
    setRetrying(true);
    setFeedback('');

    // IMPORTANT: Call getUserMedia IMMEDIATELY inside the click handler (before any fetch/await)
    // so Chrome preserves the user gesture and opens its native "Allow Microphone?" popup
    // whenever permission state is "prompt" (dismissed or reset).
    let micGranted = false;
    let errName = '';
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        stream.getTracks().forEach((t) => t.stop());
        micGranted = true;
      } catch (err) {
        errName = err instanceof Error ? err.name : '';
      }
    }

    // Re-check current browser permission state right after the attempt
    let latestState: BrowserPermState = permState;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const st = await navigator.permissions.query({ name: 'microphone' as PermissionName });
        latestState = st.state as BrowserPermState;
        setPermState(latestState);
      } catch {
        // ignore
      }
    }

    if (micGranted) {
      try {
        const ok = await onRetryAudio();
        if (ok !== false) {
          onClose();
        }
      } finally {
        setRetrying(false);
      }
      return;
    }

    // Mic still blocked — explain exact reason so user isn't stuck wondering why Chrome didn't pop up
    setRetrying(false);
    if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      setFeedback('No microphone detected on this device. Connect a mic and try again.');
    } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
      setFeedback('Your microphone is currently used by another app. Close it and click Retry.');
    } else if (typeof window !== 'undefined' && !window.isSecureContext) {
      setFeedback('Chrome only allows microphone access on HTTPS or localhost.');
    } else if (latestState === 'denied') {
      setHighlightChromeSteps(true);
      setFeedback(
        'Chrome has blocked microphone access for this site, so it cannot reopen the popup automatically. Follow the 2 quick steps below — we will reconnect automatically as soon as you allow it.',
      );
    } else {
      setFeedback(
        detail ||
          'Microphone permission was dismissed. Click "Allow Microphone" again and choose Allow in Chrome.',
      );
    }
  }

  const isHardBlocked = permState === 'denied';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mic-perm-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[75] bg-ink-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-paper-300 bg-white shadow-dock overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-paper-50 border-b border-paper-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-lg border border-[#E5B8B3] bg-[#FBEFED] text-studio-brick flex items-center justify-center shrink-0">
              <MicOff className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="mic-perm-modal-title"
                className="text-sm font-semibold text-ink-900 leading-snug"
              >
                Allow microphone to speak{roomName ? ` in ${roomName}` : ''}
              </h2>
              <p className="mt-1 text-xs text-ink-500">
                You can still listen right now, or allow your microphone to talk with your team.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close microphone permission dialog"
            className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {feedback && (
            <div
              role="alert"
              className={cn(
                'rounded-md border px-3 py-2.5 text-xs leading-relaxed',
                permState === 'granted' || permState === 'prompt'
                  ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald'
                  : 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick',
              )}
            >
              {feedback}
            </div>
          )}

          {/* Chrome Address-Bar Unblock Instructions (shown clearly when Chrome has blocked the site) */}
          <div
            className={cn(
              'rounded-lg border p-3.5 space-y-2.5 transition-all',
              highlightChromeSteps || isHardBlocked
                ? 'border-[#E8D0AC] bg-[#FDF5E8]'
                : 'border-paper-200 bg-paper-50',
            )}
          >
            <p className="text-xs font-semibold text-ink-900 flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-ink-700 shrink-0" />
              {isHardBlocked
                ? 'How to allow microphone in Chrome (Blocked)'
                : 'If Chrome does not show the Allow popup:'}
            </p>
            <ol className="space-y-2 text-xs text-ink-700 list-decimal list-inside leading-relaxed">
              <li>
                Click the <strong>Site Settings icon</strong>{' '}
                <span className="inline-flex items-center rounded border border-paper-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink-800">
                  Tune / Lock
                </span>{' '}
                on the left side of Chrome&apos;s address bar.
              </li>
              <li>
                Switch <strong>Microphone</strong> to <strong>Allow</strong> (or click{' '}
                <strong>Reset permission</strong>), then click <strong>Retry Audio</strong> below.
              </li>
            </ol>
            <p className="text-[11px] text-studio-emerald flex items-center gap-1.5 pt-0.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Auto-connects immediately once Microphone is set to Allow.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-paper-50 border-t border-paper-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-3 py-2 text-xs font-medium text-ink-700 hover:bg-paper-100"
          >
            <Headphones className="h-3.5 w-3.5" />
            Listen Only
          </button>

          <button
            type="button"
            onClick={() => void handleAllowClick()}
            disabled={retrying}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-4 py-2 text-xs font-semibold text-paper-50 hover:bg-ink-700 disabled:opacity-60 transition-colors"
          >
            {retrying ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
            {retrying ? 'Requesting access...' : 'Allow Microphone / Retry Audio'}
          </button>
        </div>
      </div>
    </div>
  );
}
