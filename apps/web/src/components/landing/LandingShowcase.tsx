'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BellRing,
  Box,
  Check,
  Clock,
  Coffee,
  CornerUpLeft,
  DoorClosed,
  LayoutGrid,
  Link2,
  Lock,
  Moon,
  PenTool,
  ShieldCheck,
  Sun,
  Timer,
  Trees,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';

type TabKey = 'spatial' | 'rbac' | 'collab' | 'rhythm';

const TABS: Array<{
  key: TabKey;
  index: string;
  label: string;
  headline: string;
  summary: string;
  tourParam: string;
  ctaLabel: string;
}> = [
  {
    key: 'spatial',
    index: '01',
    label: '3D HQ & 2D Blueprint',
    headline: 'Switch seamlessly between an architectural 3D floor and a drafting blueprint.',
    summary:
      'Orbit a sunlit or evening Three.js company floor with seated colleagues, or switch to the 2D drafting plan for rapid room-hopping. Click inside any room to choose a chair and enable gentle procedural room acoustics.',
    tourParam: '3d',
    ctaLabel: 'Explore 3D floor in Demo',
  },
  {
    key: 'rbac',
    index: '02',
    label: 'Knocking & RBAC',
    headline: 'Physical door etiquette enforced deterministically on the server.',
    summary:
      'Every room supports Direct Entry, Knock Required, or Restricted rules by role or individual. Private cabins notify occupants in real time to admit or decline knocks—and temporary knock guests never see prior cabin chat.',
    tourParam: 'knock',
    ctaLabel: 'Test knocking in Demo',
  },
  {
    key: 'collab',
    index: '03',
    label: 'Whiteboard, Chat & Polls',
    headline: 'Everything discussed in a room stays anchored to that room.',
    summary:
      'Sketch architectures on the synchronized room whiteboard, capture shared meeting notes with assignable action items, vote in live room polls, and issue zero-signup guest links for external clients.',
    tourParam: 'whiteboard',
    ctaLabel: 'Draw on whiteboard in Demo',
  },
  {
    key: 'rhythm',
    index: '04',
    label: 'Breaks, Focus & HRMS',
    headline: 'A healthy remote cadence with built-in attendance, breaks, and people ops.',
    summary:
      'Clock in naturally when stepping onto the floor, start 25-minute Focus Pomodoro blocks, walk out to the Veranda or Canteen for breaks with one-click return, and manage leaves, standups, and payroll in one place.',
    tourParam: 'break',
    ctaLabel: 'Try break & focus in Demo',
  },
];

type RoleDemo = 'Developer' | 'Designer' | 'CTO' | 'CEO';

const RBAC_MATRIX: Record<
  RoleDemo,
  Array<{ room: string; code: string; access: 'DIRECT_ENTRY' | 'KNOCK_REQUIRED' | 'RESTRICTED' }>
> = {
  Developer: [
    { room: 'CEO Cabin', code: 'CAB-01', access: 'KNOCK_REQUIRED' },
    { room: 'CTO Cabin', code: 'CAB-02', access: 'KNOCK_REQUIRED' },
    { room: 'Developer Room', code: 'DEV-01', access: 'DIRECT_ENTRY' },
    { room: 'HR Room', code: 'HR-01', access: 'RESTRICTED' },
  ],
  Designer: [
    { room: 'CEO Cabin', code: 'CAB-01', access: 'KNOCK_REQUIRED' },
    { room: 'Designer Room', code: 'DES-01', access: 'DIRECT_ENTRY' },
    { room: 'Developer Room', code: 'DEV-01', access: 'DIRECT_ENTRY' },
    { room: 'HR Room', code: 'HR-01', access: 'RESTRICTED' },
  ],
  CTO: [
    { room: 'CEO Cabin', code: 'CAB-01', access: 'KNOCK_REQUIRED' },
    { room: 'CTO Cabin', code: 'CAB-02', access: 'DIRECT_ENTRY' },
    { room: 'Developer Room', code: 'DEV-01', access: 'DIRECT_ENTRY' },
    { room: 'HR Room', code: 'HR-01', access: 'KNOCK_REQUIRED' },
  ],
  CEO: [
    { room: 'CEO Cabin', code: 'CAB-01', access: 'DIRECT_ENTRY' },
    { room: 'CTO Cabin', code: 'CAB-02', access: 'DIRECT_ENTRY' },
    { room: 'Developer Room', code: 'DEV-01', access: 'DIRECT_ENTRY' },
    { room: 'HR Room', code: 'HR-01', access: 'DIRECT_ENTRY' },
  ],
};

