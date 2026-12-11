import {
  DEFAULT_COMPANY_SETTINGS,
  DEFAULT_DEPARTMENT_TEMPLATES,
  DEFAULT_ROLE_TEMPLATES,
  DEFAULT_ROOM_TEMPLATES,
  type AttendanceRecordDTO,
  type CompanyDTO,
  type DepartmentDTO,
  type DirectMessageDTO,
  type MembershipDTO,
  type PresenceStateDTO,
  type RoleDTO,
  type RoomAccessType,
  type RoomDTO,
  type RoomMessageDTO,
  type RoomNoteDTO,
  type RoomPollDTO,
  type WhiteboardStrokeDTO,
} from '@vo/shared';

export type DemoPersonaRole = 'developer' | 'ceo';

export const DEMO_COMPANY_ID = 'demo-company-meridian';
export const DEMO_SELF_ID = 'demo-member-self';

export const DEMO_COMPANY: CompanyDTO = {
  id: DEMO_COMPANY_ID,
  name: 'Meridian Labs',
  slug: 'meridian-labs',
  logoUrl: null,
  settings: DEFAULT_COMPANY_SETTINGS,
  plan: 'PRO',
  createdAt: '2026-01-15T09:00:00.000Z',
};

export const DEMO_ROLES: RoleDTO[] = DEFAULT_ROLE_TEMPLATES.map((r) => ({
  id: `demo-role-${r.slug}`,
  companyId: DEMO_COMPANY_ID,
  name: r.name,
  slug: r.slug,
  isSystemAdmin: r.isSystemAdmin,
  isDefault: r.isDefault,
  hierarchyLevel: r.hierarchyLevel,
  workspacePermissions: r.workspacePermissions,
}));

const rolesBySlug = new Map(DEMO_ROLES.map((r) => [r.slug, r]));

export const DEMO_DEPARTMENTS: DepartmentDTO[] = DEFAULT_DEPARTMENT_TEMPLATES.map((d, idx) => ({
  id: `demo-dept-${idx + 1}`,
  companyId: DEMO_COMPANY_ID,
  name: d.name,
  color: d.color,
  defaultRoomId: `demo-room-${d.defaultRoomSlug}`,
}));

const deptsByName = new Map(DEMO_DEPARTMENTS.map((d) => [d.name, d]));

export function buildDemoRoomsForPersona(persona: DemoPersonaRole): RoomDTO[] {
  return DEFAULT_ROOM_TEMPLATES.map((tpl) => {
    const dept = tpl.departmentName ? deptsByName.get(tpl.departmentName) ?? null : null;

    let effectiveAccess: RoomAccessType = tpl.defaultAccess;
    let canApproveKnocks = false;

    if (persona === 'ceo') {
      effectiveAccess = 'DIRECT_ENTRY';
      canApproveKnocks = true;
    } else {
      // Developer persona mirrors real Meridian Labs RBAC rules
      const matchedRule = tpl.roleRules.find((rule) => rule.roleSlug === 'developer');
      if (matchedRule) {
        effectiveAccess = matchedRule.accessType;
        canApproveKnocks = matchedRule.canApproveKnocks;
      } else if (tpl.slug === 'hr-room') {
        effectiveAccess = 'RESTRICTED';
      } else {
        effectiveAccess = tpl.defaultAccess;
      }
    }

    return {
      id: `demo-room-${tpl.slug}`,
      companyId: DEMO_COMPANY_ID,
      name: tpl.name,
      slug: tpl.slug,
      type: tpl.type,
      zone: tpl.zone,
      departmentId: dept?.id ?? null,
      description: tpl.description,
      capacity: tpl.capacity,
      seatCount: tpl.seatCount,
      defaultAccess: tpl.defaultAccess,
      autoStatusOnEnter: tpl.autoStatusOnEnter,
      chatConfig: tpl.chatConfig,
      layout: tpl.layout,
      isArchived: false,
      effectiveAccess,
      baseAccess: effectiveAccess,
      canApproveKnocks,
    };
  });
}

