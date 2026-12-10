import { after, NextRequest, NextResponse } from 'next/server';
import {
  AuditLogModel,
  DepartmentModel,
  MembershipModel,
  RoleModel,
  RoomPermissionModel,
  UserModel,
} from '@vo/db';
import { updateMemberSchema } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { serializeMembership } from '@/lib/serializers';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ membershipId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageEmployees');
    if (forbidden) return forbidden;

    const { membershipId } = await context.params;
    const body = await request.json();
    const parsed = updateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid member update' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const [target, roleExists] = await Promise.all([
      MembershipModel.findOne({ _id: membershipId, companyId }),
      parsed.data.roleId
        ? RoleModel.exists({ _id: parsed.data.roleId, companyId })
        : Promise.resolve(true),
    ]);
    if (!target) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

    if (
      target.userId.toString() === auth.company.ownerUserId.toString() &&
      parsed.data.statusState === 'SUSPENDED'
    ) {
      return NextResponse.json({ error: 'Workspace owner cannot be suspended' }, { status: 400 });
    }

    if (!roleExists) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
    }

    const updated = await MembershipModel.findOneAndUpdate(
      { _id: membershipId, companyId },
      { $set: parsed.data },
      { new: true },
    );
    if (!updated) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });

    const [user, role, dept] = await Promise.all([
      UserModel.findById(updated.userId).select('-passwordHash -refreshTokenHashes'),
      RoleModel.findOne({ _id: updated.roleId, companyId }),
      updated.departmentId
        ? DepartmentModel.findOne({ _id: updated.departmentId, companyId })
        : Promise.resolve(null),
    ]);

    const actorMembershipId = auth.membership._id;
    const isSuspended = parsed.data.statusState === 'SUSPENDED';
    after(async () => {
      await Promise.all([
        AuditLogModel.create({
          companyId,
          actorMembershipId,
          action: 'MEMBER_UPDATED',
          targetType: 'Membership',
          targetId: membershipId,
          metadata: parsed.data,
        }).catch(() => {}),
        isSuspended
          ? notifyRealtime('/internal/revoke-member', {
              companyId: companyId.toString(),
              membershipId,
              reason: 'Your workspace access has been suspended by an administrator.',
            })
          : notifyRealtime('/internal/permissions-updated', {
              companyId: companyId.toString(),
            }),
      ]);
    });

    return NextResponse.json({
      member: user ? serializeMembership(updated, user, role, dept) : null,
    });
  } catch (err) {
    console.error('[PATCH /api/admin/members/[membershipId]]', err);
    return NextResponse.json({ error: 'Failed to update employee' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ membershipId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageEmployees');
    if (forbidden) return forbidden;

    const { membershipId } = await context.params;
    const companyId = auth.company._id;

    const target = await MembershipModel.findOne({ _id: membershipId, companyId });
    if (!target) return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
    if (target.userId.toString() === auth.company.ownerUserId.toString()) {
      return NextResponse.json({ error: 'Workspace owner cannot be removed' }, { status: 400 });
    }

    await MembershipModel.deleteOne({ _id: target._id, companyId });

    after(async () => {
      await Promise.all([
        RoomPermissionModel.deleteMany({
          companyId,
          targetType: 'MEMBERSHIP',
          targetId: target._id,
        }).catch(() => {}),
        notifyRealtime('/internal/revoke-member', {
          companyId: companyId.toString(),
          membershipId,
          reason: 'You have been removed from this workspace.',
        }),
      ]);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/members/[membershipId]]', err);
    return NextResponse.json({ error: 'Failed to remove employee' }, { status: 500 });
  }
}
