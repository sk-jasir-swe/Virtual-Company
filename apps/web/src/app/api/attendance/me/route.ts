import { NextResponse } from 'next/server';
import { AttendanceRecordModel, CompanyModel, connectDB } from '@vo/db';
import { resolveAuthClaims } from '@/lib/auth';
import {
  autoCloseStaleAttendanceRecords,
  formatDateInTimezone,
  getCompanyAttendanceSettings,
} from '@/lib/attendance';
import { getPresence } from '@/lib/realtimeState';
import { serializeAttendanceRecord } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { companyId, membershipId } = claims;
    await connectDB();

    const [company, livePresence] = await Promise.all([
      CompanyModel.findById(companyId),
      getPresence(companyId, membershipId),
    ]);
    if (!company) return NextResponse.json({ error: 'Company not found' }, { status: 404 });

    const settings = getCompanyAttendanceSettings(company);
    const now = new Date();
    const todayDate = formatDateInTimezone(now, settings.timezone);

    const onlineSet = new Set<string>();
    if (livePresence?.online) {
      onlineSet.add(membershipId);
    }

    // Reconcile any stale/missed clock-out sessions for this employee
    await autoCloseStaleAttendanceRecords({
      companyId,
      settings,
      onlineMembershipIds: onlineSet,
      membershipId,
      now,
    });

    const recentDocs = await AttendanceRecordModel.find({ companyId, membershipId })
      .sort({ date: -1 })
      .limit(15);

    const recent = recentDocs.map((doc) => serializeAttendanceRecord(doc, undefined, now));
    const today = recent.find((r) => r.date === todayDate) ?? null;

    return NextResponse.json({
      today,
      recent,
      settings,
      todayDate,
    });
  } catch (err) {
    console.error('[GET /api/attendance/me]', err);
    return NextResponse.json({ error: 'Failed to load attendance' }, { status: 500 });
  }
}
