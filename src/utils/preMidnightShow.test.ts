import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EARLY_MODINO_EYEBROW,
  EARLY_MODINO_FLASH_COPY,
  EARLY_MODINO_FLASH_DURATION_MS,
  MODINO_DEBUT_COPY,
  PHASE_B_EYEBROW,
  PREFLIGHT_HYPE_MESSAGES,
  PRE_MIDNIGHT_STORY_BEATS,
  PRE_MIDNIGHT_WINDOW_SEC,
  computePreMidnightState,
  formatPreMidnightPillClock,
  getFinaleSubtitle,
  getPreflightHypeMessage,
  parsePreviewFinaleParam,
} from './preMidnightShow';

test('computePreMidnightState enforces strict 4-minute window (11:56 PM -> 12:00 AM IST)', () => {
  assert.equal(PRE_MIDNIGHT_WINDOW_SEC, 240);

  // Above 240s: normal MidnightLockOverlay
  const above = computePreMidnightState(241);
  assert.equal(above.phase, 'normal');
  assert.equal(above.beat, null);

  // At or below 0s: unlocked immediately (STRICT POST-MIDNIGHT RULE -> Stage 2 Intro Video)
  assert.equal(computePreMidnightState(0).phase, 'unlocked');
  assert.equal(computePreMidnightState(-5).phase, 'unlocked');
  assert.equal(computePreMidnightState(-3600).phase, 'unlocked');
});

test('Phase 1 (preflight) runs from 11:56:00 to 11:57:00 (240s -> 181s)', () => {
  const start = computePreMidnightState(240);
  assert.equal(start.phase, 'preflight');
  assert.equal(start.elapsedSec, 0);
  assert.equal(start.progressPct, 0);
  assert.equal(start.modinoSubStage, null);
  assert.equal(start.beat, null);

  const mid = computePreMidnightState(210);
  assert.equal(mid.phase, 'preflight');
  assert.equal(mid.elapsedSec, 30);

  const end = computePreMidnightState(181);
  assert.equal(end.phase, 'preflight');
  assert.equal(end.elapsedSec, 59);
});

test('Phase 2 (modino_debut) transitions through entrance, playground, and farewell (180s -> 121s)', () => {
  const entrance = computePreMidnightState(180);
  assert.equal(entrance.phase, 'modino_debut');
  assert.equal(entrance.elapsedSec, 60);
  assert.equal(entrance.modinoSubStage, 'entrance');

  const entranceLate = computePreMidnightState(169);
  assert.equal(entranceLate.phase, 'modino_debut');
  assert.equal(entranceLate.modinoSubStage, 'entrance');

  const playground = computePreMidnightState(168);
  assert.equal(playground.phase, 'modino_debut');
  assert.equal(playground.modinoSubStage, 'playground');

  const midPlayground = computePreMidnightState(140);
  assert.equal(midPlayground.phase, 'modino_debut');
  assert.equal(midPlayground.modinoSubStage, 'playground');

  const farewell = computePreMidnightState(125);
  assert.equal(farewell.phase, 'modino_debut');
  assert.equal(farewell.modinoSubStage, 'farewell');

  const farewellLastSec = computePreMidnightState(121);
  assert.equal(farewellLastSec.phase, 'modino_debut');
  assert.equal(farewellLastSec.modinoSubStage, 'farewell');
});

