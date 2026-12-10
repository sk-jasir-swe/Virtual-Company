import { NextRequest, NextResponse } from 'next/server';
import {
  AuditLogModel,
  GuestPassModel,
  RoomModel,
  generateOpaqueToken,
  hashOpaqueToken,
} from '@vo/db';
import { createGuestPassSchema } from '@vo/shared';
import { evaluateMemberRoomAccess } from '@/lib/accessEvaluator';
import { getAuthContext } from '@/lib/auth';
import { serializeGuestPass } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { roomId } = await context.params;
  const companyId = auth.company._id;

  const [room, passes] = await Promise.all([
    RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
    GuestPassModel.find({
      companyId,
      roomId,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 }),
  ]);

  if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });

  return NextResponse.json({
    passes: passes.map((p) => serializeGuestPass(p, undefined, room.name)),
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const [auth, body, { roomId }] = await Promise.all([
      getAuthContext(),
      request.json(),
      context.params,
    ]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = createGuestPassSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid guest pass options' },
        { status: 400 },
      );
    }

    const companyIdStr = auth.company._id.toString();
    const membershipIdStr = auth.membership._id.toString();

    const evalRes = await evaluateMemberRoomAccess(companyIdStr, membershipIdStr, roomId);
    if (!evalRes || !evalRes.decision.allowedToEnter) {
      return NextResponse.json(
        { error: 'You must have room access to create a guest invite link' },
        { status: 403 },
      );
    }

    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + parsed.data.expiresHours * 60 * 60 * 1000);

    const pass = await GuestPassModel.create({
      companyId: auth.company._id,
      roomId: evalRes.room._id,
      tokenHash,
      label: parsed.data.label,
      createdByMembershipId: auth.membership._id,
      requiresApproval: parsed.data.requiresApproval,
      maxUses: parsed.data.maxUses,
      usedCount: 0,
      expiresAt,
      isRevoked: false,
    });

    await AuditLogModel.create({
      companyId: auth.company._id,
      actorMembershipId: auth.membership._id,
      action: 'GUEST_PASS_CREATED',
      targetType: 'GuestPass',
      targetId: pass._id.toString(),
      metadata: {
        roomId,
        roomName: evalRes.room.name,
        label: pass.label,
        requiresApproval: pass.requiresApproval,
      },
    });

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/+$/, '');
    const inviteUrl = `${appUrl}/guest/${rawToken}`;

    return NextResponse.json(
      { pass: serializeGuestPass(pass, inviteUrl, evalRes.room.name) },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/rooms/[roomId]/guest-passes]', err);
    return NextResponse.json({ error: 'Failed to create guest pass' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  const [auth, { roomId }] = await Promise.all([getAuthContext(), context.params]);
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const passId = request.nextUrl.searchParams.get('passId');
  if (!passId) return NextResponse.json({ error: 'passId is required' }, { status: 400 });

  await GuestPassModel.updateOne(
    { _id: passId, companyId: auth.company._id, roomId },
    { $set: { isRevoked: true } },
  );

  return NextResponse.json({ ok: true });
}
