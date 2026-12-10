import { NextRequest, NextResponse } from 'next/server';
import { MembershipModel, RoomModel, UserModel } from '@vo/db';
import { updateProfileSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { getPresence, upsertPresence } from '@/lib/realtimeState';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeMembership } from '@/lib/serializers';

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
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

    if (Object.keys(userUpdates).length > 0) {
      await UserModel.updateOne({ _id: auth.user._id }, { $set: userUpdates });
    }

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

    if (Object.keys(memberUpdates).length > 0) {
      await MembershipModel.updateOne(
        { _id: auth.membership._id, companyId: auth.company._id },
        { $set: memberUpdates },
      );
    }

    const [updatedUser, updatedMember] = await Promise.all([
      UserModel.findById(auth.user._id),
      MembershipModel.findOne({ _id: auth.membership._id, companyId: auth.company._id }),
    ]);

    if (!updatedUser || !updatedMember) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    // Sync updated identity & 3D avatar appearance into live presence immediately
    const companyId = auth.company._id.toString();
    const membershipId = auth.membership._id.toString();
    const livePresence = await getPresence(companyId, membershipId);
    if (livePresence && livePresence.online) {
      const nextPresence = {
        ...livePresence,
        fullName: updatedUser.fullName,
        avatarUrl: updatedUser.avatarUrl ?? null,
        avatarConfig: updatedUser.avatarConfig ?? null,
        jobTitle: updatedMember.jobTitle,
      };
      await upsertPresence(companyId, nextPresence);
      await publishCompanyEvent(companyId, {
        type: 'office:presence_delta',
        payload: { member: nextPresence },
      });
    }

    return NextResponse.json({
      membership: serializeMembership(updatedMember, updatedUser, auth.role, auth.department),
    });
  } catch (err) {
    console.error('[PATCH /api/profile]', err);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
