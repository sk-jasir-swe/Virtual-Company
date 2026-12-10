import crypto from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { roomReactionSchema, type RoomReactionDTO } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { getPresence } from '@/lib/realtimeState';
import { publishCompanyEvent } from '@/lib/redisClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Ephemeral Hand Raise (✋) & Floating Emoji Reactions (👍 👏 🔥 🎉 ❤️ 😂)
 * Uses zero-DB JWT verification (~0.3ms) + background Redis Pub/Sub broadcast.
 */
export async function POST(request: NextRequest) {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const parsed = roomReactionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid reaction' }, { status: 400 });
    }

    const existing = await getPresence(claims.companyId, claims.membershipId);
    const reaction: RoomReactionDTO = {
      id: `rx-${crypto.randomBytes(5).toString('hex')}`,
      roomId: parsed.data.roomId,
      membershipId: claims.membershipId,
      fullName: existing?.fullName ?? 'Teammate',
      emoji: parsed.data.emoji,
      raisedHand: parsed.data.raisedHand ?? null,
      createdAt: new Date().toISOString(),
    };

    after(async () => {
      await publishCompanyEvent(claims.companyId, {
        type: 'room:reaction',
        payload: reaction,
      });
    });

    return NextResponse.json({ ok: true, reaction });
  } catch (err) {
    console.error('[POST /api/realtime/reaction]', err);
    return NextResponse.json({ error: 'Failed to send reaction' }, { status: 500 });
  }
}
