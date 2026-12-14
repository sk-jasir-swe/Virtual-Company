'use client';

import type { RoomDTO } from '@vo/shared';
import {
  getRoom2DLayout,
  resolveWorkVariant,
  type Dynamic2DFurniture,
  type SeatAnchor,
  type SeatFacing,
} from './roomGeometry';

interface RoomArchitecturalInteriorProps {
  room: Pick<RoomDTO, 'type' | 'slug' | 'name'> & { seatCount?: number; capacity?: number };
  /** 'plan' for full-building floor map, 'full' for zoomed-in Inside Room stage */
  detail?: 'plan' | 'full';
  /** Seat IDs that currently have an occupant seated in them */
  occupiedSeatIds?: Set<string>;
}

function facingRotation(facing: SeatFacing): number {
  switch (facing) {
    case 'N':
      return 0;
    case 'E':
      return 90;
    case 'S':
      return 180;
    case 'W':
      return 270;
  }
}

/**
 * Top-down architectural plan chair drawn centered at (cx, cy) and rotated toward its desk/table.
 * Drawn in SVG coordinates matching viewBox 0..400 x 0..260.
 */
function PlanChair({
  seat,
  occupied,
  scale = 1,
  viewWidth = 400,
  viewHeight = 260,
}: {
  seat: SeatAnchor;
  occupied: boolean;
  scale?: number;
  viewWidth?: number;
  viewHeight?: number;
}) {
  const cx = (seat.x / 100) * viewWidth;
  const cy = (seat.y / 100) * viewHeight;
  const rot = facingRotation(seat.facing);
  const s = scale === 1 ? '' : ` scale(${scale})`;

  if (seat.kind === 'sofa' || seat.kind === 'bench') {
    // Cushioned spot marker on sofa/bench — ultra-clean subtle depression line
    return (
      <g transform={`translate(${cx}, ${cy}) rotate(${rot})${s}`} opacity={occupied ? 0.35 : 0.7}>
        <rect
          x="-13"
          y="-9"
          width="26"
          height="18"
          rx="4"
          fill="none"
          stroke="#7C7367"
          strokeWidth="0.7"
          strokeDasharray="2 2"
        />
      </g>
    );
  }

  if (seat.kind === 'stool') {
    return (
      <g transform={`translate(${cx}, ${cy})${s}`}>
        <circle
          cx="0"
          cy="0"
          r="9.5"
          fill={occupied ? '#D5C9B6' : '#E7E0D3'}
          stroke="#5F574D"
          strokeWidth="1"
        />
        <circle cx="0" cy="0" r="5.5" fill="none" stroke="#8C8275" strokeWidth="0.6" />
      </g>
    );
  }

  if (seat.kind === 'executive') {
    return (
      <g transform={`translate(${cx}, ${cy}) rotate(${rot})${s}`}>
        {/* Subtle drop shadow */}
        <ellipse cx="0" cy="2" rx="15" ry="13" fill="rgba(26,25,23,0.08)" />
        {/* Armrests */}
        <rect x="-15" y="-6" width="3.5" height="14" rx="1.5" fill="#4A3E35" />
        <rect x="11.5" y="-6" width="3.5" height="14" rx="1.5" fill="#4A3E35" />
        {/* Leather seat */}
        <rect
          x="-12"
          y="-10"
          width="24"
          height="20"
          rx="5"
          fill="#6C5340"
          stroke="#3E3026"
          strokeWidth="1.1"
        />
        {/* High executive backrest (behind facing direction = +Y before rotation) */}
        <rect
          x="-13.5"
          y="7"
          width="27"
          height="6.5"
          rx="3"
          fill="#4A382B"
          stroke="#2E231B"
          strokeWidth="1"
        />
      </g>
    );
  }

  if (seat.kind === 'cafe') {
    return (
      <g transform={`translate(${cx}, ${cy}) rotate(${rot})${s}`}>
        <circle
          cx="0"
          cy="1"
          r="10.5"
          fill="rgba(26,25,23,0.06)"
        />
        <circle
          cx="0"
          cy="0"
          r="10"
          fill="#E5D5BE"
          stroke="#755C40"
          strokeWidth="1"
        />
        {/* Bentwood curved back */}
        <path
          d="M -9 4 Q 0 13 9 4"
          fill="none"
          stroke="#6A4E32"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </g>
    );
  }

  // Standard studio / meeting / visitor architectural office chair
  const seatFill = seat.kind === 'visitor' ? '#DDD4C5' : '#E2DDD4';
  const backFill = seat.kind === 'visitor' ? '#7E6E5D' : '#57524A';

  return (
    <g transform={`translate(${cx}, ${cy}) rotate(${rot})${s}`}>
      <ellipse cx="0" cy="2" rx="12" ry="10.5" fill="rgba(26,25,23,0.06)" />
      {/* Seat pan */}
      <rect
        x="-10.5"
        y="-9"
        width="21"
        height="18"
        rx="4.5"
        fill={seatFill}
        stroke="#5F5950"
        strokeWidth="0.95"
      />
      {/* Ergonomic backrest */}
      <rect
        x="-11"
        y="6.5"
        width="22"
        height="4.8"
        rx="2.4"
        fill={backFill}
        stroke="#3D3933"
        strokeWidth="0.85"
      />
    </g>
  );
}

/**
 * Architectural top-down potted plant (drafted botanical plan, restrained olive/sage tones).
 */
function ArchitecturalPlant({
  cx,
  cy,
  scale = 1,
}: {
  cx: number;
  cy: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
      <circle cx="1.5" cy="2" r="14" fill="rgba(26,25,23,0.07)" />
      {/* Ceramic/terracotta planter */}
      <circle cx="0" cy="0" r="11.5" fill="#D4C7B4" stroke="#7A6D5D" strokeWidth="1" />
      <circle cx="0" cy="0" r="8.5" fill="#6F5C48" opacity="0.65" />
      {/* Layered architectural foliage petals */}
      <ellipse cx="-6" cy="-5" rx="7" ry="4" transform="rotate(-38 -6 -5)" fill="#587454" />
      <ellipse cx="6" cy="-4" rx="7.2" ry="3.8" transform="rotate(32 6 -4)" fill="#668461" />
      <ellipse cx="-5" cy="6" rx="6.8" ry="3.8" transform="rotate(38 -5 6)" fill="#668461" />
      <ellipse cx="6" cy="5.5" rx="6.5" ry="3.8" transform="rotate(-35 6 5.5)" fill="#4D6849" />
      <ellipse cx="0" cy="-7" rx="5.5" ry="3.2" fill="#7C9A76" />
      <ellipse cx="0" cy="7" rx="5.2" ry="3" fill="#5D7B59" />
      <circle cx="0" cy="0" r="3" fill="#88A582" />
    </g>
  );
}

