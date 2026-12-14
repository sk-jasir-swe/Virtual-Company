'use client';

import { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string[]; label: string }> = [
  { keys: ['⌘', 'K'], label: 'Open Quick Command Palette (or Ctrl + K)' },
  { keys: ['M'], label: 'Mute or unmute your microphone' },
  { keys: ['Hold', 'Space'], label: 'Push-to-Talk while muted inside a room' },
  { keys: ['D'], label: 'Turn incoming room audio off or on' },
  { keys: ['?'], label: 'Show or hide this keyboard shortcuts guide' },
  { keys: ['Esc'], label: 'Close open menus, popovers, or dialogs' },
];

export function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-ink-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-lg border border-paper-300 bg-white shadow-dock overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-paper-200 bg-paper-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-ink-700" />
            <h2 id="shortcuts-modal-title" className="text-sm font-semibold text-ink-900">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          {SHORTCUTS.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-3 text-xs text-ink-700"
            >
              <span>{item.label}</span>
              <span className="inline-flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="rounded border border-paper-300 bg-paper-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-800 shadow-sm"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
