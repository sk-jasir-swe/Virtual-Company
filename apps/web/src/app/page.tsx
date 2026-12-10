import Link from 'next/link';
import { ArrowRight, Building2, DoorClosed, Headphones, Lock, MessageSquare, Trees } from 'lucide-react';
import { CompanyModel, connectDB } from '@vo/db';
import { getAuthContext, getFastAuthClaims } from '@/lib/auth';

export const dynamic = 'force-dynamic';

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

export default async function HomePage() {
  const company = await getHomeCompany();

  return (
    <div className="min-h-[100dvh] bg-paper-100 text-ink-900 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-paper-300 bg-paper-50/90 sticky top-0 z-20">
        <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded border border-ink-900 bg-ink-900 text-paper-50 flex items-center justify-center shrink-0">
              <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
            <span className="font-semibold tracking-[-0.02em] text-[14px] sm:text-[15px] truncate">
              Commonfloor
            </span>
            <span className="hidden sm:inline font-mono text-[11px] text-ink-400 border-l border-paper-300 pl-2.5">
              VIRTUAL OFFICE
            </span>
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {company ? (
              <Link
                href={`/w/${company.slug}/office`}
                className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-3 sm:px-3.5 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 transition-colors max-w-[180px] sm:max-w-none"
              >
                <span className="truncate">Enter {company.name}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-md px-2.5 sm:px-3.5 py-2 text-xs font-medium text-ink-700 hover:bg-paper-200 transition-colors whitespace-nowrap"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 rounded-md bg-ink-900 px-3 sm:px-3.5 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 transition-colors whitespace-nowrap"
                >
                  <span className="sm:hidden">Create office</span>
                  <span className="hidden sm:inline">Create company office</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Main Split Editorial Hero + Live Architectural Floor Plan Preview */}
      <main className="flex-1">
        <section className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-8 sm:py-14 lg:py-20 3xl:py-24">
          <div className="grid lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-start">
            {/* Left Copy */}
            <div className="lg:col-span-5 pt-0 sm:pt-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-500 mb-3 sm:mb-4">
                Persistent Remote Workplace
              </p>
              <h1 className="text-[28px] sm:text-[38px] lg:text-[42px] leading-[1.08] font-semibold tracking-[-0.03em] text-ink-900">
                Work under the same roof, from anywhere.
              </h1>
              <p className="mt-4 sm:mt-5 text-[14px] sm:text-[15px] leading-relaxed text-ink-500">
                A dedicated digital floor plan for remote companies. Walk into department rooms for
                continuous low-latency voice, knock on executive cabins before entering, chat inside
                each room, and step out to the veranda or canteen during breaks.
              </p>

              <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
                <Link
                  href={company ? `/w/${company.slug}/office` : '/register'}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700 transition-colors"
                >
                  {company ? 'Open your floor plan' : 'Set up your office'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-paper-400 bg-paper-50 px-4 py-2.5 text-sm font-medium text-ink-900 hover:bg-paper-200 transition-colors"
                >
                  Sign in to workspace
                </Link>
              </div>

              <div className="mt-8 sm:mt-10 pt-5 sm:pt-6 border-t border-paper-300 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                    Audio Architecture
                  </p>
                  <p className="mt-1 text-ink-700 font-medium">
                    Audio-only WebRTC · Zero recording
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400">
                    Isolation Model
                  </p>
                  <p className="mt-1 text-ink-700 font-medium">
                    Backend RBAC · Per-company tenancy
                  </p>
                </div>
              </div>
            </div>

            {/* Right Architectural Floor Plan Schematic (Static Preview) */}
            <div className="lg:col-span-7">
              <div className="rounded-lg border border-paper-400 bg-paper-50 overflow-hidden shadow-room">
                <div className="h-9 px-4 border-b border-paper-300 bg-paper-50 flex items-center justify-between text-[11px] font-mono text-ink-500">
                  <span>FLOOR 01 — MERIDIAN LABS</span>
                  <span className="flex items-center gap-1.5 text-studio-emerald">
                    <span className="h-1.5 w-1.5 rounded-full bg-studio-emerald" />
                    10 ONLINE
                  </span>
                </div>

                <div className="drafting-floor p-3 sm:p-4 grid grid-cols-12 gap-2.5">
                  {/* Executive Row */}
                  <div className="col-span-6 sm:col-span-4 rounded border border-[#D8CBB8] border-t-2 border-t-[#8C6239] bg-[#FDFBF7] p-3">
                    <div className="flex items-center justify-between text-[10px] font-mono text-ink-400">
                      <span>CAB-01</span>
                      <span className="inline-flex items-center gap-1 text-studio-amber">
                        <DoorClosed className="h-3 w-3" /> KNOCK
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-ink-900">CEO Cabin</p>
                    <div className="mt-3 flex items-center gap-1.5">
                      <span className="h-6 w-6 rounded-full bg-[#5C4B3B] text-paper-50 text-[10px] font-medium flex items-center justify-center shrink-0">
                        AM
                      </span>
                      <span className="text-[11px] text-ink-500 truncate">Aarav</span>
                    </div>
                  </div>

                  <div className="col-span-6 sm:col-span-4 rounded border border-[#D8CBB8] border-t-2 border-t-[#8C6239] bg-[#FDFBF7] p-3">
                    <div className="flex items-center justify-between text-[10px] font-mono text-ink-400">
                      <span>CAB-02</span>
                      <span className="inline-flex items-center gap-1 text-studio-amber">
                        <DoorClosed className="h-3 w-3" /> KNOCK
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-ink-900">CTO Cabin</p>
                    <div className="mt-3 flex items-center gap-1.5">
                      <span className="h-6 w-6 rounded-full bg-[#2F4858] text-paper-50 text-[10px] font-medium flex items-center justify-center ring-2 ring-studio-emerald/50 shrink-0">
                        ML
                      </span>
                      <span className="text-[11px] text-ink-500 truncate">Maya · Speaking</span>
                    </div>
                  </div>

                  <div className="col-span-12 sm:col-span-4 rounded border border-paper-300 bg-white p-3">
                    <div className="flex items-center justify-between text-[10px] font-mono text-ink-400">
                      <span>MTG-01</span>
                      <span className="text-ink-400">OPEN</span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-ink-900">Meeting Room</p>
                    <p className="mt-3 text-[11px] font-mono text-ink-400">00 / 12</p>
                  </div>

                  {/* Work Bays */}
                  <div className="col-span-12 sm:col-span-7 rounded border-2 border-ink-900 bg-white p-3.5">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-ink-500">DEV-01 · LIVE AUDIO</span>
                      <span className="text-studio-emerald">04 / 20</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-ink-900">Developer Room</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {['RV', 'ER', 'MC', 'VN'].map((init, i) => (
                        <span
                          key={init}
                          className={`h-7 w-7 rounded-full text-[10px] font-medium flex items-center justify-center text-paper-50 ${
                            i === 0
                              ? 'bg-[#354F52] ring-2 ring-studio-emerald ring-offset-1'
                              : 'bg-[#4A5D4E]'
                          }`}
                        >
                          {init}
                        </span>
                      ))}
                      <span className="ml-auto font-mono text-[10px] text-ink-500">
                        Rohan speaking
                      </span>
                    </div>
                  </div>

                  <div className="col-span-12 sm:col-span-5 rounded border border-paper-300 bg-white p-3.5">
                    <div className="flex items-center justify-between text-[10px] font-mono text-ink-400">
                      <span>DES-01</span>
                      <span>02 / 14</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-ink-900">Designer Room</p>
                    <div className="mt-3 flex items-center gap-1.5">
                      <span className="h-7 w-7 rounded-full bg-[#6B4E53] text-paper-50 text-[10px] font-medium flex items-center justify-center">
                        SK
                      </span>
                      <span className="h-7 w-7 rounded-full bg-[#7A5C3E] text-paper-50 text-[10px] font-medium flex items-center justify-center">
                        LS
                      </span>
                    </div>
                  </div>

                  {/* Social Wing */}
                  <div className="col-span-12 sm:col-span-6 rounded border border-[#C6D5C4] border-b-2 border-b-dashed veranda-surface p-3">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#3F6248]">
                      <span>VRD-01 · BREAK</span>
                      <span>01 / 20</span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-ink-900">Veranda / Balcony</p>
                    <p className="mt-2 text-[11px] text-ink-500">Nadia · On Break</p>
                  </div>

                  <div className="col-span-12 sm:col-span-6 rounded border border-[#DFCEBC] canteen-surface p-3">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#8A5A2B]">
                      <span>CNT-01 · BREAK</span>
                      <span>01 / 30</span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-ink-900">Canteen</p>
                    <p className="mt-2 text-[11px] text-ink-500">Chloe · Tea Break</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Architectural Pillars Grid */}
        <section className="border-t border-paper-300 bg-paper-50">
          <div className="mx-auto max-w-7xl 3xl:max-w-[1520px] px-4 sm:px-6 lg:px-8 py-10 sm:py-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            <div>
              <Headphones className="h-4 w-4 text-ink-900 mb-3" strokeWidth={1.6} />
              <h2 className="text-sm font-semibold text-ink-900">Ambient Room Audio</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-500">
                Every room runs an independent audio-only WebRTC channel. Walk in to talk, switch
                rooms to disconnect cleanly—no scheduled links, zero recording.
              </p>
            </div>
            <div>
              <Lock className="h-4 w-4 text-ink-900 mb-3" strokeWidth={1.6} />
              <h2 className="text-sm font-semibold text-ink-900">Backend RBAC & Knocking</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-500">
                Configure Direct Entry, Knock Required, or Restricted per role or individual.
                Private cabins notify occupants in real time to accept or decline knocks.
              </p>
            </div>
            <div>
              <MessageSquare className="h-4 w-4 text-ink-900 mb-3" strokeWidth={1.6} />
              <h2 className="text-sm font-semibold text-ink-900">Room-Scoped Chat</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-500">
                Drop links, code snippets, and context inside the room you occupy. Temporary knock
                guests never see private cabin chat history from before they entered.
              </p>
            </div>
            <div>
              <Trees className="h-4 w-4 text-ink-900 mb-3" strokeWidth={1.6} />
              <h2 className="text-sm font-semibold text-ink-900">Veranda & Canteen</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-500">
                Dedicated break rooms keep casual conversation alive without interrupting focused
                work bays, with automatic On Break status and one-click return.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