/**
 * Top-down dual-monitor workstation cluster (monitors, keyboard, mouse pad, optional cup).
 */
function WorkstationRig({
  x,
  y,
  facing = 'S',
  dual = true,
  hasMug = false,
  scale = 1,
}: {
  x: number;
  y: number;
  facing?: 'N' | 'S';
  dual?: boolean;
  hasMug?: boolean;
  scale?: number;
}) {
  // facing='S' means person sits north of desk looking south (+Y)
  const flip = facing === 'N' ? 180 : 0;
  const s = scale === 1 ? '' : ` scale(${scale})`;
  return (
    <g transform={`translate(${x}, ${y}) rotate(${flip})${s}`}>
      {/* Monitor(s) toward the back edge of desk */}
      {dual ? (
        <>
          <rect
            x="-21"
            y="4"
            width="19"
            height="4"
            rx="1.2"
            transform="rotate(6 -11 6)"
            fill="#2B2E33"
          />
          <rect
            x="2"
            y="4"
            width="19"
            height="4"
            rx="1.2"
            transform="rotate(-6 11 6)"
            fill="#2B2E33"
          />
        </>
      ) : (
        <rect x="-15" y="4.5" width="30" height="4.2" rx="1.3" fill="#2B2E33" />
      )}
      {/* Keyboard */}
      <rect x="-10" y="-6.5" width="20" height="5.5" rx="1.2" fill="#F2EFE8" stroke="#6E695F" strokeWidth="0.7" />
      {/* Mouse */}
      <rect x="13" y="-5.5" width="3.5" height="5" rx="1.6" fill="#DDD7CC" stroke="#6E695F" strokeWidth="0.65" />
      {/* Ceramic mug */}
      {hasMug && (
        <g transform="translate(-17, -4)">
          <circle cx="0" cy="0" r="3" fill="#FAF8F4" stroke="#8C6239" strokeWidth="0.8" />
          <circle cx="0" cy="0" r="1.6" fill="#7A522C" opacity="0.65" />
        </g>
      )}
    </g>
  );
}

function renderDynamicFloorItem(item: Dynamic2DFurniture, idx: number) {
  switch (item.kind) {
    case 'rug':
      return (
        <g key={`rug-${idx}`}>
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx="5"
            fill={item.color ?? '#E7DEC9'}
            fillOpacity="0.65"
            stroke="#C7BCA6"
            strokeWidth="0.9"
          />
        </g>
      );
    case 'sofa':
      return (
        <g key={`sofa-${idx}`}>
          <rect
            x={item.x + 1.5}
            y={item.y + 2}
            width={item.width}
            height={item.height}
            rx="4"
            fill="rgba(26,25,23,0.08)"
          />
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx="4"
            fill="#DFD8CA"
            stroke="#6F685C"
            strokeWidth="1.05"
          />
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={6.5}
            rx="2.5"
            fill="#C7BEB0"
            stroke="#6F685C"
            strokeWidth="0.8"
          />
          <line
            x1={item.x + item.width / 3}
            y1={item.y + 6.5}
            x2={item.x + item.width / 3}
            y2={item.y + item.height}
            stroke="#9B9283"
            strokeWidth="0.7"
          />
          <line
            x1={item.x + (item.width * 2) / 3}
            y1={item.y + 6.5}
            x2={item.x + (item.width * 2) / 3}
            y2={item.y + item.height}
            stroke="#9B9283"
            strokeWidth="0.7"
          />
        </g>
      );
    case 'terrace-bench':
      return (
        <g key={`bench-${idx}`}>
          <rect
            x={item.x + 1.5}
            y={item.y + 2}
            width={item.width}
            height={item.height}
            rx="3.5"
            fill="rgba(26,25,23,0.08)"
          />
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx="3.5"
            fill="#C9AD86"
            stroke="#6B563A"
            strokeWidth="1.05"
          />
          <line
            x1={item.x + 4}
            y1={item.y + item.height * 0.35}
            x2={item.x + item.width - 4}
            y2={item.y + item.height * 0.35}
            stroke="#9D835F"
            strokeWidth="0.7"
          />
          <line
            x1={item.x + 4}
            y1={item.y + item.height * 0.68}
            x2={item.x + item.width - 4}
            y2={item.y + item.height * 0.68}
            stroke="#9D835F"
            strokeWidth="0.7"
          />
        </g>
      );
    case 'presentation-wall':
      return (
        <g key={`pwall-${idx}`}>
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx="2"
            fill="#25282D"
          />
          <rect
            x={item.x + item.width}
            y={item.y + 10}
            width="2"
            height={Math.max(20, item.height - 20)}
            fill="#4C7496"
            opacity="0.45"
          />
        </g>
      );
    case 'whiteboard':
      return (
        <g key={`wb-${idx}`}>
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx="1.5"
            fill="#FFFFFF"
            stroke="#8C99A6"
            strokeWidth="0.95"
          />
          <line
            x1={item.x + item.width / 2}
            y1={item.y + 16}
            x2={item.x + item.width / 2}
            y2={item.y + item.height - 24}
            stroke="#2B5B84"
            strokeWidth="0.75"
            opacity="0.5"
          />
        </g>
      );
    case 'plant':
      return <ArchitecturalPlant key={`plant-${idx}`} cx={item.cx} cy={item.cy} scale={item.scale} />;
    default:
      return null;
  }
}

