/**
 * Pure Dual-Deck Alternating BGM Remix Engine math & pause-aware state machine.
 *
 * Alternates smoothly between:
 *  - Deck A: Milky - Just The Way You Are (Turn 1: 10s, subsequent turns: 12s, loops to 0:00)
 *  - Deck B: She & Him - I Thought I Saw Your Face Today (1).mp3 (cued at 0:25, 13s turns, loops to 0:25)
 * with 2.5s equal-power crossfades and strict pause-preservation on mute, hidden tab, or voice recording.
 *
 * Zero DOM dependencies so all timing, crossfade, cue, and resume invariants are unit-tested under node:test.
 */

export type BgmDeckId = 'A' | 'B';
export type BgmRemixPhase = 'playing' | 'crossfading';
export type BgmPlaybackMode = 'classic' | 'remix';

/** Default playback mode on page load: original Milky BGM cleanly on loop. */
export const DEFAULT_BGM_MODE: BgmPlaybackMode = 'classic';
/** Smooth fade-out duration when switching from Remix back to Classic (~1s). */
export const REMIX_TO_CLASSIC_FADE_MS = 1_000;

export const TRACK_2_FILENAME = 'She & Him - I Thought I Saw Your Face Today (1).mp3';
export const TRACK_2_RAW_PATH = `/${TRACK_2_FILENAME}`;
export const TRACK_2_URL = encodeURI(TRACK_2_RAW_PATH);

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

export const DECK_A_CUE_SEC = 0;
export const DECK_B_CUE_SEC = 25;
export const DECK_END_MARGIN_SEC = 3;

/** Turn 1: Deck A (Milky) plays for 10 seconds before first crossfade into Deck B (0:25). */
export const DECK_A_FIRST_TURN_MS = 10_000;
/** Subsequent Deck A (Milky) turns play for 12 seconds. */
export const DECK_A_TURN_MS = 12_000;
/** Deck B (She & Him) turns play for 13 seconds (within 12-15s sweet spot). */
export const DECK_B_TURN_MS = 13_000;
/** Smooth equal-power crossfade duration (2.5 seconds). */
export const CROSSFADE_DURATION_MS = 2_500;

/** Balanced warm background gain ceiling (~0.38-0.45 max gain). */
export const REMIX_MAX_GAIN = 0.42;

export interface EqualPowerWeights {
  outgoing: number;
  incoming: number;
}

export interface DeckGainWeights {
  weightA: number;
  weightB: number;
}

