import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { RoomMessageModel, RoomModel } from '@vo/db';
import { computeChatVisibleFrom } from '@vo/rbac';
import type { EmployeeStatus, PresenceStateDTO, RoomEnterResult } from '@vo/shared';
import { evaluateMemberRoomAccess } from '@/lib/accessEvaluator';
import { getAuthContext } from '@/lib/auth';
import { formatAudioRoomName, mintAudioRoomToken } from '@/lib/livekitServer';
import { publishCompanyEvent } from '@/lib/redisClient';
import {
  getPresence,
  getRoomOccupants,
  markKnockPassEntered,
  revokeKnockPass,
  upsertPresence,
} from '@/lib/realtimeState';
import { serializeRoom, serializeRoomMessage } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const enterSchema = z.object({ roomId: z.string().min(1) });

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json<RoomEnterResult>(
        { ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const body = await request.json();
    const parsed = enterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json<RoomEnterResult>(
        { ok: false, error: 'roomId is required' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id.toString();
    const membershipId = auth.membership._id.toString();
    const { roomId } = parsed.data;

    const evalResult = await evaluateMemberRoomAccess(companyId, membershipId, roomId);
    if (!evalResult) {
      return NextResponse.json<RoomEnterResult>(
        { ok: false, code: 'NOT_FOUND', error: 'Room not found' },
        { status: 404 },
      );
    }

    const { company, room, decision } = evalResult;
    if (!decision.allowedToEnter || !decision.entryMode) {
      return NextResponse.json<RoomEnterResult>(
        {
          ok: false,
          code: decision.denialReason === 'KNOCK_REQUIRED' ? 'KNOCK_REQUIRED' : 'FORBIDDEN',
          error:
            decision.denialReason === 'KNOCK_REQUIRED'
              ? 'You must knock and be accepted before entering this room.'
              : 'You do not have permission to enter this room.',
        },
        { status: 403 },
      );
    }

    const existingOccupants = (await getRoomOccupants(companyId, roomId)).filter(
      (o) => o.membershipId !== membershipId,
    );

    if (existingOccupants.length >= room.capacity) {
      return NextResponse.json<RoomEnterResult>(
        {
          ok: false,
          code: 'ROOM_FULL',
          error: `${room.name} is currently at full capacity (${room.capacity}).`,
        },
        { status: 409 },
      );
    }

    const current = await getPresence(companyId, membershipId);
    const previousRoomId = current?.roomId ?? null;
    let lastWorkRoomId = current?.lastWorkRoomId ?? null;

    if (previousRoomId && previousRoomId !== roomId) {
      const prevRoom = await RoomModel.findOne({ _id: previousRoomId, companyId: auth.company._id });
      if (prevRoom && prevRoom.type !== 'VERANDA' && prevRoom.type !== 'CANTEEN') {
        lastWorkRoomId = previousRoomId;
      }
      // Revoke single-session knock pass on previous room exit
      await revokeKnockPass(companyId, previousRoomId, membershipId);
    }

    if (decision.entryMode === 'KNOCK_GUEST') {
      await markKnockPassEntered(companyId, roomId, membershipId);
    }

    const now = new Date();
    const isBreakRoom = room.type === 'VERANDA' || room.type === 'CANTEEN';
    let nextStatus: EmployeeStatus =
      current && current.status !== 'OFFLINE' ? current.status : 'AVAILABLE';
    let nextManualStatus = current?.manualStatus ?? false;

    if (isBreakRoom) {
      nextStatus = 'ON_BREAK';
      nextManualStatus = false;
    } else if (!nextManualStatus && room.autoStatusOnEnter) {
      nextStatus = room.autoStatusOnEnter;
    } else if (nextStatus === 'ON_BREAK' && room.autoStatusOnEnter) {
      nextStatus = room.autoStatusOnEnter;
      nextManualStatus = false;
    }

    const autoMutedOnJoin =
      company.settings.defaultJoinMutedInLargeRooms &&
      existingOccupants.length + 1 >= company.settings.largeRoomThreshold;

    const updatedPresence: PresenceStateDTO = {
      membershipId,
      userId: auth.user._id.toString(),
      fullName: auth.user.fullName,
      avatarUrl: auth.user.avatarUrl ?? null,
      avatarConfig: auth.user.avatarConfig ?? null,
      jobTitle: auth.membership.jobTitle,
      roleName: auth.role.name,
      departmentName: auth.department?.name ?? null,
      online: true,
      roomId,
      seatId: previousRoomId === roomId ? (current?.seatId ?? null) : null,
      entryMode: decision.entryMode,
      joinedAt: now.toISOString(),
      lastWorkRoomId: isBreakRoom ? lastWorkRoomId : roomId,
      status: nextStatus,
      manualStatus: nextManualStatus,
      statusMessage: current?.statusMessage ?? '',
      isMuted: autoMutedOnJoin ? true : (current?.isMuted ?? false),
      isDeafened: current?.isDeafened ?? false,
      isSpeaking: false,
    };

    await upsertPresence(companyId, updatedPresence);

    // Load room-scoped MongoDB chat (enforcing knock-guest pre-join history privacy)
    const chatVisibleFrom = computeChatVisibleFrom({
      entryMode: decision.entryMode,
      joinedAt: now,
      hideHistoryForKnockGuests: room.chatConfig.hideHistoryForKnockGuests,
    });

    const msgQuery: Record<string, unknown> = { companyId: auth.company._id, roomId: room._id };
    if (chatVisibleFrom) {
      msgQuery.createdAt = { $gte: chatVisibleFrom };
    }

    const messageDocs = room.chatConfig.enabled
      ? await RoomMessageModel.find(msgQuery).sort({ createdAt: -1 }).limit(50)
      : [];

    const lkToken = await mintAudioRoomToken({
      companyId,
      roomId,
      membershipId,
      displayName: auth.user.fullName,
    });

    await publishCompanyEvent(companyId, {
      type: 'office:presence_delta',
      payload: { member: updatedPresence },
    });

    const occupants = await getRoomOccupants(companyId, roomId);

    return NextResponse.json<RoomEnterResult>({
      ok: true,
      room: {
        ...serializeRoom(room),
        effectiveAccess: decision.effectiveAccess,
        baseAccess: decision.baseAccess,
        canApproveKnocks: decision.canApproveKnocks,
      },
      entryMode: decision.entryMode,
      chatVisibleFrom: chatVisibleFrom ? chatVisibleFrom.toISOString() : null,
      occupants,
      messages: messageDocs.reverse().map(serializeRoomMessage),
      audio: {
        mode: lkToken ? 'livekit' : 'webrtc-mesh',
        livekitUrl: lkToken?.url ?? null,
        livekitToken: lkToken?.token ?? null,
        audioRoomName: formatAudioRoomName(companyId, roomId),
        autoMutedOnJoin,
        peerMembershipIds: existingOccupants.map((o) => o.membershipId),
      },
    });
  } catch (err) {
    console.error('[POST /api/realtime/rooms/enter]', err);
    return NextResponse.json<RoomEnterResult>(
      { ok: false, error: 'Failed to enter room' },
      { status: 500 },
    );
  }
}
