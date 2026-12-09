import { NextResponse } from 'next/server';
import { DepartmentModel, MembershipModel, RoleModel, UserModel } from '@vo/db';
import { getAuthContext, requirePermissionOr403 } from '@/lib/auth';
import { serializeMembership } from '@/lib/serializers';

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const forbidden = requirePermissionOr403(auth, 'manageEmployees');
  if (forbidden) return forbidden;

  const companyId = auth.company._id;
  const [memberships, roles, departments] = await Promise.all([
    MembershipModel.find({ companyId }).sort({ joinedAt: 1 }),
    RoleModel.find({ companyId }),
    DepartmentModel.find({ companyId }),
  ]);

  const users = await UserModel.find({ _id: { $in: memberships.map((m) => m.userId) } });
  const usersById = new Map(users.map((u) => [u._id.toString(), u]));
  const rolesById = new Map(roles.map((r) => [r._id.toString(), r]));
  const deptsById = new Map(departments.map((d) => [d._id.toString(), d]));

  const serialized = memberships
    .map((m) => {
      const user = usersById.get(m.userId.toString());
      if (!user) return null;
      return serializeMembership(
        m,
        user,
        rolesById.get(m.roleId.toString()) ?? null,
        m.departmentId ? (deptsById.get(m.departmentId.toString()) ?? null) : null,
      );
    })
    .filter(Boolean);

  return NextResponse.json({ members: serialized });
}
