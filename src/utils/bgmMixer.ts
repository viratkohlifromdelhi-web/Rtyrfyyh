/**
 * Pure 3-Deck / 4-Mode Stage 4 BGM Controller & Stage 3.5 Scrapbook Handoff state machine.
 *
 * Tracks:
 *  - Deck A: Milky - Just The Way You Are (Official Audio).mp3 (cued at 0:00, Turn 1: 10s, subsequent: 12s)
 *  - Deck B: She & Him - I Thought I Saw Your Face Today (1).mp3 (cued at 0:25, 13s turns, loops to 0:25)
 *  - Deck C: The Ronettes - Be My Baby.mp3 (cued at 1:07 / 67.0s in Stage 3.5 Scrapbook; 0:00 in Stage 4 modes, 13s turns)
 *
 * Stage 4 Modes (exact cycling order):
 *  - 'classic' (Default): Loops Deck A (Milky) only
 *  - 'be_my_baby': Loops Deck C (Be My Baby) only
 *  - 'mix1': Alternates Deck A (10-12s) <-> Deck B (0:25, 13s) with 2.5s equal-power crossfades
 *  - 'mix2': Alternates Deck A (10-12s) <-> Deck C (0:00, 13s) with 2.5s equal-power crossfades
 *
 * Zero DOM dependencies so all timing, crossfade, cue, mode-cycle, and zero-dash invariants
 * are deterministically unit-tested under node:test.
 */

export type BgmDeckId = 'A' | 'B' | 'C';
export type BgmRemixPhase = 'playing' | 'crossfading';
export type BgmPlaybackMode = 'classic' | 'be_my_baby' | 'mix1' | 'mix2';

/** Exact 4-mode cycling order for the tiny Stage 4 pastel toggle pill. */
export const BGM_MODE_ORDER: readonly BgmPlaybackMode[] = [
  'classic',
  'be_my_baby',
  'mix1',
  'mix2',
] as const;

/** Default playback mode on page load: original Milky BGM cleanly on loop. */
export const DEFAULT_BGM_MODE: BgmPlaybackMode = 'classic';

/** Smooth crossfade duration when switching Stage 4 BGM modes (~1.0s). */
export const MODE_SWITCH_FADE_MS = 1_000;
/** Back-compat alias for smooth mode transition fade (~1.0s). */
export const REMIX_TO_CLASSIC_FADE_MS = MODE_SWITCH_FADE_MS;

/** Stage 3.5 Scrapbook soundtrack cue & seamless DJ handoff crossfade durations into Stage 4 Classic BGM. */
export const SCRAPBOOK_BE_MY_BABY_CUE_SEC = 67;
export const SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS = 2_750;
export const SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS = 1_200;
export const SCRAPBOOK_SOUNDTRACK_VOLUME = 0.55;

export const TRACK_2_FILENAME = 'She & Him - I Thought I Saw Your Face Today (1).mp3';
export const TRACK_2_RAW_PATH = `/${TRACK_2_FILENAME}`;
export const TRACK_2_URL = encodeURI(TRACK_2_RAW_PATH);

export const TRACK_3_FILENAME = 'The Ronettes - Be My Baby.mp3';
export const TRACK_3_RAW_PATH = `/${TRACK_3_FILENAME}`;
export const TRACK_3_URL = encodeURI(TRACK_3_RAW_PATH);

function getViteBaseUrl(): string {
  const env =
    typeof import.meta !== 'undefined'
      ? (import.meta as { env?: { BASE_URL?: string } }).env
      : undefined;
  return env?.BASE_URL || '/';
}

/**
 * Resolves Deck B's local public/ MP3 URL safely using encodeURI + Vite BASE_URL.
 */
export function buildTrack2Src(baseUrl: string = getViteBaseUrl()): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return encodeURI(`${normalizedBase}${TRACK_2_FILENAME}`);
}

/**
 * Resolves Deck C's local public/ MP3 URL safely using encodeURI + Vite BASE_URL.
 */
export function buildTrack3Src(baseUrl: string = getViteBaseUrl()): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return encodeURI(`${normalizedBase}${TRACK_3_FILENAME}`);
}

