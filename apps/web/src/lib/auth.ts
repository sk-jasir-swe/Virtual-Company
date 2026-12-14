import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SignJWT, jwtVerify } from 'jose';
import type { Types } from 'mongoose';
import {
  CompanyModel,
  DepartmentModel,
  MembershipModel,
  RoleModel,
  UserModel,
  connectDB,
  ensureRootEnvLoaded,
  generateOpaqueToken,
  hashOpaqueToken,
  type CompanyDoc,
  type DepartmentDoc,
  type MembershipDoc,
  type RoleDoc,
  type UserDoc,
} from '@vo/db';
import { hasWorkspacePermission } from '@vo/rbac';
import type { WorkspacePermissions } from '@vo/shared';

const ACCESS_COOKIE = 'vo_access';
const REFRESH_COOKIE = 'vo_refresh';

const ACCESS_TTL_SECONDS = 60 * 60 * 2; // 2 hours
const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

let warnedShortJwtSecret = false;

function getAccessSecret(): Uint8Array {
  ensureRootEnvLoaded();
  const configured = process.env.JWT_ACCESS_SECRET?.trim();
  if (process.env.NODE_ENV === 'production') {
    if (!configured) {
      throw new Error('JWT_ACCESS_SECRET must be configured in production.');
    }
    if (configured.length < 32 && !warnedShortJwtSecret) {
      warnedShortJwtSecret = true;
      console.warn(
        '[Auth] JWT_ACCESS_SECRET is shorter than 32 characters. Rotate to a stronger secret (e.g. `openssl rand -hex 32`) when convenient.',
      );
    }
    return new TextEncoder().encode(configured);
  }
  return new TextEncoder().encode(
    configured || 'dev-only-access-secret-change-in-production-32chars',
  );
}

export interface AccessTokenClaims {
  userId: string;
  companyId: string;
  membershipId: string;
}

export async function signAccessToken(claims: AccessTokenClaims, expiresIn = '2h'): Promise<string> {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getAccessSecret());
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getAccessSecret());
    if (
      typeof payload.userId !== 'string' ||
      typeof payload.companyId !== 'string' ||
      typeof payload.membershipId !== 'string'
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      companyId: payload.companyId,
      membershipId: payload.membershipId,
    };
  } catch {
    return null;
  }
}

