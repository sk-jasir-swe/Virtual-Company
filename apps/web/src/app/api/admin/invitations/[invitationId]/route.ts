import { NextRequest, NextResponse } from 'next/server';
import { InvitationModel } from '@vo/db';
import { getAuthContext, requirePermissionOr403 } from '@/lib/auth';

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ invitationId: string }> },
) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const forbidden = requirePermissionOr403(auth, 'manageEmployees');
  if (forbidden) return forbidden;

  const { invitationId } = await context.params;
  await InvitationModel.updateOne(
    { _id: invitationId, companyId: auth.company._id },
    { $set: { status: 'REVOKED' } },
  );

  return NextResponse.json({ ok: true });
}
