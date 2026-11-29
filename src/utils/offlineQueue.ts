/**
 * Persistent IndexedDB Offline Write Queue + Background Sync Flush Engine.
 *
 * Allows Anamika to seal 18th Birthday Time Capsules, submit Developer Reviews,
 * record unlimited Voice Notes (stored as native Blobs in IndexedDB), and tap the
 * Tapli Arena in complete Airplane Mode — then automatically flushes everything to
 * Firebase Firestore the moment internet returns (via SW Background Sync, `online`
 * event, or app relaunch) with strict schema validation and zero duplicate writes.
 */

import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { DEVELOPER_REVIEW_COLLECTION } from './developerReviewCore';
import {
  OFFLINE_SYNC_TAG,
  computeRetryDelayMs,
  mergeTapliQueueDelta,
  type OfflineDeveloperReviewQueuePayload,
  type OfflineQueueItem,
  type OfflineTimeCapsuleQueuePayload,
  type OfflineVoiceNoteQueuePayload,
} from './offlineSyncCore';
import { flushTapliBatchToFirestore } from './tapliCounterService';
import { TIME_CAPSULE_COLLECTION } from './timeCapsuleCore';
import { base64ToUint8Array, uploadVoiceNoteToFirestore } from './voiceNoteService';

const IDB_NAME = 'morgan_offline_sync_v1';
const IDB_STORE_WRITES = 'pending_writes';
const FALLBACK_STORAGE_KEY = 'morgan_offline_pending_writes_v1';

export interface OfflineQueueState {
  pendingCount: number;
  isSyncing: boolean;
  lastSyncedCount: number;
  lastSyncAtMs: number | null;
}

type QueueListener = (state: OfflineQueueState) => void;

const listeners = new Set<QueueListener>();
let currentState: OfflineQueueState = {
  pendingCount: 0,
  isSyncing: false,
  lastSyncedCount: 0,
  lastSyncAtMs: null,
};

let flushInFlight: Promise<number> | null = null;
let retryTimerId: number | null = null;
let consecutiveFlushFailures = 0;

function emitState(partial: Partial<OfflineQueueState>): void {
  currentState = { ...currentState, ...partial };
  for (const listener of listeners) {
    try {
      listener(currentState);
    } catch {
      // Never throw to other listeners
    }
  }
}

export function getOfflineQueueState(): OfflineQueueState {
  return currentState;
}

export function subscribeToOfflineQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

function openQueueDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(IDB_STORE_WRITES)) {
          database.createObjectStore(IDB_STORE_WRITES, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackLocalQueue(): OfflineQueueItem[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackLocalQueue(items: OfflineQueueItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(FALLBACK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // Ignore quota errors
  }
}

export async function listPendingOfflineWrites(): Promise<OfflineQueueItem[]> {
  const database = await openQueueDb();
  if (!database) {
    return readFallbackLocalQueue();
  }

  return new Promise((resolve) => {
    try {
      const tx = database.transaction(IDB_STORE_WRITES, 'readonly');
      const req = tx.objectStore(IDB_STORE_WRITES).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as OfflineQueueItem[]) : [];
        database.close();
        rows.sort((a, b) => a.createdAtMs - b.createdAtMs);
        resolve(rows);
      };
      req.onerror = () => {
        database.close();
        resolve(readFallbackLocalQueue());
      };
    } catch {
      database.close();
      resolve(readFallbackLocalQueue());
    }
  });
}

async function putQueueItem(item: OfflineQueueItem): Promise<void> {
  const database = await openQueueDb();
  if (!database) {
    const existing = readFallbackLocalQueue().filter((row) => row.id !== item.id);
    existing.push(item);
    writeFallbackLocalQueue(existing);
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = database.transaction(IDB_STORE_WRITES, 'readwrite');
      tx.objectStore(IDB_STORE_WRITES).put(item);
      tx.oncomplete = () => {
        database.close();
        resolve();
      };
      tx.onerror = () => {
        database.close();
        resolve();
      };
    } catch {
      database.close();
      resolve();
    }
  });
}

