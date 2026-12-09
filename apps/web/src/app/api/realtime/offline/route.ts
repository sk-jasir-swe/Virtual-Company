import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { removePresence, revokeKnockPass } from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ ok: true });

  const companyId = auth.company._id.toString();
  const membershipId = auth.membership._id.toString();

  const prev = await removePresence(companyId, membershipId);
  if (prev?.roomId) {
    await revokeKnockPass(companyId, prev.roomId, membershipId);
  }

  if (prev) {
    await publishCompanyEvent(companyId, {
      type: 'office:presence_delta',
      payload: {
        member: {
          ...prev,
          online: false,
          roomId: null,
          entryMode: null,
          joinedAt: null,
          isSpeaking: false,
          status: 'OFFLINE',
        },
      },
    });
  }

  return NextResponse.json({ ok: true });
}
