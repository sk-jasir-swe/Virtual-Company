import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

interface GlobalMongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __voMongooseCache: GlobalMongooseCache | undefined;
}

const cache: GlobalMongooseCache = globalThis.__voMongooseCache ?? {
  conn: null,
  promise: null,
};
globalThis.__voMongooseCache = cache;

export function ensureRootEnvLoaded(): void {
  if (process.env.MONGODB_URI && process.env.JWT_ACCESS_SECRET) return;
  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '../../.env'),
    resolve(process.cwd(), '../.env'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      dotenv.config({ path: candidate });
      if (process.env.MONGODB_URI) return;
    }
  }
}

export async function connectDB(uri?: string): Promise<typeof mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  ensureRootEnvLoaded();
  const mongoUri = uri ?? process.env.MONGODB_URI ?? 'mongodb://localhost:27017/virtual_office';

  if (!cache.promise) {
    mongoose.set('strictQuery', true);
    cache.promise = mongoose
      .connect(mongoUri, {
        maxPoolSize: 20,
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 45000,
      })
      .then((m) => {
        cache.conn = m;
        return m;
      })
      .catch((err) => {
        cache.promise = null;
        throw err;
      });
  }

  return cache.promise;
}

export async function disconnectDB(): Promise<void> {
  if (cache.conn) {
    await mongoose.disconnect();
    cache.conn = null;
    cache.promise = null;
  }
}
