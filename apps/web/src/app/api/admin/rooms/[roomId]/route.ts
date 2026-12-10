import { after, NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, RoomModel, RoomPermissionModel } from '@vo/db';
import { updateRoomSchema } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { serializeRoom } from '@/lib/serializers';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageRooms');
    if (forbidden) return forbidden;

    const { roomId } = await context.params;
    const body = await request.json();
    const parsed = updateRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid room update' },
        { status: 400 },
      );
    }

    const existing = await RoomModel.findOne({
      _id: roomId,
      companyId: auth.company._id,
      isArchived: false,
    });

    if (!existing) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const updatePayload: Record<string, unknown> = { ...parsed.data };
    if (typeof parsed.data.seatCount === 'number') {
      const targetCapacity = parsed.data.capacity ?? existing.capacity;
      if (targetCapacity < parsed.data.seatCount) {
        updatePayload.capacity = parsed.data.seatCount;
      }
    }

    const updated = await RoomModel.findOneAndUpdate(
      { _id: roomId, companyId: auth.company._id, isArchived: false },
      { $set: updatePayload },
      { new: true },
    );

    if (!updated) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const companyId = auth.company._id;
    const actorMembershipId = auth.membership._id;
    after(async () => {
      await Promise.all([
        AuditLogModel.create({
          companyId,
          actorMembershipId,
          action: 'ROOM_UPDATED',
          targetType: 'Room',
          targetId: roomId,
          metadata: parsed.data,
        }).catch(() => {}),
        notifyRealtime('/internal/permissions-updated', {
          companyId: companyId.toString(),
          roomId,
        }),
      ]);
    });

    return NextResponse.json({ room: serializeRoom(updated) });
  } catch (err) {
    console.error('[PATCH /api/admin/rooms/[roomId]]', err);
    return NextResponse.json({ error: 'Failed to update room' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageRooms');
    if (forbidden) return forbidden;

    const { roomId } = await context.params;
    const archived = await RoomModel.findOneAndUpdate(
      { _id: roomId, companyId: auth.company._id, isArchived: false },
      { $set: { isArchived: true } },
      { new: true },
    );

    if (!archived) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const companyId = auth.company._id;
    const actorMembershipId = auth.membership._id;
    after(async () => {
      await Promise.all([
        RoomPermissionModel.deleteMany({ companyId, roomId }).catch(() => {}),
        AuditLogModel.create({
          companyId,
          actorMembershipId,
          action: 'ROOM_ARCHIVED',
          targetType: 'Room',
          targetId: roomId,
          metadata: { name: archived.name },
        }).catch(() => {}),
        notifyRealtime('/internal/permissions-updated', {
          companyId: companyId.toString(),
          roomId,
        }),
      ]);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/rooms/[roomId]]', err);
    return NextResponse.json({ error: 'Failed to delete room' }, { status: 500 });
  }
}
