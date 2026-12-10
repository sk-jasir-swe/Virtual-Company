import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, HrPolicyDocModel } from '@vo/db';
import { upsertHrPolicySchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { serializeHrPolicyDoc } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const docs = await HrPolicyDocModel.find({ companyId: auth.company._id }).sort({ updatedAt: -1 });
    return NextResponse.json({ policies: docs.map(serializeHrPolicyDoc) });
  } catch (err) {
    console.error('[GET /api/hrms/policies]', err);
    return NextResponse.json({ error: 'Failed to load HR policies' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = upsertHrPolicySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid policy payload' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    let doc;
    if (parsed.data.id) {
      doc = await HrPolicyDocModel.findOneAndUpdate(
        { _id: parsed.data.id, companyId },
        {
          $set: {
            title: parsed.data.title,
            category: parsed.data.category,
            version: parsed.data.version,
            summary: parsed.data.summary,
            content: parsed.data.content,
            effectiveDate: parsed.data.effectiveDate,
            updatedByName: auth.user.fullName,
          },
        },
        { new: true },
      );
      if (!doc) return NextResponse.json({ error: 'Policy not found' }, { status: 404 });
    } else {
      doc = await HrPolicyDocModel.create({
        companyId,
        title: parsed.data.title,
        category: parsed.data.category,
        version: parsed.data.version,
        summary: parsed.data.summary,
        content: parsed.data.content,
        effectiveDate: parsed.data.effectiveDate,
        updatedByName: auth.user.fullName,
      });
    }

    await AuditLogModel.create({
      companyId,
      actorMembershipId: auth.membership._id,
      action: 'HR_POLICY_SAVED',
      targetType: 'HrPolicyDoc',
      targetId: doc._id.toString(),
      metadata: { title: doc.title, version: doc.version, category: doc.category },
    });

    return NextResponse.json({ ok: true, policy: serializeHrPolicyDoc(doc) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/hrms/policies]', err);
    return NextResponse.json({ error: 'Failed to save HR policy' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isHrmsManager(auth)) {
    return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Policy id required' }, { status: 400 });

  await HrPolicyDocModel.deleteOne({ _id: id, companyId: auth.company._id });
  return NextResponse.json({ ok: true });
}
