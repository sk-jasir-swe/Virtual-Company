'use client';

import { useMemo, useState } from 'react';
import {
  Coffee,
  Compass,
  DoorClosed,
  Lock,
  Maximize2,
  Radio,
  Trees,
  Users,
  X,
} from 'lucide-react';
import type {
  EffectiveAccessType,
  KnockRequestDTO,
  PresenceStateDTO,
  RoomDTO,
} from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { cn, STATUS_META } from '@/lib/cn';
import { RoomArchitecturalInterior } from './RoomArchitecturalInterior';
import { SeatedPersonToken } from './SeatedPersonToken';
import { assignOccupantsToSeats, getRoomTheme, resolveRoomSeatCount } from './roomGeometry';

export type WingFilter = 'ALL' | 'EXECUTIVE' | 'WORKSPACE' | 'SOCIAL';

interface OfficeFloorPlanProps {
  companyName: string;
  rooms: RoomDTO[];
  occupantsByRoom: Map<string, PresenceStateDTO[]>;
  corridorMembers: PresenceStateDTO[];
  selfMembershipId: string;
  activeRoomId: string | null;
  outgoingKnock: KnockRequestDTO | null;
  incomingKnocks: KnockRequestDTO[];
  highlightedRoomId: string | null;
  zoneFilter: WingFilter;
  seatOverridesByRoom: Record<string, Record<string, string>>;
  recentActivity: string | null;
  onEnterRoom: (roomId: string) => void;
  onZoomIntoRoom: (roomId: string) => void;
  onKnockRoom: (roomId: string, note: string) => void;
  onCancelKnock: () => void;
  onRestrictedRoomClick?: (room: RoomDTO) => void;
}

/**
 * Architectural doorway cut cleanly into the corridor-facing wall of a room chamber.
 */
function WallDoorway({
  edge,
  access,
  isCurrentRoom,
  isKnocking,
  incomingKnockerCount,
}: {
  edge: 'north' | 'south';
  access: EffectiveAccessType;
  isCurrentRoom: boolean;
  isKnocking: boolean;
  incomingKnockerCount: number;
}) {
  const isNorth = edge === 'north';
  const posClass = isNorth ? '-top-[3px]' : '-bottom-[3px]';

  if (access === 'RESTRICTED') {
    return (
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 flex items-center justify-center',
          posClass,
        )}
      >
        <div className="h-[7px] w-11 rounded-[1px] bg-[#6B3A34] border border-[#3B211E] flex items-center justify-center">
          <span className="h-[3px] w-2 rounded-full bg-[#E8B8B2]" />
        </div>
      </div>
    );
  }

  if (access === 'KNOCK_REQUIRED') {
    const activeKnock = isKnocking || incomingKnockerCount > 0;
    return (
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center',
          posClass,
        )}
      >
        {/* Closed walnut door leaf */}
        <div
          className={cn(
            'relative h-[7px] w-12 rounded-[1px] border transition-colors',
            activeKnock
              ? 'bg-[#D68B29] border-[#7A4B08]'
              : 'bg-[#8C6239] border-[#4A3219] group-hover:bg-[#A67443]',
          )}
        >
          {/* Brass handle dot */}
          <span className="absolute right-1.5 top-1/2 -translate-y-1/2 h-[3px] w-[3px] rounded-full bg-[#F5DEB3]" />
          {activeKnock && (
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-5 w-5 rounded-full border-2 border-studio-amber knock-ripple" />
          )}
        </div>
        {/* Architectural 90-degree door swing arc inside the room */}
        <svg
          viewBox="0 0 36 18"
          className={cn(
            'w-9 h-4 text-[#8C6239]/55',
            isNorth ? 'mt-0.5' : '-order-1 mb-0.5 rotate-180',
          )}
        >
          <line x1="2" y1="0" x2="2" y2="16" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M 2 16 A 16 16 0 0 0 18 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="2.5 2"
          />
        </svg>
      </div>
    );
  }

  // DIRECT_ENTRY or TEMP_GRANTED: open doorway threshold cut through the wall
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 flex items-center justify-center',
        posClass,
      )}
    >
      <div
        className={cn(
          'h-[7px] w-14 border-x-2 border-[#3C3731] transition-colors',
          isCurrentRoom
            ? 'bg-[#CFE7D8]'
            : 'bg-[#E9E5DC] group-hover:bg-[#DCE7DF]',
        )}
      />
    </div>
  );
}

