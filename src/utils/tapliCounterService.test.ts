import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTapliSyncController,
  type TapliSyncScheduler,
} from './tapliCounterService';

function createFakeScheduler() {
  let nextId = 1;
  const tasks = new Map<number, { fn: () => void; ms: number }>();

  const scheduler: TapliSyncScheduler = {
    setTimeout(fn, ms) {
      const id = nextId++;
      tasks.set(id, { fn, ms });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeout(id) {
      tasks.delete(id as unknown as number);
    },
  };

  return {
    scheduler,
    pendingTimers: () => Array.from(tasks.entries()),
    runShortestTimer: () => {
      const entries = Array.from(tasks.entries()).sort((a, b) => a[1].ms - b[1].ms);
      if (entries.length === 0) return false;
      const [id, task] = entries[0];
      tasks.delete(id);
      task.fn();
      return true;
    },
  };
}

test('rapid tapping updates displayedGlobalCount instantaneously and batches into a single Firestore write', async () => {
  const fake = createFakeScheduler();
  const flushedBatches: number[] = [];

  const controller = createTapliSyncController({
    initialServerCount: 100,
    initialHasSynced: true,
    scheduler: fake.scheduler,
    flushBatch: async (batch) => {
      flushedBatches.push(batch);
    },
  });

  // 12 rapid taps -> zero immediate writes, instant optimistic count 112
  for (let i = 0; i < 12; i++) {
    controller.recordTap();
  }
  assert.equal(controller.getSnapshot().displayedGlobalCount, 112);
  assert.equal(controller.getSnapshot().pendingDelta, 12);
  assert.equal(flushedBatches.length, 0);

  // Trigger idle pause flush (650ms)
  assert.equal(fake.runShortestTimer(), true);
  await Promise.resolve();
  await Promise.resolve();

  assert.deepEqual(flushedBatches, [12]);
  assert.equal(controller.getSnapshot().serverCount, 112);
  assert.equal(controller.getSnapshot().pendingDelta, 0);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 112);
});

test('batch flush caps each write at 500 to satisfy firestore.rules and automatically drains remainder', async () => {
  const fake = createFakeScheduler();
  const flushedBatches: number[] = [];

  const controller = createTapliSyncController({
    initialServerCount: 10,
    initialHasSynced: true,
    scheduler: fake.scheduler,
    flushBatch: async (batch) => {
      flushedBatches.push(batch);
    },
  });

  controller.recordTap(620);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 630);

  await controller.flushNow();
  assert.deepEqual(flushedBatches, [500]);
  assert.equal(controller.getSnapshot().pendingDelta, 120);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 630);

  // Next scheduled flush drains the remaining 120
  assert.equal(fake.runShortestTimer(), true);
  await Promise.resolve();
  await Promise.resolve();

  assert.deepEqual(flushedBatches, [500, 120]);
  assert.equal(controller.getSnapshot().serverCount, 630);
  assert.equal(controller.getSnapshot().pendingDelta, 0);
});

test('failed Firestore flush safely restores pending taps with zero data loss', async () => {
  const fake = createFakeScheduler();
  let shouldFail = true;

  const controller = createTapliSyncController({
    initialServerCount: 50,
    initialHasSynced: true,
    scheduler: fake.scheduler,
    flushBatch: async () => {
      if (shouldFail) throw new Error('offline');
    },
  });

  controller.recordTap(7);
  await controller.flushNow();

  // Taps preserved even when offline
  assert.equal(controller.getSnapshot().offlineFallback, true);
  assert.equal(controller.getSnapshot().pendingDelta, 7);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 57);

  // Reconnects and flushes cleanly
  shouldFail = false;
  await controller.flushNow();
  assert.equal(controller.getSnapshot().offlineFallback, false);
  assert.equal(controller.getSnapshot().serverCount, 57);
  assert.equal(controller.getSnapshot().pendingDelta, 0);
});

test('concurrent server snapshot arriving during an in-flight batch never double-counts global taps', async () => {
  const fake = createFakeScheduler();
  const deferred: { resolve: (() => void) | null } = { resolve: null };

  const controller = createTapliSyncController({
    initialServerCount: 0,
    initialHasSynced: true,
    scheduler: fake.scheduler,
    flushBatch: () =>
      new Promise<void>((resolve) => {
        deferred.resolve = resolve;
      }),
  });

  controller.recordTap(12);
  const flushPromise = controller.flushNow();
  // Simulate server snapshot echoing back 12 before flushBatch promise resolves
  controller.applyServerCount(12);
  deferred.resolve?.();
  await flushPromise;

  assert.equal(controller.getSnapshot().serverCount, 12);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 12);
});