function renderDynamicTopFurniture(
  item: Dynamic2DFurniture,
  idx: number,
  isFull: boolean,
) {
  switch (item.kind) {
    case 'workbench': {
      const cellW = item.width / Math.max(1, item.cols);
      const rigScale = Math.min(0.95, (cellW - 4) / 42, (item.height - 4) / 22);
      return (
        <g key={`wb-${idx}`}>
          <rect
            x={item.x + 1.5}
            y={item.y + 2}
            width={item.width}
            height={item.height}
            rx="2.5"
            fill="rgba(26,25,23,0.07)"
          />
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx="2.5"
            fill="#DEC8AB"
            stroke="#78634B"
            strokeWidth="1.05"
          />
          {Array.from({ length: item.cols - 1 }).map((_, divIdx) => {
            const dx = item.x + (divIdx + 1) * cellW;
            return (
              <line
                key={divIdx}
                x1={dx}
                y1={item.y}
                x2={dx}
                y2={item.y + item.height}
                stroke="#9C876E"
                strokeWidth="0.7"
              />
            );
          })}
          {Array.from({ length: item.cols }).map((_, cIdx) => (
            <WorkstationRig
              key={cIdx}
              x={item.x + (cIdx + 0.5) * cellW}
              y={item.y + item.height / 2}
              facing={item.facing}
              dual={item.dual}
              hasMug={isFull && cIdx % 3 === 0}
              scale={rigScale}
            />
          ))}
        </g>
      );
    }
    case 'exec-desk': {
      const left = item.x - item.width / 2;
      const top = item.y - item.height / 2;
      return (
        <g key={`exec-${idx}`}>
          <rect
            x={left + 2}
            y={top + 2.5}
            width={item.width}
            height={item.height}
            rx="3"
            fill="rgba(26,25,23,0.1)"
          />
          <rect
            x={left}
            y={top}
            width={item.width}
            height={item.height}
            rx="3"
            fill="#B3895E"
            stroke="#5C4227"
            strokeWidth="1.15"
          />
          <rect
            x={item.x - item.width * 0.24}
            y={top + 5}
            width={item.width * 0.48}
            height={item.height - 10}
            rx="1.5"
            fill="#3B3530"
            opacity="0.82"
          />
          <rect
            x={item.x - 14}
            y={top + item.height - 9}
            width="28"
            height="3.2"
            rx="1"
            fill="#1F2226"
          />
          <circle cx={left + item.width - 10} cy={top + 10} r="4" fill="#D4A95B" stroke="#7A5A22" strokeWidth="0.75" />
        </g>
      );
    }
    case 'conference-table': {
      const left = item.x - item.width / 2;
      const top = item.y - item.height / 2;
      return (
        <g key={`conf-${idx}`}>
          <rect
            x={left + 2}
            y={top + 2.5}
            width={item.width}
            height={item.height}
            rx={item.rx}
            fill="rgba(26,25,23,0.09)"
          />
          <rect
            x={left}
            y={top}
            width={item.width}
            height={item.height}
            rx={item.rx}
            fill="#CEB08A"
            stroke="#685139"
            strokeWidth="1.15"
          />
          {item.width > 36 && item.height > 36 && (
            <rect
              x={left + 8}
              y={top + 8}
              width={item.width - 16}
              height={item.height - 16}
              rx={Math.max(4, item.rx - 6)}
              fill="none"
              stroke="#B6956E"
              strokeWidth="0.65"
            />
          )}
          {item.hasHubs && (
            <>
              <rect x={item.x - 36} y={item.y - 6} width="26" height="12" rx="6" fill="#32353B" />
              <rect x={item.x + 10} y={item.y - 6} width="26" height="12" rx="6" fill="#32353B" />
            </>
          )}
        </g>
      );
    }
    case 'round-table':
      return (
        <g key={`round-${idx}`}>
          <circle cx={item.cx + 1.5} cy={item.cy + 2} r={item.r} fill="rgba(26,25,23,0.08)" />
          <circle
            cx={item.cx}
            cy={item.cy}
            r={item.r}
            fill={item.outdoor ? '#D5BE9A' : '#D7B892'}
            stroke="#6E5336"
            strokeWidth="1.05"
          />
          <circle
            cx={item.cx}
            cy={item.cy}
            r={Math.max(4, item.r - 4.5)}
            fill="none"
            stroke="#B6966F"
            strokeWidth="0.55"
          />
          {isFull && (
            <>
              <circle cx={item.cx - 4} cy={item.cy - 2} r="2.2" fill="#FAF8F4" stroke="#8C6239" strokeWidth="0.6" />
              <circle cx={item.cx + 4.5} cy={item.cy + 2.5} r="2.2" fill="#FAF8F4" stroke="#8C6239" strokeWidth="0.6" />
            </>
          )}
        </g>
      );
    case 'coffee-table':
      return (
        <g key={`ct-${idx}`}>
          <rect
            x={item.x + 1.5}
            y={item.y + 2}
            width={item.width}
            height={item.height}
            rx="6"
            fill="rgba(26,25,23,0.08)"
          />
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx="6"
            fill="#BA9369"
            stroke="#63482B"
            strokeWidth="1"
          />
          <circle
            cx={item.x + item.width * 0.68}
            cy={item.y + item.height / 2}
            r="5"
            fill="#E6DFD2"
            stroke="#9C8F7C"
            strokeWidth="0.6"
          />
        </g>
      );
    case 'bar-counter':
      return (
        <g key={`bar-${idx}`}>
          <rect
            x={item.x + 1.5}
            y={item.y + 2}
            width={item.width}
            height={item.height}
            rx="3.5"
            fill="rgba(26,25,23,0.08)"
          />
          <rect
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            rx="3.5"
            fill={item.isEspresso ? '#E6DAC8' : '#DEC8AA'}
            stroke="#755E44"
            strokeWidth="1.05"
          />
          {item.isEspresso ? (
            <>
              <rect
                x={item.x}
                y={item.y + item.height - 9}
                width={item.width}
                height="9"
                rx="1.5"
                fill="#C9A882"
                stroke="#7A6247"
                strokeWidth="0.75"
              />
              <rect x={item.x + 22} y={item.y + 5} width="38" height="14" rx="2" fill="#3B3D40" />
              <rect x={item.x + 144} y={item.y + 5} width="58" height="14" rx="2" fill="#F6F2EB" stroke="#9C8E7A" strokeWidth="0.7" />
              <rect x={item.x + 258} y={item.y + 5} width="38" height="14" rx="2.5" fill="#D5DADE" stroke="#7A828A" strokeWidth="0.7" />
            </>
          ) : (
            <>
              <rect x={item.x + 4} y={item.y + item.height * 0.25} width={item.width - 8} height="10" rx="1.2" fill="#2E3238" opacity="0.82" />
              <rect x={item.x + 4} y={item.y + item.height * 0.65} width={item.width - 8} height="10" rx="1.2" fill="#2E3238" opacity="0.82" />
            </>
          )}
        </g>
      );
    default:
      return null;
  }
}

