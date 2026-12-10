import { NextRequest, NextResponse } from 'next/server';
import {
  AuditLogModel,
  DepartmentModel,
  ExpenseClaimModel,
  MembershipModel,
  UserModel,
} from '@vo/db';
import { createExpenseClaimSchema, reviewExpenseClaimSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { resolveHrmsSettings, serializeExpenseClaim } from '@/lib/serializers';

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

    const [claims, memberships, departments] = await Promise.all([
      ExpenseClaimModel.find(query).sort({ createdAt: -1 }).limit(150),
      MembershipModel.find({ companyId }),
      DepartmentModel.find({ companyId }),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];
    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const deptById = new Map(departments.map((d) => [d._id.toString(), d]));
    const memById = new Map(memberships.map((m) => [m._id.toString(), m]));

    return NextResponse.json({
      expenses: claims.map((c) => {
        const mem = memById.get(c.membershipId.toString());
        const u = mem ? userById.get(mem.userId.toString()) : undefined;
        return serializeExpenseClaim(
          c,
          mem && u
            ? {
                fullName: u.fullName,
                email: u.email,
                jobTitle: mem.jobTitle,
                departmentName: mem.departmentId
                  ? (deptById.get(mem.departmentId.toString())?.name ?? null)
                  : null,
              }
            : undefined,
        );
      }),
    });
  } catch (err) {
    console.error('[GET /api/hrms/expenses]', err);
    return NextResponse.json({ error: 'Failed to load expenses' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = createExpenseClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid expense claim' },
        { status: 400 },
      );
    }

    const hrms = resolveHrmsSettings(auth.company.settings.hrms);
    const created = await ExpenseClaimModel.create({
      companyId: auth.company._id,
      membershipId: auth.membership._id,
      category: parsed.data.category,
      title: parsed.data.title,
      description: parsed.data.description,
      amount: parsed.data.amount,
      currency: hrms.currency,
      expenseDate: parsed.data.expenseDate,
      receiptRef: parsed.data.receiptRef,
      status: 'PENDING',
    });

    return NextResponse.json(
      {
        ok: true,
        expense: serializeExpenseClaim(created, {
          fullName: auth.user.fullName,
          email: auth.user.email,
          jobTitle: auth.membership.jobTitle,
          departmentName: auth.department?.name ?? null,
        }),
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/hrms/expenses]', err);
    return NextResponse.json({ error: 'Failed to submit expense claim' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = reviewExpenseClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid expense review' },
        { status: 400 },
      );
    }

    const claim = await ExpenseClaimModel.findOne({
      _id: parsed.data.id,
      companyId: auth.company._id,
    });
    if (!claim) return NextResponse.json({ error: 'Expense claim not found' }, { status: 404 });

    claim.status = parsed.data.status;
    claim.reviewedByMembershipId = auth.membership._id;
    claim.reviewedByName = auth.user.fullName;
    claim.reviewedAt = new Date();
    claim.reviewNote = parsed.data.reviewNote || null;
    await claim.save();

    await AuditLogModel.create({
      companyId: auth.company._id,
      actorMembershipId: auth.membership._id,
      action: `EXPENSE_${parsed.data.status}`,
      targetType: 'ExpenseClaim',
      targetId: claim._id.toString(),
      metadata: { title: claim.title, amount: claim.amount, status: claim.status },
    });

    return NextResponse.json({ ok: true, expense: serializeExpenseClaim(claim) });
  } catch (err) {
    console.error('[PATCH /api/hrms/expenses]', err);
    return NextResponse.json({ error: 'Failed to review expense claim' }, { status: 500 });
  }
}
