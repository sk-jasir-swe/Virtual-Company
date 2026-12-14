import { NextRequest, NextResponse } from 'next/server';
import {
  InvitationModel,
  MembershipModel,
  RoleModel,
  UserModel,
  generateOpaqueToken,
  hashOpaqueToken,
} from '@vo/db';
import { inviteEmployeeSchema } from '@vo/shared';
import { getAuthContext, requirePermissionOr403 } from '@/lib/auth';
import { sendInvitationEmail } from '@/lib/email';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';
import { serializeInvitation } from '@/lib/serializers';

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const forbidden = requirePermissionOr403(auth, 'manageEmployees');
  if (forbidden) return forbidden;

  const invitations = await InvitationModel.find({
    companyId: auth.company._id,
    status: 'PENDING',
  }).sort({ createdAt: -1 });

  return NextResponse.json({
    invitations: invitations.map((inv) => serializeInvitation(inv)),
  });
}

export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const parsed = inviteEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid invitation payload' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const { email, roleId, departmentId, jobTitle } = parsed.data;

    const role = await RoleModel.findOne({ _id: roleId, companyId });
    if (!role) {
      return NextResponse.json({ error: 'Selected role not found' }, { status: 400 });
    }

    const existingUser = await UserModel.findOne({ email });
    if (existingUser) {
      const existingMember = await MembershipModel.findOne({
        companyId,
        userId: existingUser._id,
        statusState: 'ACTIVE',
      });
      if (existingMember) {
        return NextResponse.json(
          { error: 'This user is already an active member of your workspace' },
          { status: 409 },
        );
      }
    }

    // Revoke any previous pending invite for same email in this company
    await InvitationModel.updateMany(
      { companyId, email, status: 'PENDING' },
      { $set: { status: 'REVOKED' } },
    );

    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = await InvitationModel.create({
      companyId,
      email,
      roleId: role._id,
      departmentId: departmentId ?? null,
      jobTitle,
      tokenHash,
      invitedByMembershipId: auth.membership._id,
      status: 'PENDING',
      expiresAt,
    });

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : request.nextUrl.origin);
    const inviteUrl = `${appUrl}/invite/${rawToken}`;

    await sendInvitationEmail({
      to: email,
      companyName: auth.company.name,
      inviterName: auth.user.fullName,
      roleName: role.name,
      inviteUrl,
    });

    return NextResponse.json(
      { invitation: serializeInvitation(invitation, inviteUrl) },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/admin/invitations]', err);
    return NextResponse.json({ error: 'Failed to create invitation' }, { status: 500 });
  }
}
