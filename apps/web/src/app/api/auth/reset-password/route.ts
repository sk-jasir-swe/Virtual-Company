import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { UserModel, connectDB, hashOpaqueToken, hashPassword } from '@vo/db';
import { checkRateLimit, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';

const resetSchema = z.object({
  token: z.string().min(16, 'Invalid reset token'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export async function POST(request: NextRequest) {
  try {
    const rl = await checkRateLimit({
      bucket: 'auth-reset-password',
      identifier: getClientIp(request),
      limit: 10,
      windowSeconds: 900,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await request.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid password reset request' },
        { status: 400 },
      );
    }

    await connectDB();

    const tokenHash = hashOpaqueToken(parsed.data.token);
    const user = await UserModel.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'This reset link is invalid or has expired. Please request a new one.' },
        { status: 400 },
      );
    }

    user.passwordHash = await hashPassword(parsed.data.password);
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    // Revoke existing refresh sessions on password change
    user.refreshTokenHashes = [];
    await user.save();

    return NextResponse.json({
      ok: true,
      message: 'Password updated. You can now sign in with your new password.',
    });
  } catch (err) {
    console.error('[POST /api/auth/reset-password]', err);
    return NextResponse.json({ error: 'Unable to reset password right now' }, { status: 500 });
  }
}