interface DemoTeamSeed {
  id: string;
  fullName: string;
  email: string;
  roleSlug: string;
  departmentName: string;
  jobTitle: string;
  bio: string;
  roomSlug: string | null;
  status: PresenceStateDTO['status'];
  isSpeaking?: boolean;
  isMuted?: boolean;
  statusMessage?: string;
}

const DEMO_TEAM_SEEDS: DemoTeamSeed[] = [
  {
    id: 'demo-member-aarav',
    fullName: 'Aarav Mehta',
    email: 'ceo@meridian.dev',
    roleSlug: 'ceo',
    departmentName: 'Executive',
    jobTitle: 'Founder & CEO',
    bio: 'Product vision, customers, and company strategy.',
    roomSlug: 'ceo-cabin',
    status: 'IN_MEETING',
    statusMessage: 'Knock anytime for quick syncs',
  },
  {
    id: 'demo-member-maya',
    fullName: 'Maya Lin',
    email: 'cto@meridian.dev',
    roleSlug: 'cto',
    departmentName: 'Executive',
    jobTitle: 'Chief Technology Officer',
    bio: 'Distributed systems, LiveKit WebRTC & security.',
    roomSlug: 'cto-cabin',
    status: 'IN_MEETING',
    isSpeaking: true,
    statusMessage: 'Architecture review',
  },
  {
    id: 'demo-member-rohan',
    fullName: 'Rohan Verma',
    email: 'dev1@meridian.dev',
    roleSlug: 'developer',
    departmentName: 'Engineering',
    jobTitle: 'Staff Backend Engineer',
    bio: 'Realtime SSE, Redis presence, and MongoDB.',
    roomSlug: 'developer-room',
    status: 'WORKING',
    isSpeaking: true,
    statusMessage: 'Reviewing PR #142',
  },
  {
    id: 'demo-member-elena',
    fullName: 'Elena Rostova',
    email: 'dev2@meridian.dev',
    roleSlug: 'developer',
    departmentName: 'Engineering',
    jobTitle: 'Senior Frontend Engineer',
    bio: 'Spatial UI, Three.js rooms, and design systems.',
    roomSlug: 'developer-room',
    status: 'WORKING',
    statusMessage: 'Polishing floor acoustics',
  },
  {
    id: 'demo-member-marcus',
    fullName: 'Marcus Chen',
    email: 'dev3@meridian.dev',
    roleSlug: 'developer',
    departmentName: 'Engineering',
    jobTitle: 'Platform Engineer',
    bio: 'Edge deployments, observability, and SRE.',
    roomSlug: 'developer-room',
    status: 'WORKING',
    isMuted: true,
  },
  {
    id: 'demo-member-vikram',
    fullName: 'Vikram Nair',
    email: 'dev4@meridian.dev',
    roleSlug: 'developer',
    departmentName: 'Engineering',
    jobTitle: 'Full-Stack Engineer',
    bio: 'Product velocity and API design.',
    roomSlug: 'common-room',
    status: 'AVAILABLE',
  },
  {
    id: 'demo-member-sana',
    fullName: 'Sana Kapoor',
    email: 'design1@meridian.dev',
    roleSlug: 'designer',
    departmentName: 'Design',
    jobTitle: 'Head of Product Design',
    bio: 'Architectural craft and calm interaction patterns.',
    roomSlug: 'designer-room',
    status: 'WORKING',
    isSpeaking: true,
  },
  {
    id: 'demo-member-lucas',
    fullName: 'Lucas Silva',
    email: 'design2@meridian.dev',
    roleSlug: 'designer',
    departmentName: 'Design',
    jobTitle: 'Brand & Visual Designer',
    bio: 'Typography, editorial graphics, and spatial icons.',
    roomSlug: 'designer-room',
    status: 'WORKING',
  },
  {
    id: 'demo-member-nadia',
    fullName: 'Nadia Patel',
    email: 'hr@meridian.dev',
    roleSlug: 'hr-manager',
    departmentName: 'People & HR',
    jobTitle: 'Head of People Operations',
    bio: 'Remote wellbeing, hiring, and workplace ops.',
    roomSlug: 'veranda',
    status: 'ON_BREAK',
    statusMessage: 'Fresh air break on Veranda',
  },
  {
    id: 'demo-member-chloe',
    fullName: 'Chloe Brooks',
    email: 'marketing@meridian.dev',
    roleSlug: 'marketing',
    departmentName: 'Marketing',
    jobTitle: 'Product Marketing Lead',
    bio: 'Launches, customer stories, and positioning.',
    roomSlug: 'canteen',
    status: 'ON_BREAK',
    statusMessage: 'Tea break in Canteen',
  },
];

