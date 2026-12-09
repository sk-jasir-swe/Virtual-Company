import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { RoomMessageModel, RoomModel } from '@vo/db';
import { sendChatMessageSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { getPresence, getRoomOccupants } from '@/lib/realtimeState';
import { serializeRoomMessage } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const parsed = sendChatMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Message must be between 1 and 2000 characters' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id.toString();
    const membershipId = auth.membership._id.toString();
    const { roomId, content, replyToMessageId } = parsed.data;

    const current = await getPresence(companyId, membershipId);
    if (!current || current.roomId !== roomId) {
      return NextResponse.json(
        { ok: false, error: 'You must be inside the room to send chat messages' },
        { status: 403 },
      );
    }

    const room = await RoomModel.findOne({
      _id: roomId,
      companyId: auth.company._id,
      isArchived: false,
    });
    if (!room || !room.chatConfig.enabled) {
      return NextResponse.json({ ok: false, error: 'Chat is disabled in this room' }, { status: 403 });
    }

    let replyPreview: { senderName: string; content: string } | null = null;
    if (replyToMessageId) {
      const parent = await RoomMessageModel.findOne({
        _id: replyToMessageId,
        companyId: auth.company._id,
        roomId: room._id,
      });
      if (parent) {
        replyPreview = {
          senderName: parent.senderSnapshot.fullName,
          content: parent.deletedAt ? 'Message deleted' : parent.content.slice(0, 120),
        };
      }
    }

    const retentionDays = room.chatConfig.retentionDays;
    const expiresAt =
      retentionDays && retentionDays > 0
        ? new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000)
        : null;

    const saved = await RoomMessageModel.create({
      companyId: auth.company._id,
      roomId: room._id,
      senderMembershipId: auth.membership._id,
      senderSnapshot: {
        fullName: auth.user.fullName,
        avatarUrl: auth.user.avatarUrl ?? null,
        roleName: auth.role.name,
      },
      type: 'TEXT',
      content,
      replyToMessageId: replyToMessageId ?? null,
      replyPreview,
      expiresAt,
    });

    const dto = serializeRoomMessage(saved);
    const occupants = await getRoomOccupants(companyId, roomId);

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
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const parsed = deleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid delete payload' }, { status: 400 });
    }

    const companyId = auth.company._id.toString();
    const membershipId = auth.membership._id.toString();
    const { roomId, messageId } = parsed.data;

    const current = await getPresence(companyId, membershipId);
    if (!current || current.roomId !== roomId) {
      return NextResponse.json({ ok: false, error: 'Not inside room' }, { status: 403 });
    }

    const msg = await RoomMessageModel.findOne({
      _id: messageId,
      companyId: auth.company._id,
      roomId,
      senderMembershipId: auth.membership._id,
    });
    if (!msg) return NextResponse.json({ ok: false, error: 'Message not found' }, { status: 404 });

    msg.deletedAt = new Date();
    msg.content = 'Message deleted';
    await msg.save();

    const dto = serializeRoomMessage(msg);
    const occupants = await getRoomOccupants(companyId, roomId);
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
