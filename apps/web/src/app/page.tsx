import Link from 'next/link';
import {
  ArrowRight,
  Compass,
  DoorClosed,
  Headphones,
  Lock,
  MessageSquare,
  Play,
  Shield,
  Trees,
} from 'lucide-react';
import { CompanyModel, connectDB } from '@vo/db';
import { getAuthContext, getFastAuthClaims } from '@/lib/auth';
import { BrandLockup } from '@/components/landing/BrandMark';
import { LandingInteractiveFloor } from '@/components/landing/LandingInteractiveFloor';
import { LandingShowcase } from '@/components/landing/LandingShowcase';
import { HOME_DESCRIPTION, HOME_TITLE, SITE_NAME, SITE_URL, publicPageMetadata } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata = publicPageMetadata('/', HOME_TITLE, HOME_DESCRIPTION);

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/brand/remoteatrium-logo.png`,
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: HOME_DESCRIPTION,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web browser',
      image: `${SITE_URL}/brand/remoteatrium-social.png`,
      isPartOf: { '@id': `${SITE_URL}/#website` },
      featureList: ['2D and 3D office floor plans', 'Room audio', 'Door knocking', 'Shared whiteboards'],
    },
  ],
};

async function getHomeCompany(): Promise<{ name: string; slug: string } | null> {
  try {
    const fast = await getFastAuthClaims();
    if (fast) {
      await connectDB();
      const company = await CompanyModel.findById(fast.companyId)
        .select('name slug')
        .lean();
      if (company) {
        return { name: company.name, slug: company.slug };
      }
      return null;
    }
    const auth = await getAuthContext();
    if (!auth) return null;
    return { name: auth.company.name, slug: auth.company.slug };
  } catch {
    return null;
  }
}

const ARCHITECTURE_PILLARS = [
  {
    num: '01',
    icon: Headphones,
    title: 'Ephemeral Room Audio',
    tag: 'LIVEKIT OPUS · ZERO RECORDING',
    body: 'Every room runs an isolated audio-only WebRTC channel with Opus speech tuning and silence suppression. Walk in to talk, switch rooms to disconnect cleanly—no scheduled links, no camera fatigue, zero media storage.',
  },
  {
    num: '02',
    icon: Lock,
    title: 'Backend RBAC & Door Knocking',
    tag: 'SERVER-ENFORCED ACCESS',
    body: 'Configure Direct Entry, Knock Required, or Restricted access per role or individual. Private cabins ring occupants in real time to admit or decline knocks, with atomic single-use passes and cooldowns.',
  },
  {
    num: '03',
    icon: Compass,
    title: '3D Headquarters & 2D Blueprint',
    tag: 'THREE.JS + DRAFTING PLAN',
    body: 'Orbit a spatial 3D company floor with seated colleagues in daylight or evening light, or switch to the 2D drafting blueprint for instant overview. Sit at any empty desk and toggle subtle room acoustics.',
  },
  {
    num: '04',
    icon: MessageSquare,
    title: 'Room-Scoped Chat, Board & Polls',
    tag: 'CONTEXT THAT STAYS PUT',
    body: 'Share links, draw together on the room whiteboard, track shared meeting notes, and run quick polls inside the room you occupy. Temporary knock guests never see prior private cabin chat history.',
  },
  {
    num: '05',
    icon: Trees,
    title: 'Veranda, Canteen & Break Rhythm',
    tag: 'HUMAN REMOTE CULTURE',
    body: 'Dedicated outdoor terrace and canteen rooms keep spontaneous tea breaks alive without interrupting focused work bays—complete with automatic On Break status and one-click return to your desk.',
  },
  {
    num: '06',
    icon: Shield,
    title: 'Multi-Tenant Isolation & HRMS',
    tag: 'COMPANY WORKPLACE OS',
    body: 'Strict per-company MongoDB tenancy and Redis namespaces paired with shift attendance, Pomodoro focus timers, standup logs, leave requests, payroll structures, and full admin audit trails.',
  },
];

