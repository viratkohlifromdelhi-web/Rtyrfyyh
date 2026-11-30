import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODINO_30_LINES,
  MODINO_CATCH_STARS_COUNT,
  MODINO_CLOSET_META,
  MODINO_CLOSET_ORDER,
  MODINO_FLING_SPEED_THRESHOLD,
  MODINO_MINI_MENU_LABELS,
  MODINO_PINCH_SCALE_THRESHOLD,
  MODINO_SNACKS,
  addModinoXp,
  computeClampedEyeOffset,
  computePinchRatio,
  computePointerVelocity,
  createCatchStars,
  createCrownUnlockParticles,
  createHugWaveParticles,
  createSnackCrumbParticles,
  cycleModinoCloset,
  detectEarTugZone,
  detectHeadPatZone,
  isHorizontalHeadRub,
  isMidnightPajamaHourIST,
  isShakeSpike,
  readModinoCloset,
  readModinoCrownUnlocked,
  readModinoXp,
  resolveActiveHeadgear,
  resolveBroadcastActingMode,
  stepFlingFrame,
  writeModinoCloset,
  writeModinoCrownUnlocked,
  writeModinoXp,
} from '../components/modino/modinoTypes';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test('All Modino 3.0 copy has strictly zero visible dashes and excludes Fortune Teller / Crystal Ball', () => {
  const dashRegex = /[\u2014\u2013-]/;
  const bannedRegex = /fortune|crystal\s*ball|tarot|oracle/i;
  const allStrings = [
    ...Object.values(MODINO_30_LINES),
    ...Object.values(MODINO_MINI_MENU_LABELS),
    ...MODINO_SNACKS.map((s) => s.label),
    ...Object.values(MODINO_CLOSET_META).flatMap((m) => [m.label, m.reactionLine]),
  ];

  assert.ok(allStrings.length >= 30);
  for (const text of allStrings) {
    assert.equal(dashRegex.test(text), false, `Visible dash found in Modino 3.0 copy: "${text}"`);
    assert.equal(bannedRegex.test(text), false, `Banned Fortune Teller copy found: "${text}"`);
  }
});

test('Gesture zones cleanly separate Head Pat top band, Ear Tug left/right zones, horizontal rub, and Pinch threshold', () => {
  assert.equal(detectHeadPatZone(0.25), true);
  assert.equal(detectHeadPatZone(0.41), true);
  assert.equal(detectHeadPatZone(0.45), false);

  assert.equal(detectEarTugZone(0.2, 0.2), 'left');
  assert.equal(detectEarTugZone(0.8, 0.2), 'right');
  assert.equal(detectEarTugZone(0.5, 0.2), null);
  assert.equal(detectEarTugZone(0.2, 0.5), null);

  assert.equal(isHorizontalHeadRub(18, 4), true);
  assert.equal(isHorizontalHeadRub(6, 18), false);

  assert.ok(computePinchRatio(140, 100) > MODINO_PINCH_SCALE_THRESHOLD);
  assert.ok(computePinchRatio(110, 100) < MODINO_PINCH_SCALE_THRESHOLD);
});

test('Pointer velocity tracker and fling wall-bounce step clamp dt, reflect velocity, and count bounces', () => {
  const gentle = computePointerVelocity([
    { x: 100, y: 100, t: 0 },
    { x: 110, y: 105, t: 40 },
  ]);
  assert.ok(gentle.speed < MODINO_FLING_SPEED_THRESHOLD);

  const fast = computePointerVelocity([
    { x: 100, y: 100, t: 0 },
    { x: 145, y: 80, t: 25 },
  ]);
  assert.ok(fast.speed >= MODINO_FLING_SPEED_THRESHOLD);

  const step = stepFlingFrame(
    { x: 295, y: -40, vx: 1.5, vy: -0.2, bounceCount: 0 },
    { minX: -10, maxX: 300, minY: -400, maxY: 20 },
    16,
  );
  assert.equal(step.hitAxis, 'horizontal');
  assert.equal(step.next.x, 300);
  assert.ok(step.next.vx < 0);
  assert.equal(step.next.bounceCount, 1);
});

