import { after, NextRequest, NextResponse } from 'next/server';
import { DepartmentModel, MembershipModel } from '@vo/db';
import { createDepartmentSchema } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { serializeDepartment } from '@/lib/serializers';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ departmentId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageEmployees');
    if (forbidden) return forbidden;

    const { departmentId } = await context.params;
    const body = await request.json();
    const parsed = createDepartmentSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid department update' },
        { status: 400 },
      );
    }

    const updated = await DepartmentModel.findOneAndUpdate(
      { _id: departmentId, companyId: auth.company._id },
      { $set: parsed.data },
      { new: true },
    );
    if (!updated) return NextResponse.json({ error: 'Department not found' }, { status: 404 });

    const companyIdStr = auth.company._id.toString();
    after(async () => {
      await notifyRealtime('/internal/rooms-updated', { companyId: companyIdStr });
    });

    return NextResponse.json({ department: serializeDepartment(updated) });
  } catch (err) {
    console.error('[PATCH /api/admin/departments/[departmentId]]', err);
    return NextResponse.json({ error: 'Failed to update department' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ departmentId: string }> },
) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageEmployees');
    if (forbidden) return forbidden;

    const { departmentId } = await context.params;
    const companyId = auth.company._id;
    await DepartmentModel.deleteOne({ _id: departmentId, companyId });

    after(async () => {
      await Promise.all([
        MembershipModel.updateMany(
          { companyId, departmentId },
          { $set: { departmentId: null } },
        ).catch(() => {}),
        notifyRealtime('/internal/rooms-updated', { companyId: companyId.toString() }),
      ]);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/admin/departments/[departmentId]]', err);
    return NextResponse.json({ error: 'Failed to delete department' }, { status: 500 });
  }
}
