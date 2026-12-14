import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canEnterFullRoom,
  computeChatVisibleFrom,
  hasWorkspacePermission,
  resolveRoomAccess,
  type RbacMembershipContext,
  type RbacPermissionRule,
  type RbacRoomContext,
} from '../resolver.js';

const NO_ADMIN_PERMS = {
  manageCompany: false,
  manageEmployees: false,
  manageRoles: false,
  manageRooms: false,
  managePermissions: false,
  viewLiveDashboard: false,
};

const devMember: RbacMembershipContext = {
  id: 'mem_dev1',
  companyId: 'comp_meridian',
  roleId: 'role_dev',
  statusState: 'ACTIVE',
  isSystemAdmin: false,
  workspacePermissions: NO_ADMIN_PERMS,
};

const ctoCabin: RbacRoomContext = {
  id: 'room_cto',
  companyId: 'comp_meridian',
  defaultAccess: 'KNOCK_REQUIRED',
  isArchived: false,
  hideHistoryForKnockGuests: true,
};

describe('Backend RBAC Room Access Resolver', () => {
  it('enforces hard tenant isolation across companies', () => {
    const outsider: RbacMembershipContext = {
      ...devMember,
      companyId: 'comp_northstar',
      isSystemAdmin: true,
    };

    const decision = resolveRoomAccess({
      membership: outsider,
      room: ctoCabin,
      rules: [],
      companySettings: { allowAdminBypassRestricted: true },
      hasActiveKnockPass: true,
    });

    assert.equal(decision.allowedToEnter, false);
    assert.equal(decision.allowedToKnock, false);
    assert.equal(decision.denialReason, 'TENANT_MISMATCH');
  });

  it('requires knocking on CTO Cabin by default for developers', () => {
    const decision = resolveRoomAccess({
      membership: devMember,
      room: ctoCabin,
      rules: [],
      companySettings: { allowAdminBypassRestricted: false },
    });

    assert.equal(decision.allowedToEnter, false);
    assert.equal(decision.allowedToKnock, true);
    assert.equal(decision.effectiveAccess, 'KNOCK_REQUIRED');
    assert.equal(decision.denialReason, 'KNOCK_REQUIRED');
  });

  it('grants temporary entry when a valid knock pass is present, without approver rights', () => {
    const decision = resolveRoomAccess({
      membership: devMember,
      room: ctoCabin,
      rules: [],
      companySettings: { allowAdminBypassRestricted: false },
      hasActiveKnockPass: true,
    });

    assert.equal(decision.allowedToEnter, true);
    assert.equal(decision.effectiveAccess, 'TEMP_GRANTED');
    assert.equal(decision.entryMode, 'KNOCK_GUEST');
    assert.equal(decision.canApproveKnocks, false);
  });

  it('gives individual membership override precedence over role rules', () => {
    const rules: RbacPermissionRule[] = [
      {
        companyId: 'comp_meridian',
        roomId: 'room_cto',
        targetType: 'ROLE',
        targetId: 'role_dev',
        accessType: 'RESTRICTED',
        canApproveKnocks: false,
      },
      {
        companyId: 'comp_meridian',
        roomId: 'room_cto',
        targetType: 'MEMBERSHIP',
        targetId: 'mem_dev1',
        accessType: 'DIRECT_ENTRY',
        canApproveKnocks: true,
      },
    ];

    const decision = resolveRoomAccess({
      membership: devMember,
      room: ctoCabin,
      rules,
      companySettings: { allowAdminBypassRestricted: false },
    });

    assert.equal(decision.allowedToEnter, true);
    assert.equal(decision.effectiveAccess, 'DIRECT_ENTRY');
    assert.equal(decision.entryMode, 'DIRECT');
    assert.equal(decision.canApproveKnocks, true);
  });

  it('never allows a knock pass to bypass RESTRICTED access', () => {
    const rules: RbacPermissionRule[] = [
      {
        companyId: 'comp_meridian',
        roomId: 'room_cto',
        targetType: 'ROLE',
        targetId: 'role_dev',
        accessType: 'RESTRICTED',
        canApproveKnocks: false,
      },
    ];

    const decision = resolveRoomAccess({
      membership: devMember,
      room: ctoCabin,
      rules,
      companySettings: { allowAdminBypassRestricted: false },
      hasActiveKnockPass: true,
    });

    assert.equal(decision.allowedToEnter, false);
    assert.equal(decision.allowedToKnock, false);
    assert.equal(decision.denialReason, 'RESTRICTED');
  });

  it('blocks suspended members immediately regardless of direct rules', () => {
    const suspended: RbacMembershipContext = { ...devMember, statusState: 'SUSPENDED' };
    const openRoom: RbacRoomContext = { ...ctoCabin, defaultAccess: 'DIRECT_ENTRY' };

    const decision = resolveRoomAccess({
      membership: suspended,
      room: openRoom,
      rules: [],
      companySettings: { allowAdminBypassRestricted: true },
    });

    assert.equal(decision.allowedToEnter, false);
    assert.equal(decision.denialReason, 'MEMBER_SUSPENDED');
  });

  it('hides prior private cabin chat history for temporary knock guests', () => {
    const joinedAt = new Date('2026-12-09T10:30:00.000Z');
    const guestCutoff = computeChatVisibleFrom({
      entryMode: 'KNOCK_GUEST',
      joinedAt,
      hideHistoryForKnockGuests: true,
    });
    assert.deepEqual(guestCutoff, joinedAt);

    const directCutoff = computeChatVisibleFrom({
      entryMode: 'DIRECT',
      joinedAt,
      hideHistoryForKnockGuests: true,
    });
    assert.equal(directCutoff, null);
  });

  it('verifies workspace admin permission checks', () => {
    assert.equal(hasWorkspacePermission(devMember, 'manageRooms'), false);
    const hrMember: RbacMembershipContext = {
      ...devMember,
      workspacePermissions: { ...NO_ADMIN_PERMS, manageEmployees: true },
    };
    assert.equal(hasWorkspacePermission(hrMember, 'manageEmployees'), true);
    assert.equal(hasWorkspacePermission(hrMember, 'manageRooms'), false);
  });

  it('enforces full-room standing override defaults and explicit role settings', () => {
    assert.equal(canEnterFullRoom({ slug: 'ceo', name: 'CEO / Founder', isSystemAdmin: true }), true);
    assert.equal(canEnterFullRoom({ slug: 'cto', name: 'CTO', isSystemAdmin: true }), true);
    assert.equal(canEnterFullRoom({ slug: 'hr-manager', name: 'HR Manager', isSystemAdmin: false }), true);
    assert.equal(canEnterFullRoom({ slug: 'developer', name: 'Developer', isSystemAdmin: false }), false);

    assert.equal(
      canEnterFullRoom({
        slug: 'cto',
        name: 'CTO',
        isSystemAdmin: true,
        workspacePermissions: { enterFullRooms: false },
      }),
      false,
    );
    assert.equal(
      canEnterFullRoom({
        slug: 'developer',
        name: 'Developer',
        isSystemAdmin: false,
        workspacePermissions: { enterFullRooms: true },
      }),
      true,
    );
  });
});
