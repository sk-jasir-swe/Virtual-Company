import { NextRequest, NextResponse } from 'next/server';
import {
  UserModel,
  connectDB,
  hashPassword,
  provisionCompanyWorkspace,
} from '@vo/db';
import { registerWorkspaceSchema } from '@vo/shared';
import { issueSessionCookies } from '@/lib/auth';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import { serializeCompany, serializeUser } from '@/lib/serializers';

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimit({
      bucket: 'auth-register',
      identifier: getClientIp(request),
      limit: 10,
      windowSeconds: 600,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);
    const body = await request.json();
    const parsed = registerWorkspaceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid registration payload' },
        { status: 400 },
      );
    }

    await connectDB();

    const { fullName, email, password, companyName, companySlug, jobTitle } = parsed.data;
    const existingUser = await UserModel.findOne({ email });
    if (existingUser) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Please sign in.' },
        { status: 409 },
      );
    }

    const passwordHash = await hashPassword(password);
    const user = await UserModel.create({
      email,
      passwordHash,
      fullName,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      emailVerifiedAt: new Date(),
    });

    const provisioned = await provisionCompanyWorkspace({
      companyName,
      companySlug,
      ownerUserId: user._id,
      ownerJobTitle: jobTitle,
    });

    await issueSessionCookies({
      user,
      companyId: provisioned.company._id,
      membershipId: provisioned.ownerMembership._id,
      userAgent: request.headers.get('user-agent') ?? '',
    });

    return NextResponse.json(
      {
        user: serializeUser(user),
        company: serializeCompany(provisioned.company),
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/auth/register]', err);
    return NextResponse.json({ error: 'Unable to create workspace' }, { status: 500 });
  }
}
