import { NextRequest, NextResponse } from 'next/server';
import { MembershipModel, RoomModel, UserModel } from '@vo/db';
import { updateProfileSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { getPresence, upsertPresenceAndPublish } from '@/lib/realtimeState';
import { serializeMembership } from '@/lib/serializers';

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid profile update' },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const userUpdates: Record<string, unknown> = {};
    if (data.fullName !== undefined) userUpdates.fullName = data.fullName;
    if (data.avatarUrl !== undefined) userUpdates.avatarUrl = data.avatarUrl;
    if (data.avatarConfig !== undefined) userUpdates.avatarConfig = data.avatarConfig;
    if (data.timezone !== undefined) userUpdates.timezone = data.timezone;

    const memberUpdates: Record<string, unknown> = {};
    if (data.jobTitle !== undefined) memberUpdates.jobTitle = data.jobTitle;
    if (data.bio !== undefined) memberUpdates.bio = data.bio;
    if (data.defaultRoomId !== undefined) {
      if (data.defaultRoomId === null) {
        memberUpdates.defaultRoomId = null;
      } else {
        const room = await RoomModel.findOne({
          _id: data.defaultRoomId,
          companyId: auth.company._id,
          isArchived: false,
        });
        if (!room) {
          return NextResponse.json({ error: 'Invalid default room' }, { status: 400 });
        }
        memberUpdates.defaultRoomId = room._id;
      }
    }

    const companyId = auth.company._id.toString();
    const membershipId = auth.membership._id.toString();

    const [updatedUser, updatedMember, livePresence] = await Promise.all([
      Object.keys(userUpdates).length > 0
        ? UserModel.findByIdAndUpdate(auth.user._id, { $set: userUpdates }, { new: true })
        : Promise.resolve(auth.user),
      Object.keys(memberUpdates).length > 0
        ? MembershipModel.findOneAndUpdate(
            { _id: auth.membership._id, companyId: auth.company._id },
            { $set: memberUpdates },
            { new: true },
          )
        : Promise.resolve(auth.membership),
      getPresence(companyId, membershipId),
    ]);

    if (!updatedUser || !updatedMember) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    // Sync updated identity & 3D avatar appearance into live presence in one pipelined Redis call
    if (livePresence && livePresence.online) {
      const nextPresence = {
        ...livePresence,
        fullName: updatedUser.fullName,
        avatarUrl: updatedUser.avatarUrl ?? null,
        avatarConfig: updatedUser.avatarConfig ?? null,
        jobTitle: updatedMember.jobTitle,
      };
      await upsertPresenceAndPublish(companyId, nextPresence);
    }

    return NextResponse.json({
      membership: serializeMembership(updatedMember, updatedUser, auth.role, auth.department),
    });
  } catch (err) {
    console.error('[PATCH /api/profile]', err);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