export function buildDemoSelfMembership(persona: DemoPersonaRole): MembershipDTO {
  const isCeo = persona === 'ceo';
  const role = rolesBySlug.get(isCeo ? 'ceo' : 'developer')!;
  const dept = deptsByName.get(isCeo ? 'Executive' : 'Engineering') ?? null;

  return {
    id: DEMO_SELF_ID,
    companyId: DEMO_COMPANY_ID,
    userId: 'demo-user-self',
    roleId: role.id,
    departmentId: dept?.id ?? null,
    jobTitle: isCeo ? 'Founder & CEO (Guest Preview)' : 'Product Engineer (You)',
    bio: 'Exploring the RemoteAtrium interactive sandbox.',
    defaultRoomId: isCeo ? 'demo-room-ceo-cabin' : 'demo-room-developer-room',
    statusState: 'ACTIVE',
    joinedAt: '2026-03-01T09:00:00.000Z',
    user: {
      id: 'demo-user-self',
      email: isCeo ? 'sam@meridian.dev' : 'guest@meridian.dev',
      fullName: 'Sam Rivera',
      avatarUrl: null,
      avatarConfig: {
        presentation: 'neutral',
        skinTone: '#D8A379',
        hairStyle: 'side-part',
        hairColor: '#1E1A18',
        outfitStyle: isCeo ? 'blazer' : 'smart-casual',
        outfitColor: isCeo ? '#243A52' : '#8A4E3C',
        glasses: false,
        facialHair: 'none',
      },
      timezone: 'Asia/Kolkata',
    },
    role,
    department: dept,
  };
}

export function buildDemoDirectory(persona: DemoPersonaRole): MembershipDTO[] {
  const self = buildDemoSelfMembership(persona);
  const peers: MembershipDTO[] = DEMO_TEAM_SEEDS.map((m) => {
    const role = rolesBySlug.get(m.roleSlug)!;
    const dept = deptsByName.get(m.departmentName) ?? null;
    return {
      id: m.id,
      companyId: DEMO_COMPANY_ID,
      userId: `user-${m.id}`,
      roleId: role.id,
      departmentId: dept?.id ?? null,
      jobTitle: m.jobTitle,
      bio: m.bio,
      defaultRoomId: m.roomSlug ? `demo-room-${m.roomSlug}` : null,
      statusState: 'ACTIVE',
      joinedAt: '2026-01-20T09:00:00.000Z',
      user: {
        id: `user-${m.id}`,
        email: m.email,
        fullName: m.fullName,
        avatarUrl: null,
        timezone: 'Asia/Kolkata',
      },
      role,
      department: dept,
    };
  });
  return [self, ...peers];
}

