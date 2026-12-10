import { after, NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, RoomModel } from '@vo/db';
import { createRoomSchema, getDefaultSeatCountForRoomType, slugify } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { serializeRoom } from '@/lib/serializers';

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rooms = await RoomModel.find({ companyId: auth.company._id, isArchived: false }).sort({
    'layout.gridY': 1,
    'layout.gridX': 1,
  });

  return NextResponse.json({ rooms: rooms.map(serializeRoom) });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageRooms');
    if (forbidden) return forbidden;

    const body = await request.json();
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid room payload' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const baseSlug = slugify(parsed.data.name) || 'room';
    let slug = baseSlug;
    let i = 1;
    while (await RoomModel.exists({ companyId, slug })) {
      i += 1;
      slug = `${baseSlug}-${i}`;
    }

    const existingCount = await RoomModel.countDocuments({ companyId, isArchived: false });
    const defaultCode = `${parsed.data.type.slice(0, 3).toUpperCase()}-${String(
      existingCount + 1,
    ).padStart(2, '0')}`;

    const seatCount =
      parsed.data.seatCount ?? getDefaultSeatCountForRoomType(parsed.data.type);
    const capacity = Math.max(parsed.data.capacity, seatCount);

    const room = await RoomModel.create({
      companyId,
      name: parsed.data.name,
      slug,
      type: parsed.data.type,
      zone: parsed.data.zone,
      departmentId: parsed.data.departmentId ?? null,
      description: parsed.data.description,
      capacity,
      seatCount,
      defaultAccess: parsed.data.defaultAccess,
      autoStatusOnEnter: parsed.data.autoStatusOnEnter,
      chatConfig: parsed.data.chatConfig ?? {
        enabled: true,
        retentionDays: auth.company.settings.defaultChatRetentionDays ?? 30,
        hideHistoryForKnockGuests: parsed.data.type === 'CABIN',
      },
      layout: parsed.data.layout ?? {
        gridX: 0,
        gridY: Math.floor(existingCount / 3) * 2 + 8,
        colSpan: 4,
        rowSpan: 2,
        roomCode: defaultCode,
      },
    });

    const actorMembershipId = auth.membership._id;
    const createdRoomId = room._id.toString();
    const createdMeta = { name: room.name, type: room.type, seatCount: room.seatCount };
    after(async () => {
      await Promise.all([
        AuditLogModel.create({
          companyId,
          actorMembershipId,
          action: 'ROOM_CREATED',
          targetType: 'Room',
          targetId: createdRoomId,
          metadata: createdMeta,
        }).catch(() => {}),
        notifyRealtime('/internal/rooms-updated', { companyId: companyId.toString() }),
      ]);
    });

    return NextResponse.json({ room: serializeRoom(room) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/admin/rooms]', err);
    return NextResponse.json({ error: 'Failed to create room' }, { status: 500 });
  }
}
