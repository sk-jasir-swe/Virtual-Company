'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Building2, Check } from 'lucide-react';
import { clearAllWorkspaceClientCaches } from '@/lib/workspaceClientCache';
import { useOfficeStore } from '@/store/officeStore';

export default function RegisterPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState('');
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('Founder & CEO');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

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
      setError('Network error — please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] drafting-floor p-4 sm:p-6 flex items-center justify-center">
      <div className="w-full max-w-3xl grid md:grid-cols-12 rounded-lg border border-paper-300 bg-white overflow-hidden shadow-room">
        {/* Left Form */}
        <div className="md:col-span-7 p-5 sm:p-8">
          <Link href="/" className="inline-flex items-center gap-2 mb-6">
            <span className="h-6 w-6 rounded bg-ink-900 text-paper-50 flex items-center justify-center">
              <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
            <span className="font-semibold tracking-[-0.02em] text-sm">Commonfloor</span>
          </Link>

          <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink-900">
            Create your company virtual office
          </h1>
          <p className="mt-1 text-xs text-ink-500">
            Provision a private multi-room floor plan with pre-configured cabins, work bays,
            veranda, canteen, and role-based access control.
          </p>

          {error && (
            <div className="mt-4 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">Company Name</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme Systems"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink-700 mb-1">Your Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-700 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="Founder & CEO"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="founder@company.com"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-700 mb-1">
                Password <span className="text-ink-400 font-normal">(min 8 chars)</span>
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose a strong password"
                className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-60 transition-colors"
            >
              {loading ? 'Provisioning floor plan...' : 'Launch virtual office'}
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

        {/* Right Provisioning Spec Summary */}
        <div className="md:col-span-5 bg-paper-50 border-t md:border-t-0 md:border-l border-paper-300 p-5 sm:p-7 flex flex-col justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-400">
              Included on Provisioning
            </p>
            <h2 className="mt-2 text-sm font-semibold text-ink-900">
              11 Architectural Rooms Ready Out of the Box
            </h2>

            <ul className="mt-4 space-y-2.5 text-xs text-ink-700">
              {[
                'CEO Cabin & CTO Cabin (Knock Required)',
                'Developer, Designer, HR & Marketing Rooms',
                'Meeting Room, Conference & Common Room',
                'Veranda / Balcony & Canteen break areas',
                'Isolated live WebRTC audio per room',
                'Room-scoped chat persisted in MongoDB',
                'Full Admin RBAC Permission Matrix',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-studio-emerald shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 pt-4 border-t border-paper-300 font-mono text-[11px] text-ink-400">
            Tenant isolation enforced at DB, Socket, and Audio channel layers.
          </div>
        </div>
      </div>
    </div>
  );
}
