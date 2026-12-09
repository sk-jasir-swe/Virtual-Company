import { NextRequest, NextResponse } from 'next/server';
import { DepartmentModel } from '@vo/db';
import { createDepartmentSchema } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { serializeDepartment } from '@/lib/serializers';

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const departments = await DepartmentModel.find({ companyId: auth.company._id }).sort({ name: 1 });
  return NextResponse.json({ departments: departments.map(serializeDepartment) });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageEmployees');
    if (forbidden) return forbidden;

    const body = await request.json();
    const parsed = createDepartmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid department' },
        { status: 400 },
      );
    }

    const exists = await DepartmentModel.exists({
      companyId: auth.company._id,
      name: parsed.data.name,
    });
    if (exists) {
      return NextResponse.json({ error: 'Department already exists' }, { status: 409 });
    }

    const department = await DepartmentModel.create({
      companyId: auth.company._id,
      name: parsed.data.name,
      color: parsed.data.color,
      defaultRoomId: parsed.data.defaultRoomId ?? null,
    });

    await notifyRealtime('/internal/rooms-updated', { companyId: auth.company._id.toString() });

    return NextResponse.json({ department: serializeDepartment(department) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/admin/departments]', err);
    return NextResponse.json({ error: 'Failed to create department' }, { status: 500 });
  }
}
