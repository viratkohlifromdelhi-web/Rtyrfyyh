import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CROSSFADE_DURATION_MS,
  DECK_A_CUE_SEC,
  DECK_A_FIRST_TURN_MS,
  DECK_A_TURN_MS,
  DECK_B_CUE_SEC,
  DECK_B_TURN_MS,
  DEFAULT_BGM_MODE,
  REMIX_MAX_GAIN,
  REMIX_TO_CLASSIC_FADE_MS,
  TRACK_2_URL,
  advanceRemixCycle,
  buildTrack2Src,
  clampRemixMasterGain,
  computeDeckWeights,
  computeEqualPowerCrossfade,
  createClassicModeState,
  createInitialRemixState,
  createRemixModeEntryState,
  getRemainingPhaseMs,
  getTurnDurationMs,
  interpolateClassicReturnWeights,
  resolveDeckResumePosition,
  shouldLoopDeckAtPosition,
  shouldRunRemixTimer,
} from './bgmMixer';

test('TRACK_2_URL encodes She & Him filename cleanly with encodeURI and base path support', () => {
  assert.equal(
    TRACK_2_URL,
    '/She%20&%20Him%20-%20I%20Thought%20I%20Saw%20Your%20Face%20Today%20(1).mp3',
  );
  assert.equal(buildTrack2Src('/'), TRACK_2_URL);
  assert.equal(
    buildTrack2Src('/morgan'),
    '/morgan/She%20&%20Him%20-%20I%20Thought%20I%20Saw%20Your%20Face%20Today%20(1).mp3',
  );
});

test('turn durations follow Turn 1 (10s Deck A) -> Deck B (13s) -> Deck A (12s) -> Deck B (13s)', () => {
  assert.equal(DECK_A_FIRST_TURN_MS, 10_000);
  assert.equal(DECK_A_TURN_MS, 12_000);
  assert.equal(DECK_B_TURN_MS, 13_000);
  assert.equal(CROSSFADE_DURATION_MS, 2_500);

  assert.equal(getTurnDurationMs('A', 0), 10_000);
  assert.equal(getTurnDurationMs('B', 1), 13_000);
  assert.equal(getTurnDurationMs('A', 2), 12_000);
  assert.equal(getTurnDurationMs('B', 3), 13_000);
});

