'use client';

import { useMemo, useState } from 'react';
import { BellRing, Crosshair, DoorClosed, LogIn, MessageCircle, Mic, Search, X } from 'lucide-react';
import type { EmployeeStatus, MembershipDTO, PresenceStateDTO, RoomDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { cn, STATUS_META } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

interface EmployeeDirectoryDrawerProps {
  open: boolean;
  directory: MembershipDTO[];
  presenceByMemberId: Record<string, PresenceStateDTO>;
  rooms: RoomDTO[];
  onClose: () => void;
  onLocateRoom: (roomId: string) => void;
  onEnterRoom: (roomId: string) => void;
  onKnockRoom: (roomId: string) => void;
  onOpenDm?: (membershipId: string) => void;
  onInviteMember?: (membershipId: string) => void;
  selfMembershipId?: string;
}

const FILTERS: Array<{ key: 'ALL' | 'ONLINE' | EmployeeStatus; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'ONLINE', label: 'Online' },
  { key: 'WORKING', label: 'Working' },
  { key: 'ON_BREAK', label: 'Break' },
  { key: 'IN_MEETING', label: 'Meeting' },
  { key: 'BUSY', label: 'Busy' },
];

export function EmployeeDirectoryDrawer({
  open,
  directory,
  presenceByMemberId,
  rooms,
  onClose,
  onLocateRoom,
  onEnterRoom,
  onKnockRoom,
  onOpenDm,
  onInviteMember,
  selfMembershipId,
}: EmployeeDirectoryDrawerProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ONLINE' | EmployeeStatus>('ALL');

  const roomsById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return directory
      .map((member) => {
        const p = presenceByMemberId[member.id];
        const online = Boolean(p?.online);
        const status: EmployeeStatus = online ? (p?.status ?? 'AVAILABLE') : 'OFFLINE';
        const room = p?.roomId ? (roomsById.get(p.roomId) ?? null) : null;
        return { member, presence: p, online, status, room };
      })
      .filter((row) => {
        if (filter === 'ONLINE' && !row.online) return false;
        if (filter !== 'ALL' && filter !== 'ONLINE' && row.status !== filter) return false;
        if (!q) return true;
        return (
          row.member.user.fullName.toLowerCase().includes(q) ||
          row.member.jobTitle.toLowerCase().includes(q) ||
          (row.member.role?.name.toLowerCase().includes(q) ?? false) ||
          (row.member.department?.name.toLowerCase().includes(q) ?? false) ||
          (row.room?.name.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return a.member.user.fullName.localeCompare(b.member.user.fullName);
      });
  }, [directory, presenceByMemberId, roomsById, query, filter]);

  useEscapeKey(open, onClose);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Employee Directory"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/30 backdrop-blur-[1px] flex justify-start"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="h-full w-[360px] max-w-[92vw] border-r border-paper-300 bg-white shadow-dock flex flex-col"
      >
        <div className="h-14 px-4 border-b border-paper-300 flex items-center justify-between bg-paper-50">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">Employee Directory</h2>
            <p className="font-mono text-[10px] text-ink-400">
              {rows.filter((r) => r.online).length} ONLINE · {directory.length} TOTAL
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close employee directory"
            className="rounded p-1.5 text-ink-500 hover:bg-paper-200 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

      {/* Search & Status Filter */}
      <div className="p-3 border-b border-paper-200 space-y-2.5 bg-paper-50/50">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-ink-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, role, department, room..."
            className="w-full rounded-md border border-paper-300 bg-white pl-8 pr-3 py-1.5 text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                filter === f.key
                  ? 'bg-ink-900 text-paper-50'
                  : 'bg-paper-200/70 text-ink-600 hover:bg-paper-200',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* People List */}
      <div className="flex-1 overflow-y-auto divide-y divide-paper-200">
        {rows.length === 0 ? (
          <p className="p-6 text-center text-xs text-ink-400">No employees match your filter.</p>
        ) : (
          rows.map(({ member, presence, status, room }) => {
            const access = room ? (room.effectiveAccess ?? room.defaultAccess) : null;
            return (
              <div key={member.id} className="p-3.5 hover:bg-paper-50/70 transition-colors">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Avatar
                      name={member.user.fullName}
                      avatarUrl={member.user.avatarUrl}
                      seed={member.id}
                      size="sm"
                      status={status}
                      isSpeaking={Boolean(presence?.isSpeaking && !presence.isMuted)}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-semibold text-ink-900 truncate">
                          {member.user.fullName}
                        </p>
                        {presence?.isSpeaking && !presence.isMuted && (
                          <Mic className="h-3 w-3 text-studio-emerald shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-ink-500 truncate">
                        {member.jobTitle}
                        {member.department ? ` · ${member.department.name}` : ''}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium',
                            STATUS_META[status].badgeClass,
                          )}
                        >
                          {STATUS_META[status].label}
                        </span>
                        {room && (
                          <span className="inline-flex items-center rounded border border-paper-300 bg-paper-50 px-1.5 py-0.5 font-mono text-[10px] text-ink-700">
                            {room.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {onInviteMember && presence?.online && member.id !== selfMembershipId && (
                      <button
                        type="button"
                        title={`Invite ${member.user.fullName} to room (Tap on shoulder)`}
                        onClick={() => {
                          onInviteMember(member.id);
                          onClose();
                        }}
                        className="rounded border border-[#C1DFCE] bg-[#ECF6F0] p-1.5 text-studio-emerald hover:bg-[#DCF0E4]"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {onOpenDm && member.id !== selfMembershipId && (
                      <button
                        type="button"
                        title={`Direct message ${member.user.fullName}`}
                        onClick={() => {
                          onOpenDm(member.id);
                          onClose();
                        }}
                        className="rounded border border-paper-300 p-1.5 text-ink-600 hover:bg-paper-200 hover:text-ink-900"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {room && (
                      <>
                        <button
                          type="button"
                          title="Locate on floor plan"
                          onClick={() => {
                            onLocateRoom(room.id);
                            onClose();
                          }}
                          className="rounded border border-paper-300 p-1.5 text-ink-500 hover:bg-paper-200 hover:text-ink-900"
                        >
                          <Crosshair className="h-3.5 w-3.5" />
                        </button>
                        {access === 'DIRECT_ENTRY' && (
                          <button
                            type="button"
                            title={`Enter ${room.name}`}
                            onClick={() => {
                              onEnterRoom(room.id);
                              onClose();
                            }}
                            className="rounded bg-ink-900 p-1.5 text-paper-50 hover:bg-ink-700"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {access === 'KNOCK_REQUIRED' && (
                          <button
                            type="button"
                            title={`Knock on ${room.name}`}
                            onClick={() => {
                              onKnockRoom(room.id);
                              onClose();
                            }}
                            className="rounded border border-[#E2C99F] bg-[#FDF5E8] p-1.5 text-studio-amber hover:bg-[#F8EAD0]"
                          >
                            <DoorClosed className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      </div>
    </div>
  );
}
