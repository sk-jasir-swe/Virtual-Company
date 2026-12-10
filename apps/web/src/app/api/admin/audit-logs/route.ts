import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, MembershipModel, UserModel } from '@vo/db';
import { hasWorkspacePermission } from '@vo/rbac';
import { getAuthContext } from '@/lib/auth';
import { serializeAuditLog } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const allowed =
      auth.role.isSystemAdmin ||
      hasWorkspacePermission(
        {
          statusState: auth.membership.statusState,
          isSystemAdmin: auth.role.isSystemAdmin,
          workspacePermissions: auth.role.workspacePermissions,
        },
        'viewLiveDashboard',
      );
    if (!allowed) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const companyId = auth.company._id;
    const actionFilter = request.nextUrl.searchParams.get('action')?.trim();
    const limitParam = Number(request.nextUrl.searchParams.get('limit') ?? '80');
    const limit = Math.min(200, Math.max(10, Number.isFinite(limitParam) ? limitParam : 80));

    const query: Record<string, unknown> = { companyId };
    if (actionFilter && actionFilter !== 'ALL') {
      query.action = actionFilter;
    }

    const logs = await AuditLogModel.find(query).sort({ createdAt: -1 }).limit(limit);

    const actorIds = Array.from(
      new Set(logs.map((l) => l.actorMembershipId?.toString()).filter(Boolean) as string[]),
    );
    const memberships =
      actorIds.length > 0
        ? await MembershipModel.find({ _id: { $in: actorIds }, companyId })
        : [];
    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];

    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const actorNameByMemId = new Map<string, string>();
    for (const m of memberships) {
      const u = userById.get(m.userId.toString());
      if (u) actorNameByMemId.set(m._id.toString(), u.fullName);
    }

    return NextResponse.json({
      logs: logs.map((l) =>
        serializeAuditLog(
          l,
          l.actorMembershipId ? (actorNameByMemId.get(l.actorMembershipId.toString()) ?? null) : 'System',
        ),
      ),
    });
  } catch (err) {
    console.error('[GET /api/admin/audit-logs]', err);
    return NextResponse.json({ error: 'Failed to load audit logs' }, { status: 500 });
  }
}
