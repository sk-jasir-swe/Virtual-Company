import type { KnockRequestDTO, PresenceStateDTO } from '@vo/shared';
import {
  channelForCompany,
  createRealtimeEnvelope,
  emitLocalCompanyEvent,
  getRedisClient,
  markRedisCommandFailed,
} from './redisClient';

const PRESENCE_TTL_SECONDS = 50;

interface KnockPassRecord {
  companyId: string;
  roomId: string;
  membershipId: string;
  approvedByName: string;
  entered: boolean;
  expiresAt: number;
}

// Local in-memory fallback used only if REDIS_URL is omitted in local dev
interface MemoryFallback {
  presence: Map<string, { data: PresenceStateDTO; exp: number }>;
  knocks: Map<string, { data: KnockRequestDTO; exp: number }>;
  activeKnock: Map<string, { knockId: string; exp: number }>;
  cooldowns: Map<string, number>;
  passes: Map<string, KnockPassRecord>;
}

declare global {
  // eslint-disable-next-line no-var
  var __voMemRealtimeFallback: MemoryFallback | undefined;
}

const mem: MemoryFallback =
  globalThis.__voMemRealtimeFallback ?? {
    presence: new Map(),
    knocks: new Map(),
    activeKnock: new Map(),
    cooldowns: new Map(),
    passes: new Map(),
  };
globalThis.__voMemRealtimeFallback = mem;

const kOnlineSet = (cid: string) => `t:${cid}:online`;
const kPresence = (cid: string, mid: string) => `t:${cid}:presence:${mid}`;
const kKnock = (cid: string, knockId: string) => `t:${cid}:knock:${knockId}`;
const kKnockActive = (cid: string, rid: string, mid: string) => `t:${cid}:kact:${rid}:${mid}`;
const kKnockRoom = (cid: string, rid: string) => `t:${cid}:kroom:${rid}`;
const kCooldown = (cid: string, rid: string, mid: string) => `t:${cid}:kcool:${rid}:${mid}`;
const kPass = (cid: string, rid: string, mid: string) => `t:${cid}:kpass:${rid}:${mid}`;

// ---------------------------------------------------------------------------
// Presence & Occupancy
// ---------------------------------------------------------------------------
export async function upsertPresence(
  companyId: string,
  state: PresenceStateDTO,
): Promise<PresenceStateDTO> {
  const redis = await getRedisClient();
  if (redis) {
    try {
      const pipeline = redis.pipeline();
      pipeline.set(kPresence(companyId, state.membershipId), JSON.stringify(state), 'EX', PRESENCE_TTL_SECONDS);
      if (state.online) {
        pipeline.sadd(kOnlineSet(companyId), state.membershipId);
      } else {
        pipeline.srem(kOnlineSet(companyId), state.membershipId);
      }
      await pipeline.exec();
      return state;
    } catch {
      markRedisCommandFailed();
    }
  }

  mem.presence.set(kPresence(companyId, state.membershipId), {
    data: state,
    exp: Date.now() + PRESENCE_TTL_SECONDS * 1000,
  });
  return state;
}

/**
 * Pipelines presence write, optional knock-pass revocation, and Pub/Sub broadcast
 * into ONE single Redis network roundtrip instead of 2–3 sequential calls.
 */
export async function upsertPresenceAndPublish(
  companyId: string,
  state: PresenceStateDTO,
  options?: { revokeKnockPassRoomId?: string | null },
): Promise<PresenceStateDTO> {
  const envelope = createRealtimeEnvelope({
    type: 'office:presence_delta',
    payload: { member: state },
  });
  const channel = channelForCompany(companyId);

  const redis = await getRedisClient();
  if (redis) {
    try {
      const pipeline = redis.pipeline();
      pipeline.set(
        kPresence(companyId, state.membershipId),
        JSON.stringify(state),
        'EX',
        PRESENCE_TTL_SECONDS,
      );
      if (state.online) {
        pipeline.sadd(kOnlineSet(companyId), state.membershipId);
      } else {
        pipeline.srem(kOnlineSet(companyId), state.membershipId);
      }
      if (options?.revokeKnockPassRoomId) {
        pipeline.del(kPass(companyId, options.revokeKnockPassRoomId, state.membershipId));
      }
      pipeline.publish(channel, JSON.stringify(envelope));
      await pipeline.exec();
      return state;
    } catch {
      markRedisCommandFailed();
    }
  }

  mem.presence.set(kPresence(companyId, state.membershipId), {
    data: state,
    exp: Date.now() + PRESENCE_TTL_SECONDS * 1000,
  });
  if (options?.revokeKnockPassRoomId) {
    mem.passes.delete(kPass(companyId, options.revokeKnockPassRoomId, state.membershipId));
  }
  emitLocalCompanyEvent(companyId, envelope);
  return state;
}

