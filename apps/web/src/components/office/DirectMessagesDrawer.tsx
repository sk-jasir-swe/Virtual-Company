'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, MessageCircle, Search, Send, X } from 'lucide-react';
import type { DirectMessageDTO, MembershipDTO, PresenceStateDTO } from '@vo/shared';
import { Avatar } from '@/components/Avatar';
import { cn, formatShortTime } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';

interface DirectMessagesDrawerProps {
  open: boolean;
  selfMembership: MembershipDTO;
  directory: MembershipDTO[];
  presenceByMemberId: Record<string, PresenceStateDTO>;
  initialPeerId: string | null;
  unreadByPeer: Record<string, number>;
  incomingDm: DirectMessageDTO | null;
  onClose: () => void;
  onUnreadChange: (next: Record<string, number>) => void;
  demoMode?: boolean;
  demoThreads?: Record<string, DirectMessageDTO[]>;
  onDemoSendDm?: (peerId: string, content: string) => void;
}

export function DirectMessagesDrawer({
  open,
  selfMembership,
  directory,
  presenceByMemberId,
  initialPeerId,
  unreadByPeer,
  incomingDm,
  onClose,
  onUnreadChange,
  demoMode = false,
  demoThreads,
  onDemoSendDm,
}: DirectMessagesDrawerProps) {
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(initialPeerId);
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<DirectMessageDTO[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEscapeKey(open, onClose);

  const peers = directory.filter((m) => m.id !== selfMembership.id);

  useEffect(() => {
    if (initialPeerId) {
      setSelectedPeerId(initialPeerId);
    }
  }, [initialPeerId]);

  useEffect(() => {
    if (!open || !selectedPeerId) return;
    if (demoMode) {
      setMessages(demoThreads?.[selectedPeerId] ?? []);
      setLoadingThread(false);
      if (unreadByPeer[selectedPeerId]) {
        const copy = { ...unreadByPeer };
        delete copy[selectedPeerId];
        onUnreadChange(copy);
      }
      return;
    }
    let active = true;
    setLoadingThread(true);
    fetch(`/api/dm?peerId=${encodeURIComponent(selectedPeerId)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setMessages((data.messages ?? []) as DirectMessageDTO[]);
        if (data.unreadByPeer) {
          onUnreadChange(data.unreadByPeer as Record<string, number>);
        }
      })
      .finally(() => {
        if (active) setLoadingThread(false);
      });
    return () => {
      active = false;
    };
  }, [open, selectedPeerId, onUnreadChange, demoMode, demoThreads, unreadByPeer]);

  useEffect(() => {
    if (!incomingDm || !open || !selectedPeerId) return;
    const isForActiveThread =
      (incomingDm.senderMembershipId === selectedPeerId &&
        incomingDm.recipientMembershipId === selfMembership.id) ||
      (incomingDm.senderMembershipId === selfMembership.id &&
        incomingDm.recipientMembershipId === selectedPeerId);
    if (!isForActiveThread) return;

    setMessages((prev) => (prev.some((m) => m.id === incomingDm.id) ? prev : [...prev, incomingDm]));
    if (incomingDm.senderMembershipId === selectedPeerId) {
      if (!demoMode) {
        void fetch('/api/dm/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ peerId: selectedPeerId }),
        }).catch(() => {});
      }
      const copy = { ...unreadByPeer };
      delete copy[selectedPeerId];
      onUnreadChange(copy);
    }
  }, [incomingDm, open, selectedPeerId, selfMembership.id, unreadByPeer, onUnreadChange, demoMode]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedPeerId]);

  if (!open) return null;

  const filteredPeers = peers
    .filter((p) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        p.user.fullName.toLowerCase().includes(q) ||
        p.jobTitle.toLowerCase().includes(q) ||
        (p.department?.name ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const unreadDiff = (unreadByPeer[b.id] ?? 0) - (unreadByPeer[a.id] ?? 0);
      if (unreadDiff !== 0) return unreadDiff;
      const aOnline = presenceByMemberId[a.id]?.online ? 1 : 0;
      const bOnline = presenceByMemberId[b.id]?.online ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;
      return a.user.fullName.localeCompare(b.user.fullName);
    });

  const activePeer = peers.find((p) => p.id === selectedPeerId) ?? null;

  function handleSend(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !selectedPeerId) return;

    const tempId = `temp-dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimistic: DirectMessageDTO = {
      id: tempId,
      companyId: selfMembership.companyId,
      pairKey: '',
      senderMembershipId: selfMembership.id,
      recipientMembershipId: selectedPeerId,
      senderName: selfMembership.user.fullName,
      senderAvatarUrl: selfMembership.user.avatarUrl ?? null,
      content: text,
      readAt: null,
      deletedAt: null,
      createdAt: new Date().toISOString(),
    };
    setDraft('');
    if (demoMode) {
      onDemoSendDm?.(selectedPeerId, text);
      return;
    }
    setMessages((prev) => [...prev, optimistic]);

    void fetch('/api/dm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipientMembershipId: selectedPeerId, content: text }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.message) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          return;
        }
        const saved = data.message as DirectMessageDTO;
        setMessages((prev) => {
          const hasReal = prev.some((m) => m.id === saved.id);
          if (hasReal) return prev.filter((m) => m.id !== tempId);
          return prev.map((m) => (m.id === tempId ? saved : m));
        });
      })
      .catch(() => {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
      });
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Direct Messages"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-[2px] flex justify-end"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-full bg-white border-l border-paper-300 shadow-dock flex flex-col"
      >
        <div className="px-4 py-3 border-b border-paper-300 bg-paper-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-ink-900" />
            <h2 className="text-sm font-semibold text-ink-900">Direct Messages (1:1)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 flex min-h-0">
          {/* Peer List — full width on mobile when no thread active, sidebar on sm+ */}
          <div
            className={cn(
              'w-full sm:w-60 md:w-64 shrink-0 sm:border-r border-paper-200 bg-paper-50/50 flex-col',
              activePeer ? 'hidden sm:flex' : 'flex',
            )}
          >
            <div className="p-2.5 border-b border-paper-200">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-ink-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find colleague..."
                  className="w-full rounded border border-paper-300 bg-white pl-8 pr-2.5 py-1.5 text-xs text-ink-900 focus:border-ink-900 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-paper-200/70">
              {filteredPeers.length === 0 ? (
                <p className="p-4 text-xs text-ink-400 text-center">No coworkers found.</p>
              ) : (
                filteredPeers.map((peer) => {
                  const pres = presenceByMemberId[peer.id];
                  const unread = unreadByPeer[peer.id] ?? 0;
                  const active = selectedPeerId === peer.id;
                  return (
                    <button
                      key={peer.id}
                      type="button"
                      onClick={() => setSelectedPeerId(peer.id)}
                      className={cn(
                        'w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors',
                        active ? 'bg-white border-l-2 border-l-ink-900' : 'hover:bg-paper-100',
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar
                          name={peer.user.fullName}
                          avatarUrl={peer.user.avatarUrl}
                          seed={peer.id}
                          size="xs"
                          status={pres?.online ? pres.status : 'OFFLINE'}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink-900 truncate">
                            {peer.user.fullName}
                          </p>
                          <p className="text-[10px] text-ink-500 truncate">{peer.jobTitle}</p>
                        </div>
                      </div>
                      {unread > 0 && (
                        <span className="rounded-full bg-studio-emerald px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-white shrink-0">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Conversation Pane — full width on mobile when peer selected, right pane on sm+ */}
          <div
            className={cn(
              'flex-1 flex-col min-w-0',
              activePeer ? 'flex' : 'hidden sm:flex',
            )}
          >
            {!activePeer ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-ink-400">
                <MessageCircle className="h-6 w-6 mb-2 opacity-50" />
                Select a coworker on the left to start a private 1:1 conversation.
              </div>
            ) : (
              <>
                <div className="px-3 sm:px-4 py-2.5 border-b border-paper-200 flex items-center gap-2.5 bg-white">
                  <button
                    type="button"
                    onClick={() => setSelectedPeerId(null)}
                    aria-label="Back to coworkers"
                    className="sm:hidden rounded p-1 -ml-1 text-ink-600 hover:bg-paper-100"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <Avatar
                    name={activePeer.user.fullName}
                    avatarUrl={activePeer.user.avatarUrl}
                    seed={activePeer.id}
                    size="xs"
                    status={
                      presenceByMemberId[activePeer.id]?.online
                        ? presenceByMemberId[activePeer.id]!.status
                        : 'OFFLINE'
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink-900 truncate">
                      {activePeer.user.fullName}
                    </p>
                    <p className="text-[10.5px] text-ink-500 truncate">
                      {activePeer.role?.name} · {activePeer.jobTitle}
                    </p>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-paper-50/30">
                  {loadingThread ? (
                    <p className="text-center text-xs text-ink-400 py-6">Loading messages...</p>
                  ) : messages.length === 0 ? (
                    <p className="text-center text-xs text-ink-400 py-8">
                      No messages with {activePeer.user.fullName} yet. Say hi!
                    </p>
                  ) : (
                    messages.map((m) => {
                      const isMine = m.senderMembershipId === selfMembership.id;
                      return (
                        <div
                          key={m.id}
                          className={cn('flex flex-col', isMine ? 'items-end' : 'items-start')}
                        >
                          <div
                            className={cn(
                              'max-w-[80%] rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words',
                              isMine
                                ? 'bg-ink-900 text-paper-50'
                                : 'bg-white border border-paper-300 text-ink-900',
                            )}
                          >
                            {m.content}
                          </div>
                          <span className="mt-0.5 font-mono text-[9.5px] text-ink-400">
                            {formatShortTime(m.createdAt)}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                <form
                  onSubmit={handleSend}
                  className="p-3 safe-pb border-t border-paper-200 bg-white flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activePeer.user.fullName}...`}
                    className="flex-1 rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="h-8 w-8 rounded-md bg-ink-900 text-paper-50 flex items-center justify-center hover:bg-ink-700 disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
