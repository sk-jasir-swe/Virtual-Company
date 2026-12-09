import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';

// Load root .env if present, then local .env
const rootEnv = resolve(process.cwd(), '../../.env');
const cwdEnv = resolve(process.cwd(), '.env');
if (existsSync(rootEnv)) dotenv.config({ path: rootEnv });
if (existsSync(cwdEnv)) dotenv.config({ path: cwdEnv, override: true });

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? process.env.REALTIME_PORT ?? 4001),
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://localhost:27017/virtual_office',
  redisUrl: process.env.REDIS_URL ?? '',
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET ?? 'dev-only-access-secret-change-in-production-32chars',
  internalWebhookSecret:
    process.env.INTERNAL_WEBHOOK_SECRET ?? 'dev-only-internal-webhook-secret-32chars',
  livekitUrl: process.env.LIVEKIT_URL ?? '',
  livekitPublicUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL ?? process.env.LIVEKIT_URL ?? '',
  livekitApiKey: process.env.LIVEKIT_API_KEY ?? '',
  livekitApiSecret: process.env.LIVEKIT_API_SECRET ?? '',
};

export function isLiveKitConfigured(): boolean {
  return Boolean(config.livekitUrl && config.livekitApiKey && config.livekitApiSecret);
}
