import { NextRequest, NextResponse } from 'next/server';
import { LeaveRequestModel, connectDB } from '@vo/db';
import { resolveAuthClaims } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ leaveId: string }> },
) {
  const [claims, { leaveId }] = await Promise.all([resolveAuthClaims(), context.params]);
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await connectDB();
  const updated = await LeaveRequestModel.findOneAndUpdate(
    {
      _id: leaveId,
      companyId: claims.companyId,
      membershipId: claims.membershipId,
      status: 'PENDING',
    },
    { $set: { status: 'CANCELLED' } },
    { new: true },
  );

  if (!updated) {
    return NextResponse.json({ error: 'Pending leave request not found' }, { status: 404 });
  }

  await publishCompanyEvent(claims.companyId, {
    type: 'attendance:updated',
    payload: { leaveId },
  });

  return NextResponse.json({ ok: true });
}
