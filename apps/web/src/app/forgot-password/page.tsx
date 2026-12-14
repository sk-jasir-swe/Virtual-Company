'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from 'lucide-react';
import { BrandLockup } from '@/components/landing/BrandMark';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentMessage, setSentMessage] = useState('');
  const [devResetUrl, setDevResetUrl] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not send reset link');
        setLoading(false);
        return;
      }
      setSentMessage(
        data.message ??
          'If an account matches that email, we sent a password reset link (valid for 30 minutes).',
      );
      if (typeof data.devResetUrl === 'string') {
        setDevResetUrl(data.devResetUrl);
      }
    } catch {
      setError('Unable to reach the server. Please check your connection and try again.');
    } finally {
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
          {sentMessage ? (
            <div className="space-y-4">
              <div className="h-10 w-10 rounded-lg border border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-900">
                  Check your email
                </h1>
                <p className="mt-1.5 text-xs text-ink-600 leading-relaxed">{sentMessage}</p>
              </div>

              {devResetUrl && (
                <div className="rounded-md border border-[#E8D0AC] bg-[#FDF5E8] p-3 text-xs space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-studio-amber">
                    Local Dev Preview (RESEND_API_KEY not set)
                  </p>
                  <Link
                    href={devResetUrl}
                    className="block font-mono text-[11px] text-ink-900 underline break-all"
                  >
                    Open Reset Link →
                  </Link>
                </div>
              )}

              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-900 underline underline-offset-4"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to sign in
              </Link>
            </div>
          ) : (
            <>
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-400">
                Account Recovery
              </p>
              <h1 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-ink-900">
                Reset your password
              </h1>
              <p className="mt-1 text-xs text-ink-500 leading-relaxed">
                Enter your work email and we&apos;ll send you a secure link to choose a new
                password.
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
                  <label
                    htmlFor="forgot-email"
                    className="block text-xs font-medium text-ink-700 mb-1.5"
                  >
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-ink-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full rounded-md border border-paper-300 bg-paper-50 pl-9 pr-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Sending reset link...' : 'Send reset link'}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-paper-200 text-center">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-600 hover:text-ink-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Return to sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </div>

      <footer className="text-center text-xs text-ink-400 py-4">
        Live voice only · Zero call recording
      </footer>
    </div>
  );
}
