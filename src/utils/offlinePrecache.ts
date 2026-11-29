/**
 * Proactive First-Visit Offline Precache Coordinator + Online/Offline React Status Hook.
 *
 * - Silently requests `navigator.storage.persist()` so Android/HyperOS preserves cached media.
 * - Triggers `START_PROACTIVE_PRECACHE` inside `/sw.js` even while locked on Stage 1
 *   Midnight Countdown so ALL JS/CSS bundles, fonts, photos, Friend PFPs, Milky MP3,
 *   Origin Kiss MP3, UI SFX, and the Stage 2 Intro Video are downloaded locally on first visit.
 * - Pauses heavy SW media downloads during Stage 2 Intro Video startup so zero bandwidth
 *   competes with smooth video playback, then resumes seamlessly.
 * - Exposes `useOfflineEngineStatus()` for the subtle, zero-dash warm pastel offline badge.
 */

import { useEffect, useState } from 'react';
import {
  OFFLINE_PRECACHE_SYNC_TAG,
  shouldRunProactivePrecache,
  type OfflinePrecacheProgress,
} from './offlineSyncCore';
import {
  getOfflineQueueState,
  initOfflineQueueAutoSync,
  subscribeToOfflineQueue,
  type OfflineQueueState,
} from './offlineQueue';

const OFFLINE_READY_STORAGE_KEY = 'morgan_offline_precache_ready_v1';

let precacheProgress: OfflinePrecacheProgress = {
  status: readPersistedOfflineReady() ? 'ready' : 'idle',
  cachedCount: 0,
  totalCount: 0,
  mediaCached: readPersistedOfflineReady(),
  updatedAtMs: 0,
};

const progressListeners = new Set<(progress: OfflinePrecacheProgress) => void>();
let coordinatorInitialized = false;

function readPersistedOfflineReady(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(OFFLINE_READY_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writePersistedOfflineReady(ready: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (ready) {
      window.localStorage.setItem(OFFLINE_READY_STORAGE_KEY, 'true');
    }
  } catch {
    // Ignore storage quota errors
  }
}

function notifyProgressListeners(next: OfflinePrecacheProgress): void {
  precacheProgress = next;
  if (next.status === 'ready' || next.mediaCached) {
    writePersistedOfflineReady(true);
  }
  for (const listener of progressListeners) {
    try {
      listener(precacheProgress);
    } catch {
      // Silent
    }
  }
}

async function postMessageToServiceWorker(message: Record<string, unknown>): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const active = navigator.serviceWorker.controller;
    if (active) {
      active.postMessage(message);
      return;
    }
    const reg = await navigator.serviceWorker.ready;
    const target = reg.active || reg.waiting || reg.installing;
    target?.postMessage(message);
  } catch {
    // Silent fallback
  }
}

async function requestPersistentStorageSilently(): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  try {
    const alreadyPersisted = await navigator.storage.persisted?.();
    if (!alreadyPersisted) {
      await navigator.storage.persist();
    }
  } catch {
    // Optional browser capability
  }
}

async function registerPeriodicPrecacheRefresh(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const periodicSync = (reg as ServiceWorkerRegistration & {
      periodicSync?: { register: (tag: string, opts: { minInterval: number }) => Promise<void> };
    }).periodicSync;
    if (periodicSync && typeof periodicSync.register === 'function') {
      await periodicSync.register(OFFLINE_PRECACHE_SYNC_TAG, {
        minInterval: 12 * 60 * 60 * 1000,
      });
    }
  } catch {
    // Graceful no-op when periodicSync permission is unavailable
  }
}

/**
 * Starts the proactive offline precache engine + IndexedDB queue auto-sync.
 * Safe to invoke right at app boot (including on Stage 1 Midnight Countdown Lock).
 */
