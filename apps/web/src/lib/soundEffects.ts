import type { RoomType } from '@vo/shared';

let audioCtx: AudioContext | null = null;
let uiSoundsMuted = false;

export function setUiSoundsMuted(muted: boolean): void {
  uiSoundsMuted = muted;
}

export function isUiSoundsMuted(): boolean {
  return uiSoundsMuted;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Subtle, tactile wooden double-knock synthesized via Web Audio API.
 */
export function playDoorKnockSound(): void {
  if (uiSoundsMuted) return;
  const ctx = getCtx();
  if (!ctx) return;

  const tap = (offsetSec: number, freq: number, gainPeak: number) => {
    const now = ctx.currentTime + offsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.065);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240, now);
    filter.Q.setValueAtTime(2.5, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.09);
  };

  tap(0, 175, 0.28);
  tap(0.16, 195, 0.24);
}

/**
 * Quiet, warm acoustic cue when entering a room or having a knock accepted.
 */
export function playRoomChime(variant: 'enter' | 'accept' = 'enter'): void {
  if (uiSoundsMuted) return;
  const ctx = getCtx();
  if (!ctx) return;

  const notes = variant === 'accept' ? [440, 554.37] : [392];
  notes.forEach((freq, idx) => {
    const now = ctx.currentTime + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  });
}

/**
 * Tactile, restrained physical room-entry cue calibrated to the room architecture.
 */
export function playDoorStepSound(roomType: RoomType): void {
  if (uiSoundsMuted) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;

  if (roomType === 'CABIN') {
    // Soft solid-wood door latch click followed by warm low tone
    const latch = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latch.type = 'triangle';
    latch.frequency.setValueAtTime(320, now);
    latch.frequency.exponentialRampToValueAtTime(110, now + 0.035);
    latchGain.gain.setValueAtTime(0.001, now);
    latchGain.gain.linearRampToValueAtTime(0.11, now + 0.004);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    latch.connect(latchGain);
    latchGain.connect(ctx.destination);
    latch.start(now);
    latch.stop(now + 0.05);
  }

  // Gentle room tone cue (higher/airier on veranda, warmer in canteen/work bay)
  const tone = ctx.createOscillator();
  const gain = ctx.createGain();
  tone.type = 'sine';
  const baseFreq =
    roomType === 'VERANDA'
      ? 523.25
      : roomType === 'CANTEEN'
        ? 440
        : roomType === 'CABIN'
          ? 349.23
          : 392;

  tone.frequency.setValueAtTime(baseFreq, now + 0.03);
  gain.gain.setValueAtTime(0.001, now + 0.03);
  gain.gain.linearRampToValueAtTime(0.055, now + 0.055);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

  tone.connect(gain);
  gain.connect(ctx.destination);
  tone.start(now + 0.03);
  tone.stop(now + 0.26);
}

/**
 * Delicate soft tick when gliding to a different chair inside a room.
 */
export function playSeatChangeSound(): void {
  if (uiSoundsMuted) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(240, now);
  osc.frequency.exponentialRampToValueAtTime(135, now + 0.045);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(520, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.06, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.065);
}

export type RoomAmbienceMode = 'studio' | 'veranda' | 'canteen' | 'quiet';

/**
 * Whisper-quiet procedural Web Audio room ambience bed.
 * Uses filtered pink/brown noise with slow organic modulation — zero external media files,
 * zero audio fatigue, and clean teardown on room switch or deafen.
 */
export class RoomAmbienceEngine {
  private source: AudioBufferSourceNode | null = null;
  private lfo: OscillatorNode | null = null;
  private masterGain: GainNode | null = null;
  private activeMode: RoomAmbienceMode | null = null;

  start(mode: RoomAmbienceMode): void {
    if (this.activeMode === mode && this.source) return;
    this.stop();

    const ctx = getCtx();
    if (!ctx) return;

    // Generate 4 seconds of soft pink-weighted noise (Paul Kellet's filter)
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const masterGain = ctx.createGain();

    if (mode === 'veranda') {
      // Gentle open-air breeze swell
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.7;
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 120;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
    } else if (mode === 'canteen') {
      // Warm low-mid dining room warmth
      filter.type = 'bandpass';
      filter.frequency.value = 460;
      filter.Q.value = 0.9;
      lfo.frequency.value = 0.18;
      lfoGain.gain.value = 55;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
    } else if (mode === 'studio') {
      // Soft modern office room air
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      lfo.frequency.value = 0.07;
      lfoGain.gain.value = 25;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
    } else {
      // Quiet cabin acoustic stillness
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      lfo.frequency.value = 0.05;
      lfoGain.gain.value = 15;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
    }

    const targetLevel =
      mode === 'veranda' ? 0.045 : mode === 'canteen' ? 0.036 : mode === 'studio' ? 0.025 : 0.018;

    const now = ctx.currentTime;
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(targetLevel, now + 0.9);

    source.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    source.start(now);
    lfo.start(now);

    this.source = source;
    this.lfo = lfo;
    this.masterGain = masterGain;
    this.activeMode = mode;
  }

  stop(): void {
    const ctx = audioCtx;
    const source = this.source;
    const lfo = this.lfo;
    const masterGain = this.masterGain;

    this.source = null;
    this.lfo = null;
    this.masterGain = null;
    this.activeMode = null;

    if (!source || !masterGain || !ctx) return;

    try {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      setTimeout(() => {
        try {
          source.stop();
          lfo?.stop();
          source.disconnect();
          masterGain.disconnect();
        } catch {
          // already stopped
        }
      }, 380);
    } catch {
      // ignore teardown errors
    }
  }
}
