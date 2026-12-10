import { NextRequest, NextResponse } from 'next/server';
import { getRedisClient } from './redisClient';

interface MemCounter {
  count: number;
  resetAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __voRateLimitMem: Map<string, MemCounter> | undefined;
}

const memStore: Map<string, MemCounter> = globalThis.__voRateLimitMem ?? new Map();
globalThis.__voRateLimitMem = memStore;

export function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0]?.trim() || 'unknown';
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function checkRateLimit(params: {
  bucket: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const key = `rl:${params.bucket}:${params.identifier}`;
  const redis = await getRedisClient();

  if (redis) {
    try {
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, params.windowSeconds);
      }
      const allowed = count <= params.limit;
      const ttl = allowed ? params.windowSeconds : Math.max(1, await redis.ttl(key));
      return {
        allowed,
        remaining: Math.max(0, params.limit - count),
        retryAfterSeconds: ttl,
      };
    } catch {
      // fall back to in-memory
    }
  }

  const now = Date.now();
  const existing = memStore.get(key);
  if (!existing || existing.resetAt <= now) {
    memStore.set(key, { count: 1, resetAt: now + params.windowSeconds * 1000 });
    return {
      allowed: true,
      remaining: Math.max(0, params.limit - 1),
      retryAfterSeconds: params.windowSeconds,
    };
  }

  existing.count += 1;
  const allowed = existing.count <= params.limit;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
  return {
    allowed,
    remaining: Math.max(0, params.limit - existing.count),
    retryAfterSeconds,
  };
}

export function rateLimitExceededResponse(retryAfterSeconds: number): NextResponse {
  return NextResponse.json(
    { error: `Too many requests. Please try again in ${retryAfterSeconds}s.` },
    {
      status: 429,
      headers: { 'Retry-After': String(retryAfterSeconds) },
    },
  );
}
