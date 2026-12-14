import { after, NextRequest, NextResponse } from 'next/server';
import { MembershipModel, RoleModel, RoomPermissionModel } from '@vo/db';
import { createRoleSchema, workspacePermissionsSchema } from '@vo/shared';

const updateRoleSchema = createRoleSchema.partial().extend({
  workspacePermissions: workspacePermissionsSchema.partial().optional(),
});
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { hasWorkspacePermission } from '@vo/rbac';
import { serializeRole } from '@/lib/serializers';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ roleId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const canEditRoles =
      hasWorkspacePermission(
        {
          statusState: auth.membership.statusState,
          isSystemAdmin: auth.role.isSystemAdmin,
          workspacePermissions: auth.role.workspacePermissions,
        },
        'manageRoles',
      ) ||
      hasWorkspacePermission(
        {
          statusState: auth.membership.statusState,
          isSystemAdmin: auth.role.isSystemAdmin,
          workspacePermissions: auth.role.workspacePermissions,
        },
        'manageCompany',
      );
    if (!canEditRoles) {
      return NextResponse.json({ error: 'Forbidden: Missing role management permission' }, { status: 403 });
    }

    const { roleId } = await context.params;
    const body = await request.json();
    const parsed = updateRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid role update' },
        { status: 400 },
      );
    }

    const existing = await RoleModel.findOne({ _id: roleId, companyId: auth.company._id });
    if (!existing) return NextResponse.json({ error: 'Role not found' }, { status: 404 });

    if (parsed.data.isDefault) {
      await RoleModel.updateMany({ companyId: auth.company._id }, { $set: { isDefault: false } });
    }

    const patchData: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.workspacePermissions) {
      patchData.workspacePermissions = {
        ...existing.workspacePermissions,
        ...parsed.data.workspacePermissions,
      };
    }

    const updated = await RoleModel.findOneAndUpdate(
      { _id: roleId, companyId: auth.company._id },
      { $set: patchData },
      { new: true },
    );
    if (!updated) return NextResponse.json({ error: 'Role not found' }, { status: 404 });

    const companyIdStr = auth.company._id.toString();
    after(async () => {
      await notifyRealtime('/internal/rooms-updated', { companyId: companyIdStr });
    });

    return NextResponse.json({ role: serializeRole(updated) });
  } catch (err) {
    console.error('[PATCH /api/admin/roles/[roleId]]', err);
    return NextResponse.json({ error: 'Failed to update role' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ roleId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageRoles');
    if (forbidden) return forbidden;

    const { roleId } = await context.params;
    const role = await RoleModel.findOne({ _id: roleId, companyId: auth.company._id });
    if (!role) return NextResponse.json({ error: 'Role not found' }, { status: 404 });
    if (role.isSystemAdmin) {
      return NextResponse.json({ error: 'System administrator role cannot be deleted' }, { status: 400 });
    }

    const assignedCount = await MembershipModel.countDocuments({
      companyId: auth.company._id,
      roleId: role._id,
    });
    if (assignedCount > 0) {
      return NextResponse.json(
        { error: `Reassign ${assignedCount} employee(s) before deleting this role` },
        { status: 409 },
      );
    }

    const companyId = auth.company._id;
    await RoleModel.deleteOne({ _id: role._id, companyId });

    after(async () => {
      await Promise.all([
        RoomPermissionModel.deleteMany({
          companyId,
          targetType: 'ROLE',
          targetId: role._id,
        }).catch(() => {}),
        notifyRealtime('/internal/rooms-updated', { companyId: companyId.toString() }),
      ]);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/roles/[roleId]]', err);
    return NextResponse.json({ error: 'Failed to delete role' }, { status: 500 });
  }
}