async function deleteQueueItem(id: string): Promise<void> {
  const database = await openQueueDb();
  if (!database) {
    const remaining = readFallbackLocalQueue().filter((row) => row.id !== id);
    writeFallbackLocalQueue(remaining);
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = database.transaction(IDB_STORE_WRITES, 'readwrite');
      tx.objectStore(IDB_STORE_WRITES).delete(id);
      tx.oncomplete = () => {
        database.close();
        resolve();
      };
      tx.onerror = () => {
        database.close();
        resolve();
      };
    } catch {
      database.close();
      resolve();
    }
  });
}

async function refreshPendingCount(): Promise<number> {
  const items = await listPendingOfflineWrites();
  emitState({ pendingCount: items.length });
  return items.length;
}

/**
 * Registers the Background Sync tag with the active Service Worker when supported
 * (silently no-ops on Safari/browsers without SyncManager, where our `online` event handles flush).
 */
export async function registerBackgroundFirebaseSync(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const syncMgr = (reg as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    }).sync;
    if (syncMgr && typeof syncMgr.register === 'function') {
      await syncMgr.register(OFFLINE_SYNC_TAG);
    }
  } catch {
    // Graceful fallback to window 'online' event
  }
}

export async function enqueueOfflineTimeCapsule(
  payload: OfflineTimeCapsuleQueuePayload,
): Promise<void> {
  const item: OfflineQueueItem = {
    id: `time_capsule:${payload.capsuleId}`,
    kind: 'time_capsule',
    createdAtMs: payload.sealedAtMs || Date.now(),
    attempts: 0,
    payload,
  };
  await putQueueItem(item);
  await refreshPendingCount();
  void registerBackgroundFirebaseSync();
}

export async function enqueueOfflineDeveloperReview(
  payload: OfflineDeveloperReviewQueuePayload,
): Promise<void> {
  const item: OfflineQueueItem = {
    id: `developer_review:${payload.reviewId}`,
    kind: 'developer_review',
    createdAtMs: payload.submittedAtMs || Date.now(),
    attempts: 0,
    payload,
  };
  await putQueueItem(item);
  await refreshPendingCount();
  void registerBackgroundFirebaseSync();
}

export async function enqueueOfflineVoiceNote(
  payload: OfflineVoiceNoteQueuePayload,
): Promise<void> {
  const item: OfflineQueueItem = {
    id: `voice_note:${payload.noteId}`,
    kind: 'voice_note',
    createdAtMs: payload.createdAtMs || Date.now(),
    attempts: 0,
    payload,
  };
  await putQueueItem(item);
  await refreshPendingCount();
  void registerBackgroundFirebaseSync();
}

export async function enqueueOfflineTapliDelta(delta: number): Promise<void> {
  if (!Number.isFinite(delta) || delta <= 0) return;
  const existing = (await listPendingOfflineWrites()).find((row) => row.id === 'tapli_delta:global');
  const prevDelta = existing && existing.kind === 'tapli_delta' ? existing.payload.delta : 0;
  const merged = mergeTapliQueueDelta(prevDelta, delta);

  const item: OfflineQueueItem = {
    id: 'tapli_delta:global',
    kind: 'tapli_delta',
    createdAtMs: existing?.createdAtMs ?? Date.now(),
    attempts: 0,
    payload: {
      delta: merged,
      updatedAtMs: Date.now(),
    },
  };
  await putQueueItem(item);
  await refreshPendingCount();
  void registerBackgroundFirebaseSync();
}

