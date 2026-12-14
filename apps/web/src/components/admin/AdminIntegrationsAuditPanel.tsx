'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Plug,
  RefreshCw,
  Send,
} from 'lucide-react';
import {
  DEFAULT_INTEGRATIONS_SETTINGS,
  type AuditLogDTO,
  type CompanyDTO,
} from '@vo/shared';
import { downloadCsv } from '@/lib/csvExport';

interface AdminIntegrationsPanelProps {
  company: CompanyDTO | null;
  onCompanyUpdated: (company: CompanyDTO) => void;
  onFlash: (tone: 'ok' | 'err', text: string) => void;
}

export function AdminIntegrationsPanel({
  company,
  onCompanyUpdated,
  onFlash,
}: AdminIntegrationsPanelProps) {
  const initial = company?.settings?.integrations ?? DEFAULT_INTEGRATIONS_SETTINGS;
  const [slackWebhookUrl, setSlackWebhookUrl] = useState(initial.slackWebhookUrl ?? '');
  const [teamsWebhookUrl, setTeamsWebhookUrl] = useState(initial.teamsWebhookUrl ?? '');
  const [notifyAnnouncements, setNotifyAnnouncements] = useState(
    initial.notifyAnnouncementsToWebhook,
  );
  const [notifyStatus, setNotifyStatus] = useState(initial.notifyStatusToWebhook);
  const [calendarIcsUrl, setCalendarIcsUrl] = useState(initial.calendarIcsUrl ?? '');
  const [allowScreenShare, setAllowScreenShare] = useState(initial.allowScreenShare);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<null | 'slack' | 'teams'>(null);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/company', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            integrations: {
              slackWebhookUrl: slackWebhookUrl.trim() || null,
              teamsWebhookUrl: teamsWebhookUrl.trim() || null,
              notifyAnnouncementsToWebhook: notifyAnnouncements,
              notifyStatusToWebhook: notifyStatus,
              calendarIcsUrl: calendarIcsUrl.trim() || null,
              allowScreenShare,
            },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFlash('err', data.error ?? 'Failed to save integration settings');
        return;
      }
      if (data.company) onCompanyUpdated(data.company as CompanyDTO);
      onFlash('ok', 'Integrations & collaboration settings saved');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(provider: 'slack' | 'teams') {
    const url = provider === 'slack' ? slackWebhookUrl.trim() : teamsWebhookUrl.trim();
    if (!url) {
      onFlash('err', `Enter a ${provider === 'slack' ? 'Slack' : 'Microsoft Teams'} webhook URL first`);
      return;
    }
    setTesting(provider);
    try {
      const res = await fetch('/api/admin/integrations/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, webhookUrl: url }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFlash('err', data.error ?? 'Test webhook failed');
        return;
      }
      onFlash('ok', `Test message sent to ${provider === 'slack' ? 'Slack' : 'Microsoft Teams'}!`);
    } finally {
      setTesting(null);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="rounded-lg border border-paper-300 bg-white p-4 sm:p-5 max-w-3xl 2xl:max-w-4xl space-y-5"
    >
      <div className="flex items-start gap-2.5">
        <Plug className="h-4 w-4 text-studio-emerald mt-0.5 shrink-0" />
        <div>
          <h2 className="text-sm font-semibold text-ink-900">
            Slack, Microsoft Teams, Calendar &amp; Collaboration Integrations
          </h2>
          <p className="text-[11px] text-ink-500 mt-0.5">
            Connect external webhooks and calendar feeds so your virtual office stays synced with
            your team&apos;s existing tools.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-ink-700 mb-1">
            Slack Incoming Webhook URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={slackWebhookUrl}
              onChange={(e) => setSlackWebhookUrl(e.target.value)}
              placeholder="https://hooks.slack.com/services/..."
              className="flex-1 min-w-0 rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
            />
            <button
              type="button"
              disabled={testing === 'slack'}
              onClick={() => void handleTest('slack')}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-paper-300 bg-white px-3 py-2 text-xs font-medium text-ink-700 hover:bg-paper-100 disabled:opacity-50 shrink-0"
            >
              <Send className="h-3 w-3" />
              {testing === 'slack' ? 'Sending...' : 'Test'}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-700 mb-1">
            Microsoft Teams Webhook URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={teamsWebhookUrl}
              onChange={(e) => setTeamsWebhookUrl(e.target.value)}
              placeholder="https://outlook.office.com/webhook/..."
              className="flex-1 min-w-0 rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
            />
            <button
              type="button"
              disabled={testing === 'teams'}
              onClick={() => void handleTest('teams')}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-paper-300 bg-white px-3 py-2 text-xs font-medium text-ink-700 hover:bg-paper-100 disabled:opacity-50 shrink-0"
            >
              <Send className="h-3 w-3" />
              {testing === 'teams' ? 'Sending...' : 'Test'}
            </button>
          </div>
        </div>

        <div className="rounded-md border border-paper-200 bg-paper-50/70 p-3.5 space-y-2">
          <p className="font-mono text-[10px] uppercase text-ink-400">Webhook Triggers</p>
          <label className="flex items-center gap-2 text-xs text-ink-700">
            <input
              type="checkbox"
              checked={notifyAnnouncements}
              onChange={(e) => setNotifyAnnouncements(e.target.checked)}
              className="accent-ink-900"
            />
            Forward Company Notice Board announcements to Slack / Teams
          </label>
          <label className="flex items-center gap-2 text-xs text-ink-700">
            <input
              type="checkbox"
              checked={notifyStatus}
              onChange={(e) => setNotifyStatus(e.target.checked)}
              className="accent-ink-900"
            />
            Sync major workspace status &amp; clock-in/out updates to webhooks
          </label>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-700 mb-1">
            Default Google Calendar / Outlook iCal Feed (.ics URL)
          </label>
          <input
            type="url"
            value={calendarIcsUrl}
            onChange={(e) => setCalendarIcsUrl(e.target.value)}
            placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
            className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900"
          />
          <p className="mt-1 text-[10.5px] text-ink-400">
            Employees can pull events from this company calendar directly into Meeting Rooms.
          </p>
        </div>

        <div className="pt-2 border-t border-paper-200">
          <label className="flex items-center gap-2 text-xs font-medium text-ink-800">
            <input
              type="checkbox"
              checked={allowScreenShare}
              onChange={(e) => setAllowScreenShare(e.target.checked)}
              className="accent-ink-900"
            />
            Allow ephemeral live Screen Sharing inside work &amp; meeting rooms (zero recording, zero
            webcam)
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-500">
          <CheckCircle2 className="h-3.5 w-3.5 text-studio-emerald" />
          Saved directly in your workspace — no extra server env keys required
        </span>
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Integrations'}
        </button>
      </div>
    </form>
  );
}