export interface BgmRemixCycleState {
  activeDeck: BgmDeckId;
  turnIndex: number;
  phase: BgmRemixPhase;
  elapsedInPhaseMs: number;
  fromDeck: BgmDeckId;
  toDeck: BgmDeckId;
  deckAResumeSec: number;
  deckBResumeSec: number;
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

export function getOppositeDeck(deck: BgmDeckId): BgmDeckId {
  return deck === 'A' ? 'B' : 'A';
}

export function getDeckCueSec(deck: BgmDeckId): number {
  return deck === 'B' ? DECK_B_CUE_SEC : DECK_A_CUE_SEC;
}

/**
 * Returns the hold duration (in ms) before crossfading to the other deck:
 *  - Turn 0 (first Deck A turn): 10,000 ms (10s)
 *  - Subsequent Deck A turns: 12,000 ms (12s)
 *  - Deck B turns: 13,000 ms (13s)
 */
export function getTurnDurationMs(deck: BgmDeckId, turnIndex: number): number {
  if (deck === 'A') {
    return turnIndex === 0 ? DECK_A_FIRST_TURN_MS : DECK_A_TURN_MS;
  }
  return DECK_B_TURN_MS;
}

/**
 * Equal-power (constant-power) crossfade curve:
 * outgoing = cos(t * pi/2), incoming = sin(t * pi/2)
 * Guarantees outgoing^2 + incoming^2 === 1 across the entire 2.5s blend.
 */
export function computeEqualPowerCrossfade(progress01: number): EqualPowerWeights {
  const t = Number.isFinite(progress01) ? Math.max(0, Math.min(1, progress01)) : 0;
  const angle = t * Math.PI * 0.5;
  return {
    outgoing: Math.cos(angle),
    incoming: Math.sin(angle),
  };
}

/**
 * Resolves the safe resume/loop timestamp for a deck:
 *  - Deck B always enforces >= 25.0s and loops back to 25.0s within 3s of its end.
 *  - Deck A loops back to 0.0s within 3s of its end.
 *  - Otherwise continues seamlessly from its exact paused timestamp.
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
 * Returns true when an actively playing deck has reached within 3s of the end of its file
 * and should loop smoothly back to its cue point (0:00 for Deck A, 0:25 for Deck B).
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

export function createInitialRemixState(): BgmRemixCycleState {
  return {
    activeDeck: 'A',
    turnIndex: 0,
    phase: 'playing',
    elapsedInPhaseMs: 0,
    fromDeck: 'A',
    toDeck: 'B',
    deckAResumeSec: DECK_A_CUE_SEC,
    deckBResumeSec: DECK_B_CUE_SEC,
  };
}

export function computeDeckWeights(state: BgmRemixCycleState): DeckGainWeights {
  if (state.phase === 'playing') {
    return state.activeDeck === 'A'
      ? { weightA: 1, weightB: 0 }
      : { weightA: 0, weightB: 1 };
  }

  const progress = Math.max(0, Math.min(1, state.elapsedInPhaseMs / CROSSFADE_DURATION_MS));
  const { outgoing, incoming } = computeEqualPowerCrossfade(progress);
  return state.fromDeck === 'A'
    ? { weightA: outgoing, weightB: incoming }
    : { weightA: incoming, weightB: outgoing };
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
    const toDeck = getOppositeDeck(fromDeck);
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
    toDeck: getOppositeDeck(activeDeck),
  };
  return {
    state: nextState,
    event: { type: 'finish_crossfade', outgoingDeck, activeDeck },
    weights: computeDeckWeights(nextState),
  };
}

/**
 * Builds the steady Classic Mode state (Deck A Milky on loop, Deck B paused).
 * Preserves each deck's resume position (keeping Deck B >= 25.0s).
 */
export function createClassicModeState(prev?: BgmRemixCycleState): BgmRemixCycleState {
  return {
    activeDeck: 'A',
    turnIndex: 0,
    phase: 'playing',
    elapsedInPhaseMs: 0,
    fromDeck: 'A',
    toDeck: 'B',
    deckAResumeSec: prev && Number.isFinite(prev.deckAResumeSec) ? Math.max(DECK_A_CUE_SEC, prev.deckAResumeSec) : DECK_A_CUE_SEC,
    deckBResumeSec: prev && Number.isFinite(prev.deckBResumeSec) ? Math.max(DECK_B_CUE_SEC, prev.deckBResumeSec) : DECK_B_CUE_SEC,
  };
}

/**
 * Builds the entry state when switching from Classic -> Remix:
 *  - If audio is already playing (`immediatelyCrossfadeToB = true`), immediately starts a smooth
 *    2.5s equal-power crossfade from Deck A into Deck B (at 0:25) so the remix begins right away.
 *  - If muted/paused (`immediatelyCrossfadeToB = false`), queues Turn 1 cleanly (10s A -> 13s B).
 */
export function createRemixModeEntryState(
  prev: BgmRemixCycleState,
  immediatelyCrossfadeToB: boolean,
): BgmRemixCycleState {
  const base = createClassicModeState(prev);
  if (!immediatelyCrossfadeToB) {
    return base;
  }
  return {
    ...base,
    activeDeck: 'A',
    turnIndex: 0,
    phase: 'crossfading',
    elapsedInPhaseMs: 0,
    fromDeck: 'A',
    toDeck: 'B',
  };
}

/**
 * Smoothly blends live deck weights from Remix back to Classic ({ weightA: 1, weightB: 0 })
 * over ~1s using an equal-power curve so Deck B fades out cleanly while Deck A swells to full gain.
 */
export function interpolateClassicReturnWeights(
  startWeights: DeckGainWeights,
  progress01: number,
): DeckGainWeights {
  const t = Number.isFinite(progress01) ? Math.max(0, Math.min(1, progress01)) : 1;
  const startA = Number.isFinite(startWeights.weightA) ? Math.max(0, Math.min(1, startWeights.weightA)) : 1;
  const startB = Number.isFinite(startWeights.weightB) ? Math.max(0, Math.min(1, startWeights.weightB)) : 0;

  if (startB <= 0.001 && startA >= 0.999) {
    return { weightA: 1, weightB: 0 };
  }

  const { outgoing, incoming } = computeEqualPowerCrossfade(t);
  return {
    weightA: startA + (1 - startA) * incoming,
    weightB: startB * outgoing,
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
 * Classic mode NEVER runs an alternating timer.
 */
export function shouldRunRemixTimer(input: RemixTimerGuardInput): boolean {
  return (
    input.mode === 'remix' &&
    input.isPlaying &&
    !input.userPaused &&
    !input.hasVoiceActivity &&
    !input.isDocumentHidden
  );
}

