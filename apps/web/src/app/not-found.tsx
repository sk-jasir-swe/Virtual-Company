import Link from 'next/link';
import { ArrowLeft, Compass, Home } from 'lucide-react';
import { BrandLockup } from '@/components/landing/BrandMark';

export default function NotFound() {
  return (
    <div className="min-h-[100dvh] drafting-floor flex flex-col justify-between p-4 sm:p-6">
      <div className="mx-auto w-full max-w-md pt-8 sm:pt-14">
        <Link href="/" className="inline-flex items-center gap-2.5 mb-8">
          <BrandLockup />
        </Link>

        <div className="rounded-lg border border-paper-300 bg-white p-6 sm:p-8 shadow-room text-center">
          <div className="mx-auto h-11 w-11 rounded-lg border border-paper-300 bg-paper-50 flex items-center justify-center text-ink-600 mb-4">
            <Compass className="h-5 w-5" />
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-400">
            Error 404
          </p>
          <h1 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-ink-900">
            We couldn&apos;t find that room or page
          </h1>
          <p className="mt-2 text-xs text-ink-500 leading-relaxed">
            The link may have expired, moved, or been mistyped. Head back to sign in or explore the
            virtual office home page.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Sign in to Office
            </Link>
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-4 py-2 text-xs font-medium text-ink-800 hover:bg-paper-200 transition-colors"
            >
              <Home className="h-3.5 w-3.5" />
              Back to Home
            </Link>
          </div>
        </div>
      </div>

      <footer className="text-center text-xs text-ink-400 py-4">
        RemoteAtrium · Live voice virtual office
      </footer>
    </div>
  );
}
