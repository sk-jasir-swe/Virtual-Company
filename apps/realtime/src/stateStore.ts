import type { KnockRequestDTO, PresenceStateDTO } from '@vo/shared';

interface KnockPassRecord {
  companyId: string;
  roomId: string;
  membershipId: string;
  approvedByName: string;
  expiresAt: number;
  entered: boolean;
}

interface PendingKnockRecord {
  knock: KnockRequestDTO;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Manages live office presence, room occupancy, atomic knock state, cooldowns,
 * temporary single-session knock passes, and disconnect grace timers.
 */
export class OfficeStateStore {
  // companyId -> Map<membershipId, PresenceStateDTO>
  private presenceByCompany = new Map<string, Map<string, PresenceStateDTO>>();

  // membershipId -> Set<socketId> (handles multi-tab safely)
  private socketsByMember = new Map<string, Set<string>>();

  // membershipId -> grace disconnect timer
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // knockId -> PendingKnockRecord
  private pendingKnocks = new Map<string, PendingKnockRecord>();

  // `${companyId}:${roomId}:${knockerMembershipId}` -> knockId
  private activeKnockByTarget = new Map<string, string>();

  // `${companyId}:${roomId}:${knockerMembershipId}` -> cooldown expiry ms
  private knockCooldowns = new Map<string, number>();

  // `${companyId}:${roomId}:${membershipId}` -> KnockPassRecord
  private knockPasses = new Map<string, KnockPassRecord>();

  private key(companyId: string, roomId: string, membershipId: string): string {
    return `${companyId}:${roomId}:${membershipId}`;
  }

  registerSocket(membershipId: string, socketId: string): void {
    const existingTimer = this.disconnectTimers.get(membershipId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.disconnectTimers.delete(membershipId);
    }

    let set = this.socketsByMember.get(membershipId);
    if (!set) {
      set = new Set<string>();
      this.socketsByMember.set(membershipId, set);
    }
    set.add(socketId);
  }

  unregisterSocket(membershipId: string, socketId: string): number {
    const set = this.socketsByMember.get(membershipId);
    if (!set) return 0;
    set.delete(socketId);
    if (set.size === 0) {
      this.socketsByMember.delete(membershipId);
      return 0;
    }
    return set.size;
  }

  getSocketCount(membershipId: string): number {
    return this.socketsByMember.get(membershipId)?.size ?? 0;
  }

  scheduleDisconnectGrace(membershipId: string, delayMs: number, onExpire: () => void): void {
    const existing = this.disconnectTimers.get(membershipId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(membershipId);
      if (this.getSocketCount(membershipId) === 0) {
        onExpire();
      }
    }, delayMs);
    this.disconnectTimers.set(membershipId, timer);
  }

  upsertPresence(companyId: string, state: PresenceStateDTO): PresenceStateDTO {
    let map = this.presenceByCompany.get(companyId);
    if (!map) {
      map = new Map<string, PresenceStateDTO>();
      this.presenceByCompany.set(companyId, map);
    }
    map.set(state.membershipId, state);
    return state;
  }

  getPresence(companyId: string, membershipId: string): PresenceStateDTO | null {
    return this.presenceByCompany.get(companyId)?.get(membershipId) ?? null;
  }

  getCompanyPresence(companyId: string): PresenceStateDTO[] {
    const map = this.presenceByCompany.get(companyId);
    if (!map) return [];
    return Array.from(map.values());
  }

  getRoomOccupants(companyId: string, roomId: string): PresenceStateDTO[] {
    return this.getCompanyPresence(companyId).filter((p) => p.online && p.roomId === roomId);
  }

  // --- Knock Management ---

  getCooldownRemainingSeconds(companyId: string, roomId: string, membershipId: string): number {
    const expiry = this.knockCooldowns.get(this.key(companyId, roomId, membershipId));
    if (!expiry) return 0;
    const remainingMs = expiry - Date.now();
    if (remainingMs <= 0) {
      this.knockCooldowns.delete(this.key(companyId, roomId, membershipId));
      return 0;
    }
    return Math.ceil(remainingMs / 1000);
  }

  setKnockCooldown(companyId: string, roomId: string, membershipId: string, seconds: number): void {
    this.knockCooldowns.set(
      this.key(companyId, roomId, membershipId),
      Date.now() + seconds * 1000,
    );
  }

  createPendingKnock(
    knock: KnockRequestDTO,
    timeoutSeconds: number,
    onExpire: (expired: KnockRequestDTO) => void,
  ): { created: boolean; existing?: KnockRequestDTO } {
    const targetKey = this.key(knock.companyId, knock.roomId, knock.knockerMembershipId);
    const existingId = this.activeKnockByTarget.get(targetKey);
    if (existingId) {
      const existingRec = this.pendingKnocks.get(existingId);
      if (existingRec) {
        return { created: false, existing: existingRec.knock };
      }
      this.activeKnockByTarget.delete(targetKey);
    }

    const timer = setTimeout(() => {
      const removed = this.consumeKnock(knock.knockId);
      if (removed) {
        onExpire(removed);
      }
    }, timeoutSeconds * 1000);

    this.pendingKnocks.set(knock.knockId, { knock, timer });
    this.activeKnockByTarget.set(targetKey, knock.knockId);
    return { created: true };
  }

  /**
   * Atomically consumes a pending knock so simultaneous Accept/Reject clicks
   * by multiple room occupants never produce duplicate actions.
   */
  consumeKnock(knockId: string): KnockRequestDTO | null {
    const record = this.pendingKnocks.get(knockId);
    if (!record) return null;

    clearTimeout(record.timer);
    this.pendingKnocks.delete(knockId);

    const targetKey = this.key(
      record.knock.companyId,
      record.knock.roomId,
      record.knock.knockerMembershipId,
    );
    if (this.activeKnockByTarget.get(targetKey) === knockId) {
      this.activeKnockByTarget.delete(targetKey);
    }
    return record.knock;
  }

  getPendingKnocksForRoom(companyId: string, roomId: string): KnockRequestDTO[] {
    const list: KnockRequestDTO[] = [];
    for (const rec of this.pendingKnocks.values()) {
      if (rec.knock.companyId === companyId && rec.knock.roomId === roomId) {
        list.push(rec.knock);
      }
    }
    return list;
  }

  // --- Single-Session Knock Passes ---

  grantKnockPass(params: {
    companyId: string;
    roomId: string;
    membershipId: string;
    approvedByName: string;
    entryWindowSeconds?: number;
  }): void {
    const k = this.key(params.companyId, params.roomId, params.membershipId);
    this.knockPasses.set(k, {
      companyId: params.companyId,
      roomId: params.roomId,
      membershipId: params.membershipId,
      approvedByName: params.approvedByName,
      expiresAt: Date.now() + (params.entryWindowSeconds ?? 45) * 1000,
      entered: false,
    });
  }

  hasValidKnockPass(companyId: string, roomId: string, membershipId: string): boolean {
    const k = this.key(companyId, roomId, membershipId);
    const pass = this.knockPasses.get(k);
    if (!pass) return false;
    if (!pass.entered && pass.expiresAt < Date.now()) {
      this.knockPasses.delete(k);
      return false;
    }
    return true;
  }

  markKnockPassEntered(companyId: string, roomId: string, membershipId: string): void {
    const k = this.key(companyId, roomId, membershipId);
    const pass = this.knockPasses.get(k);
    if (pass) {
      pass.entered = true;
    }
  }

  revokeKnockPass(companyId: string, roomId: string, membershipId: string): void {
    this.knockPasses.delete(this.key(companyId, roomId, membershipId));
  }
}