test('Headgear priority stack strictly respects Manual Closet > Section Prop > IST Nightcap > Default', () => {
  assert.equal(
    resolveActiveHeadgear({
      manualCloset: 'sunglasses',
      sectionProp: 'case_file',
      isMidnightPajama: true,
      crownUnlocked: true,
    }),
    'sunglasses',
  );

  assert.equal(
    resolveActiveHeadgear({
      manualCloset: 'auto',
      sectionProp: 'case_file',
      isMidnightPajama: true,
      crownUnlocked: false,
    }),
    'detective_glasses',
  );

  assert.equal(
    resolveActiveHeadgear({
      manualCloset: 'auto',
      sectionProp: 'tapli_arena',
      isMidnightPajama: false,
      crownUnlocked: false,
    }),
    'tapli_helmet',
  );

  assert.equal(
    resolveActiveHeadgear({
      manualCloset: 'auto',
      sectionProp: 'time_capsule',
      isMidnightPajama: false,
      crownUnlocked: false,
    }),
    'time_capsule_envelope',
  );

  assert.equal(
    resolveActiveHeadgear({
      manualCloset: 'auto',
      sectionProp: 'cake_hero',
      isMidnightPajama: false,
      crownUnlocked: false,
    }),
    'party_hat',
  );

  assert.equal(
    resolveActiveHeadgear({
      manualCloset: 'auto',
      sectionProp: 'none',
      isMidnightPajama: true,
      crownUnlocked: false,
    }),
    'nightcap',
  );

  assert.equal(
    resolveActiveHeadgear({
      manualCloset: 'golden_crown',
      sectionProp: 'none',
      isMidnightPajama: false,
      crownUnlocked: false,
    }),
    'none',
  );
});

test('Friendship XP clamps at 100, permanently unlocks Golden Crown, and cycles Closet properly', () => {
  const storage = createMemoryStorage();
  assert.equal(readModinoXp(storage), 0);
  assert.equal(readModinoCrownUnlocked(storage), false);

  const step1 = addModinoXp(88, 12, false);
  assert.equal(step1.nextXp, 100);
  assert.equal(step1.crownUnlocked, true);
  assert.equal(step1.justUnlockedCrown, true);

  const step2 = addModinoXp(100, 15, true);
  assert.equal(step2.nextXp, 100);
  assert.equal(step2.justUnlockedCrown, false);

  writeModinoXp(step1.nextXp, storage);
  writeModinoCrownUnlocked(true, storage);
  writeModinoCloset('golden_crown', storage);
  assert.equal(readModinoXp(storage), 100);
  assert.equal(readModinoCrownUnlocked(storage), true);
  assert.equal(readModinoCloset(storage), 'golden_crown');

  // Cycling without crown skips golden_crown
  assert.equal(cycleModinoCloset('cozy_scarf', false), 'auto');
  // Cycling with crown includes golden_crown
  assert.equal(cycleModinoCloset('cozy_scarf', true), 'golden_crown');
  assert.equal(cycleModinoCloset('golden_crown', true), 'auto');
  assert.equal(MODINO_CLOSET_ORDER.length, 6);
});

test('IST Midnight Pajama mode activates strictly between 11:00 PM and 5:00 AM IST', () => {
  // 23:30 IST = 18:00 UTC
  assert.equal(isMidnightPajamaHourIST(Date.UTC(2026, 11, 2, 18, 0, 0)), true);
  // 04:30 IST = 23:00 UTC
  assert.equal(isMidnightPajamaHourIST(Date.UTC(2026, 11, 2, 23, 0, 0)), true);
  // 05:30 IST = 00:00 UTC
  assert.equal(isMidnightPajamaHourIST(Date.UTC(2026, 11, 3, 0, 0, 0)), false);
  // 14:30 IST = 09:00 UTC
  assert.equal(isMidnightPajamaHourIST(Date.UTC(2026, 11, 3, 9, 0, 0)), false);
});

test('Tap eye-tracking clamps to +-2.5px, shake-to-dizzy fires > 22 m/s^2, and Catch Stars spawns 5 stars', () => {
  const eye = computeClampedEyeOffset(1000, 100, 50, 700, 2.5);
  assert.ok(Math.abs(eye.x) <= 2.5);
  assert.ok(Math.abs(eye.y) <= 2.5);
  assert.ok(eye.x > 0);
  assert.ok(eye.y < 0);

  assert.equal(isShakeSpike(25, 0, 0, 0, 0, 0), true);
  assert.equal(isShakeSpike(5, 5, 5, 0, 0, 0), false);

  assert.equal(resolveBroadcastActingMode('cheer'), 'megaphone');
  assert.equal(resolveBroadcastActingMode('hype'), 'megaphone');
  assert.equal(resolveBroadcastActingMode('whisper'), 'whisper');
  assert.equal(resolveBroadcastActingMode('tease'), 'tease');

  let id = 1;
  const stars = createCatchStars(() => id++, () => 0.5);
  assert.equal(stars.length, MODINO_CATCH_STARS_COUNT);
  assert.equal(stars.every((s) => !s.popped), true);

  assert.ok(createHugWaveParticles(() => id++, false, () => 0.5).length >= 10);
  assert.ok(createSnackCrumbParticles(() => id++, 'cake', false, () => 0.5).length >= 5);
  assert.ok(createCrownUnlockParticles(() => id++, false, () => 0.5).length >= 10);
});
