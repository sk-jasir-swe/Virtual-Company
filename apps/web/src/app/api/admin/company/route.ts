import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, CompanyModel } from '@vo/db';
import { updateCompanySettingsSchema } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { serializeCompany } from '@/lib/serializers';

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ company: serializeCompany(auth.company) });
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const forbidden = requirePermissionOr403(auth, 'manageCompany');
    if (forbidden) return forbidden;

    const body = await request.json();
    const parsed = updateCompanySettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid company settings' },
        { status: 400 },
      );
    }

    const update: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) update.name = parsed.data.name;
    if (parsed.data.logoUrl !== undefined) update.logoUrl = parsed.data.logoUrl;
    if (parsed.data.settings) {
      for (const [k, v] of Object.entries(parsed.data.settings)) {
        if (v === undefined) continue;
        if ((k === 'attendance' || k === 'integrations') && v && typeof v === 'object') {
          for (const [subK, subV] of Object.entries(v)) {
            if (subV !== undefined) {
              update[`settings.${k}.${subK}`] = subV;
            }
          }
        } else {
          update[`settings.${k}`] = v;
        }
      }
    }

    const updated = await CompanyModel.findByIdAndUpdate(
      auth.company._id,
      { $set: update },
      { new: true },
    );
    if (!updated) return NextResponse.json({ error: 'Company not found' }, { status: 404 });

    await Promise.all([
      AuditLogModel.create({
        companyId: auth.company._id,
        actorMembershipId: auth.membership._id,
        action: 'COMPANY_SETTINGS_UPDATED',
        targetType: 'Company',
        targetId: auth.company._id.toString(),
        metadata: parsed.data,
      }),
      notifyRealtime('/internal/rooms-updated', { companyId: auth.company._id.toString() }),
    ]);

    return NextResponse.json({ company: serializeCompany(updated) });
  } catch (err) {
    console.error('[PATCH /api/admin/company]', err);
    return NextResponse.json({ error: 'Failed to update company settings' }, { status: 500 });
  }
}
