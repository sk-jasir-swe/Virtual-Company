import { NextRequest, NextResponse } from 'next/server';
import { DirectMessageModel, MembershipModel, UserModel, connectDB } from '@vo/db';
import { sendDirectMessageSchema } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeDirectMessage } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function makePairKey(a: string, b: string): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export async function GET(request: NextRequest) {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { companyId, membershipId } = claims;
    const peerId = request.nextUrl.searchParams.get('peerId')?.trim();

    await connectDB();

    const unreadDocs = await DirectMessageModel.find({
      companyId,
      recipientMembershipId: membershipId,
      readAt: null,
      deletedAt: null,
    }).select('senderMembershipId');

    const unreadByPeer: Record<string, number> = {};
    for (const d of unreadDocs) {
      const sid = d.senderMembershipId.toString();
      unreadByPeer[sid] = (unreadByPeer[sid] ?? 0) + 1;
    }

    if (!peerId) {
      // Also return recent conversation peer IDs
      const recentMsgs = await DirectMessageModel.find({
        companyId,
        $or: [{ senderMembershipId: membershipId }, { recipientMembershipId: membershipId }],
      })
        .sort({ createdAt: -1 })
        .limit(60);

      const latestByPeer: Record<string, ReturnType<typeof serializeDirectMessage>> = {};
      for (const m of recentMsgs) {
        const other =
          m.senderMembershipId.toString() === membershipId
            ? m.recipientMembershipId.toString()
            : m.senderMembershipId.toString();
        if (!latestByPeer[other]) {
          latestByPeer[other] = serializeDirectMessage(m);
        }
      }

      return NextResponse.json({ unreadByPeer, latestByPeer });
    }

    const pairKey = makePairKey(membershipId, peerId);
    const messages = await DirectMessageModel.find({ companyId, pairKey })
      .sort({ createdAt: -1 })
      .limit(80);

    // Mark incoming messages from this peer as read
    await DirectMessageModel.updateMany(
      {
        companyId,
        pairKey,
        recipientMembershipId: membershipId,
        readAt: null,
      },
      { $set: { readAt: new Date() } },
    );
    delete unreadByPeer[peerId];

    return NextResponse.json({
      peerId,
      messages: messages.reverse().map(serializeDirectMessage),
      unreadByPeer,
    });
  } catch (err) {
    console.error('[GET /api/dm]', err);
    return NextResponse.json({ error: 'Failed to load direct messages' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rl = await checkRateLimit({
      bucket: 'dm-send',
      identifier: claims.membershipId,
      limit: 60,
      windowSeconds: 60,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const parsed = sendDirectMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid message' },
        { status: 400 },
      );
    }

    const { companyId, membershipId, userId } = claims;
    const { recipientMembershipId, content } = parsed.data;
    if (recipientMembershipId === membershipId) {
      return NextResponse.json({ error: 'Cannot DM yourself' }, { status: 400 });
    }

    await connectDB();

    const [senderUser, recipientMembership] = await Promise.all([
      UserModel.findById(userId),
      MembershipModel.findOne({ _id: recipientMembershipId, companyId, statusState: 'ACTIVE' }),
    ]);

    if (!senderUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!recipientMembership) {
      return NextResponse.json({ error: 'Recipient not found in workspace' }, { status: 404 });
    }

    const pairKey = makePairKey(membershipId, recipientMembershipId);
    const saved = await DirectMessageModel.create({
      companyId,
      pairKey,
      senderMembershipId: membershipId,
      recipientMembershipId,
      senderName: senderUser.fullName,
      senderAvatarUrl: senderUser.avatarUrl ?? null,
      content,
    });

    const dto = serializeDirectMessage(saved);
    await publishCompanyEvent(companyId, {
      type: 'dm:message',
      targetMembershipIds: [membershipId, recipientMembershipId],
      payload: dto,
    });

    return NextResponse.json({ ok: true, message: dto }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/dm]', err);
    return NextResponse.json({ error: 'Failed to send direct message' }, { status: 500 });
  }
}
