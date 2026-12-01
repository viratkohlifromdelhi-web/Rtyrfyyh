/**
 * Persistent 3-Deck / 4-Mode HTML5 <audio> BGM Engine + Stage 3.5 Scrapbook Handoff Controller:
 *  - Deck A: `public/Milky - Just The Way You Are (Official Audio).mp3` (0:00 cue; Turn 1: 10s, subsequent: 12s)
 *  - Deck B: `public/She & Him - I Thought I Saw Your Face Today (1).mp3` (0:25 cue; 13s turns, loops to 0:25)
 *  - Deck C: `public/The Ronettes - Be My Baby.mp3` (1:07 / 67.0s cue in Stage 3.5 Scrapbook with 2.75s/1.2s DJ crossfade into Stage 4; 0:00 cue in Stage 4 Be My Baby & Mix 2 modes)
 *
 * Modes:
 *  - 'classic' (Default): Loops Deck A (Milky) only
 *  - 'be_my_baby': Loops Deck C (Be My Baby) only
 *  - 'mix1': Alternates Deck A (10-12s) <-> Deck B (0:25, 13s) with 2.5s equal-power crossfades
 *  - 'mix2': Alternates Deck A (10-12s) <-> Deck C (0:00, 13s) with 2.5s equal-power crossfades
 *
 * Features WeakMap-guarded Web Audio GainNode routing (with native audio.volume fallback),
 * smart background/visibility & Voice Note pause across all 3 decks, interactive SFX ducking,
 * and continuous Modino rhythm sync across all 4 modes.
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
  BGM_MODE_META,
  CROSSFADE_DURATION_MS,
  DECK_A_CUE_SEC,
  DECK_B_CUE_SEC,
  DECK_C_CUE_SEC,
  DEFAULT_BGM_MODE,
  MODE_SWITCH_FADE_MS,
  SCRAPBOOK_BE_MY_BABY_CUE_SEC,
  SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS,
  SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS,
  SCRAPBOOK_SOUNDTRACK_VOLUME,
  TRACK_2_URL,
  TRACK_3_URL,
  advanceRemixCycle,
  buildTrack2Src,
  buildTrack3Src,
  clampRemixMasterGain,
  computeDeckWeights,
  computeScrapbookHandoffGains,
  createClassicModeState,
  createDeckWeightsForSingleDeck,
  createInitialRemixState,
  createSettledStateForMode,
  getNextBgmMode,
  getOppositeDeck,
  getPrimaryDeckForMode,
  getRemainingPhaseMs,
  getTurnDurationMs,
  interpolateModeTransitionWeights,
  isRemixBgmMode,
  resolveDeckResumePosition,
  resolveModeSwitchTargetDeck,
  shouldLoopDeckAtPosition,
  shouldRunRemixTimer,
  type BgmDeckId,
  type BgmPlaybackMode,
  type BgmRemixCycleState,
  type DeckGainWeights,
} from './bgmMixer';
import { soundEngine } from './soundEngine';

export {
  BGM_MODE_META,
  BG_MUSIC_SRC,
  DEFAULT_BG_MUSIC_GAIN,
  DEFAULT_BGM_MODE,
  SCRAPBOOK_BE_MY_BABY_CUE_SEC,
  SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS,
  SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS,
  TRACK_2_URL,
  TRACK_3_URL,
};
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

const ALL_DECKS: readonly BgmDeckId[] = ['A', 'B', 'C'] as const;
const DECK_B_SRC = buildTrack2Src();
const DECK_C_SRC = buildTrack3Src();

export class BirthdayMusicPlayer {
  private audioElA: ExtendedAudioElement | null = null;
  private audioElB: ExtendedAudioElement | null = null;
  private audioElC: ExtendedAudioElement | null = null;
  private webAudioConnectedA = false;
  private webAudioConnectedB = false;
  private webAudioConnectedC = false;

  private bgmMode: BgmPlaybackMode = DEFAULT_BGM_MODE;
  private remixState: BgmRemixCycleState = createInitialRemixState('B');
  private pendingDeckBSeekSec: number | null = DECK_B_CUE_SEC;
  private pendingDeckCSeekSec: number | null = null;
  private deckBUnlockedByGesture = false;
  private deckCUnlockedByGesture = false;
  private clockAnchorMs: number | null = null;
  private cycleTimerId: number | null = null;
  private crossfadeRafId: number | null = null;
  private crossfadeGuardIntervalId: number | null = null;
  private crossfadeToken = 0;

  // Smooth ~1s Stage 4 mode transition across all 3 decks
  private modeTransitionRafId: number | null = null;
  private modeTransitionGuardTimerId: number | null = null;
  private modeTransitionToken = 0;
  private modeTransitionWeightsOverride: DeckGainWeights | null = null;

  // Stage 3.5 Scrapbook soundtrack + seamless 2.75s (or 1.2s Skip) DJ handoff into Stage 4 Classic BGM
  private scrapbookAudioActive = false;
  private scrapbookPendingCueSec: number | null = null;
  private scrapbookCurrentGain = SCRAPBOOK_SOUNDTRACK_VOLUME;
  private scrapbookHandoffActive = false;
  private scrapbookHandoffToken = 0;
  private scrapbookHandoffRafId: number | null = null;
  private scrapbookHandoffGuardTimerId: number | null = null;
  private scrapbookHandoffLiveGainA = 0;
  private scrapbookHandoffLiveGainC = 0;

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
    const activeDeck: BgmDeckId =
      this.bgmMode === 'classic'
        ? 'A'
        : this.bgmMode === 'be_my_baby'
          ? 'C'
          : this.remixState.activeDeck;

    return {
      isPlaying: this.isPlaying,
      showMusicHint: this.showMusicHint,
      userPaused: this.userPaused,
      vibeMode: this.vibeMode,
      targetGain: this.targetGain,
      currentGain: this.currentGain,
      bgmMode: this.bgmMode,
      activeDeck,
      isCrossfading:
        (isRemixBgmMode(this.bgmMode) && this.remixState.phase === 'crossfading') ||
        this.modeTransitionWeightsOverride !== null ||
        this.scrapbookHandoffActive,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.syncAudioElementDataset();
    this.listeners.forEach((cb) => cb(snap));
  }

  private syncAudioElementDataset(): void {
    const activeDeck =
      this.bgmMode === 'classic'
        ? 'A'
        : this.bgmMode === 'be_my_baby'
          ? 'C'
          : this.remixState.activeDeck;

    if (this.audioElA) {
      this.audioElA.dataset.playing = String(this.isPlaying);
      this.audioElA.dataset.userPaused = String(this.userPaused);
      this.audioElA.dataset.awaitingUnlock = String(this.awaitingUnlock);
      this.audioElA.dataset.vibeMode = this.vibeMode;
      this.audioElA.dataset.bgmMode = this.bgmMode;
      this.audioElA.dataset.baseGain = getBaseGainForMode(this.vibeMode).toFixed(3);
      this.audioElA.dataset.targetGain = this.targetGain.toFixed(3);
      this.audioElA.dataset.currentGain = this.currentGain.toFixed(3);
      this.audioElA.dataset.webAudio = String(this.webAudioConnectedA);
      this.audioElA.dataset.activeDeck = activeDeck;
      this.audioElA.dataset.remixPhase = this.scrapbookHandoffActive
        ? 'scrapbook_handoff'
        : this.modeTransitionWeightsOverride
          ? 'switching_mode'
          : isRemixBgmMode(this.bgmMode)
            ? this.remixState.phase
            : this.bgmMode;
      this.audioElA.dataset.turnIndex = String(this.remixState.turnIndex);
    }

    if (this.audioElB) {
      this.audioElB.dataset.playing = String(!this.audioElB.paused);
      this.audioElB.dataset.webAudio = String(this.webAudioConnectedB);
      this.audioElB.dataset.cueSec = String(DECK_B_CUE_SEC);
    }

    if (this.audioElC) {
      this.audioElC.dataset.playing = String(!this.audioElC.paused);
      this.audioElC.dataset.webAudio = String(this.webAudioConnectedC);
      this.audioElC.dataset.scrapbookActive = String(this.scrapbookAudioActive);
      this.audioElC.dataset.scrapbookHandoff = String(this.scrapbookHandoffActive);
      this.audioElC.dataset.cueSec = String(
        this.scrapbookAudioActive ? SCRAPBOOK_BE_MY_BABY_CUE_SEC : DECK_C_CUE_SEC,
      );
    }
  }

  private getDeckElement(deck: BgmDeckId): ExtendedAudioElement | null {
    if (deck === 'A') return this.audioElA;
    if (deck === 'B') return this.audioElB;
    return this.audioElC;
  }

  private getDeckSrc(deck: BgmDeckId): string {
    if (deck === 'A') return BG_MUSIC_SRC;
    if (deck === 'B') return DECK_B_SRC;
    return DECK_C_SRC;
  }

  private isDeckWebAudioConnected(deck: BgmDeckId): boolean {
    if (deck === 'A') return this.webAudioConnectedA;
    if (deck === 'B') return this.webAudioConnectedB;
    return this.webAudioConnectedC;
  }

  private setDeckWebAudioConnected(deck: BgmDeckId, connected: boolean): void {
    if (deck === 'A') this.webAudioConnectedA = connected;
    else if (deck === 'B') this.webAudioConnectedB = connected;
    else this.webAudioConnectedC = connected;
  }

  private getDeckResumeSec(deck: BgmDeckId): number {
    if (deck === 'A') return this.remixState.deckAResumeSec;
    if (deck === 'B') return this.remixState.deckBResumeSec;
    return this.remixState.deckCResumeSec;
  }

  private setDeckResumeSec(deck: BgmDeckId, sec: number): void {
    if (deck === 'A') this.remixState.deckAResumeSec = sec;
    else if (deck === 'B') this.remixState.deckBResumeSec = sec;
    else this.remixState.deckCResumeSec = sec;
  }

  private applySafeDeckSeek(deck: BgmDeckId, requestedSec: number): void {
    const el = this.getDeckElement(deck);
    if (!el) return;

    if (el.readyState < 1) {
      if (deck === 'B') {
        this.pendingDeckBSeekSec = Math.max(DECK_B_CUE_SEC, requestedSec);
      } else if (deck === 'C') {
        this.pendingDeckCSeekSec = Math.max(0, requestedSec);
      }
      return;
    }

    const safeSec =
      deck === 'C' && this.scrapbookAudioActive
        ? Number.isFinite(el.duration) && el.duration > requestedSec + 0.5
          ? Math.max(0, Math.min(el.duration - 0.5, requestedSec))
          : Math.max(0, requestedSec)
        : resolveDeckResumePosition(deck, requestedSec, el.duration);

    try {
      if (Math.abs(el.currentTime - safeSec) > 0.15) {
        el.currentTime = safeSec;
      }
      if (deck === 'B') this.pendingDeckBSeekSec = null;
      if (deck === 'C') {
        this.pendingDeckCSeekSec = null;
        if (this.scrapbookAudioActive) {
          this.scrapbookPendingCueSec = null;
        }
      }
    } catch {
      if (deck === 'B') this.pendingDeckBSeekSec = safeSec;
      if (deck === 'C') this.pendingDeckCSeekSec = safeSec;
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
            this.bgmMode === 'mix1' &&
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

  private ensureAudioElC(): ExtendedAudioElement | null {
    if (typeof window === 'undefined' || typeof document === 'undefined') return null;
    if (!this.audioElC) {
      const el = document.createElement('audio') as ExtendedAudioElement;
      el.setAttribute('data-testid', 'bg-music-audio-c');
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

      const applyPendingCueC = () => {
        if (this.scrapbookAudioActive && this.scrapbookPendingCueSec !== null) {
          this.applySafeDeckSeek('C', this.scrapbookPendingCueSec);
          return;
        }
        if (this.pendingDeckCSeekSec !== null) {
          this.applySafeDeckSeek('C', this.pendingDeckCSeekSec);
        }
      };

      // Mobile Chrome/Safari safe 1:07 (67.0s) cue in Stage 3.5 or 0:00 resume in Stage 4
      el.addEventListener('loadedmetadata', applyPendingCueC);
      el.addEventListener('canplay', () => {
        if (this.scrapbookAudioActive && this.scrapbookPendingCueSec !== null) {
          applyPendingCueC();
        } else if (this.pendingDeckCSeekSec !== null) {
          applyPendingCueC();
        }
      });

      el.addEventListener('timeupdate', () => {
        if (el.paused || this.scrapbookAudioActive || this.scrapbookHandoffActive) return;
        if (shouldLoopDeckAtPosition('C', el.currentTime, el.duration)) {
          try {
            el.currentTime = DECK_C_CUE_SEC;
            this.remixState.deckCResumeSec = DECK_C_CUE_SEC;
          } catch {
            // Ignore transient seek errors
          }
        }
      });

      el.addEventListener('error', () => {
        const mediaErr = el.error;
        console.warn(
          `[BgMusic] Unable to load Deck C audio "${DECK_C_SRC}" (MediaError code: ${mediaErr?.code ?? 'unknown'}).`,
        );
      });

      document.body.appendChild(el);
      this.audioElC = el;
      this.syncAudioElementDataset();
    }
    return this.audioElC;
  }

  private ensureAllDecks(): {
    elA: ExtendedAudioElement | null;
    elB: ExtendedAudioElement | null;
    elC: ExtendedAudioElement | null;
  } {
    return {
      elA: this.ensureAudioElA(),
      elB: this.ensureAudioElB(),
      elC: this.ensureAudioElC(),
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
          !this.scrapbookHandoffActive &&
          this.activeVoiceReasons.size === 0
        ) {
          const target = clampRemixMasterGain(
            resolveEffectiveMusicGain(this.vibeMode, this.activeDucks),
          );
          this.currentGain = target;
          this.targetGain = target;
          this.applyAllDeckGains(target, 180);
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
      this.setDeckWebAudioConnected(deck, true);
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
      const initial =
        deck === 'C' && this.scrapbookAudioActive
          ? clampGain(this.scrapbookCurrentGain)
          : (() => {
              const weights = this.getCurrentDeckWeights();
              const w = deck === 'A' ? weights.weightA : deck === 'B' ? weights.weightB : weights.weightC;
              return clampGain(clampRemixMasterGain(this.currentGain) * w);
            })();

      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(initial, now);
      source.connect(gain);
      gain.connect(ctx.destination);

      mediaElementRoutingMap.set(el, { ctx, source, gain });
      el.volume = 1;
      this.setDeckWebAudioConnected(deck, true);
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
    if (this.modeTransitionWeightsOverride) {
      return this.modeTransitionWeightsOverride;
    }
    if (this.scrapbookHandoffActive) {
      const denom = Math.max(0.001, this.scrapbookHandoffLiveGainA + this.scrapbookHandoffLiveGainC);
      return {
        weightA: Math.min(1, this.scrapbookHandoffLiveGainA / denom),
        weightB: 0,
        weightC: Math.min(1, this.scrapbookHandoffLiveGainC / denom),
      };
    }
    if (this.bgmMode === 'classic') {
      return { weightA: 1, weightB: 0, weightC: 0 };
    }
    if (this.bgmMode === 'be_my_baby') {
      return { weightA: 0, weightB: 0, weightC: 1 };
    }
    return computeDeckWeights(this.remixState);
  }

  private applyAllDeckGains(masterGain: number, smoothMs = 0): void {
    const safeMaster = clampRemixMasterGain(masterGain);
    const { weightA, weightB, weightC } = this.getCurrentDeckWeights();
    this.setDeckGainImmediate('A', safeMaster * weightA, smoothMs);
    this.setDeckGainImmediate('B', safeMaster * weightB, smoothMs);
    this.setDeckGainImmediate('C', safeMaster * weightC, smoothMs);
  }

  private clearModeTransition(): void {
    this.modeTransitionToken += 1;
    if (this.modeTransitionRafId !== null) {
      window.cancelAnimationFrame(this.modeTransitionRafId);
      this.modeTransitionRafId = null;
    }
    if (this.modeTransitionGuardTimerId !== null) {
      window.clearTimeout(this.modeTransitionGuardTimerId);
      this.modeTransitionGuardTimerId = null;
    }
    this.modeTransitionWeightsOverride = null;
  }

  private clearScrapbookHandoff(pauseDeckC = false): void {
    this.scrapbookHandoffToken += 1;
    if (this.scrapbookHandoffRafId !== null) {
      window.cancelAnimationFrame(this.scrapbookHandoffRafId);
      this.scrapbookHandoffRafId = null;
    }
    if (this.scrapbookHandoffGuardTimerId !== null) {
      window.clearTimeout(this.scrapbookHandoffGuardTimerId);
      this.scrapbookHandoffGuardTimerId = null;
    }
    this.scrapbookHandoffActive = false;
    this.scrapbookHandoffLiveGainA = 0;
    this.scrapbookHandoffLiveGainC = 0;
    if (pauseDeckC && this.audioElC) {
      try {
        this.audioElC.pause();
      } catch {
        // Ignore
      }
      this.setDeckGainImmediate('C', 0, 0);
      this.remixState.deckCResumeSec = DECK_C_CUE_SEC;
      this.applySafeDeckSeek('C', DECK_C_CUE_SEC);
    }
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
    if (
      this.audioElC &&
      this.audioElC.readyState >= 1 &&
      !this.scrapbookAudioActive &&
      !this.scrapbookHandoffActive
    ) {
      this.remixState.deckCResumeSec = resolveDeckResumePosition(
        'C',
        this.audioElC.currentTime,
        this.audioElC.duration,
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

  private pauseAllDecksImmediate(): void {
    this.captureDeckPositions();
    for (const el of [this.audioElA, this.audioElB, this.audioElC]) {
      if (!el) continue;
      try {
        el.pause();
      } catch {
        // Ignore pause errors
      }
    }
  }

  private getActiveDecksForCurrentMode(): BgmDeckId[] {
    if (this.bgmMode === 'classic') return ['A'];
    if (this.bgmMode === 'be_my_baby') return ['C'];
    return this.remixState.phase === 'crossfading'
      ? [this.remixState.fromDeck, this.remixState.toDeck]
      : [this.remixState.activeDeck];
  }

  private isRemixClockEligible(): boolean {
    return (
      !this.scrapbookAudioActive &&
      !this.scrapbookHandoffActive &&
      this.modeTransitionWeightsOverride === null &&
      shouldRunRemixTimer({
        mode: this.bgmMode,
        isPlaying: this.isPlaying,
        userPaused: this.userPaused,
        hasVoiceActivity: this.activeVoiceReasons.size > 0,
        isDocumentHidden: typeof document !== 'undefined' && document.hidden,
      })
    );
  }

  /**
   * Starts or resumes the alternating remix cycle timer from the current `remixState`.
   * Strictly a no-op in Classic and Be My Baby solo modes.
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
    const delta =
      this.clockAnchorMs !== null
        ? Math.max(0, now - this.clockAnchorMs)
        : getRemainingPhaseMs(this.remixState);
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
    const toEl =
      toDeck === 'A'
        ? this.ensureAudioElA()
        : toDeck === 'B'
          ? this.ensureAudioElB()
          : this.ensureAudioElC();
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

    // Cue incoming deck right where it paused (0:25 for Deck B, 0:00 for Deck A / C near end)
    const resumeTarget = this.getDeckResumeSec(toDeck);
    this.applySafeDeckSeek(toDeck, resumeTarget);

    // Start incoming deck silently at gain 0 before play()
    this.setDeckGainImmediate(toDeck, 0, 0);

    try {
      await toEl.play();
      if (toDeck === 'B') this.deckBUnlockedByGesture = true;
      if (toDeck === 'C') this.deckCUnlockedByGesture = true;
    } catch {
      // If incoming deck cannot start (e.g., strict mobile policy or offline miss), keep outgoing deck smoothly playing!
      if (token === this.crossfadeToken && isRemixBgmMode(this.bgmMode)) {
        this.abortCrossfadeToDeck(fromDeck);
      }
      return;
    }

    if (token !== this.crossfadeToken || !this.isRemixClockEligible()) {
      try {
        toEl.pause();
      } catch {
        // Ignore
      }
      return;
    }

    // Re-verify Deck B 0:25 cue immediately after play() starts in case mobile deferred seek
    if (toDeck === 'B' && toEl.readyState >= 1) {
      const safePos = resolveDeckResumePosition(
        'B',
        Math.max(resumeTarget, toEl.currentTime),
        toEl.duration,
      );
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
    const partner = this.remixState.partnerDeck;
    this.remixState = {
      ...this.remixState,
      activeDeck: stayOnDeck,
      phase: 'playing',
      elapsedInPhaseMs: 0,
      fromDeck: stayOnDeck,
      toDeck: getOppositeDeck(stayOnDeck, partner),
    };
    this.applyAllDeckGains(this.currentGain, 120);
    this.emit();
    this.startRemixClock();
  }

  private runCrossfadeLoop(): void {
    this.clearRemixTimersOnly();
    const tickCrossfade = () => {
      if (!this.isRemixClockEligible() || this.remixState.phase !== 'crossfading') {
        this.clearRemixTimersOnly();
        return;
      }

      const now = performance.now();
      const delta = this.clockAnchorMs !== null ? Math.max(0, now - this.clockAnchorMs) : 16;
      this.clockAnchorMs = now;

      const step = advanceRemixCycle(this.remixState, delta);
      this.remixState = step.state;
      this.applyAllDeckGains(this.currentGain, 0);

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
            this.setDeckResumeSec(outgoingDeck, savedPos);
          }
          try {
            outgoingEl.pause();
          } catch {
            // Ignore pause error
          }
        }
        this.applyAllDeckGains(this.currentGain, 0);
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
   * Silently unlocks Deck B and Deck C inside a live user gesture (at gain 0) so mobile Chrome & Safari
   * allow seamless playback when any 10-15s crossfade or mode toggle triggers.
   */
  private unlockSecondaryDecksInGesture(): void {
    const unlockDeck = (deck: 'B' | 'C') => {
      const alreadyUnlocked =
        deck === 'B' ? this.deckBUnlockedByGesture : this.deckCUnlockedByGesture;
      if (alreadyUnlocked) return;
      if (deck === 'C' && (this.scrapbookAudioActive || this.scrapbookHandoffActive)) return;

      const el = deck === 'B' ? this.ensureAudioElB() : this.ensureAudioElC();
      if (!el) return;

      if (el.preload !== 'auto') {
        el.preload = 'auto';
      }
      if (!el.getAttribute('src') || el.error) {
        el.src = this.getDeckSrc(deck);
      }
      el.muted = false;
      el.playbackRate = 1.0;
      this.setDeckGainImmediate(deck, 0, 0);

      try {
        const p = el.play();
        if (p && typeof p.then === 'function') {
          void p
            .then(() => {
              if (deck === 'B') this.deckBUnlockedByGesture = true;
              else this.deckCUnlockedByGesture = true;

              const activeDecks = this.getActiveDecksForCurrentMode();
              const shouldStayPlaying =
                (deck === 'C' && (this.scrapbookAudioActive || this.scrapbookHandoffActive)) ||
                (this.isPlaying &&
                  !this.userPaused &&
                  this.activeVoiceReasons.size === 0 &&
                  activeDecks.includes(deck));

              if (!shouldStayPlaying) {
                try {
                  el.pause();
                } catch {
                  // Ignore
                }
                this.applySafeDeckSeek(deck, this.getDeckResumeSec(deck));
              }
            })
            .catch(() => {
              // Ignore if browser defers deck until active
            });
        }
      } catch {
        // Ignore sync play errors
      }
    };

    unlockDeck('B');
    unlockDeck('C');
  }

  // ============================================================================
  // Stage 3.5 Scrapbook Soundtrack (The Ronettes - Be My Baby from 1:07)
  // & Seamless DJ Handoff Crossfade into Stage 4 Classic BGM (Milky)
  // ============================================================================

  /**
   * Starts `/The Ronettes - Be My Baby.mp3` cued strictly at `67.0s` (1:07) for Stage 3.5 Scrapbook.
   * Returns true if unmuted autoplay started immediately, or false if blocked (show Tap for Sound pill).
   */
  public async startScrapbookSoundtrack(
    cueSec: number = SCRAPBOOK_BE_MY_BABY_CUE_SEC,
  ): Promise<boolean> {
    this.playSessionToken += 1;
    this.clearPendingPauseTimer();
    this.clearVolumeRamp();
    this.clearModeTransition();
    this.clearScrapbookHandoff(false);
    this.freezeRemixClock();
    this.isPlaying = false;
    this.showMusicHint = false;
    this.awaitingUnlock = false;
    this.detachUnlockListeners();

    // Ensure Decks A and B are silently paused while Stage 3.5 Scrapbook owns the screen
    for (const deck of ['A', 'B'] as const) {
      const el = this.getDeckElement(deck);
      if (el) {
        try {
          el.pause();
        } catch {
          // Ignore
        }
        this.setDeckGainImmediate(deck, 0, 0);
      }
    }

    const elC = this.ensureAudioElC();
    if (!elC) return false;

    this.scrapbookAudioActive = true;
    this.scrapbookPendingCueSec = cueSec;
    this.scrapbookCurrentGain = SCRAPBOOK_SOUNDTRACK_VOLUME;

    elC.preload = 'auto';
    elC.loop = true;
    elC.muted = false;
    elC.playbackRate = 1.0;
    if (!elC.getAttribute('src') || elC.error) {
      elC.src = DECK_C_SRC;
    }

    this.applySafeDeckSeek('C', cueSec);
    this.setDeckGainImmediate('C', SCRAPBOOK_SOUNDTRACK_VOLUME, 0);
    this.syncAudioElementDataset();

    try {
      await elC.play();
      this.deckCUnlockedByGesture = true;
      if (!this.scrapbookAudioActive) {
        return true;
      }
      // Mobile Chrome/Safari safeguard: re-apply 1:07 cue if play() reset currentTime to 0
      if (elC.readyState >= 1 && elC.currentTime < cueSec - 1.0) {
        this.applySafeDeckSeek('C', cueSec);
      }
      this.syncAudioElementDataset();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Called on user tap of `Tap for Sound 🔊` during Stage 3.5: unlocks Deck C synced to
   * `67.0 + elapsedMs / 1000` AND primes Deck A silently in the same gesture for Stage 4 crossfade.
   */
  public async unlockScrapbookSoundtrack(syncedSec: number): Promise<boolean> {
    soundEngine.unlock();
    const elC = this.ensureAudioElC();
    if (!elC) return false;

    this.scrapbookAudioActive = true;
    this.scrapbookPendingCueSec = syncedSec;
    this.scrapbookCurrentGain = SCRAPBOOK_SOUNDTRACK_VOLUME;

    elC.preload = 'auto';
    elC.loop = true;
    elC.muted = false;
    elC.playbackRate = 1.0;
    if (!elC.getAttribute('src') || elC.error) {
      elC.src = DECK_C_SRC;
    }

    this.applySafeDeckSeek('C', syncedSec);
    this.setDeckGainImmediate('C', SCRAPBOOK_SOUNDTRACK_VOLUME, 0);

    // Silently unlock Deck A in the same gesture so the 14.8s DJ crossfade into Milky never gets blocked
    const elA = this.ensureAudioElA();
    if (elA && elA.paused) {
      elA.preload = 'auto';
      if (!elA.getAttribute('src') || elA.error) {
        elA.src = BG_MUSIC_SRC;
      }
      elA.muted = false;
      this.setDeckGainImmediate('A', 0, 0);
      try {
        const pA = elA.play();
        if (pA && typeof pA.then === 'function') {
          void pA
            .then(() => {
              if (!this.isPlaying && !this.scrapbookHandoffActive) {
                try {
                  elA.pause();
                  elA.currentTime = DECK_A_CUE_SEC;
                } catch {
                  // Ignore
                }
              }
            })
            .catch(() => {});
        }
      } catch {
        // Ignore
      }
    }

    try {
      await elC.play();
      this.deckCUnlockedByGesture = true;
      if (elC.readyState >= 1 && Math.abs(elC.currentTime - syncedSec) > 1.2) {
        this.applySafeDeckSeek('C', syncedSec);
      }
      this.syncAudioElementDataset();
      return true;
    } catch {
      return false;
    }
  }

  public pauseScrapbookSoundtrackForHidden(): void {
    if (!this.scrapbookAudioActive || !this.audioElC) return;
    try {
      this.audioElC.pause();
    } catch {
      // Ignore
    }
    this.syncAudioElementDataset();
  }

  public async resumeScrapbookSoundtrackAfterVisible(syncedSec: number): Promise<boolean> {
    if (!this.scrapbookAudioActive || !this.audioElC) return false;
    this.scrapbookPendingCueSec = syncedSec;
    this.applySafeDeckSeek('C', syncedSec);
    this.setDeckGainImmediate('C', this.scrapbookCurrentGain, 0);
    try {
      await this.audioElC.play();
      this.syncAudioElementDataset();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Stops Stage 3.5 Scrapbook audio cleanly if aborted without transitioning into Stage 4.
   */
  public stopScrapbookSoundtrack(): void {
    this.scrapbookAudioActive = false;
    this.scrapbookPendingCueSec = null;
    if (this.audioElC && !this.scrapbookHandoffActive) {
      try {
        this.audioElC.pause();
      } catch {
        // Ignore
      }
      this.setDeckGainImmediate('C', 0, 0);
      this.remixState.deckCResumeSec = DECK_C_CUE_SEC;
      this.applySafeDeckSeek('C', DECK_C_CUE_SEC);
    }
    this.syncAudioElementDataset();
  }

  /**
   * Seamless DJ crossfade from Stage 3.5's live `Be My Baby` (Deck C ~1:22) into Stage 4's
   * default Classic BGM (`Milky`, Deck A from 0:00) over `durationMs` (2.75s natural / 1.2s skip).
   */
  public async handoffScrapbookToStage4(
    durationMs: number = SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS,
  ): Promise<boolean> {
    if (this.scrapbookHandoffActive) {
      return true;
    }

    const { elA, elC } = this.ensureAllDecks();
    const isHidden = typeof document !== 'undefined' && document.hidden;

    // Ensure Stage 4 always enters in Classic mode (Milky on loop)
    this.bgmMode = DEFAULT_BGM_MODE;
    this.remixState = createClassicModeState(this.remixState);
    this.remixState.deckCResumeSec = DECK_C_CUE_SEC;

    if (this.userPaused || this.activeVoiceReasons.size > 0 || isHidden) {
      this.stopScrapbookSoundtrack();
      this.emit();
      return false;
    }

    const wasDeckCPlaying = Boolean(elC && !elC.paused && this.scrapbookAudioActive);
    this.scrapbookAudioActive = false;
    this.scrapbookPendingCueSec = null;

    if (!wasDeckCPlaying || !elA || !elC) {
      this.stopScrapbookSoundtrack();
      return this.autoplayAfterIntro(durationMs);
    }

    const token = ++this.scrapbookHandoffToken;
    const sessionToken = ++this.playSessionToken;
    this.clearPendingPauseTimer();
    this.clearVolumeRamp();
    this.clearModeTransition();
    this.freezeRemixClock();

    this.scrapbookHandoffActive = true;
    const startDeckCGain = Math.max(0.05, this.scrapbookCurrentGain);
    const effectiveTargetA = clampRemixMasterGain(
      resolveEffectiveMusicGain(this.vibeMode, this.activeDucks),
    );
    this.targetGain = effectiveTargetA;
    this.scrapbookHandoffLiveGainA = 0;
    this.scrapbookHandoffLiveGainC = startDeckCGain;

    // Prepare Deck A (Milky) from 0:00 at gain 0 and start synchronously for mobile gesture continuity
    elA.preload = 'auto';
    if (!elA.getAttribute('src') || elA.error) {
      elA.src = BG_MUSIC_SRC;
    }
    elA.muted = false;
    elA.playbackRate = 1.0;
    try {
      if (elA.readyState >= 1) {
        elA.currentTime = DECK_A_CUE_SEC;
      }
    } catch {
      // Ignore pre-metadata seek errors
    }
    this.setDeckGainImmediate('A', 0, 0);
    this.setDeckGainImmediate('B', 0, 0);

    let deckAStarted = false;
    try {
      await elA.play();
      deckAStarted = true;
      await this.tryEnsureDeckWebAudioRouting('A', elA, true);
    } catch {
      deckAStarted = false;
    }

    if (
      token !== this.scrapbookHandoffToken ||
      sessionToken !== this.playSessionToken ||
      this.userPaused ||
      this.activeVoiceReasons.size > 0 ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      this.clearScrapbookHandoff(true);
      try {
        elA.pause();
      } catch {
        // Ignore
      }
      this.emit();
      return false;
    }

    if (deckAStarted) {
      this.isPlaying = true;
      this.showMusicHint = false;
      this.awaitingUnlock = false;
      this.detachUnlockListeners();
    } else {
      this.isPlaying = false;
      this.showMusicHint = true;
      this.awaitingUnlock = true;
      this.attachUnlockListeners();
    }
    this.emit();

    const safeDurationMs = Math.max(300, durationMs);
    const startTs = performance.now();

    const finalizeHandoff = () => {
      if (token !== this.scrapbookHandoffToken) return;
      this.clearScrapbookHandoff(true);
      if (deckAStarted && this.isPlaying && !this.userPaused) {
        const finalTarget = clampRemixMasterGain(
          resolveEffectiveMusicGain(this.vibeMode, this.activeDucks),
        );
        this.currentGain = finalTarget;
        this.targetGain = finalTarget;
        this.applyAllDeckGains(finalTarget, 0);
      }
      this.emit();
    };

    const step = (now: number) => {
      if (token !== this.scrapbookHandoffToken) return;
      const progress = Math.min(1, Math.max(0, (now - startTs) / safeDurationMs));
      const latestTargetA = deckAStarted
        ? clampRemixMasterGain(resolveEffectiveMusicGain(this.vibeMode, this.activeDucks))
        : 0;
      const { gainA, gainC } = computeScrapbookHandoffGains(
        startDeckCGain,
        latestTargetA,
        progress,
      );
      this.scrapbookHandoffLiveGainA = gainA;
      this.scrapbookHandoffLiveGainC = gainC;
      this.currentGain = gainA;
      this.targetGain = latestTargetA;
      this.setDeckGainImmediate('A', gainA, 0);
      this.setDeckGainImmediate('C', gainC, 0);
      this.syncAudioElementDataset();

      if (progress < 1) {
        this.scrapbookHandoffRafId = window.requestAnimationFrame(step);
      } else {
        finalizeHandoff();
      }
    };

    this.scrapbookHandoffRafId = window.requestAnimationFrame(step);
    this.scrapbookHandoffGuardTimerId = window.setTimeout(() => {
      finalizeHandoff();
    }, safeDurationMs + 100);

    return deckAStarted;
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
      this.applyAllDeckGains(clampedTarget, 0);
      this.syncAudioElementDataset();
      return;
    }

    const startTs = performance.now();
    this.currentGain = startGain;
    this.applyAllDeckGains(startGain, 0);
    this.syncAudioElementDataset();

    const step = (now: number) => {
      const u = Math.min(1, Math.max(0, (now - startTs) / durationMs));
      const next = clampRemixMasterGain(startGain + (clampedTarget - startGain) * u);
      this.currentGain = next;
      this.applyAllDeckGains(next, 0);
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
      this.applyAllDeckGains(clampedTarget, 0);
      this.syncAudioElementDataset();
    }, durationMs + 60);
  }

  private applyEffectiveGain(durationMs: number): void {
    const next = clampRemixMasterGain(resolveEffectiveMusicGain(this.vibeMode, this.activeDucks));
    this.targetGain = next;
    if (this.scrapbookHandoffActive) {
      this.syncAudioElementDataset();
      return;
    }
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
    this.unlockSecondaryDecksInGesture();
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
    const decksToResume = this.getActiveDecksForCurrentMode();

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
        this.pauseAllDecksImmediate();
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
      this.applySafeDeckSeek(deck, this.getDeckResumeSec(deck));
    }

    try {
      await Promise.all(
        decksToResume.map((deck) => {
          const el = this.getDeckElement(deck);
          return el ? el.play() : Promise.resolve();
        }),
      );
      if (!this.isPlaying || this.userPaused || this.activeVoiceReasons.size > 0) {
        this.pauseAllDecksImmediate();
        return;
      }
      const nextGain = clampRemixMasterGain(
        resolveEffectiveMusicGain(this.vibeMode, this.activeDucks),
      );
      this.rampGainTo(nextGain, fadeMs, 0);
      this.startRemixClock();
    } catch {
      this.pauseAllDecksImmediate();
      this.freezeRemixClock();
      this.isPlaying = false;
      this.showMusicHint = true;
      this.awaitingUnlock = true;
      this.attachUnlockListeners();
      this.emit();
    }
  }

  private readonly pauseForBackground = (): void => {
    if (this.scrapbookHandoffActive) {
      this.clearScrapbookHandoff(true);
    }
    if (this.isPlaying && (this.audioElA || this.audioElB || this.audioElC)) {
      this.wasPlayingBeforeHidden = true;
      this.clearPendingPauseTimer();
      this.clearVolumeRamp();
      this.clearModeTransition();
      this.freezeRemixClock();
      this.pauseAllDecksImmediate();
      this.currentGain = 0;
      this.setDeckGainImmediate('A', 0, 0);
      this.setDeckGainImmediate('B', 0, 0);
      this.setDeckGainImmediate('C', 0, 0);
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
   * Smoothly fades out & pauses ALL 3 decks + cycle timer while a Voice Note is recording or playing.
   */
  public pauseForVoiceActivity(reason: string = 'voice_note'): void {
    const wasEmpty = this.activeVoiceReasons.size === 0;
    this.activeVoiceReasons.add(reason);
    if (!wasEmpty) return;

    if (this.scrapbookHandoffActive) {
      this.clearScrapbookHandoff(true);
    }

    if (this.isPlaying && !this.userPaused && (this.audioElA || this.audioElB || this.audioElC)) {
      this.wasPlayingBeforeVoiceActivity = true;
      this.clearPendingPauseTimer();
      this.clearModeTransition();
      this.freezeRemixClock();
      this.rampGainTo(0, VOICE_ACTIVITY_FADE_OUT_MS, this.currentGain);
      if (typeof window !== 'undefined') {
        this.pauseTimerId = window.setTimeout(() => {
          this.pauseTimerId = null;
          if (this.activeVoiceReasons.size > 0) {
            this.pauseAllDecksImmediate();
          }
        }, VOICE_ACTIVITY_FADE_OUT_MS + 20);
      } else {
        this.pauseAllDecksImmediate();
      }
    } else {
      this.wasPlayingBeforeVoiceActivity = false;
    }
  }

  /**
   * Releases a voice-activity hold and smoothly fades active deck(s) back in over 350ms.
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
   * Pre-creates all 3 persistent <audio> elements with `preload="none"` so initial page load
   * and Stage 2 Intro Video buffering incur zero competing MP3 network requests.
   */
  public warmUp(): void {
    this.ensureVisibilityListener();
    this.ensureAllDecks();
  }

  /**
   * Upgrades all 3 background MP3 elements to `preload="auto"` strictly once
   * during Stage 2 Wave 2 (or Stage 3 / fallback warmup) — paused at volume = 0.
   */
  public upgradePreloadToAuto(): void {
    if (this.audioPreloadUpgraded || this.isPlaying) return;
    const { elA, elB, elC } = this.ensureAllDecks();
    if (!elA) return;
    this.audioPreloadUpgraded = true;

    const upgradeOne = (el: ExtendedAudioElement | null, src: string, skipIfActive = false) => {
      if (!el || skipIfActive) return;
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
    upgradeOne(elC, DECK_C_SRC, this.scrapbookAudioActive || this.scrapbookHandoffActive);
  }

  /**
   * Synchronously primes Deck A (and unlocks Decks B & C at gain 0) inside a live user gesture
   * so mobile Safari and Android Chrome keep all 3 decks unlocked for smooth crossfades.
   */
  public primeForGesturePlayback(): void {
    if (this.userPaused || this.isPlaying || this.scrapbookHandoffActive) return;
    soundEngine.unlock();
    const { elA } = this.ensureAllDecks();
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

    this.unlockSecondaryDecksInGesture();
  }

  private async playInternal(fadeMs: number, isAutoplayAttempt: boolean): Promise<boolean> {
    const { elA, elB, elC } = this.ensureAllDecks();
    if (!elA) return false;
    const sessionToken = ++this.playSessionToken;

    this.clearScrapbookHandoff(true);
    this.clearModeTransition();

    const decksToStart = this.getActiveDecksForCurrentMode();
    const primaryDeck = decksToStart[0];
    const primaryEl = this.getDeckElement(primaryDeck) ?? elA;

    for (const [deck, el] of [
      ['A', elA],
      ['B', elB],
      ['C', elC],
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
        this.applySafeDeckSeek(deck, this.getDeckResumeSec(deck));
      }
    }

    // Ensure non-active decks are paused before starting
    for (const deck of ALL_DECKS) {
      if (!decksToStart.includes(deck)) {
        const other = this.getDeckElement(deck);
        if (other && !other.paused) {
          try {
            other.pause();
          } catch {
            // Ignore
          }
        }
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
    this.setDeckGainImmediate('C', 0, 0);

    // Invoke play() synchronously before any await so mobile preserves user-gesture token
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
        this.pauseAllDecksImmediate();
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
        this.pauseAllDecksImmediate();
        this.isPlaying = false;
        this.emit();
        return false;
      }

      if (this.isDeckWebAudioConnected(primaryDeck) && !webAudioRunning) {
        this.pauseAllDecksImmediate();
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
   * Manual tap on "Play Music": clears userPaused, unlocks Decks B & C in gesture,
   * resumes active deck(s) for the selected mode from exact paused position, and fades smoothly up.
   */
  public async playManual(fadeMs = MANUAL_PLAY_FADE_MS): Promise<boolean> {
    this.userPaused = false;
    this.awaitingUnlock = false;
    this.showMusicHint = false;
    this.primedForAutoplay = false;
    this.detachUnlockListeners();
    this.unlockSecondaryDecksInGesture();
    return this.playInternal(fadeMs, false);
  }

  /**
   * Manual tap on "Now Playing": freezes cycle timer, cancels any handoff/transition,
   * fades smoothly down, pauses ALL 3 decks (preserving timestamps), and sets userPaused = true.
   */
  public pauseManual(fadeMs = MANUAL_PAUSE_FADE_MS): void {
    this.playSessionToken += 1;
    this.userPaused = true;
    this.awaitingUnlock = false;
    this.showMusicHint = false;
    this.primedForAutoplay = false;
    this.wasPlayingBeforeHidden = false;
    this.detachUnlockListeners();
    this.scrapbookAudioActive = false;
    this.clearScrapbookHandoff(false);

    this.fadeOutAndPause(fadeMs, false);
  }

  /**
   * Automatic Stage 4 autoplay fallback if Stage 3.5 did not hand off live Deck C audio.
   */
  public async autoplayAfterIntro(fadeMs = AUTOPLAY_HANDOFF_FADE_MS): Promise<boolean> {
    if (this.userPaused || this.isPlaying || this.scrapbookHandoffActive) {
      return this.isPlaying || this.scrapbookHandoffActive;
    }
    return this.playInternal(fadeMs, true);
  }

  /**
   * Called on footer "Replay Intro 🎬" or returning to Stage 2/3: fades out & pauses ALL 3 decks,
   * resets cycle cleanly back to Classic (Deck A at 0:00, Deck B cued at 0:25, Deck C at 0:00).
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
    this.scrapbookAudioActive = false;
    this.scrapbookPendingCueSec = null;
    this.clearScrapbookHandoff(false);

    this.fadeOutAndPause(fadeMs, true);
  }

  /**
   * Switches seamlessly between all 4 Stage 4 BGM modes:
   *  - 'classic': Loops Deck A (Milky) only
   *  - 'be_my_baby': Loops Deck C (Be My Baby) only
   *  - 'mix1': 10-15s alternating crossfade between Milky (A) & She & Him @ 0:25 (B)
   *  - 'mix2': 10-15s alternating crossfade between Milky (A) & Be My Baby @ 0:00 (C)
   *
   * - If muted/paused: updates mode silently without starting audio until unmuted.
   * - If playing: smoothly crossfades (~1s) out inactive deck(s) while fading in the newly
   *   selected mode's deck with zero harsh cuts or overlapping audio.
   */
  public setBgmMode(nextMode: BgmPlaybackMode): void {
    if (nextMode === this.bgmMode) return;

    const isActivelyPlaying =
      this.isPlaying &&
      !this.userPaused &&
      this.activeVoiceReasons.size === 0 &&
      (typeof document === 'undefined' || !document.hidden);

    if (!isActivelyPlaying) {
      this.clearScrapbookHandoff(true);
      this.clearModeTransition();
      this.freezeRemixClock();
      this.bgmMode = nextMode;
      const primaryDeck = getPrimaryDeckForMode(nextMode);
      this.remixState = createSettledStateForMode(nextMode, primaryDeck, this.remixState);
      for (const deck of ALL_DECKS) {
        if (deck !== primaryDeck) {
          const el = this.getDeckElement(deck);
          if (el) {
            try {
              el.pause();
            } catch {
              // Ignore
            }
          }
          this.setDeckGainImmediate(deck, 0, 0);
        }
      }
      this.emit();
      return;
    }

    // Actively playing: capture current live weights (including any in-progress Stage 3.5 handoff)
    const startWeights = this.getCurrentDeckWeights();
    if (this.scrapbookHandoffActive) {
      this.clearScrapbookHandoff(false);
      // Ensure master gain is at full Stage 4 target so smooth ~1s crossfade stays level
      const masterTarget = clampRemixMasterGain(
        resolveEffectiveMusicGain(this.vibeMode, this.activeDucks),
      );
      this.currentGain = masterTarget;
      this.targetGain = masterTarget;
    }

    this.clearModeTransition();
    this.freezeRemixClock();

    const targetDeck = resolveModeSwitchTargetDeck(nextMode, startWeights);
    this.bgmMode = nextMode;
    this.remixState = createSettledStateForMode(nextMode, targetDeck, this.remixState);

    const targetWeights = createDeckWeightsForSingleDeck(targetDeck);
    const alreadyOnTarget =
      Math.abs(startWeights.weightA - targetWeights.weightA) <= 0.001 &&
      Math.abs(startWeights.weightB - targetWeights.weightB) <= 0.001 &&
      Math.abs(startWeights.weightC - targetWeights.weightC) <= 0.001;

    if (alreadyOnTarget) {
      for (const deck of ALL_DECKS) {
        if (deck !== targetDeck) {
          const el = this.getDeckElement(deck);
          if (el) {
            try {
              el.pause();
            } catch {
              // Ignore
            }
          }
          this.setDeckGainImmediate(deck, 0, 0);
        }
      }
      this.applyAllDeckGains(this.currentGain, 0);
      this.emit();
      this.startRemixClock();
      return;
    }

    void this.transitionToModeTargetDeck(startWeights, targetDeck);
  }

  public toggleBgmMode(): BgmPlaybackMode {
    const next = getNextBgmMode(this.bgmMode);
    this.setBgmMode(next);
    return next;
  }

  private async transitionToModeTargetDeck(
    startWeights: DeckGainWeights,
    targetDeck: BgmDeckId,
  ): Promise<void> {
    const token = ++this.modeTransitionToken;
    const targetEl =
      targetDeck === 'A'
        ? this.ensureAudioElA()
        : targetDeck === 'B'
          ? this.ensureAudioElB()
          : this.ensureAudioElC();

    this.modeTransitionWeightsOverride = { ...startWeights };
    this.emit();

    if (targetEl) {
      if (targetEl.preload !== 'auto') targetEl.preload = 'auto';
      if (!targetEl.getAttribute('src') || targetEl.error) {
        targetEl.src = this.getDeckSrc(targetDeck);
      }
      targetEl.muted = false;
      targetEl.playbackRate = 1.0;

      if (targetEl.paused) {
        const resumeSec = this.getDeckResumeSec(targetDeck);
        this.applySafeDeckSeek(targetDeck, resumeSec);
        this.applyAllDeckGains(this.currentGain, 0);
        try {
          await targetEl.play();
          if (targetDeck === 'B') this.deckBUnlockedByGesture = true;
          if (targetDeck === 'C') this.deckCUnlockedByGesture = true;
          if (targetDeck === 'B' && targetEl.readyState >= 1 && targetEl.currentTime < DECK_B_CUE_SEC - 0.5) {
            this.applySafeDeckSeek('B', Math.max(DECK_B_CUE_SEC, resumeSec));
          }
          await this.tryEnsureDeckWebAudioRouting(targetDeck, targetEl, true);
        } catch {
          // Ignore transient play error
        }
      }
    }

    if (
      token !== this.modeTransitionToken ||
      !this.isPlaying ||
      this.userPaused ||
      this.activeVoiceReasons.size > 0
    ) {
      return;
    }

    const finalizeTransition = () => {
      if (token !== this.modeTransitionToken) return;
      this.clearModeTransition();

      for (const deck of ALL_DECKS) {
        if (deck === targetDeck) continue;
        const inactiveEl = this.getDeckElement(deck);
        if (inactiveEl) {
          if (inactiveEl.readyState >= 1) {
            this.setDeckResumeSec(
              deck,
              resolveDeckResumePosition(deck, inactiveEl.currentTime, inactiveEl.duration),
            );
          }
          try {
            inactiveEl.pause();
          } catch {
            // Ignore pause error
          }
        }
        this.setDeckGainImmediate(deck, 0, 0);
      }

      if (this.isPlaying && !this.userPaused) {
        this.applyAllDeckGains(this.currentGain, 0);
        this.startRemixClock();
      }
      this.emit();
    };

    const startTs = performance.now();
    const step = (now: number) => {
      if (
        token !== this.modeTransitionToken ||
        !this.isPlaying ||
        this.userPaused ||
        this.activeVoiceReasons.size > 0
      ) {
        return;
      }
      const progress = Math.min(1, Math.max(0, (now - startTs) / MODE_SWITCH_FADE_MS));
      this.modeTransitionWeightsOverride = interpolateModeTransitionWeights(
        startWeights,
        targetDeck,
        progress,
      );
      this.applyAllDeckGains(this.currentGain, 0);

      if (progress < 1) {
        this.modeTransitionRafId = window.requestAnimationFrame(step);
      } else {
        finalizeTransition();
      }
    };

    this.modeTransitionRafId = window.requestAnimationFrame(step);
    this.modeTransitionGuardTimerId = window.setTimeout(() => {
      finalizeTransition();
    }, MODE_SWITCH_FADE_MS + 80);
  }

  private fadeOutAndPause(fadeMs: number, resetCycle: boolean): void {
    const wasActive = this.isPlaying;
    this.isPlaying = false;
    this.clearPendingPauseTimer();
    this.clearModeTransition();
    this.freezeRemixClock();

    const anyPlaying =
      wasActive ||
      Boolean(this.audioElA && !this.audioElA.paused) ||
      Boolean(this.audioElB && !this.audioElB.paused) ||
      Boolean(this.audioElC && !this.audioElC.paused);

    const resetPositionsIfRequested = () => {
      if (!resetCycle) return;
      this.bgmMode = DEFAULT_BGM_MODE;
      this.remixState = createInitialRemixState('B');
      this.pendingDeckBSeekSec = DECK_B_CUE_SEC;
      this.pendingDeckCSeekSec = DECK_C_CUE_SEC;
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
      if (this.audioElC) {
        this.applySafeDeckSeek('C', DECK_C_CUE_SEC);
      }
    };

    if (!anyPlaying) {
      this.clearVolumeRamp();
      this.currentGain = 0;
      this.setDeckGainImmediate('A', 0, 0);
      this.setDeckGainImmediate('B', 0, 0);
      this.setDeckGainImmediate('C', 0, 0);
      resetPositionsIfRequested();
      this.emit();
      return;
    }

    this.rampGainTo(0, fadeMs);
    this.emit();

    this.pauseTimerId = window.setTimeout(() => {
      this.pauseTimerId = null;
      if (this.isPlaying) return;
      this.pauseAllDecksImmediate();
      resetPositionsIfRequested();
      this.currentGain = 0;
      this.setDeckGainImmediate('A', 0, 0);
      this.setDeckGainImmediate('B', 0, 0);
      this.setDeckGainImmediate('C', 0, 0);
      this.syncAudioElementDataset();
    }, fadeMs);
  }

  // --- Smart Interactive Audio Ducking Controls (Applies Seamlessly Across All 3 Decks) ---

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
    this.clearModeTransition();
    this.clearScrapbookHandoff(false);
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
    this.scrapbookAudioActive = false;
    this.scrapbookPendingCueSec = null;
    this.isPlaying = false;
    this.activeDucks = {};
    this.webAudioConnectedA = false;
    this.webAudioConnectedB = false;
    this.webAudioConnectedC = false;

    for (const el of [this.audioElA, this.audioElB, this.audioElC]) {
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
    this.audioElC = null;
  }
}

export const bgMusicPlayer = new BirthdayMusicPlayer();

export function pauseBgmForVoiceActivity(reason: string = 'voice_note'): void {
  bgMusicPlayer.pauseForVoiceActivity(reason);
}

export function resumeBgmAfterVoiceActivity(reason: string = 'voice_note'): void {
  bgMusicPlayer.resumeAfterVoiceActivity(reason);
}