test('Early Modino debut triggers during 11:56 when allPermissionsReady is true with dynamic 12s entrance and strict IST clock lock', () => {
  assert.equal(EARLY_MODINO_FLASH_DURATION_MS, 750);

  // Permissions completed at 11:56:22 (elapsedSec = 22, remainingSec = 218)
  const earlyStart = computePreMidnightState(218, {
    allPermissionsReady: true,
    modinoStartedAtElapsedSec: 22,
  });
  assert.equal(earlyStart.phase, 'modino_debut');
  assert.equal(earlyStart.elapsedSec, 22);
  assert.equal(earlyStart.modinoSubStage, 'entrance');

  // 11 seconds into early entrance (elapsedSec = 33, remainingSec = 207) -> still entrance (< 12s)
  const earlyEntranceEnd = computePreMidnightState(207, {
    allPermissionsReady: true,
    modinoStartedAtElapsedSec: 22,
  });
  assert.equal(earlyEntranceEnd.phase, 'modino_debut');
  assert.equal(earlyEntranceEnd.modinoSubStage, 'entrance');

  // 12 seconds after early start (elapsedSec = 34, remainingSec = 206) -> interactive playground
  const earlyPlayground = computePreMidnightState(206, {
    allPermissionsReady: true,
    modinoStartedAtElapsedSec: 22,
  });
  assert.equal(earlyPlayground.phase, 'modino_debut');
  assert.equal(earlyPlayground.modinoSubStage, 'playground');

  // Bonus playground continues past 11:57:00 all the way until 11:57:55 (remainingSec = 126 -> playground)
  const bonusPlaygroundLate = computePreMidnightState(126, {
    allPermissionsReady: true,
    modinoStartedAtElapsedSec: 22,
  });
  assert.equal(bonusPlaygroundLate.phase, 'modino_debut');
  assert.equal(bonusPlaygroundLate.modinoSubStage, 'playground');

  // Farewell remains strictly locked to 11:57:55 (remainingSec = 125)
  const lockedFarewell = computePreMidnightState(125, {
    allPermissionsReady: true,
    modinoStartedAtElapsedSec: 22,
  });
  assert.equal(lockedFarewell.phase, 'modino_debut');
  assert.equal(lockedFarewell.modinoSubStage, 'farewell');

  // Phase 3 (11:58:00) and Phase 4 (11:59:30) stay strictly locked to IST remainingSec
  const lockedStory = computePreMidnightState(120, {
    allPermissionsReady: true,
    modinoStartedAtElapsedSec: 22,
  });
  assert.equal(lockedStory.phase, 'story');
  assert.equal(lockedStory.beatIndex, 0);

  const lockedFinale = computePreMidnightState(30, {
    allPermissionsReady: true,
    modinoStartedAtElapsedSec: 22,
  });
  assert.equal(lockedFinale.phase, 'finale30');
  assert.equal(lockedFinale.displayCountdownDigit, 30);
});

test('Incomplete permissions wait cleanly on Phase 1 until 11:57:00 then auto-advance to Modino entrance', () => {
  const stillWaiting = computePreMidnightState(181, {
    allPermissionsReady: false,
    modinoStartedAtElapsedSec: null,
  });
  assert.equal(stillWaiting.phase, 'preflight');
  assert.equal(stillWaiting.modinoSubStage, null);

  const autoAdvance = computePreMidnightState(180, {
    allPermissionsReady: false,
    modinoStartedAtElapsedSec: null,
  });
  assert.equal(autoAdvance.phase, 'modino_debut');
  assert.equal(autoAdvance.modinoSubStage, 'entrance');

  const standardPlayground = computePreMidnightState(168, {
    allPermissionsReady: false,
    modinoStartedAtElapsedSec: null,
  });
  assert.equal(standardPlayground.phase, 'modino_debut');
  assert.equal(standardPlayground.modinoSubStage, 'playground');
});

test('Phase 3 (story) preserves all 6 Morgan beats identically between 120s and 31s', () => {
  const beat0 = computePreMidnightState(120);
  assert.equal(beat0.phase, 'story');
  assert.equal(beat0.beatIndex, 0);
  assert.equal(beat0.beat?.id, 'quiet-invitation');

  const beat1 = computePreMidnightState(100); // storyElapsed = 20s
  assert.equal(beat1.phase, 'story');
  assert.equal(beat1.beatIndex, 1);
  assert.equal(beat1.beat?.id, 'meet-morgan');

  const beat3 = computePreMidnightState(62); // storyElapsed = 58s
  assert.equal(beat3.phase, 'story');
  assert.equal(beat3.beatIndex, 3);
  assert.equal(beat3.beat?.id, 'crafted-with-care');

  const beat5 = computePreMidnightState(31); // storyElapsed = 89s
  assert.equal(beat5.phase, 'story');
  assert.equal(beat5.beatIndex, 5);
  assert.equal(beat5.beat?.id, 'curtain-rises');
});