export function AdminAuditLogsPanel() {
  const [logs, setLogs] = useState<AuditLogDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('ALL');

  const loadLogs = useCallback(async (action: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/audit-logs?action=${encodeURIComponent(action)}&limit=100`,
        { cache: 'no-store' },
      );
      if (res.ok) {
        const data = await res.json();
        setLogs((data.logs ?? []) as AuditLogDTO[]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs(actionFilter);
  }, [actionFilter, loadLogs]);

  return (
    <div className="rounded-lg border border-paper-300 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-paper-200 bg-paper-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-ink-700" />
          <div>
            <h2 className="text-xs font-semibold text-ink-900">
              Security &amp; Workspace Audit Logs (90-Day Retention)
            </h2>
            <p className="text-[11px] text-ink-500">
              Immutable trail of permission updates, room changes, guest passes, leaves &amp;
              regularizations.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded border border-paper-300 bg-white px-2.5 py-1 text-xs text-ink-800"
          >
            <option value="ALL">All Actions</option>
            <option value="ROOM_CREATED">Room Created</option>
            <option value="ROOM_UPDATED">Room Updated</option>
            <option value="ROOM_MEMBER_MUTED">Room Member Muted</option>
            <option value="ROOM_MEMBER_REMOVED">Room Member Removed</option>
            <option value="ROOM_PERMISSION_UPSERTED">Permission Changed</option>
            <option value="MEMBER_UPDATED">Member Updated</option>
            <option value="GUEST_PASS_CREATED">Guest Pass Created</option>
            <option value="ANNOUNCEMENT_POSTED">Announcement Posted</option>
            <option value="LEAVE_APPROVED">Leave Approved</option>
            <option value="ATTENDANCE_REGULARIZATION_APPROVED">Regularization Approved</option>
            <option value="COMPANY_SETTINGS_UPDATED">Settings Updated</option>
          </select>
          <button
            type="button"
            disabled={logs.length === 0}
            onClick={() =>
              downloadCsv(
                `audit-logs-${actionFilter.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Timestamp', 'Actor', 'Action', 'Target Type', 'Target ID', 'Metadata'],
                logs.map((log) => [
                  new Date(log.createdAt).toISOString(),
                  log.actorName ?? 'System',
                  log.action,
                  log.targetType,
                  log.targetId ?? '',
                  JSON.stringify(log.metadata ?? {}),
                ]),
              )
            }
            title="Download audit logs as CSV"
            className="inline-flex items-center gap-1 rounded border border-paper-300 bg-white px-2.5 py-1 text-xs font-medium text-ink-800 hover:bg-paper-100 disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void loadLogs(actionFilter)}
            className="rounded border border-paper-300 bg-white p-1.5 text-ink-600 hover:bg-paper-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-paper-50 border-b border-paper-300 font-mono text-[10px] uppercase text-ink-500">
            <tr>
              <th className="sticky-col bg-paper-50 px-3 sm:px-4 py-2">Time</th>
              <th className="px-3 sm:px-4 py-2 whitespace-nowrap">Actor</th>
              <th className="px-3 sm:px-4 py-2 whitespace-nowrap">Action</th>
              <th className="px-3 sm:px-4 py-2 whitespace-nowrap">Target</th>
              <th className="px-3 sm:px-4 py-2 whitespace-nowrap">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-paper-200">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-ink-400">
                  {loading ? 'Loading audit logs...' : 'No audit events recorded yet.'}
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-paper-50/70">
                  <td className="sticky-col bg-white px-3 sm:px-4 py-2 font-mono text-[10.5px] text-ink-500 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-2 font-medium text-ink-900 whitespace-nowrap">
                    {log.actorName ?? 'System'}
                  </td>
                  <td className="px-4 py-2">
                    <span className="rounded border border-paper-300 bg-paper-50 px-1.5 py-0.5 font-mono text-[10px] text-ink-700">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-2 font-mono text-[10.5px] text-ink-500">
                    {log.targetType}
                  </td>
                  <td className="px-4 py-2 font-mono text-[10px] text-ink-500 max-w-xs truncate">
                    {JSON.stringify(log.metadata)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
