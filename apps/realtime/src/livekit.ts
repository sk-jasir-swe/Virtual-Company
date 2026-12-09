import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import { config, isLiveKitConfigured } from './config.js';

export function formatAudioRoomName(companyId: string, roomId: string): string {
  return `c_${companyId}__r_${roomId}`;
}

/**
 * Mints a short-lived, strictly audio-only LiveKit JWT scoped to a single company room.
 * Video and screen publishing are forbidden at the token grant layer; recording is disabled globally.
 */
export async function mintAudioRoomToken(params: {
  companyId: string;
  roomId: string;
  membershipId: string;
  displayName: string;
}): Promise<{ token: string; roomName: string; url: string } | null> {
  if (!isLiveKitConfigured()) {
    return null;
  }

  const roomName = formatAudioRoomName(params.companyId, params.roomId);
  const at = new AccessToken(config.livekitApiKey, config.livekitApiSecret, {
    identity: params.membershipId,
    name: params.displayName,
    ttl: '10m',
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
    url: config.livekitPublicUrl || config.livekitUrl,
  };
}

function getHttpLiveKitUrl(wsUrl: string): string {
  return wsUrl.replace(/^wss:\/\//, 'https://').replace(/^ws:\/\//, 'http://');
}

/**
 * Immediately severs a participant's live audio session at the SFU layer
 * (used when an admin suspends a member or revokes room access).
 */
export async function evictFromAudioRoom(params: {
  companyId: string;
  roomId: string;
  membershipId: string;
}): Promise<void> {
  if (!isLiveKitConfigured()) return;

  try {
    const client = new RoomServiceClient(
      getHttpLiveKitUrl(config.livekitUrl),
      config.livekitApiKey,
      config.livekitApiSecret,
    );
    const roomName = formatAudioRoomName(params.companyId, params.roomId);
    await client.removeParticipant(roomName, params.membershipId);
  } catch {
    // Participant may already have disconnected from LiveKit
  }
}
