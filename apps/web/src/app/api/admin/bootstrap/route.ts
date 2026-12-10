import { NextResponse } from 'next/server';
import {
  DepartmentModel,
  InvitationModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
  UserModel,
  type DepartmentDoc,
  type InvitationDoc,
  type MembershipDoc,
  type RoleDoc,
  type RoomDoc,
  type RoomPermissionDoc,
  type UserDoc,
} from '@vo/db';
import { hasAnyAdminPermission, hasWorkspacePermission } from '@vo/rbac';
import { getAuthContext } from '@/lib/auth';
import {
  serializeCompany,
  serializeDepartment,
  serializeInvitation,
  serializeMembership,
  serializeRole,
  serializeRoom,
  serializeRoomPermission,
} from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Single consolidated Admin Console bootstrap endpoint.
 * Replaces 4 separate client fetches (4× getAuthContext = 20+ redundant DB queries)
 * with 1 auth check + 1 parallel `.lean()` batch.
 */
export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const actor = {
      statusState: auth.membership.statusState,
      isSystemAdmin: auth.role.isSystemAdmin,
      workspacePermissions: auth.role.workspacePermissions,
    };

    if (!hasAnyAdminPermission(actor)) {
      return NextResponse.json({ error: 'Admin permission required' }, { status: 403 });
    }

    const companyId = auth.company._id;
    const canManageEmployees = hasWorkspacePermission(actor, 'manageEmployees');
    const canManagePermissions = hasWorkspacePermission(actor, 'managePermissions');

    const [rooms, roles, departments, memberships, invitations, permissions] = await Promise.all([
      RoomModel.find({ companyId, isArchived: false })
        .sort({ 'layout.gridY': 1, 'layout.gridX': 1 })
        .lean(),
      RoleModel.find({ companyId }).sort({ hierarchyLevel: -1 }).lean(),
      DepartmentModel.find({ companyId }).sort({ name: 1 }).lean(),
      MembershipModel.find(canManageEmployees ? { companyId } : { companyId, statusState: 'ACTIVE' })
        .sort({ joinedAt: 1 })
        .lean(),
      canManageEmployees
        ? InvitationModel.find({ companyId, status: 'PENDING' }).sort({ createdAt: -1 }).lean()
        : Promise.resolve([]),
      canManagePermissions
        ? RoomPermissionModel.find({ companyId }).lean()
        : Promise.resolve([]),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users =
      userIds.length > 0
        ? await UserModel.find({ _id: { $in: userIds } })
            .select('-passwordHash -refreshTokenHashes')
            .lean()
        : [];

    const usersById = new Map(users.map((u) => [u._id.toString(), u as unknown as UserDoc]));
    const rolesById = new Map(roles.map((r) => [r._id.toString(), r as unknown as RoleDoc]));
    const deptsById = new Map(
      departments.map((d) => [d._id.toString(), d as unknown as DepartmentDoc]),
    );

    const serializedMembers = memberships
      .map((m) => {
        const user = usersById.get(m.userId.toString());
        if (!user) return null;
        return serializeMembership(
          m as unknown as MembershipDoc,
          user,
          rolesById.get(m.roleId.toString()) ?? null,
          m.departmentId ? (deptsById.get(m.departmentId.toString()) ?? null) : null,
        );
      })
      .filter(Boolean);

    return NextResponse.json({
      company: serializeCompany(auth.company),
      rooms: rooms.map((r) => serializeRoom(r as unknown as RoomDoc)),
      roles: roles.map((r) => serializeRole(r as unknown as RoleDoc)),
      departments: departments.map((d) => serializeDepartment(d as unknown as DepartmentDoc)),
      members: serializedMembers,
      invitations: invitations.map((inv) => serializeInvitation(inv as unknown as InvitationDoc)),
      permissions: permissions.map((p) =>
        serializeRoomPermission(p as unknown as RoomPermissionDoc),
      ),
    });
  } catch (err) {
    console.error('[GET /api/admin/bootstrap]', err);
    return NextResponse.json({ error: 'Failed to load admin console' }, { status: 500 });
  }
}
