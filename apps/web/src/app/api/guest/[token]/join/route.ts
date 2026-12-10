import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { CompanyModel, GuestPassModel, RoomModel, connectDB, hashOpaqueToken } from '@vo/db';
import type { KnockRequestDTO } from '@vo/shared';
import { formatAudioRoomName, mintAudioRoomToken } from '@/lib/livekitServer';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import {
  createPendingKnock,
  getRoomOccupants,
  hasValidKnockPass,
  markKnockPassEntered,
} from '@/lib/realtimeState';
import { publishCompanyEvent } from '@/lib/redisClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const joinSchema = z.object({
  guestName: z.string().trim().min(2, 'Please enter your name').max(60),
  guestId: z.string().trim().max(80).optional(),
  note: z.string().trim().max(120).optional().default(''),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const rl = await checkRateLimit({
      bucket: 'guest-join',
      identifier: getClientIp(request),
      limit: 40,
      windowSeconds: 300,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const [{ token }, body] = await Promise.all([context.params, request.json()]);
    const parsed = joinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid guest name' },
        { status: 400 },
      );
    }

    await connectDB();

    const tokenHash = hashOpaqueToken(token);
    const pass = await GuestPassModel.findOne(
      { tokenHash, isRevoked: false, expiresAt: { $gt: new Date() } },
      null,
      { _allowUnscoped: true } as Record<string, unknown>,
    );

    if (!pass || pass.usedCount >= pass.maxUses) {
      return NextResponse.json(
        { error: 'This guest link is invalid, revoked, or has reached its max uses.' },
        { status: 404 },
      );
    }

    const companyId = pass.companyId.toString();
    const roomId = pass.roomId.toString();

    const [company, room] = await Promise.all([
      CompanyModel.findById(pass.companyId),
      RoomModel.findOne({ _id: pass.roomId, companyId: pass.companyId, isArchived: false }),
    ]);
    if (!company || !room) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const guestIdentity = parsed.data.guestId || `guest_${randomUUID().slice(0, 12)}`;
    const displayName = `${parsed.data.guestName} (Guest)`;

    // If lobby approval is required, check for an approved knock pass or knock on the room
    if (pass.requiresApproval) {
      const approved = await hasValidKnockPass(companyId, roomId, guestIdentity);
      if (!approved) {
        const occupants = await getRoomOccupants(companyId, roomId);
        if (occupants.length === 0) {
          return NextResponse.json(
            {
              ok: false,
              status: 'WAITING_FOR_HOST',
              guestId: guestIdentity,
              message: `Waiting for a host to join ${room.name}...`,
            },
            { status: 202 },
          );
        }

        const timeoutSeconds = company.settings.knockTimeoutSeconds || 60;
        const now = Date.now();
        const knockCandidate: KnockRequestDTO = {
          knockId: randomUUID(),
          companyId,
          roomId,
          roomName: room.name,
          knockerMembershipId: guestIdentity,
          knockerName: displayName,
          knockerAvatarUrl: null,
          knockerRoleName: 'External Guest',
          knockerJobTitle: pass.label,
          note: parsed.data.note || `Guest link: ${pass.label}`,
          createdAt: new Date(now).toISOString(),
          expiresAt: new Date(now + timeoutSeconds * 1000).toISOString(),
        };

        const { created, knock } = await createPendingKnock(knockCandidate, timeoutSeconds);
        if (created) {
          await publishCompanyEvent(companyId, {
            type: 'knock:incoming',
            targetMembershipIds: occupants.map((o) => o.membershipId),
            payload: knock,
          });
        }

        return NextResponse.json(
          {
            ok: false,
            status: 'WAITING_APPROVAL',
            guestId: guestIdentity,
            message: `Knocked on ${room.name} — waiting for the host to let you in...`,
          },
          { status: 202 },
        );
      }

      await markKnockPassEntered(companyId, roomId, guestIdentity);
    }

    await GuestPassModel.updateOne(
      { _id: pass._id, companyId: pass.companyId },
      { $inc: { usedCount: 1 } },
    );

    const lkToken = await mintAudioRoomToken({
      companyId,
      roomId,
      membershipId: guestIdentity,
      displayName,
    });

    return NextResponse.json({
      ok: true,
      status: 'JOINED',
      guestId: guestIdentity,
      roomName: room.name,
      companyName: company.name,
      audio: {
        mode: lkToken ? 'livekit' : 'webrtc-mesh',
        livekitUrl: lkToken?.url ?? null,
        livekitToken: lkToken?.token ?? null,
        audioRoomName: formatAudioRoomName(companyId, roomId),
        autoMutedOnJoin: false,
        peerMembershipIds: [],
      },
    });
  } catch (err) {
    console.error('[POST /api/guest/[token]/join]', err);
    return NextResponse.json({ error: 'Unable to join room as guest' }, { status: 500 });
  }
}
