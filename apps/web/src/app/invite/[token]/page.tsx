'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Building2 } from 'lucide-react';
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
          <span className="h-6 w-6 rounded bg-ink-900 text-paper-50 flex items-center justify-center">
            <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
          <span className="font-semibold tracking-[-0.02em] text-sm">Commonfloor</span>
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
          <p className="text-xs text-ink-500 font-mono">Loading invitation...</p>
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
                <label className="block text-xs font-medium text-ink-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-700 mb-1">Job Title</label>
                <input
                  type="text"
                  required
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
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
                  placeholder="Set your password"
                  className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                />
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
