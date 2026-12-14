import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  CompanyModel,
  DepartmentModel,
  MembershipModel,
  RoleModel,
  RoomMessageModel,
  RoomModel,
  RoomPermissionModel,
  UserModel,
  connectDB,
} from '@vo/db';
import { canEnterFullRoom, computeChatVisibleFrom } from '@vo/rbac';
import {
  getDefaultSeatCountForRoomType,
  type EmployeeStatus,
  type PresenceStateDTO,
  type RoomEnterResult,
} from '@vo/shared';
import { resolveLoadedRoomAccess } from '@/lib/accessEvaluator';
import { syncAttendanceBreakState } from '@/lib/attendance';
import { resolveAuthClaims } from '@/lib/auth';
import { formatAudioRoomName, mintAudioRoomToken } from '@/lib/livekitServer';
import {
  getCompanyPresence,
  getPresence,
  hasValidKnockPass,
  markKnockPassEntered,
  upsertPresenceAndPublish,
} from '@/lib/realtimeState';
import { serializeRoom, serializeRoomMessage } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const enterSchema = z.object({ roomId: z.string().min(1) });

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) {
      return NextResponse.json<RoomEnterResult>(
        { ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const parsed = enterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json<RoomEnterResult>(
        { ok: false, error: 'roomId is required' },
        { status: 400 },
      );
    }

    const { userId, companyId, membershipId } = claims;
    const { roomId } = parsed.data;

    await connectDB();

    // Roundtrip 1: Fetch auth entities, room, RBAC rules, live occupancy, and knock pass in parallel
    const [user, company, membership, room, rules, companyPresence, hasPass] = await Promise.all([
      UserModel.findById(userId),
      CompanyModel.findById(companyId),
      MembershipModel.findOne({ _id: membershipId, companyId, userId }),
      RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
      RoomPermissionModel.find({ companyId, roomId }),
      getCompanyPresence(companyId),
      hasValidKnockPass(companyId, roomId, membershipId),
    ]);

    if (!user || !company || !membership || membership.statusState !== 'ACTIVE') {
      return NextResponse.json<RoomEnterResult>(
        { ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized' },
        { status: 401 },
      );
    }

    if (!room) {
      return NextResponse.json<RoomEnterResult>(
        { ok: false, code: 'NOT_FOUND', error: 'Room not found' },
        { status: 404 },
      );
    }

    const currentFromSnapshot = companyPresence.find((p) => p.membershipId === membershipId) ?? null;
    const existingOccupants = companyPresence.filter(
      (o) => o.online && o.roomId === roomId && o.membershipId !== membershipId,
    );

    const prevRoomIdHint = currentFromSnapshot?.roomId ?? null;

    // Roundtrip 2: Fetch role, department, optional fallback presence, and previous room in parallel
    const [role, department, fallbackPresence, prevRoomDoc] = await Promise.all([
      RoleModel.findOne({ _id: membership.roleId, companyId: company._id }),
      membership.departmentId
        ? DepartmentModel.findOne({ _id: membership.departmentId, companyId: company._id })
        : Promise.resolve(null),
      currentFromSnapshot ? Promise.resolve(null) : getPresence(companyId, membershipId),
      prevRoomIdHint && prevRoomIdHint !== roomId
        ? RoomModel.findOne({ _id: prevRoomIdHint, companyId: company._id })
        : Promise.resolve(null),
    ]);

    if (!role) {
      return NextResponse.json<RoomEnterResult>(
        { ok: false, code: 'UNAUTHORIZED', error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const decision = resolveLoadedRoomAccess({
      company,
      membership,
      role,
      room,
      rules,
      hasActiveKnockPass: hasPass,
    });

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

    const seatLimit = room.seatCount ?? getDefaultSeatCountForRoomType(room.type);
    const allowStandingOverride = canEnterFullRoom(role);
    const standingSafetyLimit = Math.max(room.capacity, seatLimit + 25);

    if (existingOccupants.length >= seatLimit && !allowStandingOverride) {
      return NextResponse.json<RoomEnterResult>(
        {
          ok: false,
          code: 'ROOM_FULL',
          error: `${room.name} is full (${existingOccupants.length}/${seatLimit} seats occupied). Only authorized roles (CEO, CTO, HR) can enter standing when seats are full.`,
        },
        { status: 409 },
      );
    }

    if (existingOccupants.length >= standingSafetyLimit) {
      return NextResponse.json<RoomEnterResult>(
        {
          ok: false,
          code: 'ROOM_FULL',
          error: `${room.name} has reached maximum standing capacity (${standingSafetyLimit}).`,
        },
        { status: 409 },
      );
    }

    const current = currentFromSnapshot ?? fallbackPresence;
    const previousRoomId = current?.roomId ?? null;
    let lastWorkRoomId = current?.lastWorkRoomId ?? null;

    if (previousRoomId && previousRoomId !== roomId) {
      const prevRoom =
        prevRoomDoc ??
        (previousRoomId !== prevRoomIdHint
          ? await RoomModel.findOne({ _id: previousRoomId, companyId: company._id })
          : null);
      if (prevRoom && prevRoom.type !== 'VERANDA' && prevRoom.type !== 'CANTEEN') {
        lastWorkRoomId = previousRoomId;
      }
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
      userId: user._id.toString(),
      fullName: user.fullName,
      avatarUrl: user.avatarUrl ?? null,
      avatarConfig: user.avatarConfig ?? null,
      jobTitle: membership.jobTitle,
      roleName: role.name,
      departmentName: department?.name ?? null,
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

    // Load room-scoped MongoDB chat (enforcing knock-guest pre-join history privacy)
    const chatVisibleFrom = computeChatVisibleFrom({
      entryMode: decision.entryMode,
      joinedAt: now,
      hideHistoryForKnockGuests: room.chatConfig.hideHistoryForKnockGuests,
    });

    const msgQuery: Record<string, unknown> = { companyId: company._id, roomId: room._id };
    if (chatVisibleFrom) {
      msgQuery.createdAt = { $gte: chatVisibleFrom };
    }

    // Roundtrip 3: Pipelined presence write+publish+pass revoke, auto-break sync, chat history fetch, and LiveKit token in parallel
    const [, , , messageDocs, lkToken] = await Promise.all([
      upsertPresenceAndPublish(companyId, updatedPresence, {
        revokeKnockPassRoomId:
          previousRoomId && previousRoomId !== roomId ? previousRoomId : null,
      }),
      syncAttendanceBreakState({
        companyId,
        membershipId,
        isBreak: isBreakRoom,
        reason:
          room.type === 'VERANDA'
            ? 'VERANDA'
            : room.type === 'CANTEEN'
              ? 'CANTEEN'
              : undefined,
        company,
        now,
      }),
      decision.entryMode === 'KNOCK_GUEST'
        ? markKnockPassEntered(companyId, roomId, membershipId)
        : Promise.resolve(),
      room.chatConfig.enabled
        ? RoomMessageModel.find(msgQuery).sort({ createdAt: -1 }).limit(50)
        : Promise.resolve([]),
      mintAudioRoomToken({
        companyId,
        roomId,
        membershipId,
        displayName: user.fullName,
        allowScreenShare:
          (company.settings.integrations?.allowScreenShare ?? true) && !isBreakRoom,
      }),
    ]);

    const occupants = [...existingOccupants, updatedPresence];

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