export const DECK_A_CUE_SEC = 0;
export const DECK_B_CUE_SEC = 25;
export const DECK_C_CUE_SEC = 0;
export const DECK_END_MARGIN_SEC = 3;

/** Turn 1: Deck A (Milky) plays for 10 seconds before first crossfade into partner deck. */
export const DECK_A_FIRST_TURN_MS = 10_000;
/** Subsequent Deck A (Milky) turns play for 12 seconds. */
export const DECK_A_TURN_MS = 12_000;
/** Deck B (She & Him) turns play for 13 seconds (within 12-15s sweet spot). */
export const DECK_B_TURN_MS = 13_000;
/** Deck C (Be My Baby) turns play for 13 seconds (within 12-15s sweet spot). */
export const DECK_C_TURN_MS = 13_000;
/** Smooth equal-power crossfade duration (2.5 seconds). */
export const CROSSFADE_DURATION_MS = 2_500;

/** Balanced warm background gain ceiling (~0.38-0.45 max gain). */
export const REMIX_MAX_GAIN = 0.42;

export interface BgmModeMeta {
  mode: BgmPlaybackMode;
  label: string;
  compactLabel: string;
  ariaLabel: string;
  title: string;
  isRemix: boolean;
}

/**
 * Zero-dash user-facing metadata for all 4 Stage 4 BGM modes.
 * STRICT ZERO VISIBLE DASHES RULE: No '-', '–', or '—' anywhere in these strings.
 */
export const BGM_MODE_META: Record<BgmPlaybackMode, BgmModeMeta> = {
  classic: {
    mode: 'classic',
    label: 'Classic',
    compactLabel: 'Classic',
    ariaLabel: 'Music mode Classic. Tap to switch to Be My Baby',
    title: 'Classic mode active: Milky on loop',
    isRemix: false,
  },
  be_my_baby: {
    mode: 'be_my_baby',
    label: 'Be My Baby',
    compactLabel: 'Be My Baby',
    ariaLabel: 'Music mode Be My Baby. Tap to switch to Mix 1',
    title: 'Be My Baby mode active: The Ronettes on loop',
    isRemix: false,
  },
  mix1: {
    mode: 'mix1',
    label: 'Mix 1 ✨',
    compactLabel: 'Mix 1 ✨',
    ariaLabel: 'Music mode Mix 1. Tap to switch to Mix 2',
    title: 'Mix 1 active: alternating Milky and She & Him',
    isRemix: true,
  },
  mix2: {
    mode: 'mix2',
    label: 'Mix 2 ✨',
    compactLabel: 'Mix 2 ✨',
    ariaLabel: 'Music mode Mix 2. Tap to switch to Classic',
    title: 'Mix 2 active: alternating Milky and Be My Baby',
    isRemix: true,
  },
};

export function getNextBgmMode(current: BgmPlaybackMode): BgmPlaybackMode {
  const idx = BGM_MODE_ORDER.indexOf(current);
  if (idx === -1) return DEFAULT_BGM_MODE;
  return BGM_MODE_ORDER[(idx + 1) % BGM_MODE_ORDER.length];
}

export function isRemixBgmMode(mode: BgmPlaybackMode): boolean {
  return mode === 'mix1' || mode === 'mix2';
}

export function getRemixPartnerDeck(mode: BgmPlaybackMode): BgmDeckId {
  return mode === 'mix2' ? 'C' : 'B';
}

export function getPrimaryDeckForMode(mode: BgmPlaybackMode): BgmDeckId {
  if (mode === 'be_my_baby') return 'C';
  return 'A';
}

export interface EqualPowerWeights {
  outgoing: number;
  incoming: number;
}

export interface DeckGainWeights {
  weightA: number;
  weightB: number;
  weightC: number;
}

export interface BgmRemixCycleState {
  activeDeck: BgmDeckId;
  partnerDeck: 'B' | 'C';
  turnIndex: number;
  phase: BgmRemixPhase;
  elapsedInPhaseMs: number;
  fromDeck: BgmDeckId;
  toDeck: BgmDeckId;
  deckAResumeSec: number;
  deckBResumeSec: number;
  deckCResumeSec: number;
}