export function buildInitialDemoPresence(
  persona: DemoPersonaRole,
  initialRoomId: string | null,
): Record<string, PresenceStateDTO> {
  const self = buildDemoSelfMembership(persona);
  const map: Record<string, PresenceStateDTO> = {
    [DEMO_SELF_ID]: {
      membershipId: DEMO_SELF_ID,
      userId: self.userId,
      fullName: self.user.fullName,
      avatarUrl: null,
      avatarConfig: self.user.avatarConfig ?? null,
      jobTitle: self.jobTitle,
      roleName: self.role?.name ?? 'Developer',
      departmentName: self.department?.name ?? 'Engineering',
      online: true,
      roomId: initialRoomId,
      seatId: null,
      entryMode: initialRoomId ? 'DIRECT' : null,
      joinedAt: initialRoomId ? new Date().toISOString() : null,
      lastWorkRoomId: 'demo-room-developer-room',
      status: initialRoomId ? 'WORKING' : 'AVAILABLE',
      manualStatus: false,
      statusMessage: 'Exploring RemoteAtrium Demo',
      isMuted: false,
      isDeafened: false,
      isSpeaking: false,
    },
  };

  for (const m of DEMO_TEAM_SEEDS) {
    const role = rolesBySlug.get(m.roleSlug)!;
    map[m.id] = {
      membershipId: m.id,
      userId: `user-${m.id}`,
      fullName: m.fullName,
      avatarUrl: null,
      avatarConfig: null,
      jobTitle: m.jobTitle,
      roleName: role.name,
      departmentName: m.departmentName,
      online: true,
      roomId: m.roomSlug ? `demo-room-${m.roomSlug}` : null,
      seatId: null,
      entryMode: 'DIRECT',
      joinedAt: new Date(Date.now() - 42 * 60 * 1000).toISOString(),
      lastWorkRoomId: m.roomSlug ? `demo-room-${m.roomSlug}` : null,
      status: m.status,
      manualStatus: false,
      statusMessage: m.statusMessage ?? '',
      isMuted: Boolean(m.isMuted),
      isDeafened: false,
      isSpeaking: Boolean(m.isSpeaking),
    };
  }

  return map;
}

function makeMsg(
  id: string,
  roomSlug: string,
  senderId: string,
  senderName: string,
  roleName: string,
  content: string,
  minutesAgo: number,
): RoomMessageDTO {
  return {
    id,
    companyId: DEMO_COMPANY_ID,
    roomId: `demo-room-${roomSlug}`,
    senderMembershipId: senderId,
    senderSnapshot: {
      fullName: senderName,
      avatarUrl: null,
      roleName,
    },
    type: 'TEXT',
    content,
    replyToMessageId: null,
    replyPreview: null,
    mentions: [],
    reactions: [],
    editedAt: null,
    deletedAt: null,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  };
}

