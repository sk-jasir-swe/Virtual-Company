'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Check,
  CornerDownRight,
  DoorOpen,
  FileText,
  Link2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type {
  EntryMode,
  PresenceStateDTO,
  RoomDTO,
  RoomMessageDTO,
  RoomNoteActionItemDTO,
  RoomNoteDTO,
  RoomPollDTO,
} from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { cn, formatShortTime, STATUS_META } from '@/lib/cn';
import { RoomNotesPanel, RoomPollsPanel } from './RoomCollabPanels';

interface RoomInspectorPanelProps {
  room: RoomDTO | null;
  occupants: PresenceStateDTO[];
  messages: RoomMessageDTO[];
  selfMembershipId: string;
  entryMode: EntryMode | null;
  chatVisibleFrom: string | null;
  audioMode: 'livekit' | 'webrtc-mesh';
  participantVolumes: Record<string, number>;
  onVolumeChange: (membershipId: string, volume: number) => void;
  onSendMessage: (content: string, replyToMessageId?: string | null) => Promise<void>;
  onDeleteMessage: (messageId: string) => void;
  onLoadOlderMessages: () => Promise<boolean>;
  canModerateRoom?: boolean;
  onModerateMember?: (
    targetMembershipId: string,
    action: 'MUTE' | 'MOVE_TO_CORRIDOR',
    targetName: string,
  ) => Promise<void> | void;
  onCloseMobile?: () => void;
  onCloseDesktop?: () => void;
  liveNoteUpdate?: { roomId: string; note: RoomNoteDTO } | null;
  livePollUpdate?: { roomId: string; poll: RoomPollDTO } | null;
  demoMode?: boolean;
  demoNote?: RoomNoteDTO | null;
  demoPolls?: RoomPollDTO[];
  onDemoNoteSave?: (roomId: string, content: string, actionItems: RoomNoteActionItemDTO[]) => void;
  onDemoPollsChange?: (roomId: string, nextPolls: RoomPollDTO[]) => void;
  onDemoGuestLinkCreated?: (roomName: string) => void;
}

