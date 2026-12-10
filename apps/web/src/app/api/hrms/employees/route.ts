import { after, NextRequest, NextResponse } from 'next/server';
import {
  AuditLogModel,
  DepartmentModel,
  MembershipModel,
  RoleModel,
  UserModel,
} from '@vo/db';
import { updateEmployeeHrProfileSchema } from '@vo/shared';
import { getAuthContext } from '@/lib/auth';
import { isHrmsManager } from '@/lib/hrms';
import { serializeMembership } from '@/lib/serializers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest) {
  try {
    const [auth, body] = await Promise.all([getAuthContext(), request.json()]);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!isHrmsManager(auth)) {
      return NextResponse.json({ error: 'HR, Manager, or CEO access required' }, { status: 403 });
    }

    const parsed = updateEmployeeHrProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid employee HR profile payload' },
        { status: 400 },
      );
    }

    const companyId = auth.company._id;
    const {
      membershipId,
      jobTitle,
      departmentId,
      employeeCode,
      managerMembershipId,
      joiningDate,
      dateOfBirth,
      employmentType,
      workLocation,
      phone,
      emergencyContact,
      salaryStructure,
    } = parsed.data;

    if (managerMembershipId && managerMembershipId === membershipId) {
      return NextResponse.json(
        { error: 'An employee cannot be their own reporting manager' },
        { status: 400 },
      );
    }

    const update: Record<string, unknown> = {};
    if (jobTitle !== undefined) update.jobTitle = jobTitle;
    if (departmentId !== undefined) update.departmentId = departmentId || null;
    if (employeeCode !== undefined) update['hrProfile.employeeCode'] = employeeCode || null;
    if (managerMembershipId !== undefined) {
      update['hrProfile.managerMembershipId'] = managerMembershipId || null;
    }
    if (joiningDate !== undefined) update['hrProfile.joiningDate'] = joiningDate || null;
    if (dateOfBirth !== undefined) update['hrProfile.dateOfBirth'] = dateOfBirth || null;
    if (employmentType !== undefined) update['hrProfile.employmentType'] = employmentType;
    if (workLocation !== undefined) update['hrProfile.workLocation'] = workLocation;
    if (phone !== undefined) update['hrProfile.phone'] = phone;
    if (emergencyContact !== undefined) update['hrProfile.emergencyContact'] = emergencyContact;

    if (salaryStructure) {
      for (const [k, v] of Object.entries(salaryStructure)) {
        if (v !== undefined) {
          update[`hrProfile.salaryStructure.${k}`] = v;
        }
      }
    }

    const updated = await MembershipModel.findOneAndUpdate(
      { _id: membershipId, companyId },
      { $set: update },
      { new: true },
    );
    if (!updated) {
      return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
    }

    const [user, role, dept] = await Promise.all([
      UserModel.findById(updated.userId).select('-passwordHash -refreshTokenHashes'),
      RoleModel.findOne({ _id: updated.roleId, companyId }),
      updated.departmentId
        ? DepartmentModel.findOne({ _id: updated.departmentId, companyId })
        : Promise.resolve(null),
    ]);

    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const actorMembershipId = auth.membership._id;
    after(async () => {
      await AuditLogModel.create({
        companyId,
        actorMembershipId,
        action: 'HR_PROFILE_UPDATED',
        targetType: 'Membership',
        targetId: membershipId,
        metadata: {
          employeeCode,
          managerMembershipId,
          employmentType,
          salaryUpdated: Boolean(salaryStructure),
        },
      }).catch(() => {});
    });

    return NextResponse.json({
      ok: true,
      member: serializeMembership(updated, user, role, dept),
    });
  } catch (err) {
    console.error('[PATCH /api/hrms/employees]', err);
    return NextResponse.json({ error: 'Failed to update employee HR profile' }, { status: 500 });
  }
}
