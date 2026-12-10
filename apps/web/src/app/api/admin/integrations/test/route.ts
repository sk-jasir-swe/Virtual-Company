import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext, requirePermissionOr403 } from '@/lib/auth';
import { sendSlackWebhook, sendTeamsWebhook } from '@/lib/webhooks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const testSchema = z.object({
  provider: z.enum(['slack', 'teams']),
  webhookUrl: z.string().trim().url().max(512),
});

export async function POST(request: NextRequest) {
  const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const forbidden = requirePermissionOr403(auth, 'manageCompany');
  if (forbidden) return forbidden;

  const parsed = testSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please enter a valid HTTPS webhook URL' }, { status: 400 });
  }

  const title = `${auth.company.name} — Virtual Office Connected`;
  const message = `Webhook integration verified by ${auth.user.fullName}. Announcements and status updates are ready.`;

  const delivered =
    parsed.data.provider === 'slack'
      ? await sendSlackWebhook(parsed.data.webhookUrl, title, message)
      : await sendTeamsWebhook(parsed.data.webhookUrl, title, message);

  if (!delivered) {
    return NextResponse.json(
      { error: 'Webhook delivery failed. Check that the URL is a valid public HTTPS webhook.' },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true });
}