export type BgmRemixEvent =
  | { type: 'none' }
  | { type: 'start_crossfade'; fromDeck: BgmDeckId; toDeck: BgmDeckId }
  | { type: 'finish_crossfade'; outgoingDeck: BgmDeckId; activeDeck: BgmDeckId };

export interface BgmRemixStepResult {
  state: BgmRemixCycleState;
  event: BgmRemixEvent;
  weights: DeckGainWeights;
}

export function getOppositeDeck(deck: BgmDeckId, partnerDeck: 'B' | 'C' = 'B'): BgmDeckId {
  return deck === 'A' ? partnerDeck : 'A';
}

export function getDeckCueSec(deck: BgmDeckId): number {
  if (deck === 'B') return DECK_B_CUE_SEC;
  if (deck === 'C') return DECK_C_CUE_SEC;
  return DECK_A_CUE_SEC;
}

/**
 * Returns the hold duration (in ms) before crossfading to the other deck:
 *  - Turn 0 (first Deck A turn): 10,000 ms (10s)
 *  - Subsequent Deck A turns: 12,000 ms (12s)
 *  - Deck B (She & Him) turns: 13,000 ms (13s)
 *  - Deck C (Be My Baby) turns: 13,000 ms (13s)
 */
export function getTurnDurationMs(deck: BgmDeckId, turnIndex: number): number {
  if (deck === 'A') {
    return turnIndex === 0 ? DECK_A_FIRST_TURN_MS : DECK_A_TURN_MS;
  }
  if (deck === 'C') {
    return DECK_C_TURN_MS;
  }
  return DECK_B_TURN_MS;
}

/**
 * Equal-power (constant-power) crossfade curve:
 * outgoing = cos(t * pi/2), incoming = sin(t * pi/2)
 * Guarantees outgoing^2 + incoming^2 === 1 across the entire crossfade.
 */
export function computeEqualPowerCrossfade(progress01: number): EqualPowerWeights {
  const t = Number.isFinite(progress01) ? Math.max(0, Math.min(1, progress01)) : 0;
  if (t <= 0) return { outgoing: 1, incoming: 0 };
  if (t >= 1) return { outgoing: 0, incoming: 1 };
  const angle = t * Math.PI * 0.5;
  return {
    outgoing: Math.cos(angle),
    incoming: Math.sin(angle),
  };
}

/**
 * Computes exact synced playback timestamp for Stage 3.5 Scrapbook (`1:07` + elapsed animation).
 */
export function computeScrapbookSyncedTimeSec(
  elapsedMs: number,
  durationSec?: number,
  cueSec: number = SCRAPBOOK_BE_MY_BABY_CUE_SEC,
): number {
  const safeElapsedSec = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs / 1000 : 0;
  const target = cueSec + safeElapsedSec;
  if (Number.isFinite(durationSec) && durationSec !== undefined && durationSec > cueSec + 1) {
    return Math.min(durationSec - 0.5, target);
  }
  return target;
}

/**
 * Resolves the safe resume/loop timestamp for a Stage 4 deck:
 *  - Deck B always enforces >= 25.0s and loops back to 25.0s within 3s of its end.
 *  - Deck A and Deck C loop back to 0.0s within 3s of their end.
 *  - Otherwise continues seamlessly from the exact paused timestamp.
 */
export function resolveDeckResumePosition(
  deck: BgmDeckId,
  currentTimeSec: number,
  durationSec: number,
): number {
  const cue = getDeckCueSec(deck);
  if (!Number.isFinite(currentTimeSec) || currentTimeSec < cue) {
    return cue;
  }
  if (
    Number.isFinite(durationSec) &&
    durationSec > cue + DECK_END_MARGIN_SEC &&
    currentTimeSec >= durationSec - DECK_END_MARGIN_SEC
  ) {
    return cue;
  }
  return currentTimeSec;
}

/**
 * Returns true when an actively playing Stage 4 deck has reached within 3s of the end of its file
 * and should loop smoothly back to its cue point (0:00 for A/C, 0:25 for B).
 */
