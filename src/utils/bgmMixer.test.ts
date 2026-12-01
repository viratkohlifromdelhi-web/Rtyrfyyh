import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BGM_MODE_META,
  BGM_MODE_ORDER,
  CROSSFADE_DURATION_MS,
  DECK_A_CUE_SEC,
  DECK_A_FIRST_TURN_MS,
  DECK_A_TURN_MS,
  DECK_B_CUE_SEC,
  DECK_B_TURN_MS,
  DECK_C_CUE_SEC,
  DECK_C_TURN_MS,
  DEFAULT_BGM_MODE,
  MODE_SWITCH_FADE_MS,
  REMIX_MAX_GAIN,
  SCRAPBOOK_BE_MY_BABY_CUE_SEC,
  SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS,
  SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS,
  TRACK_2_URL,
  TRACK_3_URL,
  advanceRemixCycle,
  buildTrack2Src,
  buildTrack3Src,
  clampRemixMasterGain,
  computeDeckWeights,
  computeEqualPowerCrossfade,
  computeScrapbookHandoffGains,
  computeScrapbookSyncedTimeSec,
  createBeMyBabyModeState,
  createClassicModeState,
  createInitialRemixState,
  createSettledStateForMode,
  getNextBgmMode,
  getRemainingPhaseMs,
  getTurnDurationMs,
  interpolateModeTransitionWeights,
  isRemixBgmMode,
  resolveDeckResumePosition,
  resolveModeSwitchTargetDeck,
  shouldLoopDeckAtPosition,
  shouldRunRemixTimer,
} from './bgmMixer';

test('Track 2 (She & Him) and Track 3 (The Ronettes) URLs encode safely with encodeURI and base path support', () => {
  assert.equal(
    TRACK_2_URL,
    '/She%20&%20Him%20-%20I%20Thought%20I%20Saw%20Your%20Face%20Today%20(1).mp3',
  );
  assert.equal(buildTrack2Src('/'), TRACK_2_URL);
  assert.equal(
    buildTrack2Src('/morgan'),
    '/morgan/She%20&%20Him%20-%20I%20Thought%20I%20Saw%20Your%20Face%20Today%20(1).mp3',
  );

  assert.equal(TRACK_3_URL, '/The%20Ronettes%20-%20Be%20My%20Baby.mp3');
  assert.equal(buildTrack3Src('/'), TRACK_3_URL);
  assert.equal(buildTrack3Src('/morgan'), '/morgan/The%20Ronettes%20-%20Be%20My%20Baby.mp3');
});

test('4-mode BGM cycle follows Classic (default) -> Be My Baby -> Mix 1 -> Mix 2 -> Classic with zero dashes', () => {
  assert.equal(DEFAULT_BGM_MODE, 'classic');
  assert.deepEqual(BGM_MODE_ORDER, ['classic', 'be_my_baby', 'mix1', 'mix2']);

  assert.equal(getNextBgmMode('classic'), 'be_my_baby');
  assert.equal(getNextBgmMode('be_my_baby'), 'mix1');
  assert.equal(getNextBgmMode('mix1'), 'mix2');
  assert.equal(getNextBgmMode('mix2'), 'classic');

  assert.equal(BGM_MODE_META.classic.label, 'Classic');
  assert.equal(BGM_MODE_META.be_my_baby.label, 'Be My Baby');
  assert.equal(BGM_MODE_META.mix1.label, 'Mix 1 ✨');
  assert.equal(BGM_MODE_META.mix2.label, 'Mix 2 ✨');

  const dashPattern = /[-–—]/;
  for (const mode of BGM_MODE_ORDER) {
    const meta = BGM_MODE_META[mode];
    assert.equal(dashPattern.test(meta.label), false, `${mode}.label contains a dash`);
    assert.equal(dashPattern.test(meta.compactLabel), false, `${mode}.compactLabel contains a dash`);
    assert.equal(dashPattern.test(meta.ariaLabel), false, `${mode}.ariaLabel contains a dash`);
    assert.equal(dashPattern.test(meta.title), false, `${mode}.title contains a dash`);
  }
});

test('turn durations stay within 10-15s sweet spot across Decks A, B, and C', () => {
  assert.equal(DECK_A_FIRST_TURN_MS, 10_000);
  assert.equal(DECK_A_TURN_MS, 12_000);
  assert.equal(DECK_B_TURN_MS, 13_000);
  assert.equal(DECK_C_TURN_MS, 13_000);
  assert.equal(CROSSFADE_DURATION_MS, 2_500);
  assert.equal(MODE_SWITCH_FADE_MS, 1_000);

  assert.equal(getTurnDurationMs('A', 0), 10_000);
  assert.equal(getTurnDurationMs('B', 1), 13_000);
  assert.equal(getTurnDurationMs('C', 1), 13_000);
  assert.equal(getTurnDurationMs('A', 2), 12_000);
});

