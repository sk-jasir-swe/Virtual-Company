'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  DoorClosed,
  Headphones,
  Mic,
  MicOff,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RoomType } from '@vo/shared';
import { cn } from '@/lib/cn';
import { playDoorKnockSound, playDoorStepSound, playRoomChime } from '@/lib/soundEffects';

interface MiniPerson {
  initials: string;
  name: string;
  color: string;
  speaking?: boolean;
  note?: string;
}

interface MiniRoom {
  id: string;
  code: string;
  name: string;
  type: RoomType;
  access: 'DIRECT' | 'KNOCK';
  capacity: number;
  floorClass: string;
  borderClass: string;
  accentColor: string;
  colSpanClass: string;
  statusLabel: string;
  people: MiniPerson[];
  chatLine: { sender: string; text: string };
  knockReply?: { host: string; text: string };
}

const MINI_ROOMS: MiniRoom[] = [
  {
    id: 'ceo-cabin',
    code: 'CAB-01',
    name: 'CEO Cabin',
    type: 'CABIN',
    access: 'KNOCK',
    capacity: 6,
    floorClass: 'floor-oak',
    borderClass: 'border-[#D2C1AA] border-t-2 border-t-[#8C6239]',
    accentColor: '#8C6239',
    colSpanClass: 'col-span-6 sm:col-span-4',
    statusLabel: 'IN MEETING',
    people: [{ initials: 'AM', name: 'Aarav', color: '#5C4B3B' }],
    chatLine: { sender: 'Aarav', text: 'Come on in — Q4 roadmap doc is pinned in room notes.' },
    knockReply: { host: 'Aarav', text: 'Door unlocked — stepping in as temporary guest.' },
  },
  {
    id: 'cto-cabin',
    code: 'CAB-02',
    name: 'CTO Cabin',
    type: 'CABIN',
    access: 'KNOCK',
    capacity: 6,
    floorClass: 'floor-oak',
    borderClass: 'border-[#D2C1AA] border-t-2 border-t-[#8C6239]',
    accentColor: '#8C6239',
    colSpanClass: 'col-span-6 sm:col-span-4',
    statusLabel: 'IN MEETING',
    people: [{ initials: 'ML', name: 'Maya', color: '#2F4858', speaking: true, note: 'Speaking' }],
    chatLine: { sender: 'Maya', text: 'Good timing! Let us pull up the LiveKit region diagram.' },
    knockReply: { host: 'Maya', text: 'Maya accepted your knock — prior chat kept private.' },
  },
  {
    id: 'meeting-room',
    code: 'MTG-01',
    name: 'Meeting Room',
    type: 'MEETING',
    access: 'DIRECT',
    capacity: 12,
    floorClass: 'floor-stone',
    borderClass: 'border-paper-300',
    accentColor: '#254E70',
    colSpanClass: 'col-span-12 sm:col-span-4',
    statusLabel: 'IN MEETING',
    people: [],
    chatLine: { sender: 'System', text: 'Open suite · Shared whiteboard & live polls ready.' },
  },
  {
    id: 'dev-room',
    code: 'DEV-01',
    name: 'Developer Room',
    type: 'WORK',
    access: 'DIRECT',
    capacity: 20,
    floorClass: 'floor-studio',
    borderClass: 'border-paper-300',
    accentColor: '#254E70',
    colSpanClass: 'col-span-12 sm:col-span-7',
    statusLabel: 'WORKING',
    people: [
      { initials: 'RV', name: 'Rohan', color: '#354F52', speaking: true },
      { initials: 'ER', name: 'Elena', color: '#4A5D4E' },
      { initials: 'MC', name: 'Marcus', color: '#3D5263' },
      { initials: 'VN', name: 'Vikram', color: '#536258' },
    ],
    chatLine: {
      sender: 'Rohan',
      text: 'Deployment pipeline is green — reviewing PR #142 on open mic.',
    },
  },
  {
    id: 'design-room',
    code: 'DES-01',
    name: 'Designer Room',
    type: 'WORK',
    access: 'DIRECT',
    capacity: 14,
    floorClass: 'floor-studio',
    borderClass: 'border-paper-300',
    accentColor: '#6D547E',
    colSpanClass: 'col-span-12 sm:col-span-5',
    statusLabel: 'WORKING',
    people: [
      { initials: 'SK', name: 'Sana', color: '#6B4E53', speaking: true },
      { initials: 'LS', name: 'Lucas', color: '#7A5C3E' },
    ],
    chatLine: {
      sender: 'Sana',
      text: 'Dropped the updated floor elevation specs on the room whiteboard.',
    },
  },
  {
    id: 'veranda',
    code: 'VRD-01',
    name: 'Veranda / Balcony',
    type: 'VERANDA',
    access: 'DIRECT',
    capacity: 20,
    floorClass: 'floor-terrace',
    borderClass: 'border-[#C1D1BE] border-b-2 border-b-dashed',
    accentColor: '#1E6E46',
    colSpanClass: 'col-span-12 sm:col-span-6',
    statusLabel: 'ON BREAK',
    people: [{ initials: 'NP', name: 'Nadia', color: '#3F6248', note: 'On Break' }],
    chatLine: {
      sender: 'Nadia',
      text: 'Status set to On Break — stretch out here and hop back in one click.',
    },
  },
  {
    id: 'canteen',
    code: 'CNT-01',
    name: 'Canteen',
    type: 'CANTEEN',
    access: 'DIRECT',
    capacity: 30,
    floorClass: 'floor-canteen',
    borderClass: 'border-[#DFCEBC]',
    accentColor: '#8A5A2B',
    colSpanClass: 'col-span-12 sm:col-span-6',
    statusLabel: 'ON BREAK',
    people: [{ initials: 'CB', name: 'Chloe', color: '#8A5A2B', note: 'Tea Break' }],
    chatLine: {
      sender: 'Chloe',
      text: 'Chai & filter coffee break at 1:00 PM — pull up a chair.',
    },
  },
];

