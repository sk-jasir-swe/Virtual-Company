import { after, NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  AuditLogModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
} from '@vo/db';
import { upsertRoomPermissionSchema } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { serializeRoomPermission } from '@/lib/serializers';

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const forbidden = requirePermissionOr403(auth, 'managePermissions');
  if (forbidden) return forbidden;

  const permissions = await RoomPermissionModel.find({ companyId: auth.company._id });
  return NextResponse.json({ permissions: permissions.map(serializeRoomPermission) });
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'managePermissions');
    if (forbidden) return forbidden;

    const body = await request.json();
    const parsed = upsertRoomPermissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid permission rule' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const { roomId, targetType, targetId, accessType, canApproveKnocks } = parsed.data;

    // Verify room and target belong strictly to this company in parallel
    const [roomExists, targetExists] = await Promise.all([
      RoomModel.exists({ _id: roomId, companyId, isArchived: false }),
      targetType === 'ROLE'
        ? RoleModel.exists({ _id: targetId, companyId })
        : MembershipModel.exists({ _id: targetId, companyId }),
    ]);
    if (!roomExists) {
      return NextResponse.json({ error: 'Room not found in company' }, { status: 404 });
    }
    if (!targetExists) {
      return NextResponse.json(
        { error: targetType === 'ROLE' ? 'Role not found' : 'Employee not found' },
        { status: 404 },
      );
    }

    const permission = await RoomPermissionModel.findOneAndUpdate(
      { companyId, roomId, targetType, targetId },
      {
        $set: {
          accessType,
          canApproveKnocks: accessType === 'DIRECT_ENTRY' ? canApproveKnocks : false,
          updatedByMembershipId: auth.membership._id,
        },
      },
      { upsert: true, new: true },
    );

    const actorMembershipId = auth.membership._id;
    const permId = permission._id.toString();
    after(async () => {
      await Promise.all([
        AuditLogModel.create({
          companyId,
          actorMembershipId,
          action: 'ROOM_PERMISSION_UPSERTED',
          targetType: 'RoomPermission',
          targetId: permId,
          metadata: { roomId, targetType, targetId, accessType, canApproveKnocks },
        }).catch(() => {}),
        notifyRealtime('/internal/permissions-updated', {
          companyId: companyId.toString(),
          roomId,
        }),
      ]);
    });

    return NextResponse.json({ permission: serializeRoomPermission(permission) });
  } catch (err) {
    console.error('[PUT /api/admin/permissions]', err);
    return NextResponse.json({ error: 'Failed to save permission rule' }, { status: 500 });
  }
}

const deletePermSchema = z.object({
  roomId: z.string().min(1),
  targetType: z.enum(['ROLE', 'MEMBERSHIP']),
  targetId: z.string().min(1),
});

export async function DELETE(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'managePermissions');
    if (forbidden) return forbidden;

    const body = await request.json();
    const parsed = deletePermSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid permission delete payload' }, { status: 400 });
    }

    await RoomPermissionModel.deleteOne({
      companyId: auth.company._id,
      roomId: parsed.data.roomId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
    });

    const companyIdStr = auth.company._id.toString();
    const deletedRoomId = parsed.data.roomId;
    after(async () => {
      await notifyRealtime('/internal/permissions-updated', {
        companyId: companyIdStr,
        roomId: deletedRoomId,
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/permissions]', err);
    return NextResponse.json({ error: 'Failed to remove permission override' }, { status: 500 });
  }
}
