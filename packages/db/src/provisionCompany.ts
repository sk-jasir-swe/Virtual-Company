import type { Types } from 'mongoose';
import {
  DEFAULT_COMPANY_SETTINGS,
  DEFAULT_DEPARTMENT_TEMPLATES,
  DEFAULT_ROLE_TEMPLATES,
  DEFAULT_ROOM_TEMPLATES,
  slugify,
} from '@vo/shared';
import {
  CompanyModel,
  DepartmentModel,
  MembershipModel,
  RoleModel,
  RoomModel,
  RoomPermissionModel,
  type CompanyDoc,
  type MembershipDoc,
  type RoleDoc,
  type RoomDoc,
} from './models.js';

export interface ProvisionCompanyInput {
  companyName: string;
  companySlug?: string;
  ownerUserId: Types.ObjectId;
  ownerJobTitle?: string;
}

export interface ProvisionCompanyResult {
  company: CompanyDoc;
  ownerMembership: MembershipDoc;
  rolesBySlug: Map<string, RoleDoc>;
  roomsBySlug: Map<string, RoomDoc>;
  departmentsByName: Map<string, Types.ObjectId>;
}

export async function generateUniqueCompanySlug(baseName: string): Promise<string> {
  const base = slugify(baseName) || 'office';
  let candidate = base;
  let suffix = 1;

  while (await CompanyModel.exists({ slug: candidate })) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

/**
 * Provisions a fully isolated company workspace with default departments,
 * custom roles, all 11 standard office rooms (including Veranda & Canteen),
 * initial room-level RBAC rules, and the founder/owner membership.
 */
export async function provisionCompanyWorkspace(
  input: ProvisionCompanyInput,
): Promise<ProvisionCompanyResult> {
  const slug = input.companySlug
    ? await generateUniqueCompanySlug(input.companySlug)
    : await generateUniqueCompanySlug(input.companyName);

  const company = await CompanyModel.create({
    name: input.companyName.trim(),
    slug,
    ownerUserId: input.ownerUserId,
    settings: { ...DEFAULT_COMPANY_SETTINGS },
    plan: 'PRO',
  });

  // 1. Seed Default Roles
  const roleDocs = await RoleModel.insertMany(
    DEFAULT_ROLE_TEMPLATES.map((tpl) => ({
      companyId: company._id,
      name: tpl.name,
      slug: tpl.slug,
      isSystemAdmin: tpl.isSystemAdmin,
      isDefault: tpl.isDefault,
      hierarchyLevel: tpl.hierarchyLevel,
      workspacePermissions: tpl.workspacePermissions,
    })),
  );
  const rolesBySlug = new Map<string, RoleDoc>();
  for (const r of roleDocs) {
    rolesBySlug.set(r.slug, r);
  }

  // 2. Seed Default Departments
  const departmentDocs = await DepartmentModel.insertMany(
    DEFAULT_DEPARTMENT_TEMPLATES.map((tpl) => ({
      companyId: company._id,
      name: tpl.name,
      color: tpl.color,
      defaultRoomId: null,
    })),
  );
  const departmentsByName = new Map<string, Types.ObjectId>();
  for (const d of departmentDocs) {
    departmentsByName.set(d.name, d._id);
  }

  // 3. Seed All 11 Default Virtual Office Rooms
  const roomDocs = await RoomModel.insertMany(
    DEFAULT_ROOM_TEMPLATES.map((tpl) => ({
      companyId: company._id,
      name: tpl.name,
      slug: tpl.slug,
      type: tpl.type,
      zone: tpl.zone,
      departmentId: tpl.departmentName ? (departmentsByName.get(tpl.departmentName) ?? null) : null,
      description: tpl.description,
      capacity: tpl.capacity,
      seatCount: tpl.seatCount,
      defaultAccess: tpl.defaultAccess,
      autoStatusOnEnter: tpl.autoStatusOnEnter,
      chatConfig: tpl.chatConfig,
      layout: tpl.layout,
      isArchived: false,
    })),
  );
  const roomsBySlug = new Map<string, RoomDoc>();
  for (const r of roomDocs) {
    roomsBySlug.set(r.slug, r);
  }

  // 4. Link department defaultRoomId
  for (const tpl of DEFAULT_DEPARTMENT_TEMPLATES) {
    const deptId = departmentsByName.get(tpl.name);
    const room = roomsBySlug.get(tpl.defaultRoomSlug);
    if (deptId && room) {
      await DepartmentModel.updateOne(
        { _id: deptId, companyId: company._id },
        { $set: { defaultRoomId: room._id } },
      );
    }
  }

  // 5. Seed Default Room Permissions
  const permissionPayloads: Array<{
    companyId: Types.ObjectId;
    roomId: Types.ObjectId;
    targetType: 'ROLE';
    targetId: Types.ObjectId;
    accessType: 'DIRECT_ENTRY' | 'KNOCK_REQUIRED' | 'RESTRICTED';
    canApproveKnocks: boolean;
  }> = [];

  for (const tpl of DEFAULT_ROOM_TEMPLATES) {
    const room = roomsBySlug.get(tpl.slug);
    if (!room) continue;
    for (const rule of tpl.roleRules) {
      const role = rolesBySlug.get(rule.roleSlug);
      if (!role) continue;
      permissionPayloads.push({
        companyId: company._id,
        roomId: room._id,
        targetType: 'ROLE',
        targetId: role._id,
        accessType: rule.accessType,
        canApproveKnocks: rule.canApproveKnocks,
      });
    }
  }

  if (permissionPayloads.length > 0) {
    await RoomPermissionModel.insertMany(permissionPayloads);
  }

  // 6. Create Owner Membership
  const ceoRole = rolesBySlug.get('ceo') ?? roleDocs[0]!;
  const execDeptId = departmentsByName.get('Executive') ?? null;
  const ceoCabin = roomsBySlug.get('ceo-cabin') ?? null;

  const ownerMembership = await MembershipModel.create({
    companyId: company._id,
    userId: input.ownerUserId,
    roleId: ceoRole._id,
    departmentId: execDeptId,
    jobTitle: input.ownerJobTitle ?? 'Founder & CEO',
    bio: 'Workspace founder',
    defaultRoomId: ceoCabin?._id ?? null,
    statusState: 'ACTIVE',
  });

  return {
    company,
    ownerMembership,
    rolesBySlug,
    roomsBySlug,
    departmentsByName,
  };
}
