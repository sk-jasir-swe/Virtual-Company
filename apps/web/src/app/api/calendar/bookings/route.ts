import { NextRequest, NextResponse } from 'next/server';
import { RoomBookingModel, RoomModel, UserModel, connectDB } from '@vo/db';
import { createRoomBookingSchema } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeRoomBooking } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await connectDB();
    const { companyId } = claims;
    const roomId = request.nextUrl.searchParams.get('roomId');

    const now = new Date();
    const startWindow = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const endWindow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const query: Record<string, unknown> = {
      companyId,
      endsAt: { $gte: startWindow },
      startsAt: { $lte: endWindow },
    };
    if (roomId) query.roomId = roomId;

    const [bookings, rooms] = await Promise.all([
      RoomBookingModel.find(query).sort({ startsAt: 1 }).limit(100),
      RoomModel.find({ companyId, isArchived: false }),
    ]);

    const roomNameById = new Map(rooms.map((r) => [r._id.toString(), r.name]));

    return NextResponse.json({
      bookings: bookings.map((b) =>
        serializeRoomBooking(b, roomNameById.get(b.roomId.toString())),
      ),
    });
  } catch (err) {
    console.error('[GET /api/calendar/bookings]', err);
    return NextResponse.json({ error: 'Failed to load room bookings' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = createRoomBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid booking payload' },
        { status: 400 },
      );
    }

    const startsAt = new Date(parsed.data.startsAt);
    const endsAt = new Date(parsed.data.endsAt);
    if (endsAt.getTime() <= startsAt.getTime()) {
      return NextResponse.json({ error: 'End time must be after start time' }, { status: 400 });
    }

    await connectDB();
    const { companyId, membershipId, userId } = claims;

    const [room, user, conflict] = await Promise.all([
      RoomModel.findOne({ _id: parsed.data.roomId, companyId, isArchived: false }),
      UserModel.findById(userId),
      RoomBookingModel.findOne({
        companyId,
        roomId: parsed.data.roomId,
        startsAt: { $lt: endsAt },
        endsAt: { $gt: startsAt },
      }),
    ]);

    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (conflict) {
      return NextResponse.json(
        { error: `${room.name} is already booked for "${conflict.title}" during that time.` },
        { status: 409 },
      );
    }

    const created = await RoomBookingModel.create({
      companyId,
      roomId: room._id,
      title: parsed.data.title,
      organizerMembershipId: membershipId,
      organizerName: user.fullName,
      startsAt,
      endsAt,
      source: 'NATIVE',
      externalEventId: null,
    });

    const dto = serializeRoomBooking(created, room.name);
    await publishCompanyEvent(companyId, {
      type: 'booking:updated',
      payload: { booking: dto },
    });

    return NextResponse.json({ ok: true, booking: dto }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/calendar/bookings]', err);
    return NextResponse.json({ error: 'Failed to create room booking' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const claims = await resolveAuthClaims();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Booking id required' }, { status: 400 });

  await connectDB();
  await RoomBookingModel.deleteOne({ _id: id, companyId: claims.companyId });
  await publishCompanyEvent(claims.companyId, {
    type: 'booking:updated',
    payload: { deletedId: id },
  });

  return NextResponse.json({ ok: true });
}
