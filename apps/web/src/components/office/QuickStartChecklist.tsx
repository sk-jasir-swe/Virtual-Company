'use client';

import { CheckCircle2, Circle, Clock, Compass, DoorOpen, Sparkles, User, X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface QuickStartChecklistProps {
  hasJoinedRoom: boolean;
  hasClockedIn: boolean;
  hasVisitedProfile: boolean;
  suggestedRoomName?: string;
  onJoinSuggestedRoom?: () => void;
  onClockIn: () => void;
  onOpenProfile: () => void;
  onStartTour?: () => void;
  onDismiss: () => void;
}

export function QuickStartChecklist({
  hasJoinedRoom,
  hasClockedIn,
  hasVisitedProfile,
  suggestedRoomName,
  onJoinSuggestedRoom,
  onClockIn,
  onOpenProfile,
  onStartTour,
  onDismiss,
}: QuickStartChecklistProps) {
  const completedCount = [hasJoinedRoom, hasClockedIn, hasVisitedProfile].filter(Boolean).length;

  return (
    <div
      role="region"
      aria-label="Quick start guide"
      className="fixed bottom-20 right-4 z-40 w-[310px] max-w-[calc(100vw-2rem)] rounded-lg border border-paper-300 bg-white shadow-dock overflow-hidden"
    >
      <div className="px-3.5 py-2.5 bg-paper-50 border-b border-paper-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-3.5 w-3.5 text-studio-emerald shrink-0" />
          <p className="text-xs font-semibold text-ink-900 truncate">
            Welcome to your office ({completedCount}/3)
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onStartTour && (
            <button
              type="button"
              onClick={onStartTour}
              title="Replay interactive guided tour"
              className="inline-flex items-center gap-1 rounded border border-[#C1DFCE] bg-[#ECF6F0] px-2 py-0.5 text-[10.5px] font-semibold text-studio-emerald hover:bg-[#DCF0E4]"
            >
              <Compass className="h-3 w-3" />
              Tour
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss quick start checklist"
            className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900 shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3 space-y-2 text-xs">
        <button
          type="button"
          onClick={() => {
            if (!hasJoinedRoom && onJoinSuggestedRoom) onJoinSuggestedRoom();
          }}
          disabled={hasJoinedRoom || !onJoinSuggestedRoom}
          className={cn(
            'w-full flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
            hasJoinedRoom
              ? 'border-[#C1DFCE] bg-[#ECF6F0]/60 text-ink-500'
              : 'border-paper-200 bg-paper-50 hover:border-ink-400 text-ink-800',
          )}
        >
          <span className="flex items-center gap-2 min-w-0">
            {hasJoinedRoom ? (
              <CheckCircle2 className="h-4 w-4 text-studio-emerald shrink-0" />
            ) : (
              <Circle className="h-4 w-4 text-ink-400 shrink-0" />
            )}
            <span className={cn('truncate', hasJoinedRoom && 'line-through')}>
              {suggestedRoomName ? `Join ${suggestedRoomName}` : 'Click any open room to join voice'}
            </span>
          </span>
          {!hasJoinedRoom && <DoorOpen className="h-3.5 w-3.5 text-ink-400 shrink-0" />}
        </button>

        <button
          type="button"
          onClick={() => {
            if (!hasClockedIn) onClockIn();
          }}
          disabled={hasClockedIn}
          className={cn(
            'w-full flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
            hasClockedIn
              ? 'border-[#C1DFCE] bg-[#ECF6F0]/60 text-ink-500'
              : 'border-paper-200 bg-paper-50 hover:border-ink-400 text-ink-800',
          )}
        >
          <span className="flex items-center gap-2 min-w-0">
            {hasClockedIn ? (
              <CheckCircle2 className="h-4 w-4 text-studio-emerald shrink-0" />
            ) : (
              <Circle className="h-4 w-4 text-ink-400 shrink-0" />
            )}
            <span className={cn('truncate', hasClockedIn && 'line-through')}>
              Clock in for today&apos;s shift
            </span>
          </span>
          {!hasClockedIn && <Clock className="h-3.5 w-3.5 text-ink-400 shrink-0" />}
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          className={cn(
            'w-full flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors',
            hasVisitedProfile
              ? 'border-[#C1DFCE] bg-[#ECF6F0]/60 text-ink-500'
              : 'border-paper-200 bg-paper-50 hover:border-ink-400 text-ink-800',
          )}
        >
          <span className="flex items-center gap-2 min-w-0">
            {hasVisitedProfile ? (
              <CheckCircle2 className="h-4 w-4 text-studio-emerald shrink-0" />
            ) : (
              <Circle className="h-4 w-4 text-ink-400 shrink-0" />
            )}
            <span className={cn('truncate', hasVisitedProfile && 'line-through')}>
              Customize your profile &amp; 3D avatar
            </span>
          </span>
          {!hasVisitedProfile && <User className="h-3.5 w-3.5 text-ink-400 shrink-0" />}
        </button>

        {completedCount === 3 && (
          <button
            type="button"
            onClick={onDismiss}
            className="w-full mt-1 rounded-md bg-ink-900 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
          >
            All set — hide guide
          </button>
        )}
      </div>
    </div>
  );
}
