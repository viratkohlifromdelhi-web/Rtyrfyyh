import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VAULT_CLAIM_DURATION_MS,
  VAULT_CLAIM_TIMER_STORAGE_KEY,
  clearLocalVaultClaimTimer,
  createVaultClaimTimer,
  evaluateVaultTimerState,
  formatCustomTimerDurationLabel,
  formatVaultUnlockISTLabel,
  parseCustomTimerDurationMs,
  readLocalVaultClaimTimer,
  writeLocalVaultClaimTimer,
  type StorageLike,
} from './vaultClaimTimer';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('VAULT_CLAIM_DURATION_MS equals exact 100 hours (360,000,000 ms)', () => {
  assert.equal(VAULT_CLAIM_DURATION_MS, 360_000_000);
});

test('createVaultClaimTimer produces exact 100-hour unlock window', () => {
  const start = new Date('2026-12-03T00:00:00+05:30').getTime();
  const rec = createVaultClaimTimer(start);
  assert.equal(rec.claimStartedAtMs, start);
  assert.equal(rec.unlockAtMs, start + 360_000_000);
});

test('evaluateVaultTimerState returns State A (ready) when no timer exists', () => {
  const evalA = evaluateVaultTimerState(null, 1796236200000);
  assert.equal(evalA.state, 'ready');
  assert.equal(evalA.formattedHMS, '100 : 00 : 00');
  assert.equal(evalA.compactAdminStatus, 'Not Claimed Yet');
  assert.equal(/[-–—]/.test(evalA.formattedHMS), false);
});

test('evaluateVaultTimerState returns State B (counting) with HH : MM : SS, progress %, and zero-dash IST label', () => {
  const start = new Date('2026-12-03T00:00:00+05:30').getTime();
  const rec = createVaultClaimTimer(start);

  // 2 seconds after claiming -> 99:59:58
  const evalEarly = evaluateVaultTimerState(rec, start + 2000);
  assert.equal(evalEarly.state, 'counting');
  assert.equal(evalEarly.formattedHMS, '99 : 59 : 58');
  assert.equal(evalEarly.hours, 99);
  assert.equal(evalEarly.minutes, 59);
  assert.equal(evalEarly.seconds, 58);
  assert.match(evalEarly.unlockISTLabel, /07 Dec 2026/);
  assert.match(evalEarly.unlockISTLabel, /04:00 AM IST/i);
  assert.equal(/[-–—]/.test(evalEarly.unlockISTLabel), false);
  assert.equal(/[-–—]/.test(evalEarly.compactAdminStatus), false);

  // Halfway (50 hours elapsed) -> 50% progress
  const evalHalf = evaluateVaultTimerState(rec, start + VAULT_CLAIM_DURATION_MS / 2);
  assert.equal(evalHalf.state, 'counting');
  assert.equal(evalHalf.formattedHMS, '50 : 00 : 00');
  assert.equal(evalHalf.progressPct, 50);
  assert.equal(evalHalf.compactAdminStatus, 'Counting Down · 50h 00m 00s');
});

test('evaluateVaultTimerState auto-transitions to State C (unlocked) at and after unlockAtMs', () => {
  const start = new Date('2026-12-03T00:00:00+05:30').getTime();
  const rec = createVaultClaimTimer(start);

  const evalExact = evaluateVaultTimerState(rec, rec.unlockAtMs);
  assert.equal(evalExact.state, 'unlocked');
  assert.equal(evalExact.remainingMs, 0);
  assert.equal(evalExact.formattedHMS, '00 : 00 : 00');
  assert.equal(evalExact.progressPct, 100);
  assert.equal(evalExact.compactAdminStatus, 'Unlocked & Revealed ✨');

  const evalPast = evaluateVaultTimerState(rec, rec.unlockAtMs + 60_000);
  assert.equal(evalPast.state, 'unlocked');
});

test('localStorage helpers read, write, and clear cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(readLocalVaultClaimTimer(storage), null);

  const rec = createVaultClaimTimer(1796236200000);
  writeLocalVaultClaimTimer(rec, storage);
  assert.ok(storage.getItem(VAULT_CLAIM_TIMER_STORAGE_KEY));

  const restored = readLocalVaultClaimTimer(storage);
  assert.deepEqual(restored, rec);

  clearLocalVaultClaimTimer(storage);
  assert.equal(readLocalVaultClaimTimer(storage), null);
});

test('formatVaultUnlockISTLabel never contains visible dashes', () => {
  const label = formatVaultUnlockISTLabel(new Date('2026-12-07T04:00:00+05:30').getTime());
  assert.equal(/[-–—]/.test(label), false);
  assert.match(label, /Unlocks on/);
  assert.match(label, /IST/);
});

test('parseCustomTimerDurationMs parses decimals, hours+minutes, clamps 0..100h, and rejects invalid inputs', () => {
  assert.equal(parseCustomTimerDurationMs('0', '1'), 60_000);
  assert.equal(parseCustomTimerDurationMs('0.5', '0'), 30 * 60_000);
  assert.equal(parseCustomTimerDurationMs('2', '30'), 150 * 60_000);
  assert.equal(parseCustomTimerDurationMs('100', '0'), VAULT_CLAIM_DURATION_MS);
  // Clamps strictly to 360,000,000 ms (100h) to match firestore.rules
  assert.equal(parseCustomTimerDurationMs('150', '45'), VAULT_CLAIM_DURATION_MS);
  assert.equal(parseCustomTimerDurationMs('0', '0'), 0);
  assert.equal(parseCustomTimerDurationMs('', ''), null);
  assert.equal(parseCustomTimerDurationMs('-1', '0'), null);
  assert.equal(parseCustomTimerDurationMs('abc', '0'), null);

  assert.equal(formatCustomTimerDurationLabel(0), 'Instant Unlock (0s)');
  assert.equal(formatCustomTimerDurationLabel(60_000), '1m');
  assert.equal(formatCustomTimerDurationLabel(90 * 60_000), '1h 30m');
  assert.equal(formatCustomTimerDurationLabel(VAULT_CLAIM_DURATION_MS), '100h');
});
