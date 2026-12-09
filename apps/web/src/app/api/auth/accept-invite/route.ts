import { NextRequest, NextResponse } from 'next/server';
import {
  CompanyModel,
  DepartmentModel,
  InvitationModel,
  MembershipModel,
  UserModel,
  connectDB,
  hashOpaqueToken,
  hashPassword,
} from '@vo/db';
import { acceptInviteSchema } from '@vo/shared';
import { issueSessionCookies, notifyRealtime } from '@/lib/auth';
import { serializeCompany, serializeUser } from '@/lib/serializers';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = acceptInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid invite acceptance payload' },
        { status: 400 },
      );
    }

    await connectDB();

    const { token, fullName, password, jobTitle } = parsed.data;
    const tokenHash = hashOpaqueToken(token);
    const invite = await InvitationModel.findOne({ tokenHash });

    if (!invite || invite.status !== 'PENDING' || invite.expiresAt.getTime() < Date.now()) {
      return NextResponse.json({ error: 'Invitation is invalid or expired' }, { status: 404 });
    }

    const company = await CompanyModel.findById(invite.companyId);
    if (!company) {
      return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
    }

    let user = await UserModel.findOne({ email: invite.email });
    if (!user) {
      const passwordHash = await hashPassword(password);
      user = await UserModel.create({
        email: invite.email,
        passwordHash,
        fullName,
        timezone: 'UTC',
        emailVerifiedAt: new Date(),
      });
    }

    const existingMembership = await MembershipModel.findOne({
      companyId: company._id,
      userId: user._id,
    });

    const dept = invite.departmentId
      ? await DepartmentModel.findOne({ _id: invite.departmentId, companyId: company._id })
      : null;

    let membership = existingMembership;
    if (!membership) {
      membership = await MembershipModel.create({
        companyId: company._id,
        userId: user._id,
        roleId: invite.roleId,
        departmentId: invite.departmentId ?? null,
        jobTitle: jobTitle ?? invite.jobTitle,
        defaultRoomId: dept?.defaultRoomId ?? null,
        statusState: 'ACTIVE',
      });
    } else if (membership.statusState === 'SUSPENDED') {
      membership.statusState = 'ACTIVE';
      membership.roleId = invite.roleId;
      membership.departmentId = invite.departmentId ?? null;
      await membership.save();
    }

    invite.status = 'ACCEPTED';
    invite.acceptedAt = new Date();
    await invite.save();

    await issueSessionCookies({
      user,
      companyId: company._id,
      membershipId: membership._id,
      userAgent: request.headers.get('user-agent') ?? '',
    });

    await notifyRealtime('/internal/rooms-updated', { companyId: company._id.toString() });

    return NextResponse.json({
      user: serializeUser(user),
      company: serializeCompany(company),
    });
  } catch (err) {
    console.error('[POST /api/auth/accept-invite]', err);
    return NextResponse.json({ error: 'Unable to accept invitation' }, { status: 500 });
  }
}
