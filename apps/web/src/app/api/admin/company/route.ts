import { after, NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, CompanyModel } from '@vo/db';
import { updateCompanySettingsSchema } from '@vo/shared';
import { getAuthContext, notifyRealtime, requirePermissionOr403 } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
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

    const body = await request.json();
    const parsed = updateCompanySettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid company settings' },
        { status: 400 },
      );
    }

    // HR / Managers / CEO can update attendance & HRMS settings; full company edits require manageCompany
    const settingKeys = parsed.data.settings ? Object.keys(parsed.data.settings) : [];
    const onlyHrmsOrAttendance =
      parsed.data.name === undefined &&
      parsed.data.logoUrl === undefined &&
      settingKeys.length > 0 &&
      settingKeys.every((k) => k === 'attendance' || k === 'hrms');

    if (onlyHrmsOrAttendance) {
      if (!isHrmsManager(auth)) {
        return NextResponse.json(
          { error: 'HR, Manager, or CEO role required to update attendance & HRMS policies' },
          { status: 403 },
        );
      }
    } else {
      const forbidden = requirePermissionOr403(auth, 'manageCompany');
      if (forbidden) return forbidden;
    }

    const update: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) update.name = parsed.data.name;
    if (parsed.data.logoUrl !== undefined) update.logoUrl = parsed.data.logoUrl;
    if (parsed.data.settings) {
      for (const [k, v] of Object.entries(parsed.data.settings)) {
        if (v === undefined) continue;
        if (
          (k === 'attendance' || k === 'integrations' || k === 'hrms') &&
          v &&
          typeof v === 'object'
        ) {
          for (const [subK, subV] of Object.entries(v)) {
            if (subV === undefined) continue;
            if (k === 'hrms' && subK === 'leaveQuotas' && subV && typeof subV === 'object') {
              for (const [qK, qV] of Object.entries(subV as Record<string, unknown>)) {
                if (qV !== undefined) {
                  update[`settings.hrms.leaveQuotas.${qK}`] = qV;
                }
              }
            } else {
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

    const companyId = auth.company._id;
    const actorMembershipId = auth.membership._id;
    after(async () => {
      await Promise.all([
        AuditLogModel.create({
          companyId,
          actorMembershipId,
          action: 'COMPANY_SETTINGS_UPDATED',
          targetType: 'Company',
          targetId: companyId.toString(),
          metadata: parsed.data,
        }).catch(() => {}),
        notifyRealtime('/internal/rooms-updated', { companyId: companyId.toString() }),
      ]);
    });

    return NextResponse.json({ company: serializeCompany(updated) });
  } catch (err) {
    console.error('[PATCH /api/admin/company]', err);
    return NextResponse.json({ error: 'Failed to update company settings' }, { status: 500 });
  }
}