export async function issueSessionCookies(params: {
  user: UserDoc;
  companyId: Types.ObjectId | string;
  membershipId: Types.ObjectId | string;
  userAgent?: string;
}): Promise<{ accessToken: string }> {
  const claims: AccessTokenClaims = {
    userId: params.user._id.toString(),
    companyId: params.companyId.toString(),
    membershipId: params.membershipId.toString(),
  };

  const accessToken = await signAccessToken(claims, '2h');
  const rawRefresh = generateOpaqueToken(32);
  const refreshHash = hashOpaqueToken(rawRefresh);
  const refreshExpires = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

  // Prune expired refresh tokens & keep at most 10 active sessions
  const validTokens = (params.user.refreshTokenHashes ?? [])
    .filter((rt) => rt.expiresAt.getTime() > Date.now())
    .slice(-9);

  validTokens.push({
    tokenHash: refreshHash,
    expiresAt: refreshExpires,
    userAgent: (params.userAgent ?? '').slice(0, 120),
  });

  await UserModel.updateOne(
    { _id: params.user._id },
    { $set: { refreshTokenHashes: validTokens } },
  );

  const cookieStore = await cookies();
  const secure = process.env.NODE_ENV === 'production';

  cookieStore.set(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: ACCESS_TTL_SECONDS,
  });

  cookieStore.set(REFRESH_COOKIE, `${claims.userId}.${claims.companyId}.${rawRefresh}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: REFRESH_TTL_SECONDS,
  });

  return { accessToken };
}

export async function clearSessionCookies(): Promise<void> {
  const cookieStore = await cookies();
  const refreshRaw = cookieStore.get(REFRESH_COOKIE)?.value;

  if (refreshRaw) {
    const parts = refreshRaw.split('.');
    const userId = parts[0];
    const rawToken = parts[2];
    if (userId && rawToken) {
      try {
        await connectDB();
        const tokenHash = hashOpaqueToken(rawToken);
        await UserModel.updateOne(
          { _id: userId },
          { $pull: { refreshTokenHashes: { tokenHash } } },
        );
      } catch {
        // Best-effort cleanup
      }
    }
  }

  cookieStore.delete(ACCESS_COOKIE);
  cookieStore.delete(REFRESH_COOKIE);
}

export interface AuthContext {
  user: UserDoc;
  company: CompanyDoc;
  membership: MembershipDoc;
  role: RoleDoc;
  department: DepartmentDoc | null;
  realtimeToken: string;
}

/**
 * Zero-DB auth verification via the signed HTTP-only access cookie (~0.2ms).
 * Use `resolveAuthClaims()` when you want silent refresh fallback without DB queries on the hot path.
 */
export async function getFastAuthClaims(): Promise<AccessTokenClaims | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  if (!accessToken) return null;
  return verifyAccessToken(accessToken);
}

/**
 * Returns verified tenant/member claims in <1ms (zero MongoDB hits) when the access cookie is valid,
 * falling back to full DB refresh rotation only if the access cookie expired.
 */
export async function resolveAuthClaims(): Promise<AccessTokenClaims | null> {
  const fast = await getFastAuthClaims();
  if (fast) return fast;
  const full = await getAuthContext();
  if (!full) return null;
  return {
    userId: full.user._id.toString(),
    companyId: full.company._id.toString(),
    membershipId: full.membership._id.toString(),
  };
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;

  let claims: AccessTokenClaims | null = null;
  if (accessToken) {
    claims = await verifyAccessToken(accessToken);
  }

  if (!claims && !cookieStore.get(REFRESH_COOKIE)?.value) {
    return null;
  }

  await connectDB();

  // Fallback to refresh cookie rotation if access token expired
  if (!claims) {
    const refreshRaw = cookieStore.get(REFRESH_COOKIE)?.value;
    if (!refreshRaw) return null;
    const [userId, companyId, rawToken] = refreshRaw.split('.');
    if (!userId || !companyId || !rawToken) return null;

    const user = await UserModel.findById(userId);
    if (!user) return null;

    const tokenHash = hashOpaqueToken(rawToken);
    const matching = user.refreshTokenHashes.find(
      (rt) => rt.tokenHash === tokenHash && rt.expiresAt.getTime() > Date.now(),
    );
    if (!matching) return null;

    const membership = await MembershipModel.findOne({
      companyId,
      userId: user._id,
      statusState: 'ACTIVE',
    });
    if (!membership) return null;

    claims = {
      userId: user._id.toString(),
      companyId,
      membershipId: membership._id.toString(),
    };

    // Silently refresh access cookie (guarded because Server Components cannot mutate cookies)
    const newAccess = await signAccessToken(claims, '2h');
    try {
      cookieStore.set(ACCESS_COOKIE, newAccess, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: ACCESS_TTL_SECONDS,
      });
    } catch {
      // Server Components cannot set cookies; the next Route Handler request refreshes it cleanly.
    }
  }

  const [user, company, membership] = await Promise.all([
    UserModel.findById(claims.userId).select('-passwordHash -refreshTokenHashes'),
    CompanyModel.findById(claims.companyId),
    MembershipModel.findOne({
      _id: claims.membershipId,
      companyId: claims.companyId,
      userId: claims.userId,
    }),
  ]);

  if (!user || !company || !membership || membership.statusState !== 'ACTIVE') {
    return null;
  }

  const [role, department] = await Promise.all([
    RoleModel.findOne({ _id: membership.roleId, companyId: company._id }),
    membership.departmentId
      ? DepartmentModel.findOne({ _id: membership.departmentId, companyId: company._id })
      : Promise.resolve(null),
  ]);

  if (!role) return null;

  const realtimeToken = await signAccessToken(
    {
      userId: user._id.toString(),
      companyId: company._id.toString(),
      membershipId: membership._id.toString(),
    },
    '4h',
  );

  return { user, company, membership, role, department, realtimeToken };
}

export function requirePermissionOr403(
  auth: AuthContext,
  permission: keyof WorkspacePermissions,
): NextResponse | null {
  const allowed = hasWorkspacePermission(
    {
      statusState: auth.membership.statusState,
      isSystemAdmin: auth.role.isSystemAdmin,
      workspacePermissions: auth.role.workspacePermissions,
    },
    permission,
  );
  if (!allowed) {
    return NextResponse.json(
      { error: `Missing required workspace permission: ${permission}` },
      { status: 403 },
    );
  }
  return null;
}

import {
  broadcastRoomsUpdated,
  enforceRoomPermissionChanges,
  evictSuspendedMember,
} from './accessEvaluator';

/**
 * Propagates admin mutations (room changes, permission revocations, member suspensions)
 * directly through Redis Pub/Sub and LiveKit SFU eviction — 100% serverless Vercel-native.
 */
export async function notifyRealtime(
  path: '/internal/rooms-updated' | '/internal/revoke-member' | '/internal/permissions-updated',
  body: Record<string, unknown>,
): Promise<void> {
  const companyId = typeof body.companyId === 'string' ? body.companyId : '';
  if (!companyId) return;

  try {
    if (path === '/internal/rooms-updated') {
      await broadcastRoomsUpdated(companyId);
    } else if (path === '/internal/permissions-updated') {
      const roomId = typeof body.roomId === 'string' ? body.roomId : undefined;
      await enforceRoomPermissionChanges(companyId, roomId);
    } else if (path === '/internal/revoke-member') {
      const membershipId = typeof body.membershipId === 'string' ? body.membershipId : '';
      const reason =
        typeof body.reason === 'string' ? body.reason : 'Workspace access revoked.';
      if (membershipId) {
        await evictSuspendedMember(companyId, membershipId, reason);
      }
    }
  } catch (err) {
    console.error('[notifyRealtime]', err);
  }
}
