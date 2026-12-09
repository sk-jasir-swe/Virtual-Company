import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { KnockRequestDTO } from '@vo/shared';
import { OfficeStateStore } from '../stateStore.js';

function makeKnock(overrides: Partial<KnockRequestDTO> = {}): KnockRequestDTO {
  const now = Date.now();
  return {
    knockId: 'knock_1',
    companyId: 'comp_1',
    roomId: 'room_cto',
    roomName: 'CTO Cabin',
    knockerMembershipId: 'mem_dev1',
    knockerName: 'Rohan Verma',
    knockerAvatarUrl: null,
    knockerRoleName: 'Developer',
    knockerJobTitle: 'Backend Engineer',
    note: 'Quick architecture sync',
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 45_000).toISOString(),
    ...overrides,
  };
}

describe('Real-Time Knock & Temporary Pass State Store', () => {
  it('consumes pending knocks atomically so duplicate approver clicks cannot double-process', () => {
    const store = new OfficeStateStore();
    const knock = makeKnock();
    const { created } = store.createPendingKnock(knock, 45, () => {});
    assert.equal(created, true);

    // First approver wins
    const first = store.consumeKnock(knock.knockId);
    assert.ok(first);
    assert.equal(first.knockId, knock.knockId);

    // Simultaneous second approver gets null
    const second = store.consumeKnock(knock.knockId);
    assert.equal(second, null);
  });

  it('prevents duplicate active knocks by the same employee on the same room', () => {
    const store = new OfficeStateStore();
    const k1 = makeKnock({ knockId: 'k1' });
    const k2 = makeKnock({ knockId: 'k2' });

    assert.equal(store.createPendingKnock(k1, 45, () => {}).created, true);
    const secondAttempt = store.createPendingKnock(k2, 45, () => {});
    assert.equal(secondAttempt.created, false);
    assert.equal(secondAttempt.existing?.knockId, 'k1');

    store.consumeKnock('k1');
  });

  it('enforces single-session temporary knock pass and revokes cleanly on room exit', () => {
    const store = new OfficeStateStore();
    assert.equal(store.hasValidKnockPass('comp_1', 'room_cto', 'mem_dev1'), false);

    store.grantKnockPass({
      companyId: 'comp_1',
      roomId: 'room_cto',
      membershipId: 'mem_dev1',
      approvedByName: 'Maya Lin',
      entryWindowSeconds: 45,
    });
    assert.equal(store.hasValidKnockPass('comp_1', 'room_cto', 'mem_dev1'), true);

    store.markKnockPassEntered('comp_1', 'room_cto', 'mem_dev1');
    assert.equal(store.hasValidKnockPass('comp_1', 'room_cto', 'mem_dev1'), true);

    // Leaving room immediately revokes pass
    store.revokeKnockPass('comp_1', 'room_cto', 'mem_dev1');
    assert.equal(store.hasValidKnockPass('comp_1', 'room_cto', 'mem_dev1'), false);
  });

  it('enforces rejection cooldown window', () => {
    const store = new OfficeStateStore();
    assert.equal(store.getCooldownRemainingSeconds('comp_1', 'room_cto', 'mem_dev1'), 0);

    store.setKnockCooldown('comp_1', 'room_cto', 'mem_dev1', 30);
    const remaining = store.getCooldownRemainingSeconds('comp_1', 'room_cto', 'mem_dev1');
    assert.ok(remaining >= 29 && remaining <= 30);
  });
});