export function shouldLoopDeckAtPosition(
  deck: BgmDeckId,
  currentTimeSec: number,
  durationSec: number,
): boolean {
  const cue = getDeckCueSec(deck);
  if (!Number.isFinite(currentTimeSec) || !Number.isFinite(durationSec)) {
    return false;
  }
  return durationSec > cue + DECK_END_MARGIN_SEC && currentTimeSec >= durationSec - DECK_END_MARGIN_SEC;
}

/**
 * Clamps effective master background gain to the balanced warm remix ceiling.
 */
export function clampRemixMasterGain(rawGain: number): number {
  if (!Number.isFinite(rawGain)) return 0;
  return Math.max(0, Math.min(REMIX_MAX_GAIN, rawGain));
}

export function createDeckWeightsForSingleDeck(deck: BgmDeckId): DeckGainWeights {
  return {
    weightA: deck === 'A' ? 1 : 0,
    weightB: deck === 'B' ? 1 : 0,
    weightC: deck === 'C' ? 1 : 0,
  };
}

export function createInitialRemixState(partnerDeck: 'B' | 'C' = 'B'): BgmRemixCycleState {
  return {
    activeDeck: 'A',
    partnerDeck,
    turnIndex: 0,
    phase: 'playing',
    elapsedInPhaseMs: 0,
    fromDeck: 'A',
    toDeck: partnerDeck,
    deckAResumeSec: DECK_A_CUE_SEC,
    deckBResumeSec: DECK_B_CUE_SEC,
    deckCResumeSec: DECK_C_CUE_SEC,
  };
}

export function computeDeckWeights(state: BgmRemixCycleState): DeckGainWeights {
  if (state.phase === 'playing') {
    return createDeckWeightsForSingleDeck(state.activeDeck);
  }

  const progress = Math.max(0, Math.min(1, state.elapsedInPhaseMs / CROSSFADE_DURATION_MS));
  const { outgoing, incoming } = computeEqualPowerCrossfade(progress);
  const weights: DeckGainWeights = { weightA: 0, weightB: 0, weightC: 0 };

  if (state.fromDeck === 'A') weights.weightA = outgoing;
  else if (state.fromDeck === 'B') weights.weightB = outgoing;
  else weights.weightC = outgoing;

  if (state.toDeck === 'A') weights.weightA = incoming;
  else if (state.toDeck === 'B') weights.weightB = incoming;
  else weights.weightC = incoming;

  return weights;
}

/**
 * Remaining milliseconds until the current phase transitions (for timer scheduling).
 */
export function getRemainingPhaseMs(state: BgmRemixCycleState): number {
  const total =
    state.phase === 'playing'
      ? getTurnDurationMs(state.activeDeck, state.turnIndex)
      : CROSSFADE_DURATION_MS;
  return Math.max(0, total - state.elapsedInPhaseMs);
}

/**
 * Advances the alternating remix cycle clock by `deltaMs` (strictly paused whenever
 * the user mutes, hides the tab, or records a Voice Note — caller simply stops advancing).
 */
