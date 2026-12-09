import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server, type Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import { jwtVerify } from 'jose';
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
  type RoomMessageDoc,
} from '@vo/db';
import { computeChatVisibleFrom, resolveRoomAccess } from '@vo/rbac';
import {
  knockRequestSchema,
  sendChatMessageSchema,
  type ClientToServerEvents,
  type EmployeeStatus,
  type KnockRequestDTO,
  type PresenceStateDTO,
  type RoomDTO,
  type RoomMessageDTO,
  type ServerToClientEvents,
} from '@vo/shared';
import { config, isLiveKitConfigured } from './config.js';
import { evictFromAudioRoom, formatAudioRoomName, mintAudioRoomToken } from './livekit.js';
import { OfficeStateStore } from './stateStore.js';

interface SocketAuthData {
  userId: string;
  companyId: string;
  membershipId: string;
  fullName: string;
  avatarUrl: string | null;
  jobTitle: string;
  roleId: string;
  roleName: string;
  departmentName: string | null;
}

type OfficeSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketAuthData>;

const store = new OfficeStateStore();
let redisConnected = false;

function serializeMessage(doc: RoomMessageDoc): RoomMessageDTO {
  return {
    id: doc._id.toString(),
    companyId: doc.companyId.toString(),
    roomId: doc.roomId.toString(),
    senderMembershipId: doc.senderMembershipId.toString(),
    senderSnapshot: {
      fullName: doc.senderSnapshot.fullName,
      avatarUrl: doc.senderSnapshot.avatarUrl ?? null,
      roleName: doc.senderSnapshot.roleName,
    },
    type: doc.type,
    content: doc.deletedAt ? 'Message deleted' : doc.content,
    replyToMessageId: doc.replyToMessageId ? doc.replyToMessageId.toString() : null,
    replyPreview: doc.replyPreview ?? null,
    mentions: (doc.mentions ?? []).map((m) => m.toString()),
    reactions: (doc.reactions ?? []).map((r) => ({
      emoji: r.emoji,
      membershipIds: r.membershipIds.map((m) => m.toString()),
    })),
    editedAt: doc.editedAt ? doc.editedAt.toISOString() : null,
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

function officeChannel(companyId: string): string {
  return `company:${companyId}:office`;
}

function roomChannel(companyId: string, roomId: string): string {
  return `company:${companyId}:room:${roomId}`;
}

function memberChannel(membershipId: string): string {
  return `member:${membershipId}`;
}

async function verifySocketJwt(token: string): Promise<{
  userId: string;
  companyId: string;
  membershipId: string;
} | null> {
  try {
    const secret = new TextEncoder().encode(config.jwtAccessSecret);
    const { payload } = await jwtVerify(token, secret);
    if (
      typeof payload.userId !== 'string' ||
      typeof payload.companyId !== 'string' ||
      typeof payload.membershipId !== 'string'
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      companyId: payload.companyId,
      membershipId: payload.membershipId,
    };
  } catch {
    return null;
  }
}

async function evaluateMemberRoomAccess(companyId: string, membershipId: string, roomId: string) {
  const [company, membership, room, rules] = await Promise.all([
    CompanyModel.findById(companyId),
    MembershipModel.findOne({ _id: membershipId, companyId }),
    RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
    RoomPermissionModel.find({ companyId, roomId }),
  ]);

  if (!company || !membership || !room) {
    return null;
  }

  const role = await RoleModel.findOne({ _id: membership.roleId, companyId });
  if (!role) return null;

  const hasPass = store.hasValidKnockPass(companyId, roomId, membershipId);

  const decision = resolveRoomAccess({
    membership: {
      id: membership._id.toString(),
      companyId,
      roleId: role._id.toString(),
      statusState: membership.statusState,
      isSystemAdmin: role.isSystemAdmin,
      workspacePermissions: role.workspacePermissions,
    },
    room: {
      id: room._id.toString(),
      companyId,
      defaultAccess: room.defaultAccess,
      isArchived: room.isArchived,
      hideHistoryForKnockGuests: room.chatConfig.hideHistoryForKnockGuests,
    },
    rules: rules.map((r) => ({
      companyId: r.companyId.toString(),
      roomId: r.roomId.toString(),
      targetType: r.targetType,
      targetId: r.targetId.toString(),
      accessType: r.accessType,
      canApproveKnocks: r.canApproveKnocks,
    })),
    companySettings: {
      allowAdminBypassRestricted: company.settings.allowAdminBypassRestricted,
    },
    hasActiveKnockPass: hasPass,
  });

  return { company, membership, role, room, decision };
}

async function start() {
  await connectDB(config.mongoUri);
  console.log('[realtime] Connected to MongoDB');

  const app = Fastify({ logger: false });
  await app.register(cors, {
    origin: config.corsOrigin,
    credentials: true,
  });

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(app.server, {
    cors: {
      origin: config.corsOrigin,
      credentials: true,
    },
    pingInterval: 20000,
    pingTimeout: 25000,
  });

  // Optional Redis adapter for horizontal multi-node WebSocket scaling
  if (config.redisUrl) {
    try {
      const pubClient = new Redis(config.redisUrl, {
        maxRetriesPerRequest: 2,
        retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1000)),
        lazyConnect: true,
      });
      pubClient.on('error', () => {
        // Handled cleanly via fallback below
      });
      await pubClient.connect();
      const subClient = pubClient.duplicate();
      subClient.on('error', () => {});
      await subClient.connect();
      io.adapter(createAdapter(pubClient, subClient));
      redisConnected = true;
      console.log('[realtime] Socket.IO Redis Adapter connected');
    } catch {
      console.warn('[realtime] Redis unavailable — running with single-node in-memory adapter');
    }
  }

  // -------------------------------------------------------------------------
  // Socket Authentication Middleware (Tenant & Active Membership Verified)
  // -------------------------------------------------------------------------
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) {
        return next(new Error('UNAUTHORIZED'));
      }

      const claims = await verifySocketJwt(token);
      if (!claims) {
        return next(new Error('INVALID_TOKEN'));
      }

      const [user, membership] = await Promise.all([
        UserModel.findById(claims.userId),
        MembershipModel.findOne({
          _id: claims.membershipId,
          companyId: claims.companyId,
          userId: claims.userId,
          statusState: 'ACTIVE',
        }),
      ]);

      if (!user || !membership) {
        return next(new Error('MEMBERSHIP_INACTIVE'));
      }

      const [role, dept] = await Promise.all([
        RoleModel.findOne({ _id: membership.roleId, companyId: claims.companyId }),
        membership.departmentId
          ? DepartmentModel.findOne({ _id: membership.departmentId, companyId: claims.companyId })
          : Promise.resolve(null),
      ]);

      if (!role) return next(new Error('ROLE_MISSING'));

      socket.data = {
        userId: user._id.toString(),
        companyId: claims.companyId,
        membershipId: membership._id.toString(),
        fullName: user.fullName,
        avatarUrl: user.avatarUrl ?? null,
        jobTitle: membership.jobTitle,
        roleId: role._id.toString(),
        roleName: role.name,
        departmentName: dept?.name ?? null,
      };
      next();
    } catch {
      next(new Error('AUTH_ERROR'));
    }
  });

  // Helper to cleanly exit a member from their current room
  async function leaveCurrentRoom(socket: OfficeSocket) {
    const { companyId, membershipId } = socket.data;
    const current = store.getPresence(companyId, membershipId);
    if (!current || !current.roomId) return;

    const oldRoomId = current.roomId;
    await socket.leave(roomChannel(companyId, oldRoomId));

    // Revoke single-session knock pass immediately upon exiting room
    store.revokeKnockPass(companyId, oldRoomId, membershipId);

    // Notify WebRTC mesh peers in old room
    socket.to(roomChannel(companyId, oldRoomId)).emit('webrtc:peer_left', {
      roomId: oldRoomId,
      membershipId,
    });

    const updated: PresenceStateDTO = {
      ...current,
      roomId: null,
      entryMode: null,
      joinedAt: null,
      isSpeaking: false,
      status: current.manualStatus ? current.status : 'AVAILABLE',
    };
    store.upsertPresence(companyId, updated);
    io.to(officeChannel(companyId)).emit('office:presence_delta', { member: updated });
  }

  // -------------------------------------------------------------------------
  // Socket Connection Lifecycle
  // -------------------------------------------------------------------------
  io.on('connection', async (socket: OfficeSocket) => {
    const {
      companyId,
      membershipId,
      userId,
      fullName,
      avatarUrl,
      jobTitle,
      roleName,
      departmentName,
    } = socket.data;

    store.registerSocket(membershipId, socket.id);
    await socket.join(officeChannel(companyId));
    await socket.join(memberChannel(membershipId));

    const existing = store.getPresence(companyId, membershipId);
    const presence: PresenceStateDTO = existing
      ? {
          ...existing,
          fullName,
          avatarUrl,
          jobTitle,
          roleName,
          departmentName,
          online: true,
          status: existing.status === 'OFFLINE' ? 'AVAILABLE' : existing.status,
        }
      : {
          membershipId,
          userId,
          fullName,
          avatarUrl,
          jobTitle,
          roleName,
          departmentName,
          online: true,
          roomId: null,
          entryMode: null,
          joinedAt: null,
          lastWorkRoomId: null,
          status: 'AVAILABLE',
          manualStatus: false,
          statusMessage: '',
          isMuted: false,
          isDeafened: false,
          isSpeaking: false,
        };

    // Re-join socket room channel if reconnected within grace period
    if (presence.roomId) {
      await socket.join(roomChannel(companyId, presence.roomId));
    }

    store.upsertPresence(companyId, presence);

    const pendingKnocks = presence.roomId
      ? store.getPendingKnocksForRoom(companyId, presence.roomId)
      : [];

    socket.emit('office:snapshot', {
      presence: store.getCompanyPresence(companyId),
      pendingKnocks,
      audioMode: isLiveKitConfigured() ? 'livekit' : 'webrtc-mesh',
    });

    io.to(officeChannel(companyId)).emit('office:presence_delta', { member: presence });

    // --- Heartbeat ---
    socket.on('office:heartbeat', () => {
      // Presence kept alive while socket connected
    });

    // --- Enter Room (RBAC Enforced + Audio Token Vending + Mongo Room Chat Load) ---
    socket.on('room:enter', async ({ roomId }, callback) => {
      try {
        const evalResult = await evaluateMemberRoomAccess(companyId, membershipId, roomId);
        if (!evalResult) {
          return callback({ ok: false, code: 'NOT_FOUND', error: 'Room not found' });
        }

        const { company, room, decision } = evalResult;
        if (!decision.allowedToEnter || !decision.entryMode) {
          return callback({
            ok: false,
            code: decision.denialReason === 'KNOCK_REQUIRED' ? 'KNOCK_REQUIRED' : 'FORBIDDEN',
            error:
              decision.denialReason === 'KNOCK_REQUIRED'
                ? 'You must knock and be accepted before entering this room.'
                : 'You do not have permission to enter this room.',
          });
        }

        const existingOccupants = store
          .getRoomOccupants(companyId, roomId)
          .filter((o) => o.membershipId !== membershipId);

        if (existingOccupants.length >= room.capacity) {
          return callback({
            ok: false,
            code: 'ROOM_FULL',
            error: `${room.name} is currently at full capacity (${room.capacity}).`,
          });
        }

        const beforeLeave = store.getPresence(companyId, membershipId);
        const previousRoomId = beforeLeave?.roomId ?? null;

        // Track last non-break work room so employees can 1-click return after Veranda/Canteen
        let lastWorkRoomId = beforeLeave?.lastWorkRoomId ?? null;
        if (previousRoomId && previousRoomId !== roomId) {
          const prevRoom = await RoomModel.findOne({ _id: previousRoomId, companyId });
          if (prevRoom && prevRoom.type !== 'VERANDA' && prevRoom.type !== 'CANTEEN') {
            lastWorkRoomId = previousRoomId;
          }
          await leaveCurrentRoom(socket);
        }

        // Mark single-session knock pass as active
        if (decision.entryMode === 'KNOCK_GUEST') {
          store.markKnockPassEntered(companyId, roomId, membershipId);
        }

        await socket.join(roomChannel(companyId, roomId));

        const now = new Date();
        const current = store.getPresence(companyId, membershipId) ?? presence;

        const isBreakRoom = room.type === 'VERANDA' || room.type === 'CANTEEN';
        let nextStatus: EmployeeStatus = current.status;
        let nextManualStatus = current.manualStatus;

        if (isBreakRoom) {
          nextStatus = 'ON_BREAK';
          nextManualStatus = false;
        } else if (!current.manualStatus && room.autoStatusOnEnter) {
          nextStatus = room.autoStatusOnEnter;
        } else if (current.status === 'ON_BREAK' && room.autoStatusOnEnter) {
          nextStatus = room.autoStatusOnEnter;
          nextManualStatus = false;
        }

        const autoMutedOnJoin =
          company.settings.defaultJoinMutedInLargeRooms &&
          existingOccupants.length + 1 >= company.settings.largeRoomThreshold;

        const updatedPresence: PresenceStateDTO = {
          ...current,
          online: true,
          roomId,
          entryMode: decision.entryMode,
          joinedAt: now.toISOString(),
          lastWorkRoomId: isBreakRoom ? lastWorkRoomId : roomId,
          status: nextStatus,
          manualStatus: nextManualStatus,
          isMuted: autoMutedOnJoin ? true : current.isMuted,
          isSpeaking: false,
        };

        store.upsertPresence(companyId, updatedPresence);

        // Compute MongoDB chat visibility (hides pre-join cabin chat from temporary knock guests)
        const chatVisibleFrom = computeChatVisibleFrom({
          entryMode: decision.entryMode,
          joinedAt: now,
          hideHistoryForKnockGuests: room.chatConfig.hideHistoryForKnockGuests,
        });

        const msgQuery: Record<string, unknown> = { companyId, roomId: room._id };
        if (chatVisibleFrom) {
          msgQuery.createdAt = { $gte: chatVisibleFrom };
        }

        const messageDocs = room.chatConfig.enabled
          ? await RoomMessageModel.find(msgQuery).sort({ createdAt: -1 }).limit(50)
          : [];

        // Mint strictly audio-only LiveKit token if configured, else WebRTC mesh signaling
        const lkToken = await mintAudioRoomToken({
          companyId,
          roomId,
          membershipId,
          displayName: fullName,
        });

        // Notify existing peers in room for WebRTC mesh audio fallback
        socket.to(roomChannel(companyId, roomId)).emit('webrtc:peer_joined', {
          roomId,
          membershipId,
        });

        // Broadcast updated floor-plan presence to entire company
        io.to(officeChannel(companyId)).emit('office:presence_delta', { member: updatedPresence });

        const roomDto: RoomDTO = {
          id: room._id.toString(),
          companyId,
          name: room.name,
          slug: room.slug,
          type: room.type,
          zone: room.zone,
          departmentId: room.departmentId ? room.departmentId.toString() : null,
          description: room.description ?? '',
          capacity: room.capacity,
          defaultAccess: room.defaultAccess,
          autoStatusOnEnter: room.autoStatusOnEnter ?? null,
          chatConfig: {
            enabled: room.chatConfig.enabled,
            retentionDays: room.chatConfig.retentionDays ?? null,
            hideHistoryForKnockGuests: room.chatConfig.hideHistoryForKnockGuests,
          },
          layout: { ...room.layout },
          isArchived: room.isArchived,
          effectiveAccess: decision.effectiveAccess,
          baseAccess: decision.baseAccess,
          canApproveKnocks: decision.canApproveKnocks,
        };

        return callback({
          ok: true,
          room: roomDto,
          entryMode: decision.entryMode,
          chatVisibleFrom: chatVisibleFrom ? chatVisibleFrom.toISOString() : null,
          occupants: store.getRoomOccupants(companyId, roomId),
          messages: messageDocs.reverse().map(serializeMessage),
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
        console.error('[socket room:enter]', err);
        return callback({ ok: false, error: 'Failed to enter room' });
      }
    });

    // --- Leave Current Room ---
    socket.on('room:leave', async (callback) => {
      await leaveCurrentRoom(socket);
      callback?.({ ok: true });
    });

    // --- Real-Time Knock Request ---
    socket.on('room:knock', async (rawPayload, callback) => {
      try {
        const parsed = knockRequestSchema.safeParse(rawPayload);
        if (!parsed.success) {
          return callback({ ok: false, error: 'Invalid knock request' });
        }

        const { roomId, note } = parsed.data;
        const evalResult = await evaluateMemberRoomAccess(companyId, membershipId, roomId);
        if (!evalResult) {
          return callback({ ok: false, error: 'Room not found' });
        }

        const { company, room, decision } = evalResult;
        if (decision.allowedToEnter) {
          return callback({ ok: true, status: 'DIRECT_ALLOWED' });
        }
        if (!decision.allowedToKnock) {
          return callback({
            ok: false,
            status: 'RESTRICTED',
            error: 'This room is restricted and does not accept knocks.',
          });
        }

        const cooldown = store.getCooldownRemainingSeconds(companyId, roomId, membershipId);
        if (cooldown > 0) {
          return callback({
            ok: false,
            status: 'COOLDOWN',
            retryAfterSeconds: cooldown,
            error: `Please wait ${cooldown}s before knocking again.`,
          });
        }

        // Find authorized approvers currently inside the room who are not BUSY/DND
        const occupants = store.getRoomOccupants(companyId, roomId);
        const approverIds: string[] = [];

        for (const occ of occupants) {
          if (occ.status === 'BUSY') continue;
          const occEval = await evaluateMemberRoomAccess(companyId, occ.membershipId, roomId);
          if (occEval?.decision.canApproveKnocks) {
            approverIds.push(occ.membershipId);
          }
        }

        if (approverIds.length === 0) {
          const allBusy = occupants.length > 0;
          return callback({
            ok: false,
            status: 'UNAVAILABLE',
            error: allBusy
              ? `Occupants inside ${room.name} are currently set to Do Not Disturb.`
              : `No authorized occupant is currently inside ${room.name} to accept your knock.`,
          });
        }

        const timeoutSeconds = company.settings.knockTimeoutSeconds || 45;
        const now = Date.now();
        const knock: KnockRequestDTO = {
          knockId: randomUUID(),
          companyId,
          roomId,
          roomName: room.name,
          knockerMembershipId: membershipId,
          knockerName: fullName,
          knockerAvatarUrl: avatarUrl,
          knockerRoleName: roleName,
          knockerJobTitle: jobTitle,
          note: note ?? '',
          createdAt: new Date(now).toISOString(),
          expiresAt: new Date(now + timeoutSeconds * 1000).toISOString(),
        };

        const { created, existing: existingKnock } = store.createPendingKnock(
          knock,
          timeoutSeconds,
          (expired) => {
            io.to(memberChannel(expired.knockerMembershipId)).emit('knock:expired', {
              knockId: expired.knockId,
              roomId: expired.roomId,
              roomName: expired.roomName,
            });
            io.to(roomChannel(companyId, expired.roomId)).emit('knock:resolved', {
              knockId: expired.knockId,
              roomId: expired.roomId,
              decision: 'EXPIRED',
            });
          },
        );

        if (!created && existingKnock) {
          return callback({ ok: true, status: 'PENDING', knock: existingKnock });
        }

        // Send knock alert exclusively to authorized approvers inside the room
        for (const approverId of approverIds) {
          io.to(memberChannel(approverId)).emit('knock:incoming', knock);
        }

        return callback({ ok: true, status: 'PENDING', knock });
      } catch (err) {
        console.error('[socket room:knock]', err);
        return callback({ ok: false, error: 'Failed to send knock request' });
      }
    });

    // --- Cancel Pending Knock ---
    socket.on('room:knock:cancel', ({ knockId }, callback) => {
      const consumed = store.consumeKnock(knockId);
      if (consumed && consumed.knockerMembershipId === membershipId) {
        io.to(roomChannel(companyId, consumed.roomId)).emit('knock:resolved', {
          knockId: consumed.knockId,
          roomId: consumed.roomId,
          decision: 'CANCELLED',
        });
      }
      callback?.({ ok: true });
    });

    // --- Respond to Incoming Knock (Accept / Reject — Atomic) ---
    socket.on('room:knock:respond', async ({ knockId, roomId, decision, reason }, callback) => {
      try {
        const responderPresence = store.getPresence(companyId, membershipId);
        if (!responderPresence || responderPresence.roomId !== roomId) {
          return callback({ ok: false, error: 'You must be inside the room to respond' });
        }

        const evalResult = await evaluateMemberRoomAccess(companyId, membershipId, roomId);
        if (!evalResult || !evalResult.decision.canApproveKnocks) {
          return callback({ ok: false, error: 'You are not authorized to approve knocks in this room' });
        }

        const knock = store.consumeKnock(knockId);
        if (!knock || knock.companyId !== companyId || knock.roomId !== roomId) {
          return callback({ ok: false, error: 'Knock request already handled or expired' });
        }

        // Dismiss notification for all occupants in the room
        io.to(roomChannel(companyId, roomId)).emit('knock:resolved', {
          knockId: knock.knockId,
          roomId,
          decision,
          resolvedByName: fullName,
          reason,
        });

        if (decision === 'ACCEPT') {
          const entryWindowSeconds = 45;
          store.grantKnockPass({
            companyId,
            roomId,
            membershipId: knock.knockerMembershipId,
            approvedByName: fullName,
            entryWindowSeconds,
          });

          io.to(memberChannel(knock.knockerMembershipId)).emit('knock:accepted', {
            knockId: knock.knockId,
            roomId,
            roomName: knock.roomName,
            approvedByName: fullName,
            expiresInSeconds: entryWindowSeconds,
          });
        } else {
          const cooldownSeconds = evalResult.company.settings.knockRejectCooldownSeconds || 30;
          store.setKnockCooldown(companyId, roomId, knock.knockerMembershipId, cooldownSeconds);

          io.to(memberChannel(knock.knockerMembershipId)).emit('knock:rejected', {
            knockId: knock.knockId,
            roomId,
            roomName: knock.roomName,
            reason,
            cooldownSeconds,
          });
        }

        return callback({ ok: true });
      } catch (err) {
        console.error('[socket room:knock:respond]', err);
        return callback({ ok: false, error: 'Failed to process knock response' });
      }
    });

    // --- Real-Time Presence & Audio Indicator Updates ---
    socket.on('presence:update', (patch) => {
      const current = store.getPresence(companyId, membershipId);
      if (!current) return;

      const updated: PresenceStateDTO = {
        ...current,
        status: patch.status ?? current.status,
        manualStatus: patch.manualStatus ?? current.manualStatus,
        statusMessage:
          patch.statusMessage !== undefined
            ? patch.statusMessage.slice(0, 100)
            : current.statusMessage,
        isMuted: patch.isMuted ?? current.isMuted,
        isDeafened: patch.isDeafened ?? current.isDeafened,
        isSpeaking: patch.isMuted ? false : (patch.isSpeaking ?? current.isSpeaking),
      };

      store.upsertPresence(companyId, updated);
      io.to(officeChannel(companyId)).emit('office:presence_delta', { member: updated });
    });

    // --- Room-Scoped Live Chat (Persisted in MongoDB) ---
    socket.on('chat:send', async (rawPayload, callback) => {
      try {
        const parsed = sendChatMessageSchema.safeParse(rawPayload);
        if (!parsed.success) {
          return callback({ ok: false, error: 'Message must be between 1 and 2000 characters' });
        }

        const { roomId, content, replyToMessageId } = parsed.data;
        const current = store.getPresence(companyId, membershipId);
        if (!current || current.roomId !== roomId) {
          return callback({ ok: false, error: 'You must be inside the room to send chat messages' });
        }

        const room = await RoomModel.findOne({ _id: roomId, companyId, isArchived: false });
        if (!room || !room.chatConfig.enabled) {
          return callback({ ok: false, error: 'Chat is disabled for this room' });
        }

        let replyPreview: { senderName: string; content: string } | null = null;
        if (replyToMessageId) {
          const parent = await RoomMessageModel.findOne({
            _id: replyToMessageId,
            companyId,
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
          companyId,
          roomId: room._id,
          senderMembershipId: membershipId,
          senderSnapshot: {
            fullName,
            avatarUrl,
            roleName,
          },
          type: 'TEXT',
          content,
          replyToMessageId: replyToMessageId ?? null,
          replyPreview,
          expiresAt,
        });

        const dto = serializeMessage(saved);
        io.to(roomChannel(companyId, roomId)).emit('chat:message', dto);
        return callback({ ok: true, message: dto });
      } catch (err) {
        console.error('[socket chat:send]', err);
        return callback({ ok: false, error: 'Unable to send message' });
      }
    });

    // --- Room Chat Reactions ---
    socket.on('chat:react', async ({ roomId, messageId, emoji }, callback) => {
      try {
        const current = store.getPresence(companyId, membershipId);
        if (!current || current.roomId !== roomId) {
          return callback?.({ ok: false, error: 'Not inside room' });
        }

        const msg = await RoomMessageModel.findOne({
          _id: messageId,
          companyId,
          roomId,
        });
        if (!msg || msg.deletedAt) {
          return callback?.({ ok: false, error: 'Message not found' });
        }

        const existing = msg.reactions.find((r) => r.emoji === emoji);
        if (existing) {
          const idx = existing.membershipIds.findIndex((id) => id.toString() === membershipId);
          if (idx >= 0) {
            existing.membershipIds.splice(idx, 1);
            if (existing.membershipIds.length === 0) {
              msg.reactions = msg.reactions.filter((r) => r.emoji !== emoji);
            }
          } else {
            existing.membershipIds.push(msg.senderMembershipId.constructor(membershipId) as never);
          }
        } else {
          msg.reactions.push({ emoji: emoji.slice(0, 8), membershipIds: [membershipId as never] });
        }

        await msg.save();
        io.to(roomChannel(companyId, roomId)).emit('chat:updated', serializeMessage(msg));
        callback?.({ ok: true });
      } catch {
        callback?.({ ok: false, error: 'Failed to react' });
      }
    });

    // --- Soft Delete Own Chat Message ---
    socket.on('chat:delete', async ({ roomId, messageId }, callback) => {
      try {
        const current = store.getPresence(companyId, membershipId);
        if (!current || current.roomId !== roomId) {
          return callback?.({ ok: false, error: 'Not inside room' });
        }

        const msg = await RoomMessageModel.findOne({
          _id: messageId,
          companyId,
          roomId,
          senderMembershipId: membershipId,
        });
        if (!msg) return callback?.({ ok: false, error: 'Message not found' });

        msg.deletedAt = new Date();
        msg.content = 'Message deleted';
        await msg.save();
        io.to(roomChannel(companyId, roomId)).emit('chat:updated', serializeMessage(msg));
        callback?.({ ok: true });
      } catch {
        callback?.({ ok: false, error: 'Failed to delete message' });
      }
    });

    // --- Direct WebRTC Audio Signaling Fallback (Strictly Room-Isolated) ---
    socket.on('webrtc:signal', ({ roomId, targetMembershipId, signalType, data }) => {
      const sender = store.getPresence(companyId, membershipId);
      const target = store.getPresence(companyId, targetMembershipId);
      if (!sender || !target) return;
      // Enforce strict same-room & same-company audio isolation
      if (sender.roomId !== roomId || target.roomId !== roomId) return;

      io.to(memberChannel(targetMembershipId)).emit('webrtc:signal', {
        roomId,
        fromMembershipId: membershipId,
        signalType,
        data,
      });
    });

    // --- Disconnect with 15s Grace Period ---
    socket.on('disconnect', () => {
      const remaining = store.unregisterSocket(membershipId, socket.id);
      if (remaining > 0) return;

      store.scheduleDisconnectGrace(membershipId, 15_000, () => {
        const cur = store.getPresence(companyId, membershipId);
        if (!cur) return;

        if (cur.roomId) {
          store.revokeKnockPass(companyId, cur.roomId, membershipId);
          io.to(roomChannel(companyId, cur.roomId)).emit('webrtc:peer_left', {
            roomId: cur.roomId,
            membershipId,
          });
        }

        const offline: PresenceStateDTO = {
          ...cur,
          online: false,
          roomId: null,
          entryMode: null,
          joinedAt: null,
          isSpeaking: false,
          status: 'OFFLINE',
        };
        store.upsertPresence(companyId, offline);
        io.to(officeChannel(companyId)).emit('office:presence_delta', { member: offline });
      });
    });
  });

  // -------------------------------------------------------------------------
  // Internal HTTP Hooks (Admin Sync & Instant Revocation) + Health Check
  // -------------------------------------------------------------------------
  app.get('/health', async () => ({
    status: 'ok',
    audioMode: isLiveKitConfigured() ? 'livekit' : 'webrtc-mesh',
    redisAdapter: redisConnected,
    uptimeSeconds: Math.floor(process.uptime()),
  }));

  function checkInternalAuth(headers: Record<string, unknown>): boolean {
    return headers['x-internal-secret'] === config.internalWebhookSecret;
  }

  app.post<{ Body: { companyId: string } }>('/internal/rooms-updated', async (req, reply) => {
    if (!checkInternalAuth(req.headers)) return reply.code(401).send({ error: 'Unauthorized' });
    io.to(officeChannel(req.body.companyId)).emit('office:rooms_updated');
    return { ok: true };
  });

  app.post<{ Body: { companyId: string; roomId?: string } }>(
    '/internal/permissions-updated',
    async (req, reply) => {
      if (!checkInternalAuth(req.headers)) return reply.code(401).send({ error: 'Unauthorized' });
      const { companyId, roomId } = req.body;

      io.to(officeChannel(companyId)).emit('office:rooms_updated');

      // Enforce permission downgrades immediately on active room occupants
      const members = store.getCompanyPresence(companyId).filter((p) => p.online && p.roomId);
      for (const member of members) {
        if (roomId && member.roomId !== roomId) continue;
        if (!member.roomId) continue;

        const evalRes = await evaluateMemberRoomAccess(companyId, member.membershipId, member.roomId);
        if (!evalRes || !evalRes.decision.allowedToEnter) {
          const evictedRoomId = member.roomId;
          await evictFromAudioRoom({
            companyId,
            roomId: evictedRoomId,
            membershipId: member.membershipId,
          });
          store.revokeKnockPass(companyId, evictedRoomId, member.membershipId);
          const updated: PresenceStateDTO = {
            ...member,
            roomId: null,
            entryMode: null,
            joinedAt: null,
            isSpeaking: false,
          };
          store.upsertPresence(companyId, updated);
          io.to(memberChannel(member.membershipId)).emit('room:force_exit', {
            roomId: evictedRoomId,
            reason: 'Room access permissions were updated by an administrator.',
          });
          io.to(officeChannel(companyId)).emit('office:presence_delta', { member: updated });
        }
      }

      return { ok: true };
    },
  );

  app.post<{ Body: { companyId: string; membershipId: string; reason?: string } }>(
    '/internal/revoke-member',
    async (req, reply) => {
      if (!checkInternalAuth(req.headers)) return reply.code(401).send({ error: 'Unauthorized' });
      const { companyId, membershipId, reason } = req.body;

      const cur = store.getPresence(companyId, membershipId);
      if (cur?.roomId) {
        await evictFromAudioRoom({ companyId, roomId: cur.roomId, membershipId });
        store.revokeKnockPass(companyId, cur.roomId, membershipId);
        io.to(memberChannel(membershipId)).emit('room:force_exit', {
          roomId: cur.roomId,
          reason: reason ?? 'Workspace access revoked.',
        });
      }

      if (cur) {
        const offline: PresenceStateDTO = {
          ...cur,
          online: false,
          roomId: null,
          entryMode: null,
          status: 'OFFLINE',
          isSpeaking: false,
        };
        store.upsertPresence(companyId, offline);
        io.to(officeChannel(companyId)).emit('office:presence_delta', { member: offline });
      }

      io.in(memberChannel(membershipId)).disconnectSockets(true);
      return { ok: true };
    },
  );

  await app.listen({ port: config.port, host: '0.0.0.0' });
  console.log(
    `[realtime] Virtual Office Realtime Gateway listening on http://localhost:${config.port} (audio: ${
      isLiveKitConfigured() ? 'LiveKit SFU' : 'WebRTC Mesh Fallback'
    })`,
  );
}

start().catch((err) => {
  console.error('[realtime] Fatal startup error:', err);
  process.exit(1);
});
