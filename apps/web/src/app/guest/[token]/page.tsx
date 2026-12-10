'use client';

import { use, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Building2,
  DoorOpen,
  Headphones,
  Loader2,
  LogOut,
  Mic,
  MicOff,
  ShieldCheck,
  VolumeX,
} from 'lucide-react';
import type { AudioConnectionPayload } from '@vo/shared';
import { VirtualOfficeAudioEngine, type AudioConnectionStatus } from '@/lib/audioEngine';

interface GuestPassInfo {
  companyName: string;
  roomId: string;
  roomName: string;
  roomType: string;
  label: string;
  requiresApproval: boolean;
  expiresAt: string;
}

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
  const [isMuted, setIsMuted] = useState(false);
  const [isDeafened, setIsDeafened] = useState(false);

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
      },
      onLocalSpeakingChange: () => {},
      onRemoteSpeakersChange: () => {},
      onMicPermissionChange: () => {},
    });
    engine.setSelfIdentity(data.guestId as string);
    audioRef.current = engine;
    setPhase('in-room');
    setStatusMessage('Connected to ephemeral audio room');
    await engine.connectToRoom(info?.roomId ?? 'guest', audio);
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
    await audioRef.current?.setMuted(next);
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
    setPhase('left');
  }

  return (
    <div className="min-h-[100dvh] drafting-floor flex flex-col justify-between p-4 sm:p-6">
      <div className="mx-auto w-full max-w-md pt-4 sm:pt-10">
        <div className="inline-flex items-center gap-2.5 mb-6 sm:mb-8">
          <span className="h-7 w-7 rounded border border-ink-900 bg-ink-900 text-paper-50 flex items-center justify-center">
            <Building2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
          <span className="font-semibold tracking-[-0.02em] text-[15px]">
            {info?.companyName ?? 'Commonfloor Guest'}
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
                Your ephemeral audio session has been closed. Zero audio was recorded.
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
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-studio-emerald">
                    GUEST AUDIO LIVE
                  </p>
                  <h1 className="mt-0.5 text-lg font-semibold text-ink-900">{info.roomName}</h1>
                  <p className="text-xs text-ink-500">
                    Joined as <strong>{guestName}</strong> · {info.label}
                  </p>
                </div>
                <span className="h-3 w-3 rounded-full bg-studio-emerald animate-pulse" />
              </div>

              <div className="rounded-md border border-paper-200 bg-paper-50 p-3 text-xs text-ink-600">
                Audio state:{' '}
                <strong className="font-mono uppercase text-ink-900">{audioStatus}</strong>
                {statusMessage && <p className="mt-1 text-[11px] text-ink-500">{statusMessage}</p>}
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleMute()}
                  className="inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2 py-2.5 text-[11px] sm:text-xs font-medium text-ink-900 hover:bg-paper-200"
                >
                  {isMuted ? <MicOff className="h-3.5 w-3.5 text-studio-brick shrink-0" /> : <Mic className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{isMuted ? 'Unmute' : 'Mic On'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleDeafen}
                  className="inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border border-paper-300 bg-paper-50 px-2 py-2.5 text-[11px] sm:text-xs font-medium text-ink-900 hover:bg-paper-200"
                >
                  {isDeafened ? <VolumeX className="h-3.5 w-3.5 text-studio-brick shrink-0" /> : <Headphones className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{isDeafened ? 'Muted' : 'Audio'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLeave()}
                  className="inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border border-[#E5B8B3] bg-[#FBEFED] px-2 py-2.5 text-[11px] sm:text-xs font-medium text-studio-brick hover:bg-[#F7E0DC]"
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
                <span>External Guest Pass · Zero Signup</span>
              </div>
              <h1 className="mt-1.5 text-xl font-semibold text-ink-900">{info.roomName}</h1>
              <p className="mt-1 text-xs text-ink-500">
                {info.companyName} · {info.label}
                {info.requiresApproval ? ' · Host admits you from lobby' : ' · Instant entry'}
              </p>

              {statusMessage && (
                <div className="mt-3 rounded border border-[#E5B8B3] bg-[#FBEFED] px-3 py-2 text-xs text-studio-brick">
                  {statusMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-ink-700 mb-1">Your Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                    className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-sm text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                  />
                </div>
                {info.requiresApproval && (
                  <div>
                    <label className="block text-xs font-medium text-ink-700 mb-1">
                      Short Note <span className="text-ink-400 font-normal">(optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Here for the 2 PM interview"
                      className="w-full rounded-md border border-paper-300 bg-paper-50 px-3 py-2 text-xs text-ink-900 focus:border-ink-900 focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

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

      <footer className="text-center font-mono text-[11px] text-ink-400 py-4">
        Ephemeral microphone-only audio · Zero call recording
      </footer>
    </div>
  );
}
