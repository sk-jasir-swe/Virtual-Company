import { NextRequest } from 'next/server';
import type { PresenceStateDTO } from '@vo/shared';
import { getAuthContext, resolveAuthClaims } from '@/lib/auth';
import { isLiveKitConfigured } from '@/lib/livekitServer';
import { subscribeCompanyEvents } from '@/lib/redisClient';
import {
  getCompanyPresence,
  getPendingKnocksForRoom,
  refreshPresenceTtl,
  upsertPresence,
  upsertPresenceAndPublish,
} from '@/lib/realtimeState';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  // Fast 0-DB JWT verification for instant SSE handshakes & 54s reconnects
  const claims = await resolveAuthClaims();
  if (!claims) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { companyId, membershipId } = claims;
  const isObserverOnly = request.nextUrl.searchParams.get('observer') === '1';

  // Fetch company presence once (covers both self lookup and initial snapshot)
  const existingSnapshot = await getCompanyPresence(companyId);
  let currentPresence: PresenceStateDTO | null =
    existingSnapshot.find((p) => p.membershipId === membershipId) ?? null;

  let snapshotPresence = existingSnapshot;
  let wasOffline = false;
  if (!isObserverOnly) {
    wasOffline = !currentPresence || !currentPresence.online;

    if (currentPresence) {
      // Warm reconnect or route switch back to Floor Plan: 0 MongoDB queries!
      currentPresence = {
        ...currentPresence,
        online: true,
        status:
          currentPresence.status && currentPresence.status !== 'OFFLINE'
            ? currentPresence.status
            : 'AVAILABLE',
        isSpeaking: false,
      };
    } else {
      // Cold first-ever presence seed: hydrate profile metadata from DB once
      const auth = await getAuthContext();
      if (!auth) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      currentPresence = {
        membershipId,
        userId: auth.user._id.toString(),
        fullName: auth.user.fullName,
        avatarUrl: auth.user.avatarUrl ?? null,
        avatarConfig: auth.user.avatarConfig ?? null,
        jobTitle: auth.membership.jobTitle,
        roleName: auth.role.name,
        departmentName: auth.department?.name ?? null,
        online: true,
        roomId: null,
        seatId: null,
        entryMode: null,
        joinedAt: null,
        lastWorkRoomId: null,
        status: 'AVAILABLE',
        manualStatus: false,
        statusMessage: '',
        isMuted: false,
        isDeafened: false,
        isSpeaking: false,
      };
    }

    snapshotPresence = [
      ...existingSnapshot.filter((p) => p.membershipId !== membershipId),
      currentPresence,
    ];
  }

  const [, pendingKnocks] = await Promise.all([
    !isObserverOnly && currentPresence
      ? wasOffline
        ? upsertPresenceAndPublish(companyId, currentPresence)
        : upsertPresence(companyId, currentPresence)
      : Promise.resolve(),
    currentPresence?.roomId
      ? getPendingKnocksForRoom(companyId, currentPresence.roomId)
      : Promise.resolve([]),
  ]);

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const sendEvent = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          closed = true;
        }
      };

      // Fast seamless reconnect directive for EventSource
      controller.enqueue(encoder.encode('retry: 350\n\n'));

      // Initial snapshot
      sendEvent('office:snapshot', {
        presence: snapshotPresence,
        pendingKnocks,
        audioMode: isLiveKitConfigured() ? 'livekit' : 'webrtc-mesh',
      });

      const unsubscribe = await subscribeCompanyEvents(companyId, (envelope) => {
        if (closed) return;
        if (
          envelope.targetMembershipIds &&
          !envelope.targetMembershipIds.includes(membershipId)
        ) {
          return;
        }
        sendEvent(envelope.type, envelope.payload);
      });

      // Keepalive ping + Redis presence TTL renewal every 15s
      const keepaliveTimer = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          closed = true;
          return;
        }
        if (!isObserverOnly) {
          void refreshPresenceTtl(companyId, membershipId);
        }
      }, 15_000);

      const cleanup = async () => {
        if (closed) return;
        closed = true;
        clearInterval(keepaliveTimer);
        clearTimeout(gracefulCloseTimer);
        await unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      // Gracefully cycle the stream at 54s (before Vercel's 60s function limit)
      // Browser EventSource reconnects automatically in 350ms with zero lost state
      const gracefulCloseTimer = setTimeout(() => {
        void cleanup();
      }, 54_000);

      request.signal.addEventListener('abort', () => {
        void cleanup();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