export async function refreshPresenceTtl(companyId: string, membershipId: string): Promise<boolean> {
  const redis = await getRedisClient();
  if (redis) {
    try {
      const res = await redis.expire(kPresence(companyId, membershipId), PRESENCE_TTL_SECONDS);
      if (res === 1) {
        // Non-blocking set reinforcement (member is almost always already in set)
        void redis.sadd(kOnlineSet(companyId), membershipId).catch(() => {});
        return true;
      }
      return false;
    } catch {
      markRedisCommandFailed();
    }
  }

  const rec = mem.presence.get(kPresence(companyId, membershipId));
  if (!rec || rec.exp < Date.now()) return false;
  rec.exp = Date.now() + PRESENCE_TTL_SECONDS * 1000;
  return true;
}

export async function getPresence(
  companyId: string,
  membershipId: string,
): Promise<PresenceStateDTO | null> {
  const redis = await getRedisClient();
  if (redis) {
    try {
      const raw = await redis.get(kPresence(companyId, membershipId));
      if (!raw) return null;
      try {
        return JSON.parse(raw) as PresenceStateDTO;
      } catch {
        return null;
      }
    } catch {
      markRedisCommandFailed();
    }
  }

  const rec = mem.presence.get(kPresence(companyId, membershipId));
  if (!rec || rec.exp < Date.now()) {
    mem.presence.delete(kPresence(companyId, membershipId));
    return null;
  }
  return rec.data;
}

export async function getCompanyPresence(companyId: string): Promise<PresenceStateDTO[]> {
  const redis = await getRedisClient();
  if (redis) {
    try {
      const memberIds = await redis.smembers(kOnlineSet(companyId));
      if (memberIds.length === 0) return [];

      const keys = memberIds.map((mid) => kPresence(companyId, mid));
      const values = await redis.mget(...keys);

      const active: PresenceStateDTO[] = [];
      const expiredIds: string[] = [];

      values.forEach((raw, idx) => {
        const mid = memberIds[idx]!;
        if (!raw) {
          expiredIds.push(mid);
          return;
        }
        try {
          const parsed = JSON.parse(raw) as PresenceStateDTO;
          if (parsed.online) {
            active.push(parsed);
          } else {
            expiredIds.push(mid);
          }
        } catch {
          expiredIds.push(mid);
        }
      });

      if (expiredIds.length > 0) {
        void redis.srem(kOnlineSet(companyId), ...expiredIds).catch(() => {});
      }

      return active;
    } catch {
      markRedisCommandFailed();
    }
  }

  const prefix = `t:${companyId}:presence:`;
  const now = Date.now();
  const result: PresenceStateDTO[] = [];
  for (const [k, rec] of mem.presence.entries()) {
    if (!k.startsWith(prefix)) continue;
    if (rec.exp < now) {
      mem.presence.delete(k);
      continue;
    }
    if (rec.data.online) result.push(rec.data);
  }
  return result;
}

export async function getRoomOccupants(
  companyId: string,
  roomId: string,
): Promise<PresenceStateDTO[]> {
  const all = await getCompanyPresence(companyId);
  return all.filter((p) => p.online && p.roomId === roomId);
}

export async function removePresence(
  companyId: string,
  membershipId: string,
): Promise<PresenceStateDTO | null> {
  const redis = await getRedisClient();
  if (redis) {
    const raw = await redis.getdel(kPresence(companyId, membershipId));
    void redis.srem(kOnlineSet(companyId), membershipId).catch(() => {});
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PresenceStateDTO;
    } catch {
      return null;
    }
  }
  const rec = mem.presence.get(kPresence(companyId, membershipId));
  mem.presence.delete(kPresence(companyId, membershipId));
  if (!rec || rec.exp < Date.now()) return null;
  return rec.data;
}

