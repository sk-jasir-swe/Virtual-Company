'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Building2 } from 'lucide-react';
import { clearAllWorkspaceClientCaches } from '@/lib/workspaceClientCache';
import { useOfficeStore } from '@/store/officeStore';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companySlug, setCompanySlug] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          companySlug: companySlug.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Sign in failed');
        setLoading(false);
        return;
      }
      useOfficeStore.getState().reset();
      clearAllWorkspaceClientCaches();
      router.push(`/w/${data.company.slug}/office`);
    } catch {
      setError('Network error — please ensure the server is running.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] drafting-floor flex flex-col justify-between p-4 sm:p-6">
      <div className="mx-auto w-full max-w-md pt-4 sm:pt-10">
        <Link href="/" className="inline-flex items-center gap-2.5 mb-6 sm:mb-8">
          <span className="h-7 w-7 rounded border border-ink-900 bg-ink-900 text-paper-50 flex items-center justify-center">
            <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
          <span className="font-semibold tracking-[-0.02em] text-[15px]">Commonfloor</span>
        </Link>

        <div className="rounded-lg border border-paper-300 bg-white p-5 sm:p-7 shadow-room">
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-400">
            Workspace Access
          </p>
          <h1 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-ink-900">
            Sign in to your office
          </h1>
          <p className="mt-1 text-xs text-ink-500">
            Enter your work email and password to step onto the floor.
          </p>

          {error && (
            <div className="mt-4 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1.5">Work Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1.5">Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1.5">
                Workspace Slug <span className="text-ink-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={companySlug}
                onChange={(e) => setCompanySlug(e.target.value)}
                placeholder="e.g. meridian-labs"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 font-mono text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-60 transition-colors"
            >
              {loading ? 'Entering office...' : 'Sign in'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-6 pt-5 border-t border-paper-200 text-center text-xs text-ink-500">
            Setting up a new company?{' '}
            <Link href="/register" className="font-medium text-ink-900 underline underline-offset-4">
              Create virtual office
            </Link>
          </p>
        </div>

        {/* Local Dev Seed Credentials Helper */}
        <div className="mt-4 rounded-md border border-paper-300 bg-paper-50/90 px-4 py-3 text-[11px] text-ink-500">
          <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400 mb-1.5">
            Seeded Demo Workspace (run npm run seed)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
            <button
              type="button"
              onClick={() => {
                setEmail('ceo@meridian.dev');
                setPassword('Password123!');
                setCompanySlug('meridian-labs');
              }}
              className="text-left hover:text-ink-900 underline-offset-2 hover:underline"
            >
              ceo@meridian.dev
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('cto@meridian.dev');
                setPassword('Password123!');
                setCompanySlug('meridian-labs');
              }}
              className="text-left hover:text-ink-900 underline-offset-2 hover:underline"
            >
              cto@meridian.dev
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('dev1@meridian.dev');
                setPassword('Password123!');
                setCompanySlug('meridian-labs');
              }}
              className="text-left hover:text-ink-900 underline-offset-2 hover:underline"
            >
              dev1@meridian.dev
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('design1@meridian.dev');
                setPassword('Password123!');
                setCompanySlug('meridian-labs');
              }}
              className="text-left hover:text-ink-900 underline-offset-2 hover:underline"
            >
              design1@meridian.dev
            </button>
          </div>
        </div>
      </div>

      <footer className="text-center font-mono text-[11px] text-ink-400 py-4">
        Audio-only ephemeral streams · Zero call recording
      </footer>
    </div>
  );
}
