'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Box,
  Building2,
  Check,
  Coffee,
  Compass,
  DoorClosed,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  Mic,
  PenTool,
  Search,
  Shield,
  Sparkles,
  Trees,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  type AttendanceRecordDTO,
  type DirectMessageDTO,
  type EmployeeStatus,
  type EntryMode,
  type KnockRequestDTO,
  type PresenceStateDTO,
  type RoomMessageDTO,
  type RoomNoteActionItemDTO,
  type RoomNoteDTO,
  type RoomPollDTO,
  type WhiteboardStrokeDTO,
} from '@vo/shared';
import { BrandMark } from '@/components/landing/BrandMark';
import { GuidedTourOverlay, type TourStep } from '@/components/ui/GuidedTourOverlay';
import { AudioPresenceDock } from '@/components/office/AudioPresenceDock';
import { CommandPaletteModal } from '@/components/office/CommandPaletteModal';
import { DirectMessagesDrawer } from '@/components/office/DirectMessagesDrawer';
import { EmployeeDirectoryDrawer } from '@/components/office/EmployeeDirectoryDrawer';
import { KnockNotificationStack } from '@/components/office/KnockNotificationStack';
import { OfficeFloorPlan, type WingFilter } from '@/components/office/OfficeFloorPlan';
import { RoomInspectorPanel } from '@/components/office/RoomInspectorPanel';
import { RoomInteriorView } from '@/components/office/RoomInteriorView';
import { getRoomTheme } from '@/components/office/roomGeometry';
import { cn } from '@/lib/cn';
import {
  playDoorKnockSound,
  playDoorStepSound,
  playRoomChime,
  playSeatChangeSound,
  RoomAmbienceEngine,
} from '@/lib/soundEffects';
import {
  buildDemoDirectory,
  buildDemoRoomsForPersona,
  buildDemoSelfMembership,
  buildInitialDemoAttendance,
  buildInitialDemoDms,
  buildInitialDemoMessages,
  buildInitialDemoNotes,
  buildInitialDemoPolls,
  buildInitialDemoPresence,
  buildInitialDemoWhiteboardStrokes,
  DEMO_COMPANY,
  DEMO_COMPANY_ID,
  DEMO_SELF_ID,
  getContextualReplyForRoom,
  type DemoPersonaRole,
} from './demoData';

const OfficeFloor3D = dynamic(
  () => import('@/components/office3d/OfficeFloor3D').then((m) => m.OfficeFloor3D),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex-1 min-h-0 rounded-lg border-2 border-[#38332D] bg-[#24221F] flex items-center justify-center font-mono text-xs text-paper-300">
        Loading 3D Meridian Labs headquarters...
      </div>
    ),
  },
);

type MissionKey = 'dimension' | 'room' | 'knock' | 'board' | 'break' | 'rbac';