interface FloorRoomChamberProps {
  room: RoomDTO;
  occupants: PresenceStateDTO[];
  selfMembershipId: string;
  isCurrentRoom: boolean;
  isKnockingThisRoom: boolean;
  incomingKnocksForRoom: KnockRequestDTO[];
  isHighlighted: boolean;
  doorEdge: 'north' | 'south';
  seatOverrides: Record<string, string>;
  minHeightClass?: string;
  colSpanClass?: string;
  onEnter: (roomId: string) => void;
  onZoomIntoRoom: (roomId: string) => void;
  onKnock: (roomId: string, note: string) => void;
  onCancelKnock: () => void;
  onRestrictedClick?: (room: RoomDTO) => void;
}

function FloorRoomChamber({
  room,
  occupants,
  selfMembershipId,
  isCurrentRoom,
  isKnockingThisRoom,
  incomingKnocksForRoom,
  isHighlighted,
  doorEdge,
  seatOverrides,
  minHeightClass = 'min-h-[212px]',
  colSpanClass = '',
  onEnter,
  onZoomIntoRoom,
  onKnock,
  onCancelKnock,
  onRestrictedClick,
}: FloorRoomChamberProps) {
  const [knockComposerOpen, setKnockComposerOpen] = useState(false);
  const [knockNote, setKnockNote] = useState('');

  const access = room.effectiveAccess ?? room.defaultAccess;
  const isRestricted = access === 'RESTRICTED';
  const isKnockRequired = access === 'KNOCK_REQUIRED';
  const theme = getRoomTheme(room);

  const assignment = useMemo(
    () => assignOccupantsToSeats(room, occupants, seatOverrides),
    [room, occupants, seatOverrides],
  );

  const occupiedSeatIds = useMemo(
    () => new Set(Object.keys(assignment.occupantBySeatId)),
    [assignment.occupantBySeatId],
  );

  const activeSpeakers = occupants.filter((o) => o.isSpeaking && !o.isMuted);

  function handleRoomClick() {
    if (knockComposerOpen) return;
    if (isCurrentRoom) {
      onZoomIntoRoom(room.id);
      return;
    }
    if (isRestricted) {
      onRestrictedClick?.(room);
      return;
    }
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
      onClick={handleRoomClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleRoomClick();
        }
      }}
      className={cn(
        'group relative flex flex-col text-left transition-all duration-150 select-none overflow-visible',
        theme.floorClass,
        minHeightClass,
        colSpanClass,
        isRestricted ? 'cursor-not-allowed opacity-80' : 'cursor-pointer',
        isCurrentRoom && 'ring-2 ring-inset ring-ink-900 z-10',
        isHighlighted && !isCurrentRoom && 'ring-2 ring-inset ring-studio-slate z-10',
      )}
    >
      {/* Subtle architectural hover sheen without glossy slop */}
      {!isRestricted && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-ink-900/0 group-hover:bg-ink-900/[0.025] transition-colors z-[1]"
        />
      )}

      {/* Architectural Room Header Lintel (sits cleanly above the interior floor so text never covers desks/seats) */}
      <div
        className={cn(
          'relative z-20 flex items-center justify-between gap-2 px-3 py-2 border-b border-black/[0.08] backdrop-blur-[1px]',
          isCurrentRoom ? 'bg-ink-900 text-paper-50' : 'bg-white/75 text-ink-900',
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-2.5 w-1 rounded-full shrink-0"
            style={{ backgroundColor: isCurrentRoom ? '#58C48B' : theme.wallAccent }}
          />
          <span
            className={cn(
              'font-mono text-[9.5px] tracking-[0.06em] shrink-0',
              isCurrentRoom ? 'text-paper-300' : 'text-ink-400',
            )}
          >
            {room.layout.roomCode}
          </span>
          <h3 className="text-[12.5px] font-semibold tracking-[-0.015em] truncate">
            {room.name}
          </h3>
          {room.type === 'VERANDA' && (
            <Trees
              className={cn(
                'h-3 w-3 shrink-0',
                isCurrentRoom ? 'text-[#89D8AD]' : 'text-studio-emerald',
              )}
            />
          )}
          {room.type === 'CANTEEN' && (
            <Coffee
              className={cn(
                'h-3 w-3 shrink-0',
                isCurrentRoom ? 'text-[#E8C59B]' : 'text-studio-walnut',
              )}
            />
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Live speaking pill */}
          {activeSpeakers.length > 0 && (
            <span
              className={cn(
                'hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] uppercase',
                isCurrentRoom
                  ? 'bg-studio-emerald/25 text-[#93E3B6]'
                  : 'bg-[#E9F5EE] text-studio-emerald',
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
              Live
            </span>
          )}

          {/* Access state */}
          {isRestricted ? (
            <span className="inline-flex items-center gap-1 rounded bg-[#FBEFED] border border-[#E5C5C1] px-1.5 py-0.5 font-mono text-[9px] text-studio-brick">
              <Lock className="h-2.5 w-2.5" /> Locked
            </span>
          ) : isKnockRequired && !isCurrentRoom ? (
            <span className="inline-flex items-center gap-1 rounded bg-[#FDF5E8] border border-[#E8D0AC] px-1.5 py-0.5 font-mono text-[9px] text-studio-amber">
              <DoorClosed className="h-2.5 w-2.5" /> Knock
            </span>
          ) : null}

          {/* Occupancy count */}
          <span
            className={cn(
              'inline-flex items-center gap-1 font-mono text-[10px]',
              isCurrentRoom ? 'text-paper-200' : 'text-ink-500',
            )}
          >
            <Users className="h-2.5 w-2.5 opacity-70" />
            {occupants.length}/{resolveRoomSeatCount(room)}
          </span>

          {/* Inside-room zoom trigger when this is your active room */}
          {isCurrentRoom && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onZoomIntoRoom(room.id);
              }}
              title="Step inside room view"
              className="ml-0.5 inline-flex items-center gap-1 rounded bg-white/15 hover:bg-white/25 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.04em] text-paper-50 transition-colors"
            >
              <Maximize2 className="h-2.5 w-2.5" />
              <span className="hidden sm:inline">Inside</span>
            </button>
          )}
        </div>
      </div>

      {/* Physical Room Floor Canvas: Drafted Furniture + Seated Coworkers */}
      <div className="relative flex-1 min-h-[186px] overflow-hidden">
        <RoomArchitecturalInterior
          room={room}
          detail="plan"
          occupiedSeatIds={occupiedSeatIds}
        />

        {/* Seated Occupants Anchored Directly Onto Chairs */}
        {assignment.seats.map((seat) => {
          const person = assignment.occupantBySeatId[seat.id];
          if (!person) return null;
          return (
            <SeatedPersonToken
              key={person.membershipId}
              person={person}
              isSelf={person.membershipId === selfMembershipId}
              scale="plan"
              x={seat.x}
              y={seat.y}
              seatLabel={seat.label}
            />
          );
        })}

        {/* Standing overflow visitors if room exceeds drawn chair count (e.g. CEO / CTO / HR) */}
        {assignment.overflow.length > 0 && (
          <div className="absolute bottom-2 right-2 z-20 inline-flex items-center gap-1 rounded border border-[#E8D0AC] bg-[#FDF5E8]/95 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#8A500B] shadow-sm">
            +{assignment.overflow.length} standing
          </div>
        )}

        {/* Quiet room action cue on hover (or active knock state) */}
        <div className="pointer-events-none absolute bottom-1.5 left-2.5 z-20 flex items-center gap-1.5">
          {isCurrentRoom ? (
            <span className="inline-flex items-center gap-1 rounded bg-ink-900/85 px-1.5 py-0.5 font-mono text-[9px] text-paper-50">
              <Radio className="h-2.5 w-2.5 text-[#58C48B]" />
              You are here · Click to step inside
            </span>
          ) : isKnockingThisRoom ? (
            <span className="pointer-events-auto inline-flex items-center gap-1.5 rounded border border-[#D6A665] bg-[#FDF6E9]/95 px-2 py-0.5 font-mono text-[9.5px] text-[#8A500B] shadow-sm">
              Knocking at door...
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCancelKnock();
                }}
                className="underline underline-offset-2 font-semibold hover:text-ink-900"
              >
                Cancel
              </button>
            </span>
          ) : incomingKnocksForRoom.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded border border-[#D6A665] bg-[#FDF6E9] px-2 py-0.5 font-mono text-[9.5px] text-[#8A500B] shadow-sm">
              {incomingKnocksForRoom[0]!.knockerName.split(' ')[0]} is knocking at the door
            </span>
          ) : !isRestricted ? (
            <span className="rounded bg-white/85 border border-black/10 px-1.5 py-0.5 font-mono text-[9px] text-ink-700 opacity-0 group-hover:opacity-100 transition-opacity">
              {isKnockRequired ? 'Click to knock on door' : 'Click to walk in'}
            </span>
          ) : null}
        </div>
      </div>

      {/* Architectural Doorway Hardware on Corridor Wall */}
      <WallDoorway
        edge={doorEdge}
        access={access}
        isCurrentRoom={isCurrentRoom}
        isKnocking={isKnockingThisRoom}
        incomingKnockerCount={incomingKnocksForRoom.length}
      />

      {/* Inline Door-Knock Composer (Positioned cleanly over room chamber) */}
      {knockComposerOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-30 bg-[#FAF9F5]/95 p-3.5 flex flex-col justify-between border-2 border-ink-900"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-studio-amber">
                Private Door · {room.layout.roomCode}
              </p>
              <p className="text-xs font-semibold text-ink-900">Knock on {room.name}</p>
            </div>
            <button
              type="button"
              onClick={() => setKnockComposerOpen(false)}
              className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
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
            placeholder="Quick note at the door (optional)"
            className="w-full rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:outline-none"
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
              Knock on door
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function getWorkSpanClass(room: RoomDTO, totalInWing: number): string {
  // Respect 12-column architectural proportions from room.layout.colSpan when standard floor
  if (totalInWing <= 2) return 'lg:col-span-6';
  const span = room.layout?.colSpan ?? 4;
  if (span >= 7) return 'lg:col-span-7';
  if (span === 6) return 'lg:col-span-6';
  if (span === 5) return 'lg:col-span-5';
  if (span === 4) return 'lg:col-span-4';
  if (span <= 3) return 'lg:col-span-3';
  return 'lg:col-span-4';
}

export function OfficeFloorPlan({
  companyName,
  rooms,
  occupantsByRoom,
  corridorMembers,
  selfMembershipId,
  activeRoomId,
  outgoingKnock,
  incomingKnocks,
  highlightedRoomId,
  zoneFilter,
  seatOverridesByRoom,
  recentActivity,
  onEnterRoom,
  onZoomIntoRoom,
  onKnockRoom,
  onCancelKnock,
  onRestrictedRoomClick,
}: OfficeFloorPlanProps) {
  // Partition rooms spatially into the building's 3 physical architectural bands
  const wings = useMemo(() => {
    const northSuite = rooms.filter(
      (r) =>
        r.zone === 'EXECUTIVE' ||
        r.type === 'MEETING' ||
        r.type === 'CONFERENCE' ||
        (r.type === 'CABIN' && r.zone !== 'WORKSPACE'),
    );
    const socialWing = rooms.filter(
      (r) => r.zone === 'SOCIAL' || r.type === 'VERANDA' || r.type === 'CANTEEN',
    );
    const assigned = new Set([...northSuite.map((r) => r.id), ...socialWing.map((r) => r.id)]);
    const workFloor = rooms.filter((r) => !assigned.has(r.id));

    // Preserve spatial drafting order (gridY then gridX)
    const byLayout = (a: RoomDTO, b: RoomDTO) =>
      (a.layout?.gridY ?? 0) - (b.layout?.gridY ?? 0) ||
      (a.layout?.gridX ?? 0) - (b.layout?.gridX ?? 0);

    return {
      northSuite: [...northSuite].sort(byLayout),
      workFloor: [...workFloor].sort(byLayout),
      socialWing: [...socialWing].sort(byLayout),
    };
  }, [rooms]);

  const showNorth = zoneFilter === 'ALL' || zoneFilter === 'EXECUTIVE';
  const showWork = zoneFilter === 'ALL' || zoneFilter === 'WORKSPACE';
  const showSocial = zoneFilter === 'ALL' || zoneFilter === 'SOCIAL';

  const knocksByRoomId = useMemo(() => {
    const map = new Map<string, KnockRequestDTO[]>();
    for (const k of incomingKnocks) {
      const arr = map.get(k.roomId) ?? [];
      arr.push(k);
      map.set(k.roomId, arr);
    }
    return map;
  }, [incomingKnocks]);

  return (
    <div className="mx-auto w-full max-w-[1680px] 3xl:max-w-[2100px] pb-8">
      {/* Architectural Drawing Scale / Legend Strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-500">
        <div className="flex items-center gap-2">
          <Compass className="h-3.5 w-3.5 text-ink-400" />
          <span>
            Walk into any open room to join live voice &amp; sit at a desk. Click your active room to step inside.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[10px] text-ink-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-studio-emerald" /> Speaking
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[4px] w-3.5 rounded-[1px] bg-[#8C6239]" /> Door (Knock)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[4px] w-3.5 border-x border-ink-700 bg-[#E9E5DC]" /> Open Doorway
          </span>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* CONNECTED PHYSICAL OFFICE BUILDING SHELL                             */}
      {/* ==================================================================== */}
      <div className="relative rounded-[4px] border-[4px] border-[#38332D] bg-[#38332D] shadow-[0_14px_40px_rgba(26,25,23,0.10)]">
        {/* North Facade Architectural Window Ribbon */}
        <div className="flex items-center justify-between bg-[#2E2A25] px-4 py-1.5 text-[9.5px] font-mono uppercase tracking-[0.12em] text-[#BDB6AA]">
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-8 rounded-full bg-[#8CB0C4]/70" />
            NORTH FACADE · DAYLIGHT WINDOWS
          </span>
          <span className="hidden sm:inline text-[#D9D3C7]">{companyName} · FLOOR 01 PLAN</span>
          <span className="hidden md:flex items-center gap-2">
            SCALE 1:100
            <span className="h-1.5 w-8 rounded-full bg-[#8CB0C4]/70" />
          </span>
        </div>

        {/* 1. NORTH WING: Executive Cabins & Meeting / Conference Suite */}
        {showNorth && wings.northSuite.length > 0 && (
          <section aria-label="Executive Cabins and Meeting Suite">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-[3px] bg-[#38332D]">
              {wings.northSuite.map((room) => (
                <FloorRoomChamber
                  key={room.id}
                  room={room}
                  occupants={occupantsByRoom.get(room.id) ?? []}
                  selfMembershipId={selfMembershipId}
                  isCurrentRoom={activeRoomId === room.id}
                  isKnockingThisRoom={outgoingKnock?.roomId === room.id}
                  incomingKnocksForRoom={knocksByRoomId.get(room.id) ?? []}
                  isHighlighted={highlightedRoomId === room.id}
                  doorEdge="south"
                  seatOverrides={seatOverridesByRoom[room.id] ?? {}}
                  minHeightClass="min-h-[180px] sm:min-h-[214px]"
                  onEnter={onEnterRoom}
                  onZoomIntoRoom={onZoomIntoRoom}
                  onKnock={onKnockRoom}
                  onCancelKnock={onCancelKnock}
                  onRestrictedClick={onRestrictedRoomClick}
                />
              ))}
            </div>
          </section>
        )}

        {/* 2. MAIN OFFICE CORRIDOR / RECEPTION HALLWAY (Connects North Wing & Work Bays) */}
        {(showNorth || showWork) && (
          <div className="relative floor-corridor border-y-[2px] border-[#38332D] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 min-h-[54px]">
            {/* Subtle architectural corridor floor runner line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-1/2 -translate-y-1/2 border-t border-dashed border-[#A8A092]/55"
            />

            {/* Left: Reception / Entrance Threshold */}
            <div className="relative z-10 flex items-center gap-2.5 bg-[#E9E5DC]/95 pr-3">
              <div className="flex items-center gap-1.5 rounded border border-[#BFB6A6] bg-[#F5F2EB] px-2 py-1 shadow-sm">
                <span className="h-2.5 w-1.5 rounded-[1px] bg-[#8C6239]" />
                <span className="font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-ink-700">
                  Reception &amp; Main Corridor
                </span>
              </div>
              {recentActivity && (
                <span className="hidden lg:inline text-[11px] text-ink-500">
                  {recentActivity}
                </span>
              )}
            </div>

            {/* Center/Right: Online Colleagues Currently Walking in the Corridor (not in a room) */}
            <div className="relative z-10 flex flex-wrap items-center gap-2 bg-[#E9E5DC]/95 pl-2">
              {corridorMembers.length > 0 ? (
                <>
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-ink-500">
                    In hallway:
                  </span>
                  {corridorMembers.slice(0, 8).map((person) => {
                    const isSelf = person.membershipId === selfMembershipId;
                    return (
                      <div
                        key={person.membershipId}
                        title={`${person.fullName} · ${person.jobTitle} (${STATUS_META[person.status].label})`}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border pl-0.5 pr-2 py-0.5 shadow-sm',
                          isSelf
                            ? 'bg-ink-900 border-ink-900 text-paper-50'
                            : 'bg-white border-[#CEC7B8] text-ink-900',
                        )}
                      >
                        <Avatar
                          name={person.fullName}
                          avatarUrl={person.avatarUrl}
                          seed={person.membershipId}
                          size="xs"
                          status={person.status}
                        />
                        <span className="text-[10.5px] font-medium max-w-[82px] truncate">
                          {person.fullName.split(' ')[0]}
                          {isSelf ? ' (you)' : ''}
                        </span>
                      </div>
                    );
                  })}
                  {corridorMembers.length > 8 && (
                    <span className="font-mono text-[10px] text-ink-500">
                      +{corridorMembers.length - 8}
                    </span>
                  )}
                </>
              ) : (
                <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-400">
                  Hallway clear · All online staff inside rooms
                </span>
              )}
            </div>
          </div>
        )}

        {/* 3. CENTRAL WORK FLOOR: Department Work Bays, HR Cabin & Common Hub */}
        {showWork && wings.workFloor.length > 0 && (
          <section aria-label="Department Work Bays and Common Floor">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-[3px] bg-[#38332D]">
              {wings.workFloor.map((room, idx) => {
                // Top row of work floor opens north into Main Corridor; second row opens south into Gallery
                const opensNorth = (room.layout?.gridY ?? 2) <= 2 && idx < 3;
                return (
                  <FloorRoomChamber
                    key={room.id}
                    room={room}
                    occupants={occupantsByRoom.get(room.id) ?? []}
                    selfMembershipId={selfMembershipId}
                    isCurrentRoom={activeRoomId === room.id}
                    isKnockingThisRoom={outgoingKnock?.roomId === room.id}
                    incomingKnocksForRoom={knocksByRoomId.get(room.id) ?? []}
                    isHighlighted={highlightedRoomId === room.id}
                    doorEdge={opensNorth ? 'north' : 'south'}
                    seatOverrides={seatOverridesByRoom[room.id] ?? {}}
                    minHeightClass="min-h-[190px] sm:min-h-[224px]"
                    colSpanClass={getWorkSpanClass(room, wings.workFloor.length)}
                    onEnter={onEnterRoom}
                    onZoomIntoRoom={onZoomIntoRoom}
                    onKnock={onKnockRoom}
                    onCancelKnock={onCancelKnock}
                    onRestrictedClick={onRestrictedRoomClick}
                  />
                );
              })}
            </div>
          </section>
        )}

        {/* 4. SOUTH GALLERY / SLIDING GLASS BREEZEWAY */}
        {showSocial && wings.socialWing.length > 0 && (
          <>
            <div className="relative floor-corridor border-y-[2px] border-[#38332D] px-4 py-1.5 flex items-center justify-between text-[9.5px] font-mono uppercase tracking-[0.1em] text-ink-500">
              <span className="inline-flex items-center gap-2">
                <span className="h-[3px] w-10 bg-[#86A994]" />
                GLASS TERRACE DOORS · VERANDA &amp; CANTEEN GALLERY
              </span>
              <span className="hidden sm:inline text-ink-400">
                STEP OUT FOR BREAKS &amp; CASUAL CONVERSATION
              </span>
            </div>

            {/* 5. SOUTH WING: Outdoor Veranda Terrace & Limestone Canteen */}
            <section aria-label="Social Wing — Veranda and Canteen">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-[3px] bg-[#38332D]">
                {wings.socialWing.map((room) => (
                  <FloorRoomChamber
                    key={room.id}
                    room={room}
                    occupants={occupantsByRoom.get(room.id) ?? []}
                    selfMembershipId={selfMembershipId}
                    isCurrentRoom={activeRoomId === room.id}
                    isKnockingThisRoom={outgoingKnock?.roomId === room.id}
                    incomingKnocksForRoom={knocksByRoomId.get(room.id) ?? []}
                    isHighlighted={highlightedRoomId === room.id}
                    doorEdge="north"
                    seatOverrides={seatOverridesByRoom[room.id] ?? {}}
                    minHeightClass="min-h-[190px] sm:min-h-[226px]"
                    onEnter={onEnterRoom}
                    onZoomIntoRoom={onZoomIntoRoom}
                    onKnock={onKnockRoom}
                    onCancelKnock={onCancelKnock}
                    onRestrictedClick={onRestrictedRoomClick}
                  />
                ))}
              </div>
            </section>
          </>
        )}

        {/* South Exterior Perimeter Edge */}
        <div className="flex items-center justify-between bg-[#2E2A25] px-4 py-1.5 text-[9.5px] font-mono uppercase tracking-[0.12em] text-[#A8A194]">
          <span>SOUTH TERRACE BALUSTRADE</span>
          <span className="hidden sm:inline">AUDIO-FIRST · ZERO VIDEO · ZERO RECORDING</span>
        </div>
      </div>
    </div>
  );
}
