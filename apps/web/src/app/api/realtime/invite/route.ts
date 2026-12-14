import crypto from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { MembershipModel, RoomModel, RoomPermissionModel } from '@vo/db';
import { roomInviteSchema, type RoomInviteDTO } from '@vo/shared';
import { resolveLoadedRoomAccess } from '@/lib/accessEvaluator';
import { getAuthContext } from '@/lib/auth';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';
import { grantKnockPass } from '@/lib/realtimeState';
import { publishCompanyEvent } from '@/lib/redisClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 1-Click "Invite to Room / Tap on Shoulder"
 * Sends a targeted live invite banner + chime to a coworker in the same company.
 * If the inviter is authorized to approve knocks in a private cabin, also grants a 120s entry pass.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rl = await checkRateLimit({
      bucket: 'room-invite',
      identifier: auth.membership._id.toString(),
      limit: 15,
      windowSeconds: 60,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await request.json();
    const parsed = roomInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid invite payload' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const { targetMembershipId, roomId, note } = parsed.data;
    const selfMembershipId = auth.membership._id.toString();

    if (targetMembershipId === selfMembershipId) {
      return NextResponse.json({ error: 'Cannot invite yourself' }, { status: 400 });
    }

    const [targetMember, room, rules] = await Promise.all([
      MembershipModel.findOne({ _id: targetMembershipId, companyId, statusState: 'ACTIVE' }).lean(),
      RoomModel.findOne({ _id: roomId, companyId, isArchived: false }),
      RoomPermissionModel.find({ companyId, roomId }),
    ]);

    if (!targetMember) {
      return NextResponse.json({ error: 'Colleague not found in workspace' }, { status: 404 });
    }
    if (!room) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const inviterDecision = resolveLoadedRoomAccess({
      company: auth.company,
      membership: auth.membership,
      role: auth.role,
      room,
      rules,
    });

    if (inviterDecision.effectiveAccess === 'RESTRICTED') {
      return NextResponse.json({ error: 'You cannot invite others to a restricted room' }, { status: 403 });
    }

    const now = Date.now();
    const invite: RoomInviteDTO = {
      inviteId: `inv-${crypto.randomBytes(6).toString('hex')}`,
      roomId: room._id.toString(),
      roomName: room.name,
      fromMembershipId: selfMembershipId,
      fromName: auth.user.fullName,
      fromAvatarUrl: auth.user.avatarUrl ?? null,
      fromJobTitle: auth.membership.jobTitle,
      note: note.trim(),
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 120_000).toISOString(),
    };

    const shouldGrantPass = inviterDecision.canApproveKnocks;
    const companyIdStr = companyId.toString();

    after(async () => {
      if (shouldGrantPass) {
        await grantKnockPass({
          companyId: companyIdStr,
          roomId: invite.roomId,
          membershipId: targetMembershipId,
          approvedByName: auth.user.fullName,
          entryWindowSeconds: 120,
        }).catch(() => {});
      }
      await publishCompanyEvent(companyIdStr, {
        type: 'office:invite',
        targetMembershipIds: [targetMembershipId],
        payload: invite,
      });
    });

    return NextResponse.json({ ok: true, invite });
  } catch (err) {
    console.error('[POST /api/realtime/invite]', err);
    return NextResponse.json({ error: 'Failed to send invite' }, { status: 500 });
  }
}
