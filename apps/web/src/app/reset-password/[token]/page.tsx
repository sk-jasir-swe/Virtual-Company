'use client';

import { use, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { BrandLockup } from '@/components/landing/BrandMark';

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: '' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak — add uppercase, numbers, or symbols', color: 'bg-studio-brick' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-studio-amber' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-studio-emerald' };
  return { score: 4, label: 'Strong', color: 'bg-studio-emerald' };
}

export default function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const strength = getPasswordStrength(password);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please enter the same password twice.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not reset password');
        setLoading(false);
        return;
      }
      setSuccess(true);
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
          {success ? (
            <div className="space-y-4">
              <div className="h-10 w-10 rounded-lg border border-[#C1DFCE] bg-[#ECF6F0] text-studio-emerald flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-900">
                  Password updated
                </h1>
                <p className="mt-1.5 text-xs text-ink-600 leading-relaxed">
                  Your password has been changed and previous sessions have been signed out for
                  security.
                </p>
              </div>

              <Link
                href="/login"
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700 transition-colors"
              >
                Sign in with new password
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <>
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-400">
                Choose New Password
              </p>
              <h1 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-ink-900">
                Set a new password
              </h1>
              <p className="mt-1 text-xs text-ink-500">
                Enter a strong password of at least 8 characters.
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
                    htmlFor="reset-password"
                    className="block text-xs font-medium text-ink-700 mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="reset-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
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

                  {password.length > 0 && (
                    <div className="mt-1.5 space-y-1">
                      <div className="grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1 rounded-full transition-colors ${
                              step <= strength.score ? strength.color : 'bg-paper-200'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] text-ink-500">{strength.label}</p>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm"
                    className="block text-xs font-medium text-ink-700 mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="reset-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ink-900 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Updating password...' : 'Update password'}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-ink-500">
                Link expired?{' '}
                <Link
                  href="/forgot-password"
                  className="font-medium text-ink-900 underline underline-offset-4"
                >
                  Request a new reset link
                </Link>
              </p>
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
