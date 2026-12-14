'use client';

import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import type { PresenceStateDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { cn, STATUS_META } from '@/lib/cn';

interface SeatedPersonTokenProps {
  person: PresenceStateDTO;
  isSelf: boolean;
  scale: 'plan' | 'interior';
  /** Percentage coordinates inside parent relative stage */
  x: number;
  y: number;
  seatLabel?: string;
  /** Compact sizing for high-capacity rooms (17–40 seats) so avatars stay crisp without crowding */
  compact?: boolean;
  /** Optional volume control in interior view */
  volume?: number;
  onVolumeChange?: (volume: number) => void;
  selected?: boolean;
  onSelect?: () => void;
}

export function SeatedPersonToken({
  person,
  isSelf,
  scale,
  x,
  y,
  seatLabel,
  compact = false,
  volume = 1,
  onVolumeChange,
  selected = false,
  onSelect,
}: SeatedPersonTokenProps) {
  const isActivelySpeaking = person.isSpeaking && !person.isMuted;
  const firstName = person.fullName.split(' ')[0] ?? person.fullName;

  const isPlan = scale === 'plan';
  const useTight = isPlan || compact;

  return (
    <div
      style={{
        left: `${x}%`,
        top: `${y}%`,
      }}
      onClick={(e) => {
        if (onSelect) {
          e.stopPropagation();
          onSelect();
        }
      }}
      title={`${person.fullName} · ${person.jobTitle} (${STATUS_META[person.status].label})${seatLabel ? ` · ${seatLabel}` : ''}`}
      className={cn(
        'absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center transition-all duration-500 ease-out',
        selected ? 'z-30' : isActivelySpeaking ? 'z-20' : 'z-10',
        onSelect && 'cursor-pointer',
      )}
    >
      {/* Avatar & Acoustic Voice Rings */}
      <div className="relative flex items-center justify-center">
        {/* Organic expanding voice rings on the room floor when speaking */}
        {isActivelySpeaking && (
          <>
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute rounded-full border border-studio-emerald/55 bg-studio-emerald/10 voice-wave-1',
                useTight ? 'h-8 w-8' : 'h-12 w-12',
              )}
            />
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute rounded-full border border-studio-emerald/40 voice-wave-2',
                useTight ? 'h-8 w-8' : 'h-12 w-12',
              )}
            />
          </>
        )}

        {/* Architectural collar ring */}
        <div
          className={cn(
            'relative rounded-full p-[2px] transition-transform duration-150',
            isSelf
              ? 'bg-ink-900 shadow-sm'
              : isActivelySpeaking
                ? 'bg-studio-emerald shadow-sm'
                : 'bg-white/95 shadow-sm ring-1 ring-black/15',
            onSelect && 'hover:scale-105',
          )}
        >
          <Avatar
            name={person.fullName}
            avatarUrl={person.avatarUrl}
            seed={person.membershipId}
            size={isPlan ? 'xs' : compact ? 'sm' : 'md'}
            status={person.status}
            isSpeaking={false}
          />
        </div>

        {/* Subtle muted / deafened badge on top-right of avatar */}
        {(person.isMuted || person.isDeafened) && (
          <span
            className={cn(
              'absolute -top-1 -right-1 flex items-center justify-center rounded-full border border-white bg-[#FAF6F4] text-studio-brick shadow-sm',
              useTight ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5 p-0.5',
            )}
          >
            {person.isDeafened ? (
              <VolumeX className={useTight ? 'h-2 w-2' : 'h-2.5 w-2.5'} />
            ) : (
              <MicOff className={useTight ? 'h-2 w-2' : 'h-2.5 w-2.5'} />
            )}
          </span>
        )}
      </div>

      {/* Crisp Architectural Nameplate */}
      <div
        className={cn(
          'mt-0.5 flex items-center gap-1 rounded px-1 sm:px-1.5 py-[1px] border shadow-[0_1px_2px_rgba(26,25,23,0.08)]',
          useTight ? 'max-w-[68px]' : 'max-w-[74px] sm:max-w-[110px]',
          isSelf
            ? 'bg-ink-900 border-ink-900 text-paper-50'
            : isActivelySpeaking
              ? 'bg-[#ECF6F0] border-[#8EC9A8] text-[#175A38]'
              : 'bg-white/95 border-black/10 text-ink-900',
        )}
      >
        <span
          className={cn(
            'truncate font-medium leading-tight',
            useTight ? 'text-[9.5px]' : 'text-[11px]',
          )}
        >
          {useTight ? firstName : person.fullName}
        </span>
        {isSelf && (
          <span className="font-mono text-[8px] uppercase opacity-75 shrink-0">
            you
          </span>
        )}
      </div>

      {/* Job title subtitle in zoomed-in interior mode (hidden in dense 17–40 seat rooms to avoid overlap) */}
      {!isPlan && !compact && (
        <span className="mt-0.5 max-w-[120px] truncate rounded bg-white/80 px-1.5 py-[0.5px] font-mono text-[9px] text-ink-500">
          {person.jobTitle || person.roleName}
        </span>
      )}

      {/* Interactive Person Card Popover (Interior View) */}
      {!isPlan && selected && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-full mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-md border border-ink-900/20 bg-white p-3 shadow-dock text-left z-40"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-900 truncate">
                {person.fullName} {isSelf ? '(You)' : ''}
              </p>
              <p className="text-[11px] text-ink-500 truncate">
                {person.jobTitle} · {person.roleName}
              </p>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] shrink-0',
                STATUS_META[person.status].badgeClass,
              )}
            >
              {STATUS_META[person.status].label}
            </span>
          </div>

          {seatLabel && (
            <p className="mt-1.5 font-mono text-[10px] text-ink-400">Seated at {seatLabel}</p>
          )}

          {person.statusMessage && (
            <p className="mt-1.5 rounded bg-paper-50 border border-paper-200 px-2 py-1 text-[11px] text-ink-700">
              {person.statusMessage}
            </p>
          )}

          <div className="mt-2 pt-2 border-t border-paper-200 flex items-center justify-between text-[11px] text-ink-500">
            <span className="inline-flex items-center gap-1">
              {person.isMuted ? (
                <>
                  <MicOff className="h-3 w-3 text-studio-brick" /> Mic muted
                </>
              ) : (
                <>
                  <Mic className={cn('h-3 w-3', isActivelySpeaking ? 'text-studio-emerald' : 'text-ink-400')} />
                  {isActivelySpeaking ? 'Speaking now' : 'Mic open'}
                </>
              )}
            </span>
          </div>

          {!isSelf && onVolumeChange && (
            <div className="mt-2 pt-2 border-t border-paper-200 flex items-center gap-2">
              <Volume2 className="h-3 w-3 text-ink-400 shrink-0" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                className="flex-1 h-1 accent-ink-900 cursor-pointer"
              />
              <span className="font-mono text-[10px] text-ink-400 w-7 text-right">
                {Math.round(volume * 100)}%
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
