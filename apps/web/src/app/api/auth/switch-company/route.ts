import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { CompanyModel, MembershipModel } from '@vo/db';
import { getAuthContext, issueSessionCookies } from '@/lib/auth';
import { serializeCompany } from '@/lib/serializers';

const switchSchema = z.object({
  companySlug: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = switchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'companySlug is required' }, { status: 400 });
    }

    const targetCompany = await CompanyModel.findOne({
      slug: parsed.data.companySlug.toLowerCase(),
    });
    if (!targetCompany) {
      return NextResponse.json({ error: 'Workspace not found' }, { status: 404 });
    }

    const membership = await MembershipModel.findOne({
      companyId: targetCompany._id,
      userId: auth.user._id,
      statusState: 'ACTIVE',
    });
    if (!membership) {
      return NextResponse.json({ error: 'You do not belong to this workspace' }, { status: 403 });
    }

    await issueSessionCookies({
      user: auth.user,
      companyId: targetCompany._id,
      membershipId: membership._id,
      userAgent: request.headers.get('user-agent') ?? '',
    });

    return NextResponse.json({ company: serializeCompany(targetCompany) });
  } catch (err) {
    console.error('[POST /api/auth/switch-company]', err);
    return NextResponse.json({ error: 'Failed to switch workspace' }, { status: 500 });
  }
}