export function LandingInteractiveFloor() {
  const [activeRoomId, setActiveRoomId] = useState<string>('dev-room');
  const [knockGuestRoomId, setKnockGuestRoomId] = useState<string | null>(null);
  const [knockingRoomId, setKnockingRoomId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [activityNotice, setActivityNotice] = useState<string>(
    'Click any room to walk in — or click CEO / CTO Cabin to knock.',
  );
  const knockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (knockTimerRef.current) clearTimeout(knockTimerRef.current);
    };
  }, []);

  const currentRoom = MINI_ROOMS.find((r) => r.id === activeRoomId) ?? MINI_ROOMS[3]!;
  const isKnockGuest = knockGuestRoomId === activeRoomId;

  function handleRoomClick(room: MiniRoom) {
    if (room.id === activeRoomId) return;

    if (knockTimerRef.current) {
      clearTimeout(knockTimerRef.current);
      knockTimerRef.current = null;
    }

    if (room.access === 'KNOCK') {
      setKnockingRoomId(room.id);
      setActivityNotice(`Knocking on ${room.name}... waiting for ${room.people[0]?.name ?? 'host'}`);
      if (sfxEnabled) {
        try {
          playDoorKnockSound();
        } catch {
          // AudioContext may be blocked before gesture
        }
      }

      knockTimerRef.current = setTimeout(() => {
        setKnockingRoomId(null);
        setActiveRoomId(room.id);
        setKnockGuestRoomId(room.id);
        setActivityNotice(
          room.knockReply?.text ?? `${room.name} unlocked for temporary visit.`,
        );
        if (sfxEnabled) {
          try {
            playRoomChime('accept');
          } catch {
            // ignore
          }
        }
      }, 1150);
      return;
    }

    setKnockingRoomId(null);
    setKnockGuestRoomId(null);
    setActiveRoomId(room.id);
    setActivityNotice(
      room.type === 'VERANDA' || room.type === 'CANTEEN'
        ? `Stepped out to ${room.name} · Status auto-set to On Break`
        : `Entered ${room.name} · Audio channel connected`,
    );
    if (sfxEnabled) {
      try {
        playDoorStepSound(room.type);
      } catch {
        // ignore
      }
    }
  }

  return (
    <div className="relative min-w-0 w-full max-w-full">
      {/* Architectural registration crosshairs */}
      <span
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -top-2.5 -left-2.5 font-mono text-[11px] text-ink-400 select-none"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -top-2.5 -right-2.5 font-mono text-[11px] text-ink-400 select-none"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -bottom-2.5 -left-2.5 font-mono text-[11px] text-ink-400 select-none"
      >
        +
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -bottom-2.5 -right-2.5 font-mono text-[11px] text-ink-400 select-none"
      >
        +
      </span>

      <div className="rounded-lg border border-ink-900/20 bg-paper-50 overflow-hidden shadow-[0_18px_48px_-18px_rgba(23,22,20,0.18)]">
        {/* Top Architectural Title Block */}
        <div className="px-3.5 sm:px-4 py-2.5 border-b border-paper-300 bg-paper-50 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-semibold text-ink-900 tracking-[0.04em]">
              FLOOR 01 — MERIDIAN LABS
            </span>
            <span className="hidden xs:inline text-ink-400">SCALE 1:100</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSfxEnabled((v) => !v)}
              title={sfxEnabled ? 'Mute tactile door sounds' : 'Enable tactile door sounds'}
              className="inline-flex items-center gap-1 text-ink-500 hover:text-ink-900 transition-colors"
            >
              {sfxEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              <span className="hidden sm:inline">{sfxEnabled ? 'SFX ON' : 'SFX OFF'}</span>
            </button>
            <span className="inline-flex items-center gap-1.5 text-studio-emerald font-medium">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-studio-emerald opacity-55" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-studio-emerald" />
              </span>
              10 ONLINE
            </span>
          </div>
        </div>

        {/* Interactive Prompt Strip */}
        <div className="px-3.5 sm:px-4 py-1.5 bg-paper-200/70 border-b border-paper-300 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-ink-700 truncate">{activityNotice}</span>
          <span className="shrink-0 font-mono text-[10px] text-ink-400 uppercase tracking-[0.06em]">
            Interactive
          </span>
        </div>

        {/* Blueprint Floor Grid */}
        <div className="drafting-floor p-3 sm:p-4">
          <div className="rounded-[5px] border-[3px] border-[#322E29] bg-[#322E29] p-[3px]">
            <div className="grid grid-cols-12 gap-[3px] bg-[#322E29]">
              {MINI_ROOMS.map((room) => {
                const isHere = activeRoomId === room.id;
                const isKnocking = knockingRoomId === room.id;
                const totalHere = room.people.length + (isHere ? 1 : 0);
                const speaker = room.people.find((p) => p.speaking);

                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => handleRoomClick(room)}
                    className={cn(
                      room.colSpanClass,
                      room.floorClass,
                      'group relative min-w-0 overflow-hidden text-left p-2.5 sm:p-3.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-900',
                      isHere
                        ? 'ring-2 ring-inset ring-ink-900 bg-opacity-100'
                        : 'hover:brightness-[0.985]',
                    )}
                  >
                    {/* Top wall indicator */}
                    <div
                      className="absolute top-0 left-0 right-0 h-[2.5px] transition-opacity"
                      style={{
                        backgroundColor: isHere ? '#171614' : room.accentColor,
                        opacity: isHere ? 1 : 0.65,
                      }}
                    />

                    {/* Doorway architectural marker on bottom edge */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-[3px] left-1/2 -translate-x-1/2 z-10 flex items-center justify-center"
                    >
                      {room.access === 'KNOCK' ? (
                        <div
                          className={cn(
                            'relative h-[5px] w-9 rounded-[1px] border',
                            isKnocking
                              ? 'bg-[#D68B29] border-[#7A4B08]'
                              : 'bg-[#8C6239] border-[#4A3219]',
                          )}
                        >
                          {isKnocking && (
                            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-5 w-5 rounded-full border-2 border-studio-amber knock-ripple" />
                          )}
                        </div>
                      ) : (
                        <div className="h-[5px] w-10 bg-paper-200 border-x border-[#322E29]" />
                      )}
                    </div>

                    {/* Room Header */}
                    <div className="flex items-center justify-between gap-1.5 font-mono text-[9.5px]">
                      <span className="text-ink-500">
                        {room.code}
                        {isHere && (
                          <span className="ml-1.5 text-studio-emerald font-semibold">· LIVE</span>
                        )}
                      </span>

                      {isKnocking ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#FDF5E8] px-1.5 py-0.5 text-studio-amber font-semibold">
                          KNOCKING...
                        </span>
                      ) : room.access === 'KNOCK' && !isHere ? (
                        <span className="inline-flex items-center gap-1 text-studio-amber">
                          <DoorClosed className="h-3 w-3" />
                          KNOCK
                        </span>
                      ) : (
                        <span
                          className={cn(
                            isHere ? 'text-studio-emerald font-semibold' : 'text-ink-400',
                          )}
                        >
                          {String(totalHere).padStart(2, '0')} / {room.capacity}
                        </span>
                      )}
                    </div>

                    {/* Room Name */}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className="text-[12.5px] sm:text-[13px] font-semibold text-ink-900 truncate">
                        {room.name}
                      </p>
                      {!isHere && (
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity font-mono text-[9.5px] text-ink-500 shrink-0">
                          {room.access === 'KNOCK' ? 'Knock' : 'Walk in'}
                        </span>
                      )}
                    </div>

                    {/* Occupants Row */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 min-h-[28px]">
                      {isHere && (
                        <span className="relative inline-flex items-center gap-1 rounded-full bg-ink-900 pl-1 pr-2 py-0.5 text-[10px] font-medium text-paper-50 shadow-sm">
                          <span className="h-5 w-5 rounded-full bg-studio-brick text-paper-50 text-[9px] font-semibold flex items-center justify-center">
                            YO
                          </span>
                          <span>You</span>
                        </span>
                      )}

                      {room.people.map((person) => (
                        <span
                          key={person.initials}
                          title={`${person.name}${person.speaking ? ' · Speaking' : ''}`}
                          style={{ backgroundColor: person.color }}
                          className={cn(
                            'h-6 w-6 sm:h-[26px] sm:w-[26px] rounded-full text-paper-50 text-[9.5px] font-medium flex items-center justify-center shrink-0 transition-transform',
                            person.speaking && 'ring-2 ring-studio-emerald ring-offset-1',
                          )}
                        >
                          {person.initials}
                        </span>
                      ))}

                      {totalHere === 0 && (
                        <span className="font-mono text-[10px] text-ink-400">Empty · Open door</span>
                      )}

                      {speaker && (
                        <span className="ml-auto inline-flex items-center gap-1 font-mono text-[9.5px] text-ink-500">
                          <span className="inline-flex items-end gap-[1.5px] h-2.5" aria-hidden="true">
                            <span className="w-[2px] h-full bg-studio-emerald rounded-full audio-bar-1 origin-bottom" />
                            <span className="w-[2px] h-full bg-studio-emerald rounded-full audio-bar-2 origin-bottom" />
                            <span className="w-[2px] h-full bg-studio-emerald rounded-full audio-bar-3 origin-bottom" />
                          </span>
                          <span className="hidden xs:inline">{speaker.name}</span>
                        </span>
                      )}

                      {!speaker && room.people[0]?.note && !isHere && (
                        <span className="ml-auto text-[10.5px] text-ink-500 truncate">
                          {room.people[0].name} · {room.people[0].note}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Architectural Scale Footnote inside drafting sheet */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 font-mono text-[9.5px] text-ink-400 px-0.5">
            <span className="truncate">NORTH: EXEC &amp; SUITES · SOUTH: VERANDA &amp; CANTEEN</span>
            <span className="hidden sm:inline shrink-0">0m ─── 10m ─── 20m</span>
          </div>
        </div>

        {/* Bottom Integrated Acoustic Presence & Chat Bar */}
        <div className="border-t border-paper-300 bg-white px-3.5 sm:px-4 py-3 space-y-2.5">
          {/* Room Chat Preview Line */}
          <div className="flex items-start justify-between gap-3 text-xs">
            <div className="min-w-0 flex items-start gap-2">
              <span className="shrink-0 rounded bg-paper-200 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-ink-700 mt-0.5">
                {currentRoom.code}
              </span>
              <p className="text-ink-700 leading-snug">
                <span className="font-semibold text-ink-900">{currentRoom.chatLine.sender}:</span>{' '}
                {currentRoom.chatLine.text}
              </p>
            </div>
            {isKnockGuest && (
              <span className="shrink-0 inline-flex items-center gap-1 rounded border border-[#E6CDA4] bg-[#FDF5E8] px-1.5 py-0.5 font-mono text-[9px] text-studio-amber">
                <ShieldCheck className="h-3 w-3" />
                Guest
              </span>
            )}
          </div>

          {/* Live Acoustic Dock + Full Demo Trigger */}
          <div className="pt-2.5 border-t border-paper-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
                  isMuted
                    ? 'border-[#E6BFB8] bg-[#FBEFED] text-studio-brick'
                    : 'border-paper-300 bg-paper-50 text-ink-900 hover:bg-paper-200',
                )}
              >
                {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-studio-emerald" />}
                {isMuted ? 'Muted' : 'Mic Live'}
              </button>

              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-ink-500">
                <Headphones className="h-3 w-3 text-studio-emerald" />
                <span className="truncate max-w-[130px] sm:max-w-none">
                  {currentRoom.name} · {currentRoom.statusLabel}
                </span>
              </span>
            </div>

            <Link
              href="/demo"
              className="inline-flex items-center gap-1 rounded-md bg-ink-900 px-3 py-1.5 text-[11px] font-medium text-paper-50 hover:bg-ink-800 transition-colors"
            >
              Open full 3D &amp; 2D Demo
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
