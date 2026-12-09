import { NextResponse } from 'next/server';
import { CompanyModel, MembershipModel, RoleModel } from '@vo/db';
import type { AuthSessionPayload } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { serializeCompany, serializeMembership, serializeUser } from '@/lib/serializers';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const allMemberships = await MembershipModel.find(
      { userId: auth.user._id, statusState: 'ACTIVE' },
      null,
      { _allowUnscoped: true } as Record<string, unknown>,
    );

    const companies: AuthSessionPayload['companies'] = [];
    for (const mem of allMemberships) {
      const [comp, role] = await Promise.all([
        CompanyModel.findById(mem.companyId),
        RoleModel.findOne({ _id: mem.roleId, companyId: mem.companyId }),
      ]);
      if (comp && role) {
        companies.push({
          company: serializeCompany(comp),
          membershipId: mem._id.toString(),
          roleName: role.name,
          isSystemAdmin: role.isSystemAdmin,
        });
      }
    }

    const payload: AuthSessionPayload = {
      user: serializeUser(auth.user),
      activeCompany: serializeCompany(auth.company),
      activeMembership: serializeMembership(auth.membership, auth.user, auth.role, auth.department),
      companies,
      realtimeToken: auth.realtimeToken,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error('[GET /api/auth/session]', err);
    return NextResponse.json({ error: 'Failed to load session' }, { status: 500 });
  }
}
