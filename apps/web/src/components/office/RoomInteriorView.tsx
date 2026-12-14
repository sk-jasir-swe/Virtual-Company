'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Armchair,
  ArrowLeft,
  BellRing,
  Box,
  Check,
  Coffee,
  DoorClosed,
  DoorOpen,
  LayoutGrid,
  Monitor,
  PenTool,
  Radio,
  Trees,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import type {
  KnockRequestDTO,
  PresenceStateDTO,
  RoomDTO,
  WhiteboardStrokeDTO,
} from '@vo/shared';
import type { ScreenShareState } from '@/lib/audioEngine';
import { Avatar } from '@/components/Avatar';
import { cn } from '@/lib/cn';
import { RoomArchitecturalInterior } from './RoomArchitecturalInterior';
import { RoomWhiteboard } from './RoomWhiteboard';
import { SeatedPersonToken } from './SeatedPersonToken';
import { assignOccupantsToSeats, getRoomTheme, resolveRoomSeatCount } from './roomGeometry';

const OfficeRoom3D = dynamic(
  () => import('@/components/office3d/OfficeRoom3D').then((m) => m.OfficeRoom3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 min-h-[220px] w-full rounded-lg border-2 border-[#38332D] bg-[#24221F] flex items-center justify-center font-mono text-xs text-paper-300">
        Loading 3D office room...
      </div>
    ),
  },
);

interface RoomInteriorViewProps {
  room: RoomDTO;
  allRooms: RoomDTO[];
  occupantsByRoom: Map<string, PresenceStateDTO[]>;
  occupants: PresenceStateDTO[];
  selfMembershipId: string;
  incomingKnocks: KnockRequestDTO[];
  seatOverrides: Record<string, string>;
  participantVolumes: Record<string, number>;
  ambienceEnabled: boolean;
  onToggleAmbience: () => void;
  onSelectSeat: (seatId: string) => void;
  onVolumeChange: (membershipId: string, volume: number) => void;
  onRespondKnock: (knockId: string, roomId: string, decision: 'ACCEPT' | 'REJECT') => void;
  onBackToFloor: () => void;
  onSwitchRoom: (roomId: string) => void;
  screenShare?: ScreenShareState;
  onToggleScreenShare?: () => void;
  incomingWhiteboardStroke?: WhiteboardStrokeDTO | null;
  incomingWhiteboardUndo?: { roomId: string; strokeId: string } | null;
  whiteboardClearSignal?: number;
  raisedHandsByMember?: Record<string, boolean>;
  activeReactionsByMember?: Record<string, { id: string; emoji: string }>;
  onSendReaction?: (emoji: string, raisedHand?: boolean) => void;
  demoMode?: boolean;
  initialVisualMode?: '3d' | '2d' | 'whiteboard';
  initialDemoStrokes?: WhiteboardStrokeDTO[];
  onDemoStrokeAdded?: (roomId: string, stroke: WhiteboardStrokeDTO) => void;
  onDemoWhiteboardCleared?: (roomId: string) => void;
  onVisualModeChange?: (mode: '3d' | '2d' | 'whiteboard') => void;
}

