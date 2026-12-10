import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, CompanyHolidayModel } from '@vo/db';
import { createHolidaySchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeCompanyHoliday } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const holidays = await CompanyHolidayModel.find({ companyId: auth.company._id }).sort({ date: 1 });
  return NextResponse.json({ holidays: holidays.map(serializeCompanyHoliday) });
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO role required' }, { status: 403 });
    }

    const parsed = createHolidaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid holiday payload' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const holiday = await CompanyHolidayModel.findOneAndUpdate(
      { companyId, date: parsed.data.date },
      { $set: { name: parsed.data.name, isOptional: parsed.data.isOptional } },
      { upsert: true, new: true },
    );

    await Promise.all([
      AuditLogModel.create({
        companyId,
        actorMembershipId: auth.membership._id,
        action: 'HOLIDAY_UPSERTED',
        targetType: 'CompanyHoliday',
        targetId: holiday._id.toString(),
        metadata: { date: holiday.date, name: holiday.name },
      }),
      publishCompanyEvent(companyId.toString(), {
        type: 'attendance:updated',
        payload: { holidayDate: holiday.date },
      }),
    ]);

    return NextResponse.json({ ok: true, holiday: serializeCompanyHoliday(holiday) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/admin/holidays]', err);
    return NextResponse.json({ error: 'Failed to save holiday' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!isHrmsManager(auth)) {
    return NextResponse.json({ error: 'HR, Manager, or CEO role required' }, { status: 403 });
  }

  const holidayId = request.nextUrl.searchParams.get('id');
  if (!holidayId) return NextResponse.json({ error: 'Holiday id is required' }, { status: 400 });

  await CompanyHolidayModel.deleteOne({ _id: holidayId, companyId: auth.company._id });
  await publishCompanyEvent(auth.company._id.toString(), {
    type: 'attendance:updated',
    payload: { holidayDeleted: holidayId },
  });

  return NextResponse.json({ ok: true });
}
