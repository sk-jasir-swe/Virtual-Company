import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, MembershipModel, PerformanceGoalModel, UserModel } from '@vo/db';
import { createGoalSchema, updateGoalSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { serializePerformanceGoal } from '@/lib/serializers';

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

    const [goals, memberships] = await Promise.all([
      PerformanceGoalModel.find(query).sort({ updatedAt: -1 }),
      MembershipModel.find({ companyId }),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];
    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const memById = new Map(memberships.map((m) => [m._id.toString(), m]));

    return NextResponse.json({
      goals: goals.map((g) => {
        const mem = memById.get(g.membershipId.toString());
        const u = mem ? userById.get(mem.userId.toString()) : undefined;
        return serializePerformanceGoal(
          g,
          u?.fullName ?? 'Employee',
          mem?.jobTitle ?? 'Team Member',
        );
      }),
    });
  } catch (err) {
    console.error('[GET /api/hrms/performance]', err);
    return NextResponse.json({ error: 'Failed to load goals & appraisals' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = createGoalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid goal payload' },
        { status: 400 },
      );
    }

    const canManage = isHrmsManager(auth);
    const targetMembershipId = canManage
      ? parsed.data.membershipId
      : auth.membership._id.toString();

    const created = await PerformanceGoalModel.create({
      companyId: auth.company._id,
      membershipId: targetMembershipId,
      cycle: parsed.data.cycle,
      title: parsed.data.title,
      description: parsed.data.description,
      targetMetric: parsed.data.targetMetric,
      progressPercent: 0,
      status: 'IN_PROGRESS',
    });

    await AuditLogModel.create({
      companyId: auth.company._id,
      actorMembershipId: auth.membership._id,
      action: 'PERFORMANCE_GOAL_CREATED',
      targetType: 'PerformanceGoal',
      targetId: created._id.toString(),
      metadata: { title: created.title, cycle: created.cycle, targetMembershipId },
    });

    return NextResponse.json({ ok: true, goal: serializePerformanceGoal(created) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/hrms/performance]', err);
    return NextResponse.json({ error: 'Failed to create performance goal' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = updateGoalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid goal update' },
        { status: 400 },
      );
    }

    const canManage = isHrmsManager(auth);
    const goal = await PerformanceGoalModel.findOne({
      _id: parsed.data.id,
      companyId: auth.company._id,
    });
    if (!goal) return NextResponse.json({ error: 'Goal not found' }, { status: 404 });

    const isOwner = goal.membershipId.toString() === auth.membership._id.toString();
    if (!canManage && !isOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (parsed.data.progressPercent !== undefined) {
      goal.progressPercent = parsed.data.progressPercent;
      if (parsed.data.progressPercent === 100 && parsed.data.status === undefined) {
        goal.status = 'COMPLETED';
      }
    }
    if (parsed.data.status !== undefined) goal.status = parsed.data.status;
    if (parsed.data.selfReview !== undefined) goal.selfReview = parsed.data.selfReview;

    if (canManage) {
      if (parsed.data.managerRating !== undefined) {
        goal.managerRating = parsed.data.managerRating;
        goal.reviewedByName = auth.user.fullName;
      }
      if (parsed.data.managerFeedback !== undefined) {
        goal.managerFeedback = parsed.data.managerFeedback;
        goal.reviewedByName = auth.user.fullName;
      }
    }

    await goal.save();
    return NextResponse.json({ ok: true, goal: serializePerformanceGoal(goal) });
  } catch (err) {
    console.error('[PATCH /api/hrms/performance]', err);
    return NextResponse.json({ error: 'Failed to update goal' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!isHrmsManager(auth)) {
    return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Goal id required' }, { status: 400 });

  await PerformanceGoalModel.deleteOne({ _id: id, companyId: auth.company._id });
  return NextResponse.json({ ok: true });
}
