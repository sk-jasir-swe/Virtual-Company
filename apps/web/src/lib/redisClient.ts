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
    | 'chat:message'
    | 'chat:updated';
  /** If set, SSE stream delivers this event ONLY to listed membershipIds. Otherwise whole company. */
  targetMembershipIds?: string[];
  payload: unknown;
}

interface GlobalRedisBusState {
  cmdClient: Redis | null;
  cmdPromise: Promise<Redis | null> | null;
  subClient: Redis | null;
  subPromise: Promise<Redis | null> | null;
  subscribedChannels: Map<string, number>;
  emitter: EventEmitter;
}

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
      subClient: null,
      subPromise: null,
      subscribedChannels: new Map<string, number>(),
      emitter,
    };
  })();
globalThis.__voRedisBus = busState;

function getRedisUrl(): string {
  ensureRootEnvLoaded();
  return (process.env.REDIS_URL ?? '').trim();
}

function channelForCompany(companyId: string): string {
  return `t:${companyId}:events`;
}

export async function getRedisClient(): Promise<Redis | null> {
  const url = getRedisUrl();
  if (!url) return null;

  if (busState.cmdClient && busState.cmdClient.status === 'ready') {
    return busState.cmdClient;
  }

  if (!busState.cmdPromise) {
    busState.cmdPromise = (async () => {
      try {
        const client = new Redis(url, {
          maxRetriesPerRequest: 2,
          connectTimeout: 5000,
          retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1000)),
          lazyConnect: true,
        });
        client.on('error', () => {});
        await client.connect();
        busState.cmdClient = client;
        return client;
      } catch {
        busState.cmdClient = null;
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

  if (!busState.subPromise) {
    busState.subPromise = (async () => {
      try {
        const sub = new Redis(url, {
          maxRetriesPerRequest: null,
          connectTimeout: 5000,
          retryStrategy: (times) => (times > 5 ? null : Math.min(times * 300, 1500)),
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
        return sub;
      } catch {
        busState.subClient = null;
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
  const envelope: RealtimeBusEnvelope = {
    ...event,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  };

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