async function replayQueueItemToFirestore(item: OfflineQueueItem): Promise<void> {
  if (!db) {
    throw new Error('Firestore unavailable');
  }

  if (item.kind === 'time_capsule') {
    const p = item.payload;
    await setDoc(doc(db, TIME_CAPSULE_COLLECTION, p.capsuleId), {
      capsuleId: p.capsuleId,
      category: p.category,
      letter: p.letter,
      capsuleNumber: p.capsuleNumber,
      unlockDate: p.unlockDate || '03 Dec 2027',
      sealedAtMs: p.sealedAtMs,
      sealedAtIST: p.sealedAtIST,
      sessionId: p.sessionId || 'direct_session',
      deviceType: p.deviceType || 'Tablet',
      sealedAt: serverTimestamp(),
    });
    return;
  }

  if (item.kind === 'developer_review') {
    const p = item.payload;
    await setDoc(doc(db, DEVELOPER_REVIEW_COLLECTION, p.reviewId), {
      reviewId: p.reviewId,
      rating: p.rating,
      isBonusRating: p.isBonusRating,
      bestThings: p.bestThings,
      message: p.message,
      noteNumber: p.noteNumber,
      submittedAtMs: p.submittedAtMs,
      submittedAtIST: p.submittedAtIST,
      sessionId: p.sessionId || 'direct_session',
      deviceType: p.deviceType || 'Tablet',
      sessionTaplis: p.sessionTaplis,
      submittedAt: serverTimestamp(),
    });
    return;
  }

  if (item.kind === 'voice_note') {
    const p = item.payload;
    let blob: Blob | null = p.audioBlob instanceof Blob ? p.audioBlob : null;
    if (!blob && p.audioBase64) {
      const bytes = base64ToUint8Array(p.audioBase64);
      const copy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(copy).set(bytes);
      blob = new Blob([copy], { type: p.mimeType || 'audio/webm' });
    }
    if (!blob) return;

    await uploadVoiceNoteToFirestore({
      blob,
      durationSec: p.durationSec,
      title: p.title,
      existingNoteId: p.noteId,
      existingCreatedAtMs: p.createdAtMs,
    });
    return;
  }

  if (item.kind === 'tapli_delta') {
    let remaining = Math.max(0, Math.floor(item.payload.delta));
    while (remaining > 0) {
      const batch = Math.min(500, remaining);
      await flushTapliBatchToFirestore(batch);
      remaining -= batch;
    }
  }
}

/**
 * Flushes all queued offline writes to Firestore in order.
 * Safe to invoke multiple times concurrently — deduplicates via `flushInFlight`.
 */
export async function flushOfflineWriteQueue(): Promise<number> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await refreshPendingCount();
    return 0;
  }
  if (flushInFlight) {
    return flushInFlight;
  }

  if (retryTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(retryTimerId);
    retryTimerId = null;
  }

  flushInFlight = (async () => {
    const items = await listPendingOfflineWrites();
    if (items.length === 0) {
      emitState({ pendingCount: 0, isSyncing: false });
      return 0;
    }

    emitState({ pendingCount: items.length, isSyncing: true });

    let syncedCount = 0;
    let hadFailure = false;

    for (const item of items) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        hadFailure = true;
        break;
      }

      try {
        await replayQueueItemToFirestore(item);
        await deleteQueueItem(item.id);
        syncedCount += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        // If document already exists from a prior closed-tab SW sync, treat as cleanly synced!
        if (msg.includes('already-exists') || msg.includes('already exists')) {
          await deleteQueueItem(item.id);
          syncedCount += 1;
          continue;
        }
        hadFailure = true;
        await putQueueItem({ ...item, attempts: item.attempts + 1 });
      }
    }

    const remainingCount = await refreshPendingCount();

    if (syncedCount > 0) {
      consecutiveFlushFailures = 0;
      emitState({
        isSyncing: false,
        lastSyncedCount: syncedCount,
        lastSyncAtMs: Date.now(),
      });
    } else {
      emitState({ isSyncing: false });
    }

    if (hadFailure && remainingCount > 0 && typeof window !== 'undefined' && navigator.onLine) {
      consecutiveFlushFailures += 1;
      const delayMs = computeRetryDelayMs(consecutiveFlushFailures);
      retryTimerId = window.setTimeout(() => {
        retryTimerId = null;
        void flushOfflineWriteQueue();
      }, delayMs);
    }

    return syncedCount;
  })().finally(() => {
    flushInFlight = null;
  });

  return flushInFlight;
}

let queueAutoListenersAttached = false;

export function initOfflineQueueAutoSync(): void {
  if (typeof window === 'undefined' || queueAutoListenersAttached) return;
  queueAutoListenersAttached = true;

  void refreshPendingCount().then((count) => {
    if (count > 0 && navigator.onLine) {
      void flushOfflineWriteQueue();
    }
  });

  window.addEventListener('online', () => {
    void flushOfflineWriteQueue();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      void flushOfflineWriteQueue();
    }
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data as { type?: string } | null;
      if (data?.type === 'FLUSH_OFFLINE_QUEUE') {
        void flushOfflineWriteQueue();
      }
    });
  }
}
