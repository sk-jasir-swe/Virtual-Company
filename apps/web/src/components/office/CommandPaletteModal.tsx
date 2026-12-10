'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Box,
  Briefcase,
  Calendar,
  ClipboardList,
  Clock,
  Coffee,
  CornerDownLeft,
  DoorClosed,
  DoorOpen,
  Flame,
  LayoutGrid,
  Megaphone,
  MessageCircle,
  Mic,
  Search,
  Shield,
  Trees,
  Users,
  X,
} from 'lucide-react';
import type { MembershipDTO, PresenceStateDTO, RoomDTO } from '@vo/shared';
import { cn, STATUS_META } from '@/lib/cn';

interface CommandItem {
  id: string;
  section: 'Quick Actions' | 'Office Rooms' | 'People';
  title: string;
  subtitle: string;
  keywords: string;
  badge?: string;
  icon: typeof DoorOpen;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  rooms: RoomDTO[];
  directory: MembershipDTO[];
  presenceByMemberId: Record<string, PresenceStateDTO>;
  selfMembershipId: string;
  currentRoom: RoomDTO | null;
  floorDimension: '3d' | '2d';
  isMuted: boolean;
  isClockedIn: boolean;
  focusActive: boolean;
  canAccessAdmin: boolean;
  isHrmsLeadership: boolean;
  onEnterRoom: (roomId: string) => void;
  onKnockRoom: (roomId: string) => void;
  onLocateRoom: (roomId: string) => void;
  onOpenDm: (membershipId: string) => void;
  onInviteMember: (membershipId: string) => void;
  onToggleMute: () => void;
  onToggleDimension: () => void;
  onClockInOut: () => void;
  onStartFocus: (minutes: number) => void;
  onOpenStandup: () => void;
  onOpenSchedule: () => void;
  onOpenNotices: () => void;
  onOpenAttendance: () => void;
  onNavigateHrms: () => void;
  onNavigateAdmin: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  rooms,
  directory,
  presenceByMemberId,
  selfMembershipId,
  currentRoom,
  floorDimension,
  isMuted,
  isClockedIn,
  focusActive,
  canAccessAdmin,
  isHrmsLeadership,
  onEnterRoom,
  onKnockRoom,
  onLocateRoom,
  onOpenDm,
  onInviteMember,
  onToggleMute,
  onToggleDimension,
  onClockInOut,
  onStartFocus,
  onOpenStandup,
  onOpenSchedule,
  onOpenNotices,
  onOpenAttendance,
  onNavigateHrms,
  onNavigateAdmin,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIdx(0);
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];

    // 1. Quick Actions
    items.push({
      id: 'act-clock',
      section: 'Quick Actions',
      title: isClockedIn ? 'Clock Out for Today' : 'Clock In for Today',
      subtitle: '1-click shift attendance punch',
      keywords: 'clock in out shift attendance punch',
      icon: Clock,
      onSelect: onClockInOut,
    });

    if (!focusActive) {
      items.push({
        id: 'act-focus-25',
        section: 'Quick Actions',
        title: 'Start 25m Deep Focus (Pomodoro)',
        subtitle: 'Sets BUSY · Deep Focus and silences door knocks',
        keywords: 'focus pomodoro timer busy deep work mute knocks 25',
        badge: '25m',
        icon: Flame,
        onSelect: () => onStartFocus(25),
      });
      items.push({
        id: 'act-focus-50',
        section: 'Quick Actions',
        title: 'Start 50m Deep Work Session',
        subtitle: 'Extended uninterrupted focus session',
        keywords: 'focus pomodoro timer busy deep work 50',
        badge: '50m',
        icon: Flame,
        onSelect: () => onStartFocus(50),
      });
    }

    if (currentRoom) {
      items.push({
        id: 'act-mute',
        section: 'Quick Actions',
        title: isMuted ? 'Unmute Microphone' : 'Mute Microphone',
        subtitle: `Currently in ${currentRoom.name}`,
        keywords: 'mic mute unmute voice audio',
        badge: 'M',
        icon: Mic,
        onSelect: onToggleMute,
      });
    }

    items.push(
      {
        id: 'act-dim',
        section: 'Quick Actions',
        title: `Switch Floor Plan to ${floorDimension === '3d' ? '2D Blueprint' : '3D Cutaway'}`,
        subtitle: 'Toggle office floor visualization',
        keywords: '3d 2d floor plan view dimension',
        icon: floorDimension === '3d' ? LayoutGrid : Box,
        onSelect: onToggleDimension,
      },
      {
        id: 'act-hrms',
        section: 'Quick Actions',
        title: isHrmsLeadership ? 'Open Full HRMS Suite' : 'Open My HR Portal',
        subtitle: 'Attendance, shifts, timesheets, payroll, leaves & letters',
        keywords: 'hrms hr payroll shifts timesheets leaves letters salary',
        icon: Briefcase,
        onSelect: onNavigateHrms,
      },
      ...(canAccessAdmin
        ? [
            {
              id: 'act-admin',
              section: 'Quick Actions' as const,
              title: 'Open Admin Console',
              subtitle: 'Manage employees, rooms, roles & RBAC matrix',
              keywords: 'admin console settings roles permissions rooms',
              icon: Shield,
              onSelect: onNavigateAdmin,
            },
          ]
        : []),
      {
        id: 'act-standup',
        section: 'Quick Actions',
        title: 'Daily Standup & Quick Tasks',
        subtitle: 'Log today plan, blockers & task checklist',
        keywords: 'standup daily tasks blockers',
        icon: ClipboardList,
        onSelect: onOpenStandup,
      },
      {
        id: 'act-schedule',
        section: 'Quick Actions',
        title: 'Room Bookings & Calendar',
        subtitle: 'Book meeting rooms or sync calendar',
        keywords: 'schedule calendar bookings meeting room',
        icon: Calendar,
        onSelect: onOpenSchedule,
      },
      {
        id: 'act-notices',
        section: 'Quick Actions',
        title: 'Company Notice Board',
        subtitle: 'View pinned company announcements',
        keywords: 'notices announcements board',
        icon: Megaphone,
        onSelect: onOpenNotices,
      },
      {
        id: 'act-attendance',
        section: 'Quick Actions',
        title: 'Attendance & Leave Log',
        subtitle: 'View shift hours, breaks & apply for leave',
        keywords: 'attendance log breaks leave history',
        icon: Clock,
        onSelect: onOpenAttendance,
      },
    );

    // 2. Office Rooms
    for (const room of rooms) {
      const access = room.effectiveAccess ?? room.defaultAccess;
      if (access === 'RESTRICTED') continue;
      const isKnock = access === 'KNOCK_REQUIRED';
      items.push({
        id: `room-${room.id}`,
        section: 'Office Rooms',
        title: room.name,
        subtitle: `${room.layout.roomCode} · ${isKnock ? 'Knock to request entry' : 'Walk in immediately'}`,
        keywords: `${room.name} ${room.layout.roomCode} ${room.type} ${room.zone}`,
        badge: isKnock ? 'Knock' : room.id === currentRoom?.id ? 'Here' : 'Enter',
        icon:
          room.type === 'VERANDA'
            ? Trees
            : room.type === 'CANTEEN'
              ? Coffee
              : isKnock
                ? DoorClosed
                : DoorOpen,
        onSelect: () => {
          if (isKnock) onKnockRoom(room.id);
          else onEnterRoom(room.id);
        },
      });
    }

    // 3. People (DM, Invite, Locate)
    for (const member of directory) {
      if (member.id === selfMembershipId) continue;
      const pres = presenceByMemberId[member.id];
      const isOnline = Boolean(pres?.online);
      const room = pres?.roomId ? rooms.find((r) => r.id === pres.roomId) : null;

      items.push({
        id: `person-dm-${member.id}`,
        section: 'People',
        title: `DM ${member.user.fullName}`,
        subtitle: `${member.jobTitle} · ${
          isOnline
            ? room
              ? `In ${room.name}`
              : `${STATUS_META[pres!.status].label} in Hallway`
            : 'Offline'
        }`,
        keywords: `${member.user.fullName} ${member.jobTitle} ${member.department?.name ?? ''} dm message chat`,
        badge: isOnline ? 'Online' : 'Offline',
        icon: MessageCircle,
        onSelect: () => onOpenDm(member.id),
      });

      if (isOnline) {
        items.push({
          id: `person-invite-${member.id}`,
          section: 'People',
          title: `Invite ${member.user.fullName} to ${currentRoom?.name ?? 'a Room'}`,
          subtitle: 'Send 1-click tap-on-shoulder invite with live Join button',
          keywords: `invite summon call tap ${member.user.fullName} ${member.jobTitle}`,
          badge: 'Invite',
          icon: BellRing,
          onSelect: () => onInviteMember(member.id),
        });
      }

      if (room) {
        items.push({
          id: `person-locate-${member.id}`,
          section: 'People',
          title: `Locate ${member.user.fullName}`,
          subtitle: `Highlight ${room.name} on the floor plan`,
          keywords: `locate find where ${member.user.fullName} ${room.name}`,
          icon: Users,
          onSelect: () => onLocateRoom(room.id),
        });
      }
    }

    return items;
  }, [
    rooms,
    directory,
    presenceByMemberId,
    selfMembershipId,
    currentRoom,
    floorDimension,
    isMuted,
    isClockedIn,
    focusActive,
    canAccessAdmin,
    isHrmsLeadership,
    onEnterRoom,
    onKnockRoom,
    onLocateRoom,
    onOpenDm,
    onInviteMember,
    onToggleMute,
    onToggleDimension,
    onClockInOut,
    onStartFocus,
    onOpenStandup,
    onOpenSchedule,
    onOpenNotices,
    onOpenAttendance,
    onNavigateHrms,
    onNavigateAdmin,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 18);
    const terms = q.split(/\s+/);
    return allItems
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle} ${item.keywords}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 24);
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && filtered[selectedIdx]) {
        e.preventDefault();
        const chosen = filtered[selectedIdx]!;
        onClose();
        chosen.onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, selectedIdx, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/45 backdrop-blur-[2px] flex items-start justify-center p-3 sm:p-6 pt-[8dvh] sm:pt-[12dvh]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl border border-paper-300 bg-white shadow-dock overflow-hidden flex flex-col max-h-[76dvh]"
      >
        <div className="px-3.5 py-2.5 border-b border-paper-200 flex items-center gap-2.5">
          <Search className="h-4 w-4 text-ink-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a room, invite or DM a colleague, start focus timer..."
            className="flex-1 bg-transparent text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-ink-400 hover:bg-paper-100 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-400">
              No matching rooms, people, or commands.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const prevSection = idx > 0 ? filtered[idx - 1]!.section : null;
              const showSection = item.section !== prevSection;
              const active = idx === selectedIdx;
              return (
                <div key={item.id}>
                  {showSection && (
                    <p className="px-2.5 pt-2 pb-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-400">
                      {item.section}
                    </p>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={() => {
                      onClose();
                      item.onSelect();
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                      active ? 'bg-ink-900 text-paper-50' : 'text-ink-800 hover:bg-paper-100',
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          active ? 'text-paper-200' : 'text-ink-500',
                        )}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{item.title}</p>
                        <p
                          className={cn(
                            'text-[10.5px] truncate',
                            active ? 'text-paper-300' : 'text-ink-500',
                          )}
                        >
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                    {item.badge && (
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 font-mono text-[9.5px] whitespace-nowrap shrink-0',
                          active
                            ? 'bg-white/15 text-paper-50'
                            : 'bg-paper-100 border border-paper-300 text-ink-600',
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-2 border-t border-paper-200 bg-paper-50 flex items-center justify-between font-mono text-[10px] text-ink-400">
          <span>↑↓ NAVIGATE · ENTER RUN · ESC CLOSE</span>
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft className="h-3 w-3" /> COMMAND PALETTE
          </span>
        </div>
      </div>
    </div>
  );
}