export function buildInitialDemoMessages(): Record<string, RoomMessageDTO[]> {
  return {
    'demo-room-developer-room': [
      makeMsg(
        'dm-dev-1',
        'developer-room',
        'demo-member-rohan',
        'Rohan Verma',
        'Developer',
        'Morning team — deployment pipeline is green. Hopping on open mic while reviewing PR #142.',
        18,
      ),
      makeMsg(
        'dm-dev-2',
        'developer-room',
        'demo-member-elena',
        'Elena Rostova',
        'Developer',
        'Awesome! Try opening the Board tab inside this room — I sketched the LiveKit + Redis SSE flow.',
        9,
      ),
      makeMsg(
        'dm-dev-3',
        'developer-room',
        'demo-member-marcus',
        'Marcus Chen',
        'Developer',
        'Latency from Mumbai & Frankfurt SFU edges is sitting at 42ms. Zero packet drops.',
        3,
      ),
    ],
    'demo-room-designer-room': [
      makeMsg(
        'dm-des-1',
        'designer-room',
        'demo-member-sana',
        'Sana Kapoor',
        'Designer',
        'Refined the cedar terrace grain and oak cabin trim—switch between 3D and 2D to inspect both!',
        24,
      ),
      makeMsg(
        'dm-des-2',
        'designer-room',
        'demo-member-lucas',
        'Lucas Silva',
        'Designer',
        'Looks super crisp. Added a quick vote in the Polls tab on our Q4 icon weight.',
        11,
      ),
    ],
    'demo-room-common-room': [
      makeMsg(
        'dm-com-1',
        'common-room',
        'demo-member-aarav',
        'Aarav Mehta',
        'CEO / Founder',
        'Welcome to Meridian Labs! Knock on my cabin anytime or catch everyone in Canteen at 1 PM.',
        45,
      ),
      makeMsg(
        'dm-com-2',
        'common-room',
        'demo-member-vikram',
        'Vikram Nair',
        'Developer',
        'Grabbing a quick coffee before sprint planning in Meeting Room.',
        14,
      ),
    ],
    'demo-room-veranda': [
      makeMsg(
        'dm-vrd-1',
        'veranda',
        'demo-member-nadia',
        'Nadia Patel',
        'HR Manager',
        'Turn on the Ambience button in the room header for subtle outdoor terrace breeze while stretching.',
        16,
      ),
    ],
    'demo-room-canteen': [
      makeMsg(
        'dm-cnt-1',
        'canteen',
        'demo-member-chloe',
        'Chloe Brooks',
        'Marketing',
        'Filter coffee round 2! Anyone stepping out for 10 mins?',
        7,
      ),
    ],
    'demo-room-ceo-cabin': [
      makeMsg(
        'dm-ceo-1',
        'ceo-cabin',
        'demo-member-aarav',
        'Aarav Mehta',
        'CEO / Founder',
        'Confidential Q4 board memo (hidden automatically for temporary knock guests!).',
        60,
      ),
    ],
    'demo-room-cto-cabin': [
      makeMsg(
        'dm-cto-1',
        'cto-cabin',
        'demo-member-maya',
        'Maya Lin',
        'CTO',
        'Private infrastructure budget sheet (hidden for temporary knock guests!).',
        55,
      ),
    ],
    'demo-room-meeting-room': [
      makeMsg(
        'dm-mtg-1',
        'meeting-room',
        'demo-member-rohan',
        'Rohan Verma',
        'Developer',
        'Sprint 18 planning notes and whiteboard diagram are ready here. Click "Guest" above to create an external client pass.',
        20,
      ),
    ],
  };
}

export function buildInitialDemoNotes(): Record<string, RoomNoteDTO> {
  const now = new Date().toISOString();
  return {
    'demo-room-developer-room': {
      id: 'note-dev',
      companyId: DEMO_COMPANY_ID,
      roomId: 'demo-room-developer-room',
      content:
        'Sprint 18 Engineering Notes:\n• Opus speech preset + DTX enabled across all bays\n• Atomic Redis GETDEL knock pass verified\n• Zero audio recording invariant audited',
      actionItems: [
        { id: 'act-1', text: 'Verify 3D evening mood lighting on WebGL', done: true, assigneeName: 'Elena' },
        { id: 'act-2', text: 'Benchmark Redis SSE reconnect under 200ms', done: false, assigneeName: 'Rohan' },
        { id: 'act-3', text: 'Review external guest pass expiry logs', done: false, assigneeName: 'Marcus' },
      ],
      updatedByName: 'Elena Rostova',
      updatedAt: now,
    },
    'demo-room-meeting-room': {
      id: 'note-mtg',
      companyId: DEMO_COMPANY_ID,
      roomId: 'demo-room-meeting-room',
      content: 'Client Demo Agenda:\n1. Walk through 3D Headquarters\n2. Demonstrate private cabin door knocking\n3. Show zero-recording audio architecture',
      actionItems: [
        { id: 'act-m1', text: 'Share zero-signup guest link 10m before call', done: false, assigneeName: 'Aarav' },
      ],
      updatedByName: 'Aarav Mehta',
      updatedAt: now,
    },
  };
}

