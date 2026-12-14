'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Bell,
  BellOff,
  Box,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  Coffee,
  Compass,
  DoorOpen,
  Keyboard,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trees,
  User,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  type AnnouncementDTO,
  type AttendanceRecordDTO,
  type AttendanceSettings,
  type AuthSessionPayload,
  type DirectMessageDTO,
  type EmployeeStatus,
  type KnockActionResult,
  type KnockRequestDTO,
  type PresenceStateDTO,
  type RoomBookingDTO,
  type RoomDTO,
  type RoomEnterResult,
  type RoomInviteDTO,
  type RoomMessageDTO,
  type RoomNoteDTO,
  type RoomPollDTO,
  type RoomReactionDTO,
  type WhiteboardStrokeDTO,
} from '@vo/shared';
import { canEnterFullRoom, canManageHrms, hasAnyAdminPermission } from '@vo/rbac';
import type {
  AudioDeviceOption,
  ScreenShareState,
  VirtualOfficeAudioEngine,
} from '@/lib/audioEngine';
import { cn } from '@/lib/cn';
import {
  getDesktopNotificationState,
  notifyDesktop,
  requestDesktopNotifications,
  setDesktopAlertsPaused,
  type DesktopNotificationState,
} from '@/lib/notifications';
import {
  playDoorKnockSound,
  playDoorStepSound,
  playRoomChime,
  playSeatChangeSound,
  RoomAmbienceEngine,
  setUiSoundsMuted,
} from '@/lib/soundEffects';
import {
  clearAllWorkspaceClientCaches,
  getOfficeExtrasCache,
  patchOfficeExtrasCache,
} from '@/lib/workspaceClientCache';
import { useOfficeStore } from '@/store/officeStore';
import { Avatar } from '@/components/Avatar';
import { CompanyLogo } from '@/components/ui/CompanyLogo';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { GuidedTourOverlay, type TourStep } from '@/components/ui/GuidedTourOverlay';
import {
  AttendanceModal,
  computeLiveAttendanceMinutes,
  formatDurationCompact,
} from './AttendanceModal';
import { AudioPresenceDock } from './AudioPresenceDock';
import { InviteNotificationStack } from './InviteNotificationStack';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { KnockNotificationStack } from './KnockNotificationStack';
import { OfficeFloorPlan, type WingFilter } from './OfficeFloorPlan';
import { QuickStartChecklist } from './QuickStartChecklist';
import { RoomInspectorPanel } from './RoomInspectorPanel';
import { RoomInteriorView } from './RoomInteriorView';
import { getRoomTheme, resolveRoomSeatCount } from './roomGeometry';

const AnnouncementsModal = dynamic(
  () => import('./AnnouncementsModal').then((m) => m.AnnouncementsModal),
  { ssr: false },
);
const CommandPaletteModal = dynamic(
  () => import('./CommandPaletteModal').then((m) => m.CommandPaletteModal),
  { ssr: false },
);
const CreateRoomModal = dynamic(
  () => import('./CreateRoomModal').then((m) => m.CreateRoomModal),
  { ssr: false },
);
const DirectMessagesDrawer = dynamic(
  () => import('./DirectMessagesDrawer').then((m) => m.DirectMessagesDrawer),
  { ssr: false },
);
const EmployeeDirectoryDrawer = dynamic(
  () => import('./EmployeeDirectoryDrawer').then((m) => m.EmployeeDirectoryDrawer),
  { ssr: false },
);
const ProfileModal = dynamic(
  () => import('./ProfileModal').then((m) => m.ProfileModal),
  { ssr: false },
);
const RoomScheduleModal = dynamic(
  () => import('./RoomScheduleModal').then((m) => m.RoomScheduleModal),
  { ssr: false },
);
const StandupTasksModal = dynamic(
  () => import('./StandupTasksModal').then((m) => m.StandupTasksModal),
  { ssr: false },
);

const OfficeFloor3D = dynamic(
  () => import('@/components/office3d/OfficeFloor3D').then((m) => m.OfficeFloor3D),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex-1 min-h-0 rounded-lg border-2 border-[#38332D] bg-[#24221F] flex items-center justify-center font-mono text-xs text-paper-300">
        Loading your 3D office…
      </div>
    ),
  },
);

