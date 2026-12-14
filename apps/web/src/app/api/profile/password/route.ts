import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { UserModel, hashPassword, verifyPassword } from '@vo/db';
import { getAuthContext, issueSessionCookies } from '@/lib/auth';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
  revokeOtherSessions: z.boolean().optional().default(true),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rl = await checkRateLimit({
      bucket: 'profile-change-password',
      identifier: auth.user._id.toString(),
      limit: 8,
      windowSeconds: 900,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid password input' },
        { status: 400 },
      );
    }

    const { currentPassword, newPassword, revokeOtherSessions } = parsed.data;
    const valid = await verifyPassword(currentPassword, auth.user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: 'New password must be different from your current password' },
        { status: 400 },
      );
    }

    const nextHash = await hashPassword(newPassword);
    auth.user.passwordHash = nextHash;

    if (revokeOtherSessions) {
      auth.user.refreshTokenHashes = [];
      await UserModel.updateOne(
        { _id: auth.user._id },
        { $set: { passwordHash: nextHash, refreshTokenHashes: [] } },
      );
      await issueSessionCookies({
        user: auth.user,
        companyId: auth.company._id,
        membershipId: auth.membership._id,
        userAgent: request.headers.get('user-agent') ?? '',
      });
    } else {
      await UserModel.updateOne({ _id: auth.user._id }, { $set: { passwordHash: nextHash } });
    }

    return NextResponse.json({
      ok: true,
      message: revokeOtherSessions
        ? 'Password updated and all other devices signed out.'
        : 'Password updated successfully.',
    });
  } catch (err) {
    console.error('[POST /api/profile/password]', err);
    return NextResponse.json({ error: 'Failed to update password' }, { status: 500 });
  }
}

/**
 * Revoke all other signed-in devices/sessions while keeping the current device logged in.
 */
export async function DELETE(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const rl = await checkRateLimit({
      bucket: 'profile-revoke-sessions',
      identifier: auth.user._id.toString(),
      limit: 10,
      windowSeconds: 900,
    });
    if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

    auth.user.refreshTokenHashes = [];
    await UserModel.updateOne({ _id: auth.user._id }, { $set: { refreshTokenHashes: [] } });
    await issueSessionCookies({
      user: auth.user,
      companyId: auth.company._id,
      membershipId: auth.membership._id,
      userAgent: request.headers.get('user-agent') ?? '',
    });

    return NextResponse.json({
      ok: true,
      message: 'Signed out all other devices. Your current session remains active.',
    });
  } catch (err) {
    console.error('[DELETE /api/profile/password]', err);
    return NextResponse.json({ error: 'Failed to sign out other devices' }, { status: 500 });
  }
}
