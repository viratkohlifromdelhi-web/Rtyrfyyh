/**
 * Persistent Dual-Deck Alternating HTML5 <audio> BGM Remix Engine wired to:
 *  - Deck A: `public/Milky - Just The Way You Are (Official Audio).mp3` (Turn 1: 10s, subsequent: 12s)
 *  - Deck B: `public/She & Him - I Thought I Saw Your Face Today (1).mp3` (cued at 0:25, 13s turns)
 *
 * Features smooth 2.5s equal-power crossfades, resume-from-position DJ remix looping,
 * shared WeakMap-guarded Web Audio GainNode routing (with native audio.volume fallback),
 * smart background/visibility & Voice Note pause, interactive SFX ducking, and Modino rhythm sync.
 */
import {
  AUDIO_CONTEXT_RESUME_TIMEOUT_MS,
  AUTOPLAY_HANDOFF_FADE_MS,
  BG_MUSIC_SRC,
  CASE_FILE_DUCK_DOWN_MS,
  CASE_FILE_DUCK_GAIN,
  CASE_FILE_RESTORE_MS,
  CELEBRATION_DIP_GAIN,
  CELEBRATION_DIP_HOLD_MS,
  CELEBRATION_DIP_RAMP_MS,
  CELEBRATION_SETTLE_MS,
  CELEBRATION_SWELL_GAIN,
  CELEBRATION_SWELL_HOLD_MS,
  CELEBRATION_SWELL_RAMP_MS,
  DEFAULT_BG_MUSIC_GAIN,
  MANUAL_PAUSE_FADE_MS,
  MANUAL_PLAY_FADE_MS,
  MODE_TRANSITION_MS,
  REPLAY_FADE_OUT_MS,
  SCANNER_DUCK_DOWN_MS,
  SCANNER_DUCK_GAIN,
  SCANNER_RESTORE_MS,
  SCANNER_VERDICT_HOLD_MS,
  SCRATCH_DUCK_GAIN,
  SCRATCH_DUCK_HOLD_MS,
  SCRATCH_DUCK_RAMP_MS,
  SCRATCH_RESTORE_MS,
  UNLOCK_FADE_MS,
  VAULT_DUCK_DOWN_MS,
  VAULT_DUCK_GAIN,
  VAULT_RESTORE_DELAY_MS,
  VAULT_RESTORE_MS,
  VISIBILITY_RESUME_FADE_MS,
  VOICE_ACTIVITY_FADE_OUT_MS,
  VOICE_ACTIVITY_RESUME_FADE_MS,
  WHEEL_DUCK_DOWN_MS,
  WHEEL_DUCK_GAIN,
  WHEEL_RESTORE_DELAY_MS,
  WHEEL_RESTORE_MS,
  clampGain,
  getBaseGainForMode,
  resolveEffectiveMusicGain,
  resumeAudioContextBounded,
  shouldResumeBgmAfterVisibility,
  shouldTriggerAutoplayUnlock,
  type ActiveDuckMap,
  type DuckChannel,
  type MusicVibeMode,
} from './musicController';
import {
  CROSSFADE_DURATION_MS,
  DECK_A_CUE_SEC,
  DECK_B_CUE_SEC,
  DEFAULT_BGM_MODE,
  REMIX_TO_CLASSIC_FADE_MS,
  TRACK_2_URL,
  advanceRemixCycle,
  buildTrack2Src,
  clampRemixMasterGain,
  computeDeckWeights,
  createClassicModeState,
  createInitialRemixState,
  createRemixModeEntryState,
  getRemainingPhaseMs,
  getTurnDurationMs,
  interpolateClassicReturnWeights,
  resolveDeckResumePosition,
  shouldLoopDeckAtPosition,
  shouldRunRemixTimer,
  type BgmDeckId,
  type BgmPlaybackMode,
  type BgmRemixCycleState,
  type DeckGainWeights,
} from './bgmMixer';
import { soundEngine } from './soundEngine';

export { BG_MUSIC_SRC, DEFAULT_BG_MUSIC_GAIN, DEFAULT_BGM_MODE, TRACK_2_URL };
export type { BgmPlaybackMode };

export interface BgMusicSnapshot {
  isPlaying: boolean;
  showMusicHint: boolean;
  userPaused: boolean;
  vibeMode: MusicVibeMode;
  targetGain: number;
  currentGain: number;
  bgmMode: BgmPlaybackMode;
  activeDeck: BgmDeckId;
  isCrossfading: boolean;
}

type MusicListener = (snapshot: BgMusicSnapshot) => void;