export async function removePresenceAndPublishOffline(
  companyId: string,
  membershipId: string,
): Promise<PresenceStateDTO | null> {
  const redis = await getRedisClient();
  let prev: PresenceStateDTO | null = null;

  if (redis) {
    const raw = await redis.getdel(kPresence(companyId, membershipId));
    if (raw) {
      try {
        prev = JSON.parse(raw) as PresenceStateDTO;
      } catch {
        prev = null;
      }
    }

    const pipeline = redis.pipeline();
    pipeline.srem(kOnlineSet(companyId), membershipId);
    if (prev?.roomId) {
      pipeline.del(kPass(companyId, prev.roomId, membershipId));
    }
    if (prev) {
      const envelope = createRealtimeEnvelope({
        type: 'office:presence_delta',
        payload: {
          member: {
            ...prev,
            online: false,
            roomId: null,
            entryMode: null,
            joinedAt: null,
            isSpeaking: false,
            status: 'OFFLINE',
          },
        },
      });
      pipeline.publish(channelForCompany(companyId), JSON.stringify(envelope));
    }
    await pipeline.exec();
    return prev;
  }

  const rec = mem.presence.get(kPresence(companyId, membershipId));
  mem.presence.delete(kPresence(companyId, membershipId));
  prev = rec && rec.exp >= Date.now() ? rec.data : null;
  if (prev?.roomId) {
    mem.passes.delete(kPass(companyId, prev.roomId, membershipId));
  }
  if (prev) {
    emitLocalCompanyEvent(
      companyId,
      createRealtimeEnvelope({
        type: 'office:presence_delta',
        payload: {
          member: {
            ...prev,
            online: false,
            roomId: null,
            entryMode: null,
            joinedAt: null,
            isSpeaking: false,
            status: 'OFFLINE',
          },
        },
      }),
    );
  }
  return prev;
}

