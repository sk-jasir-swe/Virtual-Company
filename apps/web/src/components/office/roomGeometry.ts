import {
  getDefaultSeatCountForRoomType,
  type PresenceStateDTO,
  type RoomDTO,
  type RoomType,
} from '@vo/shared';

export type SeatFacing = 'N' | 'S' | 'E' | 'W';

export type SeatKind =
  | 'executive'
  | 'visitor'
  | 'desk'
  | 'conference'
  | 'sofa'
  | 'cafe'
  | 'bench'
  | 'stool';

export interface SeatAnchor {
  id: string;
  label: string;
  /** X coordinate as percentage (0–100) matching viewBox 0..400 */
  x: number;
  /** Y coordinate as percentage (0–100) matching viewBox 0..260 */
  y: number;
  facing: SeatFacing;
  kind: SeatKind;
  /** Prioritize executive/owner roles for this seat (e.g. desk chair in a cabin) */
  preferHost?: boolean;
}

export type WorkVariant = 'developer' | 'designer' | 'marketing';

export type AmbiencePreset = 'studio' | 'veranda' | 'canteen' | 'quiet';

export interface RoomMaterialTheme {
  floorClass: string;
  wallAccent: string;
  plaqueBg: string;
  plaqueText: string;
  ambiencePreset: AmbiencePreset;
  ambienceLabel: string;
  spaceLabel: string;
}

export function resolveWorkVariant(room: Pick<RoomDTO, 'slug' | 'name' | 'type'>): WorkVariant {
  const key = `${room.slug} ${room.name}`.toLowerCase();
  if (key.includes('design') || key.includes('brand') || key.includes('creative') || key.includes('ux')) {
    return 'designer';
  }
  if (key.includes('market') || key.includes('growth') || key.includes('sales') || key.includes('ops')) {
    return 'marketing';
  }
  return 'developer';
}

export function getRoomTheme(room: Pick<RoomDTO, 'type' | 'slug' | 'name'>): RoomMaterialTheme {
  switch (room.type) {
    case 'CABIN':
      return {
        floorClass: 'floor-oak',
        wallAccent: '#8C6239',
        plaqueBg: 'bg-[#F5EFE5]',
        plaqueText: 'text-[#6A4A2B]',
        ambiencePreset: 'quiet',
        ambienceLabel: 'Quiet cabin tone',
        spaceLabel: 'Private Cabin',
      };
    case 'WORK': {
      const variant = resolveWorkVariant(room);
      return {
        floorClass: 'floor-studio',
        wallAccent: variant === 'designer' ? '#6D547E' : variant === 'marketing' ? '#9C6B2F' : '#2B5B84',
        plaqueBg: 'bg-[#F4F3EE]',
        plaqueText: 'text-ink-700',
        ambiencePreset: 'studio',
        ambienceLabel: 'Soft studio air',
        spaceLabel:
          variant === 'designer'
            ? 'Design Studio'
            : variant === 'marketing'
              ? 'Growth Floor'
              : 'Engineering Bay',
      };
    }
    case 'MEETING':
      return {
        floorClass: 'floor-stone',
        wallAccent: '#2B5B84',
        plaqueBg: 'bg-[#EFF2F5]',
        plaqueText: 'text-[#2B5B84]',
        ambiencePreset: 'quiet',
        ambienceLabel: 'Acoustic room tone',
        spaceLabel: 'Meeting Suite',
      };
    case 'CONFERENCE':
      return {
        floorClass: 'floor-stone',
        wallAccent: '#3D4C5C',
        plaqueBg: 'bg-[#EFEFF2]',
        plaqueText: 'text-[#3D4C5C]',
        ambiencePreset: 'quiet',
        ambienceLabel: 'Hall acoustics',
        spaceLabel: 'All-Hands Hall',
      };
    case 'COMMON':
      return {
        floorClass: 'floor-lounge',
        wallAccent: '#6B6257',
        plaqueBg: 'bg-[#F4F0E8]',
        plaqueText: 'text-ink-700',
        ambiencePreset: 'studio',
        ambienceLabel: 'Open lounge tone',
        spaceLabel: 'Central Lounge',
      };
    case 'VERANDA':
      return {
        floorClass: 'floor-terrace',
        wallAccent: '#2F6F4E',
        plaqueBg: 'bg-[#ECF3EC]',
        plaqueText: 'text-[#24563B]',
        ambiencePreset: 'veranda',
        ambienceLabel: 'Outdoor terrace breeze',
        spaceLabel: 'Open Terrace',
      };
    case 'CANTEEN':
      return {
        floorClass: 'floor-canteen',
        wallAccent: '#8C6239',
        plaqueBg: 'bg-[#F7EFE6]',
        plaqueText: 'text-[#7A5127]',
        ambiencePreset: 'canteen',
        ambienceLabel: 'Warm cafe hum',
        spaceLabel: 'Pantry & Dining',
      };
  }
}

