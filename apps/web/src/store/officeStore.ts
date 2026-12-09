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

  applyPresenceSnapshot: (list: PresenceStateDTO[], pendingKnocks: KnockRequestDTO[]) => void;
  upsertPresence: (member: PresenceStateDTO) => void;

  setActiveRoomSession: (params: {
    roomId: string | null;
    entryMode: EntryMode | null;
    chatVisibleFrom: string | null;
    messages?: RoomMessageDTO[];
  }) => void;
  appendRoomMessage: (msg: RoomMessageDTO) => void;
  updateRoomMessage: (msg: RoomMessageDTO) => void;
  prependRoomMessages: (roomId: string, older: RoomMessageDTO[]) => void;

  addIncomingKnock: (knock: KnockRequestDTO) => void;
  removeIncomingKnock: (knockId: string) => void;
  setOutgoingKnock: (knock: KnockRequestDTO | null) => void;

  pushToast: (toast: Omit<OfficeToast, 'id'>) => void;
  dismissToast: (id: string) => void;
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
    set({
      company: data.company,
      membership: data.membership,
      rooms: data.rooms,
      departments: data.departments,
      roles: data.roles,
      directory: data.directory,
      realtimeToken: data.realtimeToken,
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

  applyPresenceSnapshot: (list, pendingKnocks) =>
    set((state) => {
      const map: Record<string, PresenceStateDTO> = {};
      for (const p of list) {
        map[p.membershipId] = p;
      }
      const selfId = state.membership?.id;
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
}));
