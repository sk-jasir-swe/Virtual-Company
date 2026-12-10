import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { RoomBookingModel, RoomModel } from '@vo/db';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const syncSchema = z.object({
  icsUrl: z.string().trim().url().max(1024).optional(),
  roomId: z.string().min(1),
  provider: z.enum(['GOOGLE_ICS', 'OUTLOOK_ICS']).default('GOOGLE_ICS'),
});

function parseIcsDate(raw: string): Date | null {
  const clean = raw.trim();
  // Format: YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (m) {
    const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7] || 'Z'}`;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function parseVEvents(icsText: string): Array<{ uid: string; summary: string; start: Date; end: Date }> {
  // Unfold folded iCalendar lines
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
  const events: Array<{ uid: string; summary: string; start: Date; end: Date }> = [];

  for (const block of blocks) {
    const body = block.split('END:VEVENT')[0] ?? '';
    const lines = body.split(/\r?\n/);
    let uid = '';
    let summary = '';
    let dtStart = '';
    let dtEnd = '';

    for (const line of lines) {
      if (line.startsWith('UID:')) uid = line.slice(4).trim();
      else if (line.startsWith('SUMMARY:')) summary = line.slice(8).trim();
      else if (line.startsWith('DTSTART')) dtStart = line.split(':').slice(1).join(':').trim();
      else if (line.startsWith('DTEND')) dtEnd = line.split(':').slice(1).join(':').trim();
    }

    const start = parseIcsDate(dtStart);
    const end = parseIcsDate(dtEnd);
    if (uid && summary && start && end && end > start) {
      events.push({ uid, summary: summary.slice(0, 120), start, end });
    }
  }
  return events;
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = syncSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Valid roomId and HTTPS .ics URL required' }, { status: 400 });
    }

    const feedUrl = parsed.data.icsUrl || auth.company.settings.integrations?.calendarIcsUrl;
    if (!feedUrl || !feedUrl.startsWith('https://')) {
      return NextResponse.json(
        { error: 'Please enter a valid public HTTPS Google Calendar or Outlook .ics URL.' },
        { status: 400 },
      );
    }

    const room = await RoomModel.findOne({
      _id: parsed.data.roomId,
      companyId: auth.company._id,
      isArchived: false,
    });
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const feedRes = await fetch(feedUrl, { signal: controller.signal }).finally(() =>
      clearTimeout(timer),
    );
    if (!feedRes.ok) {
      return NextResponse.json(
        { error: `Calendar feed returned HTTP ${feedRes.status}` },
        { status: 400 },
      );
    }

    const text = await feedRes.text();
    const now = Date.now();
    const horizon = now + 7 * 24 * 60 * 60 * 1000;
    const events = parseVEvents(text).filter(
      (ev) => ev.end.getTime() >= now && ev.start.getTime() <= horizon,
    );

    let syncedCount = 0;
    for (const ev of events.slice(0, 40)) {
      await RoomBookingModel.findOneAndUpdate(
        { companyId: auth.company._id, externalEventId: ev.uid },
        {
          $set: {
            roomId: room._id,
            title: ev.summary,
            organizerMembershipId: auth.membership._id,
            organizerName: parsed.data.provider === 'OUTLOOK_ICS' ? 'Outlook Calendar' : 'Google Calendar',
            startsAt: ev.start,
            endsAt: ev.end,
            source: parsed.data.provider,
          },
        },
        { upsert: true },
      );
      syncedCount += 1;
    }

    await publishCompanyEvent(auth.company._id.toString(), {
      type: 'booking:updated',
      payload: { syncedCount },
    });

    return NextResponse.json({ ok: true, syncedCount });
  } catch (err) {
    console.error('[POST /api/calendar/sync-ics]', err);
    return NextResponse.json({ error: 'Failed to sync external calendar feed' }, { status: 500 });
  }
}
