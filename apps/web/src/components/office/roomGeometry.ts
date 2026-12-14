import {
  getDefaultSeatCountForRoomType,
  MAX_ROOM_SEATS,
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

export type Dynamic2DFurniture =
  | {
      kind: 'workbench';
      x: number;
      y: number;
      width: number;
      height: number;
      cols: number;
      facing: 'N' | 'S';
      dual?: boolean;
    }
  | {
      kind: 'exec-desk';
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      kind: 'conference-table';
      x: number;
      y: number;
      width: number;
      height: number;
      rx: number;
      hasHubs?: boolean;
    }
  | {
      kind: 'round-table';
      cx: number;
      cy: number;
      r: number;
      outdoor?: boolean;
    }
  | {
      kind: 'sofa';
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      kind: 'coffee-table';
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      kind: 'bar-counter';
      x: number;
      y: number;
      width: number;
      height: number;
      isEspresso?: boolean;
    }
  | {
      kind: 'terrace-bench';
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      kind: 'rug';
      x: number;
      y: number;
      width: number;
      height: number;
      color?: string;
    }
  | {
      kind: 'presentation-wall';
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      kind: 'whiteboard';
      x: number;
      y: number;
      width: number;
      height: number;
    }
  | {
      kind: 'plant';
      cx: number;
      cy: number;
      scale: number;
    };

export interface Room2DLayout {
  isDynamic: boolean;
  seats: SeatAnchor[];
  furniture: Dynamic2DFurniture[];
  chairScale: number;
  viewWidth: number;
  viewHeight: number;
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
    return Math.min(MAX_ROOM_SEATS, Math.max(1, Math.round(room.seatCount)));
  }
  const fallback = getDefaultSeatCountForRoomType(room.type);
  if (typeof room.capacity === 'number' && room.capacity >= 1) {
    return Math.min(MAX_ROOM_SEATS, Math.max(1, Math.min(room.capacity, fallback)));
  }
  return fallback;
}

const toPctX = (svgX: number, viewWidth = 400) => Math.round((svgX / viewWidth) * 1000) / 10;
const toPctY = (svgY: number, viewHeight = 260) => Math.round((svgY / viewHeight) * 1000) / 10;

/**
 * High-capacity 2D architectural layout (41–100 seats) rendered on an expanded 640×420
 * drafting canvas so all workstations, tables, gallery rows, and chairs remain crisp and
 * comfortably spaced with zero overlap.
 */
