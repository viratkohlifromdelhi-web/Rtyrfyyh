/**
 * Lightweight, zero-dependency offline Web Audio API micro-foley engine for the
 * 34-second interactive Stage 3.5 Scrapbook Finale.
 *
 * - 100% offline procedural synthesis (zero external audio files)
 * - Master gain kept whisper-quiet (~18%) so Be My Baby remains the star
 * - Respects global soundEngine mute state & fails silently on any AudioContext restriction
 */

import { soundEngine } from './soundEngine';

export const SCRAPBOOK_FOLEY_MASTER_GAIN = 0.18;

let sharedCtx: AudioContext | null = null;

function getReadyAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!soundEngine.isEnabled()) return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => {
        // Ignore autoplay suspension when not inside a live gesture
      });
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function createMasterBus(ctx: AudioContext): GainNode {
  const master = ctx.createGain();
  master.gain.setValueAtTime(SCRAPBOOK_FOLEY_MASTER_GAIN, ctx.currentTime);
  master.connect(ctx.destination);
  return master;
}

function createNoiseBurstBuffer(
  ctx: AudioContext,
  durationSec: number,
  decayFactor: number,
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const env = Math.exp(-i / Math.max(1, length * decayFactor));
    channel[i] = (Math.random() * 2 - 1) * env;
  }
  return buffer;
}

/**
 * Soft warm cork/paper pop when the crimson M wax seal breaks open.
 */
export function playWaxPopSound(): void {
  const ctx = getReadyAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = createMasterBus(ctx);

    // 1. Warm rounded wax pop transient (290Hz -> 105Hz)
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(105, now + 0.075);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.62, now + 0.01);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(oscGain);
    oscGain.connect(master);
    osc.start(now);
    osc.stop(now + 0.09);

    // 2. Delicate envelope paper unseal crackle
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBurstBuffer(ctx, 0.04, 0.28);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1550, now);
    filter.Q.setValueAtTime(1.4, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.32, now + 0.012);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(master);
    noise.start(now + 0.012);
  } catch {
    // Graceful silent fallback
  }
}

/**
 * Tactile muted low-mid thump (150Hz -> 65Hz) + crisp paper rustle when APPROVED 17 stamps down.
 */
export function playStampThumpSound(): void {
  const ctx = getReadyAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = createMasterBus(ctx);

    // 1. Low-mid rubber stamp body impact (150Hz -> 65Hz)
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.11);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(340, now);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.85, now + 0.008);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);

    osc.connect(lowpass);
    lowpass.connect(oscGain);
    oscGain.connect(master);
    osc.start(now);
    osc.stop(now + 0.13);

    // 2. Crisp cardstock rustle transient
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBurstBuffer(ctx, 0.048, 0.24);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1950, now);
    bandpass.Q.setValueAtTime(1.5, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.38, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(master);
    noise.start(now);
  } catch {
    // Graceful silent fallback
  }
}

/**
 * Crisp retro digicam mechanical shutter click (~2800Hz filtered transient).
 */
export function playShutterClickSound(): void {
  const ctx = getReadyAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = createMasterBus(ctx);

    // 1. High-precision shutter leaf snap (~2800Hz filtered noise)
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBurstBuffer(ctx, 0.028, 0.22);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(2800, now);
    bandpass.Q.setValueAtTime(1.9, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.58, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(master);
    noise.start(now);

    // 2. Tiny metallic mirror/release tick 16ms later
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1720, now + 0.016);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.036);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.setValueAtTime(0.24, now + 0.016);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(oscGain);
    oscGain.connect(master);
    osc.start(now + 0.015);
    osc.stop(now + 0.042);
  } catch {
    // Graceful silent fallback
  }
}

/**
 * Gentle glossy photo-paper lift tap for Scene 6 Polaroids.
 */
export function playPolaroidTapSound(): void {
  const ctx = getReadyAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = createMasterBus(ctx);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.07);
  } catch {
    // Graceful silent fallback
  }
}

/**
 * Soft ascending 3-note pastel bell shimmer when the strawberry cake candle puffs out.
 */
export function playWishChimeSound(): void {
  const ctx = getReadyAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = createMasterBus(ctx);

    const notes = [1046.5, 1318.51, 1567.98]; // C6 -> E6 -> G6 warm pastel triad
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const shimmer = ctx.createOscillator();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(freq * 2, start);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.42 - idx * 0.04, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.56);

      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.0001, start);
      shimmerGain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);

      osc.connect(gain);
      shimmer.connect(shimmerGain);
      gain.connect(master);
      shimmerGain.connect(master);

      osc.start(start);
      osc.stop(start + 0.58);
      shimmer.start(start);
      shimmer.stop(start + 0.36);
    });
  } catch {
    // Graceful silent fallback
  }
}

/**
 * Shimmering C6 -> E6 -> G6 -> soft C7 harp arpeggio when the Scene 5 Golden Foil scratch-off reveals.
 */
export function playFoilRevealChime(): void {
  const ctx = getReadyAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = createMasterBus(ctx);

    const notes = [1046.5, 1318.51, 1567.98, 2093.0]; // C6 -> E6 -> G6 -> soft C7
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.068;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 1.5, start);

      const gain = ctx.createGain();
      const peak = idx === notes.length - 1 ? 0.28 : 0.38 - idx * 0.03;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.62);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.0001, start);
      overtoneGain.gain.linearRampToValueAtTime(0.09, start + 0.012);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      gain.connect(master);
      overtoneGain.connect(master);

      osc.start(start);
      osc.stop(start + 0.64);
      overtone.start(start);
      overtone.stop(start + 0.3);
    });
  } catch {
    // Graceful silent fallback
  }
}

/**
 * Tactile 240ms warm paper-turn sweep when Scene 7 Polaroids turns over like a scrapbook notebook page.
 */
export function playPageTurnSound(): void {
  const ctx = getReadyAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = createMasterBus(ctx);

    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBurstBuffer(ctx, 0.26, 0.42);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(420, now);
    lowpass.frequency.exponentialRampToValueAtTime(1650, now + 0.11);
    lowpass.frequency.exponentialRampToValueAtTime(520, now + 0.24);
    lowpass.Q.setValueAtTime(1.1, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.065);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.245);

    noise.connect(lowpass);
    lowpass.connect(gain);
    gain.connect(master);
    noise.start(now);
  } catch {
    // Graceful silent fallback
  }
}

/**
 * Playful 110ms ascending pastel bunny chirp (680Hz -> 980Hz) when tapping Modino's Scene 8 cameo.
 */
export function playModinoChirpSound(): void {
  const ctx = getReadyAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const master = createMasterBus(ctx);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.11);

    const sparkle = ctx.createOscillator();
    sparkle.type = 'triangle';
    sparkle.frequency.setValueAtTime(1360, now + 0.02);
    sparkle.frequency.exponentialRampToValueAtTime(1960, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.46, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    const sparkleGain = ctx.createGain();
    sparkleGain.gain.setValueAtTime(0.0001, now);
    sparkleGain.gain.setValueAtTime(0.14, now + 0.02);
    sparkleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    sparkle.connect(sparkleGain);
    gain.connect(master);
    sparkleGain.connect(master);

    osc.start(now);
    osc.stop(now + 0.14);
    sparkle.start(now + 0.018);
    sparkle.stop(now + 0.13);
  } catch {
    // Graceful silent fallback
  }
}

