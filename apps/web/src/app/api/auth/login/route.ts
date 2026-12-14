import { NextRequest, NextResponse } from 'next/server';
import {
  CompanyModel,
  MembershipModel,
  UserModel,
  connectDB,
  verifyPassword,
} from '@vo/db';
import { loginSchema } from '@vo/shared';
import { issueSessionCookies } from '@/lib/auth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import { serializeCompany, serializeUser } from '@/lib/serializers';

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimit({
      bucket: 'auth-login',
      identifier: getClientIp(request),
      limit: 20,
      windowSeconds: 300,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid login credentials' },
        { status: 400 },
      );
    }

    await connectDB();

    const { email, password, companySlug } = parsed.data;
    const user = await UserModel.findOne({ email });
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const memberships = await MembershipModel.find(
      { userId: user._id, statusState: 'ACTIVE' },
      null,
      { _allowUnscoped: true } as Record<string, unknown>,
    );

    if (memberships.length === 0) {
      return NextResponse.json(
        { error: 'No active company workspace found for this account' },
        { status: 403 },
      );
    }

    let selectedMembership = memberships[0]!;
    let selectedCompany = await CompanyModel.findById(selectedMembership.companyId);

    if (companySlug) {
      const targetCompany = await CompanyModel.findOne({ slug: companySlug.toLowerCase() });
      if (targetCompany) {
        const match = memberships.find(
          (m) => m.companyId.toString() === targetCompany._id.toString(),
        );
        if (match) {
          selectedMembership = match;
          selectedCompany = targetCompany;
        }
      }
    }

    if (!selectedCompany) {
      return NextResponse.json({ error: 'Company workspace not found' }, { status: 404 });
    }

    await issueSessionCookies({
      user,
      companyId: selectedCompany._id,
      membershipId: selectedMembership._id,
      userAgent: request.headers.get('user-agent') ?? '',
    });

    return NextResponse.json({
      user: serializeUser(user),
      company: serializeCompany(selectedCompany),
    });
  } catch (err) {
    console.error('[POST /api/auth/login]', err);
    const name = err instanceof Error ? err.name : '';
    const msg = err instanceof Error ? err.message : '';
    if (
      name.includes('Mongo') ||
      msg.includes('ECONNREFUSED') ||
      msg.includes('ENOTFOUND') ||
      msg.includes('Server selection timed out')
    ) {
      return NextResponse.json(
        { error: 'Unable to connect to the workspace database. Please check database status and try again.' },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: 'Authentication failed' }, { status: 500 });
  }
}
