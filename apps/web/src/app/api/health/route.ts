import { NextResponse } from 'next/server';
import { connectDB } from '@vo/db';
import { isLiveKitConfigured } from '@/lib/livekitServer';
import { getRedisClient } from '@/lib/redisClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  let mongoOk = false;
  let redisOk = false;

  try {
    await connectDB();
    mongoOk = true;
  } catch {
    mongoOk = false;
  }

  try {
    const r = await getRedisClient();
    redisOk = Boolean(r && r.status === 'ready');
  } catch {
    redisOk = false;
  }

  return NextResponse.json(
    {
      status: mongoOk ? 'ok' : 'degraded',
      mongodb: mongoOk ? 'connected' : 'disconnected',
      redis: redisOk ? 'connected' : 'in-memory-fallback',
      audio: isLiveKitConfigured() ? 'livekit-sfu' : 'livekit-unconfigured',
    },
    { status: mongoOk ? 200 : 503 },
  );
}
