'use client';

import { BrandLockup } from '@/components/landing/BrandMark';
import { useEffect, useState, type FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { clearAllWorkspaceClientCaches } from '@/lib/workspaceClientCache';
import { useOfficeStore } from '@/store/officeStore';

interface InvitePreview {
  email: string;
  jobTitle: string;
  companyName: string;
  companySlug: string;
  roleName: string;
  departmentName: string | null;
}

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    async function load() {
      const res = await fetch(`/api/auth/invite/${params.token}`);
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data.error ?? 'Invalid invitation');
        return;
      }
      setInvite(data);
      setJobTitle(data.jobTitle ?? '');
    }
    if (params.token) void load();
  }, [params.token]);

  async function handleAccept(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch('/api/auth/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: params.token,
          fullName,
          password,
          jobTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error ?? 'Unable to accept invitation');
        setSubmitting(false);
        return;
      }
      useOfficeStore.getState().reset();
      clearAllWorkspaceClientCaches();
      router.push(`/w/${data.company.slug}/office`);
    } catch {
      setSubmitError('Network error — please try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] drafting-floor p-4 sm:p-6 flex items-center justify-center">
      <div className="w-full max-w-md rounded-lg border border-paper-300 bg-white p-5 sm:p-7 shadow-room">
        <Link href="/" className="inline-flex items-center gap-2 mb-6">
          <BrandLockup />
        </Link>

        {loadError ? (
          <div>
            <h1 className="text-lg font-semibold text-ink-900">Invitation Unavailable</h1>
            <p className="mt-2 text-xs text-ink-500">{loadError}</p>
            <Link
              href="/login"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-ink-900 underline underline-offset-4"
            >
              Return to sign in
            </Link>
          </div>
        ) : !invite ? (
          <div className="space-y-3 py-2 animate-pulse">
            <div className="h-3 w-28 rounded bg-paper-200" />
            <div className="h-6 w-48 rounded bg-paper-200" />
            <div className="h-4 w-64 rounded bg-paper-100" />
            <div className="pt-3 space-y-2.5">
              <div className="h-10 w-full rounded-md bg-paper-100" />
              <div className="h-10 w-full rounded-md bg-paper-100" />
              <div className="h-10 w-full rounded-md bg-paper-100" />
            </div>
          </div>
        ) : (
          <>
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-400">
              Workspace Invitation
            </p>
            <h1 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-ink-900">
              Join {invite.companyName}
            </h1>
            <p className="mt-1 text-xs text-ink-500">
              Invited as <span className="font-medium text-ink-900">{invite.roleName}</span>
              {invite.departmentName ? ` in ${invite.departmentName}` : ''} ({invite.email})
            </p>

            {submitError && (
              <div className="mt-4 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick">
                {submitError}
              </div>
            )}

            <form onSubmit={handleAccept} className="mt-5 space-y-3.5">
              <div>
                <label htmlFor="invite-name" className="block text-xs font-medium text-ink-700 mb-1">
                  Full Name
                </label>
                <input
                  id="invite-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="invite-title" className="block text-xs font-medium text-ink-700 mb-1">
                  Job Title
                </label>
                <input
                  id="invite-title"
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="invite-password" className="block text-xs font-medium text-ink-700 mb-1">
                  Password <span className="text-ink-400 font-normal">(at least 8 characters)</span>
                </label>
                <div className="relative">
                  <input
                    id="invite-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Set your password"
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
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Joining office...' : 'Accept & enter virtual office'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
