import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import { ensureRootEnvLoaded } from '@vo/db';

function getLiveKitConfig() {
  ensureRootEnvLoaded();
  return {
    url: process.env.LIVEKIT_URL ?? '',
    publicUrl: process.env.NEXT_PUBLIC_LIVEKIT_URL ?? process.env.LIVEKIT_URL ?? '',
    apiKey: process.env.LIVEKIT_API_KEY ?? '',
    apiSecret: process.env.LIVEKIT_API_SECRET ?? '',
  };
}

export function isLiveKitConfigured(): boolean {
  const cfg = getLiveKitConfig();
  return Boolean(cfg.url && cfg.apiKey && cfg.apiSecret);
}

export function formatAudioRoomName(companyId: string, roomId: string): string {
  return `c_${companyId}__r_${roomId}`;
}

/**
 * Mints a short-lived, strictly microphone-only LiveKit JWT scoped to a single company room.
 * Video/screen publishing is blocked at the token grant level; zero recording is enabled.
 */
export async function mintAudioRoomToken(params: {
  companyId: string;
  roomId: string;
  membershipId: string;
  displayName: string;
}): Promise<{ token: string; roomName: string; url: string } | null> {
  const cfg = getLiveKitConfig();
  if (!cfg.url || !cfg.apiKey || !cfg.apiSecret) {
    return null;
  }

  const roomName = formatAudioRoomName(params.companyId, params.roomId);
  const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
    identity: params.membershipId,
    name: params.displayName,
    ttl: '15m',
  });

  at.addGrant({
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canSubscribe: true,
    canPublishData: false,
  });

  const token = await at.toJwt();
  return {
    token,
    roomName,
    url: cfg.publicUrl || cfg.url,
  };
}

function toHttpUrl(wsUrl: string): string {
  return wsUrl.replace(/^wss:\/\//, 'https://').replace(/^ws:\/\//, 'http://');
}

export async function evictFromAudioRoom(params: {
  companyId: string;
  roomId: string;
  membershipId: string;
}): Promise<void> {
  const cfg = getLiveKitConfig();
  if (!cfg.url || !cfg.apiKey || !cfg.apiSecret) return;

  try {
    const client = new RoomServiceClient(toHttpUrl(cfg.url), cfg.apiKey, cfg.apiSecret);
    await client.removeParticipant(
      formatAudioRoomName(params.companyId, params.roomId),
      params.membershipId,
    );
  } catch {
    // Participant may already have left LiveKit
  }
}
