import { NextRequest, NextResponse } from 'next/server';
import { DirectMessageModel, connectDB } from '@vo/db';
import { resolveAuthClaims } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const peerId = typeof body?.peerId === 'string' ? body.peerId : '';
  if (!peerId) return NextResponse.json({ error: 'peerId required' }, { status: 400 });

  await connectDB();
  const pairKey =
    claims.membershipId < peerId
      ? `${claims.membershipId}:${peerId}`
      : `${peerId}:${claims.membershipId}`;

  await DirectMessageModel.updateMany(
    {
      companyId: claims.companyId,
      pairKey,
      recipientMembershipId: claims.membershipId,
      readAt: null,
    },
    { $set: { readAt: new Date() } },
  );

  return NextResponse.json({ ok: true });
}
