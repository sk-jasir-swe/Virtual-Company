'use client';

import type { EffectiveAccessType, RoomType } from '@vo/shared';

interface RoomBlueprintBackdropProps {
  type: RoomType;
  access: EffectiveAccessType;
  isActive: boolean;
}

/**
 * Minimalist top-down architectural furniture & doorway schematic lines.
 * Rendered at hairline opacity so each room visually reads as a physical office space.
 */
export function RoomBlueprintBackdrop({ type, access, isActive }: RoomBlueprintBackdropProps) {
  const stroke = isActive ? 'rgba(26, 25, 23, 0.12)' : 'rgba(26, 25, 23, 0.08)';

  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 240 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {type === 'CABIN' && (
          <g stroke={stroke} strokeWidth="1.2" fill="none">
            {/* Executive desk */}
            <rect x="148" y="34" width="66" height="32" rx="3" />
            {/* Executive chair */}
            <rect x="172" y="18" width="18" height="10" rx="4" />
            {/* Visitor chairs */}
            <circle cx="166" cy="78" r="6" />
            <circle cx="196" cy="78" r="6" />
          </g>
        )}

        {type === 'WORK' && (
          <g stroke={stroke} strokeWidth="1.1" fill="none">
            {/* Dual studio workbenches */}
            <rect x="132" y="24" width="88" height="18" rx="2" />
            <line x1="162" y1="24" x2="162" y2="42" />
            <line x1="190" y1="24" x2="190" y2="42" />
            <rect x="132" y="64" width="88" height="18" rx="2" />
            <line x1="162" y1="64" x2="162" y2="82" />
            <line x1="190" y1="64" x2="190" y2="82" />
          </g>
        )}

        {(type === 'MEETING' || type === 'CONFERENCE') && (
          <g stroke={stroke} strokeWidth="1.15" fill="none">
            {/* Conference table */}
            <rect x="130" y="36" width="90" height="44" rx="14" />
            {/* Chairs around table */}
            <line x1="146" y1="28" x2="158" y2="28" />
            <line x1="170" y1="28" x2="182" y2="28" />
            <line x1="194" y1="28" x2="206" y2="28" />
            <line x1="146" y1="88" x2="158" y2="88" />
            <line x1="170" y1="88" x2="182" y2="88" />
            <line x1="194" y1="88" x2="206" y2="88" />
          </g>
        )}

        {type === 'COMMON' && (
          <g stroke={stroke} strokeWidth="1.1" fill="none">
            {/* Lounge sofa & coffee table */}
            <rect x="150" y="26" width="64" height="14" rx="4" />
            <rect x="162" y="50" width="40" height="22" rx="4" />
            <rect x="150" y="82" width="64" height="14" rx="4" />
          </g>
        )}

        {type === 'VERANDA' && (
          <g stroke="rgba(31, 122, 76, 0.16)" strokeWidth="1.1" fill="none">
            {/* Terrace corner planters */}
            <circle cx="212" cy="24" r="10" />
            <circle cx="212" cy="24" r="4" />
            <circle cx="212" cy="96" r="10" />
            <circle cx="212" cy="96" r="4" />
            {/* Outdoor bench */}
            <rect x="144" y="86" width="48" height="14" rx="3" />
          </g>
        )}

        {type === 'CANTEEN' && (
          <g stroke="rgba(140, 98, 57, 0.16)" strokeWidth="1.1" fill="none">
            {/* Round cafe tables */}
            <circle cx="158" cy="44" r="14" />
            <circle cx="158" cy="24" r="3.5" />
            <circle cx="158" cy="64" r="3.5" />
            <circle cx="204" cy="76" r="14" />
            <circle cx="184" cy="76" r="3.5" />
            <circle cx="224" cy="76" r="3.5" />
          </g>
        )}
      </svg>

      {/* Architectural Doorway Hardware Indicator along bottom wall */}
      {access === 'KNOCK_REQUIRED' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 28 16"
          className="pointer-events-none absolute bottom-0 left-5 h-3.5 w-7 text-[#B4690E]/55"
        >
          {/* Architectural 90-deg door leaf & swing arc */}
          <line x1="2" y1="15" x2="2" y2="2" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M 2 2 A 13 13 0 0 1 15 15"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeDasharray="2 2"
          />
        </svg>
      )}

      {access === 'DIRECT_ENTRY' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[1.5px] left-6 h-[3px] w-7 bg-paper-100"
        />
      )}
    </>
  );
}