test('computeEqualPowerCrossfade preserves constant total power (outgoing^2 + incoming^2 === 1)', () => {
  for (const t of [0, 0.1, 0.25, 0.5, 0.75, 0.99, 1]) {
    const w = computeEqualPowerCrossfade(t);
    assert.ok(Math.abs(w.outgoing ** 2 + w.incoming ** 2 - 1) < 1e-6);
  }
});

test('Stage 3.5 Scrapbook Be My Baby cues strictly at 67.0s (1:07) and crossfades cleanly into Stage 4', () => {
  assert.equal(SCRAPBOOK_BE_MY_BABY_CUE_SEC, 67);
  assert.ok(
    SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS >= 2_500 &&
      SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS <= 3_000,
  );
  assert.equal(SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS, 1_200);

  assert.equal(computeScrapbookSyncedTimeSec(0, 160), 67);
  assert.equal(computeScrapbookSyncedTimeSec(4_500, 160), 71.5);
  assert.equal(computeScrapbookSyncedTimeSec(14_800, 160), 81.8);

  const start = computeScrapbookHandoffGains(0.55, 0.225, 0);
  assert.ok(Math.abs(start.gainC - 0.55) < 1e-6);
  assert.ok(Math.abs(start.gainA - 0) < 1e-6);

  const mid = computeScrapbookHandoffGains(0.55, 0.225, 0.5);
  assert.ok(Math.abs(mid.gainC - 0.55 * Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(mid.gainA - 0.225 * Math.SQRT1_2) < 1e-6);

  const end = computeScrapbookHandoffGains(0.55, 0.225, 1);
  assert.ok(Math.abs(end.gainC - 0) < 1e-6);
  assert.ok(Math.abs(end.gainA - 0.225) < 1e-6);
});

test('Deck cue & loop positions: Deck A (0:00), Deck B (0:25), Deck C (0:00 in Stage 4)', () => {
  assert.equal(DECK_A_CUE_SEC, 0);
  assert.equal(DECK_B_CUE_SEC, 25);
  assert.equal(DECK_C_CUE_SEC, 0);

  assert.equal(resolveDeckResumePosition('B', 0, 170), 25);
  assert.equal(resolveDeckResumePosition('B', 14.2, 170), 25);
  assert.equal(resolveDeckResumePosition('B', 38.4, 170), 38.4);
  assert.equal(resolveDeckResumePosition('B', 167.2, 170), 25);

  assert.equal(resolveDeckResumePosition('C', 0, 160), 0);
  assert.equal(resolveDeckResumePosition('C', 42.6, 160), 42.6);
  assert.equal(shouldLoopDeckAtPosition('C', 157.1, 160), true);
  assert.equal(resolveDeckResumePosition('C', 157.5, 160), 0);
});

test('Mix 1 alternates Deck A <-> Deck B while keeping Deck C strictly at 0', () => {
  let state = createInitialRemixState('B');
  assert.deepEqual(computeDeckWeights(state), { weightA: 1, weightB: 0, weightC: 0 });

  let step = advanceRemixCycle(state, 10_000);
  state = step.state;
  assert.deepEqual(step.event, { type: 'start_crossfade', fromDeck: 'A', toDeck: 'B' });

  step = advanceRemixCycle(state, 1_250);
  state = step.state;
  assert.ok(Math.abs(step.weights.weightA - Math.SQRT1_2) < 1e-6);
  assert.ok(Math.abs(step.weights.weightB - Math.SQRT1_2) < 1e-6);
  assert.equal(step.weights.weightC, 0);

  step = advanceRemixCycle(state, 1_250);
  state = step.state;
  assert.deepEqual(step.event, { type: 'finish_crossfade', outgoingDeck: 'A', activeDeck: 'B' });
  assert.deepEqual(step.weights, { weightA: 0, weightB: 1, weightC: 0 });
  assert.equal(getRemainingPhaseMs(state), DECK_B_TURN_MS);
});

test('Mix 2 alternates Deck A <-> Deck C while keeping Deck B strictly at 0', () => {
  let state = createInitialRemixState('C');
  assert.deepEqual(computeDeckWeights(state), { weightA: 1, weightB: 0, weightC: 0 });

  let step = advanceRemixCycle(state, 10_000);
  state = step.state;
  assert.deepEqual(step.event, { type: 'start_crossfade', fromDeck: 'A', toDeck: 'C' });

  step = advanceRemixCycle(state, 1_250);
  state = step.state;
  assert.ok(Math.abs(step.weights.weightA - Math.SQRT1_2) < 1e-6);
  assert.equal(step.weights.weightB, 0);
  assert.ok(Math.abs(step.weights.weightC - Math.SQRT1_2) < 1e-6);

  step = advanceRemixCycle(state, 1_250);
  state = step.state;
  assert.deepEqual(step.event, { type: 'finish_crossfade', outgoingDeck: 'A', activeDeck: 'C' });
  assert.deepEqual(step.weights, { weightA: 0, weightB: 0, weightC: 1 });
  assert.equal(getRemainingPhaseMs(state), DECK_C_TURN_MS);

  step = advanceRemixCycle(state, 13_000);
  state = step.state;
  assert.deepEqual(step.event, { type: 'start_crossfade', fromDeck: 'C', toDeck: 'A' });

  step = advanceRemixCycle(state, 2_500);
  state = step.state;
  assert.deepEqual(step.event, { type: 'finish_crossfade', outgoingDeck: 'C', activeDeck: 'A' });
  assert.equal(state.activeDeck, 'A');
  assert.equal(getRemainingPhaseMs(state), DECK_A_TURN_MS);
});

test('Only Mix 1 and Mix 2 run the alternating timer; Classic, Be My Baby, mute, voice, and hidden tab freeze it', () => {
  assert.equal(isRemixBgmMode('classic'), false);
  assert.equal(isRemixBgmMode('be_my_baby'), false);
  assert.equal(isRemixBgmMode('mix1'), true);
  assert.equal(isRemixBgmMode('mix2'), true);

  for (const mode of ['classic', 'be_my_baby'] as const) {
    assert.equal(
      shouldRunRemixTimer({
        mode,
        isPlaying: true,
        userPaused: false,
        hasVoiceActivity: false,
        isDocumentHidden: false,
      }),
      false,
    );
  }

  for (const mode of ['mix1', 'mix2'] as const) {
    assert.equal(
      shouldRunRemixTimer({
        mode,
        isPlaying: true,
        userPaused: false,
        hasVoiceActivity: false,
        isDocumentHidden: false,
      }),
      true,
    );
    assert.equal(
      shouldRunRemixTimer({
        mode,
        isPlaying: true,
        userPaused: true,
        hasVoiceActivity: false,
        isDocumentHidden: false,
      }),
      false,
    );
    assert.equal(
      shouldRunRemixTimer({
        mode,
        isPlaying: true,
        userPaused: false,
        hasVoiceActivity: true,
        isDocumentHidden: false,
      }),
      false,
    );
    assert.equal(
      shouldRunRemixTimer({
        mode,
        isPlaying: true,
        userPaused: false,
        hasVoiceActivity: false,
        isDocumentHidden: true,
      }),
      false,
    );
  }
});

test('3-deck smooth mode switch targets and equal-power weight interpolation avoid overlaps', () => {
  assert.equal(resolveModeSwitchTargetDeck('be_my_baby', { weightA: 1, weightB: 0, weightC: 0 }), 'C');
  assert.equal(resolveModeSwitchTargetDeck('mix1', { weightA: 0, weightB: 0, weightC: 1 }), 'B');
  assert.equal(resolveModeSwitchTargetDeck('mix2', { weightA: 0, weightB: 1, weightC: 0 }), 'A');
  assert.equal(resolveModeSwitchTargetDeck('mix2', { weightA: 1, weightB: 0, weightC: 0 }), 'C');
  assert.equal(resolveModeSwitchTargetDeck('classic', { weightA: 0, weightB: 0, weightC: 1 }), 'A');

  // Blending from a mid-crossfade {A: 0.7, B: 0.7, C: 0} cleanly to Deck C
  const mid = interpolateModeTransitionWeights({ weightA: 0.7, weightB: 0.7, weightC: 0 }, 'C', 0.5);
  assert.ok(mid.weightA < 0.7 && mid.weightA > 0);
  assert.ok(mid.weightB < 0.7 && mid.weightB > 0);
  assert.ok(Math.abs(mid.weightC - Math.SQRT1_2) < 1e-6);

  const done = interpolateModeTransitionWeights({ weightA: 0.7, weightB: 0.7, weightC: 0 }, 'C', 1);
  assert.deepEqual(done, { weightA: 0, weightB: 0, weightC: 1 });

  // Settled state preserves resume timestamps across modes
  const prev = {
    ...createClassicModeState(),
    deckAResumeSec: 18.4,
    deckBResumeSec: 34.2,
    deckCResumeSec: 22.1,
  };
  const beMyBaby = createBeMyBabyModeState(prev);
  assert.equal(beMyBaby.activeDeck, 'C');
  assert.equal(beMyBaby.deckBResumeSec, 34.2);
  assert.equal(beMyBaby.deckCResumeSec, 22.1);

  const mix2Settled = createSettledStateForMode('mix2', 'C', prev);
  assert.equal(mix2Settled.activeDeck, 'C');
  assert.equal(mix2Settled.partnerDeck, 'C');
  assert.equal(mix2Settled.toDeck, 'A');
});

test('clampRemixMasterGain enforces warm balanced ceiling within 0.38-0.45 range', () => {
  assert.ok(REMIX_MAX_GAIN >= 0.38 && REMIX_MAX_GAIN <= 0.45);
  assert.equal(clampRemixMasterGain(0.225), 0.225);
  assert.equal(clampRemixMasterGain(0.85), REMIX_MAX_GAIN);
  assert.equal(clampRemixMasterGain(-0.2), 0);
});
