import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, CompanyAssetModel, MembershipModel, UserModel } from '@vo/db';
import { createAssetSchema, updateAssetSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { serializeCompanyAsset } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const companyId = auth.company._id;
    const canManage = isHrmsManager(auth);
    const query: Record<string, unknown> = { companyId };
    if (!canManage) query.assignedMembershipId = auth.membership._id;

    const [assets, memberships] = await Promise.all([
      CompanyAssetModel.find(query).sort({ createdAt: -1 }),
      MembershipModel.find({ companyId }),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];
    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const nameByMemId = new Map<string, string>();
    for (const m of memberships) {
      const u = userById.get(m.userId.toString());
      if (u) nameByMemId.set(m._id.toString(), u.fullName);
    }

    return NextResponse.json({
      assets: assets.map((a) =>
        serializeCompanyAsset(
          a,
          a.assignedMembershipId ? (nameByMemId.get(a.assignedMembershipId.toString()) ?? null) : null,
        ),
      ),
    });
  } catch (err) {
    console.error('[GET /api/hrms/assets]', err);
    return NextResponse.json({ error: 'Failed to load company assets' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = createAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid asset details' },
        { status: 400 },
      );
    }

    const assignedId = parsed.data.assignedMembershipId || null;
    const created = await CompanyAssetModel.create({
      companyId: auth.company._id,
      assetTag: parsed.data.assetTag,
      name: parsed.data.name,
      category: parsed.data.category,
      serialNumber: parsed.data.serialNumber,
      condition: parsed.data.condition,
      status: assignedId ? 'ASSIGNED' : 'AVAILABLE',
      assignedMembershipId: assignedId,
      assignedAt: assignedId ? new Date() : null,
      notes: parsed.data.notes,
    });

    await AuditLogModel.create({
      companyId: auth.company._id,
      actorMembershipId: auth.membership._id,
      action: 'ASSET_CREATED',
      targetType: 'CompanyAsset',
      targetId: created._id.toString(),
      metadata: { assetTag: created.assetTag, name: created.name, assignedId },
    });

    return NextResponse.json({ ok: true, asset: serializeCompanyAsset(created) }, { status: 201 });
  } catch (err) {
    const msg =
      err instanceof Error && err.message.includes('E11000')
        ? 'An asset with this Asset Tag already exists'
        : 'Failed to add asset';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = updateAssetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid asset update' },
        { status: 400 },
      );
    }

    const asset = await CompanyAssetModel.findOne({
      _id: parsed.data.id,
      companyId: auth.company._id,
    });
    if (!asset) return NextResponse.json({ error: 'Asset not found' }, { status: 404 });

    if (parsed.data.name !== undefined) asset.name = parsed.data.name;
    if (parsed.data.condition !== undefined) asset.condition = parsed.data.condition;
    if (parsed.data.notes !== undefined) asset.notes = parsed.data.notes;

    if (parsed.data.assignedMembershipId !== undefined) {
      const nextAssignee = parsed.data.assignedMembershipId || null;
      asset.assignedMembershipId = nextAssignee as unknown as typeof asset.assignedMembershipId;
      asset.assignedAt = nextAssignee ? new Date() : null;
      asset.status = nextAssignee ? 'ASSIGNED' : parsed.data.status ?? 'AVAILABLE';
    } else if (parsed.data.status !== undefined) {
      asset.status = parsed.data.status;
      if (parsed.data.status === 'AVAILABLE' || parsed.data.status === 'RETIRED') {
        asset.assignedMembershipId = null;
        asset.assignedAt = null;
      }
    }

    await asset.save();
    return NextResponse.json({ ok: true, asset: serializeCompanyAsset(asset) });
  } catch (err) {
    console.error('[PATCH /api/hrms/assets]', err);
    return NextResponse.json({ error: 'Failed to update asset' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isHrmsManager(auth)) {
    return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Asset id required' }, { status: 400 });

  await CompanyAssetModel.deleteOne({ _id: id, companyId: auth.company._id });
  return NextResponse.json({ ok: true });
}