function buildMegaRoom2DLayout(
  room: Pick<RoomDTO, 'type' | 'slug' | 'name'>,
  count: number,
): Room2DLayout {
  const viewWidth = 640;
  const viewHeight = 420;
  const chairScale = count <= 64 ? 0.78 : 0.68;
  const seats: SeatAnchor[] = [];
  const furniture: Dynamic2DFurniture[] = [];

  const pushSeat = (
    id: string,
    label: string,
    svgX: number,
    svgY: number,
    facing: SeatFacing,
    kind: SeatKind,
    preferHost?: boolean,
  ) => {
    seats.push({
      id,
      label,
      x: toPctX(svgX, viewWidth),
      y: toPctY(svgY, viewHeight),
      facing,
      kind,
      ...(preferHost ? { preferHost: true } : {}),
    });
  };

  // 1. WORK HALL (41–100 seats: 3 or 4 back-to-back workbench pods = 6 or 8 rows)
  if (room.type === 'WORK') {
    const variant = resolveWorkVariant(room);
    const numRows = count <= 64 ? 6 : 8;
    const cols = Math.ceil(count / numRows);
    const xMargin = 24;
    const usableW = viewWidth - xMargin * 2;
    const deskW = usableW / cols;

    furniture.push(
      { kind: 'whiteboard', x: 7, y: 110, width: 7, height: 200 },
      { kind: 'plant', cx: 622, cy: 22, scale: 0.78 },
      { kind: 'plant', cx: 622, cy: 398, scale: 0.75 },
    );

    const podCount = numRows / 2;
    const podPitch = (viewHeight - 20) / podCount;
    const benchH = numRows === 6 ? 24 : 20;
    const chairOffset = numRows === 6 ? 38 : 32;

    const basePerRow = Math.floor(count / numRows);
    const extraRowSeats = count % numRows;
    let created = 0;

    for (let r = 0; r < numRows; r += 1) {
      const inRow = basePerRow + (r < extraRowSeats ? 1 : 0);
      if (inRow <= 0) break;
      const podIdx = Math.floor(r / 2);
      const isNorth = r % 2 === 0;
      const podCenterY = 10 + (podIdx + 0.5) * podPitch;
      const benchY = isNorth ? podCenterY - benchH - 1 : podCenterY + 1;
      const chairY = isNorth ? podCenterY - chairOffset : podCenterY + chairOffset;
      const facing: 'N' | 'S' = isNorth ? 'S' : 'N';
      const benchWidth = inRow * deskW;
      const startX = viewWidth / 2 - benchWidth / 2;

      furniture.push({
        kind: 'workbench',
        x: startX,
        y: benchY,
        width: benchWidth,
        height: benchH,
        cols: inRow,
        facing,
        dual: variant === 'developer',
      });

      for (let c = 0; c < inRow; c += 1) {
        created += 1;
        pushSeat(
          `work-seat-${created}`,
          `Workstation ${created}`,
          startX + (c + 0.5) * deskW,
          chairY,
          facing,
          'desk',
        );
      }
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // 2. MEETING & CONFERENCE AUDITORIUM (41–100 seats: boardroom table + multi-column gallery)
  if (room.type === 'MEETING' || room.type === 'CONFERENCE') {
    const isConf = room.type === 'CONFERENCE';
    const tableSeats = isConf ? 20 : 16;
    const gallerySeats = Math.max(0, count - tableSeats);
    const northCount = Math.ceil((tableSeats - 2) / 2);
    const southCount = tableSeats - 2 - northCount;

    const tableLeft = 50;
    const tableW = 236;
    const tableH = 116;
    const tableCenterX = tableLeft + tableW / 2;
    const tableCenterY = viewHeight / 2;

    furniture.push(
      { kind: 'presentation-wall', x: 8, y: 76, width: 8, height: 268 },
      {
        kind: 'rug',
        x: tableLeft - 16,
        y: 108,
        width: tableW + 32,
        height: 204,
        color: '#EBE9E2',
      },
      {
        kind: 'conference-table',
        x: tableCenterX,
        y: tableCenterY,
        width: tableW,
        height: tableH,
        rx: isConf ? 24 : 36,
        hasHubs: true,
      },
      { kind: 'plant', cx: 622, cy: 24, scale: 0.78 },
      { kind: 'plant', cx: 622, cy: 396, scale: 0.78 },
    );

    pushSeat(
      `${room.type.toLowerCase()}-head`,
      isConf ? 'Presenter Seat' : 'Head of Table',
      tableLeft - 18,
      tableCenterY,
      'E',
      'conference',
      isConf,
    );

    const sideInset = 14;
    const sideSpan = tableW - sideInset * 2;
    for (let i = 0; i < northCount; i += 1) {
      const sx =
        northCount === 1
          ? tableCenterX
          : tableLeft + sideInset + (i / (northCount - 1)) * sideSpan;
      pushSeat(
        `${room.type.toLowerCase()}-n-${i + 1}`,
        `North Seat ${i + 1}`,
        sx,
        tableCenterY - tableH / 2 - 20,
        'S',
        'conference',
      );
    }

    for (let i = 0; i < southCount; i += 1) {
      const sx =
        southCount === 1
          ? tableCenterX
          : tableLeft + sideInset + (i / (southCount - 1)) * sideSpan;
      pushSeat(
        `${room.type.toLowerCase()}-s-${i + 1}`,
        `South Seat ${i + 1}`,
        sx,
        tableCenterY + tableH / 2 + 20,
        'N',
        'conference',
      );
    }

    pushSeat(
      `${room.type.toLowerCase()}-foot`,
      'East End Seat',
      tableLeft + tableW + 18,
      tableCenterY,
      'W',
      'conference',
    );

    if (gallerySeats > 0) {
      const gCols = Math.max(4, Math.ceil(Math.sqrt(gallerySeats * 0.8)));
      const perCol = Math.ceil(gallerySeats / gCols);
      const galLeft = 336;
      const galRight = 608;
      const galTop = 34;
      const galBottom = viewHeight - 34;
      let gIdx = 0;

      for (let col = 0; col < gCols; col += 1) {
        const countInCol = Math.min(perCol, gallerySeats - gIdx);
        const gx =
          gCols === 1
            ? (galLeft + galRight) / 2
            : galLeft + (col / (gCols - 1)) * (galRight - galLeft);
        for (let r = 0; r < countInCol; r += 1) {
          const gy =
            countInCol === 1
              ? tableCenterY
              : galTop + (r / (countInCol - 1)) * (galBottom - galTop);
          gIdx += 1;
          pushSeat(
            `${room.type.toLowerCase()}-gal-${gIdx}`,
            `Gallery Seat ${gIdx}`,
            gx,
            gy,
            'W',
            'visitor',
          );
        }
      }
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // 3. EXECUTIVE CABIN SUITE (41–100 seats: West Executive Bay + 2-Row Briefing Hall)
  if (room.type === 'CABIN') {
    const extraSeats = Math.max(0, count - 3);
    const tableCols = extraSeats <= 64 ? 3 : 4;
    const tableRows = 2;
    const numTables = tableCols * tableRows;

    furniture.push(
      { kind: 'rug', x: 18, y: 122, width: 124, height: 176, color: '#E7DEC9' },
      { kind: 'exec-desk', x: 80, y: 210, width: 84, height: 40 },
      { kind: 'plant', cx: 28, cy: 28, scale: 0.82 },
      { kind: 'plant', cx: 620, cy: 28, scale: 0.78 },
    );

    pushSeat('cab-exec', 'Executive Chair', 80, 170, 'S', 'executive', true);
    pushSeat('cab-vis-1', 'Visitor Chair 1', 58, 250, 'N', 'visitor');
    pushSeat('cab-vis-2', 'Visitor Chair 2', 102, 250, 'N', 'visitor');

    const tableCentersX =
      tableCols === 3 ? [232, 386, 540] : [218, 332, 446, 560];
    const rowCentersY = [110, 310];
    const tableW = 28;
    const chairOffset = 25;
    const basePerTable = Math.floor(extraSeats / numTables);
    const rem = extraSeats % numTables;
    let seatNum = 3;

    for (let t = 0; t < numTables; t += 1) {
      const rIdx = Math.floor(t / tableCols);
      const cIdx = t % tableCols;
      const seatsHere = basePerTable + (t < rem ? 1 : 0);
      const leftCount = Math.ceil(seatsHere / 2);
      const rightCount = seatsHere - leftCount;
      const maxSide = Math.max(1, leftCount, rightCount);
      const tableH = Math.max(88, Math.min(168, maxSide * 26 + 12));
      const tx = tableCentersX[cIdx]!;
      const ty = rowCentersY[rIdx]!;

      furniture.push({
        kind: 'conference-table',
        x: tx,
        y: ty,
        width: tableW,
        height: tableH,
        rx: 7,
      });

      const yTop = ty - tableH / 2 + 14;
      const yBottom = ty + tableH / 2 - 14;

      for (let i = 0; i < leftCount; i += 1) {
        seatNum += 1;
        const sy =
          leftCount === 1 ? ty : yTop + (i / (leftCount - 1)) * (yBottom - yTop);
        pushSeat(
          `cab-seat-${seatNum}`,
          `Briefing Seat ${seatNum}`,
          tx - chairOffset,
          sy,
          'E',
          'conference',
        );
      }
      for (let i = 0; i < rightCount; i += 1) {
        seatNum += 1;
        const sy =
          rightCount === 1 ? ty : yTop + (i / (rightCount - 1)) * (yBottom - yTop);
        pushSeat(
          `cab-seat-${seatNum}`,
          `Briefing Seat ${seatNum}`,
          tx + chairOffset,
          sy,
          'W',
          'conference',
        );
      }
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // 4. COMMON LOUNGE ATRIUM (41–100 seats: 3 Lounge Clusters + 2-Row Coworking Bars)
  if (room.type === 'COMMON') {
    const loungeClusters = count >= 65 ? 3 : 2;
    const loungeSeats = loungeClusters * 5;
    const barSeats = Math.max(0, count - loungeSeats);
    const islandRows = 2;
    const islandCols = barSeats <= 48 ? 3 : 4;
    const barIslands = islandRows * islandCols;

    furniture.push(
      { kind: 'plant', cx: 622, cy: 24, scale: 0.78 },
      { kind: 'plant', cx: 24, cy: 398, scale: 0.75 },
    );

    const clusterYs = loungeClusters === 3 ? [78, 210, 342] : [126, 294];
    clusterYs.forEach((cy, cIdx) => {
      furniture.push(
        { kind: 'rug', x: 18, y: cy - 52, width: 132, height: 104, color: '#E7DFD0' },
        { kind: 'sofa', x: 28, y: cy - 42, width: 112, height: 22 },
        { kind: 'coffee-table', x: 48, y: cy - 11, width: 72, height: 22 },
      );

      [48, 84, 120].forEach((sx, idx) => {
        pushSeat(
          `com-sofa-${cIdx * 3 + idx + 1}`,
          `Lounge Sofa ${cIdx * 3 + idx + 1}`,
          sx,
          cy - 30,
          'S',
          'sofa',
        );
      });
      [60, 108].forEach((ax, idx) => {
        pushSeat(
          `com-arm-${cIdx * 2 + idx + 1}`,
          `Lounge Chair ${cIdx * 2 + idx + 1}`,
          ax,
          cy + 28,
          'N',
          'visitor',
        );
      });
    });

    const islandXs = islandCols === 3 ? [238, 390, 542] : [220, 334, 448, 562];
    const rowYs = [110, 310];
    const basePerIsland = Math.floor(barSeats / barIslands);
    const rem = barSeats % barIslands;
    let barNum = 0;

    for (let island = 0; island < barIslands; island += 1) {
      const rIdx = Math.floor(island / islandCols);
      const cIdx = island % islandCols;
      const stoolsHere = basePerIsland + (island < rem ? 1 : 0);
      const westCount = Math.ceil(stoolsHere / 2);
      const eastCount = stoolsHere - westCount;
      const maxSide = Math.max(1, westCount, eastCount);
      const barH = Math.max(88, Math.min(168, maxSide * 28 + 14));
      const bx = islandXs[cIdx]!;
      const by = rowYs[rIdx]!;

      furniture.push({
        kind: 'bar-counter',
        x: bx - 12,
        y: by - barH / 2,
        width: 24,
        height: barH,
      });

      const yTop = by - barH / 2 + 15;
      const yBottom = by + barH / 2 - 15;

      for (let i = 0; i < westCount; i += 1) {
        barNum += 1;
        const sy =
          westCount === 1 ? by : yTop + (i / (westCount - 1)) * (yBottom - yTop);
        pushSeat(`com-bar-${barNum}`, `Work Bar ${barNum}`, bx - 23, sy, 'E', 'stool');
      }
      for (let i = 0; i < eastCount; i += 1) {
        barNum += 1;
        const sy =
          eastCount === 1 ? by : yTop + (i / (eastCount - 1)) * (yBottom - yTop);
        pushSeat(`com-bar-${barNum}`, `Work Bar ${barNum}`, bx + 23, sy, 'W', 'stool');
      }
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // 5. CANTEEN DINING HALL (41–100 seats: Espresso Bar + Multi-Row Cafe Grid)
  if (room.type === 'CANTEEN') {
    const barSeats = Math.min(10, Math.max(6, Math.floor(count * 0.14)));
    const tableSeats = Math.max(0, count - barSeats);
    const tablesNeeded = Math.max(1, Math.ceil(tableSeats / 4));
    const rows = tablesNeeded <= 12 ? 2 : tablesNeeded <= 18 ? 3 : 4;
    const cols = Math.ceil(tablesNeeded / rows);

    furniture.push(
      { kind: 'bar-counter', x: 30, y: 12, width: 580, height: 32, isEspresso: true },
      { kind: 'plant', cx: 620, cy: 400, scale: 0.78 },
    );

    for (let i = 0; i < barSeats; i += 1) {
      const sx = 68 + (i / Math.max(1, barSeats - 1)) * 504;
      pushSeat(`cnt-bar-${i + 1}`, `Espresso Bar ${i + 1}`, sx, 58, 'N', 'stool');
    }

    const areaTop = 82;
    const areaHeight = viewHeight - areaTop - 16;
    const rowPitch = areaHeight / rows;
    const tableR = rows >= 4 ? 14 : 16;
    const offset = rows >= 4 ? 16.5 : 18.5;
    let placed = 0;

    for (let t = 0; t < tablesNeeded; t += 1) {
      const row = Math.floor(t / cols);
      const col = t % cols;
      const inRow = row === rows - 1 ? tablesNeeded - row * cols : cols;
      const cellW = (viewWidth - 48) / inRow;
      const cx = 24 + (col + 0.5) * cellW;
      const cy = areaTop + (row + 0.5) * rowPitch;

      furniture.push({ kind: 'round-table', cx, cy, r: tableR });

      const seatsHere = Math.min(4, tableSeats - placed);
      const spots: Array<[number, number, SeatFacing]> =
        seatsHere === 1
          ? [[-offset, 0, 'E']]
          : seatsHere === 2
            ? [
                [-offset, 0, 'E'],
                [offset, 0, 'W'],
              ]
            : seatsHere === 3
              ? [
                  [-offset, -offset * 0.65, 'S'],
                  [offset, -offset * 0.65, 'S'],
                  [0, offset * 1.15, 'N'],
                ]
              : [
                  [-offset, -offset, 'S'],
                  [offset, -offset, 'S'],
                  [-offset, offset, 'N'],
                  [offset, offset, 'N'],
                ];

      spots.forEach(([dx, dy, facing], idx) => {
        placed += 1;
        pushSeat(
          `cnt-cafe-${placed}`,
          `Cafe Table ${t + 1} · Seat ${idx + 1}`,
          cx + dx,
          cy + dy,
          facing,
          'cafe',
        );
      });
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // 6. VERANDA / ROOFTOP TERRACE (41–100 seats: Multi-Row Outdoor Bistros + Wide Timber Bench)
  const benchSeats = Math.min(8, Math.max(4, Math.floor(count * 0.1)));
  const bistroSeats = Math.max(1, count - benchSeats);
  const tablesNeeded = Math.max(1, Math.ceil(bistroSeats / 4));
  const rows = tablesNeeded <= 12 ? 2 : tablesNeeded <= 18 ? 3 : 4;
  const cols = Math.ceil(tablesNeeded / rows);

  furniture.push(
    { kind: 'plant', cx: 22, cy: 26, scale: 0.8 },
    { kind: 'plant', cx: 618, cy: 26, scale: 0.8 },
    { kind: 'plant', cx: 26, cy: 382, scale: 0.85 },
    { kind: 'plant', cx: 614, cy: 382, scale: 0.85 },
    { kind: 'terrace-bench', x: 112, y: 368, width: 416, height: 22 },
  );

  const areaTop = 20;
  const areaHeight = 334;
  const rowPitch = areaHeight / rows;
  const tableR = rows >= 4 ? 14 : 16;
  const offset = rows >= 4 ? 16.5 : 18.5;
  let placed = 0;

  for (let t = 0; t < tablesNeeded; t += 1) {
    const row = Math.floor(t / cols);
    const col = t % cols;
    const inRow = row === rows - 1 ? tablesNeeded - row * cols : cols;
    const cellW = (viewWidth - 52) / inRow;
    const cx = 26 + (col + 0.5) * cellW;
    const cy = areaTop + (row + 0.5) * rowPitch;

    furniture.push({ kind: 'round-table', cx, cy, r: tableR, outdoor: true });

    const seatsHere = Math.min(4, bistroSeats - placed);
    const spots: Array<[number, number, SeatFacing]> =
      seatsHere === 1
        ? [[-offset, 0, 'E']]
        : seatsHere === 2
          ? [
              [-offset, 0, 'E'],
              [offset, 0, 'W'],
            ]
          : seatsHere === 3
            ? [
                [-offset, -offset * 0.65, 'S'],
                [offset, -offset * 0.65, 'S'],
                [0, offset * 1.15, 'N'],
              ]
            : [
                [-offset, -offset, 'S'],
                [offset, -offset, 'S'],
                [-offset, offset, 'N'],
                [offset, offset, 'N'],
              ];

    spots.forEach(([dx, dy, facing], idx) => {
      placed += 1;
      pushSeat(
        `vrd-bistro-${placed}`,
        `Bistro Table ${t + 1} · Seat ${idx + 1}`,
        cx + dx,
        cy + dy,
        facing,
        'cafe',
      );
    });
  }

  for (let i = 0; i < benchSeats; i += 1) {
    const bx = 142 + (i / Math.max(1, benchSeats - 1)) * 356;
    pushSeat(`vrd-bench-${i + 1}`, `Terrace Bench ${i + 1}`, bx, 379, 'N', 'bench');
  }

  return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
}

function getBaseSeatsForRoom(
  room: Pick<RoomDTO, 'type' | 'slug' | 'name'>,
): SeatAnchor[] {
  switch (room.type) {
    case 'CABIN':
      return CABIN_SEATS;
    case 'WORK': {
      const variant = resolveWorkVariant(room);
      if (variant === 'designer') return WORK_DESIGNER_SEATS;
      if (variant === 'marketing') return WORK_MARKETING_SEATS;
      return WORK_DEVELOPER_SEATS;
    }
    case 'MEETING':
      return MEETING_SEATS;
    case 'CONFERENCE':
      return CONFERENCE_SEATS;
    case 'COMMON':
      return COMMON_SEATS;
    case 'VERANDA':
      return VERANDA_SEATS;
    case 'CANTEEN':
      return CANTEEN_SEATS;
  }
}

/**
 * Generates a clean, non-overlapping 2D architectural plan (furniture + exact seat anchors)
 * whenever `seatCount` exceeds the room's handcrafted default template (up to 100 seats).
 */
export function getRoom2DLayout(
  room: Pick<RoomDTO, 'type' | 'slug' | 'name'> & { seatCount?: number; capacity?: number },
): Room2DLayout {
  const count = resolveRoomSeatCount(room);
  const base = getBaseSeatsForRoom(room);

  if (count <= base.length) {
    return {
      isDynamic: false,
      seats: base.slice(0, count),
      furniture: [],
      chairScale: 1,
      viewWidth: 400,
      viewHeight: 260,
    };
  }

  if (count > 40) {
    return buildMegaRoom2DLayout(room, count);
  }

  const viewWidth = 400;
  const viewHeight = 260;
  const chairScale = count <= 16 ? 0.84 : count <= 26 ? 0.72 : 0.62;
  const seats: SeatAnchor[] = [];
  const furniture: Dynamic2DFurniture[] = [];

  const pushSeat = (
    id: string,
    label: string,
    svgX: number,
    svgY: number,
    facing: SeatFacing,
    kind: SeatKind,
    preferHost?: boolean,
  ) => {
    seats.push({
      id,
      label,
      x: toPctX(svgX),
      y: toPctY(svgY),
      facing,
      kind,
      ...(preferHost ? { preferHost: true } : {}),
    });
  };

  // =========================================================================
  // 1. WORK ROOM (13–40 seats: clean 2-row or 4-row back-to-back workbenches)
  // =========================================================================
  if (room.type === 'WORK') {
    const variant = resolveWorkVariant(room);
    const numRows = count <= 16 ? 2 : 4;
    const cols = Math.ceil(count / numRows);
    const xMargin = 22;
    const usableW = 400 - xMargin * 2;
    const deskW = usableW / cols;

    furniture.push(
      { kind: 'whiteboard', x: 6, y: 68, width: 6, height: 124 },
      { kind: 'plant', cx: 386, cy: 20, scale: 0.7 },
      { kind: 'plant', cx: 386, cy: 240, scale: 0.65 },
    );

    const rowSpecs: Array<{
      chairY: number;
      benchY: number;
      benchH: number;
      facing: 'N' | 'S';
    }> =
      numRows === 2
        ? [
            { chairY: 66, benchY: 88, benchH: 36, facing: 'S' },
            { chairY: 194, benchY: 136, benchH: 36, facing: 'N' },
          ]
        : [
            { chairY: 28, benchY: 42, benchH: 25, facing: 'S' },
            { chairY: 108, benchY: 69, benchH: 25, facing: 'N' },
            { chairY: 152, benchY: 166, benchH: 25, facing: 'S' },
            { chairY: 232, benchY: 193, benchH: 25, facing: 'N' },
          ];

    let created = 0;
    const basePerRow = Math.floor(count / numRows);
    const extraRowSeats = count % numRows;
    for (let r = 0; r < numRows; r += 1) {
      const inRow = basePerRow + (r < extraRowSeats ? 1 : 0);
      if (inRow <= 0) break;
      const spec = rowSpecs[r]!;
      const benchWidth = inRow * deskW;
      const startX = 200 - benchWidth / 2;

      furniture.push({
        kind: 'workbench',
        x: startX,
        y: spec.benchY,
        width: benchWidth,
        height: spec.benchH,
        cols: inRow,
        facing: spec.facing,
        dual: variant === 'developer',
      });

      for (let c = 0; c < inRow; c += 1) {
        const cx = startX + (c + 0.5) * deskW;
        created += 1;
        pushSeat(
          `work-seat-${created}`,
          `Workstation ${created}`,
          cx,
          spec.chairY,
          spec.facing,
          'desk',
        );
      }
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // =========================================================================
  // 2. MEETING & CONFERENCE (9–40 seats: scaled boardroom table + gallery rows)
  // =========================================================================
  if (room.type === 'MEETING' || room.type === 'CONFERENCE') {
    const isConf = room.type === 'CONFERENCE';
    const hasGallery = count > 16;
    const tableSeats = Math.min(count, 16);
    const gallerySeats = Math.max(0, count - tableSeats);

    const hasHead = tableSeats >= 4;
    const hasFoot = tableSeats >= 6;
    const sideTotal = tableSeats - (hasHead ? 1 : 0) - (hasFoot ? 1 : 0);
    const northCount = Math.ceil(sideTotal / 2);
    const southCount = sideTotal - northCount;

    const tableLeft = hasGallery ? 46 : 66;
    const tableW = hasGallery ? 180 : 268;
    const tableH = 92;
    const tableCenterX = tableLeft + tableW / 2;
    const tableCenterY = 130;

    furniture.push(
      { kind: 'presentation-wall', x: 7, y: 42, width: 7, height: 176 },
      {
        kind: 'rug',
        x: tableLeft - 14,
        y: 42,
        width: tableW + 28,
        height: 176,
        color: '#EBE9E2',
      },
      {
        kind: 'conference-table',
        x: tableCenterX,
        y: tableCenterY,
        width: tableW,
        height: tableH,
        rx: isConf ? 20 : 30,
        hasHubs: true,
      },
      { kind: 'plant', cx: 386, cy: 20, scale: 0.7 },
      { kind: 'plant', cx: 386, cy: 240, scale: 0.7 },
    );

    if (hasHead) {
      pushSeat(
        `${room.type.toLowerCase()}-head`,
        isConf ? 'Presenter Seat' : 'Head of Table',
        tableLeft - 16,
        tableCenterY,
        'E',
        'conference',
        isConf,
      );
    }

    const sideInset = 14;
    const sideSpan = Math.max(0, tableW - sideInset * 2);
    for (let i = 0; i < northCount; i += 1) {
      const sx =
        northCount === 1
          ? tableCenterX
          : tableLeft + sideInset + (i / (northCount - 1)) * sideSpan;
      pushSeat(
        `${room.type.toLowerCase()}-n-${i + 1}`,
        `North Seat ${i + 1}`,
        sx,
        tableCenterY - tableH / 2 - 19,
        'S',
        'conference',
      );
    }

    for (let i = 0; i < southCount; i += 1) {
      const sx =
        southCount === 1
          ? tableCenterX
          : tableLeft + sideInset + (i / (southCount - 1)) * sideSpan;
      pushSeat(
        `${room.type.toLowerCase()}-s-${i + 1}`,
        `South Seat ${i + 1}`,
        sx,
        tableCenterY + tableH / 2 + 19,
        'N',
        'conference',
      );
    }

    if (hasFoot) {
      pushSeat(
        `${room.type.toLowerCase()}-foot`,
        'East End Seat',
        tableLeft + tableW + 16,
        tableCenterY,
        'W',
        'conference',
      );
    }

    if (gallerySeats > 0) {
      const gCols =
        gallerySeats <= 6 ? 1 : gallerySeats <= 12 ? 2 : gallerySeats <= 18 ? 3 : 4;
      const perCol = Math.ceil(gallerySeats / gCols);
      const galLeft = 274;
      const galRight = 374;
      const galTop = 36;
      const galBottom = 224;
      let gIdx = 0;

      for (let col = 0; col < gCols; col += 1) {
        const countInCol = Math.min(perCol, gallerySeats - gIdx);
        const gx =
          gCols === 1 ? (galLeft + galRight) / 2 : galLeft + (col / (gCols - 1)) * (galRight - galLeft);
        for (let r = 0; r < countInCol; r += 1) {
          const gy =
            countInCol === 1
              ? 130
              : galTop + (r / (countInCol - 1)) * (galBottom - galTop);
          gIdx += 1;
          pushSeat(
            `${room.type.toLowerCase()}-gal-${gIdx}`,
            `Gallery Seat ${gIdx}`,
            gx,
            gy,
            'W',
            'visitor',
          );
        }
      }
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // =========================================================================
  // 3. CABIN (7–40 seats: West Executive Bay + East Briefing Tables)
  // =========================================================================
  if (room.type === 'CABIN') {
    const extraSeats = Math.max(0, count - 3);
    const numTables = extraSeats <= 14 ? 1 : extraSeats <= 26 ? 2 : 3;

    furniture.push(
      { kind: 'rug', x: 14, y: 44, width: 108, height: 172, color: '#E7DEC9' },
      { kind: 'exec-desk', x: 68, y: 118, width: 76, height: 36 },
      { kind: 'plant', cx: 26, cy: 26, scale: 0.72 },
      { kind: 'plant', cx: 386, cy: 24, scale: 0.7 },
    );

    pushSeat('cab-exec', 'Executive Chair', 68, 82, 'S', 'executive', true);
    pushSeat('cab-vis-1', 'Visitor Chair 1', 50, 154, 'N', 'visitor');
    pushSeat('cab-vis-2', 'Visitor Chair 2', 86, 154, 'N', 'visitor');

    const tableCenters =
      numTables === 1 ? [262] : numTables === 2 ? [202, 326] : [180, 264, 348];
    const tableW = numTables === 3 ? 24 : 32;
    const chairOffset = numTables === 3 ? 21 : 27;
    const basePerTable = Math.floor(extraSeats / numTables);
    const rem = extraSeats % numTables;

    let seatNum = 3;
    for (let t = 0; t < numTables; t += 1) {
      const seatsHere = basePerTable + (t < rem ? 1 : 0);
      const leftCount = Math.ceil(seatsHere / 2);
      const rightCount = seatsHere - leftCount;
      const maxSide = Math.max(1, leftCount, rightCount);
      const tableH = Math.max(72, Math.min(206, maxSide * 30 + 14));
      const tx = tableCenters[t]!;

      furniture.push({
        kind: 'conference-table',
        x: tx,
        y: 130,
        width: tableW,
        height: tableH,
        rx: 7,
      });

      const yTop = 130 - tableH / 2 + 16;
      const yBottom = 130 + tableH / 2 - 16;

      for (let i = 0; i < leftCount; i += 1) {
        seatNum += 1;
        const sy =
          leftCount === 1 ? 130 : yTop + (i / (leftCount - 1)) * (yBottom - yTop);
        pushSeat(
          `cab-seat-${seatNum}`,
          `Briefing Seat ${seatNum}`,
          tx - chairOffset,
          sy,
          'E',
          'conference',
        );
      }
      for (let i = 0; i < rightCount; i += 1) {
        seatNum += 1;
        const sy =
          rightCount === 1 ? 130 : yTop + (i / (rightCount - 1)) * (yBottom - yTop);
        pushSeat(
          `cab-seat-${seatNum}`,
          `Briefing Seat ${seatNum}`,
          tx + chairOffset,
          sy,
          'W',
          'conference',
        );
      }
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // =========================================================================
  // 4. COMMON ROOM / LOUNGE (11–40 seats: Lounge Cluster(s) + Bar Islands)
  // =========================================================================
  if (room.type === 'COMMON') {
    const loungeClusters = count >= 24 ? 2 : 1;
    const loungeSeats = loungeClusters * 5;
    const barSeats = Math.max(0, count - loungeSeats);
    const barIslands = barSeats <= 12 ? 1 : barSeats <= 22 ? 2 : 3;

    furniture.push(
      { kind: 'plant', cx: 386, cy: 20, scale: 0.72 },
      { kind: 'plant', cx: 22, cy: 242, scale: 0.68 },
    );

    const clusterYs = loungeClusters === 1 ? [130] : [70, 190];
    clusterYs.forEach((cy, cIdx) => {
      furniture.push(
        { kind: 'rug', x: 16, y: cy - 52, width: 122, height: 104, color: '#E7DFD0' },
        { kind: 'sofa', x: 26, y: cy - 42, width: 102, height: 22 },
        { kind: 'coffee-table', x: 44, y: cy - 11, width: 66, height: 22 },
      );

      [45, 77, 109].forEach((sx, idx) => {
        pushSeat(
          `com-sofa-${cIdx * 3 + idx + 1}`,
          `Lounge Sofa ${cIdx * 3 + idx + 1}`,
          sx,
          cy - 30,
          'S',
          'sofa',
        );
      });
      [56, 98].forEach((ax, idx) => {
        pushSeat(
          `com-arm-${cIdx * 2 + idx + 1}`,
          `Lounge Chair ${cIdx * 2 + idx + 1}`,
          ax,
          cy + 28,
          'N',
          'visitor',
        );
      });
    });

    if (barSeats > 0) {
      const islandXs =
        barIslands === 1 ? [270] : barIslands === 2 ? [212, 328] : [194, 272, 350];
      const basePerIsland = Math.floor(barSeats / barIslands);
      const rem = barSeats % barIslands;
      let barNum = 0;

      for (let island = 0; island < barIslands; island += 1) {
        const stoolsHere = basePerIsland + (island < rem ? 1 : 0);
        const westCount = Math.ceil(stoolsHere / 2);
        const eastCount = stoolsHere - westCount;
        const maxSide = Math.max(1, westCount, eastCount);
        const barH = Math.max(82, Math.min(204, maxSide * 34 + 16));
        const bx = islandXs[island]!;

        furniture.push({
          kind: 'bar-counter',
          x: bx - 11,
          y: 130 - barH / 2,
          width: 22,
          height: barH,
        });

        const yTop = 130 - barH / 2 + 16;
        const yBottom = 130 + barH / 2 - 16;

        for (let i = 0; i < westCount; i += 1) {
          barNum += 1;
          const sy =
            westCount === 1 ? 130 : yTop + (i / (westCount - 1)) * (yBottom - yTop);
          pushSeat(`com-bar-${barNum}`, `Work Bar ${barNum}`, bx - 21, sy, 'E', 'stool');
        }
        for (let i = 0; i < eastCount; i += 1) {
          barNum += 1;
          const sy =
            eastCount === 1 ? 130 : yTop + (i / (eastCount - 1)) * (yBottom - yTop);
          pushSeat(`com-bar-${barNum}`, `Work Bar ${barNum}`, bx + 21, sy, 'W', 'stool');
        }
      }
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // =========================================================================
  // 5. CANTEEN (13–40 seats: Espresso Bar + Grid of Round Cafe Tables)
  // =========================================================================
  if (room.type === 'CANTEEN') {
    const barSeats = Math.min(6, Math.max(3, Math.floor(count * 0.18)));
    const tableSeats = Math.max(0, count - barSeats);
    const tablesNeeded = Math.max(1, Math.ceil(tableSeats / 4));
    const rows = tablesNeeded <= 5 ? 1 : 2;
    const cols = Math.ceil(tablesNeeded / rows);

    furniture.push(
      { kind: 'bar-counter', x: 24, y: 10, width: 352, height: 32, isEspresso: true },
      { kind: 'plant', cx: 384, cy: 242, scale: 0.72 },
    );

    for (let i = 0; i < barSeats; i += 1) {
      const sx = barSeats === 1 ? 200 : 62 + (i / (barSeats - 1)) * 276;
      pushSeat(`cnt-bar-${i + 1}`, `Espresso Bar ${i + 1}`, sx, 54, 'N', 'stool');
    }

    const rowYs = rows === 1 ? [164] : [122, 206];
    const tableR = rows === 1 ? 19 : 14.5;
    const offset = rows === 1 ? 21 : 17;
    let placed = 0;

    for (let t = 0; t < tablesNeeded; t += 1) {
      const row = Math.floor(t / cols);
      const col = t % cols;
      const inRow = row === rows - 1 ? tablesNeeded - row * cols : cols;
      const cellW = 356 / inRow;
      const cx = 22 + (col + 0.5) * cellW;
      const cy = rowYs[row]!;

      furniture.push({ kind: 'round-table', cx, cy, r: tableR });

      const seatsHere = Math.min(4, tableSeats - placed);
      const spots: Array<[number, number, SeatFacing]> =
        seatsHere === 1
          ? [[-offset, 0, 'E']]
          : seatsHere === 2
            ? [
                [-offset, 0, 'E'],
                [offset, 0, 'W'],
              ]
            : seatsHere === 3
              ? [
                  [-offset, -offset * 0.65, 'S'],
                  [offset, -offset * 0.65, 'S'],
                  [0, offset * 1.15, 'N'],
                ]
              : [
                  [-offset, -offset, 'S'],
                  [offset, -offset, 'S'],
                  [-offset, offset, 'N'],
                  [offset, offset, 'N'],
                ];

      spots.forEach(([dx, dy, facing], idx) => {
        placed += 1;
        pushSeat(
          `cnt-cafe-${placed}`,
          `Cafe Table ${t + 1} · Seat ${idx + 1}`,
          cx + dx,
          cy + dy,
          facing,
          'cafe',
        );
      });
    }

    return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
  }

  // =========================================================================
  // 6. VERANDA / OPEN TERRACE (10–40 seats: Outdoor Bistro Tables + Bench)
  // =========================================================================
  const benchSeats = count >= 20 ? 4 : 3;
  const bistroSeats = Math.max(1, count - benchSeats);
  const tablesNeeded = Math.max(1, Math.ceil(bistroSeats / 4));
  const rows = tablesNeeded <= 5 ? 1 : 2;
  const cols = Math.ceil(tablesNeeded / rows);

  furniture.push(
    { kind: 'plant', cx: 18, cy: 26, scale: 0.72 },
    { kind: 'plant', cx: 382, cy: 26, scale: 0.72 },
    { kind: 'plant', cx: 22, cy: 224, scale: 0.78 },
    { kind: 'plant', cx: 378, cy: 224, scale: 0.78 },
    { kind: 'terrace-bench', x: 96, y: 214, width: 208, height: 20 },
  );

  const rowYs = rows === 1 ? [112] : [66, 152];
  const tableR = rows === 1 ? 19 : 14.5;
  const offset = rows === 1 ? 21 : 17;
  let placed = 0;

  for (let t = 0; t < tablesNeeded; t += 1) {
    const row = Math.floor(t / cols);
    const col = t % cols;
    const inRow = row === rows - 1 ? tablesNeeded - row * cols : cols;
    const cellW = 348 / inRow;
    const cx = 26 + (col + 0.5) * cellW;
    const cy = rowYs[row]!;

    furniture.push({ kind: 'round-table', cx, cy, r: tableR, outdoor: true });

    const seatsHere = Math.min(4, bistroSeats - placed);
    const spots: Array<[number, number, SeatFacing]> =
      seatsHere === 1
        ? [[-offset, 0, 'E']]
        : seatsHere === 2
          ? [
              [-offset, 0, 'E'],
              [offset, 0, 'W'],
            ]
          : seatsHere === 3
            ? [
                [-offset, -offset * 0.65, 'S'],
                [offset, -offset * 0.65, 'S'],
                [0, offset * 1.15, 'N'],
              ]
            : [
                [-offset, -offset, 'S'],
                [offset, -offset, 'S'],
                [-offset, offset, 'N'],
                [offset, offset, 'N'],
              ];

    spots.forEach(([dx, dy, facing], idx) => {
      placed += 1;
      pushSeat(
        `vrd-bistro-${placed}`,
        `Bistro Table ${t + 1} · Seat ${idx + 1}`,
        cx + dx,
        cy + dy,
        facing,
        'cafe',
      );
    });
  }

  for (let i = 0; i < benchSeats; i += 1) {
    const bx = 122 + (i / (benchSeats - 1)) * 156;
    pushSeat(`vrd-bench-${i + 1}`, `Terrace Bench ${i + 1}`, bx, 224, 'N', 'bench');
  }

  return { isDynamic: true, seats, furniture, chairScale, viewWidth, viewHeight };
}

export function getRoomSeats(
  room: Pick<RoomDTO, 'type' | 'slug' | 'name'> & { seatCount?: number; capacity?: number },
): SeatAnchor[] {
  return getRoom2DLayout(room).seats;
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
