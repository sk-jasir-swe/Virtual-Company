import { NextRequest, NextResponse } from 'next/server';
import { InvitationModel, RoleModel, generateOpaqueToken, hashOpaqueToken } from '@vo/db';
import { getAuthContext, requirePermissionOr403 } from '@/lib/auth';
import { sendInvitationEmail } from '@/lib/email';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';
import { serializeInvitation } from '@/lib/serializers';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ invitationId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageEmployees');
    if (forbidden) return forbidden;

    const rl = await checkRateLimit({
      bucket: 'admin-invite',
      identifier: auth.company._id.toString(),
      limit: 30,
      windowSeconds: 900,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const { invitationId } = await context.params;
    const inv = await InvitationModel.findOne({
      _id: invitationId,
      companyId: auth.company._id,
      status: 'PENDING',
    });

    if (!inv) {
      return NextResponse.json({ error: 'Pending invitation not found' }, { status: 404 });
    }

    const rawToken = generateOpaqueToken(24);
    inv.tokenHash = hashOpaqueToken(rawToken);
    inv.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await inv.save();

    const origin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || request.nextUrl.origin;
    const inviteUrl = `${origin}/invite/${rawToken}`;

    const role = await RoleModel.findOne({ _id: inv.roleId, companyId: auth.company._id });
    const emailRes = await sendInvitationEmail({
      to: inv.email,
      companyName: auth.company.name,
      inviterName: auth.user.fullName,
      roleName: role?.name ?? 'Member',
      inviteUrl,
    });

    return NextResponse.json({
      invitation: serializeInvitation(inv, inviteUrl),
      emailDelivered: emailRes.delivered,
    });
  } catch (err) {
    console.error('[POST /api/admin/invitations/[invitationId]]', err);
    return NextResponse.json({ error: 'Failed to resend invitation' }, { status: 500 });
  }
}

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
