import { NextRequest, NextResponse } from 'next/server';
import { CompanyModel, GuestPassModel, RoomModel, connectDB, hashOpaqueToken } from '@vo/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    await connectDB();

    const tokenHash = hashOpaqueToken(token);
    const pass = await GuestPassModel.findOne(
      { tokenHash, isRevoked: false, expiresAt: { $gt: new Date() } },
      null,
      { _allowUnscoped: true } as Record<string, unknown>,
    );

    if (!pass || pass.usedCount >= pass.maxUses) {
      return NextResponse.json(
        { error: 'This guest meeting link is invalid, revoked, or has expired.' },
        { status: 404 },
      );
    }

    const [company, room] = await Promise.all([
      CompanyModel.findById(pass.companyId),
      RoomModel.findOne({ _id: pass.roomId, companyId: pass.companyId, isArchived: false }),
    ]);

    if (!company || !room) {
      return NextResponse.json({ error: 'Meeting room is no longer available.' }, { status: 404 });
    }

    return NextResponse.json({
      companyName: company.name,
      roomId: room._id.toString(),
      roomName: room.name,
      roomType: room.type,
      label: pass.label,
      requiresApproval: pass.requiresApproval,
      expiresAt: pass.expiresAt.toISOString(),
    });
  } catch (err) {
    console.error('[GET /api/guest/[token]]', err);
    return NextResponse.json({ error: 'Unable to load guest pass' }, { status: 500 });
  }
}
