import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { WhiteboardStrokeDTO } from '@vo/shared';
import { resolveAuthClaims } from '@/lib/auth';
import { checkRateLimit, rateLimitExceededResponse } from '@/lib/rateLimit';
import { getCompanyPresence } from '@/lib/realtimeState';
import { getRedisClient, publishCompanyEvent } from '@/lib/redisClient';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BOARD_TTL_SECONDS = 60 * 60 * 4; // 4-hour ephemeral whiteboard
const MAX_STROKES = 250;

declare global {
  // eslint-disable-next-line no-var
  var __voMemWhiteboards: Map<string, WhiteboardStrokeDTO[]> | undefined;
}
const memBoards: Map<string, WhiteboardStrokeDTO[]> =
  globalThis.__voMemWhiteboards ?? new Map();
globalThis.__voMemWhiteboards = memBoards;

const boardKey = (cid: string, rid: string) => `t:${cid}:wb:${rid}`;

const strokeSchema = z.object({
  roomId: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#1A1917'),
  width: z.number().min(1).max(32).default(3),
  tool: z.enum(['pen', 'highlighter', 'eraser']).default('pen'),
  points: z
    .array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }))
    .min(1)
    .max(600),
});

export async function GET(request: NextRequest) {
  const claims = await resolveAuthClaims();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const roomId = request.nextUrl.searchParams.get('roomId');
  if (!roomId) return NextResponse.json({ error: 'roomId required' }, { status: 400 });

  const key = boardKey(claims.companyId, roomId);
  const redis = await getRedisClient();
  if (redis) {
    const rawList = await redis.lrange(key, 0, MAX_STROKES - 1);
    const strokes = rawList
      .map((item) => {
        try {
          return JSON.parse(item) as WhiteboardStrokeDTO;
        } catch {
          return null;
        }
      })
      .filter((s): s is WhiteboardStrokeDTO => Boolean(s));
    return NextResponse.json({ strokes });
  }

  return NextResponse.json({ strokes: memBoards.get(key) ?? [] });
}

export async function POST(request: NextRequest) {
  const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit({
    bucket: 'whiteboard-stroke',
    identifier: claims.membershipId,
    limit: 180,
    windowSeconds: 60,
  });
  if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

  const parsed = strokeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid whiteboard stroke' }, { status: 400 });
  }

  const { companyId, membershipId } = claims;
  const { roomId } = parsed.data;
  const companyPresence = await getCompanyPresence(companyId);
  const current = companyPresence.find((p) => p.membershipId === membershipId);
  if (!current || current.roomId !== roomId) {
    return NextResponse.json({ error: 'Join the room to draw on its whiteboard' }, { status: 403 });
  }

  const stroke: WhiteboardStrokeDTO = {
    id: randomUUID(),
    roomId,
    authorMembershipId: membershipId,
    color: parsed.data.color,
    width: parsed.data.width,
    tool: parsed.data.tool,
    points: parsed.data.points,
  };

  const key = boardKey(companyId, roomId);
  const redis = await getRedisClient();
  if (redis) {
    await redis
      .pipeline()
      .rpush(key, JSON.stringify(stroke))
      .ltrim(key, -MAX_STROKES, -1)
      .expire(key, BOARD_TTL_SECONDS)
      .exec();
  } else {
    const list = memBoards.get(key) ?? [];
    list.push(stroke);
    memBoards.set(key, list.slice(-MAX_STROKES));
  }

  const occupants = companyPresence.filter((o) => o.online && o.roomId === roomId);
  await publishCompanyEvent(companyId, {
    type: 'whiteboard:stroke',
    targetMembershipIds: occupants.map((o) => o.membershipId),
    payload: { stroke },
  });

  return NextResponse.json({ ok: true, stroke });
}

const undoSchema = z.object({
  roomId: z.string().min(1),
  strokeId: z.string().optional(),
});

export async function PATCH(request: NextRequest) {
  const [claims, body] = await Promise.all([resolveAuthClaims(), request.json()]);
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rl = await checkRateLimit({
    bucket: 'whiteboard-stroke',
    identifier: claims.membershipId,
    limit: 180,
    windowSeconds: 60,
  });
  if (!rl.allowed) return rateLimitExceededResponse(rl.retryAfterSeconds);

  const parsed = undoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'roomId required' }, { status: 400 });
  }

  const { companyId, membershipId } = claims;
  const { roomId, strokeId } = parsed.data;
  const companyPresence = await getCompanyPresence(companyId);
  const current = companyPresence.find((p) => p.membershipId === membershipId);
  if (!current || current.roomId !== roomId) {
    return NextResponse.json({ error: 'Not in room' }, { status: 403 });
  }

  const key = boardKey(companyId, roomId);
  const redis = await getRedisClient();
  let strokes: WhiteboardStrokeDTO[] = [];

  if (redis) {
    const rawList = await redis.lrange(key, 0, MAX_STROKES - 1);
    strokes = rawList
      .map((item) => {
        try {
          return JSON.parse(item) as WhiteboardStrokeDTO;
        } catch {
          return null;
        }
      })
      .filter((s): s is WhiteboardStrokeDTO => Boolean(s));
  } else {
    strokes = [...(memBoards.get(key) ?? [])];
  }

  let removeIdx = -1;
  if (strokeId) {
    removeIdx = strokes.findIndex(
      (s) => s.id === strokeId && s.authorMembershipId === membershipId,
    );
  }
  if (removeIdx === -1) {
    for (let i = strokes.length - 1; i >= 0; i -= 1) {
      if (strokes[i]!.authorMembershipId === membershipId) {
        removeIdx = i;
        break;
      }
    }
  }

  if (removeIdx === -1) {
    return NextResponse.json({ ok: true, removedStrokeId: null });
  }

  const [removed] = strokes.splice(removeIdx, 1);

  if (redis) {
    const pipe = redis.pipeline();
    pipe.del(key);
    if (strokes.length > 0) {
      pipe.rpush(key, ...strokes.map((s) => JSON.stringify(s)));
      pipe.expire(key, BOARD_TTL_SECONDS);
    }
    await pipe.exec();
  } else {
    memBoards.set(key, strokes);
  }

  const occupants = companyPresence.filter((o) => o.online && o.roomId === roomId);
  await publishCompanyEvent(companyId, {
    type: 'whiteboard:undo',
    targetMembershipIds: occupants.map((o) => o.membershipId),
    payload: { roomId, strokeId: removed!.id },
  });

  return NextResponse.json({ ok: true, removedStrokeId: removed!.id });
}

export async function DELETE(request: NextRequest) {
  const claims = await resolveAuthClaims();
  if (!claims) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const roomId = request.nextUrl.searchParams.get('roomId');
  if (!roomId) return NextResponse.json({ error: 'roomId required' }, { status: 400 });

  const { companyId, membershipId } = claims;
  const companyPresence = await getCompanyPresence(companyId);
  const current = companyPresence.find((p) => p.membershipId === membershipId);
  if (!current || current.roomId !== roomId) {
    return NextResponse.json({ error: 'Not in room' }, { status: 403 });
  }

  const key = boardKey(companyId, roomId);
  const redis = await getRedisClient();
  if (redis) {
    await redis.del(key);
  } else {
    memBoards.delete(key);
  }

  const occupants = companyPresence.filter((o) => o.online && o.roomId === roomId);
  await publishCompanyEvent(companyId, {
    type: 'whiteboard:clear',
    targetMembershipIds: occupants.map((o) => o.membershipId),
    payload: { roomId },
  });

  return NextResponse.json({ ok: true });
}
