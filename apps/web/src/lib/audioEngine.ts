import {
  AudioPresets,
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
} from 'livekit-client';
import type { AudioConnectionPayload } from '@vo/shared';

export type AudioConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'permission-denied'
  | 'error';

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export interface ScreenShareState {
  active: boolean;
  sharerName: string | null;
  isLocal: boolean;
  videoEl: HTMLVideoElement | null;
}

export interface AudioEngineCallbacks {
  onStatusChange: (status: AudioConnectionStatus, detail?: string) => void;
  onLocalSpeakingChange: (isSpeaking: boolean) => void;
  onRemoteSpeakersChange: (speakerMembershipIds: string[]) => void;
  onMicPermissionChange: (granted: boolean) => void;
  onScreenShareChange?: (state: ScreenShareState) => void;
}

/**
 * Ephemeral, Audio-Only LiveKit WebRTC Engine (Zero Recording, Zero Video).
 * Connects directly from the employee browser to LiveKit SFU with Opus speech preset,
 * DTX silence suppression, RED packet-loss recovery, and strict microphone-only JWTs.
 */
export class VirtualOfficeAudioEngine {
  private callbacks: AudioEngineCallbacks;
  private selfMembershipId: string | null = null;
  private lkRoom: Room | null = null;
  private remoteAudioEls = new Map<string, HTMLAudioElement>();
  private screenShareVideoEl: HTMLVideoElement | null = null;
  private isSharingScreen = false;

  private muted = false;
  private deafened = false;
  private inputDeviceId: string | null = null;
  private outputDeviceId: string | null = null;
  private participantVolumes = new Map<string, number>();

  constructor(callbacks: AudioEngineCallbacks) {
    this.callbacks = callbacks;
  }

  setSelfIdentity(membershipId: string): void {
    this.selfMembershipId = membershipId;
  }

