import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODINO_DOUBLE_TAP_WINDOW_MS,
  MODINO_DRAG_LINES,
  MODINO_DRAG_THRESHOLD_PX,
  MODINO_IDLE_ACTIVITIES,
  MODINO_IDLE_MAX_MS,
  MODINO_IDLE_MIN_MS,
  MODINO_LANDING_LINES,
  MODINO_TAP_CYCLE_TEMPLATES,
  MODINO_TICKLE_LINES,
  clampModinoDragOffset,
  computeDragTiltDeg,
  computeNextIdleIntervalMs,
  createModinoActionParticles,
  getNextTapReactionSpec,
  isDragThresholdExceeded,
  isRapidDoubleTap,
  pickNextIdleActivity,
  shouldTriggerScrollCheer,
} from './modinoPhysics';

test('All interactive Modino drag, landing, tap, and tickle lines have strictly zero visible dashes', () => {
  const dashRegex = /[\u2014\u2013-]/;
  const allStrings = [
    ...MODINO_DRAG_LINES,
    ...MODINO_LANDING_LINES,
    ...MODINO_TICKLE_LINES,
    ...MODINO_TAP_CYCLE_TEMPLATES.flatMap((t) => [...t.lines]),
  ];

  assert.ok(allStrings.length >= 14);
  for (const line of allStrings) {
    assert.equal(dashRegex.test(line), false, `Visible dash found in Modino line: "${line}"`);
  }
});

test('Drag threshold cleanly separates taps (<8px) from drags (>=8px)', () => {
  assert.equal(MODINO_DRAG_THRESHOLD_PX, 8);
  assert.equal(isDragThresholdExceeded(0, 0), false);
  assert.equal(isDragThresholdExceeded(5, 5), false); // ~7.07px
  assert.equal(isDragThresholdExceeded(8, 0), true);
  assert.equal(isDragThresholdExceeded(6, 6), true); // ~8.48px
});

test('Drag offset clamps cleanly inside viewport bounds on both phones and tablets', () => {
  const clamped = clampModinoDragOffset({
    dx: -200,
    dy: 200,
    dockRect: { left: 14, top: 680, width: 72, height: 72 },
    viewportW: 360,
    viewportH: 800,
    marginPx: 10,
  });
  assert.equal(clamped.x, -4); // 14 + (-4) = 10px from left
  assert.equal(clamped.y, 38); // 680 + 38 + 72 = 790 (10px from bottom)

  const clampedTopRight = clampModinoDragOffset({
    dx: 900,
    dy: -1400,
    dockRect: { left: 16, top: 1000, width: 88, height: 88 },
    viewportW: 800,
    viewportH: 1138,
    marginPx: 12,
  });
  assert.equal(clampedTopRight.x, 684); // 16 + 684 + 88 = 788 (12px from right)
  assert.equal(clampedTopRight.y, -988); // 1000 - 988 = 12px from top
});

test('Drag dangle tilt clamps smoothly within bounds', () => {
  assert.equal(computeDragTiltDeg(0), 0);
  assert.equal(computeDragTiltDeg(100), 20);
  assert.equal(computeDragTiltDeg(-100), -20);
  assert.ok(computeDragTiltDeg(10) > 0 && computeDragTiltDeg(10) < 20);
});

test('Single tap cycles Blush -> Jump -> Twirl -> Wave and rapid double tap activates Tickle Mode', () => {
  assert.equal(isRapidDoubleTap(1000, 1000 + MODINO_DOUBLE_TAP_WINDOW_MS - 10), true);
  assert.equal(isRapidDoubleTap(1000, 1000 + MODINO_DOUBLE_TAP_WINDOW_MS + 10), false);
  assert.equal(isRapidDoubleTap(null, 1000), false);

  const step0 = getNextTapReactionSpec({ tapStepIndex: 0, isDoubleTap: false });
  const step1 = getNextTapReactionSpec({ tapStepIndex: 1, isDoubleTap: false });
  const step2 = getNextTapReactionSpec({ tapStepIndex: 2, isDoubleTap: false });
  const step3 = getNextTapReactionSpec({ tapStepIndex: 3, isDoubleTap: false });
  const tickle = getNextTapReactionSpec({ tapStepIndex: 2, isDoubleTap: true });

  assert.equal(step0.action, 'blush');
  assert.equal(step0.blushLevel, 'blush');
  assert.equal(step1.action, 'jump');
  assert.equal(step1.mood, 'jump');
  assert.equal(step2.action, 'twirl');
  assert.equal(step2.pose, 'twirl');
  assert.equal(step3.action, 'wave');
  assert.equal(step3.pose, 'cheer_wave');

  assert.equal(tickle.action, 'tickle');
  assert.equal(tickle.pose, 'triple_hop');
  assert.equal(tickle.blushLevel, 'super');
});

test('Autonomous idle picker avoids immediate repeats and stays within 9s to 15s window', () => {
  for (const prev of MODINO_IDLE_ACTIVITIES) {
    const next = pickNextIdleActivity(prev, () => 0.4);
    assert.notEqual(next, prev);
  }
  assert.equal(computeNextIdleIntervalMs(() => 0), MODINO_IDLE_MIN_MS);
  assert.equal(computeNextIdleIntervalMs(() => 1), MODINO_IDLE_MAX_MS);
});

test('Scroll cheer triggers only on fast downward scroll outside cooldown and respects action particles', () => {
  assert.equal(
    shouldTriggerScrollCheer({
      deltaY: 220,
      dtMs: 100,
      nowMs: 20_000,
      lastCheerMs: 0,
      randomFn: () => 0.2,
    }),
    true,
  );
  assert.equal(
    shouldTriggerScrollCheer({
      deltaY: 20,
      dtMs: 100,
      nowMs: 20_000,
      lastCheerMs: 0,
      randomFn: () => 0.2,
    }),
    false,
  );
  assert.equal(
    shouldTriggerScrollCheer({
      deltaY: 220,
      dtMs: 100,
      nowMs: 5000,
      lastCheerMs: 1000,
      randomFn: () => 0.2,
    }),
    false,
  );

  let nextId = 1;
  const tickleParticles = createModinoActionParticles('tickle', () => nextId++, {
    reducedMotion: false,
    randomFn: () => 0.5,
  });
  assert.equal(tickleParticles.length, 7);

  const reducedParticles = createModinoActionParticles('tickle', () => nextId++, {
    reducedMotion: true,
    randomFn: () => 0.5,
  });
  assert.equal(reducedParticles.length, 1);
});
