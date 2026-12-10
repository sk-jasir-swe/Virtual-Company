import { NextRequest, NextResponse } from 'next/server';
import { AnnouncementModel, AuditLogModel, connectDB } from '@vo/db';
import { hasAnyAdminPermission } from '@vo/rbac';
import { createAnnouncementSchema } from '@vo/shared';
import { getAuthContext, resolveAuthClaims } from '@/lib/auth';
import { publishCompanyEvent } from '@/lib/redisClient';
import { serializeAnnouncement } from '@/lib/serializers';
import { dispatchCompanyWebhook } from '@/lib/webhooks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const claims = await resolveAuthClaims();
    if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await connectDB();
    const now = new Date();
    const docs = await AnnouncementModel.find({
      companyId: claims.companyId,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .sort({ pinned: -1, createdAt: -1 })
      .limit(30);

    return NextResponse.json({
      announcements: docs.map(serializeAnnouncement),
    });
  } catch (err) {
    console.error('[GET /api/announcements]', err);
    return NextResponse.json({ error: 'Failed to load announcements' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const canPost = hasAnyAdminPermission({
      statusState: auth.membership.statusState,
      isSystemAdmin: auth.role.isSystemAdmin,
      workspacePermissions: auth.role.workspacePermissions,
    });
    if (!canPost) {
      return NextResponse.json(
        { error: 'Only workspace admins / HR managers can post announcements' },
        { status: 403 },
      );
    }

    const parsed = createAnnouncementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid announcement' },
        { status: 400 },
      );
    }

    const expiresAt = parsed.data.expiresHours
      ? new Date(Date.now() + parsed.data.expiresHours * 60 * 60 * 1000)
      : null;

    const doc = await AnnouncementModel.create({
      companyId: auth.company._id,
      authorMembershipId: auth.membership._id,
      authorName: auth.user.fullName,
      authorRoleName: auth.role.name,
      title: parsed.data.title,
      body: parsed.data.body,
      priority: parsed.data.priority,
      pinned: parsed.data.pinned,
      expiresAt,
    });

    const dto = serializeAnnouncement(doc);
    const companyIdStr = auth.company._id.toString();

    await Promise.all([
      AuditLogModel.create({
        companyId: auth.company._id,
        actorMembershipId: auth.membership._id,
        action: 'ANNOUNCEMENT_POSTED',
        targetType: 'Announcement',
        targetId: doc._id.toString(),
        metadata: { title: doc.title, priority: doc.priority },
      }),
      publishCompanyEvent(companyIdStr, {
        type: 'announcement:created',
        payload: { announcement: dto },
      }),
      dispatchCompanyWebhook({
        integrations: auth.company.settings.integrations,
        category: 'announcement',
        title: `[${doc.priority}] ${doc.title}`,
        message: `${doc.body}\n— Posted by ${doc.authorName} (${doc.authorRoleName})`,
      }),
    ]);

    return NextResponse.json({ ok: true, announcement: dto }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/announcements]', err);
    return NextResponse.json({ error: 'Failed to post announcement' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const canDelete = hasAnyAdminPermission({
    statusState: auth.membership.statusState,
    isSystemAdmin: auth.role.isSystemAdmin,
    workspacePermissions: auth.role.workspacePermissions,
  });
  if (!canDelete) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Announcement id required' }, { status: 400 });

  await AnnouncementModel.deleteOne({ _id: id, companyId: auth.company._id });
  await publishCompanyEvent(auth.company._id.toString(), {
    type: 'announcement:deleted',
    payload: { id },
  });

  return NextResponse.json({ ok: true });
}
