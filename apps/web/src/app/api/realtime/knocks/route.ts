import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  CompanyModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
  UserModel,
  connectDB,
} from '@vo/db';
import { canEnterFullRoom } from '@vo/rbac';
import {
  getDefaultSeatCountForRoomType,
  knockRequestSchema,
  type KnockActionResult,
  type KnockRequestDTO,
} from '@vo/shared';
import { resolveLoadedRoomAccess } from '@/lib/accessEvaluator';
import { resolveAuthClaims } from '@/lib/auth';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';
import { publishCompanyEvent } from '@/lib/redisClient';
import {
  createPendingKnock,
  getKnockCooldownRemaining,
  getRoomOccupants,
  hasValidKnockPass,
} from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) {
      return NextResponse.json<KnockActionResult>({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await checkRateLimit({
      bucket: 'room-knock',
      identifier: claims.membershipId,
      limit: 15,
      windowSeconds: 60,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const parsed = knockRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json<KnockActionResult>({ ok: false, error: 'Invalid knock request' }, { status: 400 });
    }

    const { userId, companyId, membershipId } = claims;
    const { roomId, note } = parsed.data;

    await connectDB();

    // Roundtrip 1: Fetch auth entities, room, RBAC rules, cooldown, occupants, and pass in parallel
    const [user, company, membership, room, rules, cooldown, occupants, hasPass] = await Promise.all([
      UserModel.findById(userId),
      CompanyModel.findById(companyId),
      MembershipModel.findOne({ _id: membershipId, companyId, userId }),
      RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
      RoomPermissionModel.find({ companyId, roomId }),
      getKnockCooldownRemaining(companyId, roomId, membershipId),
      getRoomOccupants(companyId, roomId),
      hasValidKnockPass(companyId, roomId, membershipId),
    ]);

    if (!user || !company || !membership || membership.statusState !== 'ACTIVE') {
      return NextResponse.json<KnockActionResult>({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (!room) {
      return NextResponse.json<KnockActionResult>({ ok: false, error: 'Room not found' }, { status: 404 });
    }

    const eligibleOccupants = occupants.filter((o) => o.status !== 'BUSY');
    const occMemberIds = eligibleOccupants.map((o) => o.membershipId);

    // Roundtrip 2: Fetch knocker role + all eligible occupant memberships in parallel (no N+1 loop!)
    const [knockerRole, occMemberships] = await Promise.all([
      RoleModel.findOne({ _id: membership.roleId, companyId: company._id }),
      occMemberIds.length > 0
        ? MembershipModel.find({ _id: { $in: occMemberIds }, companyId: company._id })
        : Promise.resolve([]),
    ]);

    if (!knockerRole) {
      return NextResponse.json<KnockActionResult>({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const decision = resolveLoadedRoomAccess({
      company,
      membership,
      role: knockerRole,
      room,
      rules,
      hasActiveKnockPass: hasPass,
    });

    if (decision.allowedToEnter) {
      return NextResponse.json<KnockActionResult>({ ok: true, status: 'DIRECT_ALLOWED' });
    }
    if (!decision.allowedToKnock) {
      return NextResponse.json<KnockActionResult>(
        { ok: false, status: 'RESTRICTED', error: 'This room is restricted and does not accept knocks.' },
        { status: 403 },
      );
    }

    const seatLimit = room.seatCount ?? getDefaultSeatCountForRoomType(room.type);
    const otherOccupantsCount = occupants.filter((o) => o.membershipId !== membershipId).length;
    if (otherOccupantsCount >= seatLimit && !canEnterFullRoom(knockerRole)) {
      return NextResponse.json<KnockActionResult>(
        {
          ok: false,
          error: `${room.name} is full (${otherOccupantsCount}/${seatLimit} seats occupied).`,
        },
        { status: 409 },
      );
    }

    if (cooldown > 0) {
      return NextResponse.json<KnockActionResult>(
        {
          ok: false,
          status: 'COOLDOWN',
          retryAfterSeconds: cooldown,
          error: `Please wait ${cooldown}s before knocking again.`,
        },
        { status: 429 },
      );
    }

    // Batch-fetch occupant roles (excluding knocker's role if already loaded)
    const neededRoleIds = Array.from(
      new Set(
        occMemberships
          .map((m) => m.roleId.toString())
          .filter((rid) => rid !== knockerRole._id.toString()),
      ),
    );
    const extraRoles =
      neededRoleIds.length > 0
        ? await RoleModel.find({ _id: { $in: neededRoleIds }, companyId: company._id })
        : [];

    const roleById = new Map([[knockerRole._id.toString(), knockerRole]]);
    for (const r of extraRoles) {
      roleById.set(r._id.toString(), r);
    }

    const approverIds: string[] = [];
    for (const occMem of occMemberships) {
      const occRole = roleById.get(occMem.roleId.toString());
      if (!occRole) continue;
      const occDecision = resolveLoadedRoomAccess({
        company,
        membership: occMem,
        role: occRole,
        room,
        rules,
        hasActiveKnockPass: false,
      });
      if (occDecision.canApproveKnocks) {
        approverIds.push(occMem._id.toString());
      }
    }

    if (approverIds.length === 0) {
      const allBusy = occupants.length > 0;
      return NextResponse.json<KnockActionResult>(
        {
          ok: false,
          status: 'UNAVAILABLE',
          error: allBusy
            ? `Occupants inside ${room.name} are currently set to Busy / DND.`
            : `No authorized occupant is currently inside ${room.name} to accept your knock.`,
        },
        { status: 409 },
      );
    }

    const timeoutSeconds = company.settings.knockTimeoutSeconds || 45;
    const now = Date.now();
    const candidate: KnockRequestDTO = {
      knockId: randomUUID(),
      companyId,
      roomId,
      roomName: room.name,
      knockerMembershipId: membershipId,
      knockerName: user.fullName,
      knockerAvatarUrl: user.avatarUrl ?? null,
      knockerRoleName: knockerRole.name,
      knockerJobTitle: membership.jobTitle,
      note: note ?? '',
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + timeoutSeconds * 1000).toISOString(),
    };

    const { created, knock } = await createPendingKnock(candidate, timeoutSeconds);
    if (created) {
      // Deliver knock popup exclusively to authorized approvers inside the room
      await publishCompanyEvent(companyId, {
        type: 'knock:incoming',
        targetMembershipIds: approverIds,
        payload: knock,
      });
    }

    return NextResponse.json<KnockActionResult>({ ok: true, status: 'PENDING', knock });
  } catch (err) {
    console.error('[POST /api/realtime/knocks]', err);
    return NextResponse.json<KnockActionResult>(
      { ok: false, error: 'Failed to send knock request' },
      { status: 500 },
    );
  }
}
