'use client';

import { BrandLockup } from '@/components/landing/BrandMark';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ChevronDown, Eye, EyeOff, HelpCircle, Sparkles } from 'lucide-react';
import { clearAllWorkspaceClientCaches } from '@/lib/workspaceClientCache';
import { useOfficeStore } from '@/store/officeStore';

const IS_DEV = process.env.NODE_ENV !== 'production';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [companySlug, setCompanySlug] = useState('');
  const [showWorkspaceOption, setShowWorkspaceOption] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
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
      setError('Unable to reach the server. Please check your connection and try again.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] drafting-floor flex flex-col justify-between p-4 sm:p-6">
      <div className="mx-auto w-full max-w-md pt-4 sm:pt-10">
        <Link href="/" className="inline-flex items-center gap-2.5 mb-6 sm:mb-8">
          <BrandLockup />
        </Link>

        <div className="rounded-lg border border-paper-300 bg-white p-5 sm:p-7 shadow-room">
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-400">
            Workspace Sign In
          </p>
          <h1 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-ink-900">
            Sign in to your office
          </h1>
          <p className="mt-1 text-xs text-ink-500">
            Enter your work email and password to step onto the floor.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-ink-700 mb-1.5">
                Work Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-medium text-ink-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotHelp((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs text-ink-500 hover:text-ink-900 transition-colors"
                >
                  <HelpCircle className="h-3 w-3" />
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 pl-3 pr-10 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-ink-400 hover:bg-paper-200 hover:text-ink-900"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {showForgotHelp && (
                <div className="mt-2 rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-600 leading-relaxed">
                  Contact your company admin or HR team to send you a fresh workspace invite link or
                  update your access.
                </div>
              )}
            </div>

            {/* Collapsible Specific Workspace Selector (hidden by default to reduce confusion) */}
            <div>
              <button
                type="button"
                onClick={() => setShowWorkspaceOption((v) => !v)}
                aria-expanded={showWorkspaceOption}
                className="inline-flex items-center gap-1 text-xs text-ink-500 hover:text-ink-900 transition-colors"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${showWorkspaceOption ? 'rotate-180' : ''}`}
                />
                Sign in to a specific company workspace
              </button>

              {showWorkspaceOption && (
                <div className="mt-2">
                  <label
                    htmlFor="login-slug"
                    className="block text-xs font-medium text-ink-700 mb-1"
                  >
                    Company URL Name <span className="text-ink-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="login-slug"
                    type="text"
                    value={companySlug}
                    onChange={(e) => setCompanySlug(e.target.value)}
                    placeholder="e.g. meridian-labs"
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 font-mono text-xs text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-ink-400">
                    Only needed if your email is linked to more than one company office.
                  </p>
                </div>
              )}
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

          <div className="mt-6 pt-5 border-t border-paper-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ink-500">
            <span>
              New company?{' '}
              <Link href="/register" className="font-medium text-ink-900 underline underline-offset-4">
                Create virtual office
              </Link>
            </span>
            <Link
              href="/demo"
              className="inline-flex items-center gap-1 font-medium text-studio-emerald hover:underline underline-offset-4"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try interactive demo
            </Link>
          </div>
        </div>

        {/* Local Dev Seed Credentials Helper — strictly hidden in production */}
        {IS_DEV && (
          <div className="mt-4 rounded-md border border-paper-300 bg-paper-50/90 px-4 py-3 text-xs text-ink-500">
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-400 mb-1.5">
              Local Dev Quick Fill (Demo Workspace)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
              {[
                { email: 'ceo@meridian.dev', label: 'CEO · ceo@meridian.dev' },
                { email: 'cto@meridian.dev', label: 'CTO · cto@meridian.dev' },
                { email: 'dev1@meridian.dev', label: 'Dev · dev1@meridian.dev' },
                { email: 'design1@meridian.dev', label: 'Design · design1@meridian.dev' },
              ].map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('Password123!');
                    setCompanySlug('meridian-labs');
                  }}
                  className="text-left hover:text-ink-900 underline-offset-2 hover:underline py-0.5"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <footer className="text-center text-xs text-ink-400 py-4">
        Live voice only · Zero call recording
      </footer>
    </div>
  );
}