export function advanceRemixCycle(
  state: BgmRemixCycleState,
  deltaMs: number,
): BgmRemixStepResult {
  const safeDelta = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
  if (safeDelta === 0) {
    return {
      state,
      event: { type: 'none' },
      weights: computeDeckWeights(state),
    };
  }

  if (state.phase === 'playing') {
    const turnDuration = getTurnDurationMs(state.activeDeck, state.turnIndex);
    const nextElapsed = state.elapsedInPhaseMs + safeDelta;
    if (nextElapsed < turnDuration) {
      const nextState: BgmRemixCycleState = {
        ...state,
        elapsedInPhaseMs: nextElapsed,
      };
      return {
        state: nextState,
        event: { type: 'none' },
        weights: computeDeckWeights(nextState),
      };
    }

    const fromDeck = state.activeDeck;
    const toDeck = getOppositeDeck(fromDeck, state.partnerDeck);
    const overflow = Math.min(CROSSFADE_DURATION_MS - 1, nextElapsed - turnDuration);
    const nextState: BgmRemixCycleState = {
      ...state,
      phase: 'crossfading',
      fromDeck,
      toDeck,
      elapsedInPhaseMs: Math.max(0, overflow),
    };
    return {
      state: nextState,
      event: { type: 'start_crossfade', fromDeck, toDeck },
      weights: computeDeckWeights(nextState),
    };
  }

  // phase === 'crossfading'
  const nextElapsed = state.elapsedInPhaseMs + safeDelta;
  if (nextElapsed < CROSSFADE_DURATION_MS) {
    const nextState: BgmRemixCycleState = {
      ...state,
      elapsedInPhaseMs: nextElapsed,
    };
    return {
      state: nextState,
      event: { type: 'none' },
      weights: computeDeckWeights(nextState),
    };
  }

  const outgoingDeck = state.fromDeck;
  const activeDeck = state.toDeck;
  const nextState: BgmRemixCycleState = {
    ...state,
    activeDeck,
    turnIndex: state.turnIndex + 1,
    phase: 'playing',
    elapsedInPhaseMs: 0,
    fromDeck: activeDeck,
    toDeck: getOppositeDeck(activeDeck, state.partnerDeck),
  };
  return {
    state: nextState,
    event: { type: 'finish_crossfade', outgoingDeck, activeDeck },
    weights: computeDeckWeights(nextState),
  };
}

function preserveResumePositions(prev?: BgmRemixCycleState) {
  return {
    deckAResumeSec:
      prev && Number.isFinite(prev.deckAResumeSec)
        ? Math.max(DECK_A_CUE_SEC, prev.deckAResumeSec)
        : DECK_A_CUE_SEC,
    deckBResumeSec:
      prev && Number.isFinite(prev.deckBResumeSec)
        ? Math.max(DECK_B_CUE_SEC, prev.deckBResumeSec)
        : DECK_B_CUE_SEC,
    deckCResumeSec:
      prev && Number.isFinite(prev.deckCResumeSec)
        ? Math.max(DECK_C_CUE_SEC, prev.deckCResumeSec)
        : DECK_C_CUE_SEC,
  };
}

/**
 * Builds the steady Classic Mode state (Deck A Milky on loop, Decks B & C paused).
 */
export function createClassicModeState(prev?: BgmRemixCycleState): BgmRemixCycleState {
  const resumed = preserveResumePositions(prev);
  return {
    activeDeck: 'A',
    partnerDeck: 'B',
    turnIndex: 0,
    phase: 'playing',
    elapsedInPhaseMs: 0,
    fromDeck: 'A',
    toDeck: 'B',
    ...resumed,
  };
}

/**
 * Builds the steady Be My Baby solo mode state (Deck C on loop, Decks A & B paused).
 */
export function createBeMyBabyModeState(prev?: BgmRemixCycleState): BgmRemixCycleState {
  const resumed = preserveResumePositions(prev);
  return {
    activeDeck: 'C',
    partnerDeck: 'C',
    turnIndex: 0,
    phase: 'playing',
    elapsedInPhaseMs: 0,
    fromDeck: 'C',
    toDeck: 'A',
    ...resumed,
  };
}

/**
 * Chooses the immediate target deck when switching modes while actively playing so every
 * mode change delivers a clean, unmistakable, zero-gap transition:
 *  - 'classic' -> always Deck A (Milky)
 *  - 'be_my_baby' -> always Deck C (Be My Baby)
 *  - 'mix1' -> Deck B (She & Him @ 0:25) so switching from Classic or Be My Baby immediately blends into Mix 1
 *  - 'mix2' -> Deck C if currently hearing Deck A, otherwise Deck A (Milky) to kick off Mix 2 cleanly
 */
export function resolveModeSwitchTargetDeck(
  nextMode: BgmPlaybackMode,
  currentWeights: DeckGainWeights,
): BgmDeckId {
  if (nextMode === 'classic') return 'A';
  if (nextMode === 'be_my_baby') return 'C';
  if (nextMode === 'mix1') {
    return currentWeights.weightB > 0.7 ? 'A' : 'B';
  }
  // nextMode === 'mix2'
  return currentWeights.weightA > 0.5 ? 'C' : 'A';
}

/**
 * Builds the settled cycle state once a mode switch finishes transitioning to `targetDeck`.
 */
