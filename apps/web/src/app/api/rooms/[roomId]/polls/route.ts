import crypto from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { RoomModel, RoomPollModel, type RoomPollDoc } from '@vo/db';
import { createRoomPollSchema, updateRoomPollSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeRoomPoll } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { roomId } = await context.params;
    const polls = await RoomPollModel.find({ companyId: auth.company._id, roomId })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    return NextResponse.json({
      polls: polls.map((p) => serializeRoomPoll(p as unknown as RoomPollDoc)),
    });
  } catch (err) {
    console.error('[GET /api/rooms/[roomId]/polls]', err);
    return NextResponse.json({ error: 'Failed to load polls' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { roomId } = await context.params;
    const companyId = auth.company._id;

    const roomExists = await RoomModel.exists({ _id: roomId, companyId, isArchived: false });
    if (!roomExists) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const body = await request.json();
    const parsed = createRoomPollSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid poll payload' },
        { status: 400 },
      );
    }

    const poll = await RoomPollModel.create({
      companyId,
      roomId,
      question: parsed.data.question,
      options: parsed.data.options.map((label) => ({
        id: `opt-${crypto.randomBytes(4).toString('hex')}`,
        label,
        voterMembershipIds: [],
      })),
      allowMultiple: parsed.data.allowMultiple,
      closed: false,
      createdByMembershipId: auth.membership._id,
      createdByName: auth.user.fullName,
    });

    const serialized = serializeRoomPoll(poll);
    const companyIdStr = companyId.toString();

    after(async () => {
      await publishCompanyEvent(companyIdStr, {
        type: 'room:poll_updated',
        payload: { roomId, poll: serialized },
      });
    });

    return NextResponse.json({ poll: serialized }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/rooms/[roomId]/polls]', err);
    return NextResponse.json({ error: 'Failed to create poll' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { roomId } = await context.params;
    const companyId = auth.company._id;
    const body = await request.json();
    const parsed = updateRoomPollSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid poll update' }, { status: 400 });
    }

    const poll = await RoomPollModel.findOne({ _id: parsed.data.pollId, companyId, roomId });
    if (!poll) return NextResponse.json({ error: 'Poll not found' }, { status: 404 });

    const selfId = auth.membership._id.toString();

    if (typeof parsed.data.closed === 'boolean') {
      const canClose =
        poll.createdByMembershipId.toString() === selfId || auth.role.isSystemAdmin;
      if (!canClose) {
        return NextResponse.json({ error: 'Only poll creator or admin can close poll' }, { status: 403 });
      }
      poll.closed = parsed.data.closed;
    }

    if (parsed.data.optionId && !poll.closed) {
      const targetOpt = poll.options.find((o) => o.id === parsed.data.optionId);
      if (!targetOpt) {
        return NextResponse.json({ error: 'Option not found' }, { status: 404 });
      }
      const alreadyVoted = targetOpt.voterMembershipIds.includes(selfId);

      if (!poll.allowMultiple) {
        for (const opt of poll.options) {
          opt.voterMembershipIds = opt.voterMembershipIds.filter((id) => id !== selfId);
        }
        if (!alreadyVoted) {
          targetOpt.voterMembershipIds.push(selfId);
        }
      } else if (alreadyVoted) {
        targetOpt.voterMembershipIds = targetOpt.voterMembershipIds.filter((id) => id !== selfId);
      } else {
        targetOpt.voterMembershipIds.push(selfId);
      }
    }

    await poll.save();
    const serialized = serializeRoomPoll(poll);
    const companyIdStr = companyId.toString();

    after(async () => {
      await publishCompanyEvent(companyIdStr, {
        type: 'room:poll_updated',
        payload: { roomId, poll: serialized },
      });
    });

    return NextResponse.json({ poll: serialized });
  } catch (err) {
    console.error('[PATCH /api/rooms/[roomId]/polls]', err);
    return NextResponse.json({ error: 'Failed to update poll' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { roomId } = await context.params;
    const pollId = request.nextUrl.searchParams.get('pollId');
    if (!pollId) return NextResponse.json({ error: 'pollId required' }, { status: 400 });

    const companyId = auth.company._id;
    const poll = await RoomPollModel.findOne({ _id: pollId, companyId, roomId });
    if (!poll) return NextResponse.json({ error: 'Poll not found' }, { status: 404 });

    const canDelete =
      poll.createdByMembershipId.toString() === auth.membership._id.toString() ||
      auth.role.isSystemAdmin;
    if (!canDelete) {
      return NextResponse.json({ error: 'Not allowed to delete this poll' }, { status: 403 });
    }

    await RoomPollModel.deleteOne({ _id: poll._id, companyId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/rooms/[roomId]/polls]', err);
    return NextResponse.json({ error: 'Failed to delete poll' }, { status: 500 });
  }
}