type ExtendedAudioElement = HTMLAudioElement & {
  playsInline?: boolean;
  preservesPitch?: boolean;
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

interface MediaAudioRouting {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
}

/**
 * Module-level WeakMap guarantees `createMediaElementSource(audio)` is created
 * at most ONCE per HTMLMediaElement (preventing StrictMode InvalidStateError or silent muting).
 */
const mediaElementRoutingMap = new WeakMap<HTMLMediaElement, MediaAudioRouting>();

const DECK_B_SRC = buildTrack2Src();

export class BirthdayMusicPlayer {
  private audioElA: ExtendedAudioElement | null = null;
  private audioElB: ExtendedAudioElement | null = null;
  private webAudioConnectedA = false;
  private webAudioConnectedB = false;

  private bgmMode: BgmPlaybackMode = DEFAULT_BGM_MODE;
  private remixState: BgmRemixCycleState = createInitialRemixState();
  private pendingDeckBSeekSec: number | null = DECK_B_CUE_SEC;
  private deckBUnlockedByGesture = false;
  private clockAnchorMs: number | null = null;
  private cycleTimerId: number | null = null;
  private crossfadeRafId: number | null = null;
  private crossfadeGuardIntervalId: number | null = null;
  private crossfadeToken = 0;
  private classicReturnRafId: number | null = null;
  private classicReturnGuardTimerId: number | null = null;
  private classicReturnToken = 0;
  private classicReturnWeightsOverride: DeckGainWeights | null = null;

  private isPlaying = false;
  private showMusicHint = false;
  private awaitingUnlock = false;
  private userPaused = false;
  private wasPlayingBeforeHidden = false;
  private wasPlayingBeforeVoiceActivity = false;
  private activeVoiceReasons = new Set<string>();
  private vibeMode: MusicVibeMode = 'default';
  private activeDucks: ActiveDuckMap = {};
  private currentGain = 0;
  private targetGain = DEFAULT_BG_MUSIC_GAIN;

  private volumeRafId: number | null = null;
  private volumeRampGuardTimerId: number | null = null;
  private pauseTimerId: number | null = null;
  private wheelRestoreTimerId: number | null = null;
  private scannerRestoreTimerId: number | null = null;
  private celebrationSwellTimerId: number | null = null;
  private celebrationSettleTimerId: number | null = null;
  private scratchRestoreTimerId: number | null = null;
  private vaultRestoreTimerId: number | null = null;

  private unlockListenerAttached = false;
  private visibilityListenerAttached = false;
  private audioPreloadUpgraded = false;
  private primedForAutoplay = false;
  private stateChangeAttachedCtx: AudioContext | null = null;
  private playSessionToken = 0;
  private listeners = new Set<MusicListener>();

  public subscribe(listener: MusicListener): () => void {
    this.listeners.add(listener);
    this.ensureVisibilityListener();
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getBgmMode(): BgmPlaybackMode {
    return this.bgmMode;
  }

  public getSnapshot(): BgMusicSnapshot {
    return {
      isPlaying: this.isPlaying,
      showMusicHint: this.showMusicHint,
      userPaused: this.userPaused,
      vibeMode: this.vibeMode,
      targetGain: this.targetGain,
      currentGain: this.currentGain,
      bgmMode: this.bgmMode,
      activeDeck: this.bgmMode === 'classic' ? 'A' : this.remixState.activeDeck,
      isCrossfading:
        (this.bgmMode === 'remix' && this.remixState.phase === 'crossfading') ||
        this.classicReturnWeightsOverride !== null,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.syncAudioElementDataset();
    this.listeners.forEach((cb) => cb(snap));
  }

  private syncAudioElementDataset(): void {
    if (!this.audioElA) return;
    this.audioElA.dataset.playing = String(this.isPlaying);
    this.audioElA.dataset.userPaused = String(this.userPaused);
    this.audioElA.dataset.awaitingUnlock = String(this.awaitingUnlock);
    this.audioElA.dataset.vibeMode = this.vibeMode;
    this.audioElA.dataset.bgmMode = this.bgmMode;
    this.audioElA.dataset.baseGain = getBaseGainForMode(this.vibeMode).toFixed(3);
    this.audioElA.dataset.targetGain = this.targetGain.toFixed(3);
    this.audioElA.dataset.currentGain = this.currentGain.toFixed(3);
    this.audioElA.dataset.webAudio = String(this.webAudioConnectedA);
    this.audioElA.dataset.activeDeck = this.bgmMode === 'classic' ? 'A' : this.remixState.activeDeck;
    this.audioElA.dataset.remixPhase =
      this.bgmMode === 'classic'
        ? this.classicReturnWeightsOverride
          ? 'returning_classic'
          : 'classic'
        : this.remixState.phase;
    this.audioElA.dataset.turnIndex = String(this.remixState.turnIndex);

    if (this.audioElB) {
      this.audioElB.dataset.playing = String(!this.audioElB.paused);
      this.audioElB.dataset.webAudio = String(this.webAudioConnectedB);
      this.audioElB.dataset.cueSec = String(DECK_B_CUE_SEC);
    }
  }

  private getDeckElement(deck: BgmDeckId): ExtendedAudioElement | null {
    return deck === 'A' ? this.audioElA : this.audioElB;
  }

  private getDeckSrc(deck: BgmDeckId): string {
    return deck === 'A' ? BG_MUSIC_SRC : DECK_B_SRC;
  }

  private isDeckWebAudioConnected(deck: BgmDeckId): boolean {
    return deck === 'A' ? this.webAudioConnectedA : this.webAudioConnectedB;
  }

  private applySafeDeckSeek(deck: BgmDeckId, requestedSec: number): void {
    const el = this.getDeckElement(deck);
    if (!el) return;

    if (el.readyState < 1) {
      if (deck === 'B') {
        this.pendingDeckBSeekSec = Math.max(DECK_B_CUE_SEC, requestedSec);
      }
      return;
    }

    const safeSec = resolveDeckResumePosition(deck, requestedSec, el.duration);
    try {
      if (Math.abs(el.currentTime - safeSec) > 0.15) {
        el.currentTime = safeSec;
      }
      if (deck === 'B') {
        this.pendingDeckBSeekSec = null;
      }
    } catch {
      if (deck === 'B') {
        this.pendingDeckBSeekSec = safeSec;
      }
    }
  }

  private ensureAudioElA(): ExtendedAudioElement | null {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;
    if (!this.audioElA) {
      const el = document.createElement('audio') as ExtendedAudioElement;
      el.setAttribute('data-testid', 'bg-music-audio');
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.hidden = true;
      el.loop = true;
      el.preload = 'none';
      el.playsInline = true;
      el.playbackRate = 1.0;
      el.defaultPlaybackRate = 1.0;
      el.preservesPitch = true;
      if ('mozPreservesPitch' in el) el.mozPreservesPitch = true;
      if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = true;
      el.muted = false;
      el.volume = 0;

      el.addEventListener('timeupdate', () => {
        if (!el.paused && shouldLoopDeckAtPosition('A', el.currentTime, el.duration)) {
          try {
            el.currentTime = DECK_A_CUE_SEC;
          } catch {
            // Ignore transient seek errors
          }
        }
      });

      el.addEventListener('error', () => {
        const mediaErr = el.error;
        console.warn(
          `[BgMusic] Unable to load Deck A audio "${BG_MUSIC_SRC}" (MediaError code: ${mediaErr?.code ?? 'unknown'}).`,
        );
      });

      document.body.appendChild(el);
      this.audioElA = el;
      this.syncAudioElementDataset();
    }
    return this.audioElA;
  }

  private ensureAudioElB(): ExtendedAudioElement | null {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;
    if (!this.audioElB) {
      const el = document.createElement('audio') as ExtendedAudioElement;
      el.setAttribute('data-testid', 'bg-music-audio-b');
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.hidden = true;
      el.loop = false;
      el.preload = 'none';
      el.playsInline = true;
      el.playbackRate = 1.0;
      el.defaultPlaybackRate = 1.0;
      el.preservesPitch = true;
      if ('mozPreservesPitch' in el) el.mozPreservesPitch = true;
      if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = true;
      el.muted = false;
      el.volume = 0;

      const applyPendingCue = () => {
        const target =
          this.pendingDeckBSeekSec !== null
            ? this.pendingDeckBSeekSec
            : Math.max(DECK_B_CUE_SEC, this.remixState.deckBResumeSec);
        this.applySafeDeckSeek('B', target);
      };

      // Mobile Chrome/Safari safe 0:25 cue once metadata is ready
      el.addEventListener('loadedmetadata', applyPendingCue);
      el.addEventListener('canplay', () => {
        if (this.pendingDeckBSeekSec !== null || el.currentTime < DECK_B_CUE_SEC - 0.5) {
          applyPendingCue();
        }
      });

      // Reset Deck B cleanly back to 25.0s whenever within 3s of end or ended
      el.addEventListener('timeupdate', () => {
        if (el.paused) return;
        if (shouldLoopDeckAtPosition('B', el.currentTime, el.duration)) {
          try {
            el.currentTime = DECK_B_CUE_SEC;
            this.remixState.deckBResumeSec = DECK_B_CUE_SEC;
          } catch {
            // Ignore transient seek errors
          }
        }
      });

      el.addEventListener('ended', () => {
        try {
          el.currentTime = DECK_B_CUE_SEC;
          this.remixState.deckBResumeSec = DECK_B_CUE_SEC;
          if (
            this.bgmMode === 'remix' &&
            this.isPlaying &&
            !this.userPaused &&
            this.activeVoiceReasons.size === 0 &&
            (this.remixState.activeDeck === 'B' || this.remixState.phase === 'crossfading')
          ) {
            void el.play().catch(() => {});
          }
        } catch {
          // Ignore ended recovery errors
        }
      });

      el.addEventListener('error', () => {
        const mediaErr = el.error;
        console.warn(
          `[BgMusic] Unable to load Deck B audio "${DECK_B_SRC}" (MediaError code: ${mediaErr?.code ?? 'unknown'}).`,
        );
      });

      document.body.appendChild(el);
      this.audioElB = el;
      this.syncAudioElementDataset();
    }
    return this.audioElB;
  }

  private ensureBothDecks(): { elA: ExtendedAudioElement | null; elB: ExtendedAudioElement | null } {
    return {
      elA: this.ensureAudioElA(),
      elB: this.ensureAudioElB(),
    };
  }

  private ensureContextStateRecoveryListener(ctx: AudioContext): void {
    if (this.stateChangeAttachedCtx === ctx) return;
    this.stateChangeAttachedCtx = ctx;
    try {
      ctx.addEventListener('statechange', () => {
        if (
          ctx.state === 'running' &&
          this.isPlaying &&
          !this.userPaused &&
          this.activeVoiceReasons.size === 0
        ) {
          const target = clampRemixMasterGain(
            resolveEffectiveMusicGain(this.vibeMode, this.activeDucks),
          );
          this.currentGain = target;
          this.targetGain = target;
          this.applyDualDeckGains(target, 180);
          this.syncAudioElementDataset();
        }
      });
    } catch {
      // Ignore environments without EventTarget on AudioContext
    }
  }

  /**
   * Routes a deck's <audio> element through the shared Web Audio API
   * AudioContext + GainNode at most once (guarded by module-level WeakMap).
   */
  private async tryEnsureDeckWebAudioRouting(
    deck: BgmDeckId,
    el: ExtendedAudioElement,
    skipResumeWait = false,
  ): Promise<boolean> {
    const existing = mediaElementRoutingMap.get(el);
    if (existing) {
      if (!skipResumeWait && existing.ctx.state !== 'running' && existing.ctx.state !== 'closed') {
        await resumeAudioContextBounded(existing.ctx, AUDIO_CONTEXT_RESUME_TIMEOUT_MS);
      }
      if (deck === 'A') this.webAudioConnectedA = true;
      else this.webAudioConnectedB = true;
      this.ensureContextStateRecoveryListener(existing.ctx);
      el.volume = 1;
      this.syncAudioElementDataset();
      return existing.ctx.state === 'running';
    }

    const ctx = skipResumeWait
      ? soundEngine.getAudioContext()
      : await soundEngine.resumeSharedContext(AUDIO_CONTEXT_RESUME_TIMEOUT_MS);
    if (!ctx || ctx.state !== 'running') {
      return false;
    }

    try {
      const source = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      const weights = this.getCurrentDeckWeights();
      const deckWeight = deck === 'A' ? weights.weightA : weights.weightB;
      const initial = clampGain(clampRemixMasterGain(this.currentGain) * deckWeight);

      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(initial, now);
      source.connect(gain);
      gain.connect(ctx.destination);

      mediaElementRoutingMap.set(el, { ctx, source, gain });
      el.volume = 1;
      if (deck === 'A') this.webAudioConnectedA = true;
      else this.webAudioConnectedB = true;
      this.ensureContextStateRecoveryListener(ctx);
      this.syncAudioElementDataset();
      return true;
    } catch {
      return false;
    }
  }

  private setDeckGainImmediate(deck: BgmDeckId, gainValue: number, smoothMs = 0): void {
    const el = this.getDeckElement(deck);
    if (!el) return;
    const clamped = clampGain(gainValue);
    const routing = mediaElementRoutingMap.get(el);

    if (this.isDeckWebAudioConnected(deck) && routing) {
      const { ctx, gain } = routing;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      try {
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        if (smoothMs > 16) {
          gain.gain.setValueAtTime(clampGain(gain.gain.value), now);
          gain.gain.linearRampToValueAtTime(clamped, now + smoothMs / 1000);
        } else {
          gain.gain.setValueAtTime(clamped, now);
        }
        el.volume = 1;
        return;
      } catch {
        // Fall through to native audio.volume
      }
    }

    try {
      el.volume = clamped;
    } catch {
      // Ignore read-only volume restrictions on iOS Safari
    }
  }

  private getCurrentDeckWeights(): DeckGainWeights {
    if (this.classicReturnWeightsOverride) {
      return this.classicReturnWeightsOverride;
    }
    if (this.bgmMode === 'classic') {
      return { weightA: 1, weightB: 0 };
    }
    return computeDeckWeights(this.remixState);
  }

  private applyDualDeckGains(masterGain: number, smoothMs = 0): void {
    const safeMaster = clampRemixMasterGain(masterGain);
    const { weightA, weightB } = this.getCurrentDeckWeights();
    this.setDeckGainImmediate('A', safeMaster * weightA, smoothMs);
    this.setDeckGainImmediate('B', safeMaster * weightB, smoothMs);
  }

  private clearClassicReturnTransition(): void {
    this.classicReturnToken += 1;
    if (this.classicReturnRafId !== null) {
      window.cancelAnimationFrame(this.classicReturnRafId);
      this.classicReturnRafId = null;
    }
    if (this.classicReturnGuardTimerId !== null) {
      window.clearTimeout(this.classicReturnGuardTimerId);
      this.classicReturnGuardTimerId = null;
    }
    this.classicReturnWeightsOverride = null;
  }

  private clearVolumeRamp(): void {
    if (this.volumeRafId !== null) {
      window.cancelAnimationFrame(this.volumeRafId);
      this.volumeRafId = null;
    }
    if (this.volumeRampGuardTimerId !== null) {
      window.clearTimeout(this.volumeRampGuardTimerId);
      this.volumeRampGuardTimerId = null;
    }
  }

  private clearPendingPauseTimer(): void {
    if (this.pauseTimerId !== null) {
      window.clearTimeout(this.pauseTimerId);
      this.pauseTimerId = null;
    }
  }

  private clearRemixTimersOnly(): void {
    if (this.cycleTimerId !== null) {
      window.clearTimeout(this.cycleTimerId);
      this.cycleTimerId = null;
    }
    if (this.crossfadeRafId !== null) {
      window.cancelAnimationFrame(this.crossfadeRafId);
      this.crossfadeRafId = null;
    }
    if (this.crossfadeGuardIntervalId !== null) {
      window.clearInterval(this.crossfadeGuardIntervalId);
      this.crossfadeGuardIntervalId = null;
    }
  }

  private captureDeckPositions(): void {
    if (this.audioElA && this.audioElA.readyState >= 1) {
      this.remixState.deckAResumeSec = resolveDeckResumePosition(
        'A',
        this.audioElA.currentTime,
        this.audioElA.duration,
      );
    }
    if (this.audioElB && this.audioElB.readyState >= 1) {
      this.remixState.deckBResumeSec = resolveDeckResumePosition(
        'B',
        this.audioElB.currentTime,
        this.audioElB.duration,
      );
    }
  }

  /**
   * Freezes the alternating remix timer & crossfade clock cleanly so mute, hidden tabs,
   * and Voice Note recording NEVER allow background drift or silent deck switches.
   */
  private freezeRemixClock(): void {
    this.crossfadeToken += 1;
    if (this.clockAnchorMs !== null) {
      const now = performance.now();
      const delta = Math.max(0, now - this.clockAnchorMs);
      const maxElapsed =
        this.remixState.phase === 'playing'
          ? Math.max(0, getTurnDurationMs(this.remixState.activeDeck, this.remixState.turnIndex) - 50)
          : Math.max(0, CROSSFADE_DURATION_MS - 50);
      this.remixState.elapsedInPhaseMs = Math.min(maxElapsed, this.remixState.elapsedInPhaseMs + delta);
      this.clockAnchorMs = null;
    }
    this.clearRemixTimersOnly();
    this.captureDeckPositions();
  }

  private pauseBothDecksImmediate(): void {
    this.captureDeckPositions();
    for (const el of [this.audioElA, this.audioElB]) {
      if (!el) continue;
      try {
        el.pause();
      } catch {
        // Ignore pause errors
      }
    }
  }

  private isRemixClockEligible(): boolean {
    return shouldRunRemixTimer({
      mode: this.bgmMode,
      isPlaying: this.isPlaying,
      userPaused: this.userPaused,
      hasVoiceActivity: this.activeVoiceReasons.size > 0,
      isDocumentHidden: typeof document !== 'undefined' && document.hidden,
    });
  }

  /**
   * Starts or resumes the alternating remix cycle timer from the current `remixState`.
   * Strictly a no-op in Classic mode so Deck A (Milky) plays continuously on loop.
   */
  private startRemixClock(): void {
    if (typeof window === 'undefined' || !this.isRemixClockEligible()) {
      this.clearRemixTimersOnly();
      return;
    }

    this.clearRemixTimersOnly();
    this.clockAnchorMs = performance.now();

    if (this.remixState.phase === 'playing') {
      const remainingMs = Math.max(50, getRemainingPhaseMs(this.remixState));
      this.cycleTimerId = window.setTimeout(() => {
        this.cycleTimerId = null;
        this.handleTurnElapsed();
      }, remainingMs);
      return;
    }

    // phase === 'crossfading'
    this.runCrossfadeLoop();
  }

  private handleTurnElapsed(): void {
    if (!this.isRemixClockEligible()) {
      return;
    }

    const now = performance.now();
    const delta = this.clockAnchorMs !== null ? Math.max(0, now - this.clockAnchorMs) : getRemainingPhaseMs(this.remixState);
    this.clockAnchorMs = now;

    // Ensure transition triggers cleanly at turn boundary
    const stepDelta = Math.max(delta, getRemainingPhaseMs(this.remixState));
    const step = advanceRemixCycle(this.remixState, stepDelta);
    this.remixState = step.state;

    if (step.event.type === 'start_crossfade') {
      void this.beginCrossfade(step.event.fromDeck, step.event.toDeck);
    } else {
      this.startRemixClock();
    }
  }

  private async beginCrossfade(fromDeck: BgmDeckId, toDeck: BgmDeckId): Promise<void> {
    const token = ++this.crossfadeToken;
    const toEl = toDeck === 'A' ? this.ensureAudioElA() : this.ensureAudioElB();
    if (!toEl) {
      this.abortCrossfadeToDeck(fromDeck);
      return;
    }

    if (toEl.preload !== 'auto') {
      toEl.preload = 'auto';
    }
    if (!toEl.getAttribute('src') || toEl.error) {
      toEl.src = this.getDeckSrc(toDeck);
    }

    toEl.muted = false;
    toEl.playbackRate = 1.0;

    // Cue incoming deck right where it paused (or 25.0s for Deck B / 0:00 for Deck A near end)
    const resumeTarget =
      toDeck === 'B' ? this.remixState.deckBResumeSec : this.remixState.deckAResumeSec;
    this.applySafeDeckSeek(toDeck, resumeTarget);

    // Start incoming deck silently at gain 0 before play()
    this.setDeckGainImmediate(toDeck, 0, 0);

    try {
      await toEl.play();
      if (toDeck === 'B') {
        this.deckBUnlockedByGesture = true;
      }
    } catch {
      // If incoming deck cannot start (e.g., strict mobile policy or offline miss), keep outgoing deck smoothly playing!
      if (token === this.crossfadeToken && this.bgmMode === 'remix') {
        this.abortCrossfadeToDeck(fromDeck);
      }
      return;
    }

    if (
      token !== this.crossfadeToken ||
      !this.isRemixClockEligible()
    ) {
      try {
        toEl.pause();
      } catch {
        // Ignore
      }
      return;
    }

    // Re-verify Deck B 0:25 cue immediately after play() starts in case mobile deferred seek
    if (toDeck === 'B' && toEl.readyState >= 1) {
      const safePos = resolveDeckResumePosition('B', Math.max(resumeTarget, toEl.currentTime), toEl.duration);
      if (toEl.currentTime < DECK_B_CUE_SEC - 0.5) {
        this.applySafeDeckSeek('B', safePos);
      }
    }

    await this.tryEnsureDeckWebAudioRouting(toDeck, toEl, true);

    if (token !== this.crossfadeToken || !this.isRemixClockEligible()) {
      return;
    }

    this.clockAnchorMs = performance.now();
    this.emit();
    this.runCrossfadeLoop();
  }

  private abortCrossfadeToDeck(stayOnDeck: BgmDeckId): void {
    this.remixState = {
      ...this.remixState,
      activeDeck: stayOnDeck,
      phase: 'playing',
      elapsedInPhaseMs: 0,
      fromDeck: stayOnDeck,
      toDeck: stayOnDeck === 'A' ? 'B' : 'A',
    };
    this.applyDualDeckGains(this.currentGain, 120);
    this.emit();
    this.startRemixClock();
  }

  private runCrossfadeLoop(): void {
    this.clearRemixTimersOnly();
    const tickCrossfade = () => {
      if (
        !this.isRemixClockEligible() ||
        this.remixState.phase !== 'crossfading'
      ) {
        this.clearRemixTimersOnly();
        return;
      }

      const now = performance.now();
      const delta = this.clockAnchorMs !== null ? Math.max(0, now - this.clockAnchorMs) : 16;
      this.clockAnchorMs = now;

      const step = advanceRemixCycle(this.remixState, delta);
      this.remixState = step.state;
      this.applyDualDeckGains(this.currentGain, 0);

      if (step.event.type === 'finish_crossfade') {
        this.clearRemixTimersOnly();
        const outgoingDeck = step.event.outgoingDeck;
        const outgoingEl = this.getDeckElement(outgoingDeck);
        this.setDeckGainImmediate(outgoingDeck, 0, 0);
        if (outgoingEl) {
          if (outgoingEl.readyState >= 1) {
            const savedPos = resolveDeckResumePosition(
              outgoingDeck,
              outgoingEl.currentTime,
              outgoingEl.duration,
            );
            if (outgoingDeck === 'A') {
              this.remixState.deckAResumeSec = savedPos;
            } else {
              this.remixState.deckBResumeSec = savedPos;
            }
          }
          try {
            outgoingEl.pause();
          } catch {
            // Ignore pause error
          }
        }
        this.applyDualDeckGains(this.currentGain, 0);
        this.emit();
        this.startRemixClock();
        return;
      }

      this.crossfadeRafId = window.requestAnimationFrame(tickCrossfade);
    };

    this.crossfadeRafId = window.requestAnimationFrame(tickCrossfade);
    // Low-power fallback guard so throttled mobile frames still finish the 2.5s crossfade cleanly
    this.crossfadeGuardIntervalId = window.setInterval(() => {
      if (this.remixState.phase === 'crossfading' && this.crossfadeRafId === null) {
        tickCrossfade();
      }
    }, 100);
  }

  /**
   * Silently unlocks Deck B inside a live user gesture (at gain 0) so mobile Chrome & Safari
   * allow seamless Deck B playback when the 10-second crossfade timer triggers.
   */
  private unlockDeckBInGesture(): void {
    if (this.deckBUnlockedByGesture) return;
    const elB = this.ensureAudioElB();
    if (!elB) return;

    if (elB.preload !== 'auto') {
      elB.preload = 'auto';
    }
    if (!elB.getAttribute('src') || elB.error) {
      elB.src = DECK_B_SRC;
    }
    elB.muted = false;
    elB.playbackRate = 1.0;
    this.setDeckGainImmediate('B', 0, 0);

    try {
      const p = elB.play();
      if (p && typeof p.then === 'function') {
        void p
          .then(() => {
            this.deckBUnlockedByGesture = true;
            // Pause immediately unless Deck B is currently supposed to be playing in Remix mode
            const shouldDeckBBePlaying =
              this.bgmMode === 'remix' &&
              this.isPlaying &&
              !this.userPaused &&
              this.activeVoiceReasons.size === 0 &&
              (this.remixState.activeDeck === 'B' || this.remixState.phase === 'crossfading');
            if (!shouldDeckBBePlaying) {
              try {
                elB.pause();
              } catch {
                // Ignore
              }
              this.applySafeDeckSeek('B', this.remixState.deckBResumeSec);
            }
          })
          .catch(() => {
            // Ignore if browser defers Deck B until crossfade
          });
      }
    } catch {
      // Ignore sync play errors
    }
  }

  private clearDuckTimers(): void {
    if (this.wheelRestoreTimerId !== null) {
      window.clearTimeout(this.wheelRestoreTimerId);
      this.wheelRestoreTimerId = null;
    }
    if (this.scannerRestoreTimerId !== null) {
      window.clearTimeout(this.scannerRestoreTimerId);
      this.scannerRestoreTimerId = null;
    }
    if (this.celebrationSwellTimerId !== null) {
      window.clearTimeout(this.celebrationSwellTimerId);
      this.celebrationSwellTimerId = null;
    }
    if (this.celebrationSettleTimerId !== null) {
      window.clearTimeout(this.celebrationSettleTimerId);
      this.celebrationSettleTimerId = null;
    }
    if (this.scratchRestoreTimerId !== null) {
      window.clearTimeout(this.scratchRestoreTimerId);
      this.scratchRestoreTimerId = null;
    }
    if (this.vaultRestoreTimerId !== null) {
      window.clearTimeout(this.vaultRestoreTimerId);
      this.vaultRestoreTimerId = null;
    }
  }

  private rampGainTo(target: number, durationMs: number, fromGain?: number): void {
    const clampedTarget = clampRemixMasterGain(target);
    const startGain = clampRemixMasterGain(fromGain !== undefined ? fromGain : this.currentGain);
    this.targetGain = clampedTarget;
    this.clearVolumeRamp();

    if (durationMs <= 16) {
      this.currentGain = clampedTarget;
      this.applyDualDeckGains(clampedTarget, 0);
      this.syncAudioElementDataset();
      return;
    }

    const startTs = performance.now();
    this.currentGain = startGain;
    this.applyDualDeckGains(startGain, 0);
    this.syncAudioElementDataset();

    const step = (now: number) => {
      const u = Math.min(1, Math.max(0, (now - startTs) / durationMs));
      const next = clampRemixMasterGain(startGain + (clampedTarget - startGain) * u);
      this.currentGain = next;
      this.applyDualDeckGains(next, 0);
      this.syncAudioElementDataset();
      if (u < 1) {
        this.volumeRafId = window.requestAnimationFrame(step);
      } else {
        this.volumeRafId = null;
        if (this.volumeRampGuardTimerId !== null) {
          window.clearTimeout(this.volumeRampGuardTimerId);
          this.volumeRampGuardTimerId = null;
        }
      }
    };

    this.volumeRafId = window.requestAnimationFrame(step);
    this.volumeRampGuardTimerId = window.setTimeout(() => {
      this.volumeRampGuardTimerId = null;
      if (this.volumeRafId !== null) {
        window.cancelAnimationFrame(this.volumeRafId);
        this.volumeRafId = null;
      }
      this.currentGain = clampedTarget;
      this.applyDualDeckGains(clampedTarget, 0);
      this.syncAudioElementDataset();
    }, durationMs + 60);
  }

  private applyEffectiveGain(durationMs: number): void {
    const next = clampRemixMasterGain(resolveEffectiveMusicGain(this.vibeMode, this.activeDucks));
    this.targetGain = next;
    if (this.isPlaying) {
      this.rampGainTo(next, durationMs);
    } else {
      this.syncAudioElementDataset();
    }
  }

  private readonly handleFirstTapUnlock = (event: Event): void => {
    const target = event.target as Element | null;
    if (
      target?.closest?.(
        '[data-testid="music-toggle-btn"], [data-testid="bgm-mode-toggle-btn"], [data-testid="replay-intro-btn"]',
      )
    ) {
      return;
    }

    this.detachUnlockListeners();

    if (
      !shouldTriggerAutoplayUnlock({
        awaitingUnlock: this.awaitingUnlock,
        userPaused: this.userPaused,
        isPlaying: this.isPlaying,
      })
    ) {
      return;
    }

    this.awaitingUnlock = false;
    this.unlockDeckBInGesture();
    void this.playInternal(UNLOCK_FADE_MS, false);
  };

  private attachUnlockListeners(): void {
    if (typeof window === 'undefined' || this.unlockListenerAttached || this.userPaused) return;
    this.unlockListenerAttached = true;
    window.addEventListener('pointerdown', this.handleFirstTapUnlock, { passive: true });
    window.addEventListener('click', this.handleFirstTapUnlock, { passive: true });
  }

  private detachUnlockListeners(): void {
    if (typeof window === 'undefined' || !this.unlockListenerAttached) return;
    this.unlockListenerAttached = false;
    window.removeEventListener('pointerdown', this.handleFirstTapUnlock);
    window.removeEventListener('click', this.handleFirstTapUnlock);
  }

  private async resumeActiveDecksFromPausedState(fadeMs: number): Promise<void> {
    const decksToResume: BgmDeckId[] =
      this.bgmMode === 'classic'
        ? ['A']
        : this.remixState.phase === 'crossfading'
          ? [this.remixState.fromDeck, this.remixState.toDeck]
          : [this.remixState.activeDeck];

    const ctx = await soundEngine.resumeSharedContext(AUDIO_CONTEXT_RESUME_TIMEOUT_MS);
    if (
      (typeof document !== 'undefined' && document.hidden) ||
      this.userPaused ||
      !this.isPlaying ||
      this.activeVoiceReasons.size > 0
    ) {
      return;
    }

    for (const deck of decksToResume) {
      const el = this.getDeckElement(deck);
      if (!el) continue;
      if (this.isDeckWebAudioConnected(deck) && (!ctx || ctx.state !== 'running')) {
        this.pauseBothDecksImmediate();
        this.freezeRemixClock();
        this.isPlaying = false;
        this.showMusicHint = true;
        this.awaitingUnlock = true;
        this.attachUnlockListeners();
        this.emit();
        return;
      }
      el.muted = false;
      el.playbackRate = 1.0;
      const savedSec = deck === 'B' ? this.remixState.deckBResumeSec : this.remixState.deckAResumeSec;
      this.applySafeDeckSeek(deck, savedSec);
    }

    try {
      await Promise.all(
        decksToResume.map((deck) => {
          const el = this.getDeckElement(deck);
          return el ? el.play() : Promise.resolve();
        }),
      );
      if (!this.isPlaying || this.userPaused || this.activeVoiceReasons.size > 0) {
        this.pauseBothDecksImmediate();
        return;
      }
      const nextGain = clampRemixMasterGain(
        resolveEffectiveMusicGain(this.vibeMode, this.activeDucks),
      );
      this.rampGainTo(nextGain, fadeMs, 0);
      this.startRemixClock();
    } catch {
      this.pauseBothDecksImmediate();
      this.freezeRemixClock();
      this.isPlaying = false;
      this.showMusicHint = true;
      this.awaitingUnlock = true;
      this.attachUnlockListeners();
      this.emit();
    }
  }

  private readonly pauseForBackground = (): void => {
    if (this.isPlaying && (this.audioElA || this.audioElB)) {
      this.wasPlayingBeforeHidden = true;
      this.clearPendingPauseTimer();
      this.clearVolumeRamp();
      this.clearClassicReturnTransition();
      this.freezeRemixClock();
      this.pauseBothDecksImmediate();
      this.currentGain = 0;
      this.setDeckGainImmediate('A', 0, 0);
      this.setDeckGainImmediate('B', 0, 0);
      this.syncAudioElementDataset();
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.pauseForBackground();
    } else if (
      shouldResumeBgmAfterVisibility({
        wasPlayingBeforeHidden: this.wasPlayingBeforeHidden,
        userPaused: this.userPaused,
        isPlaying: this.isPlaying,
        hasActiveVoiceActivity: this.activeVoiceReasons.size > 0,
        isDocumentHidden: document.hidden,
      })
    ) {
      this.wasPlayingBeforeHidden = false;
      void this.resumeActiveDecksFromPausedState(VISIBILITY_RESUME_FADE_MS);
    }
  };

  private readonly handlePageHide = (): void => {
    this.pauseForBackground();
  };

  private ensureVisibilityListener(): void {
    if (typeof document === 'undefined' || this.visibilityListenerAttached) return;
    this.visibilityListenerAttached = true;
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.handlePageHide);
    }
  }

  /**
   * Smoothly fades out & pauses BOTH decks + cycle timer while a Voice Note is recording or playing.
   */
  public pauseForVoiceActivity(reason: string = 'voice_note'): void {
    const wasEmpty = this.activeVoiceReasons.size === 0;
    this.activeVoiceReasons.add(reason);
    if (!wasEmpty) return;

    if (this.isPlaying && !this.userPaused && (this.audioElA || this.audioElB)) {
      this.wasPlayingBeforeVoiceActivity = true;
      this.clearPendingPauseTimer();
      this.clearClassicReturnTransition();
      this.freezeRemixClock();
      this.rampGainTo(0, VOICE_ACTIVITY_FADE_OUT_MS, this.currentGain);
      if (typeof window !== 'undefined') {
        this.pauseTimerId = window.setTimeout(() => {
          this.pauseTimerId = null;
          if (this.activeVoiceReasons.size > 0) {
            this.pauseBothDecksImmediate();
          }
        }, VOICE_ACTIVITY_FADE_OUT_MS + 20);
      } else {
        this.pauseBothDecksImmediate();
      }
    } else {
      this.wasPlayingBeforeVoiceActivity = false;
    }
  }

  /**
   * Releases a voice-activity hold and smoothly fades active remix deck(s) back in over 350ms.
   */
  public resumeAfterVoiceActivity(reason: string = 'voice_note'): void {
    this.activeVoiceReasons.delete(reason);
    if (this.activeVoiceReasons.size > 0) return;

    const shouldResume =
      this.wasPlayingBeforeVoiceActivity &&
      !this.userPaused &&
      this.isPlaying &&
      (typeof document === 'undefined' || !document.hidden);

    this.wasPlayingBeforeVoiceActivity = false;
    this.wasPlayingBeforeHidden = false;

    if (!shouldResume) return;
    this.clearPendingPauseTimer();
    void this.resumeActiveDecksFromPausedState(VOICE_ACTIVITY_RESUME_FADE_MS);
  }

  /**
   * Pre-creates both persistent <audio> elements with `preload="none"` so initial page load
   * and Stage 2 Intro Video buffering incur zero competing MP3 network requests.
   */
  public warmUp(): void {
    this.ensureVisibilityListener();
    this.ensureBothDecks();
  }

  /**
   * Upgrades both background MP3 elements to `preload="auto"` strictly once
   * during Stage 2 Wave 2 (or Stage 3 / fallback warmup) — paused at volume = 0.
   */
  public upgradePreloadToAuto(): void {
    if (this.audioPreloadUpgraded || this.isPlaying) return;
    const { elA, elB } = this.ensureBothDecks();
    if (!elA) return;
    this.audioPreloadUpgraded = true;

    const upgradeOne = (el: ExtendedAudioElement | null, src: string) => {
      if (!el) return;
      el.preload = 'auto';
      el.volume = 0;
      if (!el.getAttribute('src')) {
        el.src = src;
        if (el.networkState === 0 && el.paused) {
          try {
            el.load();
          } catch {
            // Ignore load() errors in minimal environments
          }
        }
        return;
      }
      if (el.networkState === 0 && el.readyState < 3 && el.paused) {
        try {
          el.load();
        } catch {
          // Ignore load() errors
        }
      }
    };

    upgradeOne(elA, BG_MUSIC_SRC);
    upgradeOne(elB, DECK_B_SRC);
  }

  /**
   * Synchronously primes Deck A (and unlocks Deck B at gain 0) inside a live user gesture
   * so mobile Safari and Android Chrome keep both decks unlocked for the 10-15s remix cycle.
   */
  public primeForGesturePlayback(): void {
    if (this.userPaused || this.isPlaying) return;
    soundEngine.unlock();
    const { elA } = this.ensureBothDecks();
    if (!elA) return;
    if (elA.preload !== 'auto') {
      elA.preload = 'auto';
      this.audioPreloadUpgraded = true;
    }
    if (!elA.getAttribute('src') || elA.error) {
      elA.src = BG_MUSIC_SRC;
    }
    elA.muted = false;
    elA.playbackRate = 1.0;

    const existingRouting = mediaElementRoutingMap.get(elA);
    if (existingRouting) {
      try {
        const now = existingRouting.ctx.currentTime;
        existingRouting.gain.gain.cancelScheduledValues(now);
        existingRouting.gain.gain.setValueAtTime(0, now);
        elA.volume = 1;
      } catch {
        // Ignore gain init errors
      }
    } else {
      try {
        elA.volume = 0;
      } catch {
        // Ignore read-only volume on iOS Safari
      }
    }

    this.primedForAutoplay = true;
    const token = this.playSessionToken;
    try {
      const p = elA.play();
      if (p && typeof p.catch === 'function') {
        void p.catch(() => {
          if (this.playSessionToken === token) {
            this.primedForAutoplay = false;
          }
        });
      }
    } catch {
      this.primedForAutoplay = false;
    }

    // Unlock Deck B in the same live gesture (kept silently paused at 0:25)
    this.unlockDeckBInGesture();
  }

  private async playInternal(fadeMs: number, isAutoplayAttempt: boolean): Promise<boolean> {
    const { elA, elB } = this.ensureBothDecks();
    if (!elA) return false;
    const sessionToken = ++this.playSessionToken;

    const decksToStart: BgmDeckId[] =
      this.bgmMode === 'classic'
        ? ['A']
        : this.remixState.phase === 'crossfading'
          ? [this.remixState.fromDeck, this.remixState.toDeck]
          : [this.remixState.activeDeck];

    const primaryDeck = decksToStart[0];
    const primaryEl = primaryDeck === 'A' ? elA : elB ?? elA;

    for (const [deck, el] of [
      ['A', elA],
      ['B', elB],
    ] as const) {
      if (!el) continue;
      if (el.preload !== 'auto') {
        el.preload = 'auto';
        this.audioPreloadUpgraded = true;
      }
      if (!el.getAttribute('src') || el.error) {
        el.src = this.getDeckSrc(deck);
      }
      el.muted = false;
      el.playbackRate = 1.0;
    }

    this.clearPendingPauseTimer();
    this.wasPlayingBeforeHidden = false;

    const wasPrimed = this.primedForAutoplay;
    this.primedForAutoplay = false;

    if (wasPrimed && primaryDeck === 'A' && !elA.paused && this.remixState.turnIndex === 0) {
      try {
        elA.currentTime = DECK_A_CUE_SEC;
      } catch {
        // Ignore seek errors before metadata
      }
    } else {
      for (const deck of decksToStart) {
        const resumeSec =
          deck === 'B' ? this.remixState.deckBResumeSec : this.remixState.deckAResumeSec;
        this.applySafeDeckSeek(deck, resumeSec);
      }
    }

    const effectiveTarget = clampRemixMasterGain(
      resolveEffectiveMusicGain(this.vibeMode, this.activeDucks),
    );
    this.targetGain = effectiveTarget;

    const existingRouting = mediaElementRoutingMap.get(primaryEl);
    const ctxResumePromise = existingRouting
      ? resumeAudioContextBounded(existingRouting.ctx, AUDIO_CONTEXT_RESUME_TIMEOUT_MS).then(
          () => existingRouting.ctx,
        )
      : soundEngine.resumeSharedContext(AUDIO_CONTEXT_RESUME_TIMEOUT_MS);

    this.currentGain = 0;
    this.setDeckGainImmediate('A', 0, 0);
    this.setDeckGainImmediate('B', 0, 0);

    // Invoke primaryEl.play() synchronously before any await so mobile preserves user-gesture token
    let playPromises = decksToStart.map((deck) => {
      const el = this.getDeckElement(deck);
      return el ? el.play() : Promise.resolve();
    });

    try {
      try {
        await Promise.all(playPromises);
      } catch (firstErr) {
        const firstErrName = firstErr instanceof DOMException ? firstErr.name : '';
        if (
          firstErrName !== 'NotAllowedError' &&
          !this.userPaused &&
          sessionToken === this.playSessionToken
        ) {
          // Retry primary deck cleanly on transient load/abort errors
          primaryEl.src = this.getDeckSrc(primaryDeck);
          try {
            primaryEl.load();
          } catch {
            // Ignore reload errors
          }
          playPromises = [primaryEl.play()];
          await Promise.all(playPromises);
        } else {
          throw firstErr;
        }
      }

      if (this.userPaused || sessionToken !== this.playSessionToken) {
        this.pauseBothDecksImmediate();
        this.isPlaying = false;
        this.emit();
        return false;
      }

      await ctxResumePromise;
      const webAudioRunning = await this.tryEnsureDeckWebAudioRouting(primaryDeck, primaryEl, true);
      if (decksToStart.length > 1) {
        const secondDeck = decksToStart[1];
        const secondEl = this.getDeckElement(secondDeck);
        if (secondEl) {
          await this.tryEnsureDeckWebAudioRouting(secondDeck, secondEl, true);
        }
      }

      if (this.userPaused || sessionToken !== this.playSessionToken) {
        this.pauseBothDecksImmediate();
        this.isPlaying = false;
        this.emit();
        return false;
      }

      if (this.isDeckWebAudioConnected(primaryDeck) && !webAudioRunning) {
        this.pauseBothDecksImmediate();
        this.isPlaying = false;
        this.showMusicHint = true;
        this.awaitingUnlock = true;
        this.attachUnlockListeners();
        this.emit();
        return false;
      }

      this.isPlaying = true;
      this.showMusicHint = false;
      this.awaitingUnlock = false;
      this.detachUnlockListeners();
      this.rampGainTo(effectiveTarget, fadeMs, 0);
      this.startRemixClock();
      this.emit();
      return true;
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      this.isPlaying = false;
      this.freezeRemixClock();

      if (errName === 'NotAllowedError' || isAutoplayAttempt || !this.userPaused) {
        if (!this.userPaused) {
          this.showMusicHint = true;
          this.awaitingUnlock = true;
          this.attachUnlockListeners();
        }
      }
      this.emit();
      return false;
    }
  }

  /**
   * Manual tap on "Play Music": clears userPaused, unlocks Deck B in gesture,
   * resumes active remix deck(s) from exact paused position, and fades smoothly up.
   */
  public async playManual(fadeMs = MANUAL_PLAY_FADE_MS): Promise<boolean> {
    this.userPaused = false;
    this.awaitingUnlock = false;
    this.showMusicHint = false;
    this.primedForAutoplay = false;
    this.detachUnlockListeners();
    this.unlockDeckBInGesture();
    return this.playInternal(fadeMs, false);
  }

  /**
   * Manual tap on "Now Playing": freezes cycle timer, fades smoothly down,
   * pauses BOTH decks (preserving timestamps), and sets userPaused = true.
   */
  public pauseManual(fadeMs = MANUAL_PAUSE_FADE_MS): void {
    this.playSessionToken += 1;
    this.userPaused = true;
    this.awaitingUnlock = false;
    this.showMusicHint = false;
    this.primedForAutoplay = false;
    this.wasPlayingBeforeHidden = false;
    this.detachUnlockListeners();

    this.fadeOutAndPause(fadeMs, false);
  }

  /**
   * Sequential automatic autoplay right after Stage 2/3 completes: starts Turn 1 (Deck A Milky for 10s).
   */
  public async autoplayAfterIntro(fadeMs = AUTOPLAY_HANDOFF_FADE_MS): Promise<boolean> {
    if (this.userPaused || this.isPlaying) {
      return this.isPlaying;
    }
    return this.playInternal(fadeMs, true);
  }

  /**
   * Called on footer "Replay Intro 🎬" or returning to Stage 2/3: fades out & pauses BOTH decks,
   * resets remix cycle cleanly back to Turn 1 (Deck A at 0:00, Deck B cued at 0:25).
   */
  public resetForReplayIntro(fadeMs = REPLAY_FADE_OUT_MS): void {
    this.playSessionToken += 1;
    this.userPaused = false;
    this.awaitingUnlock = false;
    this.showMusicHint = false;
    this.primedForAutoplay = false;
    this.wasPlayingBeforeHidden = false;
    this.detachUnlockListeners();
    this.clearDuckTimers();
    this.activeDucks = {};

    this.fadeOutAndPause(fadeMs, true);
  }

  /**
   * Switches seamlessly between Classic Mode (original Milky on loop) and Remix Mode
   * (10-15s alternating crossfade mix with She & Him cued at 0:25).
   *
   * - If muted/paused: updates mode silently without starting audio until unmuted.
   * - Classic -> Remix while playing: immediately starts a smooth 2.5s equal-power
   *   crossfade into Deck B (0:25) and runs the 10-15s alternating cycle.
   * - Remix -> Classic while playing: stops the remix timer, smoothly fades out Deck B
   *   over ~1s and pauses it, keeping/fading Deck A (Milky) continuously on loop.
   */
  public setBgmMode(nextMode: BgmPlaybackMode): void {
    if (nextMode === this.bgmMode) return;

    const isActivelyPlaying =
      this.isPlaying &&
      !this.userPaused &&
      this.activeVoiceReasons.size === 0 &&
      (typeof document === 'undefined' || !document.hidden);

    if (!isActivelyPlaying) {
      this.clearClassicReturnTransition();
      this.freezeRemixClock();
      this.bgmMode = nextMode;
      if (nextMode === 'classic') {
        this.remixState = createClassicModeState(this.remixState);
        if (this.audioElB) {
          try {
            this.audioElB.pause();
          } catch {
            // Ignore pause errors
          }
          this.setDeckGainImmediate('B', 0, 0);
        }
      } else {
        this.remixState = createRemixModeEntryState(this.remixState, false);
      }
      this.emit();
      return;
    }

    if (nextMode === 'remix') {
      this.clearClassicReturnTransition();
      this.freezeRemixClock();
      this.bgmMode = 'remix';
      this.captureDeckPositions();
      this.remixState = createRemixModeEntryState(this.remixState, true);
      this.emit();
      // Runs synchronously inside tap gesture so mobile Chrome/Safari unlock Deck B seamlessly
      void this.beginCrossfade('A', 'B');
      return;
    }

    // Switching Remix -> Classic while actively playing
    const startWeights = this.getCurrentDeckWeights();
    this.clearClassicReturnTransition();
    this.freezeRemixClock();
    this.bgmMode = 'classic';
    this.remixState = createClassicModeState(this.remixState);

    if (startWeights.weightB <= 0.001) {
      if (this.audioElB) {
        try {
          this.audioElB.pause();
        } catch {
          // Ignore pause errors
        }
      }
      this.setDeckGainImmediate('B', 0, 0);
      this.applyDualDeckGains(this.currentGain, 0);
      this.emit();
      return;
    }

    void this.transitionRemixBackToClassic(startWeights);
  }

  public toggleBgmMode(): BgmPlaybackMode {
    const next: BgmPlaybackMode = this.bgmMode === 'classic' ? 'remix' : 'classic';
    this.setBgmMode(next);
    return next;
  }

  private async transitionRemixBackToClassic(startWeights: DeckGainWeights): Promise<void> {
    const token = ++this.classicReturnToken;
    const elA = this.ensureAudioElA();
    const elB = this.audioElB;

    this.classicReturnWeightsOverride = { ...startWeights };
    this.emit();

    if (elA) {
      if (elA.preload !== 'auto') elA.preload = 'auto';
      if (!elA.getAttribute('src') || elA.error) {
        elA.src = BG_MUSIC_SRC;
      }
      elA.muted = false;
      elA.playbackRate = 1.0;
      if (elA.paused) {
        this.applySafeDeckSeek('A', this.remixState.deckAResumeSec);
        this.applyDualDeckGains(this.currentGain, 0);
        try {
          await elA.play();
          await this.tryEnsureDeckWebAudioRouting('A', elA, true);
        } catch {
          // Ignore transient play error
        }
      }
    }

    if (
      token !== this.classicReturnToken ||
      this.bgmMode !== 'classic' ||
      !this.isPlaying ||
      this.userPaused
    ) {
      return;
    }

    const finalizeClassicReturn = () => {
      if (token !== this.classicReturnToken) return;
      this.clearClassicReturnTransition();
      if (elB) {
        if (elB.readyState >= 1) {
          this.remixState.deckBResumeSec = resolveDeckResumePosition(
            'B',
            elB.currentTime,
            elB.duration,
          );
        }
        try {
          elB.pause();
        } catch {
          // Ignore pause error
        }
      }
      this.setDeckGainImmediate('B', 0, 0);
      if (this.isPlaying && !this.userPaused) {
        this.applyDualDeckGains(this.currentGain, 0);
      }
      this.emit();
    };

    const startTs = performance.now();
    const step = (now: number) => {
      if (
        token !== this.classicReturnToken ||
        this.bgmMode !== 'classic' ||
        !this.isPlaying ||
        this.userPaused
      ) {
        return;
      }
      const progress = Math.min(1, Math.max(0, (now - startTs) / REMIX_TO_CLASSIC_FADE_MS));
      this.classicReturnWeightsOverride = interpolateClassicReturnWeights(startWeights, progress);
      this.applyDualDeckGains(this.currentGain, 0);

      if (progress < 1) {
        this.classicReturnRafId = window.requestAnimationFrame(step);
      } else {
        finalizeClassicReturn();
      }
    };

    this.classicReturnRafId = window.requestAnimationFrame(step);
    this.classicReturnGuardTimerId = window.setTimeout(() => {
      finalizeClassicReturn();
    }, REMIX_TO_CLASSIC_FADE_MS + 80);
  }

  private fadeOutAndPause(fadeMs: number, resetCycle: boolean): void {
    const wasActive = this.isPlaying;
    this.isPlaying = false;
    this.clearPendingPauseTimer();
    this.clearClassicReturnTransition();
    this.freezeRemixClock();

    const anyPlaying =
      wasActive ||
      Boolean(this.audioElA && !this.audioElA.paused) ||
      Boolean(this.audioElB && !this.audioElB.paused);

    const resetPositionsIfRequested = () => {
      if (!resetCycle) return;
      this.remixState = createInitialRemixState();
      this.pendingDeckBSeekSec = DECK_B_CUE_SEC;
      if (this.audioElA) {
        try {
          this.audioElA.currentTime = DECK_A_CUE_SEC;
        } catch {
          // Ignore seek errors before metadata
        }
      }
      if (this.audioElB) {
        this.applySafeDeckSeek('B', DECK_B_CUE_SEC);
      }
    };

    if (!anyPlaying) {
      this.clearVolumeRamp();
      this.currentGain = 0;
      this.setDeckGainImmediate('A', 0, 0);
      this.setDeckGainImmediate('B', 0, 0);
      resetPositionsIfRequested();
      this.emit();
      return;
    }

    this.rampGainTo(0, fadeMs);
    this.emit();

    this.pauseTimerId = window.setTimeout(() => {
      this.pauseTimerId = null;
      if (this.isPlaying) return;
      this.pauseBothDecksImmediate();
      resetPositionsIfRequested();
      this.currentGain = 0;
      this.setDeckGainImmediate('A', 0, 0);
      this.setDeckGainImmediate('B', 0, 0);
      this.syncAudioElementDataset();
    }, fadeMs);
  }

  // --- Smart Interactive Audio Ducking Controls (Applies Seamlessly Across Both Decks) ---

  public setVibeMode(isWholesomeMode: boolean): void {
    const nextMode: MusicVibeMode = isWholesomeMode ? 'wholesome' : 'roast';
    if (this.vibeMode === nextMode) return;
    this.vibeMode = nextMode;
    this.applyEffectiveGain(MODE_TRANSITION_MS);
    this.emit();
  }

  private setDuckChannel(channel: DuckChannel, gain: number | null, rampMs: number): void {
    if (gain === null) {
      delete this.activeDucks[channel];
    } else {
      this.activeDucks[channel] = gain;
    }
    this.applyEffectiveGain(rampMs);
  }

  public beginWheelSpin(): void {
    if (this.wheelRestoreTimerId !== null) {
      window.clearTimeout(this.wheelRestoreTimerId);
      this.wheelRestoreTimerId = null;
    }
    this.setDuckChannel('wheel', WHEEL_DUCK_GAIN, WHEEL_DUCK_DOWN_MS);
  }

  public endWheelSpin(): void {
    if (this.wheelRestoreTimerId !== null) {
      window.clearTimeout(this.wheelRestoreTimerId);
    }
    this.wheelRestoreTimerId = window.setTimeout(() => {
      this.wheelRestoreTimerId = null;
      this.setDuckChannel('wheel', null, WHEEL_RESTORE_MS);
    }, WHEEL_RESTORE_DELAY_MS);
  }

  public clearWheelDuck(): void {
    if (this.wheelRestoreTimerId !== null) {
      window.clearTimeout(this.wheelRestoreTimerId);
      this.wheelRestoreTimerId = null;
    }
    if (this.activeDucks.wheel !== undefined) {
      this.setDuckChannel('wheel', null, WHEEL_RESTORE_MS);
    }
  }

  public beginScannerHold(): void {
    if (this.scannerRestoreTimerId !== null) {
      window.clearTimeout(this.scannerRestoreTimerId);
      this.scannerRestoreTimerId = null;
    }
    this.setDuckChannel('scanner', SCANNER_DUCK_GAIN, SCANNER_DUCK_DOWN_MS);
  }

  public endScannerAbort(): void {
    if (this.scannerRestoreTimerId !== null) {
      window.clearTimeout(this.scannerRestoreTimerId);
      this.scannerRestoreTimerId = null;
    }
    if (this.activeDucks.scanner !== undefined) {
      this.setDuckChannel('scanner', null, SCANNER_RESTORE_MS);
    }
  }

  public endScannerVerdict(): void {
    if (this.scannerRestoreTimerId !== null) {
      window.clearTimeout(this.scannerRestoreTimerId);
    }
    this.scannerRestoreTimerId = window.setTimeout(() => {
      this.scannerRestoreTimerId = null;
      this.setDuckChannel('scanner', null, SCANNER_RESTORE_MS);
    }, SCANNER_VERDICT_HOLD_MS);
  }

  public triggerCelebrationSwell(): void {
    if (this.celebrationSwellTimerId !== null) {
      window.clearTimeout(this.celebrationSwellTimerId);
      this.celebrationSwellTimerId = null;
    }
    if (this.celebrationSettleTimerId !== null) {
      window.clearTimeout(this.celebrationSettleTimerId);
      this.celebrationSettleTimerId = null;
    }

    this.setDuckChannel('celebration', CELEBRATION_DIP_GAIN, CELEBRATION_DIP_RAMP_MS);

    this.celebrationSwellTimerId = window.setTimeout(() => {
      this.celebrationSwellTimerId = null;
      this.setDuckChannel('celebration', CELEBRATION_SWELL_GAIN, CELEBRATION_SWELL_RAMP_MS);

      this.celebrationSettleTimerId = window.setTimeout(() => {
        this.celebrationSettleTimerId = null;
        this.setDuckChannel('celebration', null, CELEBRATION_SETTLE_MS);
      }, CELEBRATION_SWELL_HOLD_MS);
    }, CELEBRATION_DIP_HOLD_MS);
  }

  public triggerScratchReveal(): void {
    if (this.scratchRestoreTimerId !== null) {
      window.clearTimeout(this.scratchRestoreTimerId);
    }
    this.setDuckChannel('scratch', SCRATCH_DUCK_GAIN, SCRATCH_DUCK_RAMP_MS);

    this.scratchRestoreTimerId = window.setTimeout(() => {
      this.scratchRestoreTimerId = null;
      this.setDuckChannel('scratch', null, SCRATCH_RESTORE_MS);
    }, SCRATCH_DUCK_HOLD_MS);
  }

  public beginCaseFileOpen(): void {
    this.setDuckChannel('caseFile', CASE_FILE_DUCK_GAIN, CASE_FILE_DUCK_DOWN_MS);
  }

  public endCaseFileOpen(): void {
    if (this.activeDucks.caseFile !== undefined) {
      this.setDuckChannel('caseFile', null, CASE_FILE_RESTORE_MS);
    }
  }

  public beginVaultSequence(): void {
    if (this.vaultRestoreTimerId !== null) {
      window.clearTimeout(this.vaultRestoreTimerId);
      this.vaultRestoreTimerId = null;
    }
    this.setDuckChannel('vault', VAULT_DUCK_GAIN, VAULT_DUCK_DOWN_MS);
  }

  public scheduleVaultRestore(): void {
    if (this.vaultRestoreTimerId !== null) {
      window.clearTimeout(this.vaultRestoreTimerId);
    }
    this.vaultRestoreTimerId = window.setTimeout(() => {
      this.vaultRestoreTimerId = null;
      if (this.activeDucks.vault !== undefined) {
        this.setDuckChannel('vault', null, VAULT_RESTORE_MS);
      }
    }, VAULT_RESTORE_DELAY_MS);
  }

  public endVaultSequenceImmediate(): void {
    if (this.vaultRestoreTimerId !== null) {
      window.clearTimeout(this.vaultRestoreTimerId);
      this.vaultRestoreTimerId = null;
    }
    if (this.activeDucks.vault !== undefined) {
      this.setDuckChannel('vault', null, VAULT_RESTORE_MS);
    }
  }

  public dispose(): void {
    this.clearPendingPauseTimer();
    this.clearVolumeRamp();
    this.clearClassicReturnTransition();
    this.freezeRemixClock();
    this.clearDuckTimers();
    this.detachUnlockListeners();
    if (typeof document !== 'undefined' && this.visibilityListenerAttached) {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', this.handlePageHide);
      }
      this.visibilityListenerAttached = false;
    }
    this.activeVoiceReasons.clear();
    this.wasPlayingBeforeVoiceActivity = false;
    this.isPlaying = false;
    this.activeDucks = {};
    this.webAudioConnectedA = false;
    this.webAudioConnectedB = false;

    for (const el of [this.audioElA, this.audioElB]) {
      if (!el) continue;
      const routing = mediaElementRoutingMap.get(el);
      if (routing) {
        try {
          routing.source.disconnect();
        } catch {
          // Ignore disconnect error
        }
      }
      try {
        el.pause();
        el.remove();
      } catch {
        // Ignore DOM cleanup error
      }
    }
    this.audioElA = null;
    this.audioElB = null;
  }
}

export const bgMusicPlayer = new BirthdayMusicPlayer();

export function pauseBgmForVoiceActivity(reason: string = 'voice_note'): void {
  bgMusicPlayer.pauseForVoiceActivity(reason);
}

export function resumeBgmAfterVoiceActivity(reason: string = 'voice_note'): void {
  bgMusicPlayer.resumeAfterVoiceActivity(reason);
}