export function initProactiveOfflineEngine(): void {
  if (typeof window === 'undefined' || coordinatorInitialized) return;

  let isTopWindow = false;
  try {
    isTopWindow = window.self === window.top;
  } catch {
    isTopWindow = false;
  }

  if (!shouldRunProactivePrecache({ isTopWindow, search: window.location.search })) {
    return;
  }

  coordinatorInitialized = true;
  initOfflineQueueAutoSync();

  if (!('serviceWorker' in navigator)) return;

  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data as { type?: string; payload?: OfflinePrecacheProgress } | null;
    if (data?.type === 'PRECACHE_STATUS' && data.payload) {
      notifyProgressListeners(data.payload);
    }
  });

  const kickOff = () => {
    void requestPersistentStorageSilently();
    void registerPeriodicPrecacheRefresh();
    // Wait a polite 1200ms after first paint so Stage 1 / initial load hits 60fps immediately
    window.setTimeout(() => {
      if (navigator.onLine) {
        void postMessageToServiceWorker({ type: 'START_PROACTIVE_PRECACHE' });
      }
    }, 1200);
  };

  if (document.readyState === 'complete') {
    kickOff();
  } else {
    window.addEventListener('load', kickOff, { once: true });
  }

  window.addEventListener('online', () => {
    if (precacheProgress.status !== 'ready') {
      void postMessageToServiceWorker({ type: 'START_PROACTIVE_PRECACHE' });
    }
  });
}

/**
 * Temporarily pauses heavy SW media precaching during Stage 2 Intro Video startup
 * so 100% of startup bandwidth goes to the video stream.
 */
export function pauseHeavyOfflinePrecache(): void {
  void postMessageToServiceWorker({ type: 'PAUSE_HEAVY_PRECACHE' });
}

/**
 * Resumes heavy SW media precaching after Stage 2 Intro Video confirms smooth playback.
 */
export function resumeHeavyOfflinePrecache(): void {
  void postMessageToServiceWorker({ type: 'RESUME_HEAVY_PRECACHE' });
}

export interface OfflineEngineStatusSnapshot {
  isOnline: boolean;
  offlineReady: boolean;
  precacheStatus: OfflinePrecacheProgress['status'];
  pendingCount: number;
  isSyncing: boolean;
  justSyncedCount: number;
}

/**
 * Subscribes a React component to live online/offline connectivity, precache readiness,
 * and Background Sync queue status (auto-clearing `justSyncedCount` after 3.4s).
 */
export function useOfflineEngineStatus(): OfflineEngineStatusSnapshot {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [progress, setProgress] = useState<OfflinePrecacheProgress>(() => precacheProgress);
  const [queueState, setQueueState] = useState<OfflineQueueState>(() => getOfflineQueueState());
  const [justSyncedCount, setJustSyncedCount] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const onProgress = (next: OfflinePrecacheProgress) => setProgress(next);
    progressListeners.add(onProgress);

    let syncedToastTimer: number | null = null;
    let lastObservedSyncAt = getOfflineQueueState().lastSyncAtMs;

    const unsubQueue = subscribeToOfflineQueue((next) => {
      setQueueState(next);
      if (
        next.lastSyncAtMs !== null &&
        next.lastSyncAtMs !== lastObservedSyncAt &&
        next.lastSyncedCount > 0
      ) {
        lastObservedSyncAt = next.lastSyncAtMs;
        setJustSyncedCount(next.lastSyncedCount);
        if (syncedToastTimer !== null) {
          window.clearTimeout(syncedToastTimer);
        }
        syncedToastTimer = window.setTimeout(() => {
          setJustSyncedCount(0);
          syncedToastTimer = null;
        }, 3400);
      }
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      progressListeners.delete(onProgress);
      unsubQueue();
      if (syncedToastTimer !== null) {
        window.clearTimeout(syncedToastTimer);
      }
    };
  }, []);

  return {
    isOnline,
    offlineReady: progress.status === 'ready' || progress.mediaCached || readPersistedOfflineReady(),
    precacheStatus: progress.status,
    pendingCount: queueState.pendingCount,
    isSyncing: queueState.isSyncing,
    justSyncedCount,
  };
}