export function VirtualOfficeWorkspace({ companySlug }: { companySlug: string }) {
  const router = useRouter();
  const store = useOfficeStore();
  const audioRef = useRef<VirtualOfficeAudioEngine | null>(null);
  const audioInitPromiseRef = useRef<Promise<VirtualOfficeAudioEngine | null> | null>(null);
  const ambienceRef = useRef<RoomAmbienceEngine | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const bootAbortRef = useRef<AbortController | null>(null);
  const lastSpeakingEmitRef = useRef<boolean>(false);
  const roomActionSeqRef = useRef(0);
  const pendingSelfMutationsRef = useRef(0);
  const cancelledTempKnocksRef = useRef<Set<string>>(new Set());
  const bookingsLoadedRef = useRef(false);

  const [loading, setLoading] = useState(() => {
    const s = useOfficeStore.getState();
    return !(s.company && s.membership && s.company.slug === companySlug);
  });
  const [bootError, setBootError] = useState('');
  const [retrySeed, setRetrySeed] = useState(0);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [desktopInspectorOpen, setDesktopInspectorOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [pendingNavLeave, setPendingNavLeave] = useState<{ label: string; href: string } | null>(
    null,
  );
  const [joinMutedByDefault, setJoinMutedByDefault] = useState(false);
  const [uiSoundsMutedState, setUiSoundsMutedState] = useState(false);
  const [desktopAlertsPausedState, setDesktopAlertsPausedState] = useState(false);
  const [autoAwayEnabled, setAutoAwayEnabled] = useState(true);
  const lastActivityAtRef = useRef<number>(Date.now());
  const autoAwayTriggeredRef = useRef<boolean>(false);
  const preIdleStatusRef = useRef<EmployeeStatus>('AVAILABLE');
  const [pttActive, setPttActive] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(false);
  const [streamDisconnectedLong, setStreamDisconnectedLong] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(true);
  const [tourOpen, setTourOpen] = useState(false);
  const [profileVisited, setProfileVisited] = useState(false);
  const [unreadRoomChat, setUnreadRoomChat] = useState(0);
  const [userCompanies, setUserCompanies] = useState<AuthSessionPayload['companies']>([]);
  const [switchingSlug, setSwitchingSlug] = useState<string | null>(null);
  const companiesLoadedRef = useRef(false);
  const [highlightedRoomId, setHighlightedRoomId] = useState<string | null>(null);
  const [zoneFilter, setZoneFilter] = useState<WingFilter>('ALL');
  const [viewMode, setViewMode] = useState<'floor' | 'room'>('floor');
  const viewModeRef = useRef<'floor' | 'room'>('floor');
  viewModeRef.current = viewMode;
  const [floorDimension, setFloorDimension] = useState<'3d' | '2d'>('3d');
  const [ambienceEnabled, setAmbienceEnabled] = useState(false);
  const [prefsHydrated, setPrefsHydrated] = useState(false);

  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const joinMutedRef = useRef(false);
  joinMutedRef.current = joinMutedByDefault;
  const pttActiveRef = useRef(false);
  const modalBlockingPttRef = useRef(false);
  const desktopInspectorOpenRef = useRef(true);
  desktopInspectorOpenRef.current = desktopInspectorOpen;
  const mobileInspectorOpenRef = useRef(false);
  mobileInspectorOpenRef.current = mobileInspectorOpen;
  const [seatOverridesByRoom, setSeatOverridesByRoom] = useState<
    Record<string, Record<string, string>>
  >({});
  const [recentActivity, setRecentActivity] = useState<string | null>(null);

  const [inputDevices, setInputDevices] = useState<AudioDeviceOption[]>([]);
  const [outputDevices, setOutputDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedInputId, setSelectedInputId] = useState('');
  const [selectedOutputId, setSelectedOutputId] = useState('');

  // Attendance state (hydrated instantaneously from warm client cache when navigating back)
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [attendanceLoaded, setAttendanceLoaded] = useState(() =>
    Boolean(getOfficeExtrasCache(companySlug)),
  );
  const [attendanceToday, setAttendanceToday] = useState<AttendanceRecordDTO | null>(
    () => getOfficeExtrasCache(companySlug)?.attendanceToday ?? null,
  );
  const [attendanceRecent, setAttendanceRecent] = useState<AttendanceRecordDTO[]>(
    () => getOfficeExtrasCache(companySlug)?.attendanceRecent ?? [],
  );
  const [attendanceSettings, setAttendanceSettings] = useState<AttendanceSettings>(
    () => getOfficeExtrasCache(companySlug)?.attendanceSettings ?? DEFAULT_ATTENDANCE_SETTINGS,
  );
  const [attendanceTodayDate, setAttendanceTodayDate] = useState(
    () =>
      getOfficeExtrasCache(companySlug)?.attendanceTodayDate ??
      new Date().toISOString().slice(0, 10),
  );
  const [clockInPromptRoomName, setClockInPromptRoomName] = useState<string | null>(null);
  const [clockInPromptDismissed, setClockInPromptDismissed] = useState(false);
  const [clockTickMs, setClockTickMs] = useState(() => Date.now());

  // Collaboration & Notification State (DMs, Notice Board, Standups, Schedule, Whiteboard, Screen Share, Desktop Alerts)
  const [dmOpen, setDmOpen] = useState(false);
  const [dmInitialPeerId, setDmInitialPeerId] = useState<string | null>(null);
  const [dmUnreadByPeer, setDmUnreadByPeer] = useState<Record<string, number>>(
    () => getOfficeExtrasCache(companySlug)?.dmUnreadByPeer ?? {},
  );
  const [incomingDm, setIncomingDm] = useState<DirectMessageDTO | null>(null);

  const [announcementsOpen, setAnnouncementsOpen] = useState(false);
  const [announcements, setAnnouncements] = useState<AnnouncementDTO[]>(
    () => getOfficeExtrasCache(companySlug)?.announcements ?? [],
  );
  const [dismissedBannerId, setDismissedBannerId] = useState<string | null>(null);

  const [standupOpen, setStandupOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const scheduleOpenRef = useRef(false);
  scheduleOpenRef.current = scheduleOpen;
  const [bookings, setBookings] = useState<RoomBookingDTO[]>([]);

  const [notifState, setNotifState] = useState<DesktopNotificationState>('supported-default');
  const [unreadTabAlerts, setUnreadTabAlerts] = useState(0);

  const [screenShare, setScreenShare] = useState<ScreenShareState>({
    active: false,
    sharerName: null,
    isLocal: false,
    videoEl: null,
  });
  const [incomingWhiteboardStroke, setIncomingWhiteboardStroke] =
    useState<WhiteboardStrokeDTO | null>(null);
  const [incomingWhiteboardUndo, setIncomingWhiteboardUndo] = useState<{
    roomId: string;
    strokeId: string;
  } | null>(null);
  const [whiteboardClearSignal, setWhiteboardClearSignal] = useState(0);

  // Alive Office State: Command Palette (Cmd+K), Room Invites, Reactions/Hand Raise, Focus Timer, Notes & Polls SSE
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [incomingInvites, setIncomingInvites] = useState<RoomInviteDTO[]>([]);
  const [raisedHandsByMember, setRaisedHandsByMember] = useState<Record<string, boolean>>({});
  const [activeReactionsByMember, setActiveReactionsByMember] = useState<
    Record<string, { id: string; emoji: string }>
  >({});
  const [liveNoteUpdate, setLiveNoteUpdate] = useState<{
    roomId: string;
    note: RoomNoteDTO;
  } | null>(null);
  const [livePollUpdate, setLivePollUpdate] = useState<{
    roomId: string;
    poll: RoomPollDTO;
  } | null>(null);
  const [focusEndsAt, setFocusEndsAt] = useState<number | null>(null);
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(0);
  const focusActiveRef = useRef(false);
  focusActiveRef.current = Boolean(focusEndsAt && focusRemainingSeconds > 0);

  const attendanceTodayRef = useRef<AttendanceRecordDTO | null>(null);
  attendanceTodayRef.current = attendanceToday;
  const attendanceLoadedRef = useRef(false);
  attendanceLoadedRef.current = attendanceLoaded;
  const attendanceSettingsRef = useRef<AttendanceSettings>(attendanceSettings);
  attendanceSettingsRef.current = attendanceSettings;
  const clockInPromptDismissedRef = useRef(false);
  clockInPromptDismissedRef.current = clockInPromptDismissed;
  modalBlockingPttRef.current = Boolean(
    commandPaletteOpen ||
      profileOpen ||
      createRoomOpen ||
      attendanceOpen ||
      dmOpen ||
      announcementsOpen ||
      standupOpen ||
      scheduleOpen ||
      tourOpen ||
      shortcutsOpen ||
      signOutConfirmOpen ||
      pendingNavLeave,
  );

  const upsertAttendanceRecordLocal = useCallback((record: AttendanceRecordDTO) => {
    setAttendanceRecent((prev) => {
      const idx = prev.findIndex((r) => r.id === record.id || r.date === record.date);
      if (idx === -1) return [record, ...prev].sort((a, b) => b.date.localeCompare(a.date));
      const next = [...prev];
      next[idx] = record;
      return next;
    });
    setAttendanceToday((prev) => {
      if (record.date === attendanceTodayDate || prev?.date === record.date) {
        return record;
      }
      return prev;
    });
  }, [attendanceTodayDate]);

  const loadAttendance = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch('/api/attendance/me', { cache: 'no-store', signal });
        if (!res.ok) return;
        const data = (await res.json()) as {
          today: AttendanceRecordDTO | null;
          recent: AttendanceRecordDTO[];
          settings: AttendanceSettings;
          todayDate: string;
        };
        const nextToday = data.today ?? null;
        const nextRecent = data.recent ?? [];
        const nextSettings = data.settings ?? attendanceSettingsRef.current;
        const nextTodayDate = data.todayDate || new Date().toISOString().slice(0, 10);
        setAttendanceToday(nextToday);
        setAttendanceRecent(nextRecent);
        if (data.settings) setAttendanceSettings(data.settings);
        if (data.todayDate) setAttendanceTodayDate(data.todayDate);
        patchOfficeExtrasCache(
          companySlug,
          {
            attendanceToday: nextToday,
            attendanceRecent: nextRecent,
            attendanceSettings: nextSettings,
            attendanceTodayDate: nextTodayDate,
          },
          {
            attendanceToday: nextToday,
            attendanceRecent: nextRecent,
            attendanceSettings: nextSettings,
            attendanceTodayDate: nextTodayDate,
            announcements: [],
            dmUnreadByPeer: {},
          },
        );
      } catch {
        // non-fatal or aborted on route change
      } finally {
        if (!signal?.aborted) {
          setAttendanceLoaded(true);
        }
      }
    },
    [companySlug],
  );

  const loadWorkspaceExtras = useCallback(
    async (signal?: AbortSignal) => {
      try {
        // Only fetch lightweight header badges/banners in background; bookings load lazily when Schedule modal opens
        const [annRes, dmRes] = await Promise.all([
          fetch('/api/announcements', { cache: 'no-store', signal }),
          fetch('/api/dm', { cache: 'no-store', signal }),
        ]);
        let nextAnnouncements: AnnouncementDTO[] | undefined;
        let nextUnread: Record<string, number> | undefined;
        if (annRes.ok) {
          const d = await annRes.json();
          nextAnnouncements = (d.announcements ?? []) as AnnouncementDTO[];
          setAnnouncements(nextAnnouncements);
        }
        if (dmRes.ok) {
          const d = await dmRes.json();
          if (d.unreadByPeer) {
            nextUnread = d.unreadByPeer as Record<string, number>;
            setDmUnreadByPeer(nextUnread);
          }
        }
        if (nextAnnouncements !== undefined || nextUnread !== undefined) {
          patchOfficeExtrasCache(
            companySlug,
            {
              ...(nextAnnouncements !== undefined ? { announcements: nextAnnouncements } : {}),
              ...(nextUnread !== undefined ? { dmUnreadByPeer: nextUnread } : {}),
            },
            {
              attendanceToday: attendanceTodayRef.current,
              attendanceRecent: [],
              attendanceSettings: attendanceSettingsRef.current,
              attendanceTodayDate: new Date().toISOString().slice(0, 10),
              announcements: nextAnnouncements ?? [],
              dmUnreadByPeer: nextUnread ?? {},
            },
          );
        }
      } catch {
        // non-fatal or aborted on route change
      }
    },
    [companySlug],
  );

  const loadBookingsOnly = useCallback(async () => {
    try {
      const res = await fetch('/api/calendar/bookings', { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        bookingsLoadedRef.current = true;
        setBookings((d.bookings ?? []) as RoomBookingDTO[]);
      }
    } catch {
      // non-fatal
    }
  }, []);

  // Load room bookings lazily only when the Schedule modal is opened
  useEffect(() => {
    if (scheduleOpen) {
      void loadBookingsOnly();
    }
  }, [scheduleOpen, loadBookingsOnly]);

  useEffect(() => {
    setNotifState(getDesktopNotificationState());
    const onFocus = () => setUnreadTabAlerts(0);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  // Hydrate persisted user UI preferences safely on client mount
  useEffect(() => {
    try {
      const savedDim = window.localStorage.getItem('ra:prefs:floorDimension');
      if (savedDim === '2d' || savedDim === '3d') setFloorDimension(savedDim);
      const savedInsp = window.localStorage.getItem('ra:prefs:inspectorOpen');
      if (savedInsp === 'true' || savedInsp === 'false') {
        setDesktopInspectorOpen(savedInsp === 'true');
      }
      const savedAmb = window.localStorage.getItem('ra:prefs:ambienceEnabled');
      if (savedAmb === 'true' || savedAmb === 'false') {
        setAmbienceEnabled(savedAmb === 'true');
      }
      const savedMuted = window.localStorage.getItem('ra:prefs:joinMuted');
      if (savedMuted === 'true' || savedMuted === 'false') {
        setJoinMutedByDefault(savedMuted === 'true');
      }
      const savedSfxMuted = window.localStorage.getItem('ra:prefs:uiSoundsMuted');
      if (savedSfxMuted === 'true' || savedSfxMuted === 'false') {
        const mutedVal = savedSfxMuted === 'true';
        setUiSoundsMutedState(mutedVal);
        setUiSoundsMuted(mutedVal);
      }
      const savedDesktopPaused = window.localStorage.getItem('ra:prefs:desktopAlertsPaused');
      if (savedDesktopPaused === 'true' || savedDesktopPaused === 'false') {
        const pausedVal = savedDesktopPaused === 'true';
        setDesktopAlertsPausedState(pausedVal);
        setDesktopAlertsPaused(pausedVal);
      }
      const savedAutoAway = window.localStorage.getItem('ra:prefs:autoAwayEnabled');
      if (savedAutoAway === 'true' || savedAutoAway === 'false') {
        setAutoAwayEnabled(savedAutoAway === 'true');
      }
      const dismissed =
        window.localStorage.getItem(`ra:prefs:onboardingDismissed:${companySlug}`) === 'true';
      setOnboardingDismissed(dismissed);
      const tourDone =
        window.localStorage.getItem(`ra:prefs:officeTourDone:${companySlug}`) === 'true';
      if (!tourDone) {
        setTourOpen(true);
      }
      const visitedProfile =
        window.localStorage.getItem(`ra:prefs:profileVisited:${companySlug}`) === 'true';
      setProfileVisited(visitedProfile);
    } catch {
      // ignore storage errors in private browsing
    } finally {
      setPrefsHydrated(true);
    }
  }, [companySlug]);

  useEffect(() => {
    if (!prefsHydrated) return;
    try {
      window.localStorage.setItem('ra:prefs:floorDimension', floorDimension);
      window.localStorage.setItem('ra:prefs:inspectorOpen', String(desktopInspectorOpen));
      window.localStorage.setItem('ra:prefs:ambienceEnabled', String(ambienceEnabled));
      window.localStorage.setItem('ra:prefs:joinMuted', String(joinMutedByDefault));
      window.localStorage.setItem('ra:prefs:uiSoundsMuted', String(uiSoundsMutedState));
      window.localStorage.setItem(
        'ra:prefs:desktopAlertsPaused',
        String(desktopAlertsPausedState),
      );
      window.localStorage.setItem('ra:prefs:autoAwayEnabled', String(autoAwayEnabled));
      setUiSoundsMuted(uiSoundsMutedState);
      setDesktopAlertsPaused(desktopAlertsPausedState);
    } catch {
      // ignore
    }
  }, [
    prefsHydrated,
    floorDimension,
    desktopInspectorOpen,
    ambienceEnabled,
    joinMutedByDefault,
    uiSoundsMutedState,
    desktopAlertsPausedState,
    autoAwayEnabled,
  ]);

  // Monitor browser online/offline state and auto-resync when connectivity returns
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setBrowserOffline(!navigator.onLine);
    const onOffline = () => setBrowserOffline(true);
    const onOnline = () => {
      setBrowserOffline(false);
      setStreamDisconnectedLong(false);
      setRetrySeed((n) => n + 1);
      void loadAttendance();
      void loadWorkspaceExtras();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [loadAttendance, loadWorkspaceExtras]);

  // Show a gentle reconnecting banner if the SSE stream stays disconnected for >4s
  useEffect(() => {
    if (store.socketConnected || loading) {
      setStreamDisconnectedLong(false);
      return;
    }
    const id = setTimeout(() => setStreamDisconnectedLong(true), 4000);
    return () => clearTimeout(id);
  }, [store.socketConnected, loading]);

  // Close header dropdowns on outside click or Escape
  useEffect(() => {
    if (!toolsMenuOpen && !accountMenuOpen) return;
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node | null;
      if (toolsMenuOpen && toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setToolsMenuOpen(false);
      }
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        setAccountMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [toolsMenuOpen, accountMenuOpen]);

  // Reset unread room chat counter when room changes or inspector opens
  useEffect(() => {
    setUnreadRoomChat(0);
  }, [store.activeRoomId]);

  useEffect(() => {
    if (desktopInspectorOpen || mobileInspectorOpen) {
      setUnreadRoomChat(0);
    }
  }, [desktopInspectorOpen, mobileInspectorOpen]);

  useEffect(() => {
    const baseTitle = store.company?.name ? `${store.company.name} · RemoteAtrium` : 'RemoteAtrium';
    document.title = unreadTabAlerts > 0 ? `(${unreadTabAlerts}) ${baseTitle}` : baseTitle;
  }, [unreadTabAlerts, store.company?.name]);

  const handleClockIn = useCallback(async () => {
    setClockInPromptRoomName(null);
    const s = useOfficeStore.getState();
    const prevToday = attendanceTodayRef.current;
    const nowIso = new Date().toISOString();

    // Instant optimistic Clock In (0ms)
    const optimistic: AttendanceRecordDTO = prevToday
      ? {
          ...prevToday,
          checkInAt: prevToday.checkInAt ?? nowIso,
          checkOutAt: null,
          lastSeenAt: nowIso,
          isClockedIn: true,
          missedClockOut: false,
          autoClosedAt: null,
        }
      : {
          id: `temp-att-${attendanceTodayDate}`,
          companyId: s.company?.id ?? '',
          membershipId: s.membership?.id ?? '',
          date: attendanceTodayDate,
          checkInAt: nowIso,
          checkOutAt: null,
          lastSeenAt: nowIso,
          workMinutes: 0,
          breakMinutes: 0,
          status: 'PRESENT',
          isClockedIn: true,
          isOnBreak: false,
          missedClockOut: false,
          autoClosedAt: null,
          breaks: [],
          regularization: null,
        };
    setAttendanceToday(optimistic);
    setClockTickMs(Date.now());

    try {
      const res = await fetch('/api/attendance/clock-in', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.record) {
        setAttendanceToday(prevToday);
        s.pushToast({
          tone: 'error',
          title: 'Clock in failed',
          description: data.error ?? 'Could not record clock-in.',
        });
        return;
      }
      const saved = data.record as AttendanceRecordDTO;
      setAttendanceToday(saved);
      setAttendanceRecent((prev) => {
        const filtered = prev.filter((r) => r.date !== saved.date && r.id !== saved.id);
        return [saved, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
      });
      s.pushToast({
        tone: 'success',
        title: prevToday?.checkOutAt ? 'Shift resumed' : 'Clocked in for today',
        description:
          saved.status === 'LATE'
            ? `Marked Late (shift starts ${attendanceSettingsRef.current.shiftStartTime}). Breaks auto-track in Veranda/Canteen.`
            : 'Work timer started. Breaks auto-track when you visit Veranda or Canteen.',
      });
    } catch {
      setAttendanceToday(prevToday);
      s.pushToast({
        tone: 'error',
        title: 'Clock in failed',
        description: 'Network error recording clock-in.',
      });
    }
  }, [attendanceTodayDate]);

  const handleClockOut = useCallback(async () => {
    const s = useOfficeStore.getState();
    const prevToday = attendanceTodayRef.current;
    if (!prevToday || !prevToday.isClockedIn) return;

    const nowMs = Date.now();
    const live = computeLiveAttendanceMinutes(prevToday, nowMs);
    const optimistic: AttendanceRecordDTO = {
      ...prevToday,
      checkOutAt: new Date(nowMs).toISOString(),
      isClockedIn: false,
      isOnBreak: false,
      workMinutes: live.workMinutes,
      breakMinutes: live.breakMinutes,
      missedClockOut: false,
    };
    setAttendanceToday(optimistic);

    try {
      const res = await fetch('/api/attendance/clock-out', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.record) {
        setAttendanceToday(prevToday);
        s.pushToast({
          tone: 'error',
          title: 'Clock out failed',
          description: data.error ?? 'Could not record clock-out.',
        });
        return;
      }
      const saved = data.record as AttendanceRecordDTO;
      setAttendanceToday(saved);
      setAttendanceRecent((prev) => {
        const filtered = prev.filter((r) => r.date !== saved.date && r.id !== saved.id);
        return [saved, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
      });
      s.pushToast({
        tone: 'neutral',
        title: 'Clocked out',
        description: `Logged ${formatDurationCompact(saved.workMinutes)} net work (${formatDurationCompact(saved.breakMinutes)} breaks).`,
      });
    } catch {
      setAttendanceToday(prevToday);
      s.pushToast({
        tone: 'error',
        title: 'Clock out failed',
        description: 'Network error recording clock-out.',
      });
    }
  }, []);

  const loadBootstrap = useCallback(
    async (externalSignal?: AbortSignal) => {
      const timeoutCtrl = new AbortController();
      const timeoutId = setTimeout(() => timeoutCtrl.abort(), 15_000);
      const onExternalAbort = () => timeoutCtrl.abort();
      if (externalSignal) {
        if (externalSignal.aborted) {
          clearTimeout(timeoutId);
          return null;
        }
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
      try {
        const res = await fetch('/api/office/bootstrap', {
          cache: 'no-store',
          signal: timeoutCtrl.signal,
        });
        if (res.status === 401) {
          useOfficeStore.getState().reset();
          clearAllWorkspaceClientCaches();
          router.push('/login');
          return null;
        }
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error ?? 'Failed to load virtual office');
        }
        if (data.company?.slug && data.company.slug !== companySlug) {
          router.replace(`/w/${data.company.slug}/office`);
        }
        useOfficeStore.getState().setBootstrap(data);
        return data;
      } catch (err) {
        if (externalSignal?.aborted) {
          return null;
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw new Error('Request timed out while opening floor plan. Please try again.');
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
        externalSignal?.removeEventListener('abort', onExternalAbort);
      }
    },
    [companySlug, router],
  );

  const prepareRouteLeave = useCallback(() => {
    // Proactively release SSE & in-flight boot requests so browser connection pool never queues navigation
    bootAbortRef.current?.abort();
    bootAbortRef.current = null;
    eventSourceRef.current?.close();
    eventSourceRef.current = null;
  }, []);

  const sendPresencePatch = useCallback(
    async (patch: {
      status?: EmployeeStatus;
      manualStatus?: boolean;
      statusMessage?: string;
      seatId?: string | null;
      isMuted?: boolean;
      isDeafened?: boolean;
      isSpeaking?: boolean;
    }): Promise<boolean> => {
      pendingSelfMutationsRef.current += 1;
      try {
        const res = await fetch('/api/realtime/presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        pendingSelfMutationsRef.current = Math.max(0, pendingSelfMutationsRef.current - 1);
      }
    },
    [],
  );

  const ensureAudioEngine = useCallback(
    async (membershipId?: string | null): Promise<VirtualOfficeAudioEngine | null> => {
      if (audioRef.current) {
        if (membershipId) audioRef.current.setSelfIdentity(membershipId);
        return audioRef.current;
      }
      if (!audioInitPromiseRef.current) {
        audioInitPromiseRef.current = import('@/lib/audioEngine')
          .then(({ VirtualOfficeAudioEngine: AudioEngineCtor }) => {
            const engine = new AudioEngineCtor({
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
              onScreenShareChange: (nextShare) => {
                setScreenShare(nextShare);
              },
            });
            const resolvedId = membershipId ?? useOfficeStore.getState().membership?.id;
            if (resolvedId) engine.setSelfIdentity(resolvedId);
            audioRef.current = engine;
            return engine;
          })
          .catch(() => null)
          .finally(() => {
            audioInitPromiseRef.current = null;
          });
      }
      const eng = await audioInitPromiseRef.current;
      if (eng && membershipId) eng.setSelfIdentity(membershipId);
      return eng;
    },
    [sendPresencePatch],
  );

  const enterRoom = useCallback(
    async (roomId: string, stepInside = false, forceOptimistic = false) => {
      const seq = ++roomActionSeqRef.current;
      const s0 = useOfficeStore.getState();
      const targetRoom = s0.rooms.find((r) => r.id === roomId) ?? null;
      const selfId = s0.membership?.id;
      const prevSelfPresence = selfId ? s0.presenceByMemberId[selfId] : undefined;
      const prevActiveRoomId = s0.activeRoomId;
      const prevEntryMode = s0.activeEntryMode;
      const prevChatVisibleFrom = s0.chatVisibleFrom;
      const prevViewMode = viewModeRef.current;

      const effectiveAccess = targetRoom
        ? (targetRoom.effectiveAccess ?? targetRoom.defaultAccess)
        : null;

      // Instant client-side strict seat limit check (backend enforces authoritatively too)
      let enteringStanding = false;
      if (targetRoom && prevActiveRoomId !== roomId) {
        const seatLimit = resolveRoomSeatCount(targetRoom);
        const currentRoomOccs = Object.values(s0.presenceByMemberId).filter(
          (p) => p.online && p.roomId === roomId && p.membershipId !== selfId,
        );
        if (currentRoomOccs.length >= seatLimit) {
          const allowedStanding = s0.membership?.role
            ? canEnterFullRoom(s0.membership.role)
            : false;
          if (!allowedStanding) {
            s0.pushToast({
              tone: 'warning',
              title: `${targetRoom.name} is full`,
              description: `All ${seatLimit} seats are occupied. Only authorized roles (CEO, CTO, HR) can enter standing.`,
            });
            return;
          }
          enteringStanding = true;
        }
      }

      const canOptimisticEnter =
        Boolean(targetRoom) &&
        (forceOptimistic ||
          effectiveAccess === 'DIRECT_ENTRY' ||
          effectiveAccess === 'TEMP_GRANTED');

      // Apply immediate optimistic feedback (0ms response on click)
      if (canOptimisticEnter && targetRoom) {
        playDoorStepSound(targetRoom.type);
        const isBreakRoom = targetRoom.type === 'VERANDA' || targetRoom.type === 'CANTEEN';
        const prevRoomObj = prevActiveRoomId
          ? s0.rooms.find((r) => r.id === prevActiveRoomId)
          : null;
        let nextLastWorkRoomId = prevSelfPresence?.lastWorkRoomId ?? s0.lastWorkRoomId;
        if (
          prevActiveRoomId &&
          prevActiveRoomId !== roomId &&
          prevRoomObj &&
          prevRoomObj.type !== 'VERANDA' &&
          prevRoomObj.type !== 'CANTEEN'
        ) {
          nextLastWorkRoomId = prevActiveRoomId;
        }
        if (!isBreakRoom) {
          nextLastWorkRoomId = roomId;
        }

        let nextStatus: EmployeeStatus =
          prevSelfPresence && prevSelfPresence.status !== 'OFFLINE'
            ? prevSelfPresence.status
            : 'AVAILABLE';
        let nextManualStatus = prevSelfPresence?.manualStatus ?? false;

        if (isBreakRoom) {
          nextStatus = 'ON_BREAK';
          nextManualStatus = false;
        } else if (!nextManualStatus && targetRoom.autoStatusOnEnter) {
          nextStatus = targetRoom.autoStatusOnEnter;
        } else if (nextStatus === 'ON_BREAK' && targetRoom.autoStatusOnEnter) {
          nextStatus = targetRoom.autoStatusOnEnter;
          nextManualStatus = false;
        }

        s0.setActiveRoomSession({
          roomId,
          entryMode: effectiveAccess === 'TEMP_GRANTED' ? 'KNOCK_GUEST' : 'DIRECT',
          chatVisibleFrom: null,
        });
        s0.patchSelfPresence({
          online: true,
          roomId,
          seatId: prevActiveRoomId === roomId ? (prevSelfPresence?.seatId ?? null) : null,
          entryMode: effectiveAccess === 'TEMP_GRANTED' ? 'KNOCK_GUEST' : 'DIRECT',
          lastWorkRoomId: nextLastWorkRoomId,
          status: nextStatus,
          manualStatus: nextManualStatus,
          isSpeaking: false,
        });

        if (stepInside) {
          setViewMode('room');
        }

        // Prompt employee to clock in on first room join if not yet clocked in today
        if (
          attendanceLoadedRef.current &&
          !attendanceTodayRef.current?.checkInAt &&
          !clockInPromptDismissedRef.current &&
          attendanceSettingsRef.current.promptOnFirstRoomJoin
        ) {
          setClockInPromptRoomName(targetRoom.name);
        }
      }

      pendingSelfMutationsRef.current += 1;
      try {
        const response = await fetch('/api/realtime/rooms/enter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId }),
        });
        const res = (await response.json()) as RoomEnterResult;

        // Ignore stale response if user already clicked another room or left
        if (seq !== roomActionSeqRef.current) return;

        const s = useOfficeStore.getState();

        if (!res.ok || !res.room) {
          if (canOptimisticEnter) {
            s.setActiveRoomSession({
              roomId: prevActiveRoomId,
              entryMode: prevEntryMode,
              chatVisibleFrom: prevChatVisibleFrom,
            });
            if (prevSelfPresence) {
              s.upsertPresence(prevSelfPresence);
            }
            setViewMode(prevViewMode);
          }
          s.pushToast({
            tone: res.code === 'KNOCK_REQUIRED' ? 'warning' : 'error',
            title: res.code === 'KNOCK_REQUIRED' ? 'Knock required' : 'Cannot enter room',
            description: res.error,
          });
          return;
        }

        if (!canOptimisticEnter) {
          playDoorStepSound(res.room.type);
          if (stepInside) {
            setViewMode('room');
          }
        }

        s.setActiveRoomSession({
          roomId: res.room.id,
          entryMode: res.entryMode ?? 'DIRECT',
          chatVisibleFrom: res.chatVisibleFrom ?? null,
          messages: res.messages ?? [],
        });

        if (res.occupants) {
          for (const occ of res.occupants) {
            s.upsertPresence(occ);
          }
        }

        if (res.audio) {
          const shouldStartMuted = Boolean(res.audio.autoMutedOnJoin || joinMutedRef.current);
          if (shouldStartMuted) {
            s.setMuted(true);
            s.patchSelfPresence({ isMuted: true, isSpeaking: false });
          }
          // Connect LiveKit audio asynchronously so UI transitions remain instant
          const targetRoomId = res.room.id;
          const audioPayload = { ...res.audio, autoMutedOnJoin: shouldStartMuted };
          void ensureAudioEngine(s.membership?.id).then((eng) =>
            eng?.connectToRoom(targetRoomId, audioPayload),
          );
        }

        if (enteringStanding) {
          s.pushToast({
            tone: 'neutral',
            title: `Entered ${res.room.name} (Standing)`,
            description: `All ${resolveRoomSeatCount(res.room)} seats are occupied — you are standing inside the room.`,
          });
        } else if (res.room.type === 'VERANDA' || res.room.type === 'CANTEEN') {
          s.pushToast({
            tone: 'neutral',
            title: `Stepped into ${res.room.name}`,
            description: 'Status set to On Break. Return to your desk anytime from the bottom dock.',
          });
        }
      } catch {
        if (seq !== roomActionSeqRef.current) return;
        const s = useOfficeStore.getState();
        if (canOptimisticEnter) {
          s.setActiveRoomSession({
            roomId: prevActiveRoomId,
            entryMode: prevEntryMode,
            chatVisibleFrom: prevChatVisibleFrom,
          });
          if (prevSelfPresence) {
            s.upsertPresence(prevSelfPresence);
          }
          setViewMode(prevViewMode);
        }
        s.pushToast({
          tone: 'error',
          title: 'Connection error',
          description: 'Could not enter room right now.',
        });
      } finally {
        pendingSelfMutationsRef.current = Math.max(0, pendingSelfMutationsRef.current - 1);
      }
    },
    [ensureAudioEngine],
  );

  const leaveRoom = useCallback(async () => {
    roomActionSeqRef.current += 1;
    const s = useOfficeStore.getState();
    const selfId = s.membership?.id;
    const prevSelf = selfId ? s.presenceByMemberId[selfId] : undefined;

    // Immediate optimistic UI update (0ms)
    ambienceRef.current?.stop();
    setViewMode('floor');
    s.setActiveRoomSession({
      roomId: null,
      entryMode: null,
      chatVisibleFrom: null,
    });
    s.patchSelfPresence({
      roomId: null,
      seatId: null,
      entryMode: null,
      joinedAt: null,
      isSpeaking: false,
      status: prevSelf?.manualStatus ? prevSelf.status : 'AVAILABLE',
    });

    pendingSelfMutationsRef.current += 1;
    try {
      await Promise.all([
        audioRef.current?.disconnectRoom(),
        fetch('/api/realtime/rooms/leave', { method: 'POST' }).catch(() => {}),
      ]);
    } finally {
      pendingSelfMutationsRef.current = Math.max(0, pendingSelfMutationsRef.current - 1);
    }
  }, []);

  const sendKnock = useCallback(
    async (roomId: string, note = '') => {
      playDoorKnockSound();
      const s0 = useOfficeStore.getState();
      const room = s0.rooms.find((r) => r.id === roomId);
      const membership = s0.membership;
      const tempKnockId = `temp-knock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      if (room && membership && s0.company) {
        const timeoutSeconds = s0.company.settings.knockTimeoutSeconds || 45;
        const now = Date.now();
        s0.setOutgoingKnock({
          knockId: tempKnockId,
          companyId: s0.company.id,
          roomId,
          roomName: room.name,
          knockerMembershipId: membership.id,
          knockerName: membership.user.fullName,
          knockerAvatarUrl: membership.user.avatarUrl ?? null,
          knockerRoleName: membership.role?.name ?? 'Member',
          knockerJobTitle: membership.jobTitle,
          note,
          createdAt: new Date(now).toISOString(),
          expiresAt: new Date(now + timeoutSeconds * 1000).toISOString(),
        });
      }

      try {
        const response = await fetch('/api/realtime/knocks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, note }),
        });
        const res = (await response.json()) as KnockActionResult;
        const s = useOfficeStore.getState();

        // If user already cancelled this knock while request was in flight, cancel server knock cleanly
        if (cancelledTempKnocksRef.current.has(tempKnockId)) {
          cancelledTempKnocksRef.current.delete(tempKnockId);
          if (res.ok && res.knock) {
            void fetch('/api/realtime/knocks/cancel', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ knockId: res.knock.knockId, roomId }),
            }).catch(() => {});
          }
          return;
        }

        if (!res.ok) {
          if (s.outgoingKnock?.knockId === tempKnockId) {
            s.setOutgoingKnock(null);
          }
          s.pushToast({
            tone: 'warning',
            title: 'Unable to knock',
            description: res.error,
          });
          return;
        }
        if (res.status === 'DIRECT_ALLOWED') {
          if (s.outgoingKnock?.knockId === tempKnockId) {
            s.setOutgoingKnock(null);
          }
          await enterRoom(roomId, false, true);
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
        const s = useOfficeStore.getState();
        if (s.outgoingKnock?.knockId === tempKnockId) {
          s.setOutgoingKnock(null);
        }
        s.pushToast({
          tone: 'error',
          title: 'Knock failed',
          description: 'Network error sending knock request.',
        });
      }
    },
    [enterRoom],
  );

  // Bootstrap + Serverless SSE Stream (/api/realtime/stream) + Lazy LiveKit Audio Engine
  useEffect(() => {
    let active = true;
    let realtimeStarted = false;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    const controller = new AbortController();
    bootAbortRef.current = controller;

    function startRealtimeAndExtras(membershipId: string) {
      if (!active || realtimeStarted) return;
      realtimeStarted = true;

      // Lazy-load LiveKit audio chunk in background so it never delays floor plan paint
      void ensureAudioEngine(membershipId);

      // Load attendance, notices, and DM counts non-blocking so "Opening floor plan..." never waits on them
      void loadAttendance(controller.signal);
      void loadWorkspaceExtras(controller.signal);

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
          const s = useOfficeStore.getState();
          const isSelf = s.membership?.id === member.membershipId;
          // Avoid older in-flight SSE echoes briefly reverting a newer optimistic local action
          if (isSelf && pendingSelfMutationsRef.current > 0) {
            return;
          }
          const prevMember = s.presenceByMemberId[member.membershipId];
          s.upsertPresence(member);

          // Subtle corridor movement caption when someone enters a room
          if (member.online && member.roomId && prevMember?.roomId !== member.roomId) {
            const targetRoom = s.rooms.find((r) => r.id === member.roomId);
            if (targetRoom) {
              const firstName = member.fullName.split(' ')[0] ?? member.fullName;
              const verb =
                targetRoom.type === 'VERANDA' || targetRoom.type === 'CANTEEN'
                  ? 'stepped out to'
                  : 'walked into';
              setRecentActivity(`${firstName} ${verb} ${targetRoom.name}`);
            }
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('office:rooms_updated', () => {
        void loadBootstrap(controller.signal).catch(() => {});
      });

      es.addEventListener('knock:incoming', (ev) => {
        try {
          const knock = JSON.parse((ev as MessageEvent).data) as KnockRequestDTO;
          useOfficeStore.getState().addIncomingKnock(knock);
          // Silence door-knock chimes & desktop banners while Deep Focus Pomodoro mode is active
          if (!focusActiveRef.current) {
            playDoorKnockSound();
            if (document.hidden || !document.hasFocus()) {
              setUnreadTabAlerts((n) => n + 1);
            }
            notifyDesktop({
              title: `Knock at ${knock.roomName}`,
              body: `${knock.knockerName}${knock.note ? `: "${knock.note}"` : ' is at the door'}`,
              tag: `knock-${knock.knockId}`,
            });
          }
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
          notifyDesktop({
            title: `${approvedByName} opened ${roomName}`,
            body: 'You have been let into the room.',
            tag: `knock-accept-${roomId}`,
          });
          void enterRoom(roomId, true, true);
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
          notifyDesktop({
            title: `Knock declined at ${roomName}`,
            body: reason || `Please try again in ${cooldownSeconds}s.`,
            tag: `knock-reject-${roomName}`,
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
          setViewMode('floor');
          s.pushToast({
            tone: 'error',
            title: 'Moved to corridor',
            description: reason,
          });
          notifyDesktop({
            title: 'Moved to corridor',
            body: reason,
            tag: 'room-force-exit',
          });
          void loadBootstrap(controller.signal).catch(() => {});
        } catch {
          // ignore
        }
      });

      es.addEventListener('room:force_mute', (ev) => {
        try {
          const { byName, reason } = JSON.parse((ev as MessageEvent).data) as {
            byName?: string;
            reason?: string;
          };
          const s = useOfficeStore.getState();
          void audioRef.current?.setMuted(true);
          s.setMuted(true);
          s.patchSelfPresence({ isMuted: true, isSpeaking: false });
          s.pushToast({
            tone: 'warning',
            title: byName ? `Microphone muted by ${byName}` : 'Microphone muted',
            description: reason || 'A room host or admin muted your mic. Unmute whenever ready.',
          });
          notifyDesktop({
            title: byName ? `Microphone muted by ${byName}` : 'Microphone muted',
            body: reason || 'A room host or admin muted your microphone.',
            tag: 'room-force-mute',
          });
        } catch {
          // ignore
        }
      });

      es.addEventListener('chat:message', (ev) => {
        try {
          const msg = JSON.parse((ev as MessageEvent).data) as RoomMessageDTO;
          const s = useOfficeStore.getState();
          s.appendRoomMessage(msg);
          const selfName = s.membership?.user.fullName ?? '';
          const firstName = selfName.split(' ')[0]?.toLowerCase() ?? '';
          const isFromOther = msg.senderMembershipId !== s.membership?.id;
          if (isFromOther) {
            const isLargeScreen = typeof window !== 'undefined' && window.innerWidth >= 1024;
            const inspectorVisible = isLargeScreen
              ? desktopInspectorOpenRef.current
              : mobileInspectorOpenRef.current;
            if (!inspectorVisible && s.activeRoomId === msg.roomId) {
              setUnreadRoomChat((n) => n + 1);
            }
            const mentioned =
              (firstName && msg.content.toLowerCase().includes(`@${firstName}`)) ||
              msg.content.toLowerCase().includes('@all');
            if (document.hidden || !document.hasFocus()) {
              setUnreadTabAlerts((n) => n + 1);
              notifyDesktop({
                title: mentioned
                  ? `${msg.senderSnapshot.fullName} mentioned you`
                  : `New room message from ${msg.senderSnapshot.fullName}`,
                body: msg.content.slice(0, 120),
                tag: `chat-${msg.roomId}`,
              });
            }
          }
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

      es.addEventListener('dm:message', (ev) => {
        try {
          const msg = JSON.parse((ev as MessageEvent).data) as DirectMessageDTO;
          setIncomingDm(msg);
          const selfId = useOfficeStore.getState().membership?.id;
          if (selfId && msg.recipientMembershipId === selfId) {
            setDmUnreadByPeer((prev) => ({
              ...prev,
              [msg.senderMembershipId]: (prev[msg.senderMembershipId] ?? 0) + 1,
            }));
            playRoomChime('accept');
            if (document.hidden || !document.hasFocus()) {
              setUnreadTabAlerts((n) => n + 1);
            }
            notifyDesktop({
              title: `Direct message from ${msg.senderName}`,
              body: msg.content.slice(0, 120),
              tag: `dm-${msg.senderMembershipId}`,
            });
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('announcement:created', (ev) => {
        try {
          const { announcement } = JSON.parse((ev as MessageEvent).data) as {
            announcement?: AnnouncementDTO;
          };
          if (announcement) {
            setAnnouncements((prev) =>
              prev.some((a) => a.id === announcement.id) ? prev : [announcement, ...prev],
            );
            setDismissedBannerId(null);
            notifyDesktop({
              title: `Announcement: ${announcement.title}`,
              body: announcement.body.slice(0, 120),
              tag: `ann-${announcement.id}`,
              onlyWhenUnfocused: false,
            });
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('announcement:deleted', (ev) => {
        try {
          const { id } = JSON.parse((ev as MessageEvent).data) as { id?: string };
          if (id) {
            setAnnouncements((prev) => prev.filter((a) => a.id !== id));
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('booking:updated', () => {
        if (scheduleOpenRef.current || bookingsLoadedRef.current) {
          void loadBookingsOnly();
        }
      });

      es.addEventListener('whiteboard:stroke', (ev) => {
        try {
          const { stroke } = JSON.parse((ev as MessageEvent).data) as {
            stroke?: WhiteboardStrokeDTO;
          };
          if (stroke) setIncomingWhiteboardStroke(stroke);
        } catch {
          // ignore
        }
      });

      es.addEventListener('whiteboard:undo', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as {
            roomId?: string;
            strokeId?: string;
          };
          if (data.roomId && data.strokeId) {
            setIncomingWhiteboardUndo({ roomId: data.roomId, strokeId: data.strokeId });
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('whiteboard:clear', () => {
        setWhiteboardClearSignal((n) => n + 1);
      });

      es.addEventListener('office:invite', (ev) => {
        try {
          const invite = JSON.parse((ev as MessageEvent).data) as RoomInviteDTO;
          if (!invite?.inviteId) return;
          setIncomingInvites((prev) =>
            prev.some((i) => i.inviteId === invite.inviteId) ? prev : [invite, ...prev],
          );
          if (!focusActiveRef.current) {
            playRoomChime('accept');
            notifyDesktop({
              title: `${invite.fromName} invited you`,
              body: `Join ${invite.roomName}${invite.note ? ` — "${invite.note}"` : ''}`,
              tag: `invite-${invite.inviteId}`,
            });
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('room:reaction', (ev) => {
        try {
          const rx = JSON.parse((ev as MessageEvent).data) as RoomReactionDTO;
          if (!rx?.membershipId) return;
          if (typeof rx.raisedHand === 'boolean') {
            const raised = rx.raisedHand;
            setRaisedHandsByMember((prev) => ({ ...prev, [rx.membershipId]: raised }));
          } else {
            setActiveReactionsByMember((prev) => ({
              ...prev,
              [rx.membershipId]: { id: rx.id, emoji: rx.emoji },
            }));
            setTimeout(() => {
              setActiveReactionsByMember((prev) =>
                prev[rx.membershipId]?.id === rx.id
                  ? Object.fromEntries(
                      Object.entries(prev).filter(([k]) => k !== rx.membershipId),
                    )
                  : prev,
              );
            }, 3800);
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('room:notes_updated', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as {
            roomId: string;
            note: RoomNoteDTO;
          };
          if (data?.roomId && data?.note) {
            setLiveNoteUpdate(data);
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('room:poll_updated', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as {
            roomId: string;
            poll: RoomPollDTO;
          };
          if (data?.roomId && data?.poll) {
            setLivePollUpdate(data);
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('attendance:updated', (ev) => {
        try {
          const { record } = JSON.parse((ev as MessageEvent).data) as {
            record?: AttendanceRecordDTO;
          };
          const selfId = useOfficeStore.getState().membership?.id;
          if (record && selfId && record.membershipId === selfId) {
            setAttendanceRecent((prev) => {
              const filtered = prev.filter((r) => r.date !== record.date && r.id !== record.id);
              return [record, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
            });
            setAttendanceToday((prev) => {
              if (!prev || prev.date === record.date || record.isClockedIn) {
                return record;
              }
              return prev;
            });
          }
        } catch {
          // ignore
        }
      });

      // Periodic presence heartbeat & snapshot reconciliation (keeps Redis TTL fresh)
      heartbeatTimer = setInterval(async () => {
        try {
          const r = await fetch('/api/realtime/heartbeat', {
            method: 'POST',
            signal: controller.signal,
          });
          if (r.ok) {
            const body = (await r.json()) as { presence?: PresenceStateDTO[] };
            if (body.presence) {
              const s = useOfficeStore.getState();
              s.applyPresenceSnapshot(body.presence, s.incomingKnocks, {
                preserveSelf: pendingSelfMutationsRef.current > 0,
              });
            }
          }
        } catch {
          // ignore
        }
      }, 20_000);
    }

    async function init() {
      const warmState = useOfficeStore.getState();
      const hasWarm = Boolean(
        warmState.company &&
          warmState.membership &&
          warmState.company.slug === companySlug,
      );

      if (hasWarm && warmState.membership) {
        // Instant 0ms render on back/route navigation using warm Zustand store, then silent background refresh
        setBootError('');
        setLoading(false);
        startRealtimeAndExtras(warmState.membership.id);
        try {
          await loadBootstrap(controller.signal);
        } catch {
          // Keep warm workspace usable during transient background refresh errors
        }
        return;
      }

      try {
        // Only await the fast bootstrap endpoint before revealing the floor plan
        const data = await loadBootstrap(controller.signal);
        if (!active || !data) return;
        setBootError('');
        setLoading(false);
        startRealtimeAndExtras(data.membership.id);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setBootError(err instanceof Error ? err.message : 'Unable to load virtual office');
        setLoading(false);
      }
    }

    const handlePageHide = () => {
      // Closing SSE on pagehide frees browser HTTP slots immediately & unlocks instant bfcache back/forward
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      controller.abort();
      if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
        navigator.sendBeacon('/api/realtime/offline');
      }
    };
    const handlePageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) {
        setRetrySeed((n) => n + 1);
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);

    void init();

    return () => {
      active = false;
      controller.abort();
      if (bootAbortRef.current === controller) {
        bootAbortRef.current = null;
      }
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      ambienceRef.current?.stop();
      void audioRef.current?.disconnectRoom();
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
    };
  }, [
    companySlug,
    retrySeed,
    loadBootstrap,
    loadAttendance,
    loadWorkspaceExtras,
    loadBookingsOnly,
    enterRoom,
    ensureAudioEngine,
  ]);

  // Tick live work/break duration every 30s while clocked in
  useEffect(() => {
    if (!attendanceToday?.isClockedIn) return;
    setClockTickMs(Date.now());
    const id = setInterval(() => setClockTickMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [attendanceToday?.isClockedIn]);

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

  // Keyboard shortcuts: M = mute/unmute, D = deafen/undeafen, ? = shortcuts guide
  const toggleMute = useCallback(async () => {
    const s = useOfficeStore.getState();
    if (!s.activeRoomId) return;
    const next = !s.isMuted;
    s.setMuted(next);
    s.patchSelfPresence({ isMuted: next, ...(next ? { isSpeaking: false } : {}) });
    const [ok] = await Promise.all([
      audioRef.current?.setMuted(next),
      sendPresencePatch({ isMuted: next }),
    ]);
    if (ok === false) {
      s.setMuted(true);
      s.patchSelfPresence({ isMuted: true, isSpeaking: false });
      void sendPresencePatch({ isMuted: true });
    }
  }, [sendPresencePatch]);

  const handleRetryAudio = useCallback(async () => {
    const s = useOfficeStore.getState();
    if (!s.activeRoomId) return;
    if (s.audioStatus === 'permission-denied' && audioRef.current) {
      const ok = await audioRef.current.retryMicrophone();
      if (ok) {
        s.setMuted(false);
        s.patchSelfPresence({ isMuted: false });
        void sendPresencePatch({ isMuted: false });
        s.pushToast({
          tone: 'success',
          title: 'Microphone connected',
          description: 'You are now live in this room.',
        });
      }
      return;
    }
    await enterRoom(s.activeRoomId, viewModeRef.current === 'room', true);
  }, [enterRoom, sendPresencePatch]);

  const handleRestrictedRoomClick = useCallback((room: RoomDTO) => {
    useOfficeStore.getState().pushToast({
      tone: 'warning',
      title: `${room.name} is restricted`,
      description: 'You do not have entry access to this room. Ask a workspace admin for access.',
    });
  }, []);

  const openProfileModal = useCallback(() => {
    setProfileOpen(true);
    setProfileVisited(true);
    try {
      window.localStorage.setItem(`ra:prefs:profileVisited:${companySlug}`, 'true');
    } catch {
      // ignore
    }
  }, [companySlug]);

  const dismissOnboarding = useCallback(() => {
    setOnboardingDismissed(true);
    try {
      window.localStorage.setItem(`ra:prefs:onboardingDismissed:${companySlug}`, 'true');
    } catch {
      // ignore
    }
  }, [companySlug]);

  const finishTour = useCallback(
    (completed: boolean) => {
      setTourOpen(false);
      try {
        window.localStorage.setItem(`ra:prefs:officeTourDone:${companySlug}`, 'true');
      } catch {
        // ignore
      }
      if (completed) {
        useOfficeStore.getState().pushToast({
          tone: 'success',
          title: 'Tour complete — welcome aboard!',
          description: 'Click any open room to join live voice, or replay the tour anytime from your account menu.',
        });
      }
    },
    [companySlug],
  );

  const startGuidedTour = useCallback(() => {
    setViewMode('floor');
    setAccountMenuOpen(false);
    setToolsMenuOpen(false);
    setMobileMenuOpen(false);
    setTourOpen(true);
  }, []);

  const loadUserCompanies = useCallback(async () => {
    if (companiesLoadedRef.current) return;
    companiesLoadedRef.current = true;
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<AuthSessionPayload>;
      if (Array.isArray(data.companies)) {
        setUserCompanies(data.companies);
      }
    } catch {
      companiesLoadedRef.current = false;
    }
  }, []);

  const handleSwitchCompany = useCallback(
    async (targetSlug: string) => {
      if (switchingSlug || targetSlug === companySlug) return;
      setSwitchingSlug(targetSlug);
      try {
        const res = await fetch('/api/auth/switch-company', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ companySlug: targetSlug }),
        });
        const data = await res.json();
        if (!res.ok) {
          useOfficeStore.getState().pushToast({
            tone: 'error',
            title: 'Could not switch workspace',
            description: data.error ?? 'Please try again.',
          });
          setSwitchingSlug(null);
          return;
        }
        setAccountMenuOpen(false);
        setMobileMenuOpen(false);
        ambienceRef.current?.stop();
        await audioRef.current?.disconnectRoom().catch(() => {});
        prepareRouteLeave();
        useOfficeStore.getState().reset();
        clearAllWorkspaceClientCaches();
        router.push(`/w/${targetSlug}/office`);
      } catch {
        useOfficeStore.getState().pushToast({
          tone: 'error',
          title: 'Could not switch workspace',
          description: 'Network error while switching offices.',
        });
        setSwitchingSlug(null);
      }
    },
    [switchingSlug, companySlug, prepareRouteLeave, router],
  );

  const handleNavigateModule = useCallback(
    (label: string, href: string) => {
      if (useOfficeStore.getState().activeRoomId) {
        setPendingNavLeave({ label, href });
        return;
      }
      prepareRouteLeave();
      router.push(href);
    },
    [prepareRouteLeave, router],
  );

  const toggleDeafen = useCallback(() => {
    const s = useOfficeStore.getState();
    if (!s.activeRoomId) return;
    const next = !s.isDeafened;
    s.setDeafened(next);
    s.patchSelfPresence({ isDeafened: next });
    audioRef.current?.setDeafened(next);
    void sendPresencePatch({ isDeafened: next });
  }, [sendPresencePatch]);

  useEffect(() => {
    function releasePushToTalk() {
      if (!pttActiveRef.current) return;
      pttActiveRef.current = false;
      setPttActive(false);
      const s = useOfficeStore.getState();
      if (!s.activeRoomId) return;
      s.setMuted(true);
      s.patchSelfPresence({ isMuted: true, isSpeaking: false });
      void audioRef.current?.setMuted(true);
      void sendPresencePatch({ isMuted: true });
    }

    function onKeyDown(e: KeyboardEvent) {
      // Global Cmd+K / Ctrl+K Command Palette
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((o) => !o);
        return;
      }
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setMobileInspectorOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Push-to-Talk: hold Space while muted inside a room (never hijack focused buttons/links)
      if (
        e.code === 'Space' &&
        !e.repeat &&
        tag !== 'BUTTON' &&
        tag !== 'A' &&
        !modalBlockingPttRef.current
      ) {
        const s = useOfficeStore.getState();
        if (s.activeRoomId && s.isMuted && !pttActiveRef.current) {
          e.preventDefault();
          pttActiveRef.current = true;
          setPttActive(true);
          s.setMuted(false);
          s.patchSelfPresence({ isMuted: false });
          void audioRef.current?.setMuted(false).then((ok) => {
            if (ok === false) {
              pttActiveRef.current = false;
              setPttActive(false);
              const cur = useOfficeStore.getState();
              cur.setMuted(true);
              cur.patchSelfPresence({ isMuted: true, isSpeaking: false });
            }
          });
          void sendPresencePatch({ isMuted: false });
          return;
        }
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      } else if (e.key.toLowerCase() === 'm') {
        void toggleMute();
      } else if (e.key.toLowerCase() === 'd') {
        toggleDeafen();
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.code === 'Space' && pttActiveRef.current) {
        e.preventDefault();
        releasePushToTalk();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releasePushToTalk);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releasePushToTalk);
    };
  }, [toggleMute, toggleDeafen, sendPresencePatch]);

  // Focus / Pomodoro countdown tick (auto-updates status message & completes cleanly)
  useEffect(() => {
    if (!focusEndsAt) {
      setFocusRemainingSeconds(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((focusEndsAt - Date.now()) / 1000));
      setFocusRemainingSeconds(rem);
      if (rem === 0) {
        setFocusEndsAt(null);
        playRoomChime('accept');
        const s = useOfficeStore.getState();
        const nextStatus = s.activeRoomId ? 'WORKING' : 'AVAILABLE';
        s.patchSelfPresence({ status: nextStatus, manualStatus: false, statusMessage: '' });
        void sendPresencePatch({ status: nextStatus, manualStatus: false, statusMessage: '' });
        s.pushToast({
          tone: 'success',
          title: 'Deep Focus session complete',
          description: 'Door knocks restored. Nice work!',
        });
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [focusEndsAt, sendPresencePatch]);

  const handleStartFocus = useCallback(
    (minutes: number) => {
      const endsAt = Date.now() + minutes * 60_000;
      setFocusEndsAt(endsAt);
      setFocusRemainingSeconds(minutes * 60);
      const msg = `Deep Focus · ${minutes}m`;
      const s = useOfficeStore.getState();
      s.patchSelfPresence({ status: 'BUSY', manualStatus: true, statusMessage: msg });
      void sendPresencePatch({ status: 'BUSY', manualStatus: true, statusMessage: msg });
      s.pushToast({
        tone: 'neutral',
        title: `Deep Focus started (${minutes}m)`,
        description: 'Status set to Busy and door knocks silenced.',
      });
    },
    [sendPresencePatch],
  );

  const handleStopFocus = useCallback(() => {
    setFocusEndsAt(null);
    setFocusRemainingSeconds(0);
    const s = useOfficeStore.getState();
    const nextStatus = s.activeRoomId ? 'WORKING' : 'AVAILABLE';
    s.patchSelfPresence({ status: nextStatus, manualStatus: false, statusMessage: '' });
    void sendPresencePatch({ status: nextStatus, manualStatus: false, statusMessage: '' });
  }, [sendPresencePatch]);

  const handleSendInvite = useCallback(async (targetMembershipId: string) => {
    const s = useOfficeStore.getState();
    const targetRoom =
      (s.activeRoomId ? s.rooms.find((r) => r.id === s.activeRoomId) : null) ??
      s.rooms.find((r) => r.type === 'MEETING' || r.type === 'CONFERENCE') ??
      s.rooms[0];
    const targetMember = s.directory.find((m) => m.id === targetMembershipId);
    if (!targetRoom || !targetMember) return;

    s.pushToast({
      tone: 'success',
      title: `Invited ${targetMember.user.fullName}`,
      description: `Sent 1-click invite to ${targetRoom.name}.`,
    });

    const res = await fetch('/api/realtime/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetMembershipId, roomId: targetRoom.id }),
    }).catch(() => null);
    if (!res || !res.ok) {
      s.pushToast({
        tone: 'warning',
        title: 'Could not send invite',
        description: 'Please try again.',
      });
    }
  }, []);

  const handleSendReaction = useCallback(async (emoji: string, raisedHand?: boolean) => {
    const s = useOfficeStore.getState();
    const roomId = s.activeRoomId;
    const selfId = s.membership?.id;
    if (!roomId || !selfId) return;

    if (typeof raisedHand === 'boolean') {
      setRaisedHandsByMember((prev) => ({ ...prev, [selfId]: raisedHand }));
    } else {
      const tempId = `local-rx-${Date.now()}`;
      setActiveReactionsByMember((prev) => ({ ...prev, [selfId]: { id: tempId, emoji } }));
      setTimeout(() => {
        setActiveReactionsByMember((prev) =>
          prev[selfId]?.id === tempId
            ? Object.fromEntries(Object.entries(prev).filter(([k]) => k !== selfId))
            : prev,
        );
      }, 3800);
    }

    await fetch('/api/realtime/reaction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, emoji, raisedHand: raisedHand ?? null }),
    }).catch(() => {});
  }, []);

  const refreshAudioDevices = useCallback(async () => {
    const engine = await ensureAudioEngine();
    if (!engine) return;
    const list = await engine.listDevices();
    setInputDevices(list.inputs);
    setOutputDevices(list.outputs);
  }, [ensureAudioEngine]);

  const handleStatusChange = useCallback(
    async (status: EmployeeStatus) => {
      const s = useOfficeStore.getState();
      const selfId = s.membership?.id;
      const prevSelf = selfId ? s.presenceByMemberId[selfId] : undefined;
      autoAwayTriggeredRef.current = false;
      lastActivityAtRef.current = Date.now();

      // Instant optimistic update (0ms)
      s.patchSelfPresence({ status, manualStatus: true });

      const ok = await sendPresencePatch({ status, manualStatus: true });
      if (!ok && prevSelf) {
        useOfficeStore.getState().patchSelfPresence({
          status: prevSelf.status,
          manualStatus: prevSelf.manualStatus,
        });
      }
    },
    [sendPresencePatch],
  );

  // Automatic Idle / Auto-Away detection (15 min inactivity -> AWAY, instant restore on return)
  useEffect(() => {
    if (typeof window === 'undefined' || !autoAwayEnabled || loading) return;
    const IDLE_THRESHOLD_MS = 15 * 60 * 1000;
    let lastRecorded = Date.now();
    lastActivityAtRef.current = lastRecorded;

    const markActive = () => {
      const now = Date.now();
      if (now - lastRecorded < 1000 && !autoAwayTriggeredRef.current) return;
      lastRecorded = now;
      lastActivityAtRef.current = now;

      if (autoAwayTriggeredRef.current) {
        autoAwayTriggeredRef.current = false;
        const s = useOfficeStore.getState();
        const selfId = s.membership?.id;
        const self = selfId ? s.presenceByMemberId[selfId] : undefined;
        if (self && self.status === 'AWAY') {
          const restoreStatus =
            s.activeRoomId
              ? preIdleStatusRef.current === 'AVAILABLE'
                ? 'WORKING'
                : preIdleStatusRef.current
              : preIdleStatusRef.current;
          s.patchSelfPresence({ status: restoreStatus, manualStatus: false });
          void sendPresencePatch({ status: restoreStatus, manualStatus: false });
          s.pushToast({
            tone: 'neutral',
            title: 'Welcome back',
            description: `Status restored to ${restoreStatus === 'WORKING' ? 'Working' : 'Available'}.`,
          });
        }
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const timer = window.setInterval(() => {
      const s = useOfficeStore.getState();
      const selfId = s.membership?.id;
      const self = selfId ? s.presenceByMemberId[selfId] : undefined;
      if (!self || !self.online) return;
      if (self.isSpeaking && !self.isMuted) {
        lastActivityAtRef.current = Date.now();
        return;
      }
      if (
        !autoAwayTriggeredRef.current &&
        (self.status === 'AVAILABLE' || self.status === 'WORKING') &&
        Date.now() - lastActivityAtRef.current >= IDLE_THRESHOLD_MS
      ) {
        preIdleStatusRef.current = self.status;
        autoAwayTriggeredRef.current = true;
        s.patchSelfPresence({ status: 'AWAY', manualStatus: false });
        void sendPresencePatch({ status: 'AWAY', manualStatus: false });
      }
    }, 30_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.clearInterval(timer);
    };
  }, [autoAwayEnabled, loading, sendPresencePatch]);

  const handleModerateMember = useCallback(
    async (
      targetMembershipId: string,
      action: 'MUTE' | 'MOVE_TO_CORRIDOR',
      targetName: string,
    ) => {
      const s = useOfficeStore.getState();
      const roomId = s.activeRoomId;
      if (!roomId) return;

      try {
        const res = await fetch('/api/realtime/rooms/moderate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomId, targetMembershipId, action }),
        });
        const data = await res.json();
        if (!res.ok) {
          useOfficeStore.getState().pushToast({
            tone: 'error',
            title: 'Moderation failed',
            description: data.error ?? 'Could not complete room moderation action.',
          });
          return;
        }
        if (data.member) {
          useOfficeStore.getState().upsertPresence(data.member as PresenceStateDTO);
        }
        useOfficeStore.getState().pushToast({
          tone: 'success',
          title:
            action === 'MUTE'
              ? `Muted ${targetName}`
              : `Moved ${targetName} to corridor`,
          description:
            action === 'MUTE'
              ? 'Their microphone has been muted.'
              : 'Their seat in this room is now free.',
        });
      } catch {
        useOfficeStore.getState().pushToast({
          tone: 'error',
          title: 'Network error',
          description: 'Could not reach the server to moderate this room.',
        });
      }
    },
    [],
  );

  const handleRespondKnock = useCallback(
    async (knockId: string, roomId: string, decision: 'ACCEPT' | 'REJECT') => {
      const s0 = useOfficeStore.getState();
      const removedKnock = s0.incomingKnocks.find((k) => k.knockId === knockId) ?? null;

      // Instant optimistic removal of the knock card (0ms)
      s0.removeIncomingKnock(knockId);
      if (decision === 'ACCEPT') {
        playRoomChime('accept');
      }

      try {
        const response = await fetch('/api/realtime/knocks/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ knockId, roomId, decision }),
        });
        const res = await response.json();
        if (!res.ok) {
          if (removedKnock && response.status !== 409) {
            useOfficeStore.getState().addIncomingKnock(removedKnock);
          }
          useOfficeStore.getState().pushToast({
            tone: 'error',
            title: 'Knock action failed',
            description: res.error,
          });
        }
      } catch {
        if (removedKnock) {
          useOfficeStore.getState().addIncomingKnock(removedKnock);
        }
      }
    },
    [],
  );

  const handleCancelKnock = useCallback(async (knockId: string, roomId: string) => {
    useOfficeStore.getState().setOutgoingKnock(null);
    if (knockId.startsWith('temp-knock-')) {
      cancelledTempKnocksRef.current.add(knockId);
      return;
    }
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
    const s0 = useOfficeStore.getState();
    const roomId = s0.activeRoomId;
    const membership = s0.membership;
    const company = s0.company;
    if (!roomId || !membership || !company) return;

    const existingMsgs = s0.messagesByRoomId[roomId] ?? [];
    const replyMsg = replyToMessageId
      ? existingMsgs.find((m) => m.id === replyToMessageId) ?? null
      : null;

    const tempId = `temp-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg: RoomMessageDTO = {
      id: tempId,
      companyId: company.id,
      roomId,
      senderMembershipId: membership.id,
      senderSnapshot: {
        fullName: membership.user.fullName,
        avatarUrl: membership.user.avatarUrl ?? null,
        roleName: membership.role?.name ?? 'Member',
      },
      type: 'TEXT',
      content,
      replyToMessageId: replyToMessageId ?? null,
      replyPreview: replyMsg
        ? {
            senderName: replyMsg.senderSnapshot.fullName,
            content: replyMsg.deletedAt ? 'Message deleted' : replyMsg.content.slice(0, 120),
          }
        : null,
      mentions: [],
      reactions: [],
      editedAt: null,
      deletedAt: null,
      createdAt: new Date().toISOString(),
    };

    // Show message in chat stream immediately (0ms)
    s0.appendRoomMessage(optimisticMsg);

    try {
      const response = await fetch('/api/realtime/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, content, replyToMessageId }),
      });
      const res = await response.json();
      if (!res.ok) {
        const s = useOfficeStore.getState();
        s.removeRoomMessage(roomId, tempId);
        s.pushToast({
          tone: 'error',
          title: 'Message not sent',
          description: res.error,
        });
        return;
      }
      if (res.message) {
        useOfficeStore.getState().replaceOptimisticMessage(roomId, tempId, res.message);
      }
    } catch {
      const s = useOfficeStore.getState();
      s.removeRoomMessage(roomId, tempId);
      s.pushToast({
        tone: 'error',
        title: 'Message not sent',
        description: 'Network error sending message.',
      });
    }
  }, []);

  const handleDeleteMessage = useCallback(async (messageId: string) => {
    const s0 = useOfficeStore.getState();
    const roomId = s0.activeRoomId;
    if (!roomId || messageId.startsWith('temp-msg-')) return;
    const orig = (s0.messagesByRoomId[roomId] ?? []).find((m) => m.id === messageId) ?? null;

    if (orig) {
      s0.updateRoomMessage({
        ...orig,
        content: 'Message deleted',
        deletedAt: new Date().toISOString(),
      });
    }

    try {
      const res = await fetch('/api/realtime/chat', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, messageId }),
      });
      if (!res.ok && orig) {
        useOfficeStore.getState().updateRoomMessage(orig);
      }
    } catch {
      if (orig) {
        useOfficeStore.getState().updateRoomMessage(orig);
      }
    }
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
    prepareRouteLeave();
    useOfficeStore.getState().reset();
    clearAllWorkspaceClientCaches();
    await Promise.all([
      audioRef.current?.disconnectRoom(),
      fetch('/api/realtime/offline', { method: 'POST' }).catch(() => {}),
      fetch('/api/auth/logout', { method: 'POST' }).catch(() => {}),
    ]);
    router.push('/login');
  }, [prepareRouteLeave, router]);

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

  const corridorMembers = useMemo(
    () =>
      Object.values(store.presenceByMemberId).filter((p) => p.online && !p.roomId),
    [store.presenceByMemberId],
  );

  const currentRoom = useMemo(
    () => store.rooms.find((r) => r.id === store.activeRoomId) ?? null,
    [store.rooms, store.activeRoomId],
  );

  // Sync optional procedural room ambience with current room and deafen state
  useEffect(() => {
    if (!ambienceRef.current) {
      ambienceRef.current = new RoomAmbienceEngine();
    }
    if (ambienceEnabled && currentRoom && !store.isDeafened) {
      const theme = getRoomTheme(currentRoom);
      ambienceRef.current.start(theme.ambiencePreset);
    } else {
      ambienceRef.current.stop();
    }
  }, [ambienceEnabled, currentRoom, store.isDeafened]);

  // If active room disappears (e.g. force-exit), cleanly return to floor plan
  useEffect(() => {
    if (!currentRoom && viewMode === 'room') {
      setViewMode('floor');
    }
  }, [currentRoom, viewMode]);

  const handleSelectSeat = useCallback(
    (roomId: string, seatId: string) => {
      const s = useOfficeStore.getState();
      const memberId = s.membership?.id;
      if (!memberId) return;
      playSeatChangeSound();
      setSeatOverridesByRoom((prev) => ({
        ...prev,
        [roomId]: {
          ...(prev[roomId] ?? {}),
          [memberId]: seatId,
        },
      }));
      s.patchSelfPresence({ seatId });
      void sendPresencePatch({ seatId });
    },
    [sendPresencePatch],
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

  const isHrmsLeadership = useMemo(() => {
    if (!store.membership?.role) return false;
    return canManageHrms({
      statusState: store.membership.statusState,
      isSystemAdmin: store.membership.role.isSystemAdmin,
      workspacePermissions: store.membership.role.workspacePermissions,
      roleName: store.membership.role.name,
      roleSlug: store.membership.role.slug,
      hierarchyLevel: store.membership.role.hierarchyLevel,
    });
  }, [store.membership]);

  const handleStartBreak = useCallback(
    async (label: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/attendance/break', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'START', label }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          useOfficeStore.getState().pushToast({
            tone: 'warning',
            title: 'Break policy limit',
            description: data.error ?? 'Unable to start break.',
          });
          return { ok: false, error: data.error };
        }
        if (data.record) upsertAttendanceRecordLocal(data.record as AttendanceRecordDTO);
        if (data.settings) setAttendanceSettings(data.settings as AttendanceSettings);
        useOfficeStore.getState().patchSelfPresence({
          status: 'ON_BREAK',
          manualStatus: true,
          statusMessage: `On ${label}`,
        });
        useOfficeStore.getState().pushToast({
          tone: 'neutral',
          title: `Break started (${label})`,
          description: `Minimum ${data.settings?.minBreakMinutes ?? 5}m · Max ${data.settings?.maxBreakMinutes ?? 30}m`,
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error starting break' };
      }
    },
    [upsertAttendanceRecordLocal],
  );

  const handleEndBreak = useCallback(
    async (
      forceEnd = false,
    ): Promise<{ ok: boolean; error?: string; code?: string; remainingSeconds?: number }> => {
      try {
        const res = await fetch('/api/attendance/break', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'END', forceEnd }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            ok: false,
            error: data.error,
            code: data.code,
            remainingSeconds: data.remainingSeconds,
          };
        }
        if (data.record) upsertAttendanceRecordLocal(data.record as AttendanceRecordDTO);
        if (data.settings) setAttendanceSettings(data.settings as AttendanceSettings);
        useOfficeStore.getState().patchSelfPresence({
          status: 'WORKING',
          manualStatus: false,
          statusMessage: '',
        });
        useOfficeStore.getState().pushToast({
          tone: 'success',
          title: 'Welcome back from break',
          description: `Break logged: ${data.breakDurationMinutes ?? 1}m`,
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error ending break' };
      }
    },
    [upsertAttendanceRecordLocal],
  );

  const canManageRooms = useMemo(() => {
    if (!store.membership?.role) return false;
    return (
      store.membership.role.isSystemAdmin ||
      Boolean(store.membership.role.workspacePermissions.manageRooms)
    );
  }, [store.membership]);

  const verandaRoom = useMemo(
    () => store.rooms.find((r) => r.type === 'VERANDA') ?? null,
    [store.rooms],
  );
  const canteenRoom = useMemo(
    () => store.rooms.find((r) => r.type === 'CANTEEN') ?? null,
    [store.rooms],
  );

  const liveAttendance = useMemo(
    () => computeLiveAttendanceMinutes(attendanceToday, clockTickMs),
    [attendanceToday, clockTickMs],
  );
  const isAttendanceOnBreak =
    liveAttendance.isOnBreak ||
    (Boolean(attendanceToday?.isClockedIn) && selfPresence?.status === 'ON_BREAK');
  const missedClockOutCount = useMemo(
    () =>
      attendanceRecent.filter(
        (r) => r.missedClockOut && r.regularization?.status !== 'APPROVED',
      ).length,
    [attendanceRecent],
  );

  const suggestedStarterRoom = useMemo(
    () =>
      store.rooms.find((r) => {
        const eff = r.effectiveAccess ?? r.defaultAccess;
        return (
          eff === 'DIRECT_ENTRY' &&
          r.type !== 'VERANDA' &&
          r.type !== 'CANTEEN'
        );
      }) ??
      store.rooms.find((r) => (r.effectiveAccess ?? r.defaultAccess) === 'DIRECT_ENTRY') ??
      null,
    [store.rooms],
  );

  const officeTourSteps = useMemo<TourStep[]>(
    () => [
      {
        id: 'welcome-floor',
        target: '[data-tour="office-floor"]',
        centerCard: true,
        badge: 'Welcome',
        title: `Welcome to ${store.company?.name ?? 'your Virtual Office'}`,
        description:
          'This floor plan works just like a physical office. Click any open room to walk in, take a seat, and start talking live with coworkers — with zero call recording.',
        tip: 'Switch between 3D and 2D floor views anytime from the top bar.',
        icon: <Building2 className="h-4 w-4" />,
      },
      {
        id: 'wings-breaks',
        target: '[data-tour="office-wings"]',
        badge: 'Spaces & Rooms',
        title: 'Filter Wings, Knock on Cabins & Take Breaks',
        description:
          'Use this bar to jump between Executive Cabins, Work Bays, and Social spaces. Private cabins require knocking before entering; Veranda and Canteen automatically track your breaks.',
        tip: 'Click a knock-required room (like CEO/CTO Cabin) to send a polite door knock with an optional note.',
        icon: <Trees className="h-4 w-4" />,
      },
      {
        id: 'voice-controls',
        target: '[data-tour="office-voice"]',
        badge: 'Live Audio',
        title: 'Voice Controls, Mic Check & Screen Share',
        description:
          'Mute your mic (M), mute incoming room sound (D), or share your screen live. Click the sliders button to pick your microphone, run a live Mic Check, or enable "Join muted by default".',
        tip: 'Your audio stays strictly inside the room you are sitting in.',
        icon: <Mic className="h-4 w-4" />,
      },
      {
        id: 'shift-status',
        target: '[data-tour="office-shift"]',
        badge: 'Attendance & Focus',
        title: 'Shift Clock-In, Availability & Deep Focus',
        description:
          'Set your live status, start a Deep Focus Pomodoro timer to silence knocks, log breaks, and Clock In or Out right from the dock.',
        tip: 'Click the Shift timer pill anytime to view your attendance log or submit a leave request.',
        icon: <Clock className="h-4 w-4" />,
      },
      {
        id: 'people-search',
        target: '[data-tour="office-people"]',
        badge: 'Connect Fast',
        title: 'Search (⌘K), People Directory & 1:1 DMs',
        description:
          'Press ⌘K (or Ctrl+K) to jump to any room or coworker in seconds, open People to see who is online where, or send private 1:1 Direct Messages.',
        icon: <Users className="h-4 w-4" />,
      },
      {
        id: 'workspace-tools',
        target: '[data-tour="office-tools"]',
        mobileTarget: '[data-tour="office-mobile-menu"]',
        badge: 'Team Tools',
        title: 'Daily Standups, Room Bookings & Notices',
        description:
          'Open Tools to post your daily standup & personal tasks, book meeting rooms with calendar sync, or check pinned company announcements.',
        icon: <Wrench className="h-4 w-4" />,
      },
      {
        id: 'hr-admin',
        target: '[data-tour="office-hr-admin"]',
        mobileTarget: '[data-tour="office-mobile-menu"]',
        badge: canAccessAdmin ? 'HRMS & Admin' : 'Self-Service HR',
        title: canAccessAdmin
          ? 'Manage People in HRMS & Workspace in Admin'
          : 'Your Personal HR Portal',
        description: canAccessAdmin
          ? 'Use HRMS for attendance policies, leaves, payroll, and org charts — and Admin to invite teammates, create rooms, and control room access.'
          : 'Open My HR anytime to check your leave balances, payslips, expense claims, assigned assets, and company policies.',
        tip: 'You can replay this tour anytime from your profile menu in the top-right corner.',
        icon: <Briefcase className="h-4 w-4" />,
      },
    ],
    [store.company?.name, canAccessAdmin],
  );

  if (loading) {
    return (
      <div className="h-[100dvh] flex flex-col bg-paper-100 overflow-hidden">
        <div className="h-[52px] shrink-0 border-b border-paper-300 bg-white px-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5 animate-pulse">
            <div className="h-7 w-7 rounded bg-ink-900/15" />
            <div className="h-4 w-32 rounded bg-paper-200" />
            <div className="h-5 w-16 rounded bg-paper-100 hidden md:block" />
          </div>
          <div className="flex items-center gap-2 animate-pulse">
            <div className="h-7 w-24 rounded-md bg-paper-100 hidden sm:block" />
            <div className="h-7 w-20 rounded-md bg-paper-200" />
            <div className="h-7 w-7 rounded-full bg-paper-200" />
          </div>
        </div>
        <div className="flex-1 drafting-floor p-4 sm:p-6 flex flex-col gap-4">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 flex-1 animate-pulse max-w-6xl w-full mx-auto">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="rounded-lg border border-paper-300 bg-white/70 p-4 flex flex-col justify-between"
              >
                <div className="h-4 w-28 rounded bg-paper-200" />
                <div className="h-3 w-20 rounded bg-paper-100" />
              </div>
            ))}
          </div>
        </div>
        <div className="h-[56px] shrink-0 border-t border-paper-300 bg-white px-4 flex items-center justify-between animate-pulse">
          <div className="h-4 w-36 rounded bg-paper-200" />
          <div className="flex items-center gap-2">
            <div className="h-8 w-20 rounded-md bg-paper-200" />
            <div className="h-8 w-20 rounded-md bg-paper-100" />
          </div>
        </div>
      </div>
    );
  }

  if (bootError || !store.company || !store.membership) {
    return (
      <div className="h-[100dvh] drafting-floor flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-sm rounded-lg border border-paper-300 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-ink-900">Unable to load virtual office</p>
          <p className="mt-1.5 text-xs text-ink-500">{bootError || 'Session expired'}</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBootError('');
                setLoading(true);
                setRetrySeed((n) => n + 1);
              }}
              className="inline-flex rounded-md border border-paper-300 bg-paper-50 px-3.5 py-2 text-xs font-medium text-ink-900 hover:bg-paper-200"
            >
              Try again
            </button>
            <Link
              href="/login"
              className="inline-flex rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700"
            >
              Sign in again
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] flex flex-col bg-paper-100 overflow-hidden">
      {/* Top Architectural Header Bar — Single Crisp Non-Wrapping Row from 320px to 4K */}
      <header className="h-[52px] shrink-0 border-b border-paper-300 bg-white px-2.5 sm:px-4 3xl:px-6 flex items-center justify-between gap-2 sm:gap-3 z-30">
        {/* Left: Company Identity + Live Presence Count */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
          <CompanyLogo
            logoUrl={store.company.logoUrl}
            companyName={store.company.name}
            className="h-7 w-7"
          />
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-[13px] sm:text-sm font-semibold tracking-[-0.015em] text-ink-900 truncate max-w-[115px] xs:max-w-[160px] sm:max-w-[180px] lg:max-w-[220px] xl:max-w-[260px]">
              {store.company.name}
            </h1>
            <span className="hidden 2xl:inline font-mono text-[10px] text-ink-400 border-l border-paper-300 pl-2 whitespace-nowrap shrink-0">
              FLOOR 01
            </span>
          </div>

          <span className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2 py-0.5 font-mono text-[10px] text-ink-700 whitespace-nowrap shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-studio-emerald shrink-0" />
            <span>{onlineCount}</span>
            <span className="hidden 2xl:inline">ONLINE</span>
            <span className="text-ink-400">/ {store.directory.length}</span>
          </span>

          <span
            title={store.socketConnected ? 'Realtime stream connected' : 'Syncing realtime stream...'}
            className={cn(
              'hidden xl:inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0',
              store.socketConnected
                ? 'border-paper-300 bg-paper-50 text-ink-500'
                : 'border-[#E8D0AC] bg-[#FDF5E8] text-studio-amber',
            )}
          >
            {store.socketConnected ? (
              <Wifi className="h-3 w-3 text-studio-emerald shrink-0" />
            ) : (
              <WifiOff className="h-3 w-3 text-studio-amber shrink-0" />
            )}
            <span className="hidden 2xl:inline">
              {store.socketConnected ? 'LIVE' : 'SYNCING'}
            </span>
          </span>
        </div>

        {/* Center: Clean View Mode & 3D/2D Switcher (Wing filters live in the slim Floor Toolbar below) */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          {currentRoom && (
            <div className="inline-flex items-center gap-0.5 rounded-md border border-paper-300 bg-paper-50 p-0.5 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('floor')}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                  viewMode === 'floor'
                    ? 'bg-ink-900 text-paper-50 shadow-sm'
                    : 'text-ink-500 hover:text-ink-900',
                )}
              >
                <LayoutGrid className="h-3 w-3 shrink-0" />
                <span>Floor</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('room')}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                  viewMode === 'room'
                    ? 'bg-ink-900 text-paper-50 shadow-sm'
                    : 'text-ink-500 hover:text-ink-900',
                )}
              >
                <DoorOpen className="h-3 w-3 shrink-0" />
                <span>Room</span>
              </button>
            </div>
          )}

          {viewMode === 'floor' && (
            <div className="inline-flex items-center gap-0.5 rounded-md border border-paper-300 bg-paper-50 p-0.5 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setFloorDimension('3d')}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                  floorDimension === '3d'
                    ? 'bg-ink-900 text-paper-50 shadow-sm'
                    : 'text-ink-500 hover:text-ink-900',
                )}
              >
                <Box className="h-3 w-3 shrink-0" />
                <span>3D</span>
              </button>
              <button
                type="button"
                onClick={() => setFloorDimension('2d')}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                  floorDimension === '2d'
                    ? 'bg-ink-900 text-paper-50 shadow-sm'
                    : 'text-ink-500 hover:text-ink-900',
                )}
              >
                <LayoutGrid className="h-3 w-3 shrink-0" />
                <span>2D</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: Clean, Grouped Utility & Module Bar */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Search, People & DMs Cluster */}
          <div data-tour="office-people" className="flex items-center gap-1.5 shrink-0">
            {/* Global Command Palette Trigger (Cmd+K / Ctrl+K) */}
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open Quick Command Palette"
              title="Quick Command Palette (Cmd+K / Ctrl+K)"
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 hover:text-ink-900 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline text-ink-500">Search</span>
              <kbd className="hidden xl:inline font-mono text-[10px] text-ink-400">⌘K</kbd>
            </button>

            {/* People Directory */}
            <button
              type="button"
              onClick={() => setDirectoryOpen(true)}
              aria-label="Open People Directory"
              title="People Directory"
              className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden lg:inline">People</span>
            </button>

            {/* 1:1 Direct Messages */}
            <button
              type="button"
              onClick={() => {
                setDmInitialPeerId(null);
                setDmOpen(true);
              }}
              aria-label="Open Direct Messages"
              title="Direct Messages (1:1)"
              className="relative inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden 2xl:inline">DMs</span>
              {Object.values(dmUnreadByPeer).reduce((a, b) => a + b, 0) > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-studio-emerald px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white leading-none">
                  {Object.values(dmUnreadByPeer).reduce((a, b) => a + b, 0)}
                </span>
              )}
            </button>
          </div>

          {/* Grouped Workspace Tools Dropdown (Standups, Bookings, Notices, New Room) */}
          <div data-tour="office-tools" className="relative hidden md:block" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => {
                setToolsMenuOpen((o) => !o);
                setAccountMenuOpen(false);
              }}
              aria-expanded={toolsMenuOpen}
              aria-label="Open Workspace Tools menu"
              className={cn(
                'relative inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                toolsMenuOpen
                  ? 'border-ink-900 bg-ink-900 text-paper-50'
                  : 'border-paper-300 bg-paper-50 text-ink-700 hover:bg-paper-200',
              )}
            >
              <Wrench className="h-3.5 w-3.5 shrink-0" />
              <span>Tools</span>
              <ChevronDown
                className={cn('h-3 w-3 transition-transform', toolsMenuOpen && 'rotate-180')}
              />
              {announcements.length > 0 && !toolsMenuOpen && (
                <span className="h-1.5 w-1.5 rounded-full bg-studio-amber absolute top-1 right-1" />
              )}
            </button>

            {toolsMenuOpen && (
              <div
                role="menu"
                aria-label="Workspace Tools"
                className="absolute right-0 top-11 w-60 rounded-lg border border-paper-300 bg-white p-1.5 shadow-dock z-50 space-y-0.5 text-xs"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setStandupOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                >
                  <ClipboardList className="h-4 w-4 text-ink-500 shrink-0" />
                  <div>
                    <p className="font-medium leading-tight">Daily Standup &amp; Tasks</p>
                    <p className="text-[11px] text-ink-400">Share updates &amp; personal tasks</p>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setScheduleOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                >
                  <Calendar className="h-4 w-4 text-ink-500 shrink-0" />
                  <div>
                    <p className="font-medium leading-tight">Room Bookings</p>
                    <p className="text-[11px] text-ink-400">Schedule rooms &amp; calendar sync</p>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsMenuOpen(false);
                    setAnnouncementsOpen(true);
                  }}
                  className="w-full flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                >
                  <span className="flex items-center gap-2.5">
                    <Megaphone className="h-4 w-4 text-ink-500 shrink-0" />
                    <div>
                      <p className="font-medium leading-tight">Notice Board</p>
                      <p className="text-[11px] text-ink-400">Company announcements</p>
                    </div>
                  </span>
                  {announcements.length > 0 && (
                    <span className="rounded-full bg-[#FDF5E8] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-studio-amber">
                      {announcements.length}
                    </span>
                  )}
                </button>

                {canManageRooms && (
                  <>
                    <div className="my-1 border-t border-paper-200" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setToolsMenuOpen(false);
                        setCreateRoomOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-studio-emerald font-medium hover:bg-[#ECF6F0]"
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      <span>Create New Office Room</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* HRMS & Admin Portal Cluster */}
          <div data-tour="office-hr-admin" className="flex items-center gap-1.5 shrink-0">
            {/* Dedicated Bundled HRMS Section (Call-safe navigation when in a voice room) */}
            <button
              type="button"
              onClick={() =>
                handleNavigateModule(
                  isHrmsLeadership ? 'HRMS Suite' : 'My HR Portal',
                  `/w/${store.company!.slug}/hrms`,
                )
              }
              title={
                isHrmsLeadership
                  ? 'Open Full HRMS Suite (Attendance, Break Rules, Leaves, Payroll, Assets, Appraisals)'
                  : 'Open My HR Portal (Payslips, Leave Balances, Expenses, Assets, Goals)'
              }
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors',
                isHrmsLeadership
                  ? 'border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald hover:bg-[#DCF0E4]'
                  : 'border-paper-300 bg-paper-50 text-ink-800 hover:bg-paper-200',
              )}
            >
              <Briefcase className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">{isHrmsLeadership ? 'HRMS' : 'My HR'}</span>
            </button>

            {canAccessAdmin && (
              <button
                type="button"
                onClick={() =>
                  handleNavigateModule('Admin Console', `/w/${store.company!.slug}/admin`)
                }
                title="Admin Console"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-ink-900 bg-ink-900 px-2.5 py-1.5 text-xs font-medium text-paper-50 hover:bg-ink-700 whitespace-nowrap shrink-0"
              >
                <Shield className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">Admin</span>
              </button>
            )}
          </div>

          {/* Room Chat & People Inspector Toggle with Unread Counter */}
          {currentRoom && (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                  setDesktopInspectorOpen((v) => !v);
                } else {
                  setMobileInspectorOpen(true);
                }
              }}
              aria-label="Toggle Room Chat and People Panel"
              title="Toggle Room Chat & People"
              className={cn(
                'relative inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                desktopInspectorOpen
                  ? 'border-paper-300 bg-paper-100 text-ink-900 lg:border-ink-900 lg:bg-ink-900 lg:text-paper-50'
                  : 'border-paper-300 bg-white text-ink-900 hover:bg-paper-100',
              )}
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xs:inline">Chat</span>
              {unreadRoomChat > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-studio-brick px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white leading-none">
                  {unreadRoomChat > 9 ? '9+' : unreadRoomChat}
                </span>
              )}
            </button>
          )}

          {/* Mobile / Tablet Workspace Menu (exposes every tool on <md screens) */}
          <button
            type="button"
            data-tour="office-mobile-menu"
            onClick={() => {
              setMobileMenuOpen(true);
              void loadUserCompanies();
            }}
            aria-label="Open Workspace Menu"
            title="Workspace tools & navigation"
            className="md:hidden inline-flex items-center justify-center rounded-md border border-paper-300 bg-paper-50 p-2 text-ink-800 hover:bg-paper-200 shrink-0"
          >
            <Menu className="h-4 w-4" />
          </button>

          {/* Unified User Account Dropdown (Profile, Alerts, Preferences, Shortcuts, Sign Out) */}
          <div className="relative hidden sm:block pl-1.5 border-l border-paper-300 shrink-0" ref={accountMenuRef}>
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen((o) => {
                  const next = !o;
                  if (next) void loadUserCompanies();
                  return next;
                });
                setToolsMenuOpen(false);
              }}
              aria-expanded={accountMenuOpen}
              aria-label={`Account menu for ${store.membership.user.fullName}`}
              title={store.membership.user.fullName}
              className="flex items-center gap-1 rounded-md p-0.5 pr-1 hover:bg-paper-100 shrink-0 transition-colors"
            >
              <Avatar
                name={store.membership.user.fullName}
                avatarUrl={store.membership.user.avatarUrl}
                seed={store.membership.id}
                size="xs"
                status={selfPresence?.status ?? 'AVAILABLE'}
                isSpeaking={Boolean(selfPresence?.isSpeaking && !store.isMuted)}
              />
              <ChevronDown
                className={cn(
                  'h-3 w-3 text-ink-400 transition-transform',
                  accountMenuOpen && 'rotate-180',
                )}
              />
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                aria-label="Account menu"
                className="absolute right-0 top-11 w-64 rounded-lg border border-paper-300 bg-white shadow-dock overflow-hidden z-50 text-xs"
              >
                <div className="px-3.5 py-2.5 bg-paper-50 border-b border-paper-200">
                  <p className="font-semibold text-ink-900 truncate">
                    {store.membership.user.fullName}
                  </p>
                  <p className="text-[11px] text-ink-500 truncate">
                    {store.membership.jobTitle || store.membership.role?.name || 'Member'}
                  </p>
                </div>

                <div className="p-1.5 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      openProfileModal();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                  >
                    <User className="h-4 w-4 text-ink-500 shrink-0" />
                    <span>Edit Profile &amp; 3D Avatar</span>
                  </button>

                  {notifState !== 'unsupported' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        if (notifState === 'granted') {
                          const nextPaused = !desktopAlertsPausedState;
                          setDesktopAlertsPausedState(nextPaused);
                          setDesktopAlertsPaused(nextPaused);
                          store.pushToast({
                            tone: 'neutral',
                            title: nextPaused
                              ? 'Desktop alerts paused'
                              : 'Desktop alerts resumed',
                          });
                          return;
                        }
                        const res = await requestDesktopNotifications();
                        setNotifState(res);
                        if (res === 'granted') {
                          setDesktopAlertsPausedState(false);
                          setDesktopAlertsPaused(false);
                          store.pushToast({
                            tone: 'success',
                            title: 'Desktop alerts enabled',
                            description:
                              'You will get notified for knocks, DMs, mentions, and notices.',
                          });
                        }
                      }}
                      className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                    >
                      <span className="flex items-center gap-2.5">
                        {notifState === 'granted' && !desktopAlertsPausedState ? (
                          <Bell className="h-4 w-4 text-studio-emerald shrink-0" />
                        ) : (
                          <BellOff className="h-4 w-4 text-ink-500 shrink-0" />
                        )}
                        <span>Desktop Alerts</span>
                      </span>
                      <span
                        className={cn(
                          'text-[10.5px] font-medium px-1.5 py-0.5 rounded',
                          notifState === 'granted' && !desktopAlertsPausedState
                            ? 'bg-[#ECF6F0] text-studio-emerald'
                            : 'bg-paper-100 text-ink-500',
                        )}
                      >
                        {notifState === 'granted'
                          ? desktopAlertsPausedState
                            ? 'Paused'
                            : 'On'
                          : 'Enable'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setAutoAwayEnabled((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                  >
                    <span className="flex items-center gap-2.5">
                      <Clock className="h-4 w-4 text-ink-500 shrink-0" />
                      <span>Auto-Away (15m idle)</span>
                    </span>
                    <span
                      className={cn(
                        'text-[10.5px] font-medium px-1.5 py-0.5 rounded',
                        autoAwayEnabled
                          ? 'bg-[#ECF6F0] text-studio-emerald'
                          : 'bg-paper-100 text-ink-500',
                      )}
                    >
                      {autoAwayEnabled ? 'On' : 'Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setJoinMutedByDefault((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                  >
                    <span className="flex items-center gap-2.5">
                      <MicOff className="h-4 w-4 text-ink-500 shrink-0" />
                      <span>Join rooms muted</span>
                    </span>
                    <span
                      className={cn(
                        'text-[10.5px] font-medium px-1.5 py-0.5 rounded',
                        joinMutedByDefault
                          ? 'bg-[#ECF6F0] text-studio-emerald'
                          : 'bg-paper-100 text-ink-500',
                      )}
                    >
                      {joinMutedByDefault ? 'On' : 'Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setUiSoundsMutedState((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                  >
                    <span className="flex items-center gap-2.5">
                      {uiSoundsMutedState ? (
                        <VolumeX className="h-4 w-4 text-ink-500 shrink-0" />
                      ) : (
                        <Volume2 className="h-4 w-4 text-studio-emerald shrink-0" />
                      )}
                      <span>Knock &amp; UI Sounds</span>
                    </span>
                    <span
                      className={cn(
                        'text-[10.5px] font-medium px-1.5 py-0.5 rounded',
                        !uiSoundsMutedState
                          ? 'bg-[#ECF6F0] text-studio-emerald'
                          : 'bg-paper-100 text-ink-500',
                      )}
                    >
                      {uiSoundsMutedState ? 'Off' : 'On'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setShortcutsOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                  >
                    <span className="flex items-center gap-2.5">
                      <Keyboard className="h-4 w-4 text-ink-500 shrink-0" />
                      <span>Keyboard Shortcuts</span>
                    </span>
                    <kbd className="rounded border border-paper-300 bg-paper-50 px-1.5 py-0.5 font-mono text-[10px] text-ink-500">
                      ?
                    </kbd>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={startGuidedTour}
                    className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                  >
                    <Compass className="h-4 w-4 text-studio-emerald shrink-0" />
                    <span>Take Guided Tour</span>
                  </button>

                  {onboardingDismissed && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setOnboardingDismissed(false);
                      }}
                      className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-ink-800 hover:bg-paper-100"
                    >
                      <Sparkles className="h-4 w-4 text-studio-emerald shrink-0" />
                      <span>Show Quick-Start Checklist</span>
                    </button>
                  )}

                  {userCompanies.length > 1 && (
                    <>
                      <div className="my-1 border-t border-paper-200" />
                      <p className="px-2.5 pt-1 pb-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-400 flex items-center gap-1.5">
                        <ArrowLeftRight className="h-3 w-3" />
                        Switch Workspace
                      </p>
                      <div className="max-h-36 overflow-y-auto space-y-0.5">
                        {userCompanies.map((item) => {
                          const isCurrent = item.company.slug === store.company?.slug;
                          return (
                            <button
                              key={item.membershipId}
                              type="button"
                              role="menuitem"
                              disabled={isCurrent || Boolean(switchingSlug)}
                              onClick={() => void handleSwitchCompany(item.company.slug)}
                              className={cn(
                                'w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors',
                                isCurrent
                                  ? 'bg-paper-100 text-ink-900 font-semibold cursor-default'
                                  : 'text-ink-700 hover:bg-paper-100 disabled:opacity-50',
                              )}
                            >
                              <span className="min-w-0">
                                <span className="block truncate">{item.company.name}</span>
                                <span className="block text-[10px] text-ink-400 truncate">
                                  {switchingSlug === item.company.slug
                                    ? 'Switching...'
                                    : item.roleName}
                                </span>
                              </span>
                              {isCurrent && (
                                <Check className="h-3.5 w-3.5 text-studio-emerald shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}

                  <div className="my-1 border-t border-paper-200" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setSignOutConfirmOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left font-medium text-studio-brick hover:bg-[#FBEFED]"
                  >
                    <LogOut className="h-4 w-4 shrink-0" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Slim Floor Sub-Toolbar: Wing Filters, Mobile 3D/2D & Quick Break-Room Jump (single scrollable row on all screens) */}
      {(viewMode === 'floor' || currentRoom) && (
        <div
          data-tour="office-wings"
          className={cn(
            'shrink-0 border-b border-paper-300 bg-paper-50 px-2.5 sm:px-4 3xl:px-6 py-1.5 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar z-20',
            viewMode === 'room' && 'sm:hidden',
          )}
        >
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {currentRoom && (
              <div className="sm:hidden inline-flex items-center gap-0.5 rounded-md border border-paper-300 bg-white p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('floor')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
                    viewMode === 'floor' ? 'bg-ink-900 text-paper-50' : 'text-ink-600',
                  )}
                >
                  <LayoutGrid className="h-3 w-3" /> Floor
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('room')}
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
                    viewMode === 'room' ? 'bg-ink-900 text-paper-50' : 'text-ink-600',
                  )}
                >
                  <DoorOpen className="h-3 w-3" /> Room
                </button>
              </div>
            )}

            {viewMode === 'floor' && (
              <>
                <div className="sm:hidden inline-flex items-center gap-0.5 rounded-md border border-paper-300 bg-white p-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFloorDimension('3d')}
                    className={cn(
                      'rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
                      floorDimension === '3d' ? 'bg-ink-900 text-paper-50' : 'text-ink-600',
                    )}
                  >
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setFloorDimension('2d')}
                    className={cn(
                      'rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
                      floorDimension === '2d' ? 'bg-ink-900 text-paper-50' : 'text-ink-600',
                    )}
                  >
                    2D
                  </button>
                </div>

                <div className="inline-flex items-center gap-1 shrink-0">
                  {(
                    [
                      { key: 'ALL', label: 'Full Floor', shortLabel: 'All' },
                      { key: 'EXECUTIVE', label: 'Cabins & Meetings', shortLabel: 'Cabins' },
                      { key: 'WORKSPACE', label: 'Work Bays', shortLabel: 'Work Bays' },
                      { key: 'SOCIAL', label: 'Veranda & Canteen', shortLabel: 'Social' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setZoneFilter(tab.key)}
                      className={cn(
                        'rounded-md border px-2 sm:px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors',
                        zoneFilter === tab.key
                          ? 'border-ink-900 bg-ink-900 text-paper-50 shadow-sm'
                          : 'border-paper-300 bg-white text-ink-600 hover:border-ink-400 hover:text-ink-900',
                      )}
                    >
                      <span className="sm:hidden">{tab.shortLabel}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {viewMode === 'floor' && !currentRoom && (
              <span className="hidden xl:inline-flex items-center gap-1.5 rounded-md border border-[#C1DFCE] bg-[#ECF6F0] px-2.5 py-1 text-[11px] font-medium text-studio-emerald whitespace-nowrap shrink-0">
                <DoorOpen className="h-3 w-3 shrink-0" />
                Click any open room to join live voice
              </span>
            )}

            {viewMode === 'floor' && verandaRoom && (
              <button
                type="button"
                onClick={() => void enterRoom(verandaRoom.id, floorDimension === '3d')}
                title="Step out to Veranda"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#C6D5C4] bg-[#F1F5F0] px-2.5 py-1 text-[11px] font-medium text-[#2E5438] hover:bg-[#E4EDE3] whitespace-nowrap shrink-0"
              >
                <Trees className="h-3 w-3 shrink-0" />
                <span>Veranda</span>
              </button>
            )}

            {viewMode === 'floor' && canteenRoom && (
              <button
                type="button"
                onClick={() => void enterRoom(canteenRoom.id, floorDimension === '3d')}
                title="Visit Canteen"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#DFCEBC] bg-[#FAF4ED] px-2.5 py-1 text-[11px] font-medium text-[#7F5225] hover:bg-[#F3E7DA] whitespace-nowrap shrink-0"
              >
                <Coffee className="h-3 w-3 shrink-0" />
                <span>Canteen</span>
              </button>
            )}

            <span className="md:hidden inline-flex items-center gap-1 font-mono text-[10px] text-ink-600 whitespace-nowrap shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-studio-emerald" />
              {onlineCount}/{store.directory.length}
            </span>
          </div>
        </div>
      )}

      {/* Visible Offline / Reconnecting Banner (works across all screen sizes) */}
      {(browserOffline || streamDisconnectedLong) && (
        <div
          role="status"
          className={cn(
            'shrink-0 border-b px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs z-20',
            browserOffline
              ? 'bg-[#FBEFED] border-[#E5B8B3] text-studio-brick'
              : 'bg-[#FDF5E8] border-[#E8D0AC] text-[#7D4B09]',
          )}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            {browserOffline
              ? 'You appear to be offline. Waiting for internet connection to resync your office...'
              : 'Live connection interrupted — reconnecting to your virtual office...'}
          </span>
          <button
            type="button"
            onClick={() => {
              setStreamDisconnectedLong(false);
              setRetrySeed((n) => n + 1);
            }}
            className="inline-flex items-center gap-1 rounded border border-current/30 bg-white/80 px-2 py-0.5 text-[11px] font-semibold hover:bg-white"
          >
            <RefreshCw className="h-3 w-3" />
            Reconnect
          </button>
        </div>
      )}

      {/* Pinned Company Notice Banner */}
      {(() => {
        const pinned = announcements.find((a) => a.pinned && a.id !== dismissedBannerId);
        if (!pinned) return null;
        return (
          <div
            className={cn(
              'shrink-0 border-b px-4 py-1.5 flex items-center justify-between gap-3 text-xs z-20',
              pinned.priority === 'URGENT'
                ? 'bg-[#FBEFED] border-[#E5B8B3] text-studio-brick'
                : pinned.priority === 'IMPORTANT'
                  ? 'bg-[#FDF5E8] border-[#E8D0AC] text-[#7D4B09]'
                  : 'bg-[#F4F6F9] border-paper-300 text-ink-800',
            )}
          >
            <button
              type="button"
              onClick={() => setAnnouncementsOpen(true)}
              className="flex items-center gap-2 min-w-0 text-left hover:underline"
            >
              <Megaphone className="h-3.5 w-3.5 shrink-0" />
              <span className="font-semibold shrink-0">{pinned.title}:</span>
              <span className="truncate">{pinned.body}</span>
            </button>
            <button
              type="button"
              onClick={() => setDismissedBannerId(pinned.id)}
              className="p-0.5 opacity-70 hover:opacity-100 shrink-0"
              title="Dismiss banner"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Main Split Body: Full-Viewport Flex Canvas + Conditional Room Chat/People Inspector */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <main
          data-tour="office-floor"
          className={cn(
            'flex-1 min-w-0 min-h-0 drafting-floor',
            (viewMode === 'room' && currentRoom) || floorDimension === '3d'
              ? 'flex flex-col overflow-hidden p-2 sm:p-3 lg:p-3.5 3xl:p-5'
              : 'overflow-y-auto p-2.5 sm:p-4 lg:p-5 3xl:p-6',
          )}
        >
          {viewMode === 'room' && currentRoom && (
            <RoomInteriorView
              room={currentRoom}
              allRooms={store.rooms}
              occupantsByRoom={occupantsByRoom}
              occupants={occupantsByRoom.get(currentRoom.id) ?? []}
              selfMembershipId={store.membership.id}
              incomingKnocks={store.incomingKnocks}
              seatOverrides={seatOverridesByRoom[currentRoom.id] ?? {}}
              participantVolumes={store.participantVolumes}
              ambienceEnabled={ambienceEnabled}
              onToggleAmbience={() => setAmbienceEnabled((v) => !v)}
              onSelectSeat={(seatId) => handleSelectSeat(currentRoom.id, seatId)}
              onVolumeChange={(mid, vol) => {
                store.setParticipantVolume(mid, vol);
                audioRef.current?.setParticipantVolume(mid, vol);
              }}
              onRespondKnock={(id, rid, dec) => void handleRespondKnock(id, rid, dec)}
              onBackToFloor={() => setViewMode('floor')}
              onSwitchRoom={(id) => void enterRoom(id)}
              screenShare={screenShare}
              onToggleScreenShare={() => void audioRef.current?.toggleScreenShare()}
              incomingWhiteboardStroke={incomingWhiteboardStroke}
              incomingWhiteboardUndo={incomingWhiteboardUndo}
              whiteboardClearSignal={whiteboardClearSignal}
              raisedHandsByMember={raisedHandsByMember}
              activeReactionsByMember={activeReactionsByMember}
              onSendReaction={(emoji, raised) => void handleSendReaction(emoji, raised)}
            />
          )}

          {/* Mount strictly ONE WebGL 3D context at a time so mobile GPUs never hit OOM or stale cross-context textures */}
          {!(viewMode === 'room' && currentRoom) &&
            (floorDimension === '3d' ? (
              <div className="flex-1 min-h-0 w-full flex flex-col">
                <OfficeFloor3D
                  companyName={store.company.name}
                  rooms={store.rooms}
                  occupantsByRoom={occupantsByRoom}
                  corridorMembers={corridorMembers}
                  selfMembershipId={store.membership.id}
                  activeRoomId={store.activeRoomId}
                  outgoingKnock={store.outgoingKnock}
                  incomingKnocks={store.incomingKnocks}
                  highlightedRoomId={highlightedRoomId}
                  zoneFilter={zoneFilter}
                  seatOverridesByRoom={seatOverridesByRoom}
                  recentActivity={recentActivity}
                  isVisible={true}
                  onEnterRoom={(id) => void enterRoom(id, true)}
                  onZoomIntoRoom={(id) => {
                    if (store.activeRoomId === id) {
                      setViewMode('room');
                    }
                  }}
                  onKnockRoom={(id, note) => void sendKnock(id, note)}
                  onRestrictedRoomClick={handleRestrictedRoomClick}
                  onFallbackTo2D={() => setFloorDimension('2d')}
                  onCancelKnock={() => {
                    if (store.outgoingKnock) {
                      void handleCancelKnock(
                        store.outgoingKnock.knockId,
                        store.outgoingKnock.roomId,
                      );
                    }
                  }}
                />
              </div>
            ) : (
              <OfficeFloorPlan
                companyName={store.company.name}
                rooms={store.rooms}
                occupantsByRoom={occupantsByRoom}
                corridorMembers={corridorMembers}
                selfMembershipId={store.membership.id}
                activeRoomId={store.activeRoomId}
                outgoingKnock={store.outgoingKnock}
                incomingKnocks={store.incomingKnocks}
                highlightedRoomId={highlightedRoomId}
                zoneFilter={zoneFilter}
                seatOverridesByRoom={seatOverridesByRoom}
                recentActivity={recentActivity}
                onEnterRoom={(id) => void enterRoom(id, true)}
                onZoomIntoRoom={(id) => {
                  if (store.activeRoomId === id) {
                    setViewMode('room');
                  }
                }}
                onKnockRoom={(id, note) => void sendKnock(id, note)}
                onRestrictedRoomClick={handleRestrictedRoomClick}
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
        </main>

        {/* Desktop Right Room Inspector — ONLY renders when inside a room (gives 100% width to Floor Plan!) */}
        {currentRoom && desktopInspectorOpen && (
          <div className="hidden lg:flex h-full shrink-0">
            <RoomInspectorPanel
              room={currentRoom}
              occupants={occupantsByRoom.get(currentRoom.id) ?? []}
              messages={store.messagesByRoomId[currentRoom.id] ?? []}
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
              canModerateRoom={Boolean(
                store.membership.role?.isSystemAdmin ||
                  store.membership.role?.workspacePermissions?.manageRooms ||
                  store.membership.role?.workspacePermissions?.managePermissions ||
                  currentRoom.canApproveKnocks,
              )}
              onModerateMember={handleModerateMember}
              onCloseDesktop={() => setDesktopInspectorOpen(false)}
              liveNoteUpdate={liveNoteUpdate}
              livePollUpdate={livePollUpdate}
            />
          </div>
        )}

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
                canModerateRoom={Boolean(
                  currentRoom &&
                    (store.membership.role?.isSystemAdmin ||
                      store.membership.role?.workspacePermissions?.manageRooms ||
                      store.membership.role?.workspacePermissions?.managePermissions ||
                      currentRoom.canApproveKnocks),
                )}
                onModerateMember={handleModerateMember}
                onCloseMobile={() => setMobileInspectorOpen(false)}
                liveNoteUpdate={liveNoteUpdate}
                livePollUpdate={livePollUpdate}
              />
            </div>
          </div>
        )}
      </div>

      {/* Push-to-Talk Active Pill */}
      {pttActive && currentRoom && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 rounded-full border border-[#58C48B] bg-ink-900 px-3.5 py-1.5 text-xs font-medium text-paper-50 shadow-dock inline-flex items-center gap-2 pointer-events-none">
          <Mic className="h-3.5 w-3.5 text-[#58C48B] animate-pulse" />
          <span>Push-to-Talk Live · Release Space to mute</span>
        </div>
      )}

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
        onOpenProfile={openProfileModal}
        hideProfileButton
        onRetryAudio={() => void handleRetryAudio()}
        joinMutedByDefault={joinMutedByDefault}
        onToggleJoinMuted={(next) => setJoinMutedByDefault(next)}
        attendanceToday={attendanceToday}
        attendanceSettings={attendanceSettings}
        attendanceWorkMinutes={liveAttendance.workMinutes}
        attendanceOnBreak={isAttendanceOnBreak}
        missedClockOutCount={missedClockOutCount}
        onClockIn={() => void handleClockIn()}
        onClockOut={() => void handleClockOut()}
        onStartBreak={handleStartBreak}
        onEndBreak={handleEndBreak}
        onOpenAttendance={() => setAttendanceOpen(true)}
        isSharingScreen={screenShare.active && screenShare.isLocal}
        onToggleScreenShare={
          (store.company.settings.integrations?.allowScreenShare ?? true)
            ? () => void audioRef.current?.toggleScreenShare()
            : undefined
        }
        focusActive={Boolean(focusEndsAt && focusRemainingSeconds > 0)}
        focusRemainingSeconds={focusRemainingSeconds}
        onStartFocus={handleStartFocus}
        onStopFocus={handleStopFocus}
      />

      {/* First Room Join Clock-In Prompt Banner */}
      {clockInPromptRoomName && !attendanceToday?.checkInAt && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[420px] max-w-[calc(100vw-2rem)] rounded-lg border border-[#C1DFCE] bg-white px-4 py-3 shadow-dock flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-md bg-[#ECF6F0] text-studio-emerald flex items-center justify-center shrink-0">
              <Clock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-900 truncate">
                Joined {clockInPromptRoomName}
              </p>
              <p className="text-[11px] text-ink-500">
                Clock in now to start tracking today&apos;s shift &amp; breaks?
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setClockInPromptRoomName(null);
                setClockInPromptDismissed(true);
              }}
              className="rounded px-2 py-1 text-[11px] text-ink-500 hover:bg-paper-100"
            >
              Later
            </button>
            <button
              type="button"
              onClick={() => void handleClockIn()}
              className="rounded-md bg-[#2F8F5B] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#26784B]"
            >
              Clock In
            </button>
          </div>
        </div>
      )}

      {/* Mobile & Tablet Workspace Tools Drawer (100% feature access on <md screens) */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace menu"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-[2px] flex justify-end md:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[88vw] h-full bg-white border-l border-paper-300 shadow-dock flex flex-col"
          >
            <div className="px-4 py-3 border-b border-paper-300 bg-paper-50 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Avatar
                  name={store.membership.user.fullName}
                  avatarUrl={store.membership.user.avatarUrl}
                  seed={store.membership.id}
                  size="xs"
                  status={selfPresence?.status ?? 'AVAILABLE'}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-900 truncate">
                    {store.membership.user.fullName}
                  </p>
                  <p className="text-[10px] text-ink-500 truncate">
                    {store.membership.role?.name ?? 'Member'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded p-1 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 text-xs">
              <p className="px-2 pt-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-400">
                Collaboration &amp; Office
              </p>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setDirectoryOpen(true);
                }}
                className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
              >
                <Users className="h-4 w-4 text-ink-500" />
                People Directory ({store.directory.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setStandupOpen(true);
                }}
                className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
              >
                <ClipboardList className="h-4 w-4 text-ink-500" />
                Daily Standup &amp; Tasks
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setScheduleOpen(true);
                }}
                className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
              >
                <Calendar className="h-4 w-4 text-ink-500" />
                Room Bookings &amp; Calendar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAnnouncementsOpen(true);
                }}
                className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
              >
                <Megaphone className="h-4 w-4 text-ink-500" />
                Company Notice Board ({announcements.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAttendanceOpen(true);
                }}
                className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
              >
                <Clock className="h-4 w-4 text-ink-500" />
                Attendance &amp; Leave Log
              </button>

              {(verandaRoom || canteenRoom) && (
                <>
                  <p className="px-2 pt-3 font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-400">
                    Break Spaces
                  </p>
                  {verandaRoom && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void enterRoom(verandaRoom.id, floorDimension === '3d');
                      }}
                      className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[#2E5438] hover:bg-[#F1F5F0]"
                    >
                      <Trees className="h-4 w-4" />
                      Step out to Veranda
                    </button>
                  )}
                  {canteenRoom && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void enterRoom(canteenRoom.id, floorDimension === '3d');
                      }}
                      className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[#7F5225] hover:bg-[#FAF4ED]"
                    >
                      <Coffee className="h-4 w-4" />
                      Visit Canteen
                    </button>
                  )}
                </>
              )}

              <p className="px-2 pt-3 font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-400">
                Management &amp; Account
              </p>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleNavigateModule(
                    isHrmsLeadership ? 'HRMS Suite' : 'My HR Portal',
                    `/w/${store.company!.slug}/hrms`,
                  );
                }}
                className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 font-medium text-studio-emerald hover:bg-[#ECF6F0] text-left"
              >
                <Briefcase className="h-4 w-4" />
                {isHrmsLeadership ? 'HRMS Suite' : 'My HR Portal'}
              </button>
              {canAccessAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleNavigateModule('Admin Console', `/w/${store.company!.slug}/admin`);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 font-medium text-ink-900 hover:bg-paper-100 text-left"
                >
                  <Shield className="h-4 w-4" />
                  Admin Console
                </button>
              )}
              {canManageRooms && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setCreateRoomOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
                >
                  <Plus className="h-4 w-4 text-studio-emerald" />
                  Create New Room
                </button>
              )}
              {notifState !== 'unsupported' && (
                <button
                  type="button"
                  onClick={async () => {
                    if (notifState === 'granted') {
                      const nextPaused = !desktopAlertsPausedState;
                      setDesktopAlertsPausedState(nextPaused);
                      setDesktopAlertsPaused(nextPaused);
                      return;
                    }
                    const res = await requestDesktopNotifications();
                    setNotifState(res);
                    if (res === 'granted') {
                      setDesktopAlertsPausedState(false);
                      setDesktopAlertsPaused(false);
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
                >
                  <span className="flex items-center gap-2.5">
                    {notifState === 'granted' && !desktopAlertsPausedState ? (
                      <Bell className="h-4 w-4 text-studio-emerald" />
                    ) : (
                      <BellOff className="h-4 w-4 text-ink-500" />
                    )}
                    <span>
                      {notifState === 'granted'
                        ? desktopAlertsPausedState
                          ? 'Desktop Alerts (Paused)'
                          : 'Desktop Alerts (On)'
                        : 'Enable Desktop Alerts'}
                    </span>
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setAutoAwayEnabled((v) => !v)}
                className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
              >
                <span className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 text-ink-500" />
                  <span>Auto-Away (15m idle)</span>
                </span>
                <span className="font-mono text-[10px] text-ink-500">
                  {autoAwayEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openProfileModal();
                }}
                className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-ink-800 hover:bg-paper-100"
              >
                <Building2 className="h-4 w-4 text-ink-500" />
                Edit Profile &amp; 3D Avatar
              </button>
              <button
                type="button"
                onClick={startGuidedTour}
                className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-studio-emerald font-medium hover:bg-[#ECF6F0]"
              >
                <Compass className="h-4 w-4 shrink-0" />
                Take Guided Tour
              </button>

              {userCompanies.length > 1 && (
                <>
                  <p className="px-2 pt-3 font-mono text-[9.5px] uppercase tracking-[0.08em] text-ink-400">
                    Switch Workspace
                  </p>
                  {userCompanies.map((item) => {
                    const isCurrent = item.company.slug === store.company?.slug;
                    return (
                      <button
                        key={item.membershipId}
                        type="button"
                        disabled={isCurrent || Boolean(switchingSlug)}
                        onClick={() => void handleSwitchCompany(item.company.slug)}
                        className={cn(
                          'w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left',
                          isCurrent
                            ? 'bg-paper-100 font-semibold text-ink-900'
                            : 'text-ink-800 hover:bg-paper-100 disabled:opacity-50',
                        )}
                      >
                        <span className="truncate">
                          {item.company.name}
                          {switchingSlug === item.company.slug ? ' (Switching...)' : ''}
                        </span>
                        {isCurrent && <Check className="h-3.5 w-3.5 text-studio-emerald shrink-0" />}
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            <div className="p-3 border-t border-paper-200 safe-pb">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSignOutConfirmOpen(true);
                }}
                className="w-full flex items-center justify-center gap-2 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs font-medium text-studio-brick"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Attendance History & Regularization Modal */}
      {attendanceOpen && (
        <AttendanceModal
          open={attendanceOpen}
          today={attendanceToday}
          recent={attendanceRecent}
          settings={attendanceSettings}
          todayDate={attendanceTodayDate}
          onClose={() => setAttendanceOpen(false)}
          onClockIn={handleClockIn}
          onClockOut={handleClockOut}
          onRecordUpdated={upsertAttendanceRecordLocal}
        />
      )}

      {/* Live Incoming Room Invites (Tap on Shoulder) */}
      <InviteNotificationStack
        invites={incomingInvites}
        onJoin={(inv) => {
          setIncomingInvites((prev) => prev.filter((i) => i.inviteId !== inv.inviteId));
          void enterRoom(inv.roomId, floorDimension === '3d', true);
        }}
        onDismiss={(id) =>
          setIncomingInvites((prev) => prev.filter((i) => i.inviteId !== id))
        }
      />

      {/* Global Command Palette (Cmd+K / Ctrl+K) */}
      {commandPaletteOpen && (
        <CommandPaletteModal
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          rooms={store.rooms}
          directory={store.directory}
          presenceByMemberId={store.presenceByMemberId}
          selfMembershipId={store.membership.id}
          currentRoom={currentRoom}
          floorDimension={floorDimension}
          isMuted={store.isMuted}
          isClockedIn={Boolean(attendanceToday?.isClockedIn)}
          focusActive={Boolean(focusEndsAt && focusRemainingSeconds > 0)}
          canAccessAdmin={canAccessAdmin}
          isHrmsLeadership={isHrmsLeadership}
          onEnterRoom={(rid) => void enterRoom(rid, floorDimension === '3d')}
          onKnockRoom={(rid) => void sendKnock(rid)}
          onLocateRoom={(rid) => {
            setViewMode('floor');
            setZoneFilter('ALL');
            setHighlightedRoomId(rid);
            setTimeout(() => setHighlightedRoomId(null), 2600);
          }}
          onOpenDm={(peerId) => {
            setDmInitialPeerId(peerId);
            setDmOpen(true);
          }}
          onInviteMember={(memberId) => void handleSendInvite(memberId)}
          onToggleMute={() => void toggleMute()}
          onToggleDimension={() => setFloorDimension((d) => (d === '3d' ? '2d' : '3d'))}
          onClockInOut={() => {
            if (attendanceToday?.isClockedIn) void handleClockOut();
            else void handleClockIn();
          }}
          onStartFocus={handleStartFocus}
          onOpenStandup={() => setStandupOpen(true)}
          onOpenSchedule={() => setScheduleOpen(true)}
          onOpenNotices={() => setAnnouncementsOpen(true)}
          onOpenAttendance={() => setAttendanceOpen(true)}
          onNavigateHrms={() =>
            handleNavigateModule(
              isHrmsLeadership ? 'HRMS Suite' : 'My HR Portal',
              `/w/${store.company!.slug}/hrms`,
            )
          }
          onNavigateAdmin={() =>
            handleNavigateModule('Admin Console', `/w/${store.company!.slug}/admin`)
          }
        />
      )}

      {/* Real-Time Knock Alerts & Outgoing Wait Pill */}
      <KnockNotificationStack
        incomingKnocks={store.incomingKnocks}
        outgoingKnock={store.outgoingKnock}
        onRespond={(id, rid, dec) => void handleRespondKnock(id, rid, dec)}
        onCancelOutgoing={(id, rid) => void handleCancelKnock(id, rid)}
      />

      {/* Employee Directory Drawer */}
      {directoryOpen && (
        <EmployeeDirectoryDrawer
          open={directoryOpen}
          directory={store.directory}
          presenceByMemberId={store.presenceByMemberId}
          rooms={store.rooms}
          onClose={() => setDirectoryOpen(false)}
          onLocateRoom={(roomId) => {
            setViewMode('floor');
            setZoneFilter('ALL');
            setHighlightedRoomId(roomId);
            setTimeout(() => setHighlightedRoomId(null), 2600);
          }}
          onEnterRoom={(roomId) => void enterRoom(roomId)}
          onKnockRoom={(roomId) => void sendKnock(roomId)}
          selfMembershipId={store.membership.id}
          onInviteMember={(memberId) => void handleSendInvite(memberId)}
          onOpenDm={(peerId) => {
            setDmInitialPeerId(peerId);
            setDmOpen(true);
          }}
        />
      )}

      {/* 1:1 Direct Messages Drawer */}
      {dmOpen && (
        <DirectMessagesDrawer
          open={dmOpen}
          selfMembership={store.membership}
          directory={store.directory}
          presenceByMemberId={store.presenceByMemberId}
          initialPeerId={dmInitialPeerId}
          unreadByPeer={dmUnreadByPeer}
          incomingDm={incomingDm}
          onClose={() => setDmOpen(false)}
          onUnreadChange={setDmUnreadByPeer}
        />
      )}

      {/* Company Notice Board Modal */}
      {announcementsOpen && (
        <AnnouncementsModal
          open={announcementsOpen}
          announcements={announcements}
          canPost={canAccessAdmin}
          onClose={() => setAnnouncementsOpen(false)}
          onCreated={(item) =>
            setAnnouncements((prev) =>
              prev.some((a) => a.id === item.id) ? prev : [item, ...prev],
            )
          }
          onDeleted={(id) => setAnnouncements((prev) => prev.filter((a) => a.id !== id))}
        />
      )}

      {/* Daily Standup & Quick Tasks Modal */}
      {standupOpen && (
        <StandupTasksModal open={standupOpen} onClose={() => setStandupOpen(false)} />
      )}

      {/* Room Schedule & Google/Outlook Calendar Sync Modal */}
      {scheduleOpen && (
        <RoomScheduleModal
          open={scheduleOpen}
          rooms={store.rooms}
          bookings={bookings}
          selfMembershipId={store.membership.id}
          onClose={() => setScheduleOpen(false)}
          onRefresh={loadBookingsOnly}
        />
      )}

      {/* Profile Modal */}
      {profileOpen && (
        <ProfileModal
          open={profileOpen}
          membership={store.membership}
          rooms={store.rooms}
          onClose={() => setProfileOpen(false)}
          onSaved={(updatedMembership) => {
            if (updatedMembership) {
              useOfficeStore.getState().updateSelfMembership(updatedMembership);
            } else {
              void loadBootstrap();
            }
          }}
        />
      )}

      {/* Quick Create 3D Room with Custom Seat Count Modal */}
      {createRoomOpen && (
        <CreateRoomModal
          open={createRoomOpen}
          onClose={() => setCreateRoomOpen(false)}
          onCreated={(room) => {
            useOfficeStore.getState().upsertRoom({
              ...room,
              effectiveAccess: room.defaultAccess,
              baseAccess: room.defaultAccess,
              canApproveKnocks: room.defaultAccess === 'DIRECT_ENTRY',
            });
            store.pushToast({
              tone: 'success',
              title: `Created "${room.name}"`,
              description: `Added to your 3D office with ${room.seatCount} seats.`,
            });
          }}
        />
      )}

      {/* Interactive Guided Tour (Auto-runs once for first-time users, replayable anytime) */}
      <GuidedTourOverlay
        open={prefsHydrated && tourOpen}
        steps={officeTourSteps}
        tourLabel="Virtual Office Tour"
        onComplete={() => finishTour(true)}
        onSkip={() => finishTour(false)}
      />

      {/* First-Time Onboarding Quick-Start Checklist (hidden while Guided Tour is active) */}
      {prefsHydrated && !tourOpen && !onboardingDismissed && !profileOpen && !commandPaletteOpen && (
        <QuickStartChecklist
          hasJoinedRoom={Boolean(currentRoom || store.lastWorkRoomId)}
          hasClockedIn={Boolean(attendanceToday?.checkInAt)}
          hasVisitedProfile={profileVisited}
          suggestedRoomName={suggestedStarterRoom?.name}
          onJoinSuggestedRoom={
            suggestedStarterRoom
              ? () => void enterRoom(suggestedStarterRoom.id, true)
              : undefined
          }
          onClockIn={() => void handleClockIn()}
          onOpenProfile={openProfileModal}
          onStartTour={startGuidedTour}
          onDismiss={dismissOnboarding}
        />
      )}

      {/* Keyboard Shortcuts Guide (?) */}
      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Call-Safe Navigation Guard when switching to HRMS / Admin while in a voice room */}
      <ConfirmDialog
        open={Boolean(pendingNavLeave)}
        tone="warning"
        title={`You're currently in ${currentRoom?.name ?? 'a voice room'}`}
        description={`Opening ${pendingNavLeave?.label ?? 'this page'} in the current tab will disconnect your live room voice. You can open it in a new tab instead to stay connected.`}
        secondaryLabel="Open in New Tab (Keep Voice)"
        confirmLabel={`Leave Room & Open ${pendingNavLeave?.label ?? ''}`}
        onSecondary={() => {
          if (pendingNavLeave) {
            window.open(pendingNavLeave.href, '_blank', 'noopener,noreferrer');
          }
          setPendingNavLeave(null);
        }}
        onConfirm={() => {
          const target = pendingNavLeave;
          setPendingNavLeave(null);
          if (target) {
            prepareRouteLeave();
            router.push(target.href);
          }
        }}
        onCancel={() => setPendingNavLeave(null)}
      />

      {/* Sign Out Confirmation (prevents accidental logout) */}
      <ConfirmDialog
        open={signOutConfirmOpen}
        tone="danger"
        title="Sign out of your virtual office?"
        description={
          currentRoom
            ? `You will leave ${currentRoom.name} and end your live audio session.`
            : 'You can sign back in anytime with your work email and password.'
        }
        confirmLabel="Sign out"
        onConfirm={() => {
          setSignOutConfirmOpen(false);
          void handleLogout();
        }}
        onCancel={() => setSignOutConfirmOpen(false)}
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