const CABIN_SEATS: SeatAnchor[] = [
  { id: 'cab-exec', label: 'Executive Chair', x: 50, y: 29, facing: 'S', kind: 'executive', preferHost: true },
  { id: 'cab-vis-1', label: 'Visitor Chair Left', x: 39, y: 67, facing: 'N', kind: 'visitor' },
  { id: 'cab-vis-2', label: 'Visitor Chair Right', x: 55, y: 67, facing: 'N', kind: 'visitor' },
  { id: 'cab-side-e', label: 'Window Seat', x: 83, y: 55, facing: 'W', kind: 'visitor' },
  { id: 'cab-side-w', label: 'Credenza Chair', x: 19, y: 58, facing: 'E', kind: 'visitor' },
  { id: 'cab-corner', label: 'Lounge Corner', x: 83, y: 78, facing: 'W', kind: 'visitor' },
];

const WORK_DEVELOPER_SEATS: SeatAnchor[] = [
  { id: 'dev-n1', label: 'North Desk 1', x: 22, y: 17, facing: 'S', kind: 'desk' },
  { id: 'dev-n2', label: 'North Desk 2', x: 40, y: 17, facing: 'S', kind: 'desk' },
  { id: 'dev-n3', label: 'North Desk 3', x: 58, y: 17, facing: 'S', kind: 'desk' },
  { id: 'dev-n4', label: 'North Desk 4', x: 76, y: 17, facing: 'S', kind: 'desk' },
  { id: 'dev-s1', label: 'South Desk 1', x: 22, y: 83, facing: 'N', kind: 'desk' },
  { id: 'dev-s2', label: 'South Desk 2', x: 40, y: 83, facing: 'N', kind: 'desk' },
  { id: 'dev-s3', label: 'South Desk 3', x: 58, y: 83, facing: 'N', kind: 'desk' },
  { id: 'dev-s4', label: 'South Desk 4', x: 76, y: 83, facing: 'N', kind: 'desk' },
  { id: 'dev-p1', label: 'Pairing Spot 1', x: 31, y: 50, facing: 'N', kind: 'stool' },
  { id: 'dev-p2', label: 'Pairing Spot 2', x: 50, y: 50, facing: 'N', kind: 'stool' },
  { id: 'dev-p3', label: 'Pairing Spot 3', x: 69, y: 50, facing: 'N', kind: 'stool' },
  { id: 'dev-p4', label: 'Whiteboard Spot', x: 86, y: 50, facing: 'W', kind: 'stool' },
];

const WORK_DESIGNER_SEATS: SeatAnchor[] = [
  { id: 'des-n1', label: 'Critique Table N1', x: 39, y: 25, facing: 'S', kind: 'conference' },
  { id: 'des-n2', label: 'Critique Table N2', x: 61, y: 25, facing: 'S', kind: 'conference' },
  { id: 'des-s1', label: 'Critique Table S1', x: 39, y: 75, facing: 'N', kind: 'conference' },
  { id: 'des-s2', label: 'Critique Table S2', x: 61, y: 75, facing: 'N', kind: 'conference' },
  { id: 'des-w1', label: 'West Studio Desk 1', x: 20, y: 38, facing: 'W', kind: 'desk' },
  { id: 'des-w2', label: 'West Studio Desk 2', x: 20, y: 63, facing: 'W', kind: 'desk' },
  { id: 'des-e1', label: 'East Studio Desk 1', x: 80, y: 38, facing: 'E', kind: 'desk' },
  { id: 'des-e2', label: 'East Studio Desk 2', x: 80, y: 63, facing: 'E', kind: 'desk' },
];