export function buildInitialDemoPolls(): Record<string, RoomPollDTO[]> {
  const now = new Date().toISOString();
  return {
    'demo-room-developer-room': [
      {
        id: 'poll-dev-1',
        companyId: DEMO_COMPANY_ID,
        roomId: 'demo-room-developer-room',
        question: 'When should we push the v2.4 spatial audio release?',
        allowMultiple: false,
        closed: false,
        createdByMembershipId: 'demo-member-rohan',
        createdByName: 'Rohan Verma',
        createdAt: now,
        options: [
          {
            id: 'opt-1',
            label: 'Today 4:30 PM IST (after QA pass)',
            voterMembershipIds: ['demo-member-rohan', 'demo-member-elena'],
          },
          {
            id: 'opt-2',
            label: 'Tomorrow 10:30 AM IST',
            voterMembershipIds: ['demo-member-marcus'],
          },
          {
            id: 'opt-3',
            label: 'Wait for client demo feedback',
            voterMembershipIds: [],
          },
        ],
      },
    ],
    'demo-room-designer-room': [
      {
        id: 'poll-des-1',
        companyId: DEMO_COMPANY_ID,
        roomId: 'demo-room-designer-room',
        question: 'Preferred default lighting when opening 3D HQ?',
        allowMultiple: false,
        closed: false,
        createdByMembershipId: 'demo-member-sana',
        createdByName: 'Sana Kapoor',
        createdAt: now,
        options: [
          {
            id: 'opt-d1',
            label: 'Warm Daylight Studio',
            voterMembershipIds: ['demo-member-sana', 'demo-member-lucas'],
          },
          {
            id: 'opt-d2',
            label: 'Evening Architectural Lamp Glow',
            voterMembershipIds: [],
          },
        ],
      },
    ],
  };
}

export function buildInitialDemoWhiteboardStrokes(): Record<string, WhiteboardStrokeDTO[]> {
  // Clean pre-drawn architectural diagram stroke set in normalized 0..1 coords
  const box = (
    id: string,
    roomId: string,
    color: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ): WhiteboardStrokeDTO => ({
    id,
    roomId,
    authorMembershipId: 'demo-member-elena',
    color,
    width: 3,
    tool: 'pen',
    points: [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
      { x, y },
    ],
  });

  const devRoomId = 'demo-room-developer-room';
  const mtgRoomId = 'demo-room-meeting-room';

  const diagram = (roomId: string): WhiteboardStrokeDTO[] => [
    box(`wb-${roomId}-1`, roomId, '#2B5B84', 0.1, 0.22, 0.2, 0.22),
    {
      id: `wb-${roomId}-arrow1`,
      roomId,
      authorMembershipId: 'demo-member-elena',
      color: '#1A1917',
      width: 3,
      tool: 'pen',
      points: [
        { x: 0.3, y: 0.33 },
        { x: 0.42, y: 0.33 },
      ],
    },
    box(`wb-${roomId}-2`, roomId, '#2F8F5B', 0.42, 0.18, 0.24, 0.3),
    {
      id: `wb-${roomId}-arrow2`,
      roomId,
      authorMembershipId: 'demo-member-rohan',
      color: '#B8423A',
      width: 3,
      tool: 'pen',
      points: [
        { x: 0.66, y: 0.33 },
        { x: 0.76, y: 0.33 },
      ],
    },
    box(`wb-${roomId}-3`, roomId, '#C9822B', 0.76, 0.22, 0.16, 0.22),
    {
      id: `wb-${roomId}-hi`,
      roomId,
      authorMembershipId: 'demo-member-elena',
      color: '#2F8F5B',
      width: 4,
      tool: 'highlighter',
      points: [
        { x: 0.44, y: 0.56 },
        { x: 0.64, y: 0.56 },
      ],
    },
  ];

  return {
    [devRoomId]: diagram(devRoomId),
    [mtgRoomId]: diagram(mtgRoomId),
  };
}

