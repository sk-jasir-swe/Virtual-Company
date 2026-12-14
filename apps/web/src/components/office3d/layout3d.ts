import type { RoomDTO } from '@vo/shared';
import {
  getRoomSeats,
  resolveRoomSeatCount,
  resolveWorkVariant,
  type SeatKind,
} from '@/components/office/roomGeometry';
import type { MonitorVariant } from './materials';

/**
 * Metric 3D coordinate system (1 unit = 1 meter):
 * - Room centered at (0, 0, 0) on the floor plane (Y = 0)
 * - North wall (windows / presentation wall) is at z = -depth / 2
 * - South wall (corridor glass wall & door) is at z = +depth / 2
 * - West wall is at x = -width / 2, East wall is at x = +width / 2
 * - Local facing convention: rotationY = 0 means facing +Z (South); Math.PI means facing -Z (North);
 *   Math.PI/2 means facing +X (East); -Math.PI/2 means facing -X (West).
 */

export interface Seat3D {
  id: string;
  label: string;
  kind: SeatKind;
  x: number;
  z: number;
  rotationY: number;
  seatHeight: number;
  hasDeskInFront: boolean;
  preferHost?: boolean;
}

export type FurnitureItem3D =
  | {
      kind: 'work-desk';
      x: number;
      z: number;
      rotationY: number;
      width: number;
      depth: number;
      monitorVariant: MonitorVariant;
      dualMonitor?: boolean;
      hasLamp?: boolean;
    }
  | {
      kind: 'executive-desk';
      x: number;
      z: number;
      rotationY: number;
    }
  | {
      kind: 'conference-table';
      x: number;
      z: number;
      length: number;
      width: number;
      rotationY?: number;
    }
  | {
      kind: 'cafe-table';
      x: number;
      z: number;
      radius: number;
      outdoor?: boolean;
    }
  | {
      kind: 'coffee-table';
      x: number;
      z: number;
      width: number;
      depth: number;
    }
  | {
      kind: 'sofa-module';
      x: number;
      z: number;
      rotationY: number;
      width: number;
    }
  | {
      kind: 'bar-counter';
      x: number;
      z: number;
      rotationY: number;
      length: number;
      depth: number;
      isEspresso?: boolean;
    }
  | {
      kind: 'credenza';
      x: number;
      z: number;
      rotationY: number;
      width: number;
    }
  | {
      kind: 'presentation-wall';
      x: number;
      z: number;
      rotationY: number;
      width: number;
      title: string;
    }
  | {
      kind: 'whiteboard';
      x: number;
      z: number;
      rotationY: number;
      width: number;
    }
  | {
      kind: 'plant';
      x: number;
      z: number;
      scale: number;
    }
  | {
      kind: 'rug';
      x: number;
      z: number;
      width: number;
      depth: number;
      color: string;
    }
  | {
      kind: 'terrace-bench';
      x: number;
      z: number;
      rotationY: number;
      length: number;
    };

export interface Room3DPlan {
  room: RoomDTO;
  seatCount: number;
  width: number;
  depth: number;
  height: number;
  doorEdge: 'north' | 'south';
  seats: Seat3D[];
  furniture: FurnitureItem3D[];
  isOutdoor: boolean;
}

const SEAT_HEIGHT_BY_KIND: Record<SeatKind, number> = {
  executive: 0.47,
  visitor: 0.45,
  desk: 0.46,
  conference: 0.46,
  sofa: 0.42,
  cafe: 0.45,
  bench: 0.44,
  stool: 0.64,
};

/**
 * Generates a realistic, non-overlapping metric 3D interior layout matching the exact
 * configured `seatCount` of the room (from 1 to 100 seats) AND aligned 1:1 with the
 * seat IDs produced by `getRoomSeats(room)` so seat picks sync across 2D & 3D.
 */