export function RoomInteriorView({
  room,
  allRooms,
  occupantsByRoom,
  occupants,
  selfMembershipId,
  incomingKnocks,
  seatOverrides,
  participantVolumes,
  ambienceEnabled,
  onToggleAmbience,
  onSelectSeat,
  onVolumeChange,
  onRespondKnock,
  onBackToFloor,
  onSwitchRoom,
  screenShare,
  onToggleScreenShare,
  incomingWhiteboardStroke = null,
  incomingWhiteboardUndo = null,
  whiteboardClearSignal = 0,
  raisedHandsByMember = {},
  activeReactionsByMember = {},
  onSendReaction,
  demoMode = false,
  initialVisualMode = '3d',
  initialDemoStrokes,
  onDemoStrokeAdded,
  onDemoWhiteboardCleared,
  onVisualModeChange,
}: RoomInteriorViewProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [interiorVisualMode, setInteriorVisualMode] = useState<'3d' | '2d' | 'whiteboard'>(
    initialVisualMode,
  );
  const screenHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setInteriorVisualMode(initialVisualMode);
  }, [initialVisualMode]);

  function selectVisualMode(mode: '3d' | '2d' | 'whiteboard') {
    setInteriorVisualMode(mode);
    onVisualModeChange?.(mode);
  }

  useEffect(() => {
    const host = screenHostRef.current;
    if (!host) return;
    host.innerHTML = '';
    if (screenShare?.active && screenShare.videoEl) {
      screenShare.videoEl.className = 'w-full max-h-[30dvh] object-contain rounded bg-black';
      host.appendChild(screenShare.videoEl);
    }
  }, [screenShare?.active, screenShare?.videoEl]);

  const theme = getRoomTheme(room);
  const seatCount = resolveRoomSeatCount(room);
  const access = room.effectiveAccess ?? room.defaultAccess;

  const assignment = useMemo(
    () => assignOccupantsToSeats(room, occupants, seatOverrides),
    [room, occupants, seatOverrides],
  );

  const occupiedSeatIds = useMemo(
    () => new Set(Object.keys(assignment.occupantBySeatId)),
    [assignment.occupantBySeatId],
  );

  const selfSeat = assignment.seatByMemberId[selfMembershipId];
  const activeSpeakers = occupants.filter((o) => o.isSpeaking && !o.isMuted);
  const roomKnocks = incomingKnocks.filter((k) => k.roomId === room.id);

  // Neighboring quick-hop rooms: rooms with active people + Veranda/Canteen
  const nearbyRooms = useMemo(() => {
    const candidates = allRooms.filter((r) => {
      if (r.id === room.id) return false;
      const eff = r.effectiveAccess ?? r.defaultAccess;
      return eff === 'DIRECT_ENTRY' || eff === 'TEMP_GRANTED';
    });
    return candidates
      .sort((a, b) => {
        const occDiff = (occupantsByRoom.get(b.id)?.length ?? 0) - (occupantsByRoom.get(a.id)?.length ?? 0);
        if (occDiff !== 0) return occDiff;
        const aSocial = a.type === 'VERANDA' || a.type === 'CANTEEN' ? 1 : 0;
        const bSocial = b.type === 'VERANDA' || b.type === 'CANTEEN' ? 1 : 0;
        return bSocial - aSocial;
      })
      .slice(0, 5);
  }, [allRooms, room.id, occupantsByRoom]);

  return (
    <div
      className="mx-auto w-full h-full flex-1 min-h-0 max-w-[2200px] flex flex-col gap-2 sm:gap-2.5"
      onClick={() => setSelectedMemberId(null)}
    >
      {/* Top Room Architectural Header Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-md border border-paper-300 bg-white px-2.5 sm:px-4 py-2 sm:py-2.5 shadow-room">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToFloor}
            className="inline-flex items-center gap-1.5 rounded border border-paper-300 bg-paper-50 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden xs:inline">Floor Plan</span>
          </button>

          <div className="h-6 w-px bg-paper-300 hidden sm:block" />

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: theme.wallAccent }}
              />
              <span className="font-mono text-[10px] tracking-[0.06em] text-ink-400">
                {room.layout.roomCode}
              </span>
              <span className={cn('rounded px-1.5 py-0.5 font-mono text-[9.5px]', theme.plaqueBg, theme.plaqueText)}>
                {theme.spaceLabel}
              </span>
              {activeSpeakers.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded bg-[#ECF6F0] px-1.5 py-0.5 font-mono text-[9.5px] text-studio-emerald">
                  <Radio className="h-2.5 w-2.5" />
                  {activeSpeakers[0]!.fullName.split(' ')[0]} speaking
                </span>
              )}
            </div>
            <h2 className="mt-0.5 text-sm font-semibold text-ink-900 truncate">{room.name}</h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto no-scrollbar max-w-full">
          {/* 3D Real Room / 2D Plan Switcher */}
          <div className="inline-flex items-center gap-0.5 rounded-md border border-paper-300 bg-paper-50 p-0.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectVisualMode('3d');
              }}
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                interiorVisualMode === '3d'
                  ? 'bg-ink-900 text-paper-50 shadow-sm'
                  : 'text-ink-500 hover:text-ink-900',
              )}
            >
              <Box className="h-3 w-3" />
              <span>3D Room</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectVisualMode('2d');
              }}
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                interiorVisualMode === '2d'
                  ? 'bg-ink-900 text-paper-50 shadow-sm'
                  : 'text-ink-500 hover:text-ink-900',
              )}
            >
              <LayoutGrid className="h-3 w-3" />
              <span>2D Plan</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectVisualMode('whiteboard');
              }}
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                interiorVisualMode === 'whiteboard'
                  ? 'bg-ink-900 text-paper-50 shadow-sm'
                  : 'text-ink-500 hover:text-ink-900',
              )}
            >
              <PenTool className="h-3 w-3" />
              <span>Board</span>
            </button>
          </div>

          {/* Optional Procedural Room Ambience Toggle */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleAmbience();
            }}
            title={`Toggle subtle ${theme.ambienceLabel.toLowerCase()}`}
            className={cn(
              'inline-flex items-center gap-1.5 rounded border px-2 sm:px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors',
              ambienceEnabled
                ? 'border-[#B6D6C2] bg-[#ECF6F0] text-studio-emerald'
                : 'border-paper-300 bg-paper-50 text-ink-500 hover:text-ink-900 hover:bg-paper-200',
            )}
          >
            {room.type === 'VERANDA' ? (
              <Wind className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {ambienceEnabled ? theme.ambienceLabel : 'Ambience'}
            </span>
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                ambienceEnabled ? 'bg-studio-emerald' : 'bg-paper-400',
              )}
            />
          </button>

          <span className="hidden sm:inline-flex items-center gap-1.5 rounded border border-paper-300 bg-paper-50 px-2.5 py-1.5 font-mono text-[11px] text-ink-700 whitespace-nowrap shrink-0">
            <Armchair className="h-3 w-3 text-ink-400" />
            {occupants.length}/{seatCount} seats
          </span>
        </div>
      </div>

      {/* Live Ephemeral Screen Share Stage (Zero Recording) */}
      {screenShare?.active && (
        <div className="shrink-0 rounded-lg border-2 border-[#2F8F5B] bg-[#16181A] p-2.5 sm:p-3 shadow-dock">
          <div className="flex items-center justify-between gap-2 mb-2 text-xs text-paper-100">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px]">
              <Monitor className="h-3.5 w-3.5 text-[#58C48B]" />
              LIVE SCREEN SHARE · {screenShare.sharerName?.toUpperCase() ?? 'ACTIVE'} (ZERO RECORDING)
            </span>
            {screenShare.isLocal && onToggleScreenShare && (
              <button
                type="button"
                onClick={onToggleScreenShare}
                className="rounded bg-[#B8423A] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#9D352E]"
              >
                Stop Sharing
              </button>
            )}
          </div>
          <div ref={screenHostRef} className="w-full flex items-center justify-center" />
        </div>
      )}

      {/* ==================================================================== */}
      {/* 3D REAL ROOM INTERIOR, COLLABORATIVE WHITEBOARD, OR 2D PLAN          */}
      {/* ==================================================================== */}
      {interiorVisualMode === 'whiteboard' ? (
        <RoomWhiteboard
          roomId={room.id}
          roomName={room.name}
          incomingStroke={incomingWhiteboardStroke}
          incomingUndo={incomingWhiteboardUndo}
          clearSignal={whiteboardClearSignal}
          demoMode={demoMode}
          initialDemoStrokes={initialDemoStrokes}
          onDemoStrokeAdded={onDemoStrokeAdded}
          onDemoCleared={onDemoWhiteboardCleared}
        />
      ) : interiorVisualMode === '3d' ? (
        <OfficeRoom3D
          room={room}
          occupants={occupants}
          selfMembershipId={selfMembershipId}
          incomingKnocks={incomingKnocks}
          seatOverrides={seatOverrides}
          participantVolumes={participantVolumes}
          onSelectSeat={onSelectSeat}
          onVolumeChange={onVolumeChange}
          onRespondKnock={onRespondKnock}
          onBackToFloor={onBackToFloor}
          raisedHandsByMember={raisedHandsByMember}
          activeReactionsByMember={activeReactionsByMember}
          onSendReaction={onSendReaction}
        />
      ) : (
      <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="relative mx-auto w-full max-w-[1280px] 3xl:max-w-[1560px]">
        {/* Outer Structural Walls of this Room */}
        <div className="relative rounded-[4px] border-[5px] border-[#38332D] bg-[#38332D] shadow-[0_16px_44px_rgba(26,25,23,0.12)]">
          {/* Top Wall Architectural Trim */}
          <div className="flex items-center justify-between bg-[#2E2A25] px-4 py-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#BDB6AA]">
            <span>
              {room.type === 'VERANDA'
                ? 'GLASS SLIDING ENTRY · TERRACE'
                : 'INTERIOR WALL · ACOUSTIC SEAL ACTIVE'}
            </span>
            <span className="hidden sm:inline text-[#DDD7CC]">
              {selfSeat ? `YOUR SEAT: ${selfSeat.label}` : 'CLICK ANY EMPTY CHAIR TO MOVE'}
            </span>
          </div>

          {/* Proportional Room Floor Canvas — guarantees pixel-exact furniture/seat alignment (1–100 seats) */}
          <div className="overflow-x-auto">
          <div
            className={cn(
              'relative w-full aspect-[400/260] sm:min-h-[340px] overflow-visible',
              seatCount > 40 && 'min-w-[680px]',
              theme.floorClass,
            )}
          >
            {/* Handcrafted Full-Detail Architectural Interior SVG */}
            <RoomArchitecturalInterior
              room={room}
              detail="full"
              occupiedSeatIds={occupiedSeatIds}
            />

            {/* Clickable Empty Chairs — Sit Anywhere in the Room */}
            {assignment.seats.map((seat) => {
              const occupant = assignment.occupantBySeatId[seat.id];
              if (occupant) return null;
              const isMegaRoom = seatCount > 40;
              const isDenseRoom = seatCount > 16;

              return (
                <button
                  key={seat.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMemberId(null);
                    onSelectSeat(seat.id);
                  }}
                  style={{
                    left: `${seat.x}%`,
                    top: `${seat.y}%`,
                  }}
                  title={`Move to ${seat.label}`}
                  className={cn(
                    'group/seat absolute -translate-x-1/2 -translate-y-1/2 z-10 rounded-full flex items-center justify-center focus:outline-none',
                    isMegaRoom ? 'h-6 w-6' : isDenseRoom ? 'h-8 w-8' : 'h-11 w-11',
                  )}
                >
                  <span
                    className={cn(
                      'rounded-full border border-dashed border-ink-700/0 group-hover/seat:border-ink-900/55 group-hover/seat:bg-white/60 transition-all duration-150',
                      isMegaRoom ? 'h-5 w-5' : isDenseRoom ? 'h-6 w-6' : 'h-8 w-8',
                    )}
                  />
                  <span className="pointer-events-none absolute -bottom-5 whitespace-nowrap rounded bg-ink-900 px-1.5 py-0.5 font-mono text-[9px] text-paper-50 opacity-0 group-hover/seat:opacity-100 transition-opacity shadow-sm z-30">
                    Sit · {seat.label}
                  </span>
                </button>
              );
            })}

            {/* Seated Occupants with Live Acoustic Rings & Interactive Popovers */}
            {assignment.seats.map((seat) => {
              const person = assignment.occupantBySeatId[seat.id];
              if (!person) return null;

              return (
                <SeatedPersonToken
                  key={person.membershipId}
                  person={person}
                  isSelf={person.membershipId === selfMembershipId}
                  scale="interior"
                  compact={seatCount > 16}
                  x={seat.x}
                  y={seat.y}
                  seatLabel={seat.label}
                  volume={participantVolumes[person.membershipId] ?? 1}
                  onVolumeChange={(v) => onVolumeChange(person.membershipId, v)}
                  selected={selectedMemberId === person.membershipId}
                  onSelect={() =>
                    setSelectedMemberId((prev) =>
                      prev === person.membershipId ? null : person.membershipId,
                    )
                  }
                />
              );
            })}

            {/* Standing Visitors Strip (e.g. CEO / CTO / HR standing in a full room) */}
            {assignment.overflow.length > 0 && (
              <div className="absolute bottom-3 right-3 z-20 flex flex-wrap items-center gap-1.5 rounded-md border border-[#E8D0AC] bg-white/95 px-2.5 py-1.5 shadow-sm max-w-[300px]">
                <span className="font-mono text-[9.5px] font-semibold uppercase text-[#8A500B] mr-1">
                  Standing in room:
                </span>
                {assignment.overflow.map((p) => (
                  <button
                    key={p.membershipId}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedMemberId((prev) =>
                        prev === p.membershipId ? null : p.membershipId,
                      );
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border pl-0.5 pr-2 py-0.5 text-[10px] transition-colors',
                      p.isSpeaking && !p.isMuted
                        ? 'border-[#58C48B] bg-[#ECF6F0] text-studio-emerald font-semibold'
                        : 'border-paper-200 bg-paper-50 text-ink-900 hover:border-ink-400',
                    )}
                  >
                    <Avatar
                      name={p.fullName}
                      avatarUrl={p.avatarUrl}
                      seed={p.membershipId}
                      size="xs"
                      status={p.status}
                    />
                    <span>{p.fullName.split(' ')[0]}</span>
                    {p.roleName && (
                      <span className="font-mono text-[8.5px] text-ink-400">
                        · {p.roleName.split(' ')[0]}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Physical Doorway Knock Visitor Waiting Outside the Door */}
            {roomKnocks.length > 0 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 w-[310px] max-w-[92%] rounded-md border-2 border-[#B4690E] bg-[#FFFDF8] p-3 shadow-dock"
              >
                <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.06em] text-studio-amber">
                  <BellRing className="h-3.5 w-3.5" />
                  <span>At the door of {room.name}</span>
                </div>
                <div className="mt-2 flex items-center gap-2.5">
                  <Avatar
                    name={roomKnocks[0]!.knockerName}
                    avatarUrl={roomKnocks[0]!.knockerAvatarUrl}
                    seed={roomKnocks[0]!.knockerMembershipId}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink-900 truncate">
                      {roomKnocks[0]!.knockerName}
                    </p>
                    <p className="text-[11px] text-ink-500 truncate">
                      {roomKnocks[0]!.note || `${roomKnocks[0]!.knockerRoleName} is knocking`}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onRespondKnock(roomKnocks[0]!.knockId, roomKnocks[0]!.roomId, 'REJECT')
                    }
                    className="inline-flex items-center justify-center gap-1 rounded border border-paper-300 bg-paper-50 py-1 text-xs font-medium text-ink-700 hover:bg-paper-200"
                  >
                    <X className="h-3 w-3" /> Decline
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onRespondKnock(roomKnocks[0]!.knockId, roomKnocks[0]!.roomId, 'ACCEPT')
                    }
                    className="inline-flex items-center justify-center gap-1 rounded bg-ink-900 py-1 text-xs font-medium text-paper-50 hover:bg-ink-700"
                  >
                    <Check className="h-3 w-3" /> Open door
                  </button>
                </div>
              </div>
            )}

            {/* Physical Doorway Threshold Indicator along Bottom Wall */}
            <div className="pointer-events-none absolute -bottom-[7px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-sm border border-[#38332D] bg-[#EAE6DC] px-3 py-0.5 shadow-sm">
              {access === 'KNOCK_REQUIRED' || room.type === 'CABIN' ? (
                <DoorClosed className="h-3 w-3 text-[#7F5934]" />
              ) : (
                <DoorOpen className="h-3 w-3 text-studio-emerald" />
              )}
              <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-ink-700">
                {room.type === 'CABIN' ? 'Cabin Door · Corridor' : 'Corridor Doorway'}
              </span>
            </div>
          </div>
          </div>

          {/* Bottom Wall Footer Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#2E2A25] px-4 py-1.5 font-mono text-[9.5px] text-[#ABA498]">
            <span>{room.description || `${room.name} — live voice isolated to this room`}</span>
            <span className="hidden md:inline text-[#C9C3B7]">
              CLICK ANY SEAT TO MOVE · CLICK A COWORKER FOR VOLUME
            </span>
          </div>
        </div>
      </div>
      </div>
      )}

      {/* Quick Adjacent Corridor Navigation */}
      {nearbyRooms.length > 0 && (
        <div className="shrink-0 mx-auto w-full max-w-[1100px] hidden sm:flex items-center justify-between gap-2 rounded-md border border-paper-300 bg-white/85 px-3 py-1.5 overflow-x-auto no-scrollbar">
          <span className="font-mono text-[10px] uppercase tracking-[0.07em] text-ink-400 whitespace-nowrap shrink-0">
            Step across corridor:
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {nearbyRooms.map((target) => {
              const count = occupantsByRoom.get(target.id)?.length ?? 0;
              return (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => onSwitchRoom(target.id)}
                  className="inline-flex items-center gap-1.5 rounded border border-paper-300 bg-paper-50 px-2.5 py-1 text-[11px] font-medium text-ink-700 hover:border-ink-500 hover:bg-white whitespace-nowrap transition-colors"
                >
                  {target.type === 'VERANDA' && <Trees className="h-3 w-3 text-studio-emerald" />}
                  {target.type === 'CANTEEN' && <Coffee className="h-3 w-3 text-studio-walnut" />}
                  <span>{target.name}</span>
                  {count > 0 && (
                    <span className="rounded bg-[#ECF6F0] px-1 font-mono text-[9.5px] text-studio-emerald">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
