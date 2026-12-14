'use client';

import { BrandLockup } from '@/components/landing/BrandMark';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Eye, EyeOff } from 'lucide-react';
import { clearAllWorkspaceClientCaches } from '@/lib/workspaceClientCache';
import { useOfficeStore } from '@/store/officeStore';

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

export default function RegisterPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState('');
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('Founder & CEO');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const strength = getPasswordStrength(password);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName,
          fullName,
          jobTitle,
          email,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Could not create virtual office');
        setLoading(false);
        return;
      }
      useOfficeStore.getState().reset();
      clearAllWorkspaceClientCaches();
      router.push(`/w/${data.company.slug}/office`);
    } catch {
      setError('Network error — please check your connection and try again.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] drafting-floor p-4 sm:p-6 flex items-center justify-center">
      <div className="w-full max-w-3xl grid md:grid-cols-12 rounded-lg border border-paper-300 bg-white overflow-hidden shadow-room">
        {/* Left Form */}
        <div className="md:col-span-7 p-5 sm:p-8">
          <Link href="/" className="inline-flex items-center gap-2 mb-6">
            <BrandLockup />
          </Link>

          <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-900">
            Create your company virtual office
          </h1>
          <p className="mt-1 text-xs text-ink-500 leading-relaxed">
            Launch a private multi-room floor plan with ready-made cabins, team rooms, break
            spaces, and flexible access controls.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="reg-company" className="block text-xs font-medium text-ink-700 mb-1">
                Company Name
              </label>
              <input
                id="reg-company"
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme Systems"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-medium text-ink-700 mb-1">
                  Your Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reg-title" className="block text-xs font-medium text-ink-700 mb-1">
                  Role / Title
                </label>
                <input
                  id="reg-title"
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Founder & CEO"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-ink-700 mb-1">
                Work Email
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="founder@company.com"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-ink-700 mb-1">
                Password <span className="text-ink-400 font-normal">(at least 8 characters)</span>
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choose a strong password"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 pl-3 pr-10 py-2.5 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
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

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-60 transition-colors"
            >
              {loading ? 'Setting up your office...' : 'Launch virtual office'}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-5 text-xs text-ink-500">
            Already have an account?{' '}
            <Link href="/login" className="font-medium text-ink-900 underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>

        {/* Right Summary — plain, human-friendly language */}
        <div className="md:col-span-5 bg-paper-50 border-t md:border-t-0 md:border-l border-paper-300 p-5 sm:p-7 flex flex-col justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-400">
              Included Out of the Box
            </p>
            <h2 className="mt-2 text-sm font-semibold text-ink-900">
              11 Ready-to-Use Office Rooms
            </h2>

            <ul className="mt-4 space-y-2.5 text-xs text-ink-700">
              {[
                'Private CEO & CTO Cabins (knock to enter)',
                'Dedicated Engineering, Design, HR & Marketing bays',
                'Meeting Room, Conference & Common Lounge',
                'Veranda & Canteen spaces for relaxed breaks',
                'Crisp live voice inside every room (no recording)',
                'Room chat, shared notes, polls & whiteboard',
                'Built-in Attendance, Leave & HR portal',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-studio-emerald shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 pt-4 border-t border-paper-300 text-xs text-ink-500 space-y-2">
            <p>Your company gets its own completely private workspace, rooms, and team directory.</p>
            <p className="text-[11px] text-ink-400">
              By launching an office you agree to our{' '}
              <Link href="/terms" className="text-ink-700 underline underline-offset-2">
                Terms
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="text-ink-700 underline underline-offset-2">
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