export function buildRoom3DPlan(
  room: RoomDTO,
  doorEdge: 'north' | 'south' = 'south',
): Room3DPlan {
  const canonicalSeats = getRoomSeats(room);
  const seatCount = resolveRoomSeatCount(room);
  const height = 3.1;
  const seats: Seat3D[] = [];
  const furniture: FurnitureItem3D[] = [];

  const nextId = (idx: number, fallbackPrefix: string) =>
    canonicalSeats[idx]?.id ?? `${fallbackPrefix}-${idx + 1}`;
  const nextLabel = (idx: number, fallbackLabel: string) =>
    canonicalSeats[idx]?.label ?? fallbackLabel;

  // =========================================================================
  // 1. PRIVATE EXECUTIVE CABIN (1–100 seats)
  // =========================================================================
  if (room.type === 'CABIN') {
    const extraSeats = Math.max(0, seatCount - 3);
    const useMultiTables = extraSeats >= 4;
    const tableRows = !useMultiTables ? 0 : extraSeats <= 42 ? 1 : 2;
    const tableCols = !useMultiTables
      ? 0
      : tableRows === 1
        ? extraSeats <= 14
          ? 1
          : extraSeats <= 26
            ? 2
            : 3
        : extraSeats <= 64
          ? 3
          : 4;
    const numTables = tableRows * tableCols;
    const seatPitch = 0.88;
    const maxPerTable = numTables > 0 ? Math.ceil(extraSeats / numTables) : 0;
    const maxPerSide = numTables > 0 ? Math.ceil(maxPerTable / 2) : 0;
    const sideTableLen = numTables > 0 ? Math.max(1.8, maxPerSide * seatPitch + 0.55) : 0;
    const execBayW = 4.0;
    const tablePitchX = 3.35;
    const tableRowGapZ = 1.6;

    const width =
      extraSeats === 0
        ? 5.6
        : !useMultiTables
          ? 7.4
          : Math.max(8.2, execBayW + tableCols * tablePitchX + 0.9);
    const depth =
      extraSeats === 0
        ? 5.2
        : !useMultiTables
          ? 5.6
          : Math.max(6.0, tableRows * sideTableLen + (tableRows - 1) * tableRowGapZ + 2.2);

    // Executive desk centered for small cabins, or in dedicated west executive bay for large suites
    const deskX = extraSeats === 0 ? 0 : !useMultiTables ? -width * 0.2 : -width / 2 + 2.15;
    const deskZ = -0.65;

    furniture.push(
      { kind: 'rug', x: deskX, z: 0.15, width: 3.4, depth: 2.9, color: '#D6CEC1' },
      { kind: 'executive-desk', x: deskX, z: deskZ, rotationY: 0 },
      {
        kind: 'credenza',
        x: deskX,
        z: Math.max(-depth / 2 + 0.38, deskZ - 1.65),
        rotationY: 0,
        width: 2.3,
      },
      { kind: 'plant', x: -width / 2 + 0.55, z: -depth / 2 + 0.55, scale: 1.15 },
      { kind: 'plant', x: width / 2 - 0.55, z: -depth / 2 + 0.55, scale: 0.95 },
    );

    // Seat 0: Executive leather chair behind desk facing +Z (South)
    seats.push({
      id: nextId(0, 'cab-exec'),
      label: nextLabel(0, 'Executive Chair'),
      kind: 'executive',
      x: deskX,
      z: deskZ - 0.72,
      rotationY: 0,
      seatHeight: SEAT_HEIGHT_BY_KIND.executive,
      hasDeskInFront: true,
      preferHost: true,
    });

    // Visitor chairs facing the executive desk (-Z / North)
    if (seatCount >= 2) {
      const visitorCountFront = seatCount === 2 ? 1 : 2;
      for (let v = 0; v < visitorCountFront; v += 1) {
        const vx = visitorCountFront === 1 ? deskX : deskX + (v === 0 ? -0.62 : 0.62);
        seats.push({
          id: nextId(seats.length, 'cab-vis'),
          label: nextLabel(seats.length, `Visitor Chair ${v + 1}`),
          kind: 'visitor',
          x: vx,
          z: deskZ + 0.94,
          rotationY: Math.PI,
          seatHeight: SEAT_HEIGHT_BY_KIND.visitor,
          hasDeskInFront: true,
        });
      }
    }

    // Any additional cabin seats (>3): lounge coffee table (4-6) or clean briefing conference tables (7-100)
    if (extraSeats > 0) {
      if (!useMultiTables) {
        const sideX = width * 0.24;
        const sideZ = 0.25;
        furniture.push({ kind: 'coffee-table', x: sideX, z: sideZ, width: 0.95, depth: 0.95 });
        const angles = [Math.PI, -Math.PI / 2, 0];
        for (let i = 0; i < extraSeats; i += 1) {
          const ang = angles[i % angles.length]!;
          const dist = 0.92;
          seats.push({
            id: nextId(seats.length, 'cab-side'),
            label: nextLabel(seats.length, `Cabin Lounge ${i + 1}`),
            kind: 'visitor',
            x: sideX - Math.sin(ang) * dist,
            z: sideZ - Math.cos(ang) * dist,
            rotationY: ang,
            seatHeight: SEAT_HEIGHT_BY_KIND.visitor,
            hasDeskInFront: false,
          });
        }
      } else {
        const firstTableX = -width / 2 + execBayW + tablePitchX / 2;
        const rowPitchZ = sideTableLen + tableRowGapZ;
        const firstRowZ = tableRows === 1 ? 0 : -rowPitchZ / 2;
        const basePerTable = Math.floor(extraSeats / numTables);
        const rem = extraSeats % numTables;

        for (let t = 0; t < numTables; t += 1) {
          const rIdx = Math.floor(t / tableCols);
          const cIdx = t % tableCols;
          const seatsAtTable = basePerTable + (t < rem ? 1 : 0);
          const leftCount = Math.ceil(seatsAtTable / 2);
          const rightCount = seatsAtTable - leftCount;
          const thisTableLen = Math.max(
            1.8,
            Math.max(leftCount, rightCount) * seatPitch + 0.55,
          );
          const tx = firstTableX + cIdx * tablePitchX;
          const tz = firstRowZ + rIdx * rowPitchZ;

          // Rotated 90° so table length, pedestals & power tray run along North-South (Z) cleanly
          furniture.push({
            kind: 'conference-table',
            x: tx,
            z: tz,
            length: thisTableLen,
            width: 1.12,
            rotationY: Math.PI / 2,
          });

          const leftSpan = Math.max(0, (leftCount - 1) * seatPitch);
          for (let i = 0; i < leftCount; i += 1) {
            const z = leftCount === 1 ? tz : tz - leftSpan / 2 + i * seatPitch;
            seats.push({
              id: nextId(seats.length, 'cab-side'),
              label: nextLabel(seats.length, `Briefing Seat ${seats.length + 1}`),
              kind: 'conference',
              x: tx - 0.88,
              z,
              rotationY: Math.PI / 2,
              seatHeight: SEAT_HEIGHT_BY_KIND.conference,
              hasDeskInFront: true,
            });
          }

          const rightSpan = Math.max(0, (rightCount - 1) * seatPitch);
          for (let i = 0; i < rightCount; i += 1) {
            const z = rightCount === 1 ? tz : tz - rightSpan / 2 + i * seatPitch;
            seats.push({
              id: nextId(seats.length, 'cab-side'),
              label: nextLabel(seats.length, `Briefing Seat ${seats.length + 1}`),
              kind: 'conference',
              x: tx + 0.88,
              z,
              rotationY: -Math.PI / 2,
              seatHeight: SEAT_HEIGHT_BY_KIND.conference,
              hasDeskInFront: true,
            });
          }
        }
      }
    }

    return {
      room,
      seatCount,
      width,
      depth,
      height,
      doorEdge,
      seats,
      furniture,
      isOutdoor: false,
    };
  }

  // =========================================================================
  // 2. WORK ROOM (Engineering Bay, Design Studio, Marketing, Custom Work Room)
  // =========================================================================
  if (room.type === 'WORK') {
    const variant = resolveWorkVariant(room);
    const monitorVariant: MonitorVariant = variant;

    // Organize desks into balanced ergonomic pods (2 facing rows per pod, scaling up to 100 seats)
    const maxPerRow =
      seatCount <= 6
        ? Math.max(2, Math.ceil(seatCount / 2))
        : seatCount <= 16
          ? 4
          : seatCount <= 28
            ? 6
            : seatCount <= 48
              ? 8
              : seatCount <= 72
                ? 10
                : 12;
    const numRows = Math.ceil(seatCount / maxPerRow);
    const desksPerRow = Math.ceil(seatCount / numRows);

    const deskWidth = 1.48;
    const deskDepth = 0.74;
    const deskGapX = 0.14;
    const rowWidth = desksPerRow * deskWidth + Math.max(0, desksPerRow - 1) * deskGapX;

    // Compute clean row Z coordinates (paired back-to-back pods with generous walking aisles!)
    const rowZs: number[] = [];
    const rowFacings: number[] = []; // chair rotationY
    const rowDeskOffsetZ: number[] = []; // offset from chair to desk

    if (numRows === 1) {
      rowZs.push(-0.2);
      rowFacings.push(Math.PI); // chair faces -Z (toward north desk)
      rowDeskOffsetZ.push(-0.62);
    } else {
      const podCount = Math.ceil(numRows / 2);
      const podSpacing = 3.15;
      const startPodZ = -((podCount - 1) * podSpacing) / 2;

      for (let p = 0; p < podCount; p += 1) {
        const podCenterZ = startPodZ + p * podSpacing;
        // North side of pod: desk at podCenterZ - 0.38, chair at podCenterZ - 1.04 facing +Z
        rowZs.push(podCenterZ - 1.04);
        rowFacings.push(0);
        rowDeskOffsetZ.push(0.66);

        if (rowZs.length < numRows) {
          // South side of pod: desk at podCenterZ + 0.38, chair at podCenterZ + 1.04 facing -Z
          rowZs.push(podCenterZ + 1.04);
          rowFacings.push(Math.PI);
          rowDeskOffsetZ.push(-0.66);
        }
      }
    }

    const width = Math.max(6.2, rowWidth + 2.4);
    const minZ = Math.min(...rowZs) - 1.35;
    const maxZ = Math.max(...rowZs) + 1.45;
    const depth = Math.max(5.4, maxZ - minZ + 0.6);
    const zShift = -(minZ + maxZ) / 2;

    let created = 0;
    const basePerRow = Math.floor(seatCount / numRows);
    const extraRowSeats = seatCount % numRows;
    for (let r = 0; r < numRows; r += 1) {
      const inThisRow = basePerRow + (r < extraRowSeats ? 1 : 0);
      const thisRowWidth = inThisRow * deskWidth + Math.max(0, inThisRow - 1) * deskGapX;
      const startX = -thisRowWidth / 2 + deskWidth / 2;
      const chairZ = rowZs[r]! + zShift;
      const facing = rowFacings[r]!;
      const deskZ = chairZ + rowDeskOffsetZ[r]!;

      for (let c = 0; c < inThisRow; c += 1) {
        const x = startX + c * (deskWidth + deskGapX);
        furniture.push({
          kind: 'work-desk',
          x,
          z: deskZ,
          rotationY: facing === 0 ? Math.PI : 0, // monitors face the seated person!
          width: deskWidth,
          depth: deskDepth,
          monitorVariant,
          dualMonitor: variant === 'developer',
          hasLamp: c === 0 || c === inThisRow - 1,
        });

        seats.push({
          id: nextId(created, 'work-desk'),
          label: nextLabel(created, `Workstation ${created + 1}`),
          kind: 'desk',
          x,
          z: chairZ,
          rotationY: facing,
          seatHeight: SEAT_HEIGHT_BY_KIND.desk,
          hasDeskInFront: true,
        });
        created += 1;
      }
    }

    // Wall whiteboard + lush corner plants
    furniture.push(
      {
        kind: 'whiteboard',
        x: width / 2 - 0.08,
        z: 0,
        rotationY: -Math.PI / 2,
        width: Math.min(2.8, depth * 0.45),
      },
      { kind: 'plant', x: -width / 2 + 0.55, z: -depth / 2 + 0.55, scale: 1.1 },
      { kind: 'plant', x: width / 2 - 0.55, z: depth / 2 - 0.55, scale: 0.95 },
    );

    return {
      room,
      seatCount,
      width,
      depth,
      height,
      doorEdge,
      seats,
      furniture,
      isOutdoor: false,
    };
  }

  // =========================================================================
  // 3. MEETING & CONFERENCE ROOM
  // =========================================================================
  if (room.type === 'MEETING' || room.type === 'CONFERENCE') {
    const isConf = room.type === 'CONFERENCE';
    // Up to 20 seats around the grand boardroom table; any beyond 20 form clean rear gallery rows!
    const tableSeats = Math.min(seatCount, isConf ? 20 : 16);
    const gallerySeats = Math.max(0, seatCount - tableSeats);

    // Reserve head/foot ends when tableSeats >= 4
    const hasHead = tableSeats >= 4;
    const hasFoot = tableSeats >= 6;
    const sideTotal = tableSeats - (hasHead ? 1 : 0) - (hasFoot ? 1 : 0);
    const northCount = Math.ceil(sideTotal / 2);
    const southCount = sideTotal - northCount;
    const maxSide = Math.max(1, northCount, southCount);

    const seatPitch = 0.92;
    const tableLength = Math.max(2.4, maxSide * seatPitch + 0.7);
    const tableWidth = isConf ? 1.75 : 1.45;

    // Gallery rows expand cleanly in both columns AND depth so up to 100 seats never squeeze or overlap
    const galleryCols =
      gallerySeats === 0
        ? 0
        : gallerySeats <= 5
          ? 1
          : gallerySeats <= 12
            ? 2
            : gallerySeats <= 21
              ? 3
              : gallerySeats <= 28
                ? 4
                : Math.ceil(Math.sqrt(gallerySeats * 0.75));
    const perCol = galleryCols > 0 ? Math.ceil(gallerySeats / galleryCols) : 0;
    const galleryRowPitchZ = 0.9;
    const galleryColPitchX = 1.05;
    const galleryDepthNeeded = perCol > 0 ? (perCol - 1) * galleryRowPitchZ + 2.2 : 0;

    const leftPad = hasHead ? 2.15 : 1.55;
    const rightPad =
      gallerySeats > 0
        ? (hasFoot ? 1.85 : 1.15) + (galleryCols - 1) * galleryColPitchX + 1.25
        : hasFoot
          ? 1.85
          : 1.45;

    const width = Math.max(isConf ? 7.6 : 6.0, leftPad + tableLength + rightPad);
    const depth = Math.max(isConf ? 6.0 : 5.0, tableWidth + 3.6, galleryDepthNeeded);

    const tableCenterX = gallerySeats > 0 ? -width / 2 + leftPad + tableLength / 2 : 0;
    const tableCenterZ = 0.05;

    furniture.push(
      {
        kind: 'rug',
        x: tableCenterX,
        z: tableCenterZ,
        width: tableLength + 1.8,
        depth: tableWidth + 1.9,
        color: '#CFCAC0',
      },
      {
        kind: 'conference-table',
        x: tableCenterX,
        z: tableCenterZ,
        length: tableLength,
        width: tableWidth,
      },
      {
        kind: 'presentation-wall',
        x: -width / 2 + 0.12,
        z: tableCenterZ,
        rotationY: Math.PI / 2,
        width: Math.min(3.4, depth * 0.6),
        title: room.name,
      },
      { kind: 'plant', x: -width / 2 + 0.6, z: -depth / 2 + 0.55, scale: 1.15 },
      { kind: 'plant', x: width / 2 - 0.6, z: -depth / 2 + 0.55, scale: 1.0 },
    );

    // Head of table (West end facing East -> toward table)
    if (hasHead) {
      seats.push({
        id: nextId(seats.length, 'mtg-head'),
        label: nextLabel(seats.length, isConf ? 'Presenter Seat' : 'Head of Table'),
        kind: 'conference',
        x: tableCenterX - tableLength / 2 - 0.56,
        z: tableCenterZ,
        rotationY: Math.PI / 2,
        seatHeight: SEAT_HEIGHT_BY_KIND.conference,
        hasDeskInFront: true,
        preferHost: isConf,
      });
    }

    // North side seats (facing South +Z toward table)
    for (let i = 0; i < northCount; i += 1) {
      const span = Math.max(0, (northCount - 1) * seatPitch);
      const sx = tableCenterX - span / 2 + i * seatPitch;
      seats.push({
        id: nextId(seats.length, 'mtg-n'),
        label: nextLabel(seats.length, `North Seat ${i + 1}`),
        kind: 'conference',
        x: sx,
        z: tableCenterZ - tableWidth / 2 - 0.52,
        rotationY: 0,
        seatHeight: SEAT_HEIGHT_BY_KIND.conference,
        hasDeskInFront: true,
      });
    }

    // South side seats (facing North -Z toward table)
    for (let i = 0; i < southCount; i += 1) {
      const span = Math.max(0, (southCount - 1) * seatPitch);
      const sx = tableCenterX - span / 2 + i * seatPitch;
      seats.push({
        id: nextId(seats.length, 'mtg-s'),
        label: nextLabel(seats.length, `South Seat ${i + 1}`),
        kind: 'conference',
        x: sx,
        z: tableCenterZ + tableWidth / 2 + 0.52,
        rotationY: Math.PI,
        seatHeight: SEAT_HEIGHT_BY_KIND.conference,
        hasDeskInFront: true,
      });
    }

    // Foot of table (East end facing West)
    if (hasFoot) {
      seats.push({
        id: nextId(seats.length, 'mtg-foot'),
        label: nextLabel(seats.length, 'East End Seat'),
        kind: 'conference',
        x: tableCenterX + tableLength / 2 + 0.56,
        z: tableCenterZ,
        rotationY: -Math.PI / 2,
        seatHeight: SEAT_HEIGHT_BY_KIND.conference,
        hasDeskInFront: true,
      });
    }

    // Optional East Gallery Seating for large Meeting / Conference halls (17-40 seats)
    if (gallerySeats > 0 && galleryCols > 0) {
      const colStartX = tableCenterX + tableLength / 2 + (hasFoot ? 1.85 : 1.15);
      let gIdx = 0;
      for (let col = 0; col < galleryCols; col += 1) {
        const countInCol = Math.min(perCol, gallerySeats - gIdx);
        const spanZ = Math.max(0, (countInCol - 1) * galleryRowPitchZ);
        for (let r = 0; r < countInCol; r += 1) {
          const gz = countInCol === 1 ? tableCenterZ : tableCenterZ - spanZ / 2 + r * galleryRowPitchZ;
          seats.push({
            id: nextId(seats.length, 'cnf-gal'),
            label: nextLabel(seats.length, `Gallery Seat ${gIdx + 1}`),
            kind: 'visitor',
            x: colStartX + col * galleryColPitchX,
            z: gz,
            rotationY: -Math.PI / 2,
            seatHeight: SEAT_HEIGHT_BY_KIND.visitor,
            hasDeskInFront: false,
          });
          gIdx += 1;
        }
      }
    }

    return {
      room,
      seatCount,
      width,
      depth,
      height,
      doorEdge,
      seats,
      furniture,
      isOutdoor: false,
    };
  }

  // =========================================================================
  // 4. COMMON ROOM / CENTRAL LOUNGE (1–100 seats)
  // =========================================================================
  if (room.type === 'COMMON') {
    const isLargeLounge = seatCount > 14;
    const loungeClusters = !isLargeLounge ? 1 : seatCount >= 65 ? 3 : seatCount >= 24 ? 2 : 1;
    const sofaSeats = isLargeLounge
      ? loungeClusters * 5
      : Math.min(seatCount, Math.min(4, Math.max(2, Math.ceil(seatCount * 0.4))));
    const barSeats = Math.max(0, seatCount - sofaSeats);
    const islandRows = !isLargeLounge || barSeats <= 36 ? 1 : 2;
    const islandCols =
      barSeats === 0
        ? 0
        : !isLargeLounge
          ? 1
          : islandRows === 1
            ? barSeats <= 12
              ? 1
              : barSeats <= 22
                ? 2
                : 3
            : Math.max(2, Math.ceil(barSeats / (islandRows * 12)));
    const barIslands = islandRows * islandCols;

    const stoolPitch = 0.88;
    const maxPerIsland = barIslands > 0 ? Math.ceil(barSeats / barIslands) : 0;
    const maxPerSide = barIslands > 0 ? Math.ceil(maxPerIsland / 2) : 0;
    const barLength = barIslands > 0 ? Math.max(2.2, maxPerSide * stoolPitch + 0.5) : 0;

    const loungeZoneW = 4.4;
    const islandPitchX = 3.25;
    const islandRowGapZ = 1.6;
    const width = isLargeLounge
      ? Math.max(8.4, loungeZoneW + islandCols * islandPitchX + 0.9)
      : Math.max(7.6, 5.2 + Math.ceil(barSeats / 4) * 1.1);
    const loungeDepthNeeded = loungeClusters === 3 ? 13.6 : loungeClusters === 2 ? 8.8 : 5.8;
    const barDepthNeeded =
      barIslands > 0 ? islandRows * barLength + (islandRows - 1) * islandRowGapZ + 2.4 : 0;
    const depth = Math.max(loungeDepthNeeded, barDepthNeeded);

    // West side: warm plush lounge rug(s) + sofa(s) + coffee table(s)
    const loungeX = isLargeLounge ? -width / 2 + 2.25 : -width * 0.2;
    const clusterZs =
      loungeClusters === 3 ? [-4.3, 0, 4.3] : loungeClusters === 2 ? [-2.15, 2.15] : [0];

    furniture.push(
      { kind: 'plant', x: -width / 2 + 0.55, z: -depth / 2 + 0.55, scale: 1.2 },
      { kind: 'plant', x: width / 2 - 0.55, z: -depth / 2 + 0.55, scale: 1.05 },
    );

    let remainingSofaSeats = sofaSeats;
    clusterZs.forEach((loungeZ, cIdx) => {
      const clusterBudget =
        cIdx === clusterZs.length - 1
          ? remainingSofaSeats
          : Math.min(5, remainingSofaSeats);
      remainingSofaSeats -= clusterBudget;

      furniture.push(
        { kind: 'rug', x: loungeX, z: loungeZ, width: 3.6, depth: 3.2, color: '#D8CFC2' },
        { kind: 'sofa-module', x: loungeX, z: loungeZ - 1.05, rotationY: 0, width: 2.5 },
        { kind: 'coffee-table', x: loungeX, z: loungeZ + 0.05, width: 1.4, depth: 0.78 },
      );

      const onSofa = Math.min(3, clusterBudget);
      for (let i = 0; i < onSofa; i += 1) {
        const sx = loungeX + (onSofa === 1 ? 0 : (i / (onSofa - 1) - 0.5) * 1.65);
        seats.push({
          id: nextId(seats.length, 'com-sofa'),
          label: nextLabel(seats.length, `Lounge Sofa ${seats.length + 1}`),
          kind: 'sofa',
          x: sx,
          z: loungeZ - 0.95,
          rotationY: 0,
          seatHeight: SEAT_HEIGHT_BY_KIND.sofa,
          hasDeskInFront: false,
        });
      }
      for (let i = onSofa; i < clusterBudget; i += 1) {
        const idx = i - onSofa;
        seats.push({
          id: nextId(seats.length, 'com-arm'),
          label: nextLabel(seats.length, `Lounge Chair ${seats.length + 1}`),
          kind: 'visitor',
          x: loungeX + (idx % 2 === 0 ? -0.68 : 0.68),
          z: loungeZ + 1.05,
          rotationY: Math.PI,
          seatHeight: SEAT_HEIGHT_BY_KIND.visitor,
          hasDeskInFront: false,
        });
      }
    });

    // East side: high coworking bar island(s) + stools
    if (barSeats > 0 && barIslands > 0) {
      const basePerIsland = Math.floor(barSeats / barIslands);
      const rem = barSeats % barIslands;
      const firstIslandX = isLargeLounge
        ? -width / 2 + loungeZoneW + islandPitchX / 2
        : width * 0.24;
      const rowPitchZ = barLength + islandRowGapZ;
      const firstRowZ = islandRows === 1 ? 0 : -rowPitchZ / 2;

      for (let island = 0; island < barIslands; island += 1) {
        const rIdx = Math.floor(island / islandCols);
        const cIdx = island % islandCols;
        const stoolsHere = basePerIsland + (island < rem ? 1 : 0);
        const westBar = Math.ceil(stoolsHere / 2);
        const eastBar = stoolsHere - westBar;
        const thisBarLen = Math.max(2.2, Math.max(westBar, eastBar) * stoolPitch + 0.5);
        const barX = isLargeLounge ? firstIslandX + cIdx * islandPitchX : firstIslandX;
        const barZ = firstRowZ + rIdx * rowPitchZ;

        furniture.push({
          kind: 'bar-counter',
          x: barX,
          z: barZ,
          rotationY: 0,
          length: 0.9,
          depth: Math.min(barLength, thisBarLen),
        });

        const westSpan = Math.max(0, (westBar - 1) * stoolPitch);
        for (let i = 0; i < westBar; i += 1) {
          const z = westBar === 1 ? barZ : barZ - westSpan / 2 + i * stoolPitch;
          seats.push({
            id: nextId(seats.length, 'com-bar'),
            label: nextLabel(seats.length, `Work Bar ${seats.length + 1}`),
            kind: 'stool',
            x: barX - 0.78,
            z,
            rotationY: Math.PI / 2,
            seatHeight: SEAT_HEIGHT_BY_KIND.stool,
            hasDeskInFront: true,
          });
        }

        const eastSpan = Math.max(0, (eastBar - 1) * stoolPitch);
        for (let i = 0; i < eastBar; i += 1) {
          const z = eastBar === 1 ? barZ : barZ - eastSpan / 2 + i * stoolPitch;
          seats.push({
            id: nextId(seats.length, 'com-bar'),
            label: nextLabel(seats.length, `Work Bar ${seats.length + 1}`),
            kind: 'stool',
            x: barX + 0.78,
            z,
            rotationY: -Math.PI / 2,
            seatHeight: SEAT_HEIGHT_BY_KIND.stool,
            hasDeskInFront: true,
          });
        }
      }
    }

    return {
      room,
      seatCount,
      width,
      depth,
      height,
      doorEdge,
      seats,
      furniture,
      isOutdoor: false,
    };
  }

  // =========================================================================
  // 5. CANTEEN / PANTRY & DINING (1–100 seats)
  // =========================================================================
  if (room.type === 'CANTEEN') {
    const isMegaCanteen = seatCount > 40;
    const barSeats = isMegaCanteen
      ? Math.min(10, Math.max(6, Math.floor(seatCount * 0.14)))
      : Math.min(Math.max(2, Math.floor(seatCount * 0.28)), Math.min(6, seatCount));
    const tableSeats = Math.max(0, seatCount - barSeats);
    const seatsPerTable = isMegaCanteen ? 4 : 3;
    const tablesNeeded = Math.max(0, Math.ceil(tableSeats / seatsPerTable));
    const cols = isMegaCanteen
      ? Math.min(6, Math.max(2, Math.ceil(Math.sqrt(tablesNeeded * 1.35))))
      : Math.min(4, Math.max(2, tablesNeeded));
    const rows = Math.max(1, Math.ceil(tablesNeeded / cols));
    const rowPitch = isMegaCanteen ? 2.65 : 2.35;
    const firstRowOffset = isMegaCanteen ? 2.55 : 2.25;

    const width = Math.max(7.6, cols * 2.65 + 1.8);
    const depth = isMegaCanteen
      ? Math.max(6.4, 2.5 + rows * rowPitch + 1.3)
      : Math.max(5.8, 2.5 + rows * 2.4 + 0.8);

    // North wall espresso bar counter
    const barZ = -depth / 2 + 1.05;
    furniture.push({
      kind: 'bar-counter',
      x: 0,
      z: barZ,
      rotationY: 0,
      length: Math.min(width - 2.0, Math.max(3.6, barSeats * 1.05)),
      depth: 0.78,
      isEspresso: true,
    });

    // Espresso bar stools facing North (-Z)
    const barSpan = Math.min(width - 2.8, Math.max(1.2, (barSeats - 1) * 1.0));
    for (let i = 0; i < barSeats; i += 1) {
      const sx = barSeats === 1 ? 0 : -barSpan / 2 + (i / (barSeats - 1)) * barSpan;
      seats.push({
        id: nextId(seats.length, 'cnt-bar'),
        label: nextLabel(seats.length, `Espresso Bar ${i + 1}`),
        kind: 'stool',
        x: sx,
        z: barZ + 0.74,
        rotationY: Math.PI,
        seatHeight: SEAT_HEIGHT_BY_KIND.stool,
        hasDeskInFront: true,
      });
    }

    // Round cafe dining tables + chairs
    let placedTableSeats = 0;
    for (let t = 0; t < tablesNeeded; t += 1) {
      const col = t % cols;
      const row = Math.floor(t / cols);
      const countInRow = row === rows - 1 ? tablesNeeded - row * cols : cols;
      const tx = countInRow === 1 ? 0 : (col - (countInRow - 1) / 2) * 2.65;
      const tz = barZ + firstRowOffset + row * rowPitch;

      furniture.push({ kind: 'cafe-table', x: tx, z: tz, radius: 0.56 });

      const seatsAtThisTable = Math.min(seatsPerTable, tableSeats - placedTableSeats);
      const anglePresets =
        seatsAtThisTable === 1
          ? [Math.PI / 2]
          : seatsAtThisTable === 2
            ? [Math.PI / 2, -Math.PI / 2]
            : seatsAtThisTable === 3
              ? [Math.PI / 2, -Math.PI / 2, Math.PI]
              : [Math.PI / 2, -Math.PI / 2, 0, Math.PI];

      for (let s = 0; s < seatsAtThisTable; s += 1) {
        const rot = anglePresets[s]!;
        const dist = 0.86;
        seats.push({
          id: nextId(seats.length, 'cnt-cafe'),
          label: nextLabel(seats.length, `Cafe Table ${t + 1} · Seat ${s + 1}`),
          kind: 'cafe',
          x: tx - Math.sin(rot) * dist,
          z: tz - Math.cos(rot) * dist,
          rotationY: rot,
          seatHeight: SEAT_HEIGHT_BY_KIND.cafe,
          hasDeskInFront: true,
        });
        placedTableSeats += 1;
      }
    }

    furniture.push(
      { kind: 'plant', x: -width / 2 + 0.55, z: depth / 2 - 0.55, scale: 1.1 },
      { kind: 'plant', x: width / 2 - 0.55, z: depth / 2 - 0.55, scale: 1.0 },
    );

    return {
      room,
      seatCount,
      width,
      depth,
      height,
      doorEdge,
      seats,
      furniture,
      isOutdoor: false,
    };
  }

  // =========================================================================
  // 6. VERANDA / OPEN TERRACE (1–100 seats)
  // =========================================================================
  const isMegaTerrace = seatCount > 40;
  const benchSeats =
    seatCount >= 4
      ? isMegaTerrace
        ? Math.min(8, Math.max(4, Math.floor(seatCount * 0.1)))
        : Math.min(3, Math.max(2, Math.floor(seatCount * 0.25)))
      : 0;
  const bistroSeats = Math.max(1, seatCount - benchSeats);
  const seatsPerBistro = isMegaTerrace ? 4 : 3;
  const bistroTables = Math.max(1, Math.ceil(bistroSeats / seatsPerBistro));
  const bCols = isMegaTerrace
    ? Math.min(6, Math.max(2, Math.ceil(Math.sqrt(bistroTables * 1.35))))
    : Math.min(4, Math.max(2, bistroTables));
  const bRows = Math.ceil(bistroTables / bCols);
  const colPitch = isMegaTerrace ? 2.65 : 2.6;
  const rowPitch = isMegaTerrace ? 2.65 : 2.2;

  const width = Math.max(7.6, bCols * colPitch + 1.8);
  const depth = isMegaTerrace
    ? Math.max(6.4, 2.8 + bRows * rowPitch + 1.2)
    : Math.max(5.4, 2.2 + bRows * 2.25);

  let placedBistro = 0;
  for (let t = 0; t < bistroTables; t += 1) {
    const col = t % bCols;
    const row = Math.floor(t / bCols);
    const inRow = row === bRows - 1 ? bistroTables - row * bCols : bCols;
    const tx = inRow === 1 ? 0 : (col - (inRow - 1) / 2) * colPitch;
    const tz = -depth / 2 + (isMegaTerrace ? 1.85 : 1.55) + row * rowPitch;

    furniture.push({ kind: 'cafe-table', x: tx, z: tz, radius: 0.52, outdoor: true });

    const seatsHere = Math.min(seatsPerBistro, bistroSeats - placedBistro);
    const angles =
      seatsHere === 1
        ? [Math.PI / 2]
        : seatsHere === 2
          ? [Math.PI / 2, -Math.PI / 2]
          : seatsHere === 3
            ? [Math.PI / 2, -Math.PI / 2, 0]
            : [Math.PI / 2, -Math.PI / 2, 0, Math.PI];

    for (let s = 0; s < seatsHere; s += 1) {
      const rot = angles[s]!;
      const dist = 0.84;
      seats.push({
        id: nextId(seats.length, 'vrd-bistro'),
        label: nextLabel(seats.length, `Terrace Bistro ${t + 1} · ${s + 1}`),
        kind: 'cafe',
        x: tx - Math.sin(rot) * dist,
        z: tz - Math.cos(rot) * dist,
        rotationY: rot,
        seatHeight: SEAT_HEIGHT_BY_KIND.cafe,
        hasDeskInFront: true,
      });
      placedBistro += 1;
    }
  }

  if (benchSeats > 0) {
    const benchLen = Math.max(1.8, benchSeats * 0.78);
    const benchZ = depth / 2 - 1.05;
    furniture.push({ kind: 'terrace-bench', x: 0, z: benchZ, rotationY: Math.PI, length: benchLen });
    const span = Math.max(0, (benchSeats - 1) * 0.75);
    for (let i = 0; i < benchSeats; i += 1) {
      seats.push({
        id: nextId(seats.length, 'vrd-bench'),
        label: nextLabel(seats.length, `Terrace Bench ${i + 1}`),
        kind: 'bench',
        x: benchSeats === 1 ? 0 : -span / 2 + i * 0.75,
        z: benchZ,
        rotationY: Math.PI,
        seatHeight: SEAT_HEIGHT_BY_KIND.bench,
        hasDeskInFront: false,
      });
    }
  }

  furniture.push(
    { kind: 'plant', x: -width / 2 + 0.55, z: -depth / 2 + 0.55, scale: 1.25 },
    { kind: 'plant', x: width / 2 - 0.55, z: -depth / 2 + 0.55, scale: 1.25 },
    { kind: 'plant', x: -width / 2 + 0.55, z: depth / 2 - 0.55, scale: 1.1 },
    { kind: 'plant', x: width / 2 - 0.55, z: depth / 2 - 0.55, scale: 1.1 },
  );

  return {
    room,
    seatCount,
    width,
    depth,
    height,
    doorEdge: 'north',
    seats,
    furniture,
    isOutdoor: true,
  };
}