export function RoomArchitecturalInterior({
  room,
  detail = 'plan',
  occupiedSeatIds,
}: RoomArchitecturalInteriorProps) {
  const layout = getRoom2DLayout(room);
  const seats = layout.seats;
  const occupied = occupiedSeatIds ?? new Set<string>();
  const isFull = detail === 'full';
  const workVariant = room.type === 'WORK' ? resolveWorkVariant(room) : null;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${layout.viewWidth} ${layout.viewHeight}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <defs>
        {/* Subtle warm north-window sunlight cast */}
        <linearGradient id={`sunWash-${room.slug}`} x1="0" y1="0" x2="0.15" y2="1">
          <stop offset="0%" stopColor="#FFF8E6" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#FFF8E6" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#FFF8E6" stopOpacity="0" />
        </linearGradient>

        {/* Veranda dappled outdoor sunlight */}
        <linearGradient id={`terraceSun-${room.slug}`} x1="0" y1="1" x2="0.65" y2="0">
          <stop offset="0%" stopColor="#FFFDF3" stopOpacity="0.48" />
          <stop offset="50%" stopColor="#EEF5E9" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* ================================================================ */}
      {/* DYNAMIC SCALED ARCHITECTURAL LAYOUT (when seatCount > template)  */}
      {/* Guarantees all 1–100 seats align cleanly with matching furniture */}
      {/* ================================================================ */}
      {layout.isDynamic ? (
        <g>
          {room.type === 'VERANDA' ? (
            <rect
              x="0"
              y="0"
              width={layout.viewWidth}
              height={layout.viewHeight}
              fill={`url(#terraceSun-${room.slug})`}
            />
          ) : (
            <>
              <rect
                x={layout.viewWidth * 0.19}
                y="4"
                width={layout.viewWidth * 0.62}
                height={layout.viewHeight * 0.32}
                fill={`url(#sunWash-${room.slug})`}
              />
              <rect
                x={layout.viewWidth * 0.215}
                y="1"
                width={layout.viewWidth * 0.57}
                height="5"
                fill="#DCE6EB"
                stroke="#6E7880"
                strokeWidth="0.8"
              />
            </>
          )}

          {/* Layer 1: Floor rugs, sofas, benches, wall boards & plants */}
          {layout.furniture.map((item, idx) => renderDynamicFloorItem(item, idx))}

          {/* Layer 2: Every single seat chair (scaled cleanly for density) */}
          {seats.map((seat) => (
            <PlanChair
              key={seat.id}
              seat={seat}
              occupied={occupied.has(seat.id)}
              scale={layout.chairScale}
              viewWidth={layout.viewWidth}
              viewHeight={layout.viewHeight}
            />
          ))}

          {/* Layer 3: Desks, tables & counters over tucked chair fronts */}
          {layout.furniture.map((item, idx) => renderDynamicTopFurniture(item, idx, isFull))}

          {/* Southern Glass Balcony Railing for scaled Veranda */}
          {room.type === 'VERANDA' && (
            <g>
              <rect
                x="12"
                y={layout.viewHeight - 15}
                width={layout.viewWidth - 24}
                height="7"
                rx="1.5"
                fill="#D9E5DF"
                stroke="#4D6659"
                strokeWidth="1"
              />
              {Array.from({ length: layout.viewWidth > 500 ? 9 : 6 }).map((_, idx, arr) => {
                const px = 44 + (idx / Math.max(1, arr.length - 1)) * (layout.viewWidth - 88);
                return (
                  <rect
                    key={idx}
                    x={px - 2}
                    y={layout.viewHeight - 16.5}
                    width="4"
                    height="10"
                    rx="1"
                    fill="#3E4B44"
                  />
                );
              })}
            </g>
          )}
        </g>
      ) : (
        <>
      {/* ================================================================ */}
      {/* CABIN: Executive Walnut Desk, Woven Rug, Credenza, Window Light  */}
      {/* ================================================================ */}
      {room.type === 'CABIN' && (
        <g>
          {/* Daylight cast from north window */}
          <rect x="76" y="4" width="248" height="106" fill={`url(#sunWash-${room.slug})`} />
          {/* North window glazing bar */}
          <rect x="86" y="1" width="228" height="6" fill="#DCE6EB" stroke="#6E7880" strokeWidth="0.9" />
          <line x1="162" y1="1" x2="162" y2="7" stroke="#6E7880" strokeWidth="0.9" />
          <line x1="238" y1="1" x2="238" y2="7" stroke="#6E7880" strokeWidth="0.9" />

          {/* Woven wool area rug */}
          <rect
            x="92"
            y="42"
            width="216"
            height="176"
            rx="4"
            fill="#E7DEC9"
            fillOpacity="0.62"
            stroke="#C2B49B"
            strokeWidth="1"
          />
          <rect
            x="98"
            y="48"
            width="204"
            height="164"
            rx="2"
            fill="none"
            stroke="#CBBFA7"
            strokeWidth="0.7"
            strokeDasharray="4 3"
          />

          {/* Side Credenza / Bookcase along west wall */}
          <rect x="12" y="54" width="26" height="148" rx="2.5" fill="#B9956B" stroke="#634A2E" strokeWidth="1.1" />
          <line x1="12" y1="104" x2="38" y2="104" stroke="#634A2E" strokeWidth="0.8" />
          <line x1="12" y1="154" x2="38" y2="154" stroke="#634A2E" strokeWidth="0.8" />
          {isFull && (
            <>
              <rect x="16" y="64" width="16" height="24" rx="1" fill="#F2ECE0" opacity="0.7" />
              <circle cx="25" cy="128" r="5" fill="#EAE2D3" stroke="#7A6248" strokeWidth="0.7" />
            </>
          )}

          {/* Round corner side table on east wall */}
          <circle cx="362" cy="144" r="14" fill="#D5B996" stroke="#6E5233" strokeWidth="1" />
          {isFull && <circle cx="362" cy="144" r="4" fill="#FAF8F4" stroke="#8C6239" strokeWidth="0.7" />}

          {/* Potted Fiddle-Leaf Fig */}
          <ArchitecturalPlant cx={360} cy={46} scale={1.15} />

          {/* Chairs rendered BEFORE desk so knees tuck naturally underneath */}
          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* Executive L-Shaped Walnut Desk */}
          <g>
            {/* Soft architectural shadow */}
            <path
              d="M 128 102 H 274 V 164 H 242 V 146 H 128 Z"
              fill="rgba(26,25,23,0.1)"
              transform="translate(2, 3)"
            />
            <path
              d="M 128 99 H 274 V 161 H 242 V 143 H 128 Z"
              fill="#B3895E"
              stroke="#5C4227"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            {/* Leather desk blotter */}
            <rect x="166" y="106" width="66" height="29" rx="2" fill="#3B3530" opacity="0.82" />
            {/* Slim executive display & keyboard */}
            <rect x="180" y="128" width="38" height="4.2" rx="1.2" fill="#1F2226" />
            <rect x="186" y="112" width="26" height="6.5" rx="1.2" fill="#EAE6DD" />
            {/* Notebook & brass desk lamp */}
            <rect x="138" y="111" width="16" height="20" rx="1.2" fill="#FAF8F3" stroke="#8C7E6A" strokeWidth="0.7" />
            <circle cx="256" cy="116" r="6" fill="#D4A95B" stroke="#7A5A22" strokeWidth="0.9" />
            {isFull && (
              <circle cx="256" cy="145" r="3.2" fill="#FAF8F4" stroke="#6E4F30" strokeWidth="0.8" />
            )}
          </g>
        </g>
      )}

      {/* ================================================================ */}
      {/* WORK BAY — DEVELOPER: Dual Engineering Benches + Monitors        */}
      {/* ================================================================ */}
      {room.type === 'WORK' && workVariant === 'developer' && (
        <g>
          {/* West wall glass whiteboard */}
          <rect x="7" y="64" width="7" height="132" rx="1.5" fill="#FFFFFF" stroke="#8C99A6" strokeWidth="1" />
          <line x1="10.5" y1="84" x2="10.5" y2="146" stroke="#2B5B84" strokeWidth="0.8" opacity="0.5" />

          {/* East wall studio shelving / coffee side credenza */}
          <rect x="372" y="88" width="19" height="84" rx="2" fill="#D4C2A8" stroke="#7A6853" strokeWidth="1" />
          <ArchitecturalPlant cx={376} cy={38} scale={0.95} />

          {/* Chairs underneath workbenches */}
          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* North Engineering Workbench */}
          <g>
            <rect x="52" y="65" width="292" height="35" rx="3" fill="rgba(26,25,23,0.07)" transform="translate(1.5, 2.5)" />
            <rect x="52" y="63" width="292" height="35" rx="3" fill="#DEC8AB" stroke="#78634B" strokeWidth="1.15" />
            {/* Desk dividers */}
            <line x1="125" y1="63" x2="125" y2="98" stroke="#9C876E" strokeWidth="0.8" />
            <line x1="198" y1="63" x2="198" y2="98" stroke="#9C876E" strokeWidth="0.8" />
            <line x1="271" y1="63" x2="271" y2="98" stroke="#9C876E" strokeWidth="0.8" />
            <WorkstationRig x={88} y={80} facing="S" dual hasMug />
            <WorkstationRig x={160} y={80} facing="S" dual />
            <WorkstationRig x={232} y={80} facing="S" dual hasMug={isFull} />
            <WorkstationRig x={304} y={80} facing="S" dual />
          </g>

          {/* South Engineering Workbench */}
          <g>
            <rect x="52" y="164" width="292" height="35" rx="3" fill="rgba(26,25,23,0.07)" transform="translate(1.5, 2.5)" />
            <rect x="52" y="162" width="292" height="35" rx="3" fill="#DEC8AB" stroke="#78634B" strokeWidth="1.15" />
            <line x1="125" y1="162" x2="125" y2="197" stroke="#9C876E" strokeWidth="0.8" />
            <line x1="198" y1="162" x2="198" y2="197" stroke="#9C876E" strokeWidth="0.8" />
            <line x1="271" y1="162" x2="271" y2="197" stroke="#9C876E" strokeWidth="0.8" />
            <WorkstationRig x={88} y={179} facing="N" dual />
            <WorkstationRig x={160} y={179} facing="N" dual hasMug />
            <WorkstationRig x={232} y={179} facing="N" dual />
            <WorkstationRig x={304} y={179} facing="N" dual hasMug={isFull} />
          </g>
        </g>
      )}

      {/* ================================================================ */}
      {/* WORK BAY — DESIGNER: Central Critique Table + Side Studio Desks  */}
      {/* ================================================================ */}
      {room.type === 'WORK' && workVariant === 'designer' && (
        <g>
          {/* Subtle woven studio mat under central critique table */}
          <rect
            x="96"
            y="48"
            width="208"
            height="164"
            rx="6"
            fill="#EAE4DA"
            fillOpacity="0.6"
            stroke="#CFC6B8"
            strokeWidth="0.9"
          />
          {/* North Pin-Up Rail */}
          <rect x="116" y="7" width="168" height="6" rx="1.5" fill="#EDE7DC" stroke="#8C8273" strokeWidth="0.9" />
          <ArchitecturalPlant cx={40} cy={28} scale={0.95} />
          <ArchitecturalPlant cx={360} cy={230} scale={0.9} />

          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* West Studio Desk */}
          <rect x="22" y="64" width="38" height="132" rx="3" fill="#DECAB0" stroke="#7B674F" strokeWidth="1.1" />
          <rect x="28" y="84" width="6" height="28" rx="1.5" fill="#2B2E33" />
          <rect x="28" y="148" width="6" height="28" rx="1.5" fill="#2B2E33" />

          {/* East Studio Desk */}
          <rect x="340" y="64" width="38" height="132" rx="3" fill="#DECAB0" stroke="#7B674F" strokeWidth="1.1" />
          <rect x="366" y="84" width="6" height="28" rx="1.5" fill="#2B2E33" />
          <rect x="366" y="148" width="6" height="28" rx="1.5" fill="#2B2E33" />

          {/* Central Critique / Prototyping Table */}
          <rect x="114" y="88" width="172" height="84" rx="10" fill="rgba(26,25,23,0.08)" transform="translate(2, 3)" />
          <rect x="114" y="86" width="172" height="84" rx="10" fill="#E6D8C3" stroke="#75634D" strokeWidth="1.2" />
          {/* Layout sheets, swatch cards & drawing tablet */}
          <rect x="134" y="102" width="44" height="30" rx="1.5" fill="#FAF9F5" stroke="#B5ADA0" strokeWidth="0.7" />
          <rect x="142" y="138" width="28" height="18" rx="1.5" fill="#2D3136" opacity="0.88" />
          <rect x="196" y="106" width="36" height="44" rx="1.5" fill="#FAF9F5" stroke="#B5ADA0" strokeWidth="0.7" />
          {/* Color swatches */}
          <rect x="246" y="112" width="8" height="14" rx="1" fill="#6D547E" opacity="0.75" />
          <rect x="257" y="112" width="8" height="14" rx="1" fill="#C98A54" opacity="0.75" />
          <rect x="246" y="130" width="8" height="14" rx="1" fill="#4E7359" opacity="0.75" />
          <rect x="257" y="130" width="8" height="14" rx="1" fill="#3B5B78" opacity="0.75" />
        </g>
      )}

      {/* ================================================================ */}
      {/* WORK BAY — MARKETING: Dual Collaborative Pods + Campaign Board   */}
      {/* ================================================================ */}
      {room.type === 'WORK' && workVariant === 'marketing' && (
        <g>
          {/* North Campaign Board */}
          <rect x="78" y="7" width="244" height="7" rx="1.5" fill="#FFFFFF" stroke="#8C8070" strokeWidth="0.9" />
          <ArchitecturalPlant cx={368} cy={42} scale={0.95} />
          <ArchitecturalPlant cx={30} cy={222} scale={0.85} />

          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* Left Collaborative Pod */}
          <rect x="44" y="84" width="132" height="90" rx="8" fill="rgba(26,25,23,0.07)" transform="translate(2, 3)" />
          <rect x="44" y="82" width="132" height="90" rx="8" fill="#E1CCA9" stroke="#7B6446" strokeWidth="1.15" />
          <line x1="44" y1="127" x2="176" y2="127" stroke="#A68D6A" strokeWidth="0.8" />
          <WorkstationRig x={80} y={102} facing="S" dual={false} hasMug />
          <WorkstationRig x={140} y={102} facing="S" dual={false} />
          <WorkstationRig x={80} y={152} facing="N" dual={false} />
          <WorkstationRig x={140} y={152} facing="N" dual={false} hasMug={isFull} />

          {/* Right Collaborative Pod */}
          <rect x="212" y="84" width="132" height="90" rx="8" fill="rgba(26,25,23,0.07)" transform="translate(2, 3)" />
          <rect x="212" y="82" width="132" height="90" rx="8" fill="#E1CCA9" stroke="#7B6446" strokeWidth="1.15" />
          <line x1="212" y1="127" x2="344" y2="127" stroke="#A68D6A" strokeWidth="0.8" />
          <WorkstationRig x={248} y={102} facing="S" dual={false} />
          <WorkstationRig x={308} y={102} facing="S" dual={false} hasMug />
          <WorkstationRig x={248} y={152} facing="N" dual={false} hasMug={isFull} />
          <WorkstationRig x={308} y={152} facing="N" dual={false} />
        </g>
      )}

      {/* ================================================================ */}
      {/* MEETING ROOM: Acoustic Slats, Wall Display, Pill Conference Table*/}
      {/* ================================================================ */}
      {room.type === 'MEETING' && (
        <g>
          {/* North daylight window */}
          <rect x="108" y="1" width="184" height="5.5" fill="#DCE6EB" stroke="#6E7880" strokeWidth="0.85" />
          <rect x="100" y="6" width="200" height="84" fill={`url(#sunWash-${room.slug})`} />

          {/* West Wall Display Screen */}
          <rect x="8" y="76" width="8" height="108" rx="2" fill="#282B30" />
          <rect x="16" y="84" width="2" height="92" fill="#5D7D99" opacity="0.45" />

          {/* Subtle room carpet outline */}
          <rect
            x="48"
            y="34"
            width="304"
            height="192"
            rx="12"
            fill="#EBE9E2"
            fillOpacity="0.65"
            stroke="#D2CFC5"
            strokeWidth="0.9"
          />
          <ArchitecturalPlant cx={368} cy={38} scale={0.95} />

          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* Pill-shaped Oak Meeting Table */}
          <rect x="92" y="86" width="216" height="88" rx="38" fill="rgba(26,25,23,0.09)" transform="translate(2, 3)" />
          <rect x="92" y="84" width="216" height="88" rx="38" fill="#D9C1A0" stroke="#6E5A43" strokeWidth="1.25" />
          {/* Inner bevel line */}
          <rect x="104" y="94" width="192" height="68" rx="30" fill="none" stroke="#C0A583" strokeWidth="0.7" />
          {/* Center speakerphone hub & water carafe */}
          <rect x="178" y="120" width="44" height="16" rx="8" fill="#35383E" />
          <circle cx="200" cy="128" r="2.5" fill="#58C48B" opacity="0.8" />
          <circle cx="242" cy="128" r="6" fill="#E3EDF2" stroke="#7A8F9E" strokeWidth="0.8" />
          {isFull && (
            <>
              <rect x="128" y="102" width="16" height="11" rx="1" fill="#FAF9F5" opacity="0.85" />
              <rect x="252" y="144" width="18" height="12" rx="1" fill="#31353B" opacity="0.8" />
            </>
          )}
        </g>
      )}

      {/* ================================================================ */}
      {/* CONFERENCE HALL: Presentation Wall, Boardroom Table & Gallery    */}
      {/* ================================================================ */}
      {room.type === 'CONFERENCE' && (
        <g>
          {/* North window strip */}
          <rect x="86" y="1" width="228" height="5.5" fill="#DCE6EB" stroke="#6E7880" strokeWidth="0.85" />
          <rect x="78" y="6" width="244" height="76" fill={`url(#sunWash-${room.slug})`} />

          {/* Wide All-Hands Presentation Wall */}
          <rect x="8" y="42" width="9" height="176" rx="2" fill="#25282D" />
          <rect x="17" y="54" width="2.5" height="152" fill="#4C7496" opacity="0.4" />
          {/* Presenter lectern in front of presenter seat */}
          <rect x="68" y="114" width="12" height="32" rx="2" fill="#9A7853" stroke="#59432B" strokeWidth="1" />

          {/* Acoustic floor inset */}
          <rect
            x="84"
            y="28"
            width="284"
            height="204"
            rx="8"
            fill="#EAE8E0"
            fillOpacity="0.6"
            stroke="#D0CDC2"
            strokeWidth="0.9"
          />

          <ArchitecturalPlant cx={368} cy={30} scale={0.85} />
          <ArchitecturalPlant cx={368} cy={230} scale={0.85} />

          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* Grand Timber Conference Table */}
          <rect x="96" y="76" width="204" height="108" rx="24" fill="rgba(26,25,23,0.09)" transform="translate(2, 3)" />
          <rect x="96" y="74" width="204" height="108" rx="24" fill="#CEB08A" stroke="#685139" strokeWidth="1.25" />
          <rect x="110" y="88" width="176" height="80" rx="16" fill="none" stroke="#B6956E" strokeWidth="0.75" />
          {/* Twin acoustic hubs */}
          <rect x="148" y="121" width="32" height="14" rx="7" fill="#32353B" />
          <rect x="218" y="121" width="32" height="14" rx="7" fill="#32353B" />
        </g>
      )}

      {/* ================================================================ */}
      {/* COMMON ROOM: Linen L-Sofa, Wool Rug, Coffee Table & Work Bar     */}
      {/* ================================================================ */}
      {room.type === 'COMMON' && (
        <g>
          {/* Large Warm Woven Lounge Rug */}
          <rect
            x="30"
            y="40"
            width="206"
            height="182"
            rx="6"
            fill="#E7DFD0"
            fillOpacity="0.82"
            stroke="#C7BCA6"
            strokeWidth="1"
          />
          <rect
            x="38"
            y="48"
            width="190"
            height="166"
            rx="3"
            fill="none"
            stroke="#D2C7B3"
            strokeWidth="0.8"
            strokeDasharray="5 4"
          />

          {/* L-Shaped Architectural Linen Sofa */}
          <g>
            {/* Sofa shadow */}
            <path
              d="M 46 56 H 214 V 92 H 84 V 180 H 46 Z"
              fill="rgba(26,25,23,0.08)"
              transform="translate(2, 3)"
            />
            {/* Sofa frame & cushions */}
            <path
              d="M 46 54 H 214 V 90 H 84 V 178 H 46 Z"
              fill="#DFD8CA"
              stroke="#6F685C"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            {/* Backrest bolster */}
            <path
              d="M 46 54 H 214 V 64 H 56 V 178 H 46 Z"
              fill="#C7BEB0"
              stroke="#6F685C"
              strokeWidth="0.9"
            />
            {/* Cushion seams */}
            <line x1="112" y1="64" x2="112" y2="90" stroke="#9B9283" strokeWidth="0.8" />
            <line x1="164" y1="64" x2="164" y2="90" stroke="#9B9283" strokeWidth="0.8" />
            <line x1="56" y1="132" x2="84" y2="132" stroke="#9B9283" strokeWidth="0.8" />
          </g>

          {/* Low Walnut Coffee Table */}
          <rect x="108" y="114" width="96" height="52" rx="10" fill="rgba(26,25,23,0.08)" transform="translate(2, 3)" />
          <rect x="108" y="112" width="96" height="52" rx="10" fill="#BA9369" stroke="#63482B" strokeWidth="1.15" />
          {/* Art book & ceramic tray */}
          <rect x="122" y="124" width="26" height="20" rx="1.5" fill="#F5F1E8" stroke="#8C7E6B" strokeWidth="0.7" />
          <circle cx="176" cy="138" r="10" fill="#E6DFD2" stroke="#9C8F7C" strokeWidth="0.7" />
          <circle cx="173" cy="136" r="3" fill="#FAF8F4" stroke="#7A522C" strokeWidth="0.7" />
          <circle cx="180" cy="141" r="3" fill="#FAF8F4" stroke="#7A522C" strokeWidth="0.7" />

          {/* Chairs & stools */}
          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* High Oak Touchdown Coworking Table on East Side */}
          <rect x="288" y="64" width="48" height="132" rx="6" fill="rgba(26,25,23,0.08)" transform="translate(2, 3)" />
          <rect x="288" y="62" width="48" height="132" rx="6" fill="#DEC8AA" stroke="#755E44" strokeWidth="1.15" />
          <rect x="300" y="88" width="24" height="16" rx="1.5" fill="#2E3238" opacity="0.85" />
          <rect x="300" y="152" width="24" height="16" rx="1.5" fill="#2E3238" opacity="0.85" />

          {/* Corner Olive Tree */}
          <ArchitecturalPlant cx={368} cy={34} scale={1.15} />
          <ArchitecturalPlant cx={36} cy={222} scale={0.9} />
        </g>
      )}

      {/* ================================================================ */}
      {/* VERANDA / BALCONY: Cedar Deck, Botanical Planters, Glass Railing */}
      {/* ================================================================ */}
      {room.type === 'VERANDA' && (
        <g>
          {/* Warm outdoor sunlight wash */}
          <rect x="0" y="0" width="400" height="260" fill={`url(#terraceSun-${room.slug})`} />

          {/* West & East Planter Troughs */}
          <rect x="10" y="16" width="22" height="106" rx="4" fill="#C4B69F" stroke="#7C6E59" strokeWidth="1" />
          <ArchitecturalPlant cx={21} cy={40} scale={0.95} />
          <ArchitecturalPlant cx={21} cy={92} scale={1.05} />

          <rect x="368" y="16" width="22" height="106" rx="4" fill="#C4B69F" stroke="#7C6E59" strokeWidth="1" />
          <ArchitecturalPlant cx={379} cy={42} scale={1.05} />
          <ArchitecturalPlant cx={379} cy={94} scale={0.95} />

          {/* South Corner Planters */}
          <ArchitecturalPlant cx={34} cy={224} scale={1.15} />
          <ArchitecturalPlant cx={366} cy={224} scale={1.15} />

          {/* Outdoor Chairs */}
          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* Left Outdoor Bistro Table */}
          <circle cx="126" cy="112" r="28" fill="rgba(26,25,23,0.08)" />
          <circle cx="124" cy="109" r="28" fill="#D5BE9A" stroke="#6E5A3E" strokeWidth="1.2" />
          <line x1="100" y1="101" x2="148" y2="101" stroke="#A68E6B" strokeWidth="0.7" />
          <line x1="97" y1="109" x2="151" y2="109" stroke="#A68E6B" strokeWidth="0.7" />
          <line x1="100" y1="117" x2="148" y2="117" stroke="#A68E6B" strokeWidth="0.7" />
          <circle cx="118" cy="106" r="3.2" fill="#FAF8F4" stroke="#6E5A3E" strokeWidth="0.7" />
          <circle cx="131" cy="113" r="3.2" fill="#FAF8F4" stroke="#6E5A3E" strokeWidth="0.7" />

          {/* Right Outdoor Bistro Table */}
          <circle cx="278" cy="112" r="28" fill="rgba(26,25,23,0.08)" />
          <circle cx="276" cy="109" r="28" fill="#D5BE9A" stroke="#6E5A3E" strokeWidth="1.2" />
          <line x1="252" y1="101" x2="300" y2="101" stroke="#A68E6B" strokeWidth="0.7" />
          <line x1="249" y1="109" x2="303" y2="109" stroke="#A68E6B" strokeWidth="0.7" />
          <line x1="252" y1="117" x2="300" y2="117" stroke="#A68E6B" strokeWidth="0.7" />
          <circle cx="274" cy="109" r="4.5" fill="#6F8C67" opacity="0.7" />

          {/* Slatted Cedar Terrace Bench facing north/view */}
          <rect x="138" y="189" width="124" height="24" rx="4" fill="rgba(26,25,23,0.08)" transform="translate(1.5, 2)" />
          <rect x="138" y="187" width="124" height="24" rx="4" fill="#C9AD86" stroke="#6B563A" strokeWidth="1.1" />
          <line x1="142" y1="194" x2="258" y2="194" stroke="#9D835F" strokeWidth="0.8" />
          <line x1="142" y1="201" x2="258" y2="201" stroke="#9D835F" strokeWidth="0.8" />
          <line x1="142" y1="207" x2="258" y2="207" stroke="#9D835F" strokeWidth="0.8" />

          {/* Southern Glass Balcony Balustrade / Railing */}
          <rect x="12" y="244" width="376" height="8" rx="1.5" fill="#D9E5DF" stroke="#4D6659" strokeWidth="1" />
          {[56, 114, 172, 228, 286, 344].map((px) => (
            <rect key={px} x={px - 2} y="242.5" width="4" height="11" rx="1" fill="#3E4B44" />
          ))}
        </g>
      )}

      {/* ================================================================ */}
      {/* CANTEEN: Built-in Espresso & Pantry Bar + Round Cafe Tables      */}
      {/* ================================================================ */}
      {room.type === 'CANTEEN' && (
        <g>
          {/* Built-in Pantry & Espresso Counter along North Wall */}
          <g>
            <rect x="26" y="12" width="348" height="44" rx="4" fill="rgba(26,25,23,0.08)" transform="translate(1.5, 2.5)" />
            {/* Countertop */}
            <rect x="26" y="10" width="348" height="44" rx="4" fill="#E6DAC8" stroke="#7A6247" strokeWidth="1.2" />
            {/* Oak serving overhang strip */}
            <rect x="26" y="42" width="348" height="12" rx="2" fill="#C9A882" stroke="#7A6247" strokeWidth="0.9" />
            {/* Espresso machine top-down */}
            <rect x="52" y="16" width="46" height="22" rx="2.5" fill="#3B3D40" stroke="#222326" strokeWidth="0.9" />
            <circle cx="66" cy="27" r="4" fill="#A6ADB5" />
            <circle cx="84" cy="27" r="4" fill="#A6ADB5" />
            {/* Ceramic cup rack */}
            {[114, 124, 134, 144].map((cx) => (
              <circle key={cx} cx={cx} cy="24" r="3.6" fill="#FAF8F4" stroke="#8C6239" strokeWidth="0.7" />
            ))}
            {/* Pastry / Snack Display */}
            <rect x="172" y="16" width="66" height="22" rx="2.5" fill="#F6F2EB" stroke="#9C8E7A" strokeWidth="0.85" />
            <circle cx="190" cy="27" r="5" fill="#D9A875" opacity="0.75" />
            <circle cx="206" cy="27" r="5" fill="#C99460" opacity="0.75" />
            <circle cx="222" cy="27" r="5" fill="#DEC196" opacity="0.75" />
            {/* Stainless sink basin */}
            <rect x="282" y="16" width="44" height="22" rx="3" fill="#D5DADE" stroke="#7A828A" strokeWidth="0.9" />
            <circle cx="304" cy="27" r="2.2" fill="#6E757D" />
            {/* Water carafe station */}
            <circle cx="348" cy="27" r="7" fill="#DCE9F0" stroke="#7B92A1" strokeWidth="0.85" />
          </g>

          <ArchitecturalPlant cx={376} cy={228} scale={0.95} />

          {/* Bar Stools & Bentwood Cafe Chairs */}
          {seats.map((seat) => (
            <PlanChair key={seat.id} seat={seat} occupied={occupied.has(seat.id)} />
          ))}

          {/* Three Round Oak Cafe Tables */}
          {[86, 200, 314].map((cx, idx) => (
            <g key={cx}>
              <circle cx={cx + 2} cy="167" r="25" fill="rgba(26,25,23,0.08)" />
              <circle cx={cx} cy="164" r="25" fill="#D7B892" stroke="#6E5336" strokeWidth="1.2" />
              <circle cx={cx} cy="164" r="19" fill="none" stroke="#C2A077" strokeWidth="0.6" />
              {/* Subtle plates / tea cups */}
              <circle cx={cx - 7} cy={162} r="3.2" fill="#FAF8F4" stroke="#8C6239" strokeWidth="0.75" />
              <circle cx={cx + 8} cy={167} r="3.2" fill="#FAF8F4" stroke="#8C6239" strokeWidth="0.75" />
              {idx === 1 && <circle cx={cx} cy={156} r="4.2" fill="#718F6A" opacity="0.65" />}
            </g>
          ))}
        </g>
      )}
        </>
      )}
    </svg>
  );
}
