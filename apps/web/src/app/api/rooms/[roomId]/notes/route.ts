import { after, NextRequest, NextResponse } from 'next/server';
import { RoomModel, RoomNoteModel, type RoomNoteDoc } from '@vo/db';
import { upsertRoomNoteSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeRoomNote } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { roomId } = await context.params;
    const companyId = auth.company._id;

    const note = await RoomNoteModel.findOne({ companyId, roomId }).lean();
    if (!note) {
      return NextResponse.json({
        note: {
          id: '',
          companyId: companyId.toString(),
          roomId,
          content: '',
          actionItems: [],
          updatedByName: '',
          updatedAt: new Date().toISOString(),
        },
      });
    }

    return NextResponse.json({ note: serializeRoomNote(note as unknown as RoomNoteDoc) });
  } catch (err) {
    console.error('[GET /api/rooms/[roomId]/notes]', err);
    return NextResponse.json({ error: 'Failed to load room notes' }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { roomId } = await context.params;
    const companyId = auth.company._id;

    const roomExists = await RoomModel.exists({ _id: roomId, companyId, isArchived: false });
    if (!roomExists) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }

    const body = await request.json();
    const parsed = upsertRoomNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid room notes payload' },
        { status: 400 },
      );
    }

    const saved = await RoomNoteModel.findOneAndUpdate(
      { companyId, roomId },
      {
        $set: {
          content: parsed.data.content,
          actionItems: parsed.data.actionItems,
          updatedByMembershipId: auth.membership._id,
          updatedByName: auth.user.fullName,
        },
      },
      { upsert: true, new: true },
    );

    const serialized = serializeRoomNote(saved);
    const companyIdStr = companyId.toString();

    after(async () => {
      await publishCompanyEvent(companyIdStr, {
        type: 'room:notes_updated',
        payload: { roomId, note: serialized },
      });
    });

    return NextResponse.json({ note: serialized });
  } catch (err) {
    console.error('[PUT /api/rooms/[roomId]/notes]', err);
    return NextResponse.json({ error: 'Failed to save room notes' }, { status: 500 });
  }
}
