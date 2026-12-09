'use client';

import { useState } from 'react';
import {
  Coffee,
  DoorClosed,
  Lock,
  MicOff,
  Radio,
  Trees,
  Users,
  X,
} from 'lucide-react';
import type { PresenceStateDTO, RoomDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { cn } from '@/lib/cn';
import { RoomBlueprintBackdrop } from './RoomBlueprintBackdrop';

interface RoomTileProps {
  room: RoomDTO;
  occupants: PresenceStateDTO[];
  isCurrentRoom: boolean;
  isKnockingThisRoom: boolean;
  isHighlighted: boolean;
  onEnter: (roomId: string) => void;
  onKnock: (roomId: string, note: string) => void;
  onCancelKnock: () => void;
}

export function RoomTile({
  room,
  occupants,
  isCurrentRoom,
  isKnockingThisRoom,
  isHighlighted,
  onEnter,
  onKnock,
  onCancelKnock,
}: RoomTileProps) {
  const [knockComposerOpen, setKnockComposerOpen] = useState(false);
  const [knockNote, setKnockNote] = useState('');

  const access = room.effectiveAccess ?? room.defaultAccess;
  const isRestricted = access === 'RESTRICTED';
  const isKnockRequired = access === 'KNOCK_REQUIRED';
  const activeSpeakers = occupants.filter((o) => o.isSpeaking && !o.isMuted);

  const surfaceClass =
    room.type === 'VERANDA'
      ? 'veranda-surface border-[#C5D5C4] border-b-2 border-b-dashed'
      : room.type === 'CANTEEN'
        ? 'canteen-surface border-[#DECDBB]'
        : room.type === 'CABIN'
          ? 'bg-[#FDFBF7] border-[#D8CBB8] border-t-2 border-t-[#8C6239]'
          : 'bg-white border-paper-300';

  function handleCardClick() {
    if (isCurrentRoom || knockComposerOpen) return;
    if (isRestricted) return;
    if (isKnockRequired) {
      if (!isKnockingThisRoom) {
        setKnockComposerOpen(true);
      }
      return;
    }
    onEnter(room.id);
  }

  function submitKnock() {
    onKnock(room.id, knockNote.trim());
    setKnockNote('');
    setKnockComposerOpen(false);
  }

  return (
    <div
      role="button"
      tabIndex={isRestricted ? -1 : 0}
      onClick={handleCardClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleCardClick();
        }
      }}
      className={cn(
        'group relative flex flex-col justify-between rounded-lg border p-4 min-h-[158px] text-left transition-all duration-150 select-none',
        surfaceClass,
        isCurrentRoom
          ? 'border-ink-900 shadow-room-active ring-1 ring-ink-900'
          : isRestricted
            ? 'opacity-75 cursor-not-allowed'
            : 'hover:border-ink-500 shadow-room cursor-pointer',
        isHighlighted && !isCurrentRoom && 'ring-2 ring-studio-slate ring-offset-2 ring-offset-paper-100',
      )}
    >
      <RoomBlueprintBackdrop type={room.type} access={access} isActive={isCurrentRoom} />

      {/* Top Architectural Header Row */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] tracking-[0.06em] text-ink-400">
              {room.layout.roomCode}
            </span>
            {room.type === 'VERANDA' && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-studio-emerald">
                <Trees className="h-3 w-3" /> TERRACE
              </span>
            )}
            {room.type === 'CANTEEN' && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] text-studio-walnut">
                <Coffee className="h-3 w-3" /> BREAK AREA
              </span>
            )}
            {isCurrentRoom && (
              <span className="inline-flex items-center gap-1 rounded bg-ink-900 px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.05em] text-paper-50">
                <Radio className="h-2.5 w-2.5 text-[#58C48B]" /> IN ROOM
              </span>
            )}
          </div>
          <h3 className="mt-1 text-[14px] font-semibold tracking-[-0.015em] text-ink-900 truncate">
            {room.name}
          </h3>
        </div>

        {/* Access & Occupancy Badges */}
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-500">
            <Users className="h-3 w-3 text-ink-400" />
            {String(occupants.length).padStart(2, '0')}/{room.capacity}
          </span>

          {isRestricted ? (
            <span className="inline-flex items-center gap-1 rounded border border-[#E5C5C1] bg-[#FBEFED] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] text-studio-brick">
              <Lock className="h-2.5 w-2.5" /> Restricted
            </span>
          ) : isKnockRequired ? (
            <span className="inline-flex items-center gap-1 rounded border border-[#E8D0AC] bg-[#FDF5E8] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] text-studio-amber">
              <DoorClosed className="h-2.5 w-2.5" /> Knock
            </span>
          ) : null}
        </div>
      </div>

      {/* Occupant Avatars inside the Room */}
      <div className="relative z-10 mt-4">
        {occupants.length === 0 ? (
          <p className="text-[11px] text-ink-400">
            {isRestricted
              ? 'Access restricted to authorized roles'
              : isKnockRequired
                ? 'Empty cabin — knock when occupied'
                : 'Quiet room — click to walk in'}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {occupants.slice(0, 8).map((person) => (
              <div
                key={person.membershipId}
                title={`${person.fullName} · ${person.jobTitle} (${person.status})`}
                className="inline-flex items-center gap-1.5 rounded-full border border-paper-300/90 bg-white/95 pl-0.5 pr-2 py-0.5"
              >
                <Avatar
                  name={person.fullName}
                  avatarUrl={person.avatarUrl}
                  seed={person.membershipId}
                  size="xs"
                  status={person.status}
                  isSpeaking={person.isSpeaking && !person.isMuted}
                />
                <span className="max-w-[78px] truncate text-[11px] font-medium text-ink-900">
                  {person.fullName.split(' ')[0]}
                </span>
                {person.isMuted && <MicOff className="h-2.5 w-2.5 text-ink-400" />}
              </div>
            ))}
            {occupants.length > 8 && (
              <span className="font-mono text-[11px] text-ink-500">
                +{occupants.length - 8}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Action / Live Audio Footer */}
      <div className="relative z-10 mt-3 pt-2.5 border-t border-black/[0.06] flex items-center justify-between text-[11px]">
        {activeSpeakers.length > 0 ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-studio-emerald truncate">
            <span className="h-1.5 w-1.5 rounded-full bg-studio-emerald animate-pulse" />
            {activeSpeakers[0]!.fullName.split(' ')[0]} speaking
            {activeSpeakers.length > 1 ? ` +${activeSpeakers.length - 1}` : ''}
          </span>
        ) : (
          <span className="text-ink-400 truncate max-w-[68%]">{room.description || room.type}</span>
        )}

        {isCurrentRoom ? (
          <span className="font-mono text-[10px] text-ink-700 font-medium">ACTIVE</span>
        ) : isKnockingThisRoom ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCancelKnock();
            }}
            className="font-mono text-[10px] text-studio-amber underline underline-offset-2 hover:text-ink-900"
          >
            KNOCKING... CANCEL
          </button>
        ) : isKnockRequired ? (
          <span className="font-mono text-[10px] font-medium text-studio-amber opacity-80 group-hover:opacity-100">
            KNOCK →
          </span>
        ) : !isRestricted ? (
          <span className="font-mono text-[10px] font-medium text-ink-500 opacity-0 group-hover:opacity-100 transition-opacity">
            ENTER →
          </span>
        ) : null}
      </div>

      {/* Inline Knock Composer Overlay */}
      {knockComposerOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-20 rounded-lg bg-white/98 p-3.5 flex flex-col justify-between border border-ink-900"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-900">Knock on {room.name}</span>
            <button
              type="button"
              onClick={() => setKnockComposerOpen(false)}
              className="p-1 text-ink-400 hover:text-ink-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            type="text"
            autoFocus
            maxLength={120}
            value={knockNote}
            onChange={(e) => setKnockNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitKnock();
              if (e.key === 'Escape') setKnockComposerOpen(false);
            }}
            placeholder="Optional short note (e.g. Quick architecture question)"
            className="w-full rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setKnockComposerOpen(false)}
              className="rounded px-2.5 py-1 text-xs text-ink-500 hover:bg-paper-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitKnock}
              className="rounded bg-ink-900 px-3 py-1 text-xs font-medium text-paper-50 hover:bg-ink-700"
            >
              Send knock
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