export function createSettledStateForMode(
  mode: BgmPlaybackMode,
  targetDeck: BgmDeckId,
  prev?: BgmRemixCycleState,
): BgmRemixCycleState {
  if (mode === 'classic') {
    return createClassicModeState(prev);
  }
  if (mode === 'be_my_baby') {
    return createBeMyBabyModeState(prev);
  }
  const partnerDeck: 'B' | 'C' = mode === 'mix2' ? 'C' : 'B';
  const safeActive: BgmDeckId = targetDeck === partnerDeck ? partnerDeck : 'A';
  const resumed = preserveResumePositions(prev);
  return {
    activeDeck: safeActive,
    partnerDeck,
    turnIndex: safeActive === partnerDeck ? 1 : 0,
    phase: 'playing',
    elapsedInPhaseMs: 0,
    fromDeck: safeActive,
    toDeck: getOppositeDeck(safeActive, partnerDeck),
    ...resumed,
  };
}

/**
 * Smoothly blends all 3 live deck weights toward a single `targetDeck` over ~1s using an
 * equal-power curve so inactive deck(s) fade out cleanly while the target deck swells to 1.0.
 */
export function interpolateModeTransitionWeights(
  startWeights: DeckGainWeights,
  targetDeck: BgmDeckId,
  progress01: number,
): DeckGainWeights {
  const t = Number.isFinite(progress01) ? Math.max(0, Math.min(1, progress01)) : 1;
  const sA = Number.isFinite(startWeights.weightA) ? Math.max(0, Math.min(1, startWeights.weightA)) : 0;
  const sB = Number.isFinite(startWeights.weightB) ? Math.max(0, Math.min(1, startWeights.weightB)) : 0;
  const sC = Number.isFinite(startWeights.weightC) ? Math.max(0, Math.min(1, startWeights.weightC)) : 0;

  const target = createDeckWeightsForSingleDeck(targetDeck);
  if (
    Math.abs(sA - target.weightA) <= 0.001 &&
    Math.abs(sB - target.weightB) <= 0.001 &&
    Math.abs(sC - target.weightC) <= 0.001
  ) {
    return target;
  }

  const { outgoing, incoming } = computeEqualPowerCrossfade(t);
  return {
    weightA: targetDeck === 'A' ? sA + (1 - sA) * incoming : sA * outgoing,
    weightB: targetDeck === 'B' ? sB + (1 - sB) * incoming : sB * outgoing,
    weightC: targetDeck === 'C' ? sC + (1 - sC) * incoming : sC * outgoing,
  };
}

/**
 * Computes equal-power crossfade gains during Stage 3.5 Scrapbook -> Stage 4 Classic BGM handoff:
 *  - Deck C (Be My Baby) fades smoothly from `startDeckCGain -> 0`
 *  - Deck A (Milky) fades smoothly from `0 -> targetStage4Gain`
 */
export function computeScrapbookHandoffGains(
  startDeckCGain: number,
  targetStage4Gain: number,
  progress01: number,
): { gainA: number; gainC: number } {
  const safeStartC = Number.isFinite(startDeckCGain) ? Math.max(0, Math.min(1, startDeckCGain)) : 0;
  const safeTargetA = clampRemixMasterGain(targetStage4Gain);
  const { outgoing, incoming } = computeEqualPowerCrossfade(progress01);
  return {
    gainA: safeTargetA * incoming,
    gainC: safeStartC * outgoing,
  };
}

export interface RemixTimerGuardInput {
  mode: BgmPlaybackMode;
  isPlaying: boolean;
  userPaused: boolean;
  hasVoiceActivity: boolean;
  isDocumentHidden: boolean;
}

/**
 * Guard determining whether the alternating remix cycle timer may run.
 * Classic and Be My Baby solo modes NEVER run an alternating timer.
 */
export function shouldRunRemixTimer(input: RemixTimerGuardInput): boolean {
  return (
    isRemixBgmMode(input.mode) &&
    input.isPlaying &&
    !input.userPaused &&
    !input.hasVoiceActivity &&
    !input.isDocumentHidden
  );
}
