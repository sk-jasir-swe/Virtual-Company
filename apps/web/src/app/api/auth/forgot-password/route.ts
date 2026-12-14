import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { UserModel, connectDB, generateOpaqueToken, hashOpaqueToken } from '@vo/db';
import { sendPasswordResetEmail } from '@/lib/email';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid work email').toLowerCase(),
});

const RESET_TTL_MS = 30 * 60 * 1000; // 30 minutes

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimit({
      bucket: 'auth-forgot-password',
      identifier: getClientIp(request),
      limit: 6,
      windowSeconds: 900,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await request.json();
    const parsed = forgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Please enter a valid email address' },
        { status: 400 },
      );
    }

    await connectDB();

    const user = await UserModel.findOne({ email: parsed.data.email });
    let devResetUrl: string | undefined;

    if (user) {
      const rawToken = generateOpaqueToken(32);
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TTL_MS);

      user.passwordResetTokenHash = tokenHash;
      user.passwordResetExpiresAt = expiresAt;
      await user.save();

      const origin =
        process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || request.nextUrl.origin;
      const resetUrl = `${origin}/reset-password/${rawToken}`;

      const emailResult = await sendPasswordResetEmail({
        to: user.email,
        fullName: user.fullName,
        resetUrl,
      });

      if (!emailResult.delivered && process.env.NODE_ENV !== 'production') {
        devResetUrl = resetUrl;
      }
    }

    return NextResponse.json({
      ok: true,
      message:
        'If an account matches that email, we sent a password reset link (valid for 30 minutes).',
      ...(devResetUrl ? { devResetUrl } : {}),
    });
  } catch (err) {
    console.error('[POST /api/auth/forgot-password]', err);
    return NextResponse.json({ error: 'Unable to process reset request right now' }, { status: 500 });
  }
}