// ---------------------------------------------------------------------------
// Knock Cooldowns, Pending Knocks (Atomic), and Single-Session Passes
// ---------------------------------------------------------------------------
export async function getKnockCooldownRemaining(
  companyId: string,
  roomId: string,
  membershipId: string,
): Promise<number> {
  const redis = await getRedisClient();
  if (redis) {
    const ttl = await redis.ttl(kCooldown(companyId, roomId, membershipId));
    return ttl > 0 ? ttl : 0;
  }
  const exp = mem.cooldowns.get(kCooldown(companyId, roomId, membershipId)) ?? 0;
  const diff = Math.ceil((exp - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

export async function setKnockCooldown(
  companyId: string,
  roomId: string,
  membershipId: string,
  seconds: number,
): Promise<void> {
  const redis = await getRedisClient();
  if (redis) {
    await redis.set(kCooldown(companyId, roomId, membershipId), '1', 'EX', seconds);
    return;
  }
  mem.cooldowns.set(kCooldown(companyId, roomId, membershipId), Date.now() + seconds * 1000);
}

export async function createPendingKnock(
  knock: KnockRequestDTO,
  timeoutSeconds: number,
): Promise<{ created: boolean; knock: KnockRequestDTO }> {
  const activeKey = kKnockActive(knock.companyId, knock.roomId, knock.knockerMembershipId);
  const knockKey = kKnock(knock.companyId, knock.knockId);
  const roomSet = kKnockRoom(knock.companyId, knock.roomId);

  const redis = await getRedisClient();
  if (redis) {
    const acquired = await redis.set(activeKey, knock.knockId, 'EX', timeoutSeconds, 'NX');
    if (acquired !== 'OK') {
      const existingId = await redis.get(activeKey);
      if (existingId) {
        const raw = await redis.get(kKnock(knock.companyId, existingId));
        if (raw) {
          return { created: false, knock: JSON.parse(raw) as KnockRequestDTO };
        }
      }
      // Stale active pointer — overwrite cleanly
      await redis.set(activeKey, knock.knockId, 'EX', timeoutSeconds);
    }

    await redis
      .pipeline()
      .set(knockKey, JSON.stringify(knock), 'EX', timeoutSeconds)
      .sadd(roomSet, knock.knockId)
      .expire(roomSet, Math.max(timeoutSeconds * 4, 300))
      .exec();

    return { created: true, knock };
  }

  const existing = mem.activeKnock.get(activeKey);
  if (existing && existing.exp > Date.now()) {
    const rec = mem.knocks.get(kKnock(knock.companyId, existing.knockId));
    if (rec && rec.exp > Date.now()) {
      return { created: false, knock: rec.data };
    }
  }
  const exp = Date.now() + timeoutSeconds * 1000;
  mem.activeKnock.set(activeKey, { knockId: knock.knockId, exp });
  mem.knocks.set(knockKey, { data: knock, exp });
  return { created: true, knock };
}

/**
 * Atomically consumes a pending knock across serverless lambdas (Redis GETDEL),
 * guaranteeing multi-approver Accept/Reject race conditions cannot double-fire.
 */
export async function consumeKnockAtomic(
  companyId: string,
  knockId: string,
): Promise<KnockRequestDTO | null> {
  const knockKey = kKnock(companyId, knockId);
  const redis = await getRedisClient();

  if (redis) {
    const raw = await redis.getdel(knockKey);
    if (!raw) return null;
    try {
      const knock = JSON.parse(raw) as KnockRequestDTO;
      await redis
        .pipeline()
        .del(kKnockActive(companyId, knock.roomId, knock.knockerMembershipId))
        .srem(kKnockRoom(companyId, knock.roomId), knockId)
        .exec();
      return knock;
    } catch {
      return null;
    }
  }

  const rec = mem.knocks.get(knockKey);
  if (!rec) return null;
  mem.knocks.delete(knockKey);
  mem.activeKnock.delete(kKnockActive(companyId, rec.data.roomId, rec.data.knockerMembershipId));
  return rec.exp > Date.now() ? rec.data : null;
}

export async function getPendingKnocksForRoom(
  companyId: string,
  roomId: string,
): Promise<KnockRequestDTO[]> {
  const redis = await getRedisClient();
  if (redis) {
    try {
      const roomSet = kKnockRoom(companyId, roomId);
      const ids = await redis.smembers(roomSet);
      if (ids.length === 0) return [];
      const values = await redis.mget(...ids.map((id) => kKnock(companyId, id)));
      const active: KnockRequestDTO[] = [];
      const expired: string[] = [];

      values.forEach((raw, idx) => {
        if (!raw) {
          expired.push(ids[idx]!);
          return;
        }
        try {
          active.push(JSON.parse(raw) as KnockRequestDTO);
        } catch {
          expired.push(ids[idx]!);
        }
      });

      if (expired.length > 0) {
        void redis.srem(roomSet, ...expired).catch(() => {});
      }
      return active;
    } catch {
      markRedisCommandFailed();
    }
  }

  const now = Date.now();
  const list: KnockRequestDTO[] = [];
  for (const [k, rec] of mem.knocks.entries()) {
    if (rec.exp <= now) {
      mem.knocks.delete(k);
      continue;
    }
    if (rec.data.companyId === companyId && rec.data.roomId === roomId) {
      list.push(rec.data);
    }
  }
  return list;
}

export async function grantKnockPass(params: {
  companyId: string;
  roomId: string;
  membershipId: string;
  approvedByName: string;
  entryWindowSeconds?: number;
}): Promise<void> {
  const ttl = params.entryWindowSeconds ?? 45;
  const record: KnockPassRecord = {
    companyId: params.companyId,
    roomId: params.roomId,
    membershipId: params.membershipId,
    approvedByName: params.approvedByName,
    entered: false,
    expiresAt: Date.now() + ttl * 1000,
  };
  const key = kPass(params.companyId, params.roomId, params.membershipId);
  const redis = await getRedisClient();
  if (redis) {
    await redis.set(key, JSON.stringify(record), 'EX', ttl);
    return;
  }
  mem.passes.set(key, record);
}

export async function hasValidKnockPass(
  companyId: string,
  roomId: string,
  membershipId: string,
): Promise<boolean> {
  const key = kPass(companyId, roomId, membershipId);
  const redis = await getRedisClient();
  if (redis) {
    const raw = await redis.get(key);
    return Boolean(raw);
  }
  const pass = mem.passes.get(key);
  if (!pass) return false;
  if (!pass.entered && pass.expiresAt < Date.now()) {
    mem.passes.delete(key);
    return false;
  }
  return true;
}

export async function markKnockPassEntered(
  companyId: string,
  roomId: string,
  membershipId: string,
): Promise<void> {
  const key = kPass(companyId, roomId, membershipId);
  const redis = await getRedisClient();
  if (redis) {
    const raw = await redis.get(key);
    if (!raw) return;
    const rec = JSON.parse(raw) as KnockPassRecord;
    rec.entered = true;
    // Valid for the active session (revoked immediately on room exit; 8h ceiling)
    await redis.set(key, JSON.stringify(rec), 'EX', 60 * 60 * 8);
    return;
  }
  const pass = mem.passes.get(key);
  if (pass) pass.entered = true;
}

export async function revokeKnockPass(
  companyId: string,
  roomId: string,
  membershipId: string,
): Promise<void> {
  const key = kPass(companyId, roomId, membershipId);
  const redis = await getRedisClient();
  if (redis) {
    await redis.del(key);
    return;
  }
  mem.passes.delete(key);
}
