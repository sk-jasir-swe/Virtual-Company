import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { RoomMessageModel, RoomModel, connectDB } from '@vo/db';
import { sendChatMessageSchema } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';
import { publishCompanyEvent } from '@/lib/redisClient';
import { getCompanyPresence } from '@/lib/realtimeState';
import { serializeRoomMessage } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const rl = await checkRateLimit({
      bucket: 'room-chat',
      identifier: claims.membershipId,
      limit: 40,
      windowSeconds: 60,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const parsed = sendChatMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Message must be between 1 and 2000 characters' },
        { status: 400 },
      );
    }

    const { companyId, membershipId } = claims;
    const { roomId, content, replyToMessageId } = parsed.data;

    await connectDB();

    // Roundtrip 1: Presence (which already holds senderSnapshot + room occupants), Room, and optional ReplyParent in parallel
    const [companyPresence, room, parent] = await Promise.all([
      getCompanyPresence(companyId),
      RoomModel.findOne({
        _id: roomId,
        companyId,
        isArchived: false,
      }),
      replyToMessageId
        ? RoomMessageModel.findOne({
            _id: replyToMessageId,
            companyId,
            roomId,
          })
        : Promise.resolve(null),
    ]);

    const current = companyPresence.find((p) => p.membershipId === membershipId);
    if (!current || current.roomId !== roomId) {
      return NextResponse.json(
        { ok: false, error: 'You must be inside the room to send chat messages' },
        { status: 403 },
      );
    }

    if (!room || !room.chatConfig.enabled) {
      return NextResponse.json({ ok: false, error: 'Chat is disabled in this room' }, { status: 403 });
    }

    const replyPreview = parent
      ? {
          senderName: parent.senderSnapshot.fullName,
          content: parent.deletedAt ? 'Message deleted' : parent.content.slice(0, 120),
        }
      : null;

    const retentionDays = room.chatConfig.retentionDays;
    const expiresAt =
      retentionDays && retentionDays > 0
        ? new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000)
        : null;

    const saved = await RoomMessageModel.create({
      companyId,
      roomId: room._id,
      senderMembershipId: membershipId,
      senderSnapshot: {
        fullName: current.fullName,
        avatarUrl: current.avatarUrl ?? null,
        roleName: current.roleName,
      },
      type: 'TEXT',
      content,
      replyToMessageId: replyToMessageId ?? null,
      replyPreview,
      expiresAt,
    });

    const dto = serializeRoomMessage(saved);
    const occupants = companyPresence.filter((o) => o.online && o.roomId === roomId);

    // Broadcast room chat ONLY to active occupants inside this room
    await publishCompanyEvent(companyId, {
      type: 'chat:message',
      targetMembershipIds: occupants.map((o) => o.membershipId),
      payload: dto,
    });

    return NextResponse.json({ ok: true, message: dto }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/realtime/chat]', err);
    return NextResponse.json({ ok: false, error: 'Failed to send message' }, { status: 500 });
  }
}

const deleteSchema = z.object({
  roomId: z.string().min(1),
  messageId: z.string().min(1),
});

export async function DELETE(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const rl = await checkRateLimit({
      bucket: 'room-chat',
      identifier: claims.membershipId,
      limit: 40,
      windowSeconds: 60,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const parsed = deleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid delete payload' }, { status: 400 });
    }

    const { companyId, membershipId } = claims;
    const { roomId, messageId } = parsed.data;

    await connectDB();

    const [companyPresence, msg] = await Promise.all([
      getCompanyPresence(companyId),
      RoomMessageModel.findOne({
        _id: messageId,
        companyId,
        roomId,
        senderMembershipId: membershipId,
      }),
    ]);

    const current = companyPresence.find((p) => p.membershipId === membershipId);
    if (!current || current.roomId !== roomId) {
      return NextResponse.json({ ok: false, error: 'Not inside room' }, { status: 403 });
    }

    if (!msg) return NextResponse.json({ ok: false, error: 'Message not found' }, { status: 404 });

    msg.deletedAt = new Date();
    msg.content = 'Message deleted';
    await msg.save();

    const dto = serializeRoomMessage(msg);
    const occupants = companyPresence.filter((o) => o.online && o.roomId === roomId);
    await publishCompanyEvent(companyId, {
      type: 'chat:updated',
      targetMembershipIds: occupants.map((o) => o.membershipId),
      payload: dto,
    });

    return NextResponse.json({ ok: true, message: dto });
  } catch {
    return NextResponse.json({ ok: false, error: 'Failed to delete message' }, { status: 500 });
  }
}