test('authoritative server snapshots honor admin Reset to 0 and downward Set Exact Count while updating local backup', async () => {
  const fake = createFakeScheduler();
  const persistedValues: number[] = [];

  const controller = createTapliSyncController({
    initialServerCount: 150,
    initialHasSynced: true,
    scheduler: fake.scheduler,
    flushBatch: async () => {},
    persistPending: (val) => {
      persistedValues.push(val);
    },
  });

  // Non-authoritative cache snapshot must NOT erroneously drop serverCount
  controller.applyServerCount(42, { authoritative: false });
  assert.equal(controller.getSnapshot().displayedGlobalCount, 150);

  // Authoritative server snapshot from Admin "Set Exact Count" (150 -> 42) when idle
  controller.applyServerCount(42, { authoritative: true });
  assert.equal(controller.getSnapshot().serverCount, 42);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 42);
  assert.equal(controller.getSnapshot().lastServerSyncKind, 'admin_override');
  assert.equal(persistedValues[persistedValues.length - 1], 42);

  // Authoritative server snapshot from Admin "Reset Taplis to 0" (42 -> 0) when idle
  controller.applyServerCount(0, { authoritative: true });
  assert.equal(controller.getSnapshot().serverCount, 0);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 0);
  assert.equal(controller.getSnapshot().lastServerSyncKind, 'admin_override');
  assert.equal(persistedValues[persistedValues.length - 1], 0);
});

test('rapid tapping (2, 5, 20 taps) with interleaved stale onSnapshot echoes NEVER rolls count backward', async () => {
  const fake = createFakeScheduler();
  let currentNow = 10_000;
  const deferreds: Array<() => void> = [];
  const flushedBatches: number[] = [];

  const controller = createTapliSyncController({
    initialServerCount: 0,
    initialHasSynced: true,
    scheduler: fake.scheduler,
    now: () => currentNow,
    flushBatch: (batch) => {
      flushedBatches.push(batch);
      return new Promise<void>((resolve) => {
        deferreds.push(resolve);
      });
    },
  });

  // Tap 1 & Tap 2 rapidly
  controller.recordTap();
  assert.equal(controller.getSnapshot().displayedGlobalCount, 1);

  // Stale server snapshot says 0 while pendingDelta > 0 -> must NOT roll back
  controller.applyServerCount(0, { authoritative: true });
  assert.equal(controller.getSnapshot().displayedGlobalCount, 1);

  // Flush Batch 1 (1 tap) starts in flight while Tap 2 arrives
  const flush1 = controller.flushNow();
  controller.recordTap();
  assert.equal(controller.getSnapshot().displayedGlobalCount, 2);

  // Batch 1 finishes, stale server echo says 1 while Tap 2 is still pending -> MUST stay 2!
  deferreds.shift()?.();
  await flush1;
  controller.applyServerCount(1, { authoritative: true });
  assert.equal(controller.getSnapshot().displayedGlobalCount, 2);
  assert.equal(controller.getSnapshot().lastServerSyncKind, 'local_flush');

  // Tap 3..5 rapidly + flush Batch 2
  controller.recordTap();
  controller.recordTap();
  controller.recordTap();
  assert.equal(controller.getSnapshot().displayedGlobalCount, 5);

  const flush2 = controller.flushNow();
  deferreds.shift()?.();
  await flush2;
  assert.equal(controller.getSnapshot().displayedGlobalCount, 5);

  // Even right after Batch 2 settles (within 2000ms guard), stale echo of 2 MUST be ignored
  currentNow += 500;
  controller.applyServerCount(2, { authoritative: true });
  assert.equal(controller.getSnapshot().displayedGlobalCount, 5);
  assert.notEqual(controller.getSnapshot().lastServerSyncKind, 'admin_override');

  // Tap 6..20 rapidly (15 more taps)
  for (let i = 0; i < 15; i++) {
    controller.recordTap();
    currentNow += 50;
  }
  assert.equal(controller.getSnapshot().displayedGlobalCount, 20);
  const flush3 = controller.flushNow();
  deferreds.shift()?.();
  await flush3;
  assert.equal(controller.getSnapshot().serverCount, 20);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 20);
  assert.deepEqual(flushedBatches, [1, 4, 15]);

  // Once completely idle for >= 2000ms, Admin "Reset to 0" applies immediately!
  currentNow += 2100;
  controller.applyServerCount(0, { authoritative: true });
  assert.equal(controller.getSnapshot().serverCount, 0);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 0);
  assert.equal(controller.getSnapshot().lastServerSyncKind, 'admin_override');
});

test('serialized single-flight queue prevents overlapping flushBatch calls', async () => {
  const fake = createFakeScheduler();
  let inFlightCount = 0;
  let maxConcurrent = 0;
  const deferred: { release: (() => void) | null } = { release: null };

  const controller = createTapliSyncController({
    initialServerCount: 0,
    initialHasSynced: true,
    scheduler: fake.scheduler,
    flushBatch: async () => {
      inFlightCount += 1;
      maxConcurrent = Math.max(maxConcurrent, inFlightCount);
      await new Promise<void>((resolve) => {
        deferred.release = resolve;
      });
      inFlightCount -= 1;
    },
  });

  controller.recordTap(3);
  const p1 = controller.flushNow();
  controller.recordTap(2);
  // Concurrent flushNow while first is still in flight MUST be a no-op
  const p2 = controller.flushNow();
  assert.equal(maxConcurrent, 1);
  assert.equal(controller.getSnapshot().isFlushing, true);

  deferred.release?.();
  await Promise.all([p1, p2]);
  assert.equal(maxConcurrent, 1);
  assert.equal(controller.getSnapshot().isFlushing, false);
  assert.equal(controller.getSnapshot().serverCount, 3);
  assert.equal(controller.getSnapshot().pendingDelta, 2);
  assert.equal(controller.getSnapshot().displayedGlobalCount, 5);
});

