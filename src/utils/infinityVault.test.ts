import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLAIMED_DATE_LABEL,
  DISINTEGRATION_PHASE1_END_MS,
  DISINTEGRATION_PHASE2_END_MS,
  DISINTEGRATION_TOTAL_MS,
  FLIPKART_GIFT_CARD_CODE_DISPLAY,
  FLIPKART_GIFT_CARD_CODE_RAW,
  FLIPKART_GIFT_CARD_PIN,
  INFINITY_STONES,
  LEGACY_VAULT_STORAGE_KEY,
  ORBIT_BASE_SPEED_RAD,
  ORBIT_STOP_DURATION_SEC,
  RIGGED_GIFT_VALUE,
  SUMMARY_CONSUMED_KEY,
  VAULT_STORAGE_KEY,
  buildHardcodedFlipkartClaimRecord,
  clampVaultDt,
  clearSummaryConsumed,
  clearVaultClaim,
  computeStoneOrbitPosition,
  computeStoppingAngularVelocity,
  consumeOneTimeSummary,
  formatVaultGiftCodeDisplay,
  getRawCopyableVaultCode,
  isSummaryConsumed,
  isValidVaultGiftCode,
  readVaultClaim,
  resolveVaultRewardValue,
  sanitizeVaultGiftCode,
  spawnStoneDustParticles,
  stepDustParticles,
  writeVaultClaim,
  type StorageLike,
} from './infinityVault';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('hardcoded Flipkart Gift Card code and PIN match exact specification with zero visible dashes', () => {
  assert.equal(FLIPKART_GIFT_CARD_CODE_RAW, '6000170575099229');
  assert.equal(FLIPKART_GIFT_CARD_CODE_DISPLAY, '6000 1705 7509 9229');
  assert.equal(FLIPKART_GIFT_CARD_PIN, '299955');
  assert.equal(FLIPKART_GIFT_CARD_CODE_DISPLAY.includes('-'), false);
  assert.equal(FLIPKART_GIFT_CARD_PIN.includes('-'), false);
  assert.equal(formatVaultGiftCodeDisplay(FLIPKART_GIFT_CARD_CODE_RAW), '6000 1705 7509 9229');
  assert.equal(getRawCopyableVaultCode(FLIPKART_GIFT_CARD_CODE_DISPLAY), '6000170575099229');
  assert.equal(isValidVaultGiftCode(FLIPKART_GIFT_CARD_CODE_RAW), true);
  assert.equal(sanitizeVaultGiftCode(' 6000 1705 7509 9229 '), '6000170575099229');
});

test('all 6 Infinity Stones match exact crystalline color palette and 5.2s disintegration timeline', () => {
  assert.equal(INFINITY_STONES.length, 6);
  assert.deepEqual(
    INFINITY_STONES.map((s) => s.aura),
    ['#3B82F6', '#FACC15', '#EF4444', '#A855F7', '#10B981', '#F97316'],
  );
  assert.equal(DISINTEGRATION_PHASE1_END_MS, 1400);
  assert.equal(DISINTEGRATION_PHASE2_END_MS, 4100);
  assert.equal(DISINTEGRATION_TOTAL_MS, 5200);

  for (const stone of INFINITY_STONES) {
    assert.equal(resolveVaultRewardValue(stone.id), RIGGED_GIFT_VALUE);
  }
});

test('orbital deceleration math and 6-stone ring positioning remain exact', () => {
  assert.equal(clampVaultDt(200), 0.05);
  assert.equal(computeStoppingAngularVelocity(0), ORBIT_BASE_SPEED_RAD);
  assert.equal(computeStoppingAngularVelocity(ORBIT_STOP_DURATION_SEC), 0);

  const p0 = computeStoneOrbitPosition(0, 0, 100);
  const p3 = computeStoneOrbitPosition(3, 0, 100);
  assert.ok(Math.abs(p0.x) < 0.01 && Math.abs(p0.y + 100) < 0.01);
  assert.ok(Math.abs(p3.x) < 0.01 && Math.abs(p3.y - 100) < 0.01);
});

test('cinematic dust particles spawn motes/shards/embers drifting upward-right and decay completely to zero', () => {
  let particles = spawnStoneDustParticles({
    cx: 160,
    cy: 160,
    spreadPx: 24,
    count: 100,
    palette: INFINITY_STONES[2].dustPalette,
    intensity: 'chosen',
  });
  assert.equal(particles.length, 100);
  const kinds = new Set(particles.map((p) => p.kind));
  assert.ok(kinds.has('mote') && kinds.has('shard') && kinds.has('ember'));

  // Step forward 1.6s -> active particles drifting upward & rightward
  for (let i = 0; i < 96; i++) {
    particles = stepDustParticles(particles, 1 / 60);
  }
  assert.ok(particles.length > 0);
  const active = particles.filter((p) => p.delaySec === 0);
  assert.ok(active.length > 0);
  const avgY = active.reduce((sum, p) => sum + p.y, 0) / active.length;
  const avgX = active.reduce((sum, p) => sum + p.x, 0) / active.length;
  assert.ok(avgY < 160, `expected particles to drift upward (y < 160), got ${avgY}`);
  assert.ok(avgX > 160, `expected particles to drift rightward (x > 160), got ${avgX}`);

  // Step another 4.0s -> all particles completely faded & pruned
  for (let i = 0; i < 240; i++) {
    particles = stepDustParticles(particles, 1 / 60);
  }
  assert.equal(particles.length, 0);
});

test('morgan_vault_claimed_v2 persists hardcoded Flipkart claim permanently, upgrades legacy v1 claims, and resets cleanly', () => {
  assert.equal(VAULT_STORAGE_KEY, 'morgan_vault_claimed_v2');
  const storage = createMemoryStorage();
  assert.equal(readVaultClaim(storage), null);

  const rec = buildHardcodedFlipkartClaimRecord('time', 1796236200000);
  writeVaultClaim(rec, storage);
  const restored = readVaultClaim(storage);
  assert.ok(restored);
  assert.equal(restored.claimed, true);
  assert.equal(restored.code, FLIPKART_GIFT_CARD_CODE_RAW);
  assert.equal(restored.pin, FLIPKART_GIFT_CARD_PIN);
  assert.equal(restored.stoneId, 'time');
  assert.equal(restored.claimedOn, CLAIMED_DATE_LABEL);

  clearVaultClaim(storage);
  assert.equal(readVaultClaim(storage), null);

  // Legacy v1 claim seamlessly upgrades into hardcoded Flipkart v2 claim
  storage.setItem(
    LEGACY_VAULT_STORAGE_KEY,
    JSON.stringify({ claimed: true, code: '1111 2222 3333', stoneId: 'space', stoneName: 'Space Stone' }),
  );
  const upgraded = readVaultClaim(storage);
  assert.ok(upgraded);
  assert.equal(upgraded.code, FLIPKART_GIFT_CARD_CODE_RAW);
  assert.equal(upgraded.pin, FLIPKART_GIFT_CARD_PIN);
  assert.ok(storage.getItem(VAULT_STORAGE_KEY));
});

test('one-time summary consumption flag behaves atomically and resets cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(SUMMARY_CONSUMED_KEY, 'morgan_summary_consumed_v1');
  assert.equal(isSummaryConsumed(storage), false);
  assert.equal(consumeOneTimeSummary(storage), true);
  assert.equal(consumeOneTimeSummary(storage), false);
  clearSummaryConsumed(storage);
  assert.equal(isSummaryConsumed(storage), false);
});
