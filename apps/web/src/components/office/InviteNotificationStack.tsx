'use client';

import { BellRing, DoorOpen, X } from 'lucide-react';
import type { RoomInviteDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';

interface InviteNotificationStackProps {
  invites: RoomInviteDTO[];
  onJoin: (invite: RoomInviteDTO) => void;
  onDismiss: (inviteId: string) => void;
}

export function InviteNotificationStack({
  invites,
  onJoin,
  onDismiss,
}: InviteNotificationStackProps) {
  if (invites.length === 0) return null;

  return (
    <div className="fixed top-16 left-3 sm:left-4 z-50 w-[330px] max-w-[calc(100vw-1.5rem)] space-y-2">
      {invites.map((inv) => (
        <div
          key={inv.inviteId}
          className="rounded-lg border-2 border-[#2F8F5B] bg-white p-3.5 shadow-dock"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.06em] text-studio-emerald">
            <span className="inline-flex items-center gap-1.5">
              <BellRing className="h-3.5 w-3.5 animate-bounce" />
              Room Invite · Tap on Shoulder
            </span>
            <button
              type="button"
              onClick={() => onDismiss(inv.inviteId)}
              className="rounded p-0.5 text-ink-400 hover:bg-paper-100 hover:text-ink-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-2 flex items-center gap-2.5">
            <Avatar
              name={inv.fromName}
              avatarUrl={inv.fromAvatarUrl}
              seed={inv.fromMembershipId}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink-900">
                {inv.fromName} invited you to{' '}
                <span className="text-studio-emerald">{inv.roomName}</span>
              </p>
              {inv.note && <p className="mt-0.5 text-[11px] text-ink-500 truncate">“{inv.note}”</p>}
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onDismiss(inv.inviteId)}
              className="rounded-md border border-paper-300 bg-paper-50 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200"
            >
              Later
            </button>
            <button
              type="button"
              onClick={() => onJoin(inv)}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-studio-emerald py-1.5 text-xs font-semibold text-white hover:opacity-95"
            >
              <DoorOpen className="h-3.5 w-3.5" />
              Join Now
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
