import { NextRequest, NextResponse } from 'next/server';
import { ShiftTemplateModel, type ShiftTemplateDoc } from '@vo/db';
import { shiftTemplateSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { serializeShiftTemplate } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const shifts = await ShiftTemplateModel.find({ companyId: auth.company._id })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean();

    return NextResponse.json({
      shifts: shifts.map((s) => serializeShiftTemplate(s as unknown as ShiftTemplateDoc)),
    });
  } catch (err) {
    console.error('[GET /api/hrms/shifts]', err);
    return NextResponse.json({ error: 'Failed to load shift roster' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO role required' }, { status: 403 });
    }

    const parsed = shiftTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid shift details' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    if (parsed.data.isDefault) {
      await ShiftTemplateModel.updateMany({ companyId }, { $set: { isDefault: false } });
    }

    // Remove newly assigned members from any other shift so each employee belongs to at most 1 active shift
    if (parsed.data.assignedMembershipIds.length > 0) {
      await ShiftTemplateModel.updateMany(
        { companyId },
        { $pull: { assignedMembershipIds: { $in: parsed.data.assignedMembershipIds } } },
      );
    }

    const created = await ShiftTemplateModel.create({
      companyId,
      ...parsed.data,
    });

    return NextResponse.json({ shift: serializeShiftTemplate(created) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/hrms/shifts]', err);
    return NextResponse.json({ error: 'Failed to create shift' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO role required' }, { status: 403 });
    }

    const id = typeof body?.id === 'string' ? body.id : '';
    if (!id) return NextResponse.json({ error: 'Shift id required' }, { status: 400 });

    const parsed = shiftTemplateSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid shift update' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    if (parsed.data.isDefault) {
      await ShiftTemplateModel.updateMany({ companyId }, { $set: { isDefault: false } });
    }
    if (parsed.data.assignedMembershipIds && parsed.data.assignedMembershipIds.length > 0) {
      await ShiftTemplateModel.updateMany(
        { companyId, _id: { $ne: id } },
        { $pull: { assignedMembershipIds: { $in: parsed.data.assignedMembershipIds } } },
      );
    }

    const updated = await ShiftTemplateModel.findOneAndUpdate(
      { _id: id, companyId },
      { $set: parsed.data },
      { new: true },
    );
    if (!updated) return NextResponse.json({ error: 'Shift not found' }, { status: 404 });

    return NextResponse.json({ shift: serializeShiftTemplate(updated) });
  } catch (err) {
    console.error('[PATCH /api/hrms/shifts]', err);
    return NextResponse.json({ error: 'Failed to update shift' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO role required' }, { status: 403 });
    }

    const id = request.nextUrl.searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Shift id required' }, { status: 400 });

    await ShiftTemplateModel.deleteOne({ _id: id, companyId: auth.company._id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[DELETE /api/hrms/shifts]', err);
    return NextResponse.json({ error: 'Failed to delete shift' }, { status: 500 });
  }
}