const WORK_MARKETING_SEATS: SeatAnchor[] = [
  { id: 'mkt-1', label: 'West Pod N1', x: 20, y: 22, facing: 'S', kind: 'desk' },
  { id: 'mkt-2', label: 'West Pod N2', x: 35, y: 22, facing: 'S', kind: 'desk' },
  { id: 'mkt-3', label: 'West Pod S1', x: 20, y: 77, facing: 'N', kind: 'desk' },
  { id: 'mkt-4', label: 'West Pod S2', x: 35, y: 77, facing: 'N', kind: 'desk' },
  { id: 'mkt-5', label: 'East Pod N1', x: 62, y: 22, facing: 'S', kind: 'desk' },
  { id: 'mkt-6', label: 'East Pod N2', x: 77, y: 22, facing: 'S', kind: 'desk' },
  { id: 'mkt-7', label: 'East Pod S1', x: 62, y: 77, facing: 'N', kind: 'desk' },
  { id: 'mkt-8', label: 'East Pod S2', x: 77, y: 77, facing: 'N', kind: 'desk' },
];

const MEETING_SEATS: SeatAnchor[] = [
  { id: 'mtg-n1', label: 'North Seat 1', x: 33, y: 23, facing: 'S', kind: 'conference' },
  { id: 'mtg-n2', label: 'North Center', x: 50, y: 23, facing: 'S', kind: 'conference' },
  { id: 'mtg-n3', label: 'North Seat 3', x: 67, y: 23, facing: 'S', kind: 'conference' },
  { id: 'mtg-s1', label: 'South Seat 1', x: 33, y: 77, facing: 'N', kind: 'conference' },
  { id: 'mtg-s2', label: 'South Center', x: 50, y: 77, facing: 'N', kind: 'conference' },
  { id: 'mtg-s3', label: 'South Seat 3', x: 67, y: 77, facing: 'N', kind: 'conference' },
  { id: 'mtg-w', label: 'Head of Table', x: 17, y: 50, facing: 'E', kind: 'conference' },
  { id: 'mtg-e', label: 'East End Seat', x: 83, y: 50, facing: 'W', kind: 'conference' },
];

const CONFERENCE_SEATS: SeatAnchor[] = [
  { id: 'cnf-lead', label: 'Presenter Podium', x: 12, y: 50, facing: 'E', kind: 'conference', preferHost: true },
  { id: 'cnf-n1', label: 'Table North 1', x: 31, y: 19, facing: 'S', kind: 'conference' },
  { id: 'cnf-n2', label: 'Table North 2', x: 44, y: 19, facing: 'S', kind: 'conference' },
  { id: 'cnf-n3', label: 'Table North 3', x: 57, y: 19, facing: 'S', kind: 'conference' },
  { id: 'cnf-n4', label: 'Table North 4', x: 70, y: 19, facing: 'S', kind: 'conference' },
  { id: 'cnf-s1', label: 'Table South 1', x: 31, y: 81, facing: 'N', kind: 'conference' },
  { id: 'cnf-s2', label: 'Table South 2', x: 44, y: 81, facing: 'N', kind: 'conference' },
  { id: 'cnf-s3', label: 'Table South 3', x: 57, y: 81, facing: 'N', kind: 'conference' },
  { id: 'cnf-s4', label: 'Table South 4', x: 70, y: 81, facing: 'N', kind: 'conference' },
  { id: 'cnf-g1', label: 'Gallery North', x: 87, y: 27, facing: 'W', kind: 'visitor' },
  { id: 'cnf-g2', label: 'Gallery Center', x: 87, y: 50, facing: 'W', kind: 'visitor' },
  { id: 'cnf-g3', label: 'Gallery South', x: 87, y: 73, facing: 'W', kind: 'visitor' },
];