test('Phase 4 (finale30) handles final 30s, final 10s, and final 5s accurately', () => {
  const s30 = computePreMidnightState(30);
  assert.equal(s30.phase, 'finale30');
  assert.equal(s30.displayCountdownDigit, 30);
  assert.equal(s30.isFinalTenSeconds, false);
  assert.equal(s30.isFinalFiveSeconds, false);

  const s10 = computePreMidnightState(10);
  assert.equal(s10.phase, 'finale30');
  assert.equal(s10.displayCountdownDigit, 10);
  assert.equal(s10.isFinalTenSeconds, true);
  assert.equal(s10.isFinalFiveSeconds, false);

  const s3 = computePreMidnightState(2.4);
  assert.equal(s3.phase, 'finale30');
  assert.equal(s3.displayCountdownDigit, 3);
  assert.equal(s3.isFinalTenSeconds, true);
  assert.equal(s3.isFinalFiveSeconds, true);
});

test('formatPreMidnightPillClock and getPreflightHypeMessage produce clean output', () => {
  assert.equal(formatPreMidnightPillClock(240), '04:00');
  assert.equal(formatPreMidnightPillClock(222), '03:42');
  assert.equal(formatPreMidnightPillClock(65), '01:05');
  assert.equal(formatPreMidnightPillClock(9.1), '00:10');
  assert.equal(formatPreMidnightPillClock(0), '00:00');

  assert.equal(getPreflightHypeMessage(0, 0), PREFLIGHT_HYPE_MESSAGES[0]);
  assert.equal(
    getPreflightHypeMessage(100, 15),
    PREFLIGHT_HYPE_MESSAGES[PREFLIGHT_HYPE_MESSAGES.length - 1],
  );
});

test('parsePreviewFinaleParam supports all 4 phases and ignores invalid params', () => {
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=1'), { startRemainingSec: 240 });
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=240'), { startRemainingSec: 240 });
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=full'), { startRemainingSec: 240 });
  assert.deepEqual(parsePreviewFinaleParam('?preview_pad=1&preview_finale=180'), {
    startRemainingSec: 180,
  });
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=modino'), { startRemainingSec: 180 });
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=120'), { startRemainingSec: 120 });
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=story'), { startRemainingSec: 120 });
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=30'), { startRemainingSec: 30 });
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=finale'), { startRemainingSec: 30 });
  assert.equal(parsePreviewFinaleParam('?other=1'), null);
  assert.equal(parsePreviewFinaleParam(''), null);
});

test('all user-facing Pre-Midnight copy obeys strict zero-dash rule', () => {
  const dashPattern = /[-–—]/;

  for (const msg of PREFLIGHT_HYPE_MESSAGES) {
    assert.equal(dashPattern.test(msg), false, `Found dash in preflight hype: ${msg}`);
  }

  const modinoStrings: string[] = [
    EARLY_MODINO_FLASH_COPY,
    EARLY_MODINO_EYEBROW,
    MODINO_DEBUT_COPY.eyebrow,
    MODINO_DEBUT_COPY.title,
    MODINO_DEBUT_COPY.introLine,
    MODINO_DEBUT_COPY.promptStrip,
    MODINO_DEBUT_COPY.farewellBubble,
    ...MODINO_DEBUT_COPY.tapLines,
    ...MODINO_DEBUT_COPY.doubleTapLines,
    ...MODINO_DEBUT_COPY.dragLines,
    ...MODINO_DEBUT_COPY.snapBackLines,
  ];
  for (const s of modinoStrings) {
    assert.equal(dashPattern.test(s), false, `Found dash in Modino debut copy: ${s}`);
  }

  for (const beat of PRE_MIDNIGHT_STORY_BEATS) {
    assert.equal(dashPattern.test(beat.eyebrow), false, `Found dash in eyebrow: ${beat.eyebrow}`);
    assert.equal(dashPattern.test(beat.headline), false, `Found dash in headline: ${beat.headline}`);
    assert.equal(dashPattern.test(beat.body), false, `Found dash in body: ${beat.body}`);
  }
  assert.equal(dashPattern.test(PHASE_B_EYEBROW), false);

  for (const sec of [30, 20, 15, 10, 5, 1]) {
    const sub = getFinaleSubtitle(sec);
    assert.equal(dashPattern.test(sub), false, `Found dash in subtitle: ${sub}`);
  }
});
