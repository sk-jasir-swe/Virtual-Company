import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, MembershipModel, OnboardingChecklistModel, UserModel } from '@vo/db';
import {
  createChecklistSchema,
  DEFAULT_OFFBOARDING_TEMPLATE,
  DEFAULT_ONBOARDING_TEMPLATE,
  updateChecklistSchema,
} from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { serializeOnboardingChecklist } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const companyId = auth.company._id;
    const canManage = isHrmsManager(auth);
    const query: Record<string, unknown> = { companyId };
    if (!canManage) query.membershipId = auth.membership._id;

    const [checklists, memberships] = await Promise.all([
      OnboardingChecklistModel.find(query).sort({ createdAt: -1 }),
      MembershipModel.find({ companyId }),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];
    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const memById = new Map(memberships.map((m) => [m._id.toString(), m]));

    return NextResponse.json({
      checklists: checklists.map((c) => {
        const mem = memById.get(c.membershipId.toString());
        const u = mem ? userById.get(mem.userId.toString()) : undefined;
        return serializeOnboardingChecklist(
          c,
          u?.fullName ?? 'Employee',
          mem?.jobTitle ?? 'Team Member',
        );
      }),
    });
  } catch (err) {
    console.error('[GET /api/hrms/checklists]', err);
    return NextResponse.json({ error: 'Failed to load checklists' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = createChecklistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid checklist payload' },
        { status: 400 },
      );
    }

    const template =
      parsed.data.items ??
      (parsed.data.type === 'ONBOARDING'
        ? DEFAULT_ONBOARDING_TEMPLATE
        : DEFAULT_OFFBOARDING_TEMPLATE);

    const created = await OnboardingChecklistModel.create({
      companyId: auth.company._id,
      membershipId: parsed.data.membershipId,
      type: parsed.data.type,
      targetDate: parsed.data.targetDate ?? null,
      status: 'IN_PROGRESS',
      items: template.map((it) => ({
        id: randomUUID().slice(0, 8),
        title: it.title,
        category: it.category,
        ownerRole: it.ownerRole,
        completed: false,
        completedAt: null,
      })),
    });

    await AuditLogModel.create({
      companyId: auth.company._id,
      actorMembershipId: auth.membership._id,
      action: `${parsed.data.type}_CHECKLIST_CREATED`,
      targetType: 'OnboardingChecklist',
      targetId: created._id.toString(),
      metadata: { membershipId: parsed.data.membershipId, type: parsed.data.type },
    });

    return NextResponse.json(
      { ok: true, checklist: serializeOnboardingChecklist(created) },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/hrms/checklists]', err);
    return NextResponse.json({ error: 'Failed to create checklist' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = updateChecklistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid checklist update' },
        { status: 400 },
      );
    }

    const canManage = isHrmsManager(auth);
    const checklist = await OnboardingChecklistModel.findOne({
      _id: parsed.data.id,
      companyId: auth.company._id,
    });
    if (!checklist) return NextResponse.json({ error: 'Checklist not found' }, { status: 404 });

    const isOwner = checklist.membershipId.toString() === auth.membership._id.toString();
    if (!canManage && !isOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (parsed.data.toggleItemId) {
      const item = checklist.items.find((i) => i.id === parsed.data.toggleItemId);
      if (item) {
        item.completed = !item.completed;
        item.completedAt = item.completed ? new Date() : null;
      }
    }

    if (parsed.data.addItem && canManage) {
      checklist.items.push({
        id: randomUUID().slice(0, 8),
        title: parsed.data.addItem.title,
        category: parsed.data.addItem.category,
        ownerRole: parsed.data.addItem.ownerRole,
        completed: false,
        completedAt: null,
      });
    }

    const allDone = checklist.items.length > 0 && checklist.items.every((i) => i.completed);
    checklist.status = allDone ? 'COMPLETED' : 'IN_PROGRESS';
    await checklist.save();

    return NextResponse.json({ ok: true, checklist: serializeOnboardingChecklist(checklist) });
  } catch (err) {
    console.error('[PATCH /api/hrms/checklists]', err);
    return NextResponse.json({ error: 'Failed to update checklist' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isHrmsManager(auth)) {
    return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Checklist id required' }, { status: 400 });

  await OnboardingChecklistModel.deleteOne({ _id: id, companyId: auth.company._id });
  return NextResponse.json({ ok: true });
}