const COMMON_SEATS: SeatAnchor[] = [
  { id: 'com-sofa-1', label: 'Sofa Corner', x: 23, y: 30, facing: 'S', kind: 'sofa' },
  { id: 'com-sofa-2', label: 'Sofa Center', x: 36, y: 30, facing: 'S', kind: 'sofa' },
  { id: 'com-sofa-3', label: 'Sofa Right', x: 49, y: 30, facing: 'S', kind: 'sofa' },
  { id: 'com-sofa-4', label: 'Chaise Side', x: 17.5, y: 54, facing: 'E', kind: 'sofa' },
  { id: 'com-arm-1', label: 'Armchair Left', x: 32, y: 77, facing: 'N', kind: 'visitor' },
  { id: 'com-arm-2', label: 'Armchair Right', x: 48, y: 77, facing: 'N', kind: 'visitor' },
  { id: 'com-bar-1', label: 'Work Bar W1', x: 67, y: 37, facing: 'E', kind: 'stool' },
  { id: 'com-bar-2', label: 'Work Bar W2', x: 67, y: 63, facing: 'E', kind: 'stool' },
  { id: 'com-bar-3', label: 'Work Bar E1', x: 89, y: 37, facing: 'W', kind: 'stool' },
  { id: 'com-bar-4', label: 'Work Bar E2', x: 89, y: 63, facing: 'W', kind: 'stool' },
];

const VERANDA_SEATS: SeatAnchor[] = [
  { id: 'vrd-t1-w', label: 'West Bistro Left', x: 19, y: 42, facing: 'E', kind: 'cafe' },
  { id: 'vrd-t1-e', label: 'West Bistro Right', x: 43, y: 42, facing: 'W', kind: 'cafe' },
  { id: 'vrd-t2-w', label: 'East Bistro Left', x: 57, y: 42, facing: 'E', kind: 'cafe' },
  { id: 'vrd-t2-e', label: 'East Bistro Right', x: 81, y: 42, facing: 'W', kind: 'cafe' },
  { id: 'vrd-bench-1', label: 'Balcony Bench Left', x: 42, y: 76.5, facing: 'N', kind: 'bench' },
  { id: 'vrd-bench-2', label: 'Balcony Bench Right', x: 58, y: 76.5, facing: 'N', kind: 'bench' },
  { id: 'vrd-lounge', label: 'Terrace Lounge Chair', x: 16, y: 74, facing: 'E', kind: 'sofa' },
  { id: 'vrd-t1-n', label: 'West Bistro Top', x: 31, y: 23, facing: 'S', kind: 'cafe' },
  { id: 'vrd-t2-n', label: 'East Bistro Top', x: 69, y: 23, facing: 'S', kind: 'cafe' },
];

const CANTEEN_SEATS: SeatAnchor[] = [
  { id: 'cnt-t1-w', label: 'Cafe Table 1 Left', x: 11, y: 63, facing: 'E', kind: 'cafe' },
  { id: 'cnt-t1-e', label: 'Cafe Table 1 Right', x: 32, y: 63, facing: 'W', kind: 'cafe' },
  { id: 'cnt-t2-w', label: 'Cafe Table 2 Left', x: 39.5, y: 63, facing: 'E', kind: 'cafe' },
  { id: 'cnt-t2-e', label: 'Cafe Table 2 Right', x: 60.5, y: 63, facing: 'W', kind: 'cafe' },
  { id: 'cnt-t3-w', label: 'Cafe Table 3 Left', x: 68, y: 63, facing: 'E', kind: 'cafe' },
  { id: 'cnt-t3-e', label: 'Cafe Table 3 Right', x: 89, y: 63, facing: 'W', kind: 'cafe' },
  { id: 'cnt-bar-1', label: 'Espresso Bar 1', x: 26, y: 28, facing: 'N', kind: 'stool' },
  { id: 'cnt-bar-2', label: 'Espresso Bar 2', x: 50, y: 28, facing: 'N', kind: 'stool' },
  { id: 'cnt-bar-3', label: 'Espresso Bar 3', x: 74, y: 28, facing: 'N', kind: 'stool' },
  { id: 'cnt-t1-s', label: 'Cafe Table 1 South', x: 21.5, y: 81, facing: 'N', kind: 'cafe' },
  { id: 'cnt-t2-s', label: 'Cafe Table 2 South', x: 50, y: 81, facing: 'N', kind: 'cafe' },
  { id: 'cnt-t3-s', label: 'Cafe Table 3 South', x: 78.5, y: 81, facing: 'N', kind: 'cafe' },
];