export function LandingShowcase() {
  const [activeTab, setActiveTab] = useState<TabKey>('spatial');

  // Interactive Specimen 01 state
  const [spatialMode, setSpatialMode] = useState<'3d' | '2d'>('3d');
  const [lighting, setLighting] = useState<'daylight' | 'evening'>('daylight');

  // Interactive Specimen 02 state
  const [selectedRole, setSelectedRole] = useState<RoleDemo>('Developer');
  const [knockDecision, setKnockDecision] = useState<'PENDING' | 'ACCEPTED' | 'DECLINED'>('PENDING');

  // Interactive Specimen 03 state
  const [pollVotes, setPollVotes] = useState<number[]>([5, 3, 2]);
  const [votedIndex, setVotedIndex] = useState<number | null>(0);

  // Interactive Specimen 04 state
  const [onBreakDemo, setOnBreakDemo] = useState(false);

  const current = TABS.find((t) => t.key === activeTab) ?? TABS[0]!;

  function handlePollVote(idx: number) {
    if (votedIndex === idx) return;
    setPollVotes((prev) =>
      prev.map((count, i) => {
        if (i === idx) return count + 1;
        if (i === votedIndex) return Math.max(0, count - 1);
        return count;
      }),
    );
    setVotedIndex(idx);
  }

  const totalPollVotes = pollVotes.reduce((a, b) => a + b, 0);

  return (
    <section
      id="studio-showcase"
      className="studio-plate border-y border-ink-800 text-paper-50"
    >
      <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 sm:pb-10 border-b border-paper-50/10">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-paper-400">
              Inside The Building
            </p>
            <h2 className="mt-3 font-serif text-[34px] sm:text-[46px] lg:text-[52px] leading-[1.02] tracking-[-0.02em] text-paper-50">
              Designed like an office,{' '}
              <span className="italic text-[#D8C5A8]">not a meeting link.</span>
            </h2>
          </div>

          <Link
            href="/demo"
            className="self-start lg:self-end inline-flex items-center gap-2 rounded-md border border-paper-50/20 bg-paper-50 text-ink-950 px-4 py-2.5 text-xs sm:text-sm font-medium hover:bg-paper-200 transition-colors"
          >
            Launch Full Interactive Demo
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* 4-Chapter Selector Rail */}
        <div className="mt-6 sm:mt-8 grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          {TABS.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'text-left rounded-md border px-3.5 py-3 transition-all',
                  active
                    ? 'border-[#D8C5A8]/60 bg-[#22201D] text-paper-50'
                    : 'border-paper-50/10 bg-[#1B1A17]/70 text-paper-400 hover:border-paper-50/25 hover:text-paper-200',
                )}
              >
                <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.1em]">
                  <span className={active ? 'text-[#D8C5A8]' : 'text-paper-400/60'}>
                    {tab.index}
                  </span>
                  {active && (
                    <span className="h-1.5 w-1.5 rounded-full bg-studio-brick" />
                  )}
                </div>
                <p className="mt-1.5 text-xs sm:text-[13px] font-semibold tracking-[-0.01em] truncate">
                  {tab.label}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Feature Content Split */}
        <div className="mt-8 sm:mt-10 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Narrative */}
          <div className="lg:col-span-5 space-y-5">
            <span className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#D8C5A8]">
              <span>CHAPTER {current.index}</span>
              <span className="h-px w-6 bg-[#D8C5A8]/40" />
              <span>{current.label}</span>
            </span>

            <h3 className="font-serif text-[28px] sm:text-[34px] leading-[1.1] text-paper-50">
              {current.headline}
            </h3>

            <p className="text-sm leading-relaxed text-paper-300/80">{current.summary}</p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href={`/demo?tour=${current.tourParam}`}
                className="inline-flex items-center gap-2 rounded-md border border-[#D8C5A8]/40 bg-[#24211D] px-4 py-2.5 text-xs sm:text-sm font-medium text-paper-50 hover:bg-[#2F2B25] transition-colors"
              >
                {current.ctaLabel}
                <ArrowRight className="h-4 w-4 text-[#D8C5A8]" />
              </Link>
            </div>
          </div>

          {/* Right Interactive Architectural Specimen */}
          <div className="lg:col-span-7">
            <div className="rounded-lg border border-paper-50/15 bg-[#1D1B18] overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)]">
              {/* SPECIMEN 01: 3D HQ vs 2D BLUEPRINT */}
              {activeTab === 'spatial' && (
                <div>
                  <div className="px-4 py-2.5 border-b border-paper-50/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-paper-300">VIEWPORT · MERIDIAN HQ</span>
                    <div className="flex items-center gap-1.5">
                      <div className="inline-flex rounded border border-paper-50/15 bg-[#151412] p-0.5">
                        <button
                          type="button"
                          onClick={() => setSpatialMode('3d')}
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] transition-colors',
                            spatialMode === '3d'
                              ? 'bg-paper-50 text-ink-950 font-semibold'
                              : 'text-paper-400 hover:text-paper-100',
                          )}
                        >
                          <Box className="h-3 w-3" /> 3D HQ
                        </button>
                        <button
                          type="button"
                          onClick={() => setSpatialMode('2d')}
                          className={cn(
                            'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] transition-colors',
                            spatialMode === '2d'
                              ? 'bg-paper-50 text-ink-950 font-semibold'
                              : 'text-paper-400 hover:text-paper-100',
                          )}
                        >
                          <LayoutGrid className="h-3 w-3" /> 2D Plan
                        </button>
                      </div>
                      {spatialMode === '3d' && (
                        <button
                          type="button"
                          onClick={() =>
                            setLighting((l) => (l === 'daylight' ? 'evening' : 'daylight'))
                          }
                          className="inline-flex items-center gap-1 rounded border border-paper-50/15 bg-[#151412] px-2 py-1 text-[10px] text-paper-300 hover:text-paper-50"
                        >
                          {lighting === 'daylight' ? (
                            <>
                              <Sun className="h-3 w-3 text-[#E4B86A]" /> Daylight
                            </>
                          ) : (
                            <>
                              <Moon className="h-3 w-3 text-[#9BB7D4]" /> Evening
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {spatialMode === '3d' ? (
                    <div
                      className={cn(
                        'relative p-5 sm:p-7 transition-colors duration-500',
                        lighting === 'daylight'
                          ? 'bg-gradient-to-b from-[#2B3036] via-[#222427] to-[#1A1917]'
                          : 'bg-gradient-to-b from-[#111520] via-[#151822] to-[#141311]',
                      )}
                    >
                      {/* Handcrafted Isometric Architectural 3D HQ Cutaway SVG */}
                      <svg
                        viewBox="0 0 640 310"
                        className="w-full h-auto block"
                        role="img"
                        aria-label="Isometric architectural 3D office floor plan"
                      >
                        {/* Outer Floor Slab Isometric Base */}
                        <polygon
                          points="320,30 600,145 320,275 40,145"
                          fill={lighting === 'daylight' ? '#EAE4D8' : '#2D2B27'}
                          stroke={lighting === 'daylight' ? '#564E44' : '#4C473E'}
                          strokeWidth="2.5"
                        />
                        {/* Slab Thickness */}
                        <polygon
                          points="40,145 320,275 320,292 40,162"
                          fill={lighting === 'daylight' ? '#3B3630' : '#1E1C1A'}
                        />
                        <polygon
                          points="600,145 320,275 320,292 600,162"
                          fill={lighting === 'daylight' ? '#2A2723' : '#161513'}
                        />

                        {/* North Executive Oak Wing */}
                        <polygon
                          points="320,38 452,92 320,148 188,92"
                          fill={lighting === 'daylight' ? '#E4D2BA' : '#3E3328'}
                          stroke="#8C6239"
                          strokeWidth="1.5"
                        />
                        {/* Executive Partition Walls (Extruded) */}
                        <polygon
                          points="320,38 452,92 452,66 320,12"
                          fill={lighting === 'daylight' ? '#6D543C' : '#3A2E23'}
                          opacity="0.92"
                        />
                        <polygon
                          points="320,38 188,92 188,66 320,12"
                          fill={lighting === 'daylight' ? '#55412E' : '#2E241C'}
                          opacity="0.92"
                        />

                        {/* West Engineering Bay */}
                        <polygon
                          points="182,96 314,152 192,208 58,148"
                          fill={lighting === 'daylight' ? '#F3F0E8' : '#282C30'}
                          stroke="#254E70"
                          strokeWidth="1.4"
                        />
                        {/* Desks in Engineering Bay */}
                        <polygon points="155,134 215,159 195,169 135,144" fill="#9E8464" />
                        <polygon points="190,118 250,143 230,153 170,128" fill="#9E8464" />
                        {/* Seated Avatar Figures + Active Voice Ring */}
                        <ellipse
                          cx="176"
                          cy="147"
                          rx="15"
                          ry="8"
                          fill="none"
                          stroke="#2FA36A"
                          strokeWidth="2"
                        />
                        <circle cx="176" cy="136" r="7" fill="#354F52" />
                        <circle cx="212" cy="131" r="6.5" fill="#4A5D4E" />
                        <circle cx="152" cy="157" r="6.5" fill="#3D5263" />

                        {/* East Design & Meeting Suite */}
                        <polygon
                          points="458,96 584,148 456,208 326,152"
                          fill={lighting === 'daylight' ? '#EEECE5' : '#2A2930'}
                          stroke="#6D547E"
                          strokeWidth="1.4"
                        />
                        {/* Conference Table */}
                        <ellipse
                          cx="456"
                          cy="148"
                          rx="42"
                          ry="18"
                          fill={lighting === 'daylight' ? '#8E7358' : '#534436'}
                        />
                        <circle cx="436" cy="136" r="6.5" fill="#6B4E53" />
                        <circle cx="478" cy="140" r="6.5" fill="#7A5C3E" />

                        {/* South Veranda Terrace (Cedar + Greenery) */}
                        <polygon
                          points="320,156 446,212 320,268 198,212"
                          fill={lighting === 'daylight' ? '#D9E2D2' : '#243129'}
                          stroke="#1E6E46"
                          strokeWidth="1.4"
                          strokeDasharray="4 3"
                        />
                        {/* Terrace planters */}
                        <circle cx="255" cy="212" r="10" fill="#2E6B47" />
                        <circle cx="388" cy="212" r="10" fill="#2E6B47" />
                        <circle cx="320" cy="204" r="6.5" fill="#8A5A2B" />

                        {/* Executive Occupants */}
                        <circle cx="286" cy="88" r="6.5" fill="#5C4B3B" />
                        <circle cx="356" cy="88" r="6.5" fill="#2F4858" />
                        <ellipse
                          cx="356"
                          cy="94"
                          rx="12"
                          ry="6"
                          fill="none"
                          stroke="#2FA36A"
                          strokeWidth="1.6"
                        />

                        {/* Architectural Callout Labels */}
                        <g fontFamily="IBM Plex Mono, monospace" fontSize="9.5" fill="#FAF8F4">
                          <rect x="268" y="42" width="104" height="19" rx="3" fill="#171614" fillOpacity="0.86" />
                          <text x="320" y="55" textAnchor="middle">CAB-01 / CAB-02</text>

                          <rect x="92" y="176" width="112" height="19" rx="3" fill="#171614" fillOpacity="0.86" />
                          <text x="148" y="189" textAnchor="middle">DEV-01 · 3 LIVE</text>

                          <rect x="434" y="176" width="104" height="19" rx="3" fill="#171614" fillOpacity="0.86" />
                          <text x="486" y="189" textAnchor="middle">DES-01 · STUDIO</text>

                          <rect x="266" y="232" width="108" height="19" rx="3" fill="#1E6E46" fillOpacity="0.92" />
                          <text x="320" y="245" textAnchor="middle">VRD-01 · TERRACE</text>
                        </g>
                      </svg>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-paper-400">
                        <span>THREE.JS WEBGL · ORBIT &amp; CLICK ANY ROOM</span>
                        <span>SEATED HUMAN AVATARS · VOICE HALOS</span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 sm:p-6 bg-[#F4F1EA] text-ink-900">
                      <div className="grid grid-cols-12 gap-2 text-xs">
                        <div className="col-span-6 floor-oak border border-[#C9B69E] p-3 rounded">
                          <p className="font-mono text-[9.5px] text-studio-walnut">CAB-01 · OAK PLANK</p>
                          <p className="mt-1 font-semibold">CEO &amp; CTO Executive Wing</p>
                          <p className="mt-1 text-[11px] text-ink-500">Walnut doors · Knock swing arcs</p>
                        </div>
                        <div className="col-span-6 floor-stone border border-paper-300 p-3 rounded">
                          <p className="font-mono text-[9.5px] text-studio-slate">MTG-01 · ASH STONE</p>
                          <p className="mt-1 font-semibold">Meeting &amp; All-Hands Suites</p>
                          <p className="mt-1 text-[11px] text-ink-500">12–40 seats · Calendar bookings</p>
                        </div>
                        <div className="col-span-7 floor-studio border border-paper-300 p-3 rounded">
                          <p className="font-mono text-[9.5px] text-ink-500">DEV-01 · STUDIO GRID</p>
                          <p className="mt-1 font-semibold">Department Work Bays</p>
                          <p className="mt-1 text-[11px] text-ink-500">Clickable desks · Per-user audio gain</p>
                        </div>
                        <div className="col-span-5 floor-terrace border border-[#BBD0BA] p-3 rounded">
                          <p className="font-mono text-[9.5px] text-studio-emerald">VRD-01 · CEDAR DECK</p>
                          <p className="mt-1 font-semibold">Veranda &amp; Canteen</p>
                          <p className="mt-1 text-[11px] text-ink-500">Auto On-Break status</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SPECIMEN 02: RBAC & DOOR KNOCKING */}
              {activeTab === 'rbac' && (
                <div className="p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-paper-400">
                      INSPECT ACCESS AS ROLE
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(['Developer', 'Designer', 'CTO', 'CEO'] as RoleDemo[]).map((role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setSelectedRole(role)}
                          className={cn(
                            'rounded px-2.5 py-1 font-mono text-[10.5px] transition-colors',
                            selectedRole === role
                              ? 'bg-paper-50 text-ink-950 font-semibold'
                              : 'bg-[#262420] text-paper-300 hover:bg-[#322F2A]',
                          )}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Deterministic Policy Table */}
                  <div className="rounded-md border border-paper-50/10 divide-y divide-paper-50/10 bg-[#151412]">
                    {RBAC_MATRIX[selectedRole].map((row) => (
                      <div
                        key={row.code}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-[10px] text-paper-400">{row.code}</span>
                          <span className="font-medium text-paper-100">{row.room}</span>
                        </div>
                        {row.access === 'DIRECT_ENTRY' ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#1E6E46]/25 border border-[#1E6E46]/50 px-2 py-0.5 font-mono text-[10px] text-[#7BD4A4]">
                            DIRECT ENTRY
                          </span>
                        ) : row.access === 'KNOCK_REQUIRED' ? (
                          <span className="inline-flex items-center gap-1 rounded bg-[#B4690E]/25 border border-[#B4690E]/50 px-2 py-0.5 font-mono text-[10px] text-[#EBC07D]">
                            <DoorClosed className="h-3 w-3" /> KNOCK REQUIRED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-[#B84A2E]/25 border border-[#B84A2E]/50 px-2 py-0.5 font-mono text-[10px] text-[#F19A85]">
                            <Lock className="h-3 w-3" /> RESTRICTED
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Interactive Knock Card */}
                  <div className="rounded-md border border-[#D8C5A8]/35 bg-[#23201C] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#EBC07D]">
                        <BellRing className="h-3.5 w-3.5" />
                        LIVE KNOCK AT CTO CABIN
                      </span>
                      <span className="font-mono text-[10px] text-paper-400">38s TTL</span>
                    </div>
                    <p className="mt-2 text-xs text-paper-100">
                      <span className="font-semibold">Elena Rostova</span>{' '}
                      <span className="text-paper-400">· Senior Frontend Engineer</span>
                    </p>
                    <p className="mt-1.5 rounded bg-[#161513] border border-paper-50/10 px-2.5 py-1.5 text-xs text-paper-300">
                      &ldquo;Quick 2-minute check on the WebRTC audio token TTL?&rdquo;
                    </p>

                    {knockDecision === 'PENDING' ? (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setKnockDecision('ACCEPTED')}
                          className="inline-flex items-center gap-1.5 rounded bg-paper-50 px-3 py-1.5 text-xs font-semibold text-ink-950 hover:bg-paper-200 transition-colors"
                        >
                          <Check className="h-3.5 w-3.5" /> Let in (Guest)
                        </button>
                        <button
                          type="button"
                          onClick={() => setKnockDecision('DECLINED')}
                          className="inline-flex items-center gap-1.5 rounded border border-paper-50/20 px-3 py-1.5 text-xs font-medium text-paper-300 hover:bg-paper-50/10 transition-colors"
                        >
                          <X className="h-3.5 w-3.5" /> Decline
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center justify-between gap-2 rounded bg-[#161513] px-3 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#7BD4A4]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {knockDecision === 'ACCEPTED'
                            ? 'Admitted as Temporary Knock Guest · Prior cabin history hidden.'
                            : 'Declined cleanly · 30s knock cooldown active.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setKnockDecision('PENDING')}
                          className="font-mono text-[10px] text-paper-400 underline hover:text-paper-100 shrink-0"
                        >
                          Reset
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SPECIMEN 03: WHITEBOARD, CHAT, NOTES & POLLS */}
              {activeTab === 'collab' && (
                <div className="p-5 sm:p-6 grid sm:grid-cols-12 gap-4">
                  {/* Whiteboard Mini Canvas Preview */}
                  <div className="sm:col-span-7 rounded-md border border-paper-50/15 bg-[#FAF8F4] text-ink-900 overflow-hidden">
                    <div className="px-3 py-2 border-b border-paper-300 bg-paper-100 flex items-center justify-between font-mono text-[9.5px] text-ink-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-ink-900">
                        <PenTool className="h-3 w-3" /> WHITEBOARD · DEV-01
                      </span>
                      <span>LIVE SYNC</span>
                    </div>
                    <div className="p-3">
                      <svg viewBox="0 0 300 175" className="w-full h-auto">
                        {/* Subtle dot grid */}
                        <defs>
                          <pattern id="wbDots" width="16" height="16" patternUnits="userSpaceOnUse">
                            <circle cx="2" cy="2" r="0.9" fill="#D5CEC0" />
                          </pattern>
                        </defs>
                        <rect width="300" height="175" fill="url(#wbDots)" />
                        {/* Hand-drawn architecture sketch */}
                        <rect
                          x="18"
                          y="32"
                          width="76"
                          height="44"
                          rx="4"
                          fill="none"
                          stroke="#254E70"
                          strokeWidth="2.2"
                        />
                        <text x="56" y="58" textAnchor="middle" fontSize="10" fontFamily="IBM Plex Mono" fill="#254E70">
                          Next.js App
                        </text>
                        <path
                          d="M94 54 C 115 54, 118 54, 134 54"
                          stroke="#171614"
                          strokeWidth="2"
                          fill="none"
                        />
                        <polygon points="134,50 142,54 134,58" fill="#171614" />
                        <rect
                          x="144"
                          y="26"
                          width="134"
                          height="56"
                          rx="4"
                          fill="rgba(30,110,70,0.08)"
                          stroke="#1E6E46"
                          strokeWidth="2.2"
                        />
                        <text x="211" y="50" textAnchor="middle" fontSize="10" fontFamily="IBM Plex Mono" fill="#1E6E46">
                          LiveKit Opus SFU
                        </text>
                        <text x="211" y="66" textAnchor="middle" fontSize="8.5" fontFamily="IBM Plex Mono" fill="#696359">
                          Zero recording
                        </text>

                        <path
                          d="M56 76 L56 124 L138 124"
                          stroke="#B84A2E"
                          strokeWidth="2"
                          strokeDasharray="4 3"
                          fill="none"
                        />
                        <rect
                          x="144"
                          y="102"
                          width="134"
                          height="44"
                          rx="4"
                          fill="none"
                          stroke="#8C6239"
                          strokeWidth="2.2"
                        />
                        <text x="211" y="128" textAnchor="middle" fontSize="10" fontFamily="IBM Plex Mono" fill="#8C6239">
                          Redis SSE Presence
                        </text>
                      </svg>
                    </div>
                  </div>

                  {/* Interactive Poll & Guest Link */}
                  <div className="sm:col-span-5 flex flex-col justify-between gap-3">
                    <div className="rounded-md border border-paper-50/15 bg-[#151412] p-3.5">
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#D8C5A8]">
                        LIVE ROOM POLL · CLICK TO VOTE
                      </p>
                      <p className="mt-1.5 text-xs font-semibold text-paper-100">
                        Ship v2.4 release window?
                      </p>
                      <div className="mt-2.5 space-y-1.5">
                        {['Today 4:00 PM IST', 'Tomorrow 10:30 AM', 'After QA pass'].map(
                          (label, idx) => {
                            const votes = pollVotes[idx] ?? 0;
                            const pct = totalPollVotes ? Math.round((votes / totalPollVotes) * 100) : 0;
                            const picked = votedIndex === idx;
                            return (
                              <button
                                key={label}
                                type="button"
                                onClick={() => handlePollVote(idx)}
                                className={cn(
                                  'relative w-full overflow-hidden rounded border px-2.5 py-1.5 text-left text-[11px] transition-colors',
                                  picked
                                    ? 'border-[#D8C5A8]/60 text-paper-50'
                                    : 'border-paper-50/10 text-paper-300 hover:border-paper-50/25',
                                )}
                              >
                                <span
                                  className="absolute inset-y-0 left-0 bg-paper-50/10 transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                                <span className="relative flex items-center justify-between gap-2">
                                  <span className="truncate">{label}</span>
                                  <span className="font-mono text-[10px] text-paper-400">
                                    {pct}%
                                  </span>
                                </span>
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>

                    <div className="rounded-md border border-paper-50/15 bg-[#151412] px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[9.5px] text-[#7BD4A4]">EXTERNAL GUEST PASS</p>
                        <p className="text-[11px] text-paper-300 truncate">
                          Zero-signup invite for Meeting Room
                        </p>
                      </div>
                      <Link2 className="h-4 w-4 text-paper-400 shrink-0" />
                    </div>
                  </div>
                </div>
              )}

              {/* SPECIMEN 04: BREAKS, FOCUS & HRMS */}
              {activeTab === 'rhythm' && (
                <div className="p-5 sm:p-6 space-y-4">
                  {/* Live Work Rhythm Bar */}
                  <div className="rounded-md border border-paper-50/15 bg-[#151412] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="h-9 w-9 rounded-md bg-[#1E6E46]/20 border border-[#1E6E46]/40 text-[#7BD4A4] flex items-center justify-center">
                        <Clock className="h-4 w-4" />
                      </span>
                      <div>
                        <p className="font-mono text-[10px] text-paper-400">SHIFT ACTIVE · 10:00 AM</p>
                        <p className="text-sm font-semibold text-paper-50">
                          04h 18m logged ·{' '}
                          <span className={onBreakDemo ? 'text-[#EBC07D]' : 'text-[#7BD4A4]'}>
                            {onBreakDemo ? 'On Break (Veranda)' : 'Working (Dev Bay)'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setOnBreakDemo((b) => !b)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                        onBreakDemo
                          ? 'bg-paper-50 text-ink-950 hover:bg-paper-200'
                          : 'border border-paper-50/20 bg-[#23201C] text-paper-100 hover:bg-[#2F2B25]',
                      )}
                    >
                      {onBreakDemo ? (
                        <>
                          <CornerUpLeft className="h-3.5 w-3.5" /> Return to Dev Room
                        </>
                      ) : (
                        <>
                          <Trees className="h-3.5 w-3.5 text-[#7BD4A4]" /> Step out to Veranda
                        </>
                      )}
                    </button>
                  </div>

                  {/* 3 Built-In Ops Cards */}
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="rounded-md border border-paper-50/10 bg-[#151412] p-3.5">
                      <Timer className="h-4 w-4 text-[#D8C5A8]" />
                      <p className="mt-2 font-mono text-[10px] text-paper-400">FOCUS TIMER</p>
                      <p className="mt-0.5 text-sm font-semibold text-paper-50">25:00 Deep Work</p>
                      <p className="mt-1 text-[11px] text-paper-400">
                        Auto-mutes mic and marks status Busy until timer finishes.
                      </p>
                    </div>
                    <div className="rounded-md border border-paper-50/10 bg-[#151412] p-3.5">
                      <Coffee className="h-4 w-4 text-[#EBC07D]" />
                      <p className="mt-2 font-mono text-[10px] text-paper-400">SOCIAL WINGS</p>
                      <p className="mt-0.5 text-sm font-semibold text-paper-50">Veranda &amp; Canteen</p>
                      <p className="mt-1 text-[11px] text-paper-400">
                        Paid break tracking with warm ambient acoustics and tea chats.
                      </p>
                    </div>
                    <div className="rounded-md border border-paper-50/10 bg-[#151412] p-3.5">
                      <ShieldCheck className="h-4 w-4 text-[#7BD4A4]" />
                      <p className="mt-2 font-mono text-[10px] text-paper-400">BUILT-IN HRMS</p>
                      <p className="mt-0.5 text-sm font-semibold text-paper-50">Leaves &amp; Payroll</p>
                      <p className="mt-1 text-[11px] text-paper-400">
                        Standups, leave requests, onboarding checklists, and audit logs.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
