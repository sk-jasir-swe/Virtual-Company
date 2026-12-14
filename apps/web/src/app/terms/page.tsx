import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { BrandLockup } from '@/components/landing/BrandMark';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms governing use of the RemoteAtrium virtual office platform.',
  robots: { index: true, follow: true },
};

export default function TermsPage() {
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
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-400">
              Workspace Agreement
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink-900">
              Terms of Service
            </h1>
            <p className="mt-2 text-xs text-ink-500">Last updated: December 2026</p>
          </div>

          <section className="space-y-2 text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">1. Workspace Accounts</h2>
            <p className="text-xs sm:text-sm">
              When you create or join a RemoteAtrium virtual office, you agree to keep your login
              credentials secure and use the workspace in accordance with your employer&apos;s
              policies. Workspace Administrators are responsible for managing employee access, room
              permissions, and external guest links.
            </p>
          </section>

          <section className="space-y-2 text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">2. Acceptable Use</h2>
            <p className="text-xs sm:text-sm">
              You agree not to misuse live audio channels, bypass room access controls, spam chat or
              invitation links, attempt unauthorized access to other workspaces, or disrupt platform
              availability.
            </p>
          </section>

          <section className="space-y-2 text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">
              3. Customer Ownership of Workspace Data
            </h2>
            <p className="text-xs sm:text-sm">
              Your organization retains full ownership of its company structure, employee directory,
              chat history, notes, attendance logs, and HR records. Live voice audio and screen
              shares are ephemeral and never stored by RemoteAtrium.
            </p>
          </section>

          <section className="space-y-2 text-ink-700 leading-relaxed">
            <h2 className="text-base font-semibold text-ink-900">4. Service Availability</h2>
            <p className="text-xs sm:text-sm">
              We strive for reliable real-time voice and workspace uptime, though uninterrupted
              connectivity also depends on client network conditions and browser WebRTC support.
            </p>
          </section>

          <div className="pt-4 border-t border-paper-200 flex items-center justify-between text-xs text-ink-500">
            <span>RemoteAtrium Virtual Office</span>
            <Link href="/privacy" className="font-medium text-ink-900 hover:underline">
              Read Privacy Policy →
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}
