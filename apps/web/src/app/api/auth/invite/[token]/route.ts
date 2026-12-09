import { NextRequest, NextResponse } from 'next/server';
import {
  CompanyModel,
  DepartmentModel,
  InvitationModel,
  RoleModel,
  connectDB,
  hashOpaqueToken,
} from '@vo/db';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    await connectDB();

    const tokenHash = hashOpaqueToken(token);
    const invite = await InvitationModel.findOne({ tokenHash });

    if (!invite || invite.status !== 'PENDING' || invite.expiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: 'This invitation link is invalid or has expired.' },
        { status: 404 },
      );
    }

    const [company, role, department] = await Promise.all([
      CompanyModel.findById(invite.companyId),
      RoleModel.findOne({ _id: invite.roleId, companyId: invite.companyId }),
      invite.departmentId
        ? DepartmentModel.findOne({ _id: invite.departmentId, companyId: invite.companyId })
        : Promise.resolve(null),
    ]);

    if (!company || !role) {
      return NextResponse.json({ error: 'Workspace no longer exists' }, { status: 404 });
    }

    return NextResponse.json({
      email: invite.email,
      jobTitle: invite.jobTitle,
      companyName: company.name,
      companySlug: company.slug,
      roleName: role.name,
      departmentName: department?.name ?? null,
      expiresAt: invite.expiresAt.toISOString(),
    });
  } catch (err) {
    console.error('[GET /api/auth/invite/[token]]', err);
    return NextResponse.json({ error: 'Failed to load invitation' }, { status: 500 });
  }
}