export function resolveRoomSeatCount(
  room: Pick<RoomDTO, 'type'> & { seatCount?: number; capacity?: number },
): number {
  if (typeof room.seatCount === 'number' && room.seatCount >= 1) {
    return Math.min(40, Math.max(1, Math.round(room.seatCount)));
  }
  const fallback = getDefaultSeatCountForRoomType(room.type);
  if (typeof room.capacity === 'number' && room.capacity >= 1) {
    return Math.min(40, Math.max(1, Math.min(room.capacity, fallback)));
  }
  return fallback;
}

function generateDynamicSeats(
  room: Pick<RoomDTO, 'type' | 'slug' | 'name'> & { seatCount?: number; capacity?: number },
  targetCount: number,
  baseSeats: SeatAnchor[],
): SeatAnchor[] {
  if (targetCount <= baseSeats.length) {
    return baseSeats.slice(0, targetCount);
  }

  // Generate clean grid-based extra seats beyond the curated template so 2D & 3D always match exact seatCount
  const result: SeatAnchor[] = [...baseSeats];
  const extraNeeded = targetCount - baseSeats.length;
  const cols = Math.min(8, Math.max(4, Math.ceil(Math.sqrt(extraNeeded * 2))));
  const rows = Math.ceil(extraNeeded / cols);

  const kindByType: Record<RoomType, SeatKind> = {
    CABIN: 'visitor',
    WORK: 'desk',
    MEETING: 'conference',
    CONFERENCE: 'conference',
    COMMON: 'sofa',
    VERANDA: 'cafe',
    CANTEEN: 'cafe',
  };

  for (let i = 0; i < extraNeeded; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 14 + ((col + 0.5) / cols) * 72;
    const y = 22 + ((row + 0.5) / Math.max(1, rows)) * 56;
    const idx = baseSeats.length + i + 1;
    result.push({
      id: `${room.type.toLowerCase()}-seat-${idx}`,
      label: `Seat ${idx}`,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      facing: row % 2 === 0 ? 'S' : 'N',
      kind: kindByType[room.type],
    });
  }

  return result;
}

