/**
 * Lightweight, 100% offline Web Audio API synthesizer for the Stage 4
 * Magnetic Soft-Snap Landscape Jigsaw Puzzle.
 *
 * Zero external audio files. Auto-resumes AudioContext on first user gesture
 * and respects the global SFX mute toggle in soundEngine.
 */

import { soundEngine } from './soundEngine';

class JigsawAudioSynth {
  private fallbackCtx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!soundEngine.isEnabled()) return null;

    try {
      const shared = soundEngine.getAudioContext();
      let ctx = shared;
      if (!ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        if (!this.fallbackCtx) {
          this.fallbackCtx = new AudioCtx();
        }
        ctx = this.fallbackCtx;
      }

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
        const length = Math.max(1, Math.floor(ctx.sampleRate * 0.12));
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      }

      return ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    try {
      this.getContext();
    } catch {
      // Ignore Web Audio autoplay restrictions
    }
  }

  /**
   * Ultra-soft 25ms tactile tap when picking up a puzzle piece.
   */
  public playPickupSound(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(510, now + 0.025);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.032);
    } catch {
      // Safe no-op
    }
  }

  /**
   * Realistic 3-layer magnetic clack-click when a piece snaps home:
   *  1. Magnetic Thud: warm sine/triangle drop (210Hz -> 85Hz over 45ms)
   *  2. Crisp Magnet Click: tight bandpass noise transient (~2400Hz, 18ms decay) at +8ms
   *  3. Subtle Sparkle: quiet pastel bell overtone (1046.5Hz, 90ms decay)
   */
  public playMagnetSnapSound(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Layer 1: Magnetic Thud (210Hz -> 85Hz over 45ms)
      const thudSine = ctx.createOscillator();
      const thudTri = ctx.createOscillator();
      const thudGain = ctx.createGain();
      const triGain = ctx.createGain();

      thudSine.type = 'sine';
      thudSine.frequency.setValueAtTime(210, now);
      thudSine.frequency.exponentialRampToValueAtTime(85, now + 0.045);

      thudTri.type = 'triangle';
      thudTri.frequency.setValueAtTime(210, now);
      thudTri.frequency.exponentialRampToValueAtTime(85, now + 0.045);
      triGain.gain.setValueAtTime(0.32, now);

      thudGain.gain.setValueAtTime(0.0001, now);
      thudGain.gain.linearRampToValueAtTime(0.2, now + 0.004);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

      thudSine.connect(thudGain);
      thudTri.connect(triGain);
      triGain.connect(thudGain);
      thudGain.connect(ctx.destination);

      thudSine.start(now);
      thudTri.start(now);
      thudSine.stop(now + 0.058);
      thudTri.stop(now + 0.058);

      // Layer 2: Crisp Magnet Click (~2400Hz bandpass noise, 18ms decay, +8ms offset)
      if (this.noiseBuffer) {
        const clickStart = now + 0.008;
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2400, clickStart);
        filter.Q.setValueAtTime(2.6, clickStart);

        const clickGain = ctx.createGain();
        clickGain.gain.setValueAtTime(0.0001, clickStart);
        clickGain.gain.linearRampToValueAtTime(0.16, clickStart + 0.002);
        clickGain.gain.exponentialRampToValueAtTime(0.0001, clickStart + 0.018);

        noise.connect(filter);
        filter.connect(clickGain);
        clickGain.connect(ctx.destination);
        noise.start(clickStart);
        noise.stop(clickStart + 0.024);
      }

      // Layer 3: Subtle Sparkle pastel bell overtone (1046.5Hz, 90ms decay)
      const sparkleStart = now + 0.012;
      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(1046.5, sparkleStart);

      bellGain.gain.setValueAtTime(0.0001, sparkleStart);
      bellGain.gain.linearRampToValueAtTime(0.038, sparkleStart + 0.007);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, sparkleStart + 0.09);

      bell.connect(bellGain);
      bellGain.connect(ctx.destination);
      bell.start(sparkleStart);
      bell.stop(sparkleStart + 0.1);
    } catch {
      // Safe no-op
    }
  }

  /**
   * Warm ascending 4-note pastel harp/chime arpeggio when all pieces snap home.
   */
  public playPuzzleCompleteSound(): void {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 -> E5 -> G5 -> C6
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.085;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const overGain = ctx.createGain();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(freq * 2, start);
        overGain.gain.setValueAtTime(0.2, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.085, start + 0.014);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + 0.45);
        overtone.stop(start + 0.45);
      });
    } catch {
      // Safe no-op
    }
  }
}

export const jigsawAudio = new JigsawAudioSynth();