// ===========================================================================
// FULL COMPANY BUILDING 3D FLOOR LAYOUT
// ===========================================================================
export interface PlacedRoom3D {
  room: RoomDTO;
  plan: Room3DPlan;
  worldX: number;
  worldZ: number;
  wing: 'EXECUTIVE' | 'WORKSPACE' | 'SOCIAL';
}

export interface OfficeFloor3DLayout {
  placedRooms: PlacedRoom3D[];
  buildingWidth: number;
  buildingDepth: number;
  corridorZ: number;
  corridorDepth: number;
  southGalleryZ: number;
}

/**
 * Arranges every company room cleanly into a connected, navigable 3D office floor:
 * - North Wing: Executive Cabins & Meeting / Conference rooms facing South into the Main Corridor
 * - Main Reception & Central Corridor: Terrazzo hallway running East–West
 * - Central Work Floor: Engineering, Design, HR, Marketing, Common Hub & custom rooms
 * - South Wing: Glass gallery leading to Open Veranda Terrace & Canteen
 */
export function buildOfficeFloor3DLayout(rooms: RoomDTO[]): OfficeFloor3DLayout {
  const northSuite = rooms.filter(
    (r) =>
      r.zone === 'EXECUTIVE' ||
      r.type === 'MEETING' ||
      r.type === 'CONFERENCE' ||
      (r.type === 'CABIN' && r.zone !== 'WORKSPACE'),
  );
  const socialWing = rooms.filter(
    (r) => r.zone === 'SOCIAL' || r.type === 'VERANDA' || r.type === 'CANTEEN',
  );
  const assigned = new Set([...northSuite.map((r) => r.id), ...socialWing.map((r) => r.id)]);
  const workFloor = rooms.filter((r) => !assigned.has(r.id));

  const byOrder = (a: RoomDTO, b: RoomDTO) =>
    (a.layout?.gridY ?? 0) - (b.layout?.gridY ?? 0) ||
    (a.layout?.gridX ?? 0) - (b.layout?.gridX ?? 0);

  const sortedNorth = [...northSuite].sort(byOrder);
  const sortedWork = [...workFloor].sort(byOrder);
  const sortedSocial = [...socialWing].sort(byOrder);

  const gap = 0.28; // solid interior partition thickness
  const placedRooms: PlacedRoom3D[] = [];

  // Helper to lay out a horizontal row of rooms centered on X = 0
  const layoutRow = (
    rowRooms: RoomDTO[],
    doorEdge: 'north' | 'south',
    wing: 'EXECUTIVE' | 'WORKSPACE' | 'SOCIAL',
  ) => {
    const plans = rowRooms.map((r) => buildRoom3DPlan(r, doorEdge));
    const totalW =
      plans.reduce((sum, p) => sum + p.width, 0) + Math.max(0, plans.length - 1) * gap;
    const maxD = plans.reduce((m, p) => Math.max(m, p.depth), 0);
    return { plans, totalW, maxD, wing };
  };

  // Chunk work rooms cleanly into rows of at most 3 rooms per row so building stays balanced!
  const workRows: RoomDTO[][] = [];
  for (let i = 0; i < sortedWork.length; i += 3) {
    workRows.push(sortedWork.slice(i, i + 3));
  }

  const northRow = sortedNorth.length > 0 ? layoutRow(sortedNorth, 'south', 'EXECUTIVE') : null;
  const workRowLayouts = workRows.map((row, idx) =>
    layoutRow(row, idx === 0 ? 'north' : 'south', 'WORKSPACE'),
  );
  const socialRow = sortedSocial.length > 0 ? layoutRow(sortedSocial, 'north', 'SOCIAL') : null;

  const corridorDepth = 3.2;
  const galleryDepth = 2.0;

  let cursorZ = 0;
  let corridorZ = 0;
  let southGalleryZ = 0;

  const placeRowAtZ = (
    row: ReturnType<typeof layoutRow>,
    zTop: number,
  ): number => {
    const rowCenterZ = zTop + row.maxD / 2;
    let x = -row.totalW / 2;
    for (const plan of row.plans) {
      placedRooms.push({
        room: plan.room,
        plan,
        worldX: x + plan.width / 2,
        worldZ: rowCenterZ,
        wing: row.wing,
      });
      x += plan.width + gap;
    }
    return zTop + row.maxD;
  };

  if (northRow) {
    cursorZ = placeRowAtZ(northRow, cursorZ);
  }

  // Main Reception Corridor between North Suite and Work Floor
  corridorZ = cursorZ + corridorDepth / 2;
  cursorZ += corridorDepth;

  for (let i = 0; i < workRowLayouts.length; i += 1) {
    cursorZ = placeRowAtZ(workRowLayouts[i]!, cursorZ);
    if (i < workRowLayouts.length - 1) {
      cursorZ += 0.45;
    }
  }

  // South Glass Gallery before Veranda & Canteen
  if (socialRow) {
    southGalleryZ = cursorZ + galleryDepth / 2;
    cursorZ += galleryDepth;
    cursorZ = placeRowAtZ(socialRow, cursorZ);
  }

  // Re-center whole building cleanly around Z = 0
  const totalDepth = Math.max(10, cursorZ);
  const zOffset = -totalDepth / 2;
  for (const pr of placedRooms) {
    pr.worldZ += zOffset;
  }
  corridorZ += zOffset;
  southGalleryZ += zOffset;

  const buildingWidth = Math.max(
    18,
    northRow?.totalW ?? 0,
    ...workRowLayouts.map((r) => r.totalW),
    socialRow?.totalW ?? 0,
  );

  return {
    placedRooms,
    buildingWidth: buildingWidth + 1.6,
    buildingDepth: totalDepth + 1.6,
    corridorZ,
    corridorDepth,
    southGalleryZ,
  };
}
