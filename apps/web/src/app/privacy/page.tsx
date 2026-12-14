import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Mic, ShieldCheck } from 'lucide-react';
import { BrandLockup } from '@/components/landing/BrandMark';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How RemoteAtrium handles workspace data, live voice audio, and tenant privacy.',
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <div className="min-h-[100dvh] drafting-floor flex flex-col">
      <header className="border-b border-paper-300 bg-white/95 backdrop-blur px-4 sm:px-6 py-3.5">
        <div className="mx-auto max-w-3xl flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2">
            <BrandLockup />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-xs font-medium text-ink-700 hover:bg-paper-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Sign in
          </Link>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-3xl px-4 sm:px-6 py-8 sm:py-12">
        <article className="rounded-lg border border-paper-300 bg-white p-6 sm:p-10 shadow-room space-y-6">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-studio-emerald">
              Privacy &amp; Audio Guarantee
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink-900">
              Privacy Policy
            </h1>
            <p className="mt-2 text-xs text-ink-500">Last updated: December 2026</p>
          </div>

          <div className="rounded-md border border-[#C1DFCE] bg-[#ECF6F0] p-4 flex items-start gap-3">
            <Mic className="h-5 w-5 text-studio-emerald shrink-0 mt-0.5" />
            <div className="text-xs text-ink-800 leading-relaxed">
              <strong className="font-semibold text-ink-900">
                Zero Call Recording &amp; Ephemeral Live Voice:
              </strong>{' '}
              RemoteAtrium transmits microphone audio and optional screen shares exclusively in real
              time to active participants inside the same room. We never record, store, transcribe,
              or archive voice streams or screen shares.
            </div>
          </div>

          <section className="space-y-2 text-sm text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">1. Data We Store</h2>
            <p className="text-xs sm:text-sm">
              To operate your company&apos;s virtual office and HR portal, we store account details
              (name, work email, hashed password, profile preferences), company structure (rooms,
              roles, departments, access rules), room-scoped text messages (subject to your
              admin&apos;s retention settings), direct messages, attendance &amp; leave records, and
              HR records entered by your organization.
            </p>
          </section>

          <section className="space-y-2 text-sm text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">
              2. Multi-Tenant Company Isolation
            </h2>
            <p className="text-xs sm:text-sm">
              Every company workspace is logically isolated at the database query, real-time event
              stream, and live audio channel layers. Members of one workspace cannot discover, enter,
              or read records belonging to another workspace.
            </p>
          </section>

          <section className="space-y-2 text-sm text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">
              3. Microphone &amp; Browser Permissions
            </h2>
            <p className="text-xs sm:text-sm">
              Microphone access is requested only when you join a room or run a local mic test in
              Audio Setup. You may mute your microphone at any time, enable &ldquo;Join rooms muted
              by default&rdquo;, or revoke browser microphone permissions completely (listening-only
              mode).
            </p>
          </section>

          <section className="space-y-2 text-sm text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">
              4. Cookies &amp; Session Security
            </h2>
            <p className="text-xs sm:text-sm">
              We use strictly necessary HTTP-only authentication cookies to keep you signed in
              securely and protect against cross-site attacks. Passwords are stored using salted
              scrypt hashing, and you can sign out all active devices from your Profile settings at
              any time.
            </p>
          </section>

          <section className="space-y-2 text-sm text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">
              5. Retention, Deletion &amp; Contact
            </h2>
            <p className="text-xs sm:text-sm">
              Workspace administrators control room chat retention windows and employee access. For
              data export or removal requests, contact your company&apos;s Workspace Administrator.
            </p>
          </section>

          <div className="pt-4 border-t border-paper-200 flex items-center justify-between text-xs text-ink-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-studio-emerald" />
              Audio-first · Private by design
            </span>
            <Link href="/terms" className="font-medium text-ink-900 hover:underline">
              Read Terms of Service →
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}
