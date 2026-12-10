import { NextRequest, NextResponse } from 'next/server';
import { AuditLogModel, HrTicketModel, MembershipModel, UserModel } from '@vo/db';
import { createHrTicketSchema, updateHrTicketSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { serializeHrTicket } from '@/lib/serializers';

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

    const [tickets, memberships] = await Promise.all([
      HrTicketModel.find(query).sort({ createdAt: -1 }).limit(150),
      MembershipModel.find({ companyId }),
    ]);

    const userIds = memberships.map((m) => m.userId);
    const users = userIds.length > 0 ? await UserModel.find({ _id: { $in: userIds } }) : [];
    const userById = new Map(users.map((u) => [u._id.toString(), u]));
    const memById = new Map(memberships.map((m) => [m._id.toString(), m]));

    return NextResponse.json({
      tickets: tickets.map((t) => {
        const mem = memById.get(t.membershipId.toString());
        const u = mem ? userById.get(mem.userId.toString()) : undefined;
        return serializeHrTicket(t, u?.fullName ?? 'Employee', u?.email ?? '');
      }),
    });
  } catch (err) {
    console.error('[GET /api/hrms/tickets]', err);
    return NextResponse.json({ error: 'Failed to load HR tickets' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = createHrTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid HR ticket' },
        { status: 400 },
      );
    }

    const created = await HrTicketModel.create({
      companyId: auth.company._id,
      membershipId: auth.membership._id,
      category: parsed.data.category,
      subject: parsed.data.subject,
      description: parsed.data.description,
      priority: parsed.data.priority,
      status: 'OPEN',
    });

    return NextResponse.json(
      {
        ok: true,
        ticket: serializeHrTicket(created, auth.user.fullName, auth.user.email),
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/hrms/tickets]', err);
    return NextResponse.json({ error: 'Failed to submit HR ticket' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = updateHrTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid ticket update' },
        { status: 400 },
      );
    }

    const ticket = await HrTicketModel.findOne({
      _id: parsed.data.id,
      companyId: auth.company._id,
    });
    if (!ticket) return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });

    ticket.status = parsed.data.status;
    if (parsed.data.resolutionNote !== undefined) {
      ticket.resolutionNote = parsed.data.resolutionNote;
    }
    if (parsed.data.status === 'RESOLVED' || parsed.data.status === 'CLOSED') {
      ticket.resolvedByName = auth.user.fullName;
    }
    await ticket.save();

    await AuditLogModel.create({
      companyId: auth.company._id,
      actorMembershipId: auth.membership._id,
      action: 'HR_TICKET_UPDATED',
      targetType: 'HrTicket',
      targetId: ticket._id.toString(),
      metadata: { subject: ticket.subject, status: ticket.status },
    });

    return NextResponse.json({ ok: true, ticket: serializeHrTicket(ticket) });
  } catch (err) {
    console.error('[PATCH /api/hrms/tickets]', err);
    return NextResponse.json({ error: 'Failed to update HR ticket' }, { status: 500 });
  }
}
