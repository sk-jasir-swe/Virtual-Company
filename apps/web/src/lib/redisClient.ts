import { EventEmitter } from 'node:events';
import { Redis } from 'ioredis';
import { ensureRootEnvLoaded } from '@vo/db';

export interface RealtimeBusEnvelope {
  id: string;
  type:
    | 'office:presence_delta'
    | 'office:rooms_updated'
    | 'knock:incoming'
    | 'knock:resolved'
    | 'knock:accepted'
    | 'knock:rejected'
    | 'room:force_exit'
    | 'room:force_mute'
    | 'chat:message'
    | 'chat:updated'
    | 'attendance:updated'
    | 'dm:message'
    | 'announcement:created'
    | 'announcement:deleted'
    | 'standup:updated'
    | 'booking:updated'
    | 'whiteboard:stroke'
    | 'whiteboard:undo'
    | 'whiteboard:clear'
    | 'office:invite'
    | 'room:reaction'
    | 'room:notes_updated'
    | 'room:poll_updated';
  /** If set, SSE stream delivers this event ONLY to listed membershipIds. Otherwise whole company. */
  targetMembershipIds?: string[];
  payload: unknown;
}

interface GlobalRedisBusState {
  cmdClient: Redis | null;
  cmdPromise: Promise<Redis | null> | null;
  cmdFailedUntil: number;
  subClient: Redis | null;
  subPromise: Promise<Redis | null> | null;
  subFailedUntil: number;
  subscribedChannels: Map<string, number>;
  emitter: EventEmitter;
}

const REDIS_RETRY_COOLDOWN_MS = 15_000;

declare global {
  // eslint-disable-next-line no-var
  var __voRedisBus: GlobalRedisBusState | undefined;
}

const busState: GlobalRedisBusState =
  globalThis.__voRedisBus ??
  (() => {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    return {
      cmdClient: null,
      cmdPromise: null,
      cmdFailedUntil: 0,
      subClient: null,
      subPromise: null,
      subFailedUntil: 0,
      subscribedChannels: new Map<string, number>(),
      emitter,
    };
  })();
globalThis.__voRedisBus = busState;

function getRedisUrl(): string {
  ensureRootEnvLoaded();
  return (process.env.REDIS_URL ?? '').trim();
}

export function channelForCompany(companyId: string): string {
  return `t:${companyId}:events`;
}

export function createRealtimeEnvelope(
  event: Omit<RealtimeBusEnvelope, 'id'>,
): RealtimeBusEnvelope {
  return {
    ...event,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  };
}

export function emitLocalCompanyEvent(companyId: string, envelope: RealtimeBusEnvelope): void {
  busState.emitter.emit(channelForCompany(companyId), envelope);
}

export function markRedisCommandFailed(): void {
  if (busState.cmdClient) {
    try {
      busState.cmdClient.disconnect();
    } catch {
      // ignore
    }
    busState.cmdClient = null;
  }
  busState.cmdFailedUntil = Date.now() + REDIS_RETRY_COOLDOWN_MS;
}

export async function getRedisClient(): Promise<Redis | null> {
  const url = getRedisUrl();
  if (!url) return null;

  if (busState.cmdClient && busState.cmdClient.status === 'ready') {
    return busState.cmdClient;
  }

  // Circuit-breaker cooldown: avoid stalling every call in a request if Redis is unreachable
  if (Date.now() < (busState.cmdFailedUntil ?? 0)) {
    return null;
  }

  if (!busState.cmdPromise) {
    busState.cmdPromise = (async () => {
      try {
        const client = new Redis(url, {
          maxRetriesPerRequest: 1,
          connectTimeout: 1500,
          commandTimeout: 2000,
          retryStrategy: () => null,
          lazyConnect: true,
        });
        client.on('error', () => {});
        await client.connect();
        busState.cmdClient = client;
        busState.cmdFailedUntil = 0;
        return client;
      } catch {
        busState.cmdClient = null;
        busState.cmdFailedUntil = Date.now() + REDIS_RETRY_COOLDOWN_MS;
        return null;
      } finally {
        busState.cmdPromise = null;
      }
    })();
  }

  return busState.cmdPromise;
}

async function getSubscriberClient(): Promise<Redis | null> {
  const url = getRedisUrl();
  if (!url) return null;

  if (busState.subClient && busState.subClient.status === 'ready') {
    return busState.subClient;
  }

  if (Date.now() < (busState.subFailedUntil ?? 0)) {
    return null;
  }

  if (!busState.subPromise) {
    busState.subPromise = (async () => {
      try {
        const sub = new Redis(url, {
          maxRetriesPerRequest: null,
          connectTimeout: 1500,
          retryStrategy: (times) => (times > 1 ? null : 300),
          lazyConnect: true,
        });
        sub.on('error', () => {});
        sub.on('message', (channel, raw) => {
          try {
            const envelope = JSON.parse(raw) as RealtimeBusEnvelope;
            busState.emitter.emit(channel, envelope);
          } catch {
            // ignore malformed message
          }
        });
        await sub.connect();
        // Re-subscribe any active company channels after reconnect
        for (const ch of busState.subscribedChannels.keys()) {
          await sub.subscribe(ch);
        }
        busState.subClient = sub;
        busState.subFailedUntil = 0;
        return sub;
      } catch {
        busState.subClient = null;
        busState.subFailedUntil = Date.now() + REDIS_RETRY_COOLDOWN_MS;
        return null;
      } finally {
        busState.subPromise = null;
      }
    })();
  }

  return busState.subPromise;
}

/**
 * Publishes an event across all serverless instances via Redis Pub/Sub
 * (and falls back cleanly to local EventEmitter if Redis is not configured).
 */
export async function publishCompanyEvent(
  companyId: string,
  event: Omit<RealtimeBusEnvelope, 'id'>,
): Promise<void> {
  const channel = channelForCompany(companyId);
  const envelope = createRealtimeEnvelope(event);

  const redis = await getRedisClient();
  if (redis) {
    try {
      await redis.publish(channel, JSON.stringify(envelope));
      return;
    } catch {
      // fallback locally
    }
  }
  busState.emitter.emit(channel, envelope);
}

/**
 * Multiplexed company event subscription: shares ONE Redis subscriber connection
 * across all SSE clients on the same serverless instance.
 */
export async function subscribeCompanyEvents(
  companyId: string,
  listener: (event: RealtimeBusEnvelope) => void,
): Promise<() => Promise<void>> {
  const channel = channelForCompany(companyId);
  busState.emitter.on(channel, listener);

  const prevCount = busState.subscribedChannels.get(channel) ?? 0;
  busState.subscribedChannels.set(channel, prevCount + 1);

  if (prevCount === 0) {
    const sub = await getSubscriberClient();
    if (sub) {
      try {
        await sub.subscribe(channel);
      } catch {
        // ignore
      }
    }
  }

  return async () => {
    busState.emitter.off(channel, listener);
    const cur = (busState.subscribedChannels.get(channel) ?? 1) - 1;
    if (cur <= 0) {
      busState.subscribedChannels.delete(channel);
      if (busState.subClient && busState.subClient.status === 'ready') {
        try {
          await busState.subClient.unsubscribe(channel);
        } catch {
          // ignore
        }
      }
    } else {
      busState.subscribedChannels.set(channel, cur);
    }
  };
}