interface DemoToast {
  id: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

const DEMO_INPUT_DEVICES = [
  { deviceId: 'demo-mic-1', label: 'Studio Microphone (Simulated Opus)' },
  { deviceId: 'demo-mic-2', label: 'AirPods Pro Hands-Free (Simulated)' },
];

const DEMO_OUTPUT_DEVICES = [
  { deviceId: 'demo-spk-1', label: 'Default System Output' },
  { deviceId: 'demo-spk-2', label: 'Studio Headphones' },
];

export function DemoOfficeWorkspace({ initialTour }: { initialTour?: string | null }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const [persona, setPersona] = useState<DemoPersonaRole>('developer');
  const [floorDimension, setFloorDimension] = useState<'3d' | '2d'>(
    initialTour === 'knock' ? '2d' : '3d',
  );
  const [viewMode, setViewMode] = useState<'floor' | 'room'>(
    initialTour === 'whiteboard' || initialTour === 'break' ? 'room' : 'floor',
  );
  const [interiorInitialMode, setInteriorInitialMode] = useState<'3d' | '2d' | 'whiteboard'>(
    initialTour === 'whiteboard' ? 'whiteboard' : '3d',
  );
  const [zoneFilter, setZoneFilter] = useState<WingFilter>('ALL');
  const [highlightedRoomId, setHighlightedRoomId] = useState<string | null>(
    initialTour === 'knock' ? 'demo-room-ceo-cabin' : null,
  );

  // Rooms & directory derived from active RBAC persona
  const rooms = useMemo(() => buildDemoRoomsForPersona(persona), [persona]);
  const selfMembership = useMemo(() => buildDemoSelfMembership(persona), [persona]);
  const directory = useMemo(() => buildDemoDirectory(persona), [persona]);

  // Initial room from tour
  const startRoomId =
    initialTour === 'break' ? 'demo-room-veranda' : 'demo-room-developer-room';

  const [activeRoomId, setActiveRoomId] = useState<string | null>(startRoomId);
  const [activeEntryMode, setActiveEntryMode] = useState<EntryMode | null>('DIRECT');
  const [chatVisibleFrom, setChatVisibleFrom] = useState<string | null>(null);
  const [lastWorkRoomId, setLastWorkRoomId] = useState<string | null>('demo-room-developer-room');

  const [presenceByMemberId, setPresenceByMemberId] = useState<Record<string, PresenceStateDTO>>(
    () => {
      const base = buildInitialDemoPresence('developer', startRoomId);
      if (initialTour === 'break' && base[DEMO_SELF_ID]) {
        base[DEMO_SELF_ID] = {
          ...base[DEMO_SELF_ID],
          status: 'ON_BREAK',
          roomId: 'demo-room-veranda',
        };
      }
      return base;
    },
  );

  const [messagesByRoomId, setMessagesByRoomId] = useState<Record<string, RoomMessageDTO[]>>(() =>
    buildInitialDemoMessages(),
  );
  const [notesByRoomId, setNotesByRoomId] = useState<Record<string, RoomNoteDTO>>(() =>
    buildInitialDemoNotes(),
  );
  const [pollsByRoomId, setPollsByRoomId] = useState<Record<string, RoomPollDTO[]>>(() =>
    buildInitialDemoPolls(),
  );
  const [strokesByRoomId, setStrokesByRoomId] = useState<Record<string, WhiteboardStrokeDTO[]>>(
    () => buildInitialDemoWhiteboardStrokes(),
  );
  const [dmThreads, setDmThreads] = useState<Record<string, DirectMessageDTO[]>>(() =>
    buildInitialDemoDms(),
  );
  const [dmUnreadByPeer, setDmUnreadByPeer] = useState<Record<string, number>>({
    'demo-member-elena': 1,
  });
  const [incomingDm, setIncomingDm] = useState<DirectMessageDTO | null>(null);

  // Audio / Presence / Seating / Ambience
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [participantVolumes, setParticipantVolumes] = useState<Record<string, number>>({});
  const [seatOverridesByRoom, setSeatOverridesByRoom] = useState<
    Record<string, Record<string, string>>
  >({});
  const [ambienceEnabled, setAmbienceEnabled] = useState(false);
  const ambienceRef = useRef<RoomAmbienceEngine | null>(null);

  // Reactions & Hand Raise
  const [raisedHandsByMember, setRaisedHandsByMember] = useState<Record<string, boolean>>({});
  const [activeReactionsByMember, setActiveReactionsByMember] = useState<
    Record<string, { id: string; emoji: string }>
  >({});

  // Knocks
  const [incomingKnocks, setIncomingKnocks] = useState<KnockRequestDTO[]>([]);
  const [outgoingKnock, setOutgoingKnock] = useState<KnockRequestDTO | null>(null);
  const outgoingKnockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Attendance & Focus Timer
  const [attendanceToday, setAttendanceToday] = useState<AttendanceRecordDTO>(() =>
    buildInitialDemoAttendance(),
  );
  const [attendanceMinutes, setAttendanceMinutes] = useState(95);
  const [focusRemainingSeconds, setFocusRemainingSeconds] = useState(0);

  // Drawers & Panels
  const [desktopInspectorOpen, setDesktopInspectorOpen] = useState(true);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [dmOpen, setDmOpen] = useState(false);
  const [dmInitialPeerId, setDmInitialPeerId] = useState<string | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [showGuideBar, setShowGuideBar] = useState(true);
  const [tourOpen, setTourOpen] = useState(true);

  const demoTourSteps = useMemo<TourStep[]>(
    () => [
      {
        id: 'demo-welcome',
        target: '[data-tour="demo-floor"]',
        centerCard: true,
        badge: 'Interactive Demo Guide',
        title: 'Welcome to RemoteAtrium Virtual Office',
        description:
          'You are inside a live interactive sandbox of Meridian Labs — a real-time 3D & 2D virtual office with room-isolated audio, RBAC security, knocking, whiteboard, and built-in HRMS.',
        details: [
          'Walk into any open room to join its isolated voice channel (zero call recording).',
          'Click chairs to move seats, knock on private cabins, and chat or sketch live.',
          'Nothing here requires signup — click freely or press Skip anytime.',
        ],
        tip: 'Use Next / Back, arrow keys (← →), or press Esc anytime to skip.',
        icon: <Building2 className="h-4 w-4" />,
      },
      {
        id: 'demo-3d-2d-wings',
        target: '[data-tour="demo-views"]',
        badge: 'Spatial Floor Plan',
        title: '3D HQ, 2D Blueprint & Wing Filters',
        description:
          'Switch effortlessly between the interactive 3D architectural office and the lightweight 2D top-down floor plan, or focus on specific office wings.',
        details: [
          'In 3D HQ: drag to rotate, scroll to zoom, and click any room to walk in.',
          'Click your current room again to step inside its full interior & choose any seat.',
          'Filter wings across Executive Cabins, Work Bays, and Social spaces (Veranda & Canteen).',
        ],
        tip: 'In real workspaces, every room scales cleanly from 1 up to 100 seats in both 3D & 2D.',
        icon: <Box className="h-4 w-4" />,
      },
      {
        id: 'demo-rbac-roles',
        target: '[data-tour="demo-rbac"]',
        mobileTarget: '[data-tour="demo-header-brand"]',
        badge: 'Live RBAC Security',
        title: 'Switch Roles to Test Room Access (Dev ↔ CEO)',
        description:
          'Every room has role-based and per-employee access rules enforced on the backend: Open Entry, Knock Required, or Restricted.',
        details: [
          'As Dev: CEO & CTO Cabins show closed doors — you must knock to request entry.',
          'As CEO: Private executive cabins unlock directly and you can approve incoming knocks.',
          'Real workspaces support custom roles, room seat limits, and leadership standing entry when a room is full.',
        ],
        tip: 'Click "CEO" here after the tour to watch every lock icon update instantly.',
        icon: <Shield className="h-4 w-4" />,
      },
      {
        id: 'demo-door-knock',
        target: '[data-tour="demo-knock"]',
        mobileTarget: '[data-tour="demo-floor"]',
        badge: 'Private Cabin Etiquette',
        title: 'Polite Door Knocking & Temporary Passes',
        description:
          'Private cabins work like real office doors. Send a knock with a quick note, or click Simulate Knock to experience someone knocking on your door.',
        details: [
          'Accepting a knock grants a temporary single-session pass that expires when the guest leaves.',
          'Prior private cabin chat history stays hidden from temporary knock visitors.',
          'Knocks automatically pause while you are in Deep Focus Pomodoro mode.',
        ],
        icon: <BellRing className="h-4 w-4" />,
      },
      {
        id: 'demo-room-panel',
        target: '[data-tour="demo-inspector"]',
        mobileTarget: '[data-tour="demo-room-btn"]',
        badge: 'Room Collaboration',
        title: 'Room Chat, People, Notes, Polls & Guest Links',
        description:
          'Every room comes with its own private sidebar for text chat, live participant controls, shared meeting notes, quick polls, and external guest invites.',
        details: [
          'Chat stays strictly scoped to the room you are in (with reply threads & delete).',
          'People tab lets you adjust each coworker’s individual voice volume (plus Mute / Move Out controls for hosts).',
          'Click Guest to copy a zero-signup link so clients or candidates can join your room directly.',
        ],
        icon: <MessageSquare className="h-4 w-4" />,
      },
      {
        id: 'demo-tools-bar',
        target: '[data-tour="demo-tools"]',
        badge: 'Daily Teamwork',
        title: 'Whiteboard, Quick Search (⌘K), People & 1:1 DMs',
        description:
          'Everything your remote team needs to collaborate without tab-switching lives in the top bar.',
        details: [
          'Board: Sketch architecture or wireframes live on each room’s collaborative whiteboard (with Undo & PNG export).',
          'Search (⌘K): Jump to any room, knock on a cabin, or locate any coworker in seconds.',
          'People & DMs: Filter coworkers by live status, locate them on the floor, or send private 1:1 messages.',
        ],
        icon: <PenTool className="h-4 w-4" />,
      },
      {
        id: 'demo-audio-dock',
        target: '[data-tour="office-voice"]',
        mobileTarget: '[data-tour="office-shift"]',
        badge: 'Voice, Focus & Attendance',
        title: 'Live Voice Dock, Deep Focus & Break Tracking',
        description:
          'Your persistent bottom dock controls your microphone, status, focus timer, shift clock-in, and office breaks wherever you move.',
        details: [
          'Mute (M), Deafen (D), Push-to-Talk (hold Space), and live Mic Check with device switching.',
          'Step into Veranda or Canteen (or click Break) to automatically track office breaks.',
          'Real workspaces also include full HRMS: Attendance sheets, Leaves, Payroll, Assets, Org Chart & CSV exports.',
        ],
        icon: <Mic className="h-4 w-4" />,
      },
      {
        id: 'demo-ready',
        target: '[data-tour="demo-cta"]',
        mobileTarget: '[data-tour="demo-header-brand"]',
        badge: 'You Are Ready',
        title: 'Explore Freely or Launch Your Own Virtual Office',
        description:
          'Try the quick interactive buttons along the top bar to test 3D/2D switching, knocking, whiteboard, and breaks — then create your own company workspace when ready.',
        details: [
          'Full workspaces support up to 100 seats per room, custom company logo, Slack/Teams webhooks & audit logs.',
          'All voice rooms are strictly ephemeral with zero audio or video recording.',
        ],
        tip: 'Want to see this walkthrough again? Click the Guide button in the top header anytime.',
        icon: <Sparkles className="h-4 w-4" />,
      },
    ],
    [],
  );

  const [recentActivity, setRecentActivity] = useState<string | null>(
    'Live Sandbox · Click any room to enter, or knock on CEO / CTO Cabin',
  );
  const [toasts, setToasts] = useState<DemoToast[]>([]);

  // Feature Discovery Checklist
  const [completedMissions, setCompletedMissions] = useState<Record<MissionKey, boolean>>({
    dimension: false,
    room: initialTour === 'whiteboard' || initialTour === 'break',
    knock: false,
    board: initialTour === 'whiteboard',
    break: initialTour === 'break',
    rbac: false,
  });

  const markMission = useCallback((key: MissionKey) => {
    setCompletedMissions((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const pushToast = useCallback((toast: Omit<DemoToast, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Show contextual welcome toast for deep-linked tours
  useEffect(() => {
    if (initialTour === 'knock') {
      pushToast({
        tone: 'warning',
        title: 'Knock Demo Ready',
        description: 'Click CEO Cabin or CTO Cabin to knock—or hit "Simulate Knock" above.',
      });
    } else if (initialTour === 'whiteboard') {
      pushToast({
        tone: 'success',
        title: 'Live Room Whiteboard Open',
        description: 'Draw directly on the canvas, switch colors, or open Chat & Polls on the right.',
      });
    } else if (initialTour === 'break') {
      pushToast({
        tone: 'success',
        title: 'Veranda Break Mode Active',
        description: 'Status switched to On Break. Use the bottom dock to return to Dev Room in one click.',
      });
    }
  }, [initialTour, pushToast]);

  // Ambient live speakers simulation (subtle rotation so floor feels alive)
  useEffect(() => {
    const speakers = [
      'demo-member-rohan',
      'demo-member-elena',
      'demo-member-maya',
      'demo-member-sana',
      'demo-member-lucas',
    ];
    let tick = 0;
    const id = setInterval(() => {
      tick += 1;
      const activeA = speakers[tick % speakers.length]!;
      const activeB = speakers[(tick + 2) % speakers.length]!;
      setPresenceByMemberId((prev) => {
        const next: Record<string, PresenceStateDTO> = { ...prev };
        for (const sId of speakers) {
          const item = next[sId];
          if (!item) continue;
          next[sId] = {
            ...item,
            isSpeaking: !item.isMuted && (sId === activeA || sId === activeB),
          };
        }
        return next;
      });
    }, 3400);
    return () => clearInterval(id);
  }, []);

  // Focus timer countdown
  useEffect(() => {
    if (focusRemainingSeconds <= 0) return;
    const id = setInterval(() => {
      setFocusRemainingSeconds((prev) => {
        if (prev <= 1) {
          pushToast({
            tone: 'success',
            title: 'Focus block complete',
            description: 'Your 25-minute deep work session ended. Status restored to Working.',
          });
          setPresenceByMemberId((curr) => ({
            ...curr,
            [DEMO_SELF_ID]: { ...curr[DEMO_SELF_ID]!, status: 'WORKING' },
          }));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [focusRemainingSeconds, pushToast]);

  // Shift clock ticker (updates once per minute)
  useEffect(() => {
    if (!attendanceToday.isClockedIn) return;
    const id = setInterval(() => {
      setAttendanceMinutes((m) => m + 1);
    }, 60_000);
    return () => clearInterval(id);
  }, [attendanceToday.isClockedIn]);

  // Cmd+K shortcut for Command Palette
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Cleanup Web Audio ambience & knock timer on unmount
  useEffect(() => {
    return () => {
      ambienceRef.current?.stop();
      if (outgoingKnockTimerRef.current) clearTimeout(outgoingKnockTimerRef.current);
    };
  }, []);

  // Sync ambience preset with current room
  const currentRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? null,
    [rooms, activeRoomId],
  );
  const lastWorkRoom = useMemo(
    () => rooms.find((r) => r.id === lastWorkRoomId) ?? null,
    [rooms, lastWorkRoomId],
  );

  useEffect(() => {
    if (!ambienceEnabled || !currentRoom) {
      ambienceRef.current?.stop();
      return;
    }
    if (!ambienceRef.current) {
      ambienceRef.current = new RoomAmbienceEngine();
    }
    const theme = getRoomTheme(currentRoom);
    ambienceRef.current.start(theme.ambiencePreset);
  }, [ambienceEnabled, currentRoom]);

  // Derived room occupancy maps
  const occupantsByRoom = useMemo(() => {
    const map = new Map<string, PresenceStateDTO[]>();
    for (const p of Object.values(presenceByMemberId)) {
      if (!p.online || !p.roomId) continue;
      const list = map.get(p.roomId) ?? [];
      list.push(p);
      map.set(p.roomId, list);
    }
    return map;
  }, [presenceByMemberId]);

  const corridorMembers = useMemo(
    () => Object.values(presenceByMemberId).filter((p) => p.online && !p.roomId),
    [presenceByMemberId],
  );

  const selfPresence = presenceByMemberId[DEMO_SELF_ID]!;
  const currentRoomOccupants = useMemo(
    () => (activeRoomId ? (occupantsByRoom.get(activeRoomId) ?? []) : []),
    [activeRoomId, occupantsByRoom],
  );

  // Visible messages (respects Temporary Knock Guest chatVisibleFrom privacy seal!)
  const currentRoomMessages = useMemo(() => {
    if (!activeRoomId) return [];
    const all = messagesByRoomId[activeRoomId] ?? [];
    if (!chatVisibleFrom) return all;
    const cutoff = new Date(chatVisibleFrom).getTime();
    return all.filter((m) => new Date(m.createdAt).getTime() >= cutoff);
  }, [activeRoomId, messagesByRoomId, chatVisibleFrom]);

  const totalUnreadDms = Object.values(dmUnreadByPeer).reduce((sum, n) => sum + n, 0);

  // Switch RBAC Persona
  const handleSwitchPersona = useCallback(
    (nextPersona: DemoPersonaRole) => {
      if (nextPersona === persona) return;
      setPersona(nextPersona);
      markMission('rbac');
      const nextSelf = buildDemoSelfMembership(nextPersona);
      setPresenceByMemberId((prev) => ({
        ...prev,
        [DEMO_SELF_ID]: {
          ...prev[DEMO_SELF_ID]!,
          roleName: nextSelf.role?.name ?? 'Member',
          jobTitle: nextSelf.jobTitle,
          departmentName: nextSelf.department?.name ?? null,
          avatarConfig: nextSelf.user.avatarConfig ?? null,
        },
      }));
      pushToast({
        tone: 'neutral',
        title:
          nextPersona === 'ceo'
            ? 'Switched Role: CEO / Founder'
            : 'Switched Role: Developer',
        description:
          nextPersona === 'ceo'
            ? 'All cabins & HR Room now unlock for Direct Entry and Knock Approval.'
            : 'CEO/CTO Cabins require knocking; HR Room is now Restricted by RBAC.',
      });
      setRecentActivity(
        nextPersona === 'ceo'
          ? 'RBAC updated: Viewing floor as CEO / Founder (full cabin access)'
          : 'RBAC updated: Viewing floor as Developer (cabins require knock)',
      );
    },
    [persona, markMission, pushToast],
  );

  // Enter Room
  const enterRoomInternal = useCallback(
    (roomId: string, entryMode: EntryMode = 'DIRECT', openInterior = false) => {
      const target = rooms.find((r) => r.id === roomId);
      if (!target) return;

      const access = target.effectiveAccess ?? target.defaultAccess;
      if (entryMode === 'DIRECT' && access === 'RESTRICTED') {
        pushToast({
          tone: 'error',
          title: `${target.name} is Restricted`,
          description: 'Switch your Demo Role to CEO above to unlock restricted rooms.',
        });
        return;
      }

      if (entryMode === 'DIRECT' && access === 'KNOCK_REQUIRED') {
        pushToast({
          tone: 'warning',
          title: `Knock required for ${target.name}`,
          description: 'Use the Knock prompt on the room card to request entry.',
        });
        return;
      }

      try {
        playDoorStepSound(target.type);
      } catch {
        // ignore audio block
      }

      const isBreakRoom = target.type === 'VERANDA' || target.type === 'CANTEEN';
      const nextStatus: EmployeeStatus = target.autoStatusOnEnter ?? 'WORKING';
      const visibleFrom =
        entryMode === 'KNOCK_GUEST' && target.chatConfig.hideHistoryForKnockGuests
          ? new Date().toISOString()
          : null;

      setActiveRoomId(target.id);
      setActiveEntryMode(entryMode);
      setChatVisibleFrom(visibleFrom);
      if (!isBreakRoom) {
        setLastWorkRoomId(target.id);
      } else {
        markMission('break');
      }

      setPresenceByMemberId((prev) => ({
        ...prev,
        [DEMO_SELF_ID]: {
          ...prev[DEMO_SELF_ID]!,
          roomId: target.id,
          entryMode,
          status: nextStatus,
          joinedAt: new Date().toISOString(),
          lastWorkRoomId: isBreakRoom ? prev[DEMO_SELF_ID]!.lastWorkRoomId : target.id,
        },
      }));

      setAttendanceToday((prev) => ({
        ...prev,
        isOnBreak: isBreakRoom,
      }));

      if (openInterior) {
        setInteriorInitialMode('3d');
        setViewMode('room');
        markMission('room');
      }

      setRecentActivity(
        entryMode === 'KNOCK_GUEST'
          ? `Entered ${target.name} as Temporary Knock Guest (prior chat hidden)`
          : `Entered ${target.name} · Audio channel connected`,
      );
    },
    [rooms, pushToast, markMission],
  );

  const handleEnterRoom = useCallback(
    (roomId: string) => {
      const target = rooms.find((r) => r.id === roomId);
      if (!target) return;
      const access = target.effectiveAccess ?? target.defaultAccess;
      if (access === 'KNOCK_REQUIRED') {
        handleKnockRoom(roomId, 'Quick sync — mind if I step in?');
        return;
      }
      enterRoomInternal(roomId, 'DIRECT', false);
      markMission('room');
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rooms, enterRoomInternal, markMission],
  );

  const handleZoomIntoRoom = useCallback(
    (roomId: string) => {
      const target = rooms.find((r) => r.id === roomId);
      if (!target) return;
      if (activeRoomId === roomId) {
        setInteriorInitialMode('3d');
        setViewMode('room');
        markMission('room');
        return;
      }
      const access = target.effectiveAccess ?? target.defaultAccess;
      if (access === 'KNOCK_REQUIRED') {
        handleKnockRoom(roomId, 'May I step into your cabin for a moment?');
        return;
      }
      enterRoomInternal(roomId, 'DIRECT', true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeRoomId, rooms, enterRoomInternal, markMission],
  );

  // Knock on Private Cabin (with realistic auto-acceptance!)
  const handleKnockRoom = useCallback(
    (roomId: string, note: string) => {
      const target = rooms.find((r) => r.id === roomId);
      if (!target) return;
      const access = target.effectiveAccess ?? target.defaultAccess;
      if (access === 'RESTRICTED') {
        pushToast({
          tone: 'error',
          title: `${target.name} is Restricted`,
          description: 'Switch your Demo Role to CEO above to bypass restricted access.',
        });
        return;
      }
      if (access === 'DIRECT_ENTRY') {
        enterRoomInternal(roomId, 'DIRECT', false);
        return;
      }

      if (outgoingKnockTimerRef.current) {
        clearTimeout(outgoingKnockTimerRef.current);
      }

      try {
        playDoorKnockSound();
      } catch {
        // ignore
      }

      markMission('knock');

      const knock: KnockRequestDTO = {
        knockId: `knock-${Date.now()}`,
        companyId: DEMO_COMPANY_ID,
        roomId: target.id,
        roomName: target.name,
        knockerMembershipId: DEMO_SELF_ID,
        knockerName: selfMembership.user.fullName,
        knockerAvatarUrl: null,
        knockerRoleName: selfMembership.role?.name ?? 'Developer',
        knockerJobTitle: selfMembership.jobTitle,
        note: note.trim() || 'Quick question — have 2 minutes?',
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 45_000).toISOString(),
      };

      setOutgoingKnock(knock);
      setRecentActivity(`Knocking on ${target.name}... waiting for host approval`);

      const occupants = occupantsByRoom.get(target.id) ?? [];
      const host = occupants[0];
      const hostName = host?.fullName ?? 'Room Host';

      outgoingKnockTimerRef.current = setTimeout(() => {
        setOutgoingKnock(null);
        try {
          playRoomChime('accept');
        } catch {
          // ignore
        }
        enterRoomInternal(target.id, 'KNOCK_GUEST', false);
        pushToast({
          tone: 'success',
          title: `${hostName} let you into ${target.name}`,
          description: 'Temporary Knock Guest mode active — prior private cabin messages stay hidden.',
        });

        // Host drops a welcoming message after you enter
        const welcomeMsg: RoomMessageDTO = {
          id: `msg-welcome-${Date.now()}`,
          companyId: DEMO_COMPANY_ID,
          roomId: target.id,
          senderMembershipId: host?.membershipId ?? 'demo-member-aarav',
          senderSnapshot: {
            fullName: hostName,
            avatarUrl: null,
            roleName: host?.roleName ?? 'Executive',
          },
          type: 'TEXT',
          content: `Come on in! Got your knock note ("${knock.note}"). Notice how prior cabin messages are hidden for guest privacy.`,
          replyToMessageId: null,
          replyPreview: null,
          mentions: [],
          reactions: [],
          editedAt: null,
          deletedAt: null,
          createdAt: new Date(Date.now() + 100).toISOString(),
        };
        setMessagesByRoomId((prev) => ({
          ...prev,
          [target.id]: [...(prev[target.id] ?? []), welcomeMsg],
        }));
      }, 2000);
    },
    [rooms, selfMembership, occupantsByRoom, enterRoomInternal, markMission, pushToast],
  );

  const handleCancelKnock = useCallback(() => {
    if (outgoingKnockTimerRef.current) {
      clearTimeout(outgoingKnockTimerRef.current);
      outgoingKnockTimerRef.current = null;
    }
    setOutgoingKnock(null);
    setRecentActivity('Cancelled door knock');
  }, []);

  // Simulate an Incoming Knock at the user's current room!
  const handleSimulateIncomingKnock = useCallback(() => {
    const room = currentRoom ?? rooms.find((r) => r.slug === 'developer-room')!;
    if (!activeRoomId) {
      enterRoomInternal(room.id, 'DIRECT', false);
    }

    try {
      playDoorKnockSound();
    } catch {
      // ignore
    }
    markMission('knock');

    const incoming: KnockRequestDTO = {
      knockId: `in-knock-${Date.now()}`,
      companyId: DEMO_COMPANY_ID,
      roomId: room.id,
      roomName: room.name,
      knockerMembershipId: 'demo-member-sana',
      knockerName: 'Sana Kapoor',
      knockerAvatarUrl: null,
      knockerRoleName: 'Designer',
      knockerJobTitle: 'Head of Product Design',
      note: 'Mind if I hop in for 2 mins to review the floor plan icon spacing?',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 45_000).toISOString(),
    };

    setIncomingKnocks((prev) => [...prev.filter((k) => k.knockerMembershipId !== incoming.knockerMembershipId), incoming]);
    setRecentActivity(`Sana Kapoor is knocking at ${room.name}`);
  }, [currentRoom, rooms, activeRoomId, enterRoomInternal, markMission]);

  const handleRespondIncomingKnock = useCallback(
    (knockId: string, roomId: string, decision: 'ACCEPT' | 'REJECT') => {
      const knock = incomingKnocks.find((k) => k.knockId === knockId);
      setIncomingKnocks((prev) => prev.filter((k) => k.knockId !== knockId));
      if (!knock) return;

      if (decision === 'ACCEPT') {
        try {
          playRoomChime('accept');
        } catch {
          // ignore
        }
        setPresenceByMemberId((prev) => {
          const knocker = prev[knock.knockerMembershipId];
          if (!knocker) return prev;
          return {
            ...prev,
            [knock.knockerMembershipId]: {
              ...knocker,
              roomId,
              entryMode: 'KNOCK_GUEST',
            },
          };
        });
        pushToast({
          tone: 'success',
          title: `Let ${knock.knockerName} into ${knock.roomName}`,
          description: 'They joined your room audio channel as a temporary knock guest.',
        });
        setRecentActivity(`${knock.knockerName} stepped into ${knock.roomName}`);
      } else {
        pushToast({
          tone: 'neutral',
          title: `Declined knock from ${knock.knockerName}`,
          description: '30-second knock cooldown applied cleanly.',
        });
        setRecentActivity(`Declined knock from ${knock.knockerName}`);
      }
    },
    [incomingKnocks, pushToast],
  );

  // Leave Room to Hallway
  const handleLeaveRoom = useCallback(() => {
    setActiveRoomId(null);
    setActiveEntryMode(null);
    setChatVisibleFrom(null);
    setViewMode('floor');
    setPresenceByMemberId((prev) => ({
      ...prev,
      [DEMO_SELF_ID]: {
        ...prev[DEMO_SELF_ID]!,
        roomId: null,
        entryMode: null,
        status: 'AVAILABLE',
      },
    }));
    setRecentActivity('Stepped out into the main office hallway');
  }, []);

  // Room Chat Send + Contextual Teammate Reply
  const handleSendRoomMessage = useCallback(
    async (content: string, replyToMessageId?: string | null) => {
      if (!activeRoomId) return;
      const room = rooms.find((r) => r.id === activeRoomId);
      const replySource = replyToMessageId
        ? (messagesByRoomId[activeRoomId] ?? []).find((m) => m.id === replyToMessageId)
        : null;

      const msg: RoomMessageDTO = {
        id: `demo-msg-${Date.now()}`,
        companyId: DEMO_COMPANY_ID,
        roomId: activeRoomId,
        senderMembershipId: DEMO_SELF_ID,
        senderSnapshot: {
          fullName: selfMembership.user.fullName,
          avatarUrl: null,
          roleName: selfMembership.role?.name ?? 'Developer',
        },
        type: 'TEXT',
        content,
        replyToMessageId: replyToMessageId ?? null,
        replyPreview: replySource
          ? { senderName: replySource.senderSnapshot.fullName, content: replySource.content }
          : null,
        mentions: [],
        reactions: [],
        editedAt: null,
        deletedAt: null,
        createdAt: new Date().toISOString(),
      };

      setMessagesByRoomId((prev) => ({
        ...prev,
        [activeRoomId]: [...(prev[activeRoomId] ?? []), msg],
      }));

      // Contextual simulated reply if colleagues are in this room
      if (room && (occupantsByRoom.get(activeRoomId)?.length ?? 0) > 1) {
        const replyData = getContextualReplyForRoom(room.slug);
        setTimeout(() => {
          const botMsg: RoomMessageDTO = {
            id: `demo-reply-${Date.now()}`,
            companyId: DEMO_COMPANY_ID,
            roomId: activeRoomId,
            senderMembershipId: replyData.senderId,
            senderSnapshot: {
              fullName: replyData.senderName,
              avatarUrl: null,
              roleName: replyData.roleName,
            },
            type: 'TEXT',
            content: replyData.reply,
            replyToMessageId: msg.id,
            replyPreview: { senderName: selfMembership.user.fullName, content: msg.content },
            mentions: [],
            reactions: [],
            editedAt: null,
            deletedAt: null,
            createdAt: new Date().toISOString(),
          };
          setMessagesByRoomId((prev) => ({
            ...prev,
            [activeRoomId]: [...(prev[activeRoomId] ?? []), botMsg],
          }));
        }, 950);
      }
    },
    [activeRoomId, rooms, messagesByRoomId, selfMembership, occupantsByRoom],
  );

  const handleDeleteRoomMessage = useCallback(
    (messageId: string) => {
      if (!activeRoomId) return;
      setMessagesByRoomId((prev) => ({
        ...prev,
        [activeRoomId]: (prev[activeRoomId] ?? []).filter((m) => m.id !== messageId),
      }));
    },
    [activeRoomId],
  );

  // Room Notes & Polls & Whiteboard Demo Persistence
  const handleDemoNoteSave = useCallback(
    (roomId: string, content: string, actionItems: RoomNoteActionItemDTO[]) => {
      setNotesByRoomId((prev) => ({
        ...prev,
        [roomId]: {
          id: prev[roomId]?.id ?? `note-${roomId}`,
          companyId: DEMO_COMPANY_ID,
          roomId,
          content,
          actionItems,
          updatedByName: selfMembership.user.fullName,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [selfMembership.user.fullName],
  );

  const handleDemoPollsChange = useCallback((roomId: string, nextPolls: RoomPollDTO[]) => {
    setPollsByRoomId((prev) => ({ ...prev, [roomId]: nextPolls }));
  }, []);

  const handleDemoStrokeAdded = useCallback(
    (roomId: string, stroke: WhiteboardStrokeDTO) => {
      markMission('board');
      setStrokesByRoomId((prev) => ({
        ...prev,
        [roomId]: [...(prev[roomId] ?? []), stroke],
      }));
    },
    [markMission],
  );

  const handleDemoWhiteboardCleared = useCallback((roomId: string) => {
    setStrokesByRoomId((prev) => ({ ...prev, [roomId]: [] }));
  }, []);

  // Direct Messages Demo Send + Auto Reply
  const handleDemoSendDm = useCallback(
    (peerId: string, content: string) => {
      const msg: DirectMessageDTO = {
        id: `demo-dm-out-${Date.now()}`,
        companyId: DEMO_COMPANY_ID,
        pairKey: `demo-${peerId}`,
        senderMembershipId: DEMO_SELF_ID,
        recipientMembershipId: peerId,
        senderName: selfMembership.user.fullName,
        senderAvatarUrl: null,
        content,
        readAt: null,
        deletedAt: null,
        createdAt: new Date().toISOString(),
      };
      setDmThreads((prev) => ({
        ...prev,
        [peerId]: [...(prev[peerId] ?? []), msg],
      }));

      const peer = directory.find((d) => d.id === peerId);
      if (peer) {
        setTimeout(() => {
          const reply: DirectMessageDTO = {
            id: `demo-dm-in-${Date.now()}`,
            companyId: DEMO_COMPANY_ID,
            pairKey: `demo-${peerId}`,
            senderMembershipId: peer.id,
            recipientMembershipId: DEMO_SELF_ID,
            senderName: peer.user.fullName,
            senderAvatarUrl: null,
            content: `Got it! Let's hop into ${peer.department?.name ?? 'Common'} room whenever you're ready to chat on mic.`,
            readAt: null,
            deletedAt: null,
            createdAt: new Date().toISOString(),
          };
          setDmThreads((prev) => ({
            ...prev,
            [peerId]: [...(prev[peerId] ?? []), reply],
          }));
          setIncomingDm(reply);
        }, 900);
      }
    },
    [selfMembership.user.fullName, directory],
  );

  // Seat change inside room
  const handleSelectSeat = useCallback(
    (seatId: string) => {
      if (!activeRoomId) return;
      try {
        playSeatChangeSound();
      } catch {
        // ignore
      }
      setSeatOverridesByRoom((prev) => ({
        ...prev,
        [activeRoomId]: {
          ...(prev[activeRoomId] ?? {}),
          [DEMO_SELF_ID]: seatId,
        },
      }));
      setRecentActivity(`Moved to chair ${seatId.toUpperCase()}`);
    },
    [activeRoomId],
  );

  // Reactions & Hand Raise
  const handleSendReaction = useCallback(
    (emoji: string, raisedHand?: boolean) => {
      if (typeof raisedHand === 'boolean') {
        setRaisedHandsByMember((prev) => ({ ...prev, [DEMO_SELF_ID]: raisedHand }));
      }
      if (emoji) {
        const rid = `react-${Date.now()}`;
        setActiveReactionsByMember((prev) => ({ ...prev, [DEMO_SELF_ID]: { id: rid, emoji } }));
        setTimeout(() => {
          setActiveReactionsByMember((prev) => {
            if (prev[DEMO_SELF_ID]?.id !== rid) return prev;
            const next = { ...prev };
            delete next[DEMO_SELF_ID];
            return next;
          });
        }, 3200);
      }
    },
    [],
  );

  // Break controls
  const handleStartBreak = useCallback(
    async (label: string) => {
      const targetId = label.toLowerCase().includes('tea') || label.toLowerCase().includes('lunch')
        ? 'demo-room-canteen'
        : 'demo-room-veranda';
      enterRoomInternal(targetId, 'DIRECT', false);
      markMission('break');
      setAttendanceToday((prev) => ({ ...prev, isOnBreak: true }));
      pushToast({
        tone: 'success',
        title: `${label} started`,
        description: 'Stepped into the social wing. Click "Return to Dev Room" anytime.',
      });
      return { ok: true };
    },
    [enterRoomInternal, markMission, pushToast],
  );

  const handleEndBreak = useCallback(async () => {
    setAttendanceToday((prev) => ({ ...prev, isOnBreak: false }));
    enterRoomInternal(lastWorkRoomId ?? 'demo-room-developer-room', 'DIRECT', false);
    pushToast({
      tone: 'success',
      title: 'Welcome back from break',
      description: 'Returned you to your last work bay.',
    });
    return { ok: true };
  }, [enterRoomInternal, lastWorkRoomId, pushToast]);

  const handleStatusChange = useCallback((status: EmployeeStatus) => {
    setPresenceByMemberId((prev) => ({
      ...prev,
      [DEMO_SELF_ID]: { ...prev[DEMO_SELF_ID]!, status, manualStatus: true },
    }));
  }, []);

  const handleStartFocus = useCallback(
    (minutes: number) => {
      setFocusRemainingSeconds(minutes * 60);
      setIsMuted(true);
      setPresenceByMemberId((prev) => ({
        ...prev,
        [DEMO_SELF_ID]: { ...prev[DEMO_SELF_ID]!, status: 'BUSY', isMuted: true },
      }));
      pushToast({
        tone: 'success',
        title: `${minutes}m Focus Timer started`,
        description: 'Mic auto-muted and status set to Busy for deep work.',
      });
    },
    [pushToast],
  );

  const handleStopFocus = useCallback(() => {
    setFocusRemainingSeconds(0);
    setPresenceByMemberId((prev) => ({
      ...prev,
      [DEMO_SELF_ID]: { ...prev[DEMO_SELF_ID]!, status: 'WORKING' },
    }));
  }, []);

  const toggleDimension = useCallback(
    (next: '3d' | '2d') => {
      setFloorDimension(next);
      setViewMode('floor');
      markMission('dimension');
    },
    [markMission],
  );

  const openWhiteboardNow = useCallback(() => {
    const targetRoomId = activeRoomId ?? 'demo-room-developer-room';
    if (!activeRoomId) {
      enterRoomInternal(targetRoomId, 'DIRECT', false);
    }
    setInteriorInitialMode('whiteboard');
    setViewMode('room');
    markMission('board');
    markMission('room');
  }, [activeRoomId, enterRoomInternal, markMission]);

  const completedCount = Object.values(completedMissions).filter(Boolean).length;
  const totalMissions = Object.keys(completedMissions).length;

  if (!mounted) {
    return (
      <div className="h-[100dvh] w-full flex flex-col items-center justify-center bg-paper-100 text-ink-900">
        <div className="flex items-center gap-3">
          <BrandMark className="h-8 w-8" />
          <div>
            <h1 className="text-sm font-semibold tracking-[-0.02em]">RemoteAtrium virtual office demo</h1>
            <p className="mt-1 max-w-xs text-xs text-ink-500">
              Explore the Meridian Labs floor plan, knock on a cabin door, and try the shared whiteboard.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-paper-100 text-ink-900 overflow-hidden">
      {/* ==================================================================== */}
      {/* ARCHITECTURAL DEMO SANDBOX GUIDE BAR (Dark Stone Top Strip)          */}
      {/* ==================================================================== */}
      {showGuideBar && (
        <div className="shrink-0 bg-ink-950 text-paper-50 border-b border-ink-800 px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-paper-300 hover:text-paper-50 transition-colors shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden xs:inline">Home</span>
            </Link>
            <span className="h-3.5 w-px bg-paper-50/15" />
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.09em] text-[#D8C5A8] shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-studio-brick animate-pulse" />
              INTERACTIVE DEMO
            </span>
            <span className="hidden md:inline font-mono text-[10px] text-paper-400">
              {completedCount}/{totalMissions} explored
            </span>
          </div>

          {/* Interactive Feature Tour Pills */}
          <div className="hidden xl:flex items-center gap-1.5">
            {(
              [
                {
                  key: 'dimension' as MissionKey,
                  label: '3D ↔ 2D',
                  action: () => toggleDimension(floorDimension === '3d' ? '2d' : '3d'),
                },
                {
                  key: 'room' as MissionKey,
                  label: 'Room Interior',
                  action: () => handleZoomIntoRoom(activeRoomId ?? 'demo-room-developer-room'),
                },
                {
                  key: 'knock' as MissionKey,
                  label: 'Knock CEO Cabin',
                  action: () => {
                    if (persona === 'ceo') {
                      handleSimulateIncomingKnock();
                    } else {
                      handleKnockRoom('demo-room-ceo-cabin', 'Quick sync on Q4 roadmap?');
                    }
                  },
                },
                {
                  key: 'board' as MissionKey,
                  label: 'Whiteboard',
                  action: openWhiteboardNow,
                },
                {
                  key: 'break' as MissionKey,
                  label: 'Veranda Break',
                  action: () => enterRoomInternal('demo-room-veranda', 'DIRECT', false),
                },
                {
                  key: 'rbac' as MissionKey,
                  label: 'Switch Role',
                  action: () => handleSwitchPersona(persona === 'developer' ? 'ceo' : 'developer'),
                },
              ] as const
            ).map((m) => {
              const done = completedMissions[m.key];
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={m.action}
                  className={cn(
                    'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] font-medium border transition-colors',
                    done
                      ? 'border-[#1E6E46]/60 bg-[#1E6E46]/20 text-[#86DFB0]'
                      : 'border-paper-50/15 bg-paper-50/5 text-paper-200 hover:bg-paper-50/15',
                  )}
                >
                  {done && <Check className="h-3 w-3" />}
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Right Sandbox Controls: Simulate Incoming Knock + RBAC Role Switcher + Sign Up */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-tour="demo-knock"
              onClick={handleSimulateIncomingKnock}
              title="Trigger an incoming door knock from a colleague so you can Accept or Decline"
              className="inline-flex items-center gap-1 rounded border border-[#D8C5A8]/40 bg-[#25211B] px-2 py-1 text-[10.5px] font-medium text-[#EBC07D] hover:bg-[#312B22] transition-colors"
            >
              <BellRing className="h-3 w-3" />
              <span className="hidden sm:inline">Simulate Knock</span>
              <span className="sm:hidden">Knock</span>
            </button>

            <div
              data-tour="demo-rbac"
              className="inline-flex items-center rounded border border-paper-50/15 bg-[#1D1B18] p-0.5"
              title="Switch RBAC role to see room permissions update in real time"
            >
              <button
                type="button"
                onClick={() => handleSwitchPersona('developer')}
                className={cn(
                  'rounded px-2 py-0.5 font-mono text-[10px] transition-colors',
                  persona === 'developer'
                    ? 'bg-paper-50 text-ink-950 font-semibold'
                    : 'text-paper-400 hover:text-paper-100',
                )}
              >
                Dev
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPersona('ceo')}
                className={cn(
                  'rounded px-2 py-0.5 font-mono text-[10px] transition-colors',
                  persona === 'ceo'
                    ? 'bg-paper-50 text-ink-950 font-semibold'
                    : 'text-paper-400 hover:text-paper-100',
                )}
              >
                CEO
              </button>
            </div>

            <Link
              href="/register"
              data-tour="demo-cta"
              className="hidden sm:inline-flex items-center gap-1 rounded bg-paper-50 px-2.5 py-1 text-[10.5px] font-semibold text-ink-950 hover:bg-paper-200 transition-colors"
            >
              Create real office
              <ArrowRight className="h-3 w-3" />
            </Link>

            <button
              type="button"
              onClick={() => setShowGuideBar(false)}
              title="Hide sandbox banner"
              className="rounded p-1 text-paper-400 hover:text-paper-50 hover:bg-paper-50/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* VIRTUAL OFFICE WORKSPACE HEADER BAR                                  */}
      {/* ==================================================================== */}
      <header className="shrink-0 min-h-[52px] py-2 border-b border-paper-300 bg-paper-50 px-3 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link href="/" data-tour="demo-header-brand" className="flex items-center gap-2 min-w-0">
            <BrandMark className="h-7 w-7" />
            <div className="min-w-0 leading-tight">
              <h1 className="text-[13px] font-semibold tracking-[-0.02em] text-ink-900 truncate">
                <span className="sr-only">RemoteAtrium virtual office demo · </span>
                {DEMO_COMPANY.name}
              </h1>
              <p className="font-mono text-[9.5px] text-ink-400 truncate">
                {Object.values(presenceByMemberId).filter((p) => p.online).length} ONLINE ·{' '}
                {persona === 'ceo' ? 'CEO ACCESS' : 'DEVELOPER RBAC'}
              </p>
            </div>
          </Link>

          <div className="hidden md:block h-5 w-px bg-paper-300" />

          {/* 3D / 2D Floor Switcher + Wing Filter */}
          <div data-tour="demo-views" className="flex items-center gap-1.5">
            <div className="inline-flex items-center rounded-md border border-paper-300 bg-paper-100 p-0.5">
              <button
                type="button"
                onClick={() => toggleDimension('3d')}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors',
                  viewMode === 'floor' && floorDimension === '3d'
                    ? 'bg-ink-900 text-paper-50'
                    : 'text-ink-500 hover:text-ink-900',
                )}
              >
                <Box className="h-3 w-3" />
                <span>3D HQ</span>
              </button>
              <button
                type="button"
                onClick={() => toggleDimension('2d')}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors',
                  viewMode === 'floor' && floorDimension === '2d'
                    ? 'bg-ink-900 text-paper-50'
                    : 'text-ink-500 hover:text-ink-900',
                )}
              >
                <LayoutGrid className="h-3 w-3" />
                <span>2D Plan</span>
              </button>
            </div>

            {viewMode === 'floor' && (
              <div className="hidden lg:inline-flex items-center gap-0.5 rounded-md border border-paper-300 bg-white p-0.5 text-[11px]">
                {(
                  [
                    { key: 'ALL', label: 'All Wings' },
                    { key: 'EXECUTIVE', label: 'Exec' },
                    { key: 'WORKSPACE', label: 'Bays' },
                    { key: 'SOCIAL', label: 'Social' },
                  ] as const
                ).map((w) => (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => setZoneFilter(w.key)}
                    className={cn(
                      'rounded px-2 py-1 font-medium transition-colors',
                      zoneFilter === w.key
                        ? 'bg-paper-200 text-ink-900'
                        : 'text-ink-500 hover:text-ink-900',
                    )}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Workspace Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowGuideBar(true);
              setTourOpen(true);
            }}
            title="Replay interactive guided tutorial"
            className="inline-flex items-center gap-1 rounded-md border border-[#C1DFCE] bg-[#ECF6F0] px-2 sm:px-2.5 py-1.5 text-xs font-medium text-studio-emerald hover:bg-[#DCF0E4] transition-colors"
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Guide</span>
          </button>

          <div data-tour="demo-tools" className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openWhiteboardNow}
              title="Open room whiteboard"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 transition-colors"
            >
              <PenTool className="h-3.5 w-3.5" />
              <span>Board</span>
            </button>

            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              title="Quick Jump & Actions (⌘K)"
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 transition-colors"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline font-mono text-[10px] text-ink-400">⌘K</span>
            </button>

            <button
              type="button"
              onClick={() => setDirectoryOpen(true)}
              title="Employee Directory"
              className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 transition-colors"
            >
              <Users className="h-3.5 w-3.5" />
              <span className="hidden md:inline">People</span>
            </button>

            <button
              type="button"
              onClick={() => setDmOpen(true)}
              title="Direct Messages"
              className="relative inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-white px-2.5 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span className="hidden md:inline">DMs</span>
              {totalUnreadDms > 0 && (
                <span className="h-4 min-w-[16px] rounded-full bg-studio-brick px-1 text-[9.5px] font-semibold text-paper-50 flex items-center justify-center">
                  {totalUnreadDms}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            data-tour="demo-room-btn"
            onClick={() => {
              if (window.innerWidth >= 1024) {
                setDesktopInspectorOpen((v) => !v);
              } else {
                setMobileInspectorOpen((v) => !v);
              }
            }}
            title="Toggle Room Chat, Notes & Polls Panel"
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
              desktopInspectorOpen
                ? 'border-ink-900 bg-ink-900 text-paper-50'
                : 'border-paper-300 bg-white text-ink-700 hover:bg-paper-200',
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Room</span>
          </button>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* MAIN SPATIAL WORKSPACE + ROOM INSPECTOR SPLIT                        */}
      {/* ==================================================================== */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Left/Center: Floor Plan (3D or 2D) or Zoomed Room Interior */}
        <main
          data-tour="demo-floor"
          className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-2 sm:p-3 lg:p-4"
        >
          {viewMode === 'room' && currentRoom ? (
            <RoomInteriorView
              room={currentRoom}
              allRooms={rooms}
              occupantsByRoom={occupantsByRoom}
              occupants={currentRoomOccupants}
              selfMembershipId={DEMO_SELF_ID}
              incomingKnocks={incomingKnocks}
              seatOverrides={seatOverridesByRoom[currentRoom.id] ?? {}}
              participantVolumes={participantVolumes}
              ambienceEnabled={ambienceEnabled}
              onToggleAmbience={() => setAmbienceEnabled((v) => !v)}
              onSelectSeat={handleSelectSeat}
              onVolumeChange={(id, vol) =>
                setParticipantVolumes((prev) => ({ ...prev, [id]: vol }))
              }
              onRespondKnock={handleRespondIncomingKnock}
              onBackToFloor={() => setViewMode('floor')}
              onSwitchRoom={(rid) => enterRoomInternal(rid, 'DIRECT', true)}
              raisedHandsByMember={raisedHandsByMember}
              activeReactionsByMember={activeReactionsByMember}
              onSendReaction={handleSendReaction}
              demoMode
              initialVisualMode={interiorInitialMode}
              initialDemoStrokes={strokesByRoomId[currentRoom.id]}
              onDemoStrokeAdded={handleDemoStrokeAdded}
              onDemoWhiteboardCleared={handleDemoWhiteboardCleared}
              onVisualModeChange={(m) => {
                if (m === 'whiteboard') markMission('board');
              }}
            />
          ) : floorDimension === '3d' ? (
            <div className="flex-1 min-h-0 flex flex-col">
              <OfficeFloor3D
                companyName={DEMO_COMPANY.name}
                rooms={rooms}
                occupantsByRoom={occupantsByRoom}
                corridorMembers={corridorMembers}
                selfMembershipId={DEMO_SELF_ID}
                activeRoomId={activeRoomId}
                outgoingKnock={outgoingKnock}
                incomingKnocks={incomingKnocks}
                highlightedRoomId={highlightedRoomId}
                zoneFilter={zoneFilter}
                seatOverridesByRoom={seatOverridesByRoom}
                recentActivity={recentActivity}
                isVisible
                onEnterRoom={handleEnterRoom}
                onZoomIntoRoom={handleZoomIntoRoom}
                onKnockRoom={handleKnockRoom}
                onCancelKnock={handleCancelKnock}
              />
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <OfficeFloorPlan
                companyName={DEMO_COMPANY.name}
                rooms={rooms}
                occupantsByRoom={occupantsByRoom}
                corridorMembers={corridorMembers}
                selfMembershipId={DEMO_SELF_ID}
                activeRoomId={activeRoomId}
                outgoingKnock={outgoingKnock}
                incomingKnocks={incomingKnocks}
                highlightedRoomId={highlightedRoomId}
                zoneFilter={zoneFilter}
                seatOverridesByRoom={seatOverridesByRoom}
                recentActivity={recentActivity}
                onEnterRoom={handleEnterRoom}
                onZoomIntoRoom={handleZoomIntoRoom}
                onKnockRoom={handleKnockRoom}
                onCancelKnock={handleCancelKnock}
              />
            </div>
          )}
        </main>

        {/* Right Panel: Room Chat, People Volumes, Notes, Polls, Guest Link */}
        {desktopInspectorOpen && (
          <div data-tour="demo-inspector" className="hidden lg:flex h-full shrink-0">
            <RoomInspectorPanel
              room={currentRoom}
              occupants={currentRoomOccupants}
              messages={currentRoomMessages}
              selfMembershipId={DEMO_SELF_ID}
              entryMode={activeEntryMode}
              chatVisibleFrom={chatVisibleFrom}
              audioMode="livekit"
              participantVolumes={participantVolumes}
              onVolumeChange={(id, vol) =>
                setParticipantVolumes((prev) => ({ ...prev, [id]: vol }))
              }
              onSendMessage={handleSendRoomMessage}
              onDeleteMessage={handleDeleteRoomMessage}
              onLoadOlderMessages={async () => false}
              onCloseDesktop={() => setDesktopInspectorOpen(false)}
              demoMode
              demoNote={activeRoomId ? (notesByRoomId[activeRoomId] ?? null) : null}
              demoPolls={activeRoomId ? (pollsByRoomId[activeRoomId] ?? []) : []}
              onDemoNoteSave={handleDemoNoteSave}
              onDemoPollsChange={handleDemoPollsChange}
              onDemoGuestLinkCreated={(roomName) =>
                pushToast({
                  tone: 'success',
                  title: `Guest link created for ${roomName}`,
                  description: 'Zero-signup guest URL copied — external visitors join without an account.',
                })
              }
            />
          </div>
        )}

        {/* Mobile Inspector Drawer */}
        {mobileInspectorOpen && (
          <div
            onClick={() => setMobileInspectorOpen(false)}
            className="lg:hidden fixed inset-0 z-40 bg-ink-900/40 backdrop-blur-[2px] flex justify-end"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-[360px] max-w-[92vw] h-full bg-white shadow-dock flex"
            >
              <RoomInspectorPanel
                room={currentRoom}
                occupants={currentRoomOccupants}
                messages={currentRoomMessages}
                selfMembershipId={DEMO_SELF_ID}
                entryMode={activeEntryMode}
                chatVisibleFrom={chatVisibleFrom}
                audioMode="livekit"
                participantVolumes={participantVolumes}
                onVolumeChange={(id, vol) =>
                  setParticipantVolumes((prev) => ({ ...prev, [id]: vol }))
                }
                onSendMessage={handleSendRoomMessage}
                onDeleteMessage={handleDeleteRoomMessage}
                onLoadOlderMessages={async () => false}
                onCloseMobile={() => setMobileInspectorOpen(false)}
                demoMode
                demoNote={activeRoomId ? (notesByRoomId[activeRoomId] ?? null) : null}
                demoPolls={activeRoomId ? (pollsByRoomId[activeRoomId] ?? []) : []}
                onDemoNoteSave={handleDemoNoteSave}
                onDemoPollsChange={handleDemoPollsChange}
                onDemoGuestLinkCreated={(roomName) =>
                  pushToast({
                    tone: 'success',
                    title: `Guest link created for ${roomName}`,
                    description: 'Zero-signup guest URL copied.',
                  })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* BOTTOM AUDIO PRESENCE, ATTENDANCE, BREAK & FOCUS DOCK                */}
      {/* ==================================================================== */}
      <AudioPresenceDock
        currentRoom={currentRoom}
        lastWorkRoom={lastWorkRoom}
        audioStatus={currentRoom ? 'connected' : 'disconnected'}
        audioDetail={currentRoom ? 'Simulated Opus WebRTC · Zero recording' : 'In office corridor'}
        isMuted={isMuted}
        isDeafened={isDeafened}
        status={selfPresence.status}
        inputDevices={DEMO_INPUT_DEVICES}
        outputDevices={DEMO_OUTPUT_DEVICES}
        selectedInputId="demo-mic-1"
        selectedOutputId="demo-spk-1"
        onToggleMute={() => {
          setIsMuted((m) => {
            const next = !m;
            setPresenceByMemberId((prev) => ({
              ...prev,
              [DEMO_SELF_ID]: { ...prev[DEMO_SELF_ID]!, isMuted: next },
            }));
            return next;
          });
        }}
        onToggleDeafen={() => {
          setIsDeafened((d) => {
            const next = !d;
            setPresenceByMemberId((prev) => ({
              ...prev,
              [DEMO_SELF_ID]: { ...prev[DEMO_SELF_ID]!, isDeafened: next },
            }));
            return next;
          });
        }}
        onStatusChange={handleStatusChange}
        onSelectInput={() => {}}
        onSelectOutput={() => {}}
        onRefreshDevices={() =>
          pushToast({ tone: 'neutral', title: 'Audio devices refreshed (Demo mode)' })
        }
        onReturnToWorkRoom={(roomId) => enterRoomInternal(roomId, 'DIRECT', false)}
        onLeaveRoom={handleLeaveRoom}
        onOpenProfile={() => handleSwitchPersona(persona === 'developer' ? 'ceo' : 'developer')}
        attendanceToday={attendanceToday}
        attendanceSettings={DEFAULT_ATTENDANCE_SETTINGS}
        attendanceWorkMinutes={attendanceMinutes}
        attendanceOnBreak={attendanceToday.isOnBreak}
        onClockIn={() => {
          setAttendanceToday((prev) => ({ ...prev, isClockedIn: true, checkOutAt: null }));
          pushToast({ tone: 'success', title: 'Clocked in to Meridian Labs shift' });
        }}
        onClockOut={() => {
          setAttendanceToday((prev) => ({
            ...prev,
            isClockedIn: false,
            checkOutAt: new Date().toISOString(),
          }));
          pushToast({ tone: 'neutral', title: 'Clocked out for the day (Demo)' });
        }}
        onStartBreak={handleStartBreak}
        onEndBreak={handleEndBreak}
        focusActive={focusRemainingSeconds > 0}
        focusRemainingSeconds={focusRemainingSeconds}
        onStartFocus={handleStartFocus}
        onStopFocus={handleStopFocus}
      />

      {/* ==================================================================== */}
      {/* FLOATING KNOCK NOTIFICATIONS, DRAWERS, COMMAND PALETTE & TOASTS      */}
      {/* ==================================================================== */}
      <KnockNotificationStack
        incomingKnocks={incomingKnocks}
        outgoingKnock={outgoingKnock}
        onRespond={handleRespondIncomingKnock}
        onCancelOutgoing={() => handleCancelKnock()}
        topOffsetClass={showGuideBar ? 'top-[104px]' : 'top-16'}
      />

      <EmployeeDirectoryDrawer
        open={directoryOpen}
        directory={directory}
        presenceByMemberId={presenceByMemberId}
        rooms={rooms}
        selfMembershipId={DEMO_SELF_ID}
        onClose={() => setDirectoryOpen(false)}
        onLocateRoom={(roomId) => {
          setHighlightedRoomId(roomId);
          setViewMode('floor');
          setDirectoryOpen(false);
          setTimeout(() => setHighlightedRoomId(null), 4000);
        }}
        onEnterRoom={(roomId) => {
          setDirectoryOpen(false);
          handleEnterRoom(roomId);
        }}
        onKnockRoom={(roomId) => {
          setDirectoryOpen(false);
          handleKnockRoom(roomId, 'Quick sync — available for 2 mins?');
        }}
        onOpenDm={(memberId) => {
          setDirectoryOpen(false);
          setDmInitialPeerId(memberId);
          setDmOpen(true);
        }}
        onInviteMember={(memberId) => {
          const person = directory.find((d) => d.id === memberId);
          pushToast({
            tone: 'success',
            title: `Invited ${person?.user.fullName ?? 'colleague'}`,
            description: `Sent a live join-room ping for ${currentRoom?.name ?? 'your room'}.`,
          });
        }}
      />

      <DirectMessagesDrawer
        open={dmOpen}
        selfMembership={selfMembership}
        directory={directory}
        presenceByMemberId={presenceByMemberId}
        initialPeerId={dmInitialPeerId}
        unreadByPeer={dmUnreadByPeer}
        incomingDm={incomingDm}
        onClose={() => setDmOpen(false)}
        onUnreadChange={setDmUnreadByPeer}
        demoMode
        demoThreads={dmThreads}
        onDemoSendDm={handleDemoSendDm}
      />

      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        rooms={rooms}
        directory={directory}
        presenceByMemberId={presenceByMemberId}
        selfMembershipId={DEMO_SELF_ID}
        currentRoom={currentRoom}
        floorDimension={floorDimension}
        isMuted={isMuted}
        isClockedIn={attendanceToday.isClockedIn}
        focusActive={focusRemainingSeconds > 0}
        canAccessAdmin={persona === 'ceo'}
        isHrmsLeadership={persona === 'ceo'}
        onEnterRoom={handleEnterRoom}
        onKnockRoom={(roomId) => handleKnockRoom(roomId, 'Quick question — got a minute?')}
        onLocateRoom={(roomId) => {
          setHighlightedRoomId(roomId);
          setViewMode('floor');
          setTimeout(() => setHighlightedRoomId(null), 4000);
        }}
        onOpenDm={(memberId) => {
          setDmInitialPeerId(memberId);
          setDmOpen(true);
        }}
        onInviteMember={(memberId) => {
          const p = directory.find((d) => d.id === memberId);
          pushToast({ tone: 'success', title: `Pinged ${p?.user.fullName ?? 'colleague'} to join` });
        }}
        onToggleMute={() => setIsMuted((m) => !m)}
        onToggleDimension={() => toggleDimension(floorDimension === '3d' ? '2d' : '3d')}
        onClockInOut={() =>
          setAttendanceToday((prev) => ({ ...prev, isClockedIn: !prev.isClockedIn }))
        }
        onStartFocus={handleStartFocus}
        onOpenStandup={() =>
          pushToast({
            tone: 'neutral',
            title: 'Standups & Tasks',
            description: 'Included in every workspace — create a free office to log daily team standups.',
          })
        }
        onOpenSchedule={() =>
          pushToast({
            tone: 'neutral',
            title: 'Room Calendar Bookings',
            description: 'Book Meeting & Conference rooms with Google/Outlook ICS sync in full workspaces.',
          })
        }
        onOpenNotices={() =>
          pushToast({
            tone: 'neutral',
            title: 'Company Notice Board',
            description: 'Pin urgent company announcements for everyone on the floor.',
          })
        }
        onOpenAttendance={() =>
          pushToast({
            tone: 'neutral',
            title: `Shift Active · ${Math.floor(attendanceMinutes / 60)}h ${attendanceMinutes % 60}m`,
            description: 'Automatic clock-in, break tracking, leave requests & regularization.',
          })
        }
        onNavigateHrms={() =>
          pushToast({
            tone: 'neutral',
            title: 'Built-in HRMS Console',
            description: 'Full people ops, payroll, leaves, assets & checklists available in your workspace.',
          })
        }
        onNavigateAdmin={() =>
          pushToast({
            tone: 'neutral',
            title: 'RBAC Admin Console',
            description: 'Use the Dev / CEO switcher in the top bar to test live RBAC policy changes!',
          })
        }
      />

      {/* Full-Detail Skippable Demo Guided Tutorial */}
      <GuidedTourOverlay
        open={tourOpen}
        steps={demoTourSteps}
        tourLabel="Demo Guide"
        onComplete={() => {
          setTourOpen(false);
          pushToast({
            tone: 'success',
            title: 'Demo guide complete',
            description: 'Click any room, switch Dev/CEO, or tap Guide in the top bar anytime.',
          });
        }}
        onSkip={() => setTourOpen(false)}
      />

      {/* Restrained Architectural Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-20 left-4 z-50 space-y-2 max-w-[340px]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={cn(
                'rounded-md border px-3.5 py-2.5 shadow-dock text-xs flex items-start justify-between gap-2.5 bg-white',
                t.tone === 'success'
                  ? 'border-[#B6D6C2]'
                  : t.tone === 'warning'
                    ? 'border-[#E6CDA4]'
                    : t.tone === 'error'
                      ? 'border-[#E5B8B3]'
                      : 'border-paper-300',
              )}
            >
              <div className="min-w-0">
                <p className="font-semibold text-ink-900 flex items-center gap-1.5">
                  {t.tone === 'warning' && <DoorClosed className="h-3.5 w-3.5 text-studio-amber" />}
                  {t.tone === 'success' && <Trees className="h-3.5 w-3.5 text-studio-emerald" />}
                  {t.tone === 'error' && <Shield className="h-3.5 w-3.5 text-studio-brick" />}
                  {t.tone === 'neutral' && <Coffee className="h-3.5 w-3.5 text-ink-500" />}
                  <span>{t.title}</span>
                </p>
                {t.description && (
                  <p className="mt-0.5 text-[11px] text-ink-500 leading-snug">{t.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-ink-400 hover:text-ink-900 shrink-0"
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