const DAILY_RHYTHM = [
  {
    time: '09:30',
    room: 'DEV-01 · Developer Room',
    title: 'Step onto the floor',
    detail:
      'Clock in automatically as you sit at your engineering desk. Hear Rohan and Elena pairing on open mic without booking a single calendar invite.',
  },
  {
    time: '11:15',
    room: 'CAB-02 · CTO Cabin',
    title: 'Knock before entering',
    detail:
      'Tap the walnut door of Maya’s cabin with a one-line note. She accepts in real time—you enter as a temporary guest with prior cabin history sealed.',
  },
  {
    time: '13:00',
    room: 'CNT-01 · Canteen',
    title: 'Take a real lunch break',
    detail:
      'Step out to the Canteen or Veranda. Your status switches to On Break automatically; when coffee is done, one click returns you to your work bay.',
  },
  {
    time: '15:40',
    room: 'MTG-01 · Meeting Suite',
    title: 'Sketch, poll, and ship',
    detail:
      'Pull colleagues together with ⌘K, sketch the release architecture on the shared room whiteboard, capture action items in Notes, and send a guest pass to a client.',
  },
];

export default async function HomePage() {
  const company = await getHomeCompany();

  return (
    <div className="min-h-[100dvh] bg-paper-100 text-ink-900 flex flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      {/* Sticky Architectural Top Bar */}
      <header className="sticky top-0 z-30 border-b border-paper-300 bg-paper-50/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-w-0 group">
            <BrandLockup />
            <span className="hidden md:inline font-mono text-[10.5px] tracking-[0.08em] text-ink-400 border-l border-paper-300 pl-2.5">
              VIRTUAL OFFICE
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-6 text-xs font-medium text-ink-500"
          >
            <a href="#studio-showcase" className="hover:text-ink-900 transition-colors">
              Inside the Building
            </a>
            <a href="#architecture" className="hover:text-ink-900 transition-colors">
              Architecture
            </a>
            <a href="#rhythm" className="hover:text-ink-900 transition-colors">
              Daily Rhythm
            </a>
          </nav>

          <div className="flex items-center gap-1 xs:gap-2 shrink-0">
            <Link
              href="/demo"
              className="inline-flex items-center gap-1.5 rounded-md border border-ink-900/20 bg-paper-100 px-2 xs:px-3 py-1.5 sm:py-2 text-xs font-semibold text-ink-900 hover:border-ink-900 hover:bg-paper-200 transition-colors whitespace-nowrap"
            >
              <span className="hidden xs:block h-1.5 w-1.5 rounded-full bg-studio-brick" />
              <span>Demo</span>
            </Link>

            {company ? (
              <Link
                href={`/w/${company.slug}/office`}
                className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-2 xs:px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium text-paper-50 hover:bg-ink-800 transition-colors max-w-[76px] xs:max-w-[135px] sm:max-w-none"
              >
                <span className="truncate">Enter {company.name}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden sm:inline-flex rounded-md px-3 py-2 text-xs font-medium text-ink-700 hover:bg-paper-200 transition-colors whitespace-nowrap"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-2 xs:px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium text-paper-50 hover:bg-ink-800 transition-colors whitespace-nowrap"
                >
                  <span className="sm:hidden">Create<span className="max-[379px]:sr-only"> office</span></span>
                  <span className="hidden sm:inline">Create company office</span>
                  <ArrowRight className="hidden xs:block h-3.5 w-3.5 shrink-0" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* HERO — Architectural Split Editorial + Live Interactive Floor Plan */}
        <section className="editorial-grid border-b border-paper-300">
          <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-10 sm:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
              {/* Left Editorial Copy */}
              <div className="lg:col-span-5 min-w-0 pt-0 lg:pt-3">
                <h1 className="font-serif text-[44px] xs:text-[52px] sm:text-[62px] lg:text-[64px] leading-[0.98] tracking-[-0.02em] text-ink-900">
                  A virtual office for your{' '}
                  <span className="italic text-studio-walnut">remote team.</span>
                </h1>

                <p className="mt-5 sm:mt-6 text-[14.5px] sm:text-[15.5px] leading-[1.68] text-ink-500 max-w-[46ch]">
                  Open RemoteAtrium to see who’s at their desk. Step into a room to talk,
                  knock when the door is closed, or sketch an idea together on the whiteboard.
                </p>

                {/* Primary + Interactive Demo + Sign-in Action Row */}
                <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                  <Link
                    href={company ? `/w/${company.slug}/office` : '/register'}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-ink-900 px-4 py-2.5 text-[13px] font-medium text-paper-50 hover:bg-ink-800 transition-colors shadow-[0_1px_2px_rgba(23,22,20,0.12)] whitespace-nowrap"
                  >
                    {company ? 'Open floor plan' : 'Set up office'}
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </Link>

                  <Link
                    href="/demo"
                    className="group inline-flex items-center justify-center gap-1.5 rounded-md border-[1.5px] border-studio-brick bg-[#FAF5F2] px-3.5 py-2.5 text-[13px] font-semibold text-ink-900 hover:bg-studio-brick hover:text-paper-50 transition-colors whitespace-nowrap"
                  >
                    <Play className="h-3 w-3 fill-current text-studio-brick group-hover:text-paper-50 transition-colors shrink-0" />
                    <span>Live Demo</span>
                    <span className="font-mono text-[9.5px] font-normal uppercase tracking-[0.05em] opacity-75">
                      · Free
                    </span>
                  </Link>

                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-paper-400 bg-paper-50 px-3.5 py-2.5 text-[13px] font-medium text-ink-700 hover:border-ink-900/40 hover:bg-paper-200 hover:text-ink-900 transition-colors whitespace-nowrap"
                  >
                    Sign in
                  </Link>
                </div>

                {/* Architectural Specification Strip */}
                <div className="mt-9 sm:mt-11 pt-6 border-t border-paper-300 grid grid-cols-1 xs:grid-cols-3 gap-4 sm:gap-5">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-400">
                      01 / Audio
                    </p>
                    <p className="mt-1 text-xs font-semibold text-ink-900">
                      Audio-only WebRTC
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-500">Zero video · Zero recording</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-400">
                      02 / Spatial
                    </p>
                    <p className="mt-1 text-xs font-semibold text-ink-900">
                      3D HQ &amp; 2D Plan
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-500">11 rooms · Live seats</p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-400">
                      03 / Access
                    </p>
                    <p className="mt-1 text-xs font-semibold text-ink-900">
                      Backend RBAC
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-500">Knocks · Tenant isolation</p>
                  </div>
                </div>
              </div>

              {/* Right Column: Live Interactive Architectural Blueprint */}
              <div className="lg:col-span-7 min-w-0">
                <LandingInteractiveFloor />
              </div>
            </div>
          </div>
        </section>

        {/* Architectural Spec Telemetry Band */}
        <section className="bg-paper-50 border-b border-paper-300">
          <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 font-mono text-[10.5px] uppercase tracking-[0.09em] text-ink-500">
            <span className="inline-flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-studio-emerald" />
              11 Pre-Configured Architectural Rooms
            </span>
            <span>Opus Speech SFU · DTX Silence Suppression</span>
            <span>Atomic Redis Knock Passes</span>
            <Link
              href="/demo"
              className="inline-flex items-center gap-1 text-ink-900 font-semibold hover:text-studio-brick transition-colors"
            >
              Try every feature in Sandbox <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </section>

        {/* Dark Studio Feature Showcase (Interactive 4-Chapter Studio) */}
        <LandingShowcase />

        {/* Architectural Index Grid (Swiss Hairline 6-Pillar Matrix) */}
        <section id="architecture" className="bg-paper-50 border-b border-paper-300">
          <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 sm:pb-12 border-b border-paper-300">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-400">
                  System Architecture
                </p>
                <h2 className="mt-2.5 font-serif text-[34px] sm:text-[46px] leading-[1.03] text-ink-900">
                  Built for calm presence,{' '}
                  <span className="italic text-ink-500">engineered for privacy.</span>
                </h2>
              </div>
              <p className="text-xs sm:text-[13.5px] text-ink-500 max-w-sm leading-relaxed">
                Every room boundary is backed by deterministic permissions, ephemeral audio rooms,
                and strict tenant separation.
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 border-l border-paper-300">
              {ARCHITECTURE_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.num}
                    className="border-r border-b border-paper-300 p-6 sm:p-7 lg:p-8 bg-paper-50 hover:bg-paper-100/70 transition-colors flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-ink-400">
                          {item.num}
                        </span>
                        <span className="font-mono text-[9.5px] tracking-[0.08em] text-ink-400">
                          {item.tag}
                        </span>
                      </div>

                      <div className="mt-5 flex items-center gap-2.5">
                        <span className="h-8 w-8 rounded border border-paper-300 bg-white flex items-center justify-center text-ink-900">
                          <Icon className="h-4 w-4" strokeWidth={1.65} />
                        </span>
                        <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink-900">
                          {item.title}
                        </h3>
                      </div>

                      <p className="mt-3.5 text-[13px] leading-[1.65] text-ink-500">
                        {item.body}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Daily Work Rhythm — Editorial Timeline */}
        <section id="rhythm" className="bg-paper-100 border-b border-paper-300">
          <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
            <div className="max-w-xl">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink-400">
                A Day on the Floor
              </p>
              <h2 className="mt-2.5 font-serif text-[32px] sm:text-[42px] leading-[1.05] text-ink-900">
                Replace forty calendar links with one shared building.
              </h2>
            </div>

            <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {DAILY_RHYTHM.map((beat) => (
                <div
                  key={beat.time}
                  className="border-t-2 border-ink-900 pt-4 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-semibold text-ink-900">{beat.time}</span>
                      <span className="text-ink-400 truncate">{beat.room}</span>
                    </div>
                    <h3 className="mt-3 text-[15px] font-semibold text-ink-900">{beat.title}</h3>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-ink-500">
                      {beat.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Closing Architectural Invitation Band */}
        <section className="drafting-floor">
          <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
            <div className="rounded-lg border-2 border-ink-900 bg-paper-50 p-6 sm:p-10 lg:p-12 shadow-[0_18px_40px_-20px_rgba(23,22,20,0.22)] flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-2xl">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-studio-walnut inline-flex items-center gap-1.5">
                  <DoorClosed className="h-3.5 w-3.5" />
                  OPEN HOUSE · MERIDIAN LABS SANDBOX
                </p>
                <h2 className="mt-3 font-serif text-[34px] sm:text-[48px] leading-[1.02] text-ink-900">
                  Walk the floor before you invite your team.
                </h2>
                <p className="mt-3.5 text-sm leading-relaxed text-ink-500 max-w-xl">
                  Launch the live interactive demo to explore the 3D headquarters, switch to 2D
                  blueprint, knock on executive cabins, draw on room whiteboards, and test RBAC
                  roles—no account required.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <Link
                  href="/demo"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-studio-brick px-5 py-3 text-sm font-semibold text-paper-50 hover:bg-[#9D3D24] transition-colors"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Launch Live Demo
                </Link>
                <Link
                  href={company ? `/w/${company.slug}/office` : '/register'}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-5 py-3 text-sm font-medium text-paper-50 hover:bg-ink-800 transition-colors"
                >
                  {company ? `Enter ${company.name}` : 'Create company office'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Architectural Footer */}
      <footer className="border-t border-paper-300 bg-paper-50">
        <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-ink-500">
          <div className="flex items-center gap-2.5">
            <BrandLockup />
            <span className="font-mono text-[10px] text-ink-400">
              · AUDIO-ONLY SPATIAL VIRTUAL OFFICE
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono text-[11px]">
            <Link href="/demo" className="text-ink-900 font-medium hover:text-studio-brick">
              Interactive Demo
            </Link>
            <Link href="/login" className="hover:text-ink-900">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-ink-900">
              Create office
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
