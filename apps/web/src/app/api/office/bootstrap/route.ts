import { NextResponse } from 'next/server';
import {
  DepartmentModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
  UserModel,
  type DepartmentDoc,
  type MembershipDoc,
  type RoleDoc,
  type RoomDoc,
  type UserDoc,
} from '@vo/db';
import { resolveRoomAccess } from '@vo/rbac';
import { getAuthContext } from '@/lib/auth';
import {
  serializeCompany,
  serializeDepartment,
  serializeMembership,
  serializeRole,
  serializeRoom,
} from '@/lib/serializers';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const companyId = auth.company._id;

    const [rooms, permissions, departments, roles, memberships] = await Promise.all([
      RoomModel.find({ companyId, isArchived: false })
        .sort({ 'layout.gridY': 1, 'layout.gridX': 1 })
        .lean(),
      RoomPermissionModel.find({ companyId }).lean(),
      DepartmentModel.find({ companyId }).sort({ name: 1 }).lean(),
      RoleModel.find({ companyId }).sort({ hierarchyLevel: -1 }).lean(),
      MembershipModel.find({ companyId, statusState: 'ACTIVE' }).lean(),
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

    const rbacRules = permissions.map((p) => ({
      companyId: p.companyId.toString(),
      roomId: p.roomId.toString(),
      targetType: p.targetType,
      targetId: p.targetId.toString(),
      accessType: p.accessType,
      canApproveKnocks: p.canApproveKnocks,
    }));

    const memberRbacContext = {
      id: auth.membership._id.toString(),
      companyId: companyId.toString(),
      roleId: auth.role._id.toString(),
      statusState: auth.membership.statusState,
      isSystemAdmin: auth.role.isSystemAdmin,
      workspacePermissions: auth.role.workspacePermissions,
    };

    const serializedRooms = rooms.map((room) => {
      const decision = resolveRoomAccess({
        membership: memberRbacContext,
        room: {
          id: room._id.toString(),
          companyId: companyId.toString(),
          defaultAccess: room.defaultAccess,
          isArchived: room.isArchived,
          hideHistoryForKnockGuests: room.chatConfig.hideHistoryForKnockGuests,
        },
        rules: rbacRules,
        companySettings: {
          allowAdminBypassRestricted: auth.company.settings.allowAdminBypassRestricted,
        },
      });

      return {
        ...serializeRoom(room as unknown as RoomDoc),
        effectiveAccess: decision.effectiveAccess,
        baseAccess: decision.baseAccess,
        canApproveKnocks: decision.canApproveKnocks,
      };
    });

    const directory = memberships
      .map((m) => {
        const u = usersById.get(m.userId.toString());
        if (!u) return null;
        return serializeMembership(
          m as unknown as MembershipDoc,
          u,
          rolesById.get(m.roleId.toString()) ?? null,
          m.departmentId ? (deptsById.get(m.departmentId.toString()) ?? null) : null,
        );
      })
      .filter(Boolean);

    return NextResponse.json({
      company: serializeCompany(auth.company),
      membership: serializeMembership(auth.membership, auth.user, auth.role, auth.department),
      rooms: serializedRooms,
      departments: departments.map((d) => serializeDepartment(d as unknown as DepartmentDoc)),
      roles: roles.map((r) => serializeRole(r as unknown as RoleDoc)),
      directory,
      realtimeToken: auth.realtimeToken,
    });
  } catch (err) {
    console.error('[GET /api/office/bootstrap]', err);
    return NextResponse.json({ error: 'Failed to load virtual office' }, { status: 500 });
  }
}
