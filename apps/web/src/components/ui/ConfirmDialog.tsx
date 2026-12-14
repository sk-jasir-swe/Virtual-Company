'use client';

import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  secondaryLabel?: string;
  tone?: 'danger' | 'warning' | 'default';
  busy?: boolean;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  secondaryLabel,
  tone = 'danger',
  busy = false,
  onConfirm,
  onSecondary,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault();
        onCancel();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onClick={() => {
        if (!busy) onCancel();
      }}
      className="fixed inset-0 z-[70] bg-ink-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg border border-paper-300 bg-white shadow-dock overflow-hidden"
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={cn(
                  'h-9 w-9 rounded-md flex items-center justify-center shrink-0',
                  tone === 'danger'
                    ? 'bg-[#FBEFED] text-studio-brick border border-[#E5B8B3]'
                    : tone === 'warning'
                      ? 'bg-[#FDF5E8] text-studio-amber border border-[#E8D0AC]'
                      : 'bg-paper-100 text-ink-800 border border-paper-300',
                )}
              >
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="confirm-dialog-title"
                  className="text-sm font-semibold text-ink-900 leading-snug"
                >
                  {title}
                </h2>
                <p
                  id="confirm-dialog-desc"
                  className="mt-1.5 text-xs text-ink-600 leading-relaxed"
                >
                  {description}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              aria-label="Close dialog"
              className="rounded p-1 text-ink-400 hover:bg-paper-100 hover:text-ink-900 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-3 bg-paper-50 border-t border-paper-200 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-md border border-paper-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-100 disabled:opacity-50"
          >
            {cancelLabel}
          </button>

          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              disabled={busy}
              className="rounded-md border border-[#C1DFCE] bg-[#ECF6F0] px-3 py-1.5 text-xs font-semibold text-studio-emerald hover:bg-[#DCF0E4] disabled:opacity-50"
            >
              {secondaryLabel}
            </button>
          )}

          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={cn(
              'rounded-md px-3.5 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-50',
              tone === 'danger'
                ? 'bg-studio-brick hover:opacity-90'
                : 'bg-ink-900 hover:bg-ink-700',
            )}
          >
            {busy ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