export function buildInitialDemoDms(): Record<string, DirectMessageDTO[]> {
  return {
    'demo-member-elena': [
      {
        id: 'demo-dm-1',
        companyId: DEMO_COMPANY_ID,
        pairKey: 'demo-elena',
        senderMembershipId: 'demo-member-elena',
        recipientMembershipId: DEMO_SELF_ID,
        senderName: 'Elena Rostova',
        senderAvatarUrl: null,
        content:
          'Hey! Welcome to the Meridian Labs floor. Try knocking on Maya in CTO Cabin or toggling 3D ↔ 2D view!',
        readAt: null,
        deletedAt: null,
        createdAt: new Date(Date.now() - 4 * 60_000).toISOString(),
      },
    ],
    'demo-member-aarav': [
      {
        id: 'demo-dm-2',
        companyId: DEMO_COMPANY_ID,
        pairKey: 'demo-aarav',
        senderMembershipId: 'demo-member-aarav',
        recipientMembershipId: DEMO_SELF_ID,
        senderName: 'Aarav Mehta',
        senderAvatarUrl: null,
        content: 'My cabin door is on Knock Required — click CEO Cabin anytime to test the live knock flow.',
        readAt: new Date(Date.now() - 15 * 60_000).toISOString(),
        deletedAt: null,
        createdAt: new Date(Date.now() - 18 * 60_000).toISOString(),
      },
    ],
  };
}

export function buildInitialDemoAttendance(): AttendanceRecordDTO {
  const now = new Date();
  const checkIn = new Date(now.getTime() - 95 * 60 * 1000);
  return {
    id: 'demo-att-today',
    companyId: DEMO_COMPANY_ID,
    membershipId: DEMO_SELF_ID,
    date: now.toISOString().slice(0, 10),
    checkInAt: checkIn.toISOString(),
    checkOutAt: null,
    lastSeenAt: now.toISOString(),
    workMinutes: 95,
    breakMinutes: 0,
    status: 'PRESENT',
    isClockedIn: true,
    isOnBreak: false,
    missedClockOut: false,
    autoClosedAt: null,
    breaks: [],
    regularization: null,
  };
}

export function getContextualReplyForRoom(roomSlug: string): {
  senderId: string;
  senderName: string;
  roleName: string;
  reply: string;
} {
  switch (roomSlug) {
    case 'ceo-cabin':
      return {
        senderId: 'demo-member-aarav',
        senderName: 'Aarav Mehta',
        roleName: 'CEO / Founder',
        reply: 'Great point — noted! Notice how you only see messages sent after your knock was approved.',
      };
    case 'cto-cabin':
      return {
        senderId: 'demo-member-maya',
        senderName: 'Maya Lin',
        roleName: 'CTO',
        reply: 'Agreed. Every room isolates its own LiveKit SFU channel and Redis presence state cleanly.',
      };
    case 'designer-room':
      return {
        senderId: 'demo-member-sana',
        senderName: 'Sana Kapoor',
        roleName: 'Designer',
        reply: 'Love that feedback! Try clicking an empty desk inside the room to move your chair.',
      };
    case 'veranda':
      return {
        senderId: 'demo-member-nadia',
        senderName: 'Nadia Patel',
        roleName: 'HR Manager',
        reply: 'Nice taking a breather here. Whenever you are ready, hit "Return to Developer Room" on the dock below!',
      };
    case 'canteen':
      return {
        senderId: 'demo-member-chloe',
        senderName: 'Chloe Brooks',
        roleName: 'Marketing',
        reply: 'Grabbing a fresh cup too! Love how casual chats stay in Canteen without pinging the engineering bay.',
      };
    default:
      return {
        senderId: 'demo-member-rohan',
        senderName: 'Rohan Verma',
        roleName: 'Developer',
        reply: 'Copy that! Try switching to "Board" in the room interior to sketch on the shared whiteboard too.',
      };
  }
}