export function RoomInspectorPanel({
  room,
  occupants,
  messages,
  selfMembershipId,
  entryMode,
  chatVisibleFrom,
  audioMode,
  participantVolumes,
  onVolumeChange,
  onSendMessage,
  onDeleteMessage,
  onLoadOlderMessages,
  canModerateRoom = false,
  onModerateMember,
  onCloseMobile,
  onCloseDesktop,
  liveNoteUpdate = null,
  livePollUpdate = null,
  demoMode = false,
  demoNote = null,
  demoPolls,
  onDemoNoteSave,
  onDemoPollsChange,
  onDemoGuestLinkCreated,
}: RoomInspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'people' | 'notes' | 'polls'>('chat');
  const [unreadChatInTab, setUnreadChatInTab] = useState(0);
  const prevMsgCountRef = useRef(messages.length);
  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<RoomMessageDTO | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [guestPassUrl, setGuestPassUrl] = useState<string | null>(null);
  const [creatingGuestPass, setCreatingGuestPass] = useState(false);
  const [copiedGuestUrl, setCopiedGuestUrl] = useState(false);
  const [confirmMoveMemberId, setConfirmMoveMemberId] = useState<string | null>(null);
  const [moderatingMemberId, setModeratingMemberId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHasMore(true);
    setReplyTarget(null);
    setGuestPassUrl(null);
    setCopiedGuestUrl(false);
    setUnreadChatInTab(0);
    prevMsgCountRef.current = messages.length;
  }, [room?.id]);

  // Show unread badge on Chat tab if new messages arrive while viewing People/Notes/Polls
  useEffect(() => {
    if (activeTab === 'chat') {
      setUnreadChatInTab(0);
      prevMsgCountRef.current = messages.length;
      return;
    }
    const delta = messages.length - prevMsgCountRef.current;
    if (delta > 0) {
      const latest = messages[messages.length - 1];
      if (latest && latest.senderMembershipId !== selfMembershipId) {
        setUnreadChatInTab((n) => n + delta);
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, activeTab, selfMembershipId]);

  async function handleCreateGuestLink() {
    if (!room || creatingGuestPass) return;
    if (demoMode) {
      const origin = window.location.origin;
      const url = `${origin}/guest/demo-${room.slug}-${Math.random().toString(36).slice(2, 6)}`;
      setGuestPassUrl(url);
      if (navigator.clipboard) {
        void navigator.clipboard.writeText(url).catch(() => {});
        setCopiedGuestUrl(true);
        setTimeout(() => setCopiedGuestUrl(false), 2500);
      }
      onDemoGuestLinkCreated?.(room.name);
      return;
    }
    setCreatingGuestPass(true);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(room.id)}/guest-passes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: `${room.name} Guest`,
          requiresApproval: room.type === 'CABIN' || room.defaultAccess === 'KNOCK_REQUIRED',
          expiresHours: 24,
          maxUses: 5,
        }),
      });
      const data = await res.json();
      if (res.ok && data.pass?.inviteUrl) {
        const url = data.pass.inviteUrl as string;
        setGuestPassUrl(url);
        if (navigator.clipboard) {
          void navigator.clipboard.writeText(url);
          setCopiedGuestUrl(true);
          setTimeout(() => setCopiedGuestUrl(false), 2500);
        }
      }
    } finally {
      setCreatingGuestPass(false);
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeTab]);

  if (!room) {
    return (
      <aside className="w-full lg:w-[360px] xl:w-[390px] 2xl:w-[430px] 3xl:w-[480px] shrink-0 border-l border-paper-300 bg-paper-50 flex flex-col items-center justify-center p-8 text-center">
        <div className="h-10 w-10 rounded-md border border-paper-300 bg-white flex items-center justify-center text-ink-400 mb-3">
          <MessageSquare className="h-4 w-4" />
        </div>
        <h2 className="text-sm font-semibold text-ink-900">Select a room on the floor</h2>
        <p className="mt-1.5 text-xs text-ink-500 max-w-[240px] leading-relaxed">
          Click any open room to join its live audio channel and room chat, or knock on private
          cabins.
        </p>
      </aside>
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const replyId = replyTarget?.id ?? null;
    // Clear composer immediately for 0ms chat responsiveness (optimistic message appended right away)
    setDraft('');
    setReplyTarget(null);
    void onSendMessage(text, replyId);
  }

  async function handleLoadOlder() {
    if (loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const more = await onLoadOlderMessages();
      setHasMore(more);
    } finally {
      setLoadingOlder(false);
    }
  }

  return (
    <aside className="w-full lg:w-[340px] xl:w-[370px] 2xl:w-[410px] 3xl:w-[460px] shrink-0 border-l border-paper-300 bg-white flex flex-col h-full">
      {/* Room Header */}
      <div className="px-4 py-3.5 border-b border-paper-300 bg-paper-50">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-ink-400">{room.layout.roomCode}</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-studio-emerald">
                <span className="h-1.5 w-1.5 rounded-full bg-studio-emerald" />
                {audioMode === 'livekit' ? 'HD Voice Active' : 'Live Voice Active'}
              </span>
            </div>
            <h2 className="mt-0.5 text-sm font-semibold text-ink-900 truncate">{room.name}</h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handleCreateGuestLink()}
              disabled={creatingGuestPass}
              title="Create zero-signup external guest meeting link"
              className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2 py-1 text-[10.5px] font-medium text-ink-700 hover:bg-paper-100 disabled:opacity-50"
            >
              {copiedGuestUrl ? (
                <>
                  <Check className="h-3 w-3 text-studio-emerald" /> Copied
                </>
              ) : (
                <>
                  <Link2 className="h-3 w-3" /> Guest
                </>
              )}
            </button>
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close room panel"
                title="Close panel"
                className="lg:hidden rounded p-1.5 text-ink-500 hover:bg-paper-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            {onCloseDesktop && (
              <button
                type="button"
                onClick={onCloseDesktop}
                aria-label="Hide room chat panel"
                title="Hide room chat panel"
                className="hidden lg:inline-flex rounded p-1.5 text-ink-500 hover:bg-paper-200 hover:text-ink-900"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {guestPassUrl && (
          <div className="mt-2 rounded border border-[#C1DFCE] bg-[#ECF6F0] px-2.5 py-1.5 text-[10.5px] text-ink-800 flex items-center justify-between gap-2">
            <span className="font-mono truncate">{guestPassUrl}</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(guestPassUrl);
                setCopiedGuestUrl(true);
                setTimeout(() => setCopiedGuestUrl(false), 2000);
              }}
              className="font-semibold text-studio-emerald shrink-0"
            >
              Copy
            </button>
          </div>
        )}

        {/* Knock Guest Privacy Notice */}
        {entryMode === 'KNOCK_GUEST' && (
          <div className="mt-2.5 flex items-center gap-1.5 rounded border border-[#E8D0AC] bg-[#FDF5E8] px-2.5 py-1.5 text-[11px] text-studio-amber">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>
              Temporary knock visit
              {chatVisibleFrom ? ' · Prior cabin chat hidden' : ''}
            </span>
          </div>
        )}

        {/* Sub-navigation Tabs */}
        <div
          role="tablist"
          aria-label="Room sections"
          className="mt-3 grid grid-cols-4 rounded-md border border-paper-300 bg-paper-100 p-0.5 text-[11px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            onClick={() => setActiveTab('chat')}
            className={cn(
              'relative flex items-center justify-center gap-1 rounded py-1.5 font-medium whitespace-nowrap transition-colors',
              activeTab === 'chat'
                ? 'bg-white text-ink-900 shadow-sm'
                : 'text-ink-500 hover:text-ink-900',
            )}
          >
            <MessageSquare className="h-3 w-3 shrink-0" />
            <span>Chat</span>
            {unreadChatInTab > 0 && activeTab !== 'chat' && (
              <span className="rounded-full bg-studio-brick px-1.5 py-0.5 font-mono text-[9px] font-bold text-white leading-none">
                {unreadChatInTab > 9 ? '9+' : unreadChatInTab}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'people'}
            onClick={() => setActiveTab('people')}
            className={cn(
              'flex items-center justify-center gap-1 rounded py-1.5 font-medium whitespace-nowrap transition-colors',
              activeTab === 'people'
                ? 'bg-white text-ink-900 shadow-sm'
                : 'text-ink-500 hover:text-ink-900',
            )}
          >
            <Users className="h-3 w-3 shrink-0" />
            <span>People</span>
            <span className="font-mono text-[10px] opacity-70">{occupants.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'notes'}
            onClick={() => setActiveTab('notes')}
            className={cn(
              'flex items-center justify-center gap-1 rounded py-1.5 font-medium whitespace-nowrap transition-colors',
              activeTab === 'notes'
                ? 'bg-white text-ink-900 shadow-sm'
                : 'text-ink-500 hover:text-ink-900',
            )}
          >
            <FileText className="h-3 w-3 shrink-0" />
            <span>Notes</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'polls'}
            onClick={() => setActiveTab('polls')}
            className={cn(
              'flex items-center justify-center gap-1 rounded py-1.5 font-medium whitespace-nowrap transition-colors',
              activeTab === 'polls'
                ? 'bg-white text-ink-900 shadow-sm'
                : 'text-ink-500 hover:text-ink-900',
            )}
          >
            <BarChart3 className="h-3 w-3 shrink-0" />
            <span>Polls</span>
          </button>
        </div>
      </div>

      {/* Tab Body */}
      {activeTab === 'notes' ? (
        <RoomNotesPanel
          roomId={room.id}
          roomName={room.name}
          liveNoteUpdate={liveNoteUpdate}
          demoMode={demoMode}
          demoNote={demoNote}
          onDemoNoteSave={onDemoNoteSave}
        />
      ) : activeTab === 'polls' ? (
        <RoomPollsPanel
          roomId={room.id}
          selfMembershipId={selfMembershipId}
          livePollUpdate={livePollUpdate}
          demoMode={demoMode}
          demoPolls={demoPolls}
          onDemoPollsChange={onDemoPollsChange}
        />
      ) : activeTab === 'people' ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {occupants.map((person) => {
            const isSelf = person.membershipId === selfMembershipId;
            const vol = participantVolumes[person.membershipId] ?? 1;
            return (
              <div
                key={person.membershipId}
                className="rounded-md border border-paper-200 bg-paper-50/60 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      name={person.fullName}
                      avatarUrl={person.avatarUrl}
                      seed={person.membershipId}
                      size="sm"
                      status={person.status}
                      isSpeaking={person.isSpeaking && !person.isMuted}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink-900 truncate">
                        {person.fullName} {isSelf && <span className="text-ink-400">(You)</span>}
                      </p>
                      <p className="text-[11px] text-ink-500 truncate">
                        {person.roleName} · {STATUS_META[person.status].label}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {person.isMuted ? (
                      <MicOff className="h-3.5 w-3.5 text-studio-brick" />
                    ) : (
                      <Mic
                        className={cn(
                          'h-3.5 w-3.5',
                          person.isSpeaking ? 'text-studio-emerald' : 'text-ink-400',
                        )}
                      />
                    )}
                  </div>
                </div>

                {/* Per-participant incoming audio gain slider */}
                {!isSelf && (
                  <div className="mt-2.5 pt-2 border-t border-paper-200 flex items-center gap-2">
                    <Volume2 className="h-3 w-3 text-ink-400 shrink-0" />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(vol * 100)}
                      onChange={(e) => onVolumeChange(person.membershipId, Number(e.target.value) / 100)}
                      className="flex-1 h-1 accent-ink-900 cursor-pointer"
                    />
                    <span className="font-mono text-[10px] text-ink-400 w-7 text-right">
                      {Math.round(vol * 100)}%
                    </span>
                  </div>
                )}

                {/* Host / Admin Moderation Controls (Mute Mic & Move to Corridor to free seat) */}
                {!isSelf && canModerateRoom && onModerateMember && !demoMode && (
                  <div className="mt-2 pt-2 border-t border-paper-200/80 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      disabled={person.isMuted || moderatingMemberId === person.membershipId}
                      onClick={async () => {
                        setModeratingMemberId(person.membershipId);
                        try {
                          await onModerateMember(person.membershipId, 'MUTE', person.fullName);
                        } finally {
                          setModeratingMemberId(null);
                        }
                      }}
                      title={person.isMuted ? 'Microphone is already muted' : `Mute ${person.fullName}`}
                      className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2 py-1 text-[10.5px] font-medium text-ink-700 hover:bg-paper-100 disabled:opacity-45"
                    >
                      <MicOff className="h-3 w-3" />
                      <span>{person.isMuted ? 'Muted' : 'Mute Mic'}</span>
                    </button>

                    {confirmMoveMemberId === person.membershipId ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={moderatingMemberId === person.membershipId}
                          onClick={async () => {
                            setModeratingMemberId(person.membershipId);
                            setConfirmMoveMemberId(null);
                            try {
                              await onModerateMember(
                                person.membershipId,
                                'MOVE_TO_CORRIDOR',
                                person.fullName,
                              );
                            } finally {
                              setModeratingMemberId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded bg-studio-brick px-2 py-1 text-[10.5px] font-medium text-white hover:opacity-90 disabled:opacity-50"
                        >
                          Confirm Move
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmMoveMemberId(null)}
                          className="rounded border border-paper-300 bg-white px-1.5 py-1 text-[10.5px] text-ink-600 hover:bg-paper-100"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={moderatingMemberId === person.membershipId}
                        onClick={() => setConfirmMoveMemberId(person.membershipId)}
                        title={`Move ${person.fullName} to corridor and release their seat`}
                        className="inline-flex items-center gap-1 rounded border border-[#E5C5C1] bg-[#FBEFED]/70 px-2 py-1 text-[10.5px] font-medium text-studio-brick hover:bg-[#FBEFED] disabled:opacity-45"
                      >
                        <DoorOpen className="h-3 w-3" />
                        <span>Move Out</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {/* Room Chat Stream (Persisted in MongoDB) */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {!room.chatConfig.enabled ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-xs text-ink-400">
                <Lock className="h-4 w-4 mb-2" />
                Chat is disabled in this room.
              </div>
            ) : (
              <>
                {hasMore && !chatVisibleFrom && messages.length >= 20 && (
                  <button
                    type="button"
                    onClick={handleLoadOlder}
                    disabled={loadingOlder}
                    className="w-full py-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-500 hover:text-ink-900 border border-dashed border-paper-300 rounded"
                  >
                    {loadingOlder ? 'Loading history...' : 'Load earlier room messages'}
                  </button>
                )}

                {messages.length === 0 ? (
                  <div className="py-10 text-center">
                    <p className="text-xs font-medium text-ink-700">No messages in {room.name} yet</p>
                    <p className="mt-1 text-[11px] text-ink-400">
                      Share links, snippets, or notes with colleagues inside this room.
                      {room.chatConfig.retentionDays
                        ? ` Retained for ${room.chatConfig.retentionDays}d.`
                        : ''}
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderMembershipId === selfMembershipId;
                    return (
                      <div key={msg.id} className="group flex items-start gap-2.5">
                        <Avatar
                          name={msg.senderSnapshot.fullName}
                          avatarUrl={msg.senderSnapshot.avatarUrl}
                          seed={msg.senderMembershipId}
                          size="xs"
                          className="mt-0.5"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="text-xs font-semibold text-ink-900 truncate">
                              {msg.senderSnapshot.fullName}
                            </span>
                            <span className="font-mono text-[10px] text-ink-400">
                              {formatShortTime(msg.createdAt)}
                            </span>
                            {!msg.deletedAt && (
                              <div className="ml-auto opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                                <button
                                  type="button"
                                  title="Reply"
                                  onClick={() => setReplyTarget(msg)}
                                  className="p-0.5 text-ink-400 hover:text-ink-900"
                                >
                                  <CornerDownRight className="h-3 w-3" />
                                </button>
                                {isMine && (
                                  <button
                                    type="button"
                                    title="Delete message"
                                    onClick={() => onDeleteMessage(msg.id)}
                                    className="p-0.5 text-ink-400 hover:text-studio-brick"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {msg.replyPreview && !msg.deletedAt && (
                            <div className="mt-1 mb-1 border-l-2 border-paper-300 pl-2 text-[11px] text-ink-400 truncate">
                              <span className="font-medium text-ink-500">
                                {msg.replyPreview.senderName}:
                              </span>{' '}
                              {msg.replyPreview.content}
                            </div>
                          )}

                          <p
                            className={cn(
                              'mt-0.5 text-[13px] leading-relaxed break-words whitespace-pre-wrap',
                              msg.deletedAt ? 'italic text-ink-400 text-xs' : 'text-ink-700',
                            )}
                          >
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </>
            )}
          </div>

          {/* Composer */}
          {room.chatConfig.enabled && (
            <form onSubmit={handleSubmit} className="p-3 border-t border-paper-300 bg-paper-50">
              {replyTarget && (
                <div className="mb-2 flex items-center justify-between rounded border border-paper-300 bg-white px-2.5 py-1 text-[11px] text-ink-500">
                  <span className="truncate">
                    Replying to <strong>{replyTarget.senderSnapshot.fullName}</strong>:{' '}
                    {replyTarget.content.slice(0, 60)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className="ml-2 text-ink-400 hover:text-ink-900"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  rows={1}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmit(e);
                    }
                  }}
                  placeholder={`Message ${room.name}...`}
                  className="flex-1 resize-none rounded-md border border-paper-300 bg-white px-3 py-2 text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:outline-none max-h-24"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="h-8 w-8 shrink-0 rounded-md bg-ink-900 text-paper-50 flex items-center justify-center hover:bg-ink-700 disabled:opacity-40 transition-colors"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1.5 font-mono text-[10px] text-ink-400">
                Room-isolated chat · Stored in MongoDB · Zero audio recording
              </p>
            </form>
          )}
        </>
      )}
    </aside>
  );
}