  async listDevices(): Promise<{ inputs: AudioDeviceOption[]; outputs: AudioDeviceOption[] }> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return { inputs: [], outputs: [] };
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Microphone ${idx + 1}`,
      }));
    const outputs = devices
      .filter((d) => d.kind === 'audiooutput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Speaker ${idx + 1}`,
      }));
    return { inputs, outputs };
  }

  async connectToRoom(
    _roomId: string,
    payload: AudioConnectionPayload,
  ): Promise<{ ok: boolean; status: AudioConnectionStatus; detail?: string }> {
    // Always cleanly disconnect previous audio room first (strict room isolation)
    await this.disconnectRoom();

    this.muted = Boolean(payload.autoMutedOnJoin);

    if (!payload.livekitUrl || !payload.livekitToken) {
      const detail =
        'Voice server is not configured yet (missing LiveKit credentials). Ask your workspace admin to configure LiveKit.';
      this.callbacks.onStatusChange('error', detail);
      return { ok: false, status: 'error', detail };
    }

    this.callbacks.onStatusChange('connecting', 'Connecting to room voice...');

    try {
      const room = new Room({
        adaptiveStream: false,
        dynacast: false,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          deviceId: this.inputDeviceId ?? undefined,
        },
        publishDefaults: {
          audioPreset: AudioPresets.speech,
          dtx: true,
          red: true,
        },
      });

      this.lkRoom = room;

      room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
        if (state === ConnectionState.Connected) {
          this.callbacks.onStatusChange('connected');
        } else if (state === ConnectionState.Reconnecting) {
          this.callbacks.onStatusChange('reconnecting', 'Reconnecting room audio...');
        } else if (state === ConnectionState.Disconnected) {
          this.callbacks.onStatusChange('disconnected');
        }
      });

      room.on(
        RoomEvent.TrackSubscribed,
        (track: RemoteTrack, pub, participant: RemoteParticipant) => {
          if (track.kind === Track.Kind.Audio) {
            const el = track.attach() as HTMLAudioElement;
            el.autoplay = true;
            el.muted = this.deafened;
            el.volume = this.participantVolumes.get(participant.identity) ?? 1;
            this.applyOutputSink(el);
            this.remoteAudioEls.set(participant.identity, el);
            return;
          }
          if (track.kind === Track.Kind.Video && pub.source === Track.Source.ScreenShare) {
            const videoEl = track.attach() as HTMLVideoElement;
            videoEl.autoplay = true;
            videoEl.playsInline = true;
            videoEl.muted = true;
            this.screenShareVideoEl = videoEl;
            this.callbacks.onScreenShareChange?.({
              active: true,
              sharerName: participant.name || 'Coworker',
              isLocal: false,
              videoEl,
            });
          }
        },
      );

      room.on(
        RoomEvent.TrackUnsubscribed,
        (track: RemoteTrack, pub, participant: RemoteParticipant) => {
          track.detach().forEach((el) => el.remove());
          if (track.kind === Track.Kind.Audio) {
            this.remoteAudioEls.delete(participant.identity);
          } else if (pub.source === Track.Source.ScreenShare) {
            this.screenShareVideoEl = null;
            this.callbacks.onScreenShareChange?.({
              active: false,
              sharerName: null,
              isLocal: false,
              videoEl: null,
            });
          }
        },
      );

      room.on(RoomEvent.LocalTrackPublished, (pub) => {
        if (pub.source === Track.Source.ScreenShare && pub.track) {
          this.isSharingScreen = true;
          const videoEl = pub.track.attach() as HTMLVideoElement;
          videoEl.autoplay = true;
          videoEl.playsInline = true;
          videoEl.muted = true;
          this.screenShareVideoEl = videoEl;
          this.callbacks.onScreenShareChange?.({
            active: true,
            sharerName: 'You',
            isLocal: true,
            videoEl,
          });
        }
      });

      room.on(RoomEvent.LocalTrackUnpublished, (pub) => {
        if (pub.source === Track.Source.ScreenShare) {
          this.isSharingScreen = false;
          pub.track?.detach().forEach((el) => el.remove());
          this.screenShareVideoEl = null;
          this.callbacks.onScreenShareChange?.({
            active: false,
            sharerName: null,
            isLocal: false,
            videoEl: null,
          });
        }
      });

      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        const ids = speakers.map((s) => s.identity);
        const selfSpeaking = this.selfMembershipId ? ids.includes(this.selfMembershipId) : false;
        this.callbacks.onLocalSpeakingChange(!this.muted && selfSpeaking);
        this.callbacks.onRemoteSpeakersChange(ids);
      });

      await room.connect(payload.livekitUrl, payload.livekitToken);

      try {
        await room.localParticipant.setMicrophoneEnabled(!this.muted);
        this.callbacks.onMicPermissionChange(true);
      } catch (micErr) {
        const detail = this.describeMicError(micErr);
        this.muted = true;
        this.callbacks.onMicPermissionChange(false);
        this.callbacks.onStatusChange('permission-denied', detail);
        return { ok: false, status: 'permission-denied', detail };
      }

      this.callbacks.onStatusChange('connected');
      return { ok: true, status: 'connected' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to connect to audio server';
      this.lkRoom = null;
      this.callbacks.onStatusChange('error', message);
      return { ok: false, status: 'error', detail: message };
    }
  }

  private describeMicError(err: unknown): string {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No microphone was detected on your device. Connect a mic and click Retry Audio.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Your microphone is busy in another app. Close other call apps and click Retry Audio.';
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      return 'Microphone requires HTTPS (or localhost). Open this app over HTTPS to enable voice.';
    }
    return 'Microphone access is blocked. Click the site icon in your browser address bar, allow Microphone, then click Retry Audio.';
  }

  isRoomConnected(): boolean {
    return Boolean(this.lkRoom && this.lkRoom.state === ConnectionState.Connected);
  }

  async setMuted(muted: boolean): Promise<boolean> {
    this.muted = muted;
    if (this.lkRoom) {
      try {
        await this.lkRoom.localParticipant.setMicrophoneEnabled(!muted);
        if (!muted) {
          this.callbacks.onMicPermissionChange(true);
          this.callbacks.onStatusChange('connected');
        }
      } catch {
        this.muted = true;
        this.callbacks.onMicPermissionChange(false);
        this.callbacks.onStatusChange(
          'permission-denied',
          'Microphone access is blocked. Allow microphone permission in your browser bar and click Retry.',
        );
        this.callbacks.onLocalSpeakingChange(false);
        return false;
      }
    }
    if (muted) {
      this.callbacks.onLocalSpeakingChange(false);
    }
    return true;
  }

  async retryMicrophone(): Promise<{ ok: boolean; detail?: string }> {
    if (!this.lkRoom || this.lkRoom.state !== ConnectionState.Connected) {
      return { ok: false, detail: 'Voice room disconnected — reconnecting...' };
    }
    try {
      // Explicitly request microphone access first so browser prompt triggers when allowed
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        const probe = await navigator.mediaDevices.getUserMedia({
          audio: this.inputDeviceId ? { deviceId: { exact: this.inputDeviceId } } : true,
          video: false,
        });
        probe.getTracks().forEach((t) => t.stop());
      }
      await this.lkRoom.localParticipant.setMicrophoneEnabled(true);
      this.muted = false;
      this.callbacks.onMicPermissionChange(true);
      this.callbacks.onStatusChange('connected');
      return { ok: true };
    } catch (err) {
      const detail = this.describeMicError(err);
      this.muted = true;
      this.callbacks.onMicPermissionChange(false);
      this.callbacks.onStatusChange('permission-denied', detail);
      return { ok: false, detail };
    }
  }

  async toggleScreenShare(): Promise<boolean> {
    if (!this.lkRoom) return false;
    const next = !this.isSharingScreen;
    try {
      await this.lkRoom.localParticipant.setScreenShareEnabled(next, { audio: false });
      this.isSharingScreen = next;
      if (!next) {
        this.screenShareVideoEl?.remove();
        this.screenShareVideoEl = null;
        this.callbacks.onScreenShareChange?.({
          active: false,
          sharerName: null,
          isLocal: false,
          videoEl: null,
        });
      }
      return this.isSharingScreen;
    } catch {
      return this.isSharingScreen;
    }
  }

  setDeafened(deafened: boolean): void {
    this.deafened = deafened;
    for (const el of this.remoteAudioEls.values()) {
      el.muted = deafened;
    }
  }

  setParticipantVolume(membershipId: string, volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.participantVolumes.set(membershipId, clamped);
    const el = this.remoteAudioEls.get(membershipId);
    if (el) {
      el.volume = clamped;
    }
  }

  async setInputDevice(deviceId: string): Promise<void> {
    this.inputDeviceId = deviceId;
    if (this.lkRoom) {
      await this.lkRoom.switchActiveDevice('audioinput', deviceId);
    }
  }

  async setOutputDevice(deviceId: string): Promise<void> {
    this.outputDeviceId = deviceId;
    if (this.lkRoom) {
      await this.lkRoom.switchActiveDevice('audiooutput', deviceId);
    }
    for (const el of this.remoteAudioEls.values()) {
      this.applyOutputSink(el);
    }
  }

  private applyOutputSink(el: HTMLAudioElement): void {
    if (!this.outputDeviceId) return;
    const sinkable = el as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (typeof sinkable.setSinkId === 'function') {
      void sinkable.setSinkId(this.outputDeviceId).catch(() => {});
    }
  }

  async disconnectRoom(): Promise<void> {
    if (this.lkRoom) {
      try {
        await this.lkRoom.disconnect(true);
      } catch {
        // ignore
      }
      this.lkRoom = null;
    }

    for (const el of this.remoteAudioEls.values()) {
      el.pause();
      el.srcObject = null;
      el.remove();
    }
    this.remoteAudioEls.clear();
    if (this.screenShareVideoEl) {
      this.screenShareVideoEl.remove();
      this.screenShareVideoEl = null;
    }
    this.isSharingScreen = false;
    this.callbacks.onScreenShareChange?.({
      active: false,
      sharerName: null,
      isLocal: false,
      videoEl: null,
    });

    this.callbacks.onRemoteSpeakersChange([]);
    this.callbacks.onLocalSpeakingChange(false);
    this.callbacks.onStatusChange('disconnected');
  }
}
