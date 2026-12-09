import { NextRequest, NextResponse } from 'next/server';
import { RoomMessageModel, RoomModel, RoomPermissionModel } from '@vo/db';
import { resolveRoomAccess } from '@vo/rbac';
import { getAuthContext } from '@/lib/auth';
import { serializeRoomMessage } from '@/lib/serializers';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { roomId } = await context.params;
    const companyId = auth.company._id;

    const room = await RoomModel.findOne({ _id: roomId, companyId, isArchived: false });
    if (!room) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const rules = await RoomPermissionModel.find({ companyId, roomId: room._id });
    const decision = resolveRoomAccess({
      membership: {
        id: auth.membership._id.toString(),
        companyId: companyId.toString(),
        roleId: auth.role._id.toString(),
        statusState: auth.membership.statusState,
        isSystemAdmin: auth.role.isSystemAdmin,
        workspacePermissions: auth.role.workspacePermissions,
      },
      room: {
        id: room._id.toString(),
        companyId: companyId.toString(),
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
        allowAdminBypassRestricted: auth.company.settings.allowAdminBypassRestricted,
      },
    });

    // Only direct-entry users can paginate historical chat via REST.
    // Knock guests receive only post-join live messages scoped by apps/realtime!
    if (!decision.allowedToEnter) {
      return NextResponse.json(
        { error: 'Direct room access required to read message history' },
        { status: 403 },
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const before = searchParams.get('before');
    const limit = Math.min(Math.max(Number(searchParams.get('limit') ?? 40), 1), 100);

    const query: Record<string, unknown> = {
      companyId,
      roomId: room._id,
    };
    if (before) {
      const beforeDate = new Date(before);
      if (!Number.isNaN(beforeDate.getTime())) {
        query.createdAt = { $lt: beforeDate };
      }
    }

    const docs = await RoomMessageModel.find(query)
      .sort({ createdAt: -1 })
      .limit(limit);

    const messages = docs.reverse().map(serializeRoomMessage);
    return NextResponse.json({
      messages,
      hasMore: docs.length === limit,
    });
  } catch (err) {
    console.error('[GET /api/rooms/[roomId]/messages]', err);
    return NextResponse.json({ error: 'Failed to load room chat messages' }, { status: 500 });
  }
}