test('computeEqualPowerCrossfade preserves constant total power (outgoing^2 + incoming^2 === 1)', () => {
  const start = computeEqualPowerCrossfade(0);
  assert.ok(Math.abs(start.outgoing - 1) < 1e-6);
  assert.ok(Math.abs(start.incoming - 0) < 1e-6);

  const mid = computeEqualPowerCrossfade(0.5);
  assert.ok(Math.abs(mid.outgoing - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(mid.incoming - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(mid.outgoing ** 2 + mid.incoming ** 2 - 1) < 1e-6);

  const end = computeEqualPowerCrossfade(1);
  assert.ok(Math.abs(end.outgoing - 0) < 1e-6);
  assert.ok(Math.abs(end.incoming - 1) < 1e-6);

  for (const t of [0.1, 0.25, 0.37, 0.63, 0.85, 0.99]) {
    const w = computeEqualPowerCrossfade(t);
    assert.ok(Math.abs(w.outgoing ** 2 + w.incoming ** 2 - 1) < 1e-6);
  }
});

test('Deck B strictly cues to 25.0s, resumes from paused timestamp, and loops to 25.0s within 3s of end', () => {
  assert.equal(DECK_A_CUE_SEC, 0);
  assert.equal(DECK_B_CUE_SEC, 25);

  // Initial / under-cue values snap cleanly to 25.0s for Deck B
  assert.equal(resolveDeckResumePosition('B', 0, 170), 25);
  assert.equal(resolveDeckResumePosition('B', 14.2, 170), 25);
  assert.equal(resolveDeckResumePosition('B', Number.NaN, 170), 25);

  // Mid-song resume preserves exact timestamp
  assert.equal(resolveDeckResumePosition('B', 38.4, 170), 38.4);
  assert.equal(resolveDeckResumePosition('A', 12.5, 210), 12.5);

  // Within 3s of end resets Deck B to 25.0s and Deck A to 0.0s
  assert.equal(shouldLoopDeckAtPosition('B', 166.9, 170), false);
  assert.equal(shouldLoopDeckAtPosition('B', 167.0, 170), true);
  assert.equal(resolveDeckResumePosition('B', 167.2, 170), 25);

  assert.equal(shouldLoopDeckAtPosition('A', 206.5, 210), false);
  assert.equal(shouldLoopDeckAtPosition('A', 207.1, 210), true);
  assert.equal(resolveDeckResumePosition('A', 207.5, 210), 0);
});

test('advanceRemixCycle alternates Turn 1 (10s A) -> 2.5s crossfade -> 13s B -> 2.5s crossfade -> 12s A seamlessly', () => {
  let state = createInitialRemixState();
  assert.equal(state.activeDeck, 'A');
  assert.equal(state.deckBResumeSec, 25);
  assert.deepEqual(computeDeckWeights(state), { weightA: 1, weightB: 0 });

  // Advance 6s into Turn 1 (still playing Deck A, 4s left)
  let step = advanceRemixCycle(state, 6_000);
  state = step.state;
  assert.equal(step.event.type, 'none');
  assert.equal(state.phase, 'playing');
  assert.equal(getRemainingPhaseMs(state), 4_000);

  // Advance remaining 4s -> triggers crossfade A -> B
  step = advanceRemixCycle(state, 4_000);
  state = step.state;
  assert.deepEqual(step.event, { type: 'start_crossfade', fromDeck: 'A', toDeck: 'B' });
  assert.equal(state.phase, 'crossfading');

  // Halfway through 2.5s crossfade -> equal power on both decks
  step = advanceRemixCycle(state, 1_250);
  state = step.state;
  assert.equal(step.event.type, 'none');
  assert.ok(Math.abs(step.weights.weightA - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(step.weights.weightB - Math.SQRT1_2) < 1e-6);

  // Finish crossfade -> Deck B is now active (Turn 1 -> 13s)
  step = advanceRemixCycle(state, 1_250);
  state = step.state;
  assert.deepEqual(step.event, { type: 'finish_crossfade', outgoingDeck: 'A', activeDeck: 'B' });
  assert.equal(state.phase, 'playing');
  assert.equal(state.activeDeck, 'B');
  assert.equal(getRemainingPhaseMs(state), 13_000);
  assert.deepEqual(step.weights, { weightA: 0, weightB: 1 });

  // Advance 13s on Deck B -> triggers crossfade B -> A
  step = advanceRemixCycle(state, 13_000);
  state = step.state;
  assert.deepEqual(step.event, { type: 'start_crossfade', fromDeck: 'B', toDeck: 'A' });

  // Complete 2.5s crossfade back to Deck A -> Turn 2 lasts 12s
  step = advanceRemixCycle(state, 2_500);
  state = step.state;
  assert.deepEqual(step.event, { type: 'finish_crossfade', outgoingDeck: 'B', activeDeck: 'A' });
  assert.equal(state.activeDeck, 'A');
  assert.equal(state.turnIndex, 2);
  assert.equal(getRemainingPhaseMs(state), 12_000);
});

test('clampRemixMasterGain enforces warm balanced ceiling within 0.38-0.45 range', () => {
  assert.ok(REMIX_MAX_GAIN >= 0.38 && REMIX_MAX_GAIN <= 0.45);
  assert.equal(clampRemixMasterGain(0.225), 0.225);
  assert.equal(clampRemixMasterGain(0.85), REMIX_MAX_GAIN);
  assert.equal(clampRemixMasterGain(-0.2), 0);
});

test('Classic mode is default and never runs the alternating remix timer', () => {
  assert.equal(DEFAULT_BGM_MODE, 'classic');
  assert.equal(REMIX_TO_CLASSIC_FADE_MS, 1_000);

  assert.equal(
    shouldRunRemixTimer({
      mode: 'classic',
      isPlaying: true,
      userPaused: false,
      hasVoiceActivity: false,
      isDocumentHidden: false,
    }),
    false,
  );

  assert.equal(
    shouldRunRemixTimer({
      mode: 'remix',
      isPlaying: true,
      userPaused: false,
      hasVoiceActivity: false,
      isDocumentHidden: false,
    }),
    true,
  );

  assert.equal(
    shouldRunRemixTimer({
      mode: 'remix',
      isPlaying: true,
      userPaused: true,
      hasVoiceActivity: false,
      isDocumentHidden: false,
    }),
    false,
  );

  assert.equal(
    shouldRunRemixTimer({
      mode: 'remix',
      isPlaying: true,
      userPaused: false,
      hasVoiceActivity: true,
      isDocumentHidden: false,
    }),
    false,
  );

  assert.equal(
    shouldRunRemixTimer({
      mode: 'remix',
      isPlaying: true,
      userPaused: false,
      hasVoiceActivity: false,
      isDocumentHidden: true,
    }),
    false,
  );
});

test('Classic <-> Remix transition builders smoothly crossfade when playing and stay queued when muted', () => {
  const prev = {
    ...createInitialRemixState(),
    deckAResumeSec: 18.4,
    deckBResumeSec: 34.2,
  };

  // Classic -> Remix while playing immediately enters A -> B crossfade (2.5s) then settles on Deck B for 13s
  const liveRemix = createRemixModeEntryState(prev, true);
  assert.equal(liveRemix.phase, 'crossfading');
  assert.equal(liveRemix.fromDeck, 'A');
  assert.equal(liveRemix.toDeck, 'B');
  assert.equal(liveRemix.deckAResumeSec, 18.4);
  assert.equal(liveRemix.deckBResumeSec, 34.2);

  const afterFade = advanceRemixCycle(liveRemix, CROSSFADE_DURATION_MS);
  assert.equal(afterFade.state.activeDeck, 'B');
  assert.equal(afterFade.state.phase, 'playing');
  assert.equal(getRemainingPhaseMs(afterFade.state), DECK_B_TURN_MS);

  // Classic -> Remix while muted queues clean Turn 1 (10s Deck A -> 13s Deck B)
  const mutedRemix = createRemixModeEntryState(prev, false);
  assert.equal(mutedRemix.phase, 'playing');
  assert.equal(mutedRemix.activeDeck, 'A');
  assert.equal(getRemainingPhaseMs(mutedRemix), DECK_A_FIRST_TURN_MS);

  // Remix -> Classic resets cycle to Deck A playing while preserving Deck B >= 25s
  const classicState = createClassicModeState(afterFade.state);
  assert.equal(classicState.activeDeck, 'A');
  assert.equal(classicState.phase, 'playing');
  assert.equal(classicState.deckBResumeSec, 34.2);
});

test('interpolateClassicReturnWeights smoothly fades Deck B out while bringing Deck A to full gain', () => {
  // Already on Deck A -> stays at {1, 0} without any dip
  assert.deepEqual(interpolateClassicReturnWeights({ weightA: 1, weightB: 0 }, 0.5), {
    weightA: 1,
    weightB: 0,
  });

  // Switching from Deck B -> Classic smoothly blends 0->1 for A and 1->0 for B
  const start = interpolateClassicReturnWeights({ weightA: 0, weightB: 1 }, 0);
  assert.ok(Math.abs(start.weightA - 0) < 1e-6);
  assert.ok(Math.abs(start.weightB - 1) < 1e-6);

  const mid = interpolateClassicReturnWeights({ weightA: 0, weightB: 1 }, 0.5);
  assert.ok(Math.abs(mid.weightA - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(mid.weightB - Math.SQRT1_2) < 1e-6);

  const end = interpolateClassicReturnWeights({ weightA: 0, weightB: 1 }, 1);
  assert.ok(Math.abs(end.weightA - 1) < 1e-6);
  assert.ok(Math.abs(end.weightB - 0) < 1e-6);
});
