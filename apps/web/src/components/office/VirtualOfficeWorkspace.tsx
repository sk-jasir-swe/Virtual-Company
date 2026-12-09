'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Coffee,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Shield,
  Trees,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  EmployeeStatus,
  KnockActionResult,
  KnockRequestDTO,
  PresenceStateDTO,
  RoomDTO,
  RoomEnterResult,
  RoomMessageDTO,
} from '@vo/shared';
import { hasAnyAdminPermission } from '@vo/rbac';
import { VirtualOfficeAudioEngine, type AudioDeviceOption } from '@/lib/audioEngine';
import { cn } from '@/lib/cn';
import { playDoorKnockSound, playRoomChime } from '@/lib/soundEffects';
import { useOfficeStore } from '@/store/officeStore';
import { Avatar } from '@/components/Avatar';
import { AudioPresenceDock } from './AudioPresenceDock';
import { EmployeeDirectoryDrawer } from './EmployeeDirectoryDrawer';
import { KnockNotificationStack } from './KnockNotificationStack';
import { ProfileModal } from './ProfileModal';
import { RoomInspectorPanel } from './RoomInspectorPanel';
import { RoomTile } from './RoomTile';

export function VirtualOfficeWorkspace({ companySlug }: { companySlug: string }) {
  const router = useRouter();
  const store = useOfficeStore();
  const audioRef = useRef<VirtualOfficeAudioEngine | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const lastSpeakingEmitRef = useRef<boolean>(false);

  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState('');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [highlightedRoomId, setHighlightedRoomId] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<'ALL' | 'EXECUTIVE' | 'WORKSPACE' | 'SOCIAL'>('ALL');

  const [inputDevices, setInputDevices] = useState<AudioDeviceOption[]>([]);
  const [outputDevices, setOutputDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedInputId, setSelectedInputId] = useState('');
  const [selectedOutputId, setSelectedOutputId] = useState('');

  const loadBootstrap = useCallback(async () => {
    const res = await fetch('/api/office/bootstrap', { cache: 'no-store' });
    if (res.status === 401) {
      router.push('/login');
      return null;
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error ?? 'Failed to load virtual office');
    }
    useOfficeStore.getState().setBootstrap(data);
    return data;
  }, [router]);

  const sendPresencePatch = useCallback(
    async (patch: {
      status?: EmployeeStatus;
      manualStatus?: boolean;
      statusMessage?: string;
      isMuted?: boolean;
      isDeafened?: boolean;
      isSpeaking?: boolean;
    }) => {
      try {
        await fetch('/api/realtime/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
      } catch {
        // non-fatal
      }
    },
    [],
  );

  const enterRoom = useCallback(async (roomId: string) => {
    try {
      const response = await fetch('/api/realtime/rooms/enter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId }),
      });
      const res = (await response.json()) as RoomEnterResult;
      const s = useOfficeStore.getState();

      if (!res.ok || !res.room) {
        s.pushToast({
          tone: res.code === 'KNOCK_REQUIRED' ? 'warning' : 'error',
          title: res.code === 'KNOCK_REQUIRED' ? 'Knock required' : 'Cannot enter room',
          description: res.error,
        });
        return;
      }

      playRoomChime('enter');
      s.setActiveRoomSession({
        roomId: res.room.id,
        entryMode: res.entryMode ?? 'DIRECT',
        chatVisibleFrom: res.chatVisibleFrom ?? null,
        messages: res.messages ?? [],
      });

      if (res.audio) {
        if (res.audio.autoMutedOnJoin) {
          s.setMuted(true);
        }
        await audioRef.current?.connectToRoom(res.room.id, res.audio);
      }

      if (res.room.type === 'VERANDA' || res.room.type === 'CANTEEN') {
        s.pushToast({
          tone: 'neutral',
          title: `Stepped into ${res.room.name}`,
          description: 'Status set to On Break. Return to your desk anytime from the bottom dock.',
        });
      }
    } catch {
      useOfficeStore.getState().pushToast({
        tone: 'error',
        title: 'Connection error',
        description: 'Could not enter room right now.',
      });
    }
  }, []);

  const leaveRoom = useCallback(async () => {
    await audioRef.current?.disconnectRoom();
    try {
      await fetch('/api/realtime/rooms/leave', { method: 'POST' });
    } catch {
      // ignore
    }
    useOfficeStore.getState().setActiveRoomSession({
      roomId: null,
      entryMode: null,
      chatVisibleFrom: null,
    });
  }, []);

  const sendKnock = useCallback(
    async (roomId: string, note = '') => {
      playDoorKnockSound();
      try {
        const response = await fetch('/api/realtime/knocks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, note }),
        });
        const res = (await response.json()) as KnockActionResult;
        const s = useOfficeStore.getState();

        if (!res.ok) {
          s.pushToast({
            tone: 'warning',
            title: 'Unable to knock',
            description: res.error,
          });
          return;
        }
        if (res.status === 'DIRECT_ALLOWED') {
          await enterRoom(roomId);
          return;
        }
        if (res.knock) {
          s.setOutgoingKnock(res.knock);
          s.pushToast({
            tone: 'neutral',
            title: `Knocked on ${res.knock.roomName}`,
            description: 'Waiting for an authorized occupant to accept...',
          });
        }
      } catch {
        useOfficeStore.getState().pushToast({
          tone: 'error',
          title: 'Knock failed',
          description: 'Network error sending knock request.',
        });
      }
    },
    [enterRoom],
  );

  // Bootstrap + Serverless SSE Stream (/api/realtime/stream) + LiveKit Audio Engine
  useEffect(() => {
    let active = true;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

    async function init() {
      try {
        const data = await loadBootstrap();
        if (!active || !data) return;

        const engine = new VirtualOfficeAudioEngine({
          onStatusChange: (status, detail) => {
            useOfficeStore.getState().setAudioStatus(status, detail);
          },
          onLocalSpeakingChange: (isSpeaking) => {
            if (isSpeaking === lastSpeakingEmitRef.current) return;
            lastSpeakingEmitRef.current = isSpeaking;
            void sendPresencePatch({ isSpeaking });
          },
          onRemoteSpeakersChange: () => {},
          onMicPermissionChange: (granted) => {
            useOfficeStore.getState().setMicPermissionGranted(granted);
          },
        });
        engine.setSelfIdentity(data.membership.id);
        audioRef.current = engine;

        const es = new EventSource('/api/realtime/stream');
        eventSourceRef.current = es;

        es.onopen = () => {
          useOfficeStore.getState().setSocketConnected(true);
        };

        es.onerror = () => {
          useOfficeStore.getState().setSocketConnected(false);
        };

        es.addEventListener('office:snapshot', (ev) => {
          try {
            const payload = JSON.parse((ev as MessageEvent).data) as {
              presence: PresenceStateDTO[];
              pendingKnocks: KnockRequestDTO[];
              audioMode: 'livekit' | 'webrtc-mesh';
            };
            const s = useOfficeStore.getState();
            s.setSocketConnected(true);
            s.setAudioMode(payload.audioMode);
            s.applyPresenceSnapshot(payload.presence, payload.pendingKnocks);
          } catch {
            // ignore
          }
        });

        es.addEventListener('office:presence_delta', (ev) => {
          try {
            const { member } = JSON.parse((ev as MessageEvent).data) as {
              member: PresenceStateDTO;
            };
            useOfficeStore.getState().upsertPresence(member);
          } catch {
            // ignore
          }
        });

        es.addEventListener('office:rooms_updated', () => {
          void loadBootstrap();
        });

        es.addEventListener('knock:incoming', (ev) => {
          try {
            const knock = JSON.parse((ev as MessageEvent).data) as KnockRequestDTO;
            playDoorKnockSound();
            useOfficeStore.getState().addIncomingKnock(knock);
          } catch {
            // ignore
          }
        });

        es.addEventListener('knock:resolved', (ev) => {
          try {
            const { knockId } = JSON.parse((ev as MessageEvent).data) as { knockId: string };
            useOfficeStore.getState().removeIncomingKnock(knockId);
          } catch {
            // ignore
          }
        });

        es.addEventListener('knock:accepted', (ev) => {
          try {
            const { roomId, roomName, approvedByName } = JSON.parse(
              (ev as MessageEvent).data,
            ) as { roomId: string; roomName: string; approvedByName: string };
            const s = useOfficeStore.getState();
            s.setOutgoingKnock(null);
            playRoomChime('accept');
            s.pushToast({
              tone: 'success',
              title: `${approvedByName} opened ${roomName}`,
              description: 'Connecting you to the room now...',
            });
            void enterRoom(roomId);
          } catch {
            // ignore
          }
        });

        es.addEventListener('knock:rejected', (ev) => {
          try {
            const { roomName, reason, cooldownSeconds } = JSON.parse(
              (ev as MessageEvent).data,
            ) as { roomName: string; reason?: string; cooldownSeconds: number };
            const s = useOfficeStore.getState();
            s.setOutgoingKnock(null);
            s.pushToast({
              tone: 'warning',
              title: `Knock declined at ${roomName}`,
              description: reason || `Please try again in ${cooldownSeconds}s.`,
            });
          } catch {
            // ignore
          }
        });

        es.addEventListener('room:force_exit', (ev) => {
          try {
            const { reason } = JSON.parse((ev as MessageEvent).data) as { reason: string };
            const s = useOfficeStore.getState();
            void audioRef.current?.disconnectRoom();
            s.setActiveRoomSession({ roomId: null, entryMode: null, chatVisibleFrom: null });
            s.pushToast({
              tone: 'error',
              title: 'Removed from room',
              description: reason,
            });
            void loadBootstrap();
          } catch {
            // ignore
          }
        });

        es.addEventListener('chat:message', (ev) => {
          try {
            const msg = JSON.parse((ev as MessageEvent).data) as RoomMessageDTO;
            useOfficeStore.getState().appendRoomMessage(msg);
          } catch {
            // ignore
          }
        });

        es.addEventListener('chat:updated', (ev) => {
          try {
            const msg = JSON.parse((ev as MessageEvent).data) as RoomMessageDTO;
            useOfficeStore.getState().updateRoomMessage(msg);
          } catch {
            // ignore
          }
        });

        // Periodic presence heartbeat & snapshot reconciliation (keeps Redis TTL fresh)
        heartbeatTimer = setInterval(async () => {
          try {
            const r = await fetch('/api/realtime/heartbeat', { method: 'POST' });
            if (r.ok) {
              const body = (await r.json()) as { presence?: PresenceStateDTO[] };
              if (body.presence) {
                const s = useOfficeStore.getState();
                s.applyPresenceSnapshot(body.presence, s.incomingKnocks);
              }
            }
          } catch {
            // ignore
          }
        }, 20_000);

        setLoading(false);
      } catch (err) {
        if (!active) return;
        setBootError(err instanceof Error ? err.message : 'Unable to load virtual office');
        setLoading(false);
      }
    }

    const handlePageHide = () => {
      if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
        navigator.sendBeacon('/api/realtime/offline');
      }
    };
    window.addEventListener('pagehide', handlePageHide);

    void init();

    return () => {
      active = false;
      window.removeEventListener('pagehide', handlePageHide);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      void audioRef.current?.disconnectRoom();
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
    };
  }, [companySlug, loadBootstrap, enterRoom, sendPresencePatch]);

  // Auto-clear expired outgoing & incoming knock cards locally
  useEffect(() => {
    if (!store.outgoingKnock && store.incomingKnocks.length === 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      const s = useOfficeStore.getState();
      if (s.outgoingKnock && new Date(s.outgoingKnock.expiresAt).getTime() <= now) {
        const roomName = s.outgoingKnock.roomName;
        s.setOutgoingKnock(null);
        s.pushToast({
          tone: 'neutral',
          title: `No answer at ${roomName}`,
          description: 'Your knock request timed out.',
        });
      }
      for (const k of s.incomingKnocks) {
        if (new Date(k.expiresAt).getTime() <= now) {
          s.removeIncomingKnock(k.knockId);
        }
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [store.outgoingKnock, store.incomingKnocks.length]);

  // Keyboard shortcuts: M = mute/unmute, D = deafen/undeafen
  const toggleMute = useCallback(async () => {
    const s = useOfficeStore.getState();
    if (!s.activeRoomId) return;
    const next = !s.isMuted;
    s.setMuted(next);
    await audioRef.current?.setMuted(next);
    await sendPresencePatch({ isMuted: next });
  }, [sendPresencePatch]);

  const toggleDeafen = useCallback(() => {
    const s = useOfficeStore.getState();
    if (!s.activeRoomId) return;
    const next = !s.isDeafened;
    s.setDeafened(next);
    audioRef.current?.setDeafened(next);
    void sendPresencePatch({ isDeafened: next });
  }, [sendPresencePatch]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'm') {
        void toggleMute();
      } else if (e.key.toLowerCase() === 'd') {
        toggleDeafen();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleMute, toggleDeafen]);

  const refreshAudioDevices = useCallback(async () => {
    if (!audioRef.current) return;
    const list = await audioRef.current.listDevices();
    setInputDevices(list.inputs);
    setOutputDevices(list.outputs);
  }, []);

  const handleStatusChange = useCallback(
    (status: EmployeeStatus) => {
      void sendPresencePatch({ status, manualStatus: true });
    },
    [sendPresencePatch],
  );

  const handleRespondKnock = useCallback(
    async (knockId: string, roomId: string, decision: 'ACCEPT' | 'REJECT') => {
      try {
        const response = await fetch('/api/realtime/knocks/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ knockId, roomId, decision }),
        });
        const res = await response.json();
        if (!res.ok) {
          useOfficeStore.getState().pushToast({
            tone: 'error',
            title: 'Knock action failed',
            description: res.error,
          });
        } else {
          useOfficeStore.getState().removeIncomingKnock(knockId);
        }
      } catch {
        // ignore
      }
    },
    [],
  );

  const handleCancelKnock = useCallback(async (knockId: string, roomId: string) => {
    useOfficeStore.getState().setOutgoingKnock(null);
    try {
      await fetch('/api/realtime/knocks/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ knockId, roomId }),
      });
    } catch {
      // ignore
    }
  }, []);

  const handleSendChat = useCallback(async (content: string, replyToMessageId?: string | null) => {
    const roomId = useOfficeStore.getState().activeRoomId;
    if (!roomId) return;
    const response = await fetch('/api/realtime/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, content, replyToMessageId }),
    });
    const res = await response.json();
    if (!res.ok) {
      useOfficeStore.getState().pushToast({
        tone: 'error',
        title: 'Message not sent',
        description: res.error,
      });
      return;
    }
    if (res.message) {
      useOfficeStore.getState().appendRoomMessage(res.message);
    }
  }, []);

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    const roomId = useOfficeStore.getState().activeRoomId;
    if (!roomId) return;
    await fetch('/api/realtime/chat', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, messageId }),
    });
  }, []);

  const handleLoadOlderMessages = useCallback(async (): Promise<boolean> => {
    const s = useOfficeStore.getState();
    if (!s.activeRoomId) return false;
    const current = s.messagesByRoomId[s.activeRoomId] ?? [];
    const oldest = current[0];
    if (!oldest) return false;
    const res = await fetch(
      `/api/rooms/${s.activeRoomId}/messages?before=${encodeURIComponent(oldest.createdAt)}&limit=40`,
    );
    if (!res.ok) return false;
    const data = await res.json();
    s.prependRoomMessages(s.activeRoomId, data.messages ?? []);
    return Boolean(data.hasMore);
  }, []);

  const handleLogout = useCallback(async () => {
    await audioRef.current?.disconnectRoom();
    eventSourceRef.current?.close();
    await fetch('/api/realtime/offline', { method: 'POST' }).catch(() => {});
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }, [router]);

  // Derived collections
  const occupantsByRoom = useMemo(() => {
    const map = new Map<string, PresenceStateDTO[]>();
    for (const p of Object.values(store.presenceByMemberId)) {
      if (!p.online || !p.roomId) continue;
      const arr = map.get(p.roomId) ?? [];
      arr.push(p);
      map.set(p.roomId, arr);
    }
    return map;
  }, [store.presenceByMemberId]);

  const onlineCount = useMemo(
    () => Object.values(store.presenceByMemberId).filter((p) => p.online).length,
    [store.presenceByMemberId],
  );

  const currentRoom = useMemo(
    () => store.rooms.find((r) => r.id === store.activeRoomId) ?? null,
    [store.rooms, store.activeRoomId],
  );

  const lastWorkRoom = useMemo(
    () => store.rooms.find((r) => r.id === store.lastWorkRoomId) ?? null,
    [store.rooms, store.lastWorkRoomId],
  );

  const selfPresence = store.membership
    ? store.presenceByMemberId[store.membership.id]
    : undefined;

  const canAccessAdmin = useMemo(() => {
    if (!store.membership?.role) return false;
    return hasAnyAdminPermission({
      statusState: store.membership.statusState,
      isSystemAdmin: store.membership.role.isSystemAdmin,
      workspacePermissions: store.membership.role.workspacePermissions,
    });
  }, [store.membership]);

  const wings = useMemo(() => {
    const executive = store.rooms.filter(
      (r) =>
        r.zone === 'EXECUTIVE' ||
        r.type === 'CABIN' ||
        r.type === 'MEETING' ||
        r.type === 'CONFERENCE',
    );
    const social = store.rooms.filter(
      (r) => r.zone === 'SOCIAL' || r.type === 'VERANDA' || r.type === 'CANTEEN',
    );
    const assignedIds = new Set([...executive.map((r) => r.id), ...social.map((r) => r.id)]);
    const workspace = store.rooms.filter((r) => !assignedIds.has(r.id));
    return { executive, workspace, social };
  }, [store.rooms]);

  const verandaRoom = useMemo(
    () => store.rooms.find((r) => r.type === 'VERANDA') ?? null,
    [store.rooms],
  );
  const canteenRoom = useMemo(
    () => store.rooms.find((r) => r.type === 'CANTEEN') ?? null,
    [store.rooms],
  );

  if (loading) {
    return (
      <div className="h-screen drafting-floor flex items-center justify-center">
        <div className="rounded-lg border border-paper-300 bg-white px-6 py-4 text-xs font-mono text-ink-500 shadow-room">
          Opening floor plan...
        </div>
      </div>
    );
  }

  if (bootError || !store.company || !store.membership) {
    return (
      <div className="h-screen drafting-floor flex items-center justify-center p-6">
        <div className="max-w-sm rounded-lg border border-paper-300 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-ink-900">Unable to load virtual office</p>
          <p className="mt-1.5 text-xs text-ink-500">{bootError || 'Session expired'}</p>
          <Link
            href="/login"
            className="mt-4 inline-flex rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50"
          >
            Sign in again
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-paper-100 overflow-hidden">
      {/* Top Architectural Header Bar */}
      <header className="h-13 shrink-0 border-b border-paper-300 bg-white px-4 py-2.5 flex items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-7 w-7 rounded border border-ink-900 bg-ink-900 text-paper-50 flex items-center justify-center shrink-0">
            <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-[-0.015em] text-ink-900 truncate">
                {store.company.name}
              </h1>
              <span className="hidden sm:inline font-mono text-[10px] text-ink-400 border-l border-paper-300 pl-2">
                FLOOR 01
              </span>
            </div>
          </div>

          <span className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2 py-0.5 font-mono text-[10px] text-ink-700">
            <span className="h-1.5 w-1.5 rounded-full bg-studio-emerald" />
            {onlineCount} ONLINE / {store.directory.length}
          </span>
        </div>

        {/* Center Quick Wing Filter */}
        <div className="hidden xl:flex items-center gap-1 rounded-md border border-paper-300 bg-paper-50 p-0.5 text-xs">
          {(
            [
              { key: 'ALL', label: 'Full Floor' },
              { key: 'EXECUTIVE', label: 'Cabins & Meetings' },
              { key: 'WORKSPACE', label: 'Work Bays' },
              { key: 'SOCIAL', label: 'Veranda & Canteen' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setZoneFilter(tab.key)}
              className={cn(
                'rounded px-2.5 py-1 text-[11px] font-medium transition-colors',
                zoneFilter === tab.key
                  ? 'bg-white text-ink-900 shadow-sm'
                  : 'text-ink-500 hover:text-ink-900',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <span
            title={store.socketConnected ? 'Realtime connected' : 'Syncing realtime stream...'}
            className={cn(
              'hidden sm:inline-flex items-center gap-1 font-mono text-[10px] px-2 py-1 rounded border',
              store.socketConnected
                ? 'border-paper-300 bg-paper-50 text-ink-500'
                : 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
            )}
          >
            {store.socketConnected ? (
              <Wifi className="h-3 w-3 text-studio-emerald" />
            ) : (
              <WifiOff className="h-3 w-3 text-studio-amber" />
            )}
            {store.socketConnected ? 'LIVE' : 'SYNCING'}
          </span>

          <button
            type="button"
            onClick={() => setDirectoryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200"
          >
            <Users className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">People</span>
          </button>

          {verandaRoom && (
            <button
              type="button"
              onClick={() => void enterRoom(verandaRoom.id)}
              title="Step out to Veranda"
              className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-[#C6D5C4] bg-[#F1F5F0] px-2.5 py-1.5 text-xs font-medium text-[#2E5438] hover:bg-[#E4EDE3]"
            >
              <Trees className="h-3.5 w-3.5" />
              Veranda
            </button>
          )}

          {canteenRoom && (
            <button
              type="button"
              onClick={() => void enterRoom(canteenRoom.id)}
              title="Visit Canteen"
              className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-[#DFCEBC] bg-[#FAF4ED] px-2.5 py-1.5 text-xs font-medium text-[#7F5225] hover:bg-[#F3E7DA]"
            >
              <Coffee className="h-3.5 w-3.5" />
              Canteen
            </button>
          )}

          {canAccessAdmin && (
            <Link
              href={`/w/${store.company.slug}/admin`}
              className="inline-flex items-center gap-1.5 rounded-md border border-ink-900 bg-ink-900 px-2.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700"
            >
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}

          {currentRoom && (
            <button
              type="button"
              onClick={() => setMobileInspectorOpen(true)}
              className="lg:hidden inline-flex items-center gap-1 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-900"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat
            </button>
          )}

          <div className="flex items-center gap-1.5 pl-1 border-l border-paper-300">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-2 rounded-md p-0.5 hover:bg-paper-100"
            >
              <Avatar
                name={store.membership.user.fullName}
                avatarUrl={store.membership.user.avatarUrl}
                seed={store.membership.id}
                size="xs"
                status={selfPresence?.status ?? 'AVAILABLE'}
                isSpeaking={Boolean(selfPresence?.isSpeaking && !store.isMuted)}
              />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="rounded p-1.5 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Body: Architectural Floor Plan + Collapsible Room Inspector */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <main className="flex-1 drafting-floor overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-6xl space-y-6 pb-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-500">
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-3.5 w-3.5 text-ink-400" />
                <span>
                  Click any open room to join live audio &amp; chat. Private cabins require knocking.
                </span>
              </div>
              <div className="flex items-center gap-4 font-mono text-[10px]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-studio-emerald" /> Speaking / Online
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-studio-amber" /> Knock / Break
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-studio-brick" /> Restricted / Busy
                </span>
              </div>
            </div>

            {(zoneFilter === 'ALL' || zoneFilter === 'EXECUTIVE') && wings.executive.length > 0 && (
              <section>
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink-500">
                    Executive Cabins &amp; Meeting Suite
                  </h2>
                  <span className="font-mono text-[10px] text-ink-400">
                    {wings.executive.length} ROOMS
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  {wings.executive.map((room: RoomDTO) => (
                    <RoomTile
                      key={room.id}
                      room={room}
                      occupants={occupantsByRoom.get(room.id) ?? []}
                      isCurrentRoom={store.activeRoomId === room.id}
                      isKnockingThisRoom={store.outgoingKnock?.roomId === room.id}
                      isHighlighted={highlightedRoomId === room.id}
                      onEnter={(id) => void enterRoom(id)}
                      onKnock={(id, note) => void sendKnock(id, note)}
                      onCancelKnock={() => {
                        if (store.outgoingKnock) {
                          void handleCancelKnock(
                            store.outgoingKnock.knockId,
                            store.outgoingKnock.roomId,
                          );
                        }
                      }}
                    />
                  ))}
                </div>
              </section>
            )}

            {(zoneFilter === 'ALL' || zoneFilter === 'WORKSPACE') && wings.workspace.length > 0 && (
              <section>
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink-500">
                    Department Work Bays &amp; Common Floor
                  </h2>
                  <span className="font-mono text-[10px] text-ink-400">
                    {wings.workspace.length} ROOMS
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {wings.workspace.map((room: RoomDTO) => (
                    <RoomTile
                      key={room.id}
                      room={room}
                      occupants={occupantsByRoom.get(room.id) ?? []}
                      isCurrentRoom={store.activeRoomId === room.id}
                      isKnockingThisRoom={store.outgoingKnock?.roomId === room.id}
                      isHighlighted={highlightedRoomId === room.id}
                      onEnter={(id) => void enterRoom(id)}
                      onKnock={(id, note) => void sendKnock(id, note)}
                      onCancelKnock={() => {
                        if (store.outgoingKnock) {
                          void handleCancelKnock(
                            store.outgoingKnock.knockId,
                            store.outgoingKnock.roomId,
                          );
                        }
                      }}
                    />
                  ))}
                </div>
              </section>
            )}

            {(zoneFilter === 'ALL' || zoneFilter === 'SOCIAL') && wings.social.length > 0 && (
              <section>
                <div className="mb-2.5 flex items-center justify-between">
                  <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink-500">
                    Social Wing — Veranda &amp; Canteen
                  </h2>
                  <span className="font-mono text-[10px] text-ink-400">
                    BREAK &amp; CASUAL CONVERSATION
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {wings.social.map((room: RoomDTO) => (
                    <RoomTile
                      key={room.id}
                      room={room}
                      occupants={occupantsByRoom.get(room.id) ?? []}
                      isCurrentRoom={store.activeRoomId === room.id}
                      isKnockingThisRoom={store.outgoingKnock?.roomId === room.id}
                      isHighlighted={highlightedRoomId === room.id}
                      onEnter={(id) => void enterRoom(id)}
                      onKnock={(id, note) => void sendKnock(id, note)}
                      onCancelKnock={() => {
                        if (store.outgoingKnock) {
                          void handleCancelKnock(
                            store.outgoingKnock.knockId,
                            store.outgoingKnock.roomId,
                          );
                        }
                      }}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        </main>

        {/* Desktop Right Room Inspector */}
        <div className="hidden lg:flex h-full">
          <RoomInspectorPanel
            room={currentRoom}
            occupants={currentRoom ? (occupantsByRoom.get(currentRoom.id) ?? []) : []}
            messages={currentRoom ? (store.messagesByRoomId[currentRoom.id] ?? []) : []}
            selfMembershipId={store.membership.id}
            entryMode={store.activeEntryMode}
            chatVisibleFrom={store.chatVisibleFrom}
            audioMode={store.audioMode}
            participantVolumes={store.participantVolumes}
            onVolumeChange={(mid, vol) => {
              store.setParticipantVolume(mid, vol);
              audioRef.current?.setParticipantVolume(mid, vol);
            }}
            onSendMessage={handleSendChat}
            onDeleteMessage={(id) => void handleDeleteMessage(id)}
            onLoadOlderMessages={handleLoadOlderMessages}
          />
        </div>

        {/* Mobile Room Chat / Inspector Sheet */}
        {mobileInspectorOpen && (
          <div className="lg:hidden fixed inset-0 z-40 bg-ink-900/35 flex justify-end">
            <div className="w-[360px] max-w-full h-full bg-white">
              <RoomInspectorPanel
                room={currentRoom}
                occupants={currentRoom ? (occupantsByRoom.get(currentRoom.id) ?? []) : []}
                messages={currentRoom ? (store.messagesByRoomId[currentRoom.id] ?? []) : []}
                selfMembershipId={store.membership.id}
                entryMode={store.activeEntryMode}
                chatVisibleFrom={store.chatVisibleFrom}
                audioMode={store.audioMode}
                participantVolumes={store.participantVolumes}
                onVolumeChange={(mid, vol) => {
                  store.setParticipantVolume(mid, vol);
                  audioRef.current?.setParticipantVolume(mid, vol);
                }}
                onSendMessage={handleSendChat}
                onDeleteMessage={(id) => void handleDeleteMessage(id)}
                onLoadOlderMessages={handleLoadOlderMessages}
                onCloseMobile={() => setMobileInspectorOpen(false)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Persistent Audio & Presence Dock */}
      <AudioPresenceDock
        currentRoom={currentRoom}
        lastWorkRoom={lastWorkRoom}
        audioStatus={store.audioStatus}
        audioDetail={store.audioDetail}
        isMuted={store.isMuted}
        isDeafened={store.isDeafened}
        status={selfPresence?.status ?? 'AVAILABLE'}
        inputDevices={inputDevices}
        outputDevices={outputDevices}
        selectedInputId={selectedInputId}
        selectedOutputId={selectedOutputId}
        onToggleMute={() => void toggleMute()}
        onToggleDeafen={toggleDeafen}
        onStatusChange={handleStatusChange}
        onSelectInput={(id) => {
          setSelectedInputId(id);
          if (id) void audioRef.current?.setInputDevice(id);
        }}
        onSelectOutput={(id) => {
          setSelectedOutputId(id);
          if (id) void audioRef.current?.setOutputDevice(id);
        }}
        onRefreshDevices={() => void refreshAudioDevices()}
        onReturnToWorkRoom={(id) => void enterRoom(id)}
        onLeaveRoom={() => void leaveRoom()}
        onOpenProfile={() => setProfileOpen(true)}
      />

      {/* Real-Time Knock Alerts & Outgoing Wait Pill */}
      <KnockNotificationStack
        incomingKnocks={store.incomingKnocks}
        outgoingKnock={store.outgoingKnock}
        onRespond={(id, rid, dec) => void handleRespondKnock(id, rid, dec)}
        onCancelOutgoing={(id, rid) => void handleCancelKnock(id, rid)}
      />

      {/* Employee Directory Drawer */}
      <EmployeeDirectoryDrawer
        open={directoryOpen}
        directory={store.directory}
        presenceByMemberId={store.presenceByMemberId}
        rooms={store.rooms}
        onClose={() => setDirectoryOpen(false)}
        onLocateRoom={(roomId) => {
          setZoneFilter('ALL');
          setHighlightedRoomId(roomId);
          setTimeout(() => setHighlightedRoomId(null), 2600);
        }}
        onEnterRoom={(roomId) => void enterRoom(roomId)}
        onKnockRoom={(roomId) => void sendKnock(roomId)}
      />

      {/* Profile Modal */}
      <ProfileModal
        open={profileOpen}
        membership={store.membership}
        rooms={store.rooms}
        onClose={() => setProfileOpen(false)}
        onSaved={() => void loadBootstrap()}
      />

      {/* Crisp Toast Notifications */}
      {store.toasts.length > 0 && (
        <div className="fixed bottom-16 left-4 z-50 space-y-2 max-w-xs">
          {store.toasts.map((t) => (
            <div
              key={t.id}
              className={cn(
                'rounded-md border px-3.5 py-2.5 shadow-dock bg-white flex items-start justify-between gap-2',
                t.tone === 'error'
                  ? 'border-[#E5B8B3]'
                  : t.tone === 'warning'
                    ? 'border-[#E8D0AC]'
                    : t.tone === 'success'
                      ? 'border-[#C1DFCE]'
                      : 'border-paper-300',
              )}
            >
              <div>
                <p className="text-xs font-semibold text-ink-900">{t.title}</p>
                {t.description && <p className="mt-0.5 text-[11px] text-ink-500">{t.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => store.dismissToast(t.id)}
                className="text-ink-400 hover:text-ink-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
