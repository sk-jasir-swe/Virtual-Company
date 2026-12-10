import type { CompanyIntegrationsSettings } from '@vo/shared';

function isSafeWebhookUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    // Prevent SSRF against localhost / private LAN ranges
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === '::1'
    ) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
}

async function postJsonWithTimeout(url: string, body: unknown, timeoutMs = 3000): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function sendSlackWebhook(
  webhookUrl: string,
  title: string,
  message: string,
): Promise<boolean> {
  const safe = isSafeWebhookUrl(webhookUrl);
  if (!safe) return false;
  return postJsonWithTimeout(safe, {
    text: `*${title}*\n${message}`,
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${title}*\n${message}`,
        },
      },
    ],
  });
}

export async function sendTeamsWebhook(
  webhookUrl: string,
  title: string,
  message: string,
): Promise<boolean> {
  const safe = isSafeWebhookUrl(webhookUrl);
  if (!safe) return false;
  return postJsonWithTimeout(safe, {
    '@type': 'MessageCard',
    '@context': 'http://schema.org/extensions',
    themeColor: '2F8F5B',
    summary: title,
    sections: [
      {
        activityTitle: title,
        text: message,
        markdown: true,
      },
    ],
  });
}

export async function dispatchCompanyWebhook(params: {
  integrations?: Partial<CompanyIntegrationsSettings> | null;
  category: 'announcement' | 'status';
  title: string;
  message: string;
}): Promise<void> {
  const cfg = params.integrations;
  if (!cfg) return;

  if (params.category === 'announcement' && cfg.notifyAnnouncementsToWebhook === false) return;
  if (params.category === 'status' && !cfg.notifyStatusToWebhook) return;

  const jobs: Promise<unknown>[] = [];
  if (cfg.slackWebhookUrl) {
    jobs.push(sendSlackWebhook(cfg.slackWebhookUrl, params.title, params.message));
  }
  if (cfg.teamsWebhookUrl) {
    jobs.push(sendTeamsWebhook(cfg.teamsWebhookUrl, params.title, params.message));
  }
  if (jobs.length > 0) {
    await Promise.allSettled(jobs);
  }
}
