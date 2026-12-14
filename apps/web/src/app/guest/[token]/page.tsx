'use client';

import { BrandMark } from '@/components/landing/BrandMark';
import { use, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  DoorOpen,
  Headphones,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  ShieldCheck,
  VolumeX,
} from 'lucide-react';
import type { AudioConnectionPayload } from '@vo/shared';
import {
  VirtualOfficeAudioEngine,
  type AudioConnectionStatus,
  type AudioDeviceOption,
} from '@/lib/audioEngine';
import { MicPermissionModal } from '@/components/office/MicPermissionModal';

interface GuestPassInfo {
  companyName: string;
  roomId: string;
  roomName: string;
  roomType: string;
  label: string;
  requiresApproval: boolean;
  expiresAt: string;
}

const AUDIO_STATUS_LABELS: Record<AudioConnectionStatus, string> = {
  disconnected: 'Not connected',
  connecting: 'Connecting voice...',
  connected: 'HD Voice Connected',
  reconnecting: 'Reconnecting voice...',
  'permission-denied': 'Microphone blocked (Listening only)',
  error: 'Voice connection issue',
};

export default function GuestPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const audioRef = useRef<VirtualOfficeAudioEngine | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [info, setInfo] = useState<GuestPassInfo | null>(null);
  const [loadError, setLoadError] = useState('');
  const [guestName, setGuestName] = useState('');
  const [note, setNote] = useState('');
  const [guestId, setGuestId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'lobby' | 'waiting' | 'in-room' | 'left'>('lobby');
  const [statusMessage, setStatusMessage] = useState('');
  const [audioStatus, setAudioStatus] = useState<AudioConnectionStatus>('disconnected');
  const [joinMuted, setJoinMuted] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);
  const [isLocalSpeaking, setIsLocalSpeaking] = useState(false);
  const [inputDevices, setInputDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedInputId, setSelectedInputId] = useState('');
  const [retryingMic, setRetryingMic] = useState(false);
  const [micModalOpen, setMicModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/guest/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setLoadError(data.error ?? 'Invalid or expired guest link.');
          return;
        }
        setInfo(data as GuestPassInfo);
      })
      .catch(() => {
        if (active) setLoadError('Network error loading guest link.');
      });

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) => {
          if (!active) return;
          setInputDevices(
            list
              .filter((d) => d.kind === 'audioinput')
              .map((d, i) => ({
                deviceId: d.deviceId,
                label: d.label || `Microphone ${i + 1}`,
              })),
          );
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      void audioRef.current?.disconnectRoom();
    };
  }, [token]);

  async function attemptJoin(currentGuestId?: string) {
    const res = await fetch(`/api/guest/${encodeURIComponent(token)}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guestName: guestName.trim(),
        guestId: currentGuestId ?? guestId ?? undefined,
        note: note.trim(),
      }),
    });
    const data = await res.json();

    if (res.status === 202) {
      const assignedId = (data.guestId as string) || currentGuestId || '';
      if (assignedId) setGuestId(assignedId);
      setPhase('waiting');
      setStatusMessage(data.message ?? 'Waiting for host approval...');
      if (!pollTimerRef.current && assignedId) {
        pollTimerRef.current = setInterval(() => {
          void attemptJoin(assignedId);
        }, 2500);
      }
      return;
    }

    if (!res.ok) {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      setPhase('lobby');
      setStatusMessage(data.error ?? 'Could not join room.');
      return;
    }

    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    const audio = data.audio as AudioConnectionPayload;
    const engine = new VirtualOfficeAudioEngine({
      onStatusChange: (s, detail) => {
        setAudioStatus(s);
        if (detail) setStatusMessage(detail);
        else if (s === 'connected') setStatusMessage('');
        if (s === 'permission-denied') setMicModalOpen(true);
        else if (s === 'connected') setMicModalOpen(false);
      },
      onLocalSpeakingChange: (speaking) => setIsLocalSpeaking(speaking),
      onRemoteSpeakersChange: () => {},
      onMicPermissionChange: () => {},
    });
    engine.setSelfIdentity(data.guestId as string);
    if (selectedInputId) {
      await engine.setInputDevice(selectedInputId);
    }
    audioRef.current = engine;
    const startMuted = joinMuted || Boolean(audio.autoMutedOnJoin);
    setIsMuted(startMuted);
    setPhase('in-room');
    setStatusMessage('');
    await engine.connectToRoom(info?.roomId ?? 'guest', {
      ...audio,
      autoMutedOnJoin: startMuted,
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!guestName.trim()) return;
    setStatusMessage('');
    void attemptJoin();
  }

  async function handleToggleMute() {
    const next = !isMuted;
    setIsMuted(next);
    const ok = await audioRef.current?.setMuted(next);
    if (ok === false) {
      setIsMuted(true);
    }
  }

  async function handleRetryMic(): Promise<boolean> {
    if (retryingMic) return false;
    setRetryingMic(true);
    try {
      if (
        audioStatus === 'permission-denied' &&
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices?.getUserMedia
      ) {
        try {
          const probe = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          probe.getTracks().forEach((t) => t.stop());
        } catch {
          setMicModalOpen(true);
          return false;
        }
      }
      if (audioRef.current?.isRoomConnected()) {
        const res = await audioRef.current.retryMicrophone();
        if (res.ok) {
          setIsMuted(false);
          setStatusMessage('');
          setMicModalOpen(false);
          return true;
        }
        if (res.detail) setStatusMessage(res.detail);
        setMicModalOpen(true);
        return false;
      }
      await attemptJoin();
      return true;
    } finally {
      setRetryingMic(false);
    }
  }

  function handleToggleDeafen() {
    const next = !isDeafened;
    setIsDeafened(next);
    audioRef.current?.setDeafened(next);
  }

  async function handleLeave() {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    await audioRef.current?.disconnectRoom();
    setIsLocalSpeaking(false);
    setPhase('left');
  }

  return (
    <div className="min-h-[100dvh] drafting-floor flex flex-col justify-between p-4 sm:p-6">
      <div className="mx-auto w-full max-w-md pt-4 sm:pt-10">
        <div className="inline-flex items-center gap-2.5 mb-6 sm:mb-8">
          <BrandMark className="h-7 w-7" />
          <span className="font-semibold tracking-[-0.02em] text-[15px]">
            {info?.companyName ?? 'RemoteAtrium Guest'}
          </span>
        </div>

        <div className="rounded-lg border border-paper-300 bg-white p-5 sm:p-7 shadow-room">
          {loadError ? (
            <div className="text-center py-4 space-y-2">
              <p className="text-sm font-semibold text-studio-brick">Guest Link Unavailable</p>
              <p className="text-xs text-ink-500">{loadError}</p>
            </div>
          ) : !info ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs font-mono text-ink-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading guest meeting pass...
            </div>
          ) : phase === 'left' ? (
            <div className="text-center py-6 space-y-3">
              <p className="text-sm font-semibold text-ink-900">You left {info.roomName}</p>
              <p className="text-xs text-ink-500">
                Your live audio session has closed. Nothing was recorded.
              </p>
              <button
                type="button"
                onClick={() => setPhase('lobby')}
                className="rounded-md bg-ink-900 px-4 py-2 text-xs font-medium text-paper-50 hover:bg-ink-700"
              >
                Rejoin Room
              </button>
            </div>
          ) : phase === 'in-room' ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-studio-emerald">
                    <Radio className="h-3 w-3" />
                    {isLocalSpeaking && !isMuted ? 'YOU ARE SPEAKING' : 'GUEST VOICE LIVE'}
                  </p>
                  <h1 className="mt-0.5 text-lg font-semibold text-ink-900">{info.roomName}</h1>
                  <p className="text-xs text-ink-500">
                    Joined as <strong>{guestName}</strong> · {info.label}
                  </p>
                </div>
                <span
                  className={`h-3 w-3 rounded-full shrink-0 ${
                    audioStatus === 'connected'
                      ? isLocalSpeaking && !isMuted
                        ? 'bg-studio-emerald ring-4 ring-[#C1DFCE]'
                        : 'bg-studio-emerald'
                      : audioStatus === 'permission-denied' || audioStatus === 'error'
                        ? 'bg-studio-brick'
                        : 'bg-studio-amber animate-pulse'
                  }`}
                />
              </div>

              <div
                className={`rounded-md border p-3 text-xs ${
                  audioStatus === 'permission-denied' || audioStatus === 'error'
                    ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick'
                    : 'border-paper-200 bg-paper-50 text-ink-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    {(audioStatus === 'permission-denied' || audioStatus === 'error') && (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {AUDIO_STATUS_LABELS[audioStatus]}
                  </span>
                  {(audioStatus === 'permission-denied' || audioStatus === 'error') && (
                    <button
                      type="button"
                      onClick={() => void handleRetryMic()}
                      disabled={retryingMic}
                      className="inline-flex items-center gap-1 rounded bg-white border border-[#E5B8B3] px-2 py-1 text-[11px] font-semibold text-studio-brick hover:bg-[#F7E0DC] disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3 w-3 ${retryingMic ? 'animate-spin' : ''}`} />
                      {retryingMic ? 'Retrying...' : 'Retry Audio'}
                    </button>
                  )}
                </div>
                {statusMessage && <p className="mt-1 text-[11px] opacity-90">{statusMessage}</p>}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleMute()}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-2 py-2.5 text-xs font-medium transition-colors ${
                    isMuted
                      ? 'border-[#E5B8B3] bg-[#FBEFED] text-studio-brick hover:bg-[#F7E0DC]'
                      : 'border-ink-900 bg-ink-900 text-paper-50 hover:bg-ink-700'
                  }`}
                >
                  {isMuted ? <MicOff className="h-3.5 w-3.5 shrink-0" /> : <Mic className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{isMuted ? 'Unmute' : 'Mic On'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleDeafen}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2 py-2.5 text-xs font-medium text-ink-900 hover:bg-paper-200"
                >
                  {isDeafened ? (
                    <VolumeX className="h-3.5 w-3.5 text-studio-brick shrink-0" />
                  ) : (
                    <Headphones className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{isDeafened ? 'Audio Off' : 'Audio On'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLeave()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-2 py-2.5 text-xs font-medium text-studio-brick hover:bg-[#F7E0DC]"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Leave</span>
                </button>
              </div>
            </div>
          ) : phase === 'waiting' ? (
            <div className="text-center py-6 space-y-3">
              <Loader2 className="h-6 w-6 animate-spin text-studio-amber mx-auto" />
              <h2 className="text-sm font-semibold text-ink-900">Waiting at {info.roomName}</h2>
              <p className="text-xs text-ink-500">{statusMessage}</p>
              <button
                type="button"
                onClick={() => void handleLeave()}
                className="rounded border border-paper-300 px-3 py-1.5 text-xs text-ink-600 hover:bg-paper-100"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-[10.5px] font-mono uppercase tracking-[0.08em] text-studio-emerald">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>External Guest Pass · No Account Needed</span>
              </div>
              <h1 className="mt-1.5 text-xl font-semibold text-ink-900">{info.roomName}</h1>
              <p className="mt-1 text-xs text-ink-500">
                {info.companyName} · {info.label}
                {info.requiresApproval ? ' · Host admits you from lobby' : ' · Instant entry'}
              </p>

              {statusMessage && (
                <div
                  role="alert"
                  className="mt-3 rounded border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick"
                >
                  {statusMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                <div>
                  <label htmlFor="guest-name" className="block text-xs font-medium text-ink-700 mb-1">
                    Your Name
                  </label>
                  <input
                    id="guest-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2.5 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                  />
                </div>
                {info.requiresApproval && (
                  <div>
                    <label htmlFor="guest-note" className="block text-xs font-medium text-ink-700 mb-1">
                      Short Note <span className="text-ink-400 font-normal">(optional)</span>
                    </label>
                    <input
                      id="guest-note"
                      type="text"
                      maxLength={120}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Here for the 2 PM interview"
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                {/* Pre-join Audio Check */}
                <div className="rounded-md border border-paper-200 bg-paper-50 p-3 space-y-2.5">
                  <p className="text-[11px] font-semibold text-ink-700">Pre-join Audio Setup</p>
                  {inputDevices.length > 0 && (
                    <div>
                      <label htmlFor="guest-mic" className="block text-[11px] text-ink-500 mb-1">
                        Microphone
                      </label>
                      <select
                        id="guest-mic"
                        value={selectedInputId}
                        onChange={(e) => setSelectedInputId(e.target.value)}
                        className="w-full rounded border border-paper-300 bg-white px-2.5 py-1.5 text-xs text-ink-900"
                      >
                        <option value="">System Default Microphone</option>
                        {inputDevices.map((d) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <label className="flex items-center gap-2 text-xs text-ink-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={joinMuted}
                      onChange={(e) => setJoinMuted(e.target.checked)}
                      className="rounded border-paper-300 text-ink-900 focus:ring-ink-900"
                    />
                    <span>Join with microphone muted</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-ink-900 px-4 py-2.5 text-sm font-medium text-paper-50 hover:bg-ink-700"
                >
                  <DoorOpen className="h-4 w-4" />
                  {info.requiresApproval ? 'Knock & Join Room' : 'Enter Meeting Room'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      <footer className="text-center text-xs text-ink-400 py-4">
        Live voice only · Zero call recording
      </footer>

      <MicPermissionModal
        open={micModalOpen && phase === 'in-room'}
        roomName={info?.roomName}
        detail={statusMessage}
        onRetryAudio={handleRetryMic}
        onClose={() => setMicModalOpen(false)}
      />
    </div>
  );
}