export function getRoomSeats(
  room: Pick<RoomDTO, 'type' | 'slug' | 'name'> & { seatCount?: number; capacity?: number },
): SeatAnchor[] {
  const count = resolveRoomSeatCount(room);
  let base: SeatAnchor[];
  switch (room.type) {
    case 'CABIN':
      base = CABIN_SEATS;
      break;
    case 'WORK': {
      const variant = resolveWorkVariant(room);
      if (variant === 'designer') base = WORK_DESIGNER_SEATS;
      else if (variant === 'marketing') base = WORK_MARKETING_SEATS;
      else base = WORK_DEVELOPER_SEATS;
      break;
    }
    case 'MEETING':
      base = MEETING_SEATS;
      break;
    case 'CONFERENCE':
      base = CONFERENCE_SEATS;
      break;
    case 'COMMON':
      base = COMMON_SEATS;
      break;
    case 'VERANDA':
      base = VERANDA_SEATS;
      break;
    case 'CANTEEN':
      base = CANTEEN_SEATS;
      break;
  }
  return generateDynamicSeats(room, count, base);
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function isLikelyCabinHost(room: Pick<RoomDTO, 'type' | 'slug' | 'name'>, person: PresenceStateDTO): boolean {
  if (room.type !== 'CABIN') return false;
  const roomKey = `${room.slug} ${room.name}`.toLowerCase();
  const roleKey = `${person.roleName} ${person.jobTitle}`.toLowerCase();
  if (roomKey.includes('ceo') && (roleKey.includes('ceo') || roleKey.includes('founder'))) return true;
  if (roomKey.includes('cto') && roleKey.includes('cto')) return true;
  if (roomKey.includes('hr') && (roleKey.includes('hr') || roleKey.includes('people'))) return true;
  return person.entryMode === 'DIRECT' && (roleKey.includes('ceo') || roleKey.includes('cto') || roleKey.includes('head') || roleKey.includes('director'));
}

export interface SeatAssignmentResult {
  seats: SeatAnchor[];
  occupantBySeatId: Record<string, PresenceStateDTO>;
  seatByMemberId: Record<string, SeatAnchor>;
  overflow: PresenceStateDTO[];
}

/**
 * Deterministically places room occupants into architectural chairs so people stay
 * anchored at their desks/chairs without jumping around, honors explicit user seat picks,
 * and seats cabin hosts behind the executive desk automatically.
 */
export function assignOccupantsToSeats(
  room: Pick<RoomDTO, 'id' | 'type' | 'slug' | 'name'> & { seatCount?: number; capacity?: number },
  occupants: PresenceStateDTO[],
  preferredSeatByMemberId: Record<string, string> = {},
): SeatAssignmentResult {
  const seats = getRoomSeats(room);
  const occupantBySeatId: Record<string, PresenceStateDTO> = {};
  const seatByMemberId: Record<string, SeatAnchor> = {};
  const overflow: PresenceStateDTO[] = [];

  if (occupants.length === 0) {
    return { seats, occupantBySeatId, seatByMemberId, overflow };
  }

  // Sort deterministically by membershipId so all viewers see consistent seating
  const ordered = [...occupants].sort((a, b) => a.membershipId.localeCompare(b.membershipId));
  const remaining: PresenceStateDTO[] = [];

  // Pass 1: Honor explicit seat preferences (local optimistic click OR realtime synced seatId)
  for (const person of ordered) {
    const wantedSeatId = preferredSeatByMemberId[person.membershipId] ?? person.seatId ?? undefined;
    if (wantedSeatId) {
      const seat = seats.find((s) => s.id === wantedSeatId);
      if (seat && !occupantBySeatId[seat.id]) {
        occupantBySeatId[seat.id] = person;
        seatByMemberId[person.membershipId] = seat;
        continue;
      }
    }
    remaining.push(person);
  }

  // Pass 2: Assign host/executive chair if open and a host is present
  const hostSeat = seats.find((s) => s.preferHost && !occupantBySeatId[s.id]);
  if (hostSeat) {
    const hostIndex = remaining.findIndex((p) => isLikelyCabinHost(room, p));
    if (hostIndex >= 0) {
      const [host] = remaining.splice(hostIndex, 1);
      if (host) {
        occupantBySeatId[hostSeat.id] = host;
        seatByMemberId[host.membershipId] = hostSeat;
      }
    }
  }

  // Pass 3: Deterministic hashed slot for everyone else (skipping host chair until others fill)
  const regularSeats = seats.filter((s) => !s.preferHost);
  const allFallbackSeats = [...regularSeats, ...seats.filter((s) => s.preferHost)];

  for (const person of remaining) {
    const pool = regularSeats.some((s) => !occupantBySeatId[s.id]) ? regularSeats : allFallbackSeats;
    const startIdx = stableHash(`${room.id}:${person.membershipId}`) % pool.length;
    let placed = false;

    for (let offset = 0; offset < pool.length; offset += 1) {
      const candidate = pool[(startIdx + offset) % pool.length]!;
      if (!occupantBySeatId[candidate.id]) {
        occupantBySeatId[candidate.id] = person;
        seatByMemberId[person.membershipId] = candidate;
        placed = true;
        break;
      }
    }

    if (!placed) {
      overflow.push(person);
    }
  }

  return { seats, occupantBySeatId, seatByMemberId, overflow };
}

export function getRoomTypeShortLabel(type: RoomType): string {
  switch (type) {
    case 'CABIN':
      return 'CABIN';
    case 'WORK':
      return 'WORK BAY';
    case 'MEETING':
      return 'MEETING';
    case 'CONFERENCE':
      return 'CONFERENCE';
    case 'COMMON':
      return 'LOUNGE';
    case 'VERANDA':
      return 'TERRACE';
    case 'CANTEEN':
      return 'CANTEEN';
  }
}
