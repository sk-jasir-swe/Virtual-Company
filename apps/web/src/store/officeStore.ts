import { create } from 'zustand';
import type {
  CompanyDTO,
  DepartmentDTO,
  EntryMode,
  KnockRequestDTO,
  MembershipDTO,
  PresenceStateDTO,
  RoleDTO,
  RoomDTO,
  RoomMessageDTO,
} from '@vo/shared';
import type { AudioConnectionStatus } from '@/lib/audioEngine';

export interface OfficeToast {
  id: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

interface OfficeStoreState {
  company: CompanyDTO | null;
  membership: MembershipDTO | null;
  rooms: RoomDTO[];
  departments: DepartmentDTO[];
  roles: RoleDTO[];
  directory: MembershipDTO[];
  realtimeToken: string | null;

  // Live socket & audio state
  socketConnected: boolean;
  audioMode: 'livekit' | 'webrtc-mesh';
  audioStatus: AudioConnectionStatus;
  audioDetail: string;
  micPermissionGranted: boolean;
  isMuted: boolean;
  isDeafened: boolean;
  participantVolumes: Record<string, number>;

  // Live presence & room session
  presenceByMemberId: Record<string, PresenceStateDTO>;
  activeRoomId: string | null;
  activeEntryMode: EntryMode | null;
  chatVisibleFrom: string | null;
  lastWorkRoomId: string | null;

  // Room-scoped MongoDB chat
  messagesByRoomId: Record<string, RoomMessageDTO[]>;

  // Knock system
  incomingKnocks: KnockRequestDTO[];
  outgoingKnock: KnockRequestDTO | null;

  // UI notifications
  toasts: OfficeToast[];

  // Actions
  setBootstrap: (data: {
    company: CompanyDTO;
    membership: MembershipDTO;
    rooms: RoomDTO[];
    departments: DepartmentDTO[];
    roles: RoleDTO[];
    directory: MembershipDTO[];
    realtimeToken: string;
  }) => void;
  setSocketConnected: (connected: boolean) => void;
  setAudioMode: (mode: 'livekit' | 'webrtc-mesh') => void;
  setAudioStatus: (status: AudioConnectionStatus, detail?: string) => void;
  setMicPermissionGranted: (granted: boolean) => void;
  setMuted: (muted: boolean) => void;
  setDeafened: (deafened: boolean) => void;
  setParticipantVolume: (membershipId: string, volume: number) => void;

  applyPresenceSnapshot: (
    list: PresenceStateDTO[],
    pendingKnocks: KnockRequestDTO[],
    options?: { preserveSelf?: boolean },
  ) => void;
  upsertPresence: (member: PresenceStateDTO) => void;
  patchSelfPresence: (patch: Partial<PresenceStateDTO>) => void;
  upsertRoom: (room: RoomDTO) => void;
  updateSelfMembership: (membership: MembershipDTO) => void;

  setActiveRoomSession: (params: {
    roomId: string | null;
    entryMode: EntryMode | null;
    chatVisibleFrom: string | null;
    messages?: RoomMessageDTO[];
  }) => void;
  appendRoomMessage: (msg: RoomMessageDTO) => void;
  replaceOptimisticMessage: (roomId: string, tempId: string, serverMsg: RoomMessageDTO) => void;
  removeRoomMessage: (roomId: string, messageId: string) => void;
  updateRoomMessage: (msg: RoomMessageDTO) => void;
  prependRoomMessages: (roomId: string, older: RoomMessageDTO[]) => void;

  addIncomingKnock: (knock: KnockRequestDTO) => void;
  removeIncomingKnock: (knockId: string) => void;
  setOutgoingKnock: (knock: KnockRequestDTO | null) => void;

