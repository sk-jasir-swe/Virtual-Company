import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, RoleModel } from '@vo/db';
import { createRoleSchema, slugify } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { serializeRole } from '@/lib/serializers';

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const roles = await RoleModel.find({ companyId: auth.company._id }).sort({ hierarchyLevel: -1 });
  return NextResponse.json({ roles: roles.map(serializeRole) });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageRoles');
    if (forbidden) return forbidden;

    const body = await request.json();
    const parsed = createRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid role payload' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const baseSlug = slugify(parsed.data.name) || 'role';
    let slug = baseSlug;
    let i = 1;
    while (await RoleModel.exists({ companyId, slug })) {
      i += 1;
      slug = `${baseSlug}-${i}`;
    }

    if (parsed.data.isDefault) {
      await RoleModel.updateMany({ companyId }, { $set: { isDefault: false } });
    }

    const role = await RoleModel.create({
      companyId,
      name: parsed.data.name,
      slug,
      isSystemAdmin: false,
      isDefault: parsed.data.isDefault,
      hierarchyLevel: parsed.data.hierarchyLevel,
      workspacePermissions: parsed.data.workspacePermissions ?? {
        manageCompany: false,
        manageEmployees: false,
        manageRoles: false,
        manageRooms: false,
        managePermissions: false,
        viewLiveDashboard: false,
      },
    });

    await Promise.all([
      AuditLogModel.create({
        companyId,
        actorMembershipId: auth.membership._id,
        action: 'ROLE_CREATED',
        targetType: 'Role',
        targetId: role._id.toString(),
        metadata: { name: role.name },
      }),
      notifyRealtime('/internal/rooms-updated', { companyId: companyId.toString() }),
    ]);

    return NextResponse.json({ role: serializeRole(role) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/admin/roles]', err);
    return NextResponse.json({ error: 'Failed to create role' }, { status: 500 });
  }
}
