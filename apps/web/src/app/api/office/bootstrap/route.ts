import { NextResponse } from 'next/server';
import {
  CompanyModel,
  DepartmentModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
  UserModel,
  connectDB,
  type CompanyDoc,
  type DepartmentDoc,
  type MembershipDoc,
  type RoleDoc,
  type RoomDoc,
  type UserDoc,
} from '@vo/db';
import { resolveRoomAccess } from '@vo/rbac';
import { resolveAuthClaims, signAccessToken } from '@/lib/auth';
import {
  serializeCompany,
  serializeDepartment,
  serializeMembership,
  serializeRole,
  serializeRoom,
} from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectDB();
    const { companyId, membershipId, userId } = claims;

    // Single parallel batch (1 DB round-trip instead of 3 sequential auth + data round-trips)
    const [company, rooms, permissions, departments, roles, memberships] = await Promise.all([
      CompanyModel.findById(companyId).lean(),
      RoomModel.find({ companyId, isArchived: false })
        .sort({ 'layout.gridY': 1, 'layout.gridX': 1 })
        .lean(),
      RoomPermissionModel.find({ companyId }).lean(),
      DepartmentModel.find({ companyId }).sort({ name: 1 }).lean(),
      RoleModel.find({ companyId }).sort({ hierarchyLevel: -1 }).lean(),
      MembershipModel.find({ companyId, statusState: 'ACTIVE' }).lean(),
    ]);

    if (!company) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const selfMembership = memberships.find(
      (m) => m._id.toString() === membershipId && m.userId.toString() === userId,
    );
    if (!selfMembership) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rolesById = new Map(roles.map((r) => [r._id.toString(), r as unknown as RoleDoc]));
    const deptsById = new Map(
      departments.map((d) => [d._id.toString(), d as unknown as DepartmentDoc]),
    );

    const selfRole = rolesById.get(selfMembership.roleId.toString());
    if (!selfRole) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const selfDepartment = selfMembership.departmentId
      ? (deptsById.get(selfMembership.departmentId.toString()) ?? null)
      : null;

    const userIds = memberships.map((m) => m.userId);
    const [users, realtimeToken] = await Promise.all([
      userIds.length > 0
        ? UserModel.find({ _id: { $in: userIds } })
            .select('-passwordHash -refreshTokenHashes')
            .lean()
        : Promise.resolve([]),
      signAccessToken({ userId, companyId, membershipId }, '4h'),
    ]);

    const usersById = new Map(users.map((u) => [u._id.toString(), u as unknown as UserDoc]));
    const selfUser = usersById.get(userId);
    if (!selfUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rbacRules = permissions.map((p) => ({
      companyId: p.companyId.toString(),
      roomId: p.roomId.toString(),
      targetType: p.targetType,
      targetId: p.targetId.toString(),
      accessType: p.accessType,
      canApproveKnocks: p.canApproveKnocks,
    }));

    const memberRbacContext = {
      id: membershipId,
      companyId,
      roleId: selfRole._id.toString(),
      statusState: selfMembership.statusState,
      isSystemAdmin: selfRole.isSystemAdmin,
      workspacePermissions: selfRole.workspacePermissions,
    };

    const companyDoc = company as unknown as CompanyDoc;

    const serializedRooms = rooms.map((room) => {
      const decision = resolveRoomAccess({
        membership: memberRbacContext,
        room: {
          id: room._id.toString(),
          companyId,
          defaultAccess: room.defaultAccess,
          isArchived: room.isArchived,
          hideHistoryForKnockGuests: room.chatConfig.hideHistoryForKnockGuests,
        },
        rules: rbacRules,
        companySettings: {
          allowAdminBypassRestricted: companyDoc.settings.allowAdminBypassRestricted,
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
      company: serializeCompany(companyDoc),
      membership: serializeMembership(
        selfMembership as unknown as MembershipDoc,
        selfUser,
        selfRole,
        selfDepartment,
      ),
      rooms: serializedRooms,
      departments: departments.map((d) => serializeDepartment(d as unknown as DepartmentDoc)),
      roles: roles.map((r) => serializeRole(r as unknown as RoleDoc)),
      directory,
      realtimeToken,
    });
  } catch (err) {
    console.error('[GET /api/office/bootstrap]', err);
    return NextResponse.json({ error: 'Failed to load virtual office' }, { status: 500 });
  }
}
