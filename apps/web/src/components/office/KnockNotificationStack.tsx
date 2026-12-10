'use client';

import { useEffect, useState } from 'react';
import { BellRing, Check, DoorClosed, X } from 'lucide-react';
import type { KnockRequestDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';

interface KnockNotificationStackProps {
  incomingKnocks: KnockRequestDTO[];
  outgoingKnock: KnockRequestDTO | null;
  onRespond: (knockId: string, roomId: string, decision: 'ACCEPT' | 'REJECT') => void;
  onCancelOutgoing: (knockId: string, roomId: string) => void;
  topOffsetClass?: string;
}

function CountdownLabel({ expiresAt }: { expiresAt: string }) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000)),
  );

  useEffect(() => {
    const id = setInterval(() => {
      setSecondsLeft(Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    }, 500);
    return () => clearInterval(id);
  }, [expiresAt]);

  return <span className="font-mono text-[10px] text-ink-400">{secondsLeft}s</span>;
}

export function KnockNotificationStack({
  incomingKnocks,
  outgoingKnock,
  onRespond,
  onCancelOutgoing,
  topOffsetClass = 'top-16',
}: KnockNotificationStackProps) {
  if (incomingKnocks.length === 0 && !outgoingKnock) return null;

  return (
    <div className={`fixed ${topOffsetClass} right-4 z-50 w-[330px] max-w-[calc(100vw-2rem)] space-y-2.5`}>
      {/* Incoming Knocks on Your Current Room */}
      {incomingKnocks.map((knock) => (
        <div
          key={knock.knockId}
          className="rounded-lg border border-ink-900 bg-white p-3.5 shadow-dock"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-studio-amber">
              <BellRing className="h-3.5 w-3.5" />
              Knock at {knock.roomName}
            </span>
            <CountdownLabel expiresAt={knock.expiresAt} />
          </div>

          <div className="mt-2.5 flex items-center gap-2.5">
            <Avatar
              name={knock.knockerName}
              avatarUrl={knock.knockerAvatarUrl}
              seed={knock.knockerMembershipId}
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-900 truncate">{knock.knockerName}</p>
              <p className="text-[11px] text-ink-500 truncate">
                {knock.knockerRoleName} · {knock.knockerJobTitle}
              </p>
            </div>
          </div>

          {knock.note && (
            <p className="mt-2 rounded border border-paper-200 bg-paper-50 px-2.5 py-1.5 text-xs text-ink-700">
              &ldquo;{knock.note}&rdquo;
            </p>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onRespond(knock.knockId, knock.roomId, 'REJECT')}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
              Decline
            </button>
            <button
              type="button"
              onClick={() => onRespond(knock.knockId, knock.roomId, 'ACCEPT')}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-ink-900 px-3 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 transition-colors"
            >
              <Check className="h-3.5 w-3.5" />
              Let in
            </button>
          </div>
        </div>
      ))}

      {/* Outgoing Knock Waiting Pill */}
      {outgoingKnock && (
        <div className="rounded-lg border border-[#E2C99F] bg-[#FDF9F1] p-3.5 shadow-dock">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-studio-amber">
              <DoorClosed className="h-3.5 w-3.5" />
              Knocking...
            </span>
            <CountdownLabel expiresAt={outgoingKnock.expiresAt} />
          </div>
          <p className="mt-1 text-xs font-medium text-ink-900">
            Waiting for permission to enter {outgoingKnock.roomName}
          </p>
          <button
            type="button"
            onClick={() => onCancelOutgoing(outgoingKnock.knockId, outgoingKnock.roomId)}
            className="mt-2.5 text-[11px] font-medium text-ink-500 underline underline-offset-4 hover:text-ink-900"
          >
            Cancel knock
          </button>
        </div>
      )}
    </div>
  );
}