  pushToast: (toast: Omit<OfficeToast, 'id'>) => void;
  dismissToast: (id: string) => void;
  reset: () => void;
}

export const useOfficeStore = create<OfficeStoreState>((set) => ({
  company: null,
  membership: null,
  rooms: [],
  departments: [],
  roles: [],
  directory: [],
  realtimeToken: null,

  socketConnected: false,
  audioMode: 'webrtc-mesh',
  audioStatus: 'disconnected',
  audioDetail: '',
  micPermissionGranted: false,
  isMuted: false,
  isDeafened: false,
  participantVolumes: {},

  presenceByMemberId: {},
  activeRoomId: null,
  activeEntryMode: null,
  chatVisibleFrom: null,
  lastWorkRoomId: null,

  messagesByRoomId: {},

  incomingKnocks: [],
  outgoingKnock: null,

  toasts: [],

  setBootstrap: (data) =>
    set((state) => {
      const nextPresence = { ...state.presenceByMemberId };
      const selfId = data.membership.id;
      // Seed self presence immediately so the 3D human renders at 0ms even before mobile SSE finishes handshaking
      if (!nextPresence[selfId]) {
        nextPresence[selfId] = {
          membershipId: selfId,
          userId: data.membership.userId,
          fullName: data.membership.user.fullName,
          avatarUrl: data.membership.user.avatarUrl ?? null,
          avatarConfig: data.membership.user.avatarConfig ?? null,
          jobTitle: data.membership.jobTitle,
          roleName: data.membership.role?.name ?? 'Member',
          departmentName: data.membership.department?.name ?? null,
          roomId: state.activeRoomId ?? null,
          lastWorkRoomId: state.lastWorkRoomId ?? null,
          seatId: null,
          entryMode: state.activeEntryMode ?? null,
          joinedAt: null,
          status: 'AVAILABLE',
          manualStatus: false,
          statusMessage: '',
          isMuted: state.isMuted,
          isDeafened: state.isDeafened,
          isSpeaking: false,
          online: true,
        };
      }
      return {
        company: data.company,
        membership: data.membership,
        rooms: data.rooms,
        departments: data.departments,
        roles: data.roles,
        directory: data.directory,
        realtimeToken: data.realtimeToken,
        presenceByMemberId: nextPresence,
      };
    }),

  setSocketConnected: (connected) => set({ socketConnected: connected }),
  setAudioMode: (mode) => set({ audioMode: mode }),
  setAudioStatus: (status, detail = '') => set({ audioStatus: status, audioDetail: detail }),
  setMicPermissionGranted: (granted) => set({ micPermissionGranted: granted }),
  setMuted: (muted) => set({ isMuted: muted }),
  setDeafened: (deafened) => set({ isDeafened: deafened }),
  setParticipantVolume: (membershipId, volume) =>
    set((state) => ({
      participantVolumes: { ...state.participantVolumes, [membershipId]: volume },
    })),

  applyPresenceSnapshot: (list, pendingKnocks, options) =>
    set((state) => {
      const map: Record<string, PresenceStateDTO> = {};
      for (const p of list) {
        map[p.membershipId] = p;
      }
      const selfId = state.membership?.id;
      if (options?.preserveSelf && selfId && state.presenceByMemberId[selfId]) {
        map[selfId] = state.presenceByMemberId[selfId]!;
      }
      const selfPresence = selfId ? map[selfId] : undefined;
      return {
        presenceByMemberId: map,
        incomingKnocks: pendingKnocks,
        lastWorkRoomId: selfPresence?.lastWorkRoomId ?? state.lastWorkRoomId,
      };
    }),

  upsertPresence: (member) =>
    set((state) => {
      const isSelf = state.membership?.id === member.membershipId;
      return {
        presenceByMemberId: {
          ...state.presenceByMemberId,
          [member.membershipId]: member,
        },
        ...(isSelf
          ? {
              lastWorkRoomId: member.lastWorkRoomId ?? state.lastWorkRoomId,
            }
          : {}),
      };
    }),

  patchSelfPresence: (patch) =>
    set((state) => {
      const m = state.membership;
      if (!m) return state;
      const existing = state.presenceByMemberId[m.id];
      const base: PresenceStateDTO = existing ?? {
        membershipId: m.id,
        userId: m.userId,
        fullName: m.user.fullName,
        avatarUrl: m.user.avatarUrl ?? null,
        avatarConfig: m.user.avatarConfig ?? null,
        jobTitle: m.jobTitle,
        roleName: m.role?.name ?? 'Member',
        departmentName: m.department?.name ?? null,
        online: true,
        roomId: state.activeRoomId,
        seatId: null,
        entryMode: state.activeEntryMode,
        joinedAt: null,
        lastWorkRoomId: state.lastWorkRoomId,
        status: 'AVAILABLE',
        manualStatus: false,
        statusMessage: '',
        isMuted: state.isMuted,
        isDeafened: state.isDeafened,
        isSpeaking: false,
      };
      const next: PresenceStateDTO = { ...base, ...patch };
      return {
        presenceByMemberId: {
          ...state.presenceByMemberId,
          [m.id]: next,
        },
        lastWorkRoomId:
          patch.lastWorkRoomId !== undefined ? patch.lastWorkRoomId : state.lastWorkRoomId,
      };
    }),

  upsertRoom: (room) =>
    set((state) => {
      const exists = state.rooms.some((r) => r.id === room.id);
      return {
        rooms: exists
          ? state.rooms.map((r) => (r.id === room.id ? { ...r, ...room } : r))
          : [...state.rooms, room],
      };
    }),

  updateSelfMembership: (membership) =>
    set((state) => {
      const existingPresence = state.presenceByMemberId[membership.id];
      return {
        membership,
        directory: state.directory.map((d) => (d.id === membership.id ? membership : d)),
        ...(existingPresence
          ? {
              presenceByMemberId: {
                ...state.presenceByMemberId,
                [membership.id]: {
                  ...existingPresence,
                  fullName: membership.user.fullName,
                  avatarUrl: membership.user.avatarUrl ?? null,
                  avatarConfig: membership.user.avatarConfig ?? null,
                  jobTitle: membership.jobTitle,
                },
              },
            }
          : {}),
      };
    }),

  setActiveRoomSession: ({ roomId, entryMode, chatVisibleFrom, messages }) =>
    set((state) => ({
      activeRoomId: roomId,
      activeEntryMode: entryMode,
      chatVisibleFrom,
      incomingKnocks: roomId ? state.incomingKnocks.filter((k) => k.roomId === roomId) : [],
      messagesByRoomId:
        roomId && messages
          ? { ...state.messagesByRoomId, [roomId]: messages }
          : state.messagesByRoomId,
    })),

  appendRoomMessage: (msg) =>
    set((state) => {
      const prev = state.messagesByRoomId[msg.roomId] ?? [];
      if (prev.some((m) => m.id === msg.id)) return state;
      return {
        messagesByRoomId: {
          ...state.messagesByRoomId,
          [msg.roomId]: [...prev, msg],
        },
      };
    }),

  replaceOptimisticMessage: (roomId, tempId, serverMsg) =>
    set((state) => {
      const prev = state.messagesByRoomId[roomId] ?? [];
      const alreadyHasReal = prev.some((m) => m.id === serverMsg.id);
      const next = alreadyHasReal
        ? prev.filter((m) => m.id !== tempId)
        : prev.map((m) => (m.id === tempId ? serverMsg : m));
      if (!alreadyHasReal && !prev.some((m) => m.id === tempId)) {
        next.push(serverMsg);
      }
      return {
        messagesByRoomId: {
          ...state.messagesByRoomId,
          [roomId]: next,
        },
      };
    }),

  removeRoomMessage: (roomId, messageId) =>
    set((state) => {
      const prev = state.messagesByRoomId[roomId] ?? [];
      return {
        messagesByRoomId: {
          ...state.messagesByRoomId,
          [roomId]: prev.filter((m) => m.id !== messageId),
        },
      };
    }),

  updateRoomMessage: (msg) =>
    set((state) => {
      const prev = state.messagesByRoomId[msg.roomId] ?? [];
      return {
        messagesByRoomId: {
          ...state.messagesByRoomId,
          [msg.roomId]: prev.map((m) => (m.id === msg.id ? msg : m)),
        },
      };
    }),

  prependRoomMessages: (roomId, older) =>
    set((state) => {
      const prev = state.messagesByRoomId[roomId] ?? [];
      const existingIds = new Set(prev.map((m) => m.id));
      const uniqueOlder = older.filter((m) => !existingIds.has(m.id));
      return {
        messagesByRoomId: {
          ...state.messagesByRoomId,
          [roomId]: [...uniqueOlder, ...prev],
        },
      };
    }),

  addIncomingKnock: (knock) =>
    set((state) => {
      if (state.incomingKnocks.some((k) => k.knockId === knock.knockId)) return state;
      return { incomingKnocks: [...state.incomingKnocks, knock] };
    }),

  removeIncomingKnock: (knockId) =>
    set((state) => ({
      incomingKnocks: state.incomingKnocks.filter((k) => k.knockId !== knockId),
    })),

  setOutgoingKnock: (knock) => set({ outgoingKnock: knock }),

  pushToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { ...toast, id }],
    }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  reset: () =>
    set({
      company: null,
      membership: null,
      rooms: [],
      departments: [],
      roles: [],
      directory: [],
      realtimeToken: null,
      socketConnected: false,
      audioMode: 'webrtc-mesh',
      audioStatus: 'disconnected',
      audioDetail: '',
      micPermissionGranted: false,
      isMuted: false,
      isDeafened: false,
      participantVolumes: {},
      presenceByMemberId: {},
      activeRoomId: null,
      activeEntryMode: null,
      chatVisibleFrom: null,
      lastWorkRoomId: null,
      messagesByRoomId: {},
      incomingKnocks: [],
      outgoingKnock: null,
      toasts: [],
    }),
}));
