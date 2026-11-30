/**
 * Full Offline-First Service Worker for Morgan's 17th Birthday PWA (`https://baunianamika.vercel.app/`).
 *
 * Capabilities:
 * 1. Proactive First-Visit Precaching (even while locked on Stage 1 Midnight Countdown):
 *    Silently fetches `/precache-manifest.json` and caches HTML, hashed JS/CSS chunks,
 *    Google Fonts CSS + `.woff2` files, all photos & Friend PFPs, icons, UI SFX,
 *    `/origin-kiss-track.mp3`, `Milky - Just The Way You Are`, and the Stage 2 Intro Video MP4.
 * 2. Spec-Compliant HTTP `206 Partial Content` Byte-Range Slicer:
 *    Serves `<video>` and `<audio>` `Range: bytes=start-end` requests directly from Cache Storage
 *    in complete Airplane Mode with zero seeking or playback errors.
 * 3. Smart Deploy Freshness:
 *    Navigations use Network-First (with fast offline fallback to cached `/`) so Vercel updates
 *    deliver immediately online while Airplane Mode boots instantaneously from cache.
 * 4. Background Sync API (`sync` & `periodicsync`):
 *    Automatically wakes open windows (`FLUSH_OFFLINE_QUEUE`) or directly replays queued
 *    IndexedDB memories (`time_capsules`, `developer_reviews`, `tapli_delta`) via Firestore REST
 *    when connectivity returns after being offline.
 */

const SW_BUILD_VERSION = 'dev';
const CACHE_SHELL_PREFIX = 'morgan-shell-';
const CACHE_SHELL_DEFAULT =
  SW_BUILD_VERSION !== 'dev' ? `${CACHE_SHELL_PREFIX}${SW_BUILD_VERSION}` : 'morgan-shell-v6';
const CACHE_IMAGES = 'morgan-images-v1';
const CACHE_MEDIA = 'morgan-media-v1';
const CACHE_FONTS = 'morgan-fonts-v1';
const CACHE_META = 'morgan-meta-v1';

const SYNC_TAG_FIREBASE = 'morgan-offline-firebase-sync';
const SYNC_TAG_PRECACHE = 'morgan-precache-refresh';

const IDB_NAME = 'morgan_offline_sync_v1';
const IDB_STORE_WRITES = 'pending_writes';

const FIRESTORE_PROJECT_ID = 'gen-lang-client-0754090753';
const FIRESTORE_DATABASE_ID = 'ai-studio-sparklebirth-a0b84cb4-d4cc-4884-8dcf-d62c60302c42';

const CORE_INSTALL_ASSETS = [
  '/',
  '/manifest.webmanifest?v=4',
  '/morgan-icon-192.png?v=4',
  '/morgan-icon-512.png?v=4',
  '/apple-touch-icon.png?v=4',
];

const BYPASS_HOST_PATTERNS = [
  'firestore.googleapis.com',
  'firebase.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'googleapis.com/google.firestore',
  'ipapi.co',
  'ipwho.is',
];

let activeShellCacheName = CACHE_SHELL_DEFAULT;
let precacheRunning = false;
let heavyMediaPaused = false;
let lastPrecacheProgress = {
  status: 'idle',
  cachedCount: 0,
  totalCount: 0,
  mediaCached: false,
  updatedAtMs: 0,
};

function parseByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || !Number.isFinite(totalSize) || totalSize <= 0) {
    return null;
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;

  const rawStart = match[1];
  const rawEnd = match[2];
  if (rawStart === '' && rawEnd === '') return null;

  const safeTotal = Math.floor(totalSize);
  let start = 0;
  let end = safeTotal - 1;

  if (rawStart === '') {
    const suffix = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, safeTotal - suffix);
    end = safeTotal - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd === '' ? safeTotal - 1 : Math.min(safeTotal - 1, Number.parseInt(rawEnd, 10));
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= safeTotal || end < start) {
    return null;
  }

  return {
    start,
    end,
    length: end - start + 1,
    contentRange: `bytes ${start}-${end}/${safeTotal}`,
  };
}

function classifyUrl(urlString, requestMode) {
  let parsed;
  try {
    parsed = new URL(urlString, self.location.origin);
  } catch {
    return 'bypass';
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'bypass';
  }

  const hostAndPath = `${parsed.hostname}${parsed.pathname}`.toLowerCase();
  for (let i = 0; i < BYPASS_HOST_PATTERNS.length; i += 1) {
    if (hostAndPath.includes(BYPASS_HOST_PATTERNS[i])) {
      return 'bypass';
    }
  }

  if (
    parsed.pathname.startsWith('/@vite') ||
    parsed.pathname.startsWith('/@react-refresh') ||
    parsed.pathname.startsWith('/__vite')
  ) {
    return 'bypass';
  }

  const isSameOrigin = parsed.origin === self.location.origin;

  if (requestMode === 'navigate' && isSameOrigin) {
    return 'navigation';
  }

  if (parsed.hostname === 'fonts.googleapis.com' || parsed.hostname === 'fonts.gstatic.com') {
    return 'font';
  }

  const lowerPath = parsed.pathname.toLowerCase();

  if (
    lowerPath.endsWith('.mp4') ||
    lowerPath.endsWith('.mp3') ||
    lowerPath.endsWith('.webm') ||
    lowerPath.endsWith('.wav') ||
    lowerPath.endsWith('.ogg') ||
    lowerPath.endsWith('.m4a') ||
    parsed.hostname === 'res.cloudinary.com' ||
    (parsed.hostname === 'cdn.jsdelivr.net' && lowerPath.includes('/sounds/'))
  ) {
    return 'media';
  }

  if (
    isSameOrigin &&
    (lowerPath.endsWith('.png') ||
      lowerPath.endsWith('.jpg') ||
      lowerPath.endsWith('.jpeg') ||
      lowerPath.endsWith('.webp') ||
      lowerPath.endsWith('.svg') ||
      lowerPath.endsWith('.ico') ||
      lowerPath.endsWith('.gif'))
  ) {
    return 'image';
  }

  if (
    isSameOrigin &&
    (lowerPath === '/sw.js' ||
      lowerPath === '/precache-manifest.json' ||
      lowerPath === '/offline-manifest.json' ||
      lowerPath === '/manifest.webmanifest')
  ) {
    return 'manifest';
  }

  if (
    isSameOrigin &&
    (lowerPath.startsWith('/assets/') ||
      lowerPath.endsWith('.js') ||
      lowerPath.endsWith('.css') ||
      lowerPath === '/' ||
      lowerPath === '/index.html')
  ) {
    return 'shell';
  }

  return 'bypass';
}

function getBucketNameForKind(kind) {
  if (kind === 'image') return CACHE_IMAGES;
  if (kind === 'media') return CACHE_MEDIA;
  if (kind === 'font') return CACHE_FONTS;
  return activeShellCacheName;
}

function isValidMediaContentType(contentType) {
  if (!contentType) return true;
  const normalized = contentType.split(';')[0].trim().toLowerCase();
  if (!normalized) return true;
  if (
    normalized.startsWith('text/') ||
    normalized === 'application/json' ||
    normalized === 'application/javascript' ||
    normalized === 'application/xml' ||
    normalized === 'application/xhtml+xml'
  ) {
    return false;
  }
  return (
    normalized.startsWith('audio/') ||
    normalized.startsWith('video/') ||
    normalized === 'application/octet-stream' ||
    normalized === 'binary/octet-stream'
  );
}

function inferMediaContentType(urlString, existingHeader) {
  const existing = (existingHeader || '').trim();
  const normalized = existing.split(';')[0].trim().toLowerCase();
  if (normalized.startsWith('audio/') || normalized.startsWith('video/')) {
    return existing;
  }
  const cleanPath = String(urlString || '').split('?')[0].split('#')[0].toLowerCase();
  if (cleanPath.endsWith('.mp3')) return 'audio/mpeg';
  if (cleanPath.endsWith('.mp4')) return 'video/mp4';
  if (cleanPath.endsWith('.m4a')) return 'audio/mp4';
  if (cleanPath.endsWith('.webm')) return 'audio/webm';
  if (cleanPath.endsWith('.wav')) return 'audio/wav';
  if (cleanPath.endsWith('.ogg')) return 'audio/ogg';
  return existing || 'application/octet-stream';
}

function isCacheableFullResponse(res, expectMedia) {
  if (!res) return false;
  // Never store 206 Partial Content (Cache.put throws on 206)
  if (res.status === 206) return false;
  if (res.type === 'opaque') return !expectMedia;
  if (res.status !== 200) return false;
  if (expectMedia && !isValidMediaContentType(res.headers.get('Content-Type'))) {
    return false;
  }
  return true;
}

async function broadcastToClients(message) {
  try {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage(message);
    }
  } catch {
    // Silent
  }
}

async function buildPartialRangeResponse(cachedResponse, rangeHeader, isHead, requestUrl) {
  // Opaque responses cannot have their body inspected/sliced; return directly as fallback
  if (!cachedResponse || cachedResponse.type === 'opaque') {
    return cachedResponse;
  }

  const rawContentType = cachedResponse.headers.get('Content-Type');
  if (!isValidMediaContentType(rawContentType)) {
    return null;
  }

  const fullBuffer = await cachedResponse.arrayBuffer();
  const totalSize = fullBuffer.byteLength;
  if (!Number.isFinite(totalSize) || totalSize <= 0) {
    return null;
  }

  const contentType = inferMediaContentType(requestUrl || cachedResponse.url, rawContentType);

  if (isHead && !rangeHeader) {
    return new Response(null, {
      status: 200,
      statusText: 'OK',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(totalSize),
        'Accept-Ranges': 'bytes',
      },
    });
  }

  if (!rangeHeader) {
    return new Response(fullBuffer, {
      status: 200,
      statusText: 'OK',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(totalSize),
        'Accept-Ranges': 'bytes',
      },
    });
  }

  const parsed = parseByteRange(rangeHeader, totalSize);
  if (!parsed) {
    return new Response(null, {
      status: 416,
      statusText: 'Range Not Satisfiable',
      headers: {
        'Content-Range': `bytes */${totalSize}`,
      },
    });
  }

  const sliced = fullBuffer.slice(parsed.start, parsed.end + 1);
  return new Response(isHead ? null : sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': contentType,
      'Content-Range': parsed.contentRange,
      'Content-Length': String(parsed.length),
      'Accept-Ranges': 'bytes',
    },
  });
}

async function fetchAndStoreUrl(cache, url, options) {
  const expectMedia = Boolean(options && options.expectMedia);
  const existing = await cache.match(url, { ignoreVary: true });
  if (existing) {
    if (!expectMedia || isCacheableFullResponse(existing, true)) {
      return true;
    }
    // Purge any poisoned non-media entry (e.g. HTML SPA fallback) so we re-fetch genuine audio/video
    await cache.delete(url, { ignoreVary: true }).catch(() => {});
  }

  const isCrossOrigin = new URL(url, self.location.origin).origin !== self.location.origin;

  // Prefer CORS 200 OK for cross-origin media/fonts so Range slicing & font CSS parsing work
  try {
    const fetchOpts = isCrossOrigin
      ? { mode: 'cors', credentials: 'omit', cache: 'default' }
      : { cache: 'default' };
    const response = await fetch(url, fetchOpts);
    if (isCacheableFullResponse(response, expectMedia)) {
      await cache.put(url, response.clone());
      return true;
    }
  } catch {
    // Fall through to no-cors fallback for non-media assets if CORS fails
  }

  if (isCrossOrigin && !(options && options.requireCors)) {
    try {
      const opaque = await fetch(url, { mode: 'no-cors', credentials: 'omit' });
      if (isCacheableFullResponse(opaque, false)) {
        await cache.put(url, opaque.clone());
        return true;
      }
    } catch {
      // Ignore offline/network failure gracefully
    }
  }

  return false;
}

async function cacheGoogleFontStylesheetAndFiles(fontCache, cssUrl) {
  try {
    let cssResponse = await fontCache.match(cssUrl, { ignoreVary: true });
    if (!cssResponse) {
      const fetched = await fetch(cssUrl, { mode: 'cors', credentials: 'omit' });
      if (isCacheableFullResponse(fetched)) {
        await fontCache.put(cssUrl, fetched.clone());
        cssResponse = fetched;
      }
    }
    if (!cssResponse || cssResponse.type === 'opaque') return;

    const cssText = await cssResponse.clone().text();
    const fontUrls = new Set();
    const regex = /url\((['"]?)(https:\/\/fonts\.gstatic\.com\/[^'")]+)\1\)/gi;
    let match = regex.exec(cssText);
    while (match) {
      fontUrls.add(match[2]);
      match = regex.exec(cssText);
    }

    for (const fontUrl of fontUrls) {
      await fetchAndStoreUrl(fontCache, fontUrl, { requireCors: false });
    }
  } catch {
    // Silent fallback
  }
}

async function waitWhileHeavyPaused() {
  let guard = 0;
  while (heavyMediaPaused && guard < 120) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    guard += 1;
  }
}

async function runProactivePrecache(forceRefreshManifest) {
  if (precacheRunning) {
    await broadcastToClients({ type: 'PRECACHE_STATUS', payload: lastPrecacheProgress });
    return;
  }
  precacheRunning = true;

  try {
    const metaCache = await caches.open(CACHE_META);
    let manifest = null;

    try {
      const res = await fetch('/precache-manifest.json', { cache: 'no-store' });
      if (res.ok) {
        manifest = await res.clone().json();
        await metaCache.put('/precache-manifest.json', res);
      }
    } catch {
      if (!forceRefreshManifest) {
        const cachedManifestRes = await metaCache.match('/precache-manifest.json');
        if (cachedManifestRes) {
          manifest = await cachedManifestRes.json();
        }
      }
    }

    if (!manifest) {
      precacheRunning = false;
      return;
    }

    if (typeof manifest.version === 'string' && manifest.version.length > 0) {
      activeShellCacheName = `${CACHE_SHELL_PREFIX}${manifest.version}`;
    }

    const shellCache = await caches.open(activeShellCacheName);
    const imageCache = await caches.open(CACHE_IMAGES);
    const mediaCache = await caches.open(CACHE_MEDIA);
    const fontCache = await caches.open(CACHE_FONTS);

    const shellUrls = Array.isArray(manifest.shellAssets) ? manifest.shellAssets : [];
    const fontUrls = Array.isArray(manifest.fontStylesheets) ? manifest.fontStylesheets : [];
    const imageUrls = Array.isArray(manifest.imageAssets) ? manifest.imageAssets : [];
    const sfxUrls = Array.isArray(manifest.sfxAssets) ? manifest.sfxAssets : [];
    const mediaUrls = Array.isArray(manifest.mediaAssets) ? manifest.mediaAssets : [];

    const totalCount =
      shellUrls.length + fontUrls.length + imageUrls.length + sfxUrls.length + mediaUrls.length;
    let cachedCount = 0;

    const emitProgress = async (status, mediaCached) => {
      lastPrecacheProgress = {
        status,
        cachedCount,
        totalCount,
        mediaCached,
        updatedAtMs: Date.now(),
      };
      await broadcastToClients({ type: 'PRECACHE_STATUS', payload: lastPrecacheProgress });
    };

    await emitProgress('precaching', false);

    // Phase 1: Core shell HTML + JS/CSS chunks (concurrency 2)
    for (let i = 0; i < shellUrls.length; i += 2) {
      const batch = shellUrls.slice(i, i + 2);
      await Promise.all(batch.map((url) => fetchAndStoreUrl(shellCache, url)));
      cachedCount += batch.length;
    }
    await emitProgress('precaching', false);

    // Phase 2: Google Fonts CSS + extracted woff2 files
    for (const cssUrl of fontUrls) {
      await cacheGoogleFontStylesheetAndFiles(fontCache, cssUrl);
      cachedCount += 1;
    }

    // Phase 3: All Photos, Friend PFPs, Receipts & Icons (concurrency 2)
    for (let i = 0; i < imageUrls.length; i += 2) {
      const batch = imageUrls.slice(i, i + 2);
      await Promise.all(batch.map((url) => fetchAndStoreUrl(imageCache, url)));
      cachedCount += batch.length;
    }
    await emitProgress('precaching', false);

    // Phase 4: UI SFX sounds (concurrency 2)
    for (let i = 0; i < sfxUrls.length; i += 2) {
      await waitWhileHeavyPaused();
      const batch = sfxUrls.slice(i, i + 2);
      await Promise.all(batch.map((url) => fetchAndStoreUrl(mediaCache, url, { expectMedia: true })));
      cachedCount += batch.length;
    }

    // Phase 5: Heavy Media (Origin Kiss MP3 -> Milky MP3 -> Stage 2 Intro Video MP4) sequentially (concurrency 1)
    let allCoreMediaCached = true;
    for (const mediaUrl of mediaUrls) {
      await waitWhileHeavyPaused();
      const ok = await fetchAndStoreUrl(mediaCache, mediaUrl, {
        requireCors: true,
        expectMedia: true,
      });
      if (!ok) {
        allCoreMediaCached = false;
      }
      cachedCount += 1;
      await emitProgress('precaching', false);
    }

    // Cleanup old versioned shell caches while preserving persistent image/media/font caches
    const allCacheNames = await caches.keys();
    await Promise.all(
      allCacheNames
        .filter((name) => name.startsWith(CACHE_SHELL_PREFIX) && name !== activeShellCacheName)
        .map((name) => caches.delete(name)),
    );

    await emitProgress('ready', allCoreMediaCached);
  } catch {
    // Never throw from background precache
  } finally {
    precacheRunning = false;
  }
}

// ============================================================================
// Closed-Tab Background Sync Fallback (Reads IndexedDB & commits via Firestore REST)
// ============================================================================

function openOfflineSyncDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE_WRITES)) {
        db.createObjectStore(IDB_STORE_WRITES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readAllQueuedWritesFromIdb(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_WRITES, 'readonly');
    const store = tx.objectStore(IDB_STORE_WRITES);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function deleteQueuedWriteFromIdb(db, id) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE_WRITES, 'readwrite');
    tx.objectStore(IDB_STORE_WRITES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => toFirestoreValue(item)) } };
  }
  return { stringValue: String(val) };
}

async function commitQueuedItemViaFirestoreRest(item) {
  const baseDocPrefix = `projects/${FIRESTORE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents`;
  const commitUrl = `https://firestore.googleapis.com/v1/${baseDocPrefix}:commit`;

  if (item.kind === 'time_capsule' && item.payload) {
    const p = item.payload;
    const docName = `${baseDocPrefix}/time_capsules/${encodeURIComponent(p.capsuleId)}`;
    const body = {
      writes: [
        {
          update: {
            name: docName,
            fields: {
              capsuleId: toFirestoreValue(p.capsuleId),
              category: toFirestoreValue(p.category),
              letter: toFirestoreValue(p.letter),
              capsuleNumber: toFirestoreValue(p.capsuleNumber),
              unlockDate: toFirestoreValue(p.unlockDate || '03 Dec 2027'),
              sealedAtMs: toFirestoreValue(p.sealedAtMs),
              sealedAtIST: toFirestoreValue(p.sealedAtIST),
              sessionId: toFirestoreValue(p.sessionId || 'direct_session'),
              deviceType: toFirestoreValue(p.deviceType || 'Tablet'),
            },
          },
          updateTransforms: [{ fieldPath: 'sealedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        },
      ],
    };
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    // 200 OK or 409/400 already exists => consider synced cleanly
    return res.ok || res.status === 409;
  }

  if (item.kind === 'developer_review' && item.payload) {
    const p = item.payload;
    const docName = `${baseDocPrefix}/developer_reviews/${encodeURIComponent(p.reviewId)}`;
    const body = {
      writes: [
        {
          update: {
            name: docName,
            fields: {
              reviewId: toFirestoreValue(p.reviewId),
              rating: toFirestoreValue(p.rating),
              isBonusRating: toFirestoreValue(Boolean(p.isBonusRating)),
              bestThings: toFirestoreValue(Array.isArray(p.bestThings) ? p.bestThings : []),
              message: toFirestoreValue(p.message || ''),
              noteNumber: toFirestoreValue(p.noteNumber),
              submittedAtMs: toFirestoreValue(p.submittedAtMs),
              submittedAtIST: toFirestoreValue(p.submittedAtIST),
              sessionId: toFirestoreValue(p.sessionId || 'direct_session'),
              deviceType: toFirestoreValue(p.deviceType || 'Tablet'),
              sessionTaplis: toFirestoreValue(p.sessionTaplis || 0),
            },
          },
          updateTransforms: [{ fieldPath: 'submittedAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        },
      ],
    };
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.ok || res.status === 409;
  }

  if (item.kind === 'tapli_delta' && item.payload) {
    const delta = Math.max(1, Math.min(500, Math.floor(item.payload.delta || 0)));
    const docName = `${baseDocPrefix}/site_config/tapli_counter`;
    const body = {
      writes: [
        {
          update: {
            name: docName,
            fields: {
              updatedAtMs: toFirestoreValue(Date.now()),
            },
          },
          updateMask: { fieldPaths: ['updatedAtMs'] },
          updateTransforms: [
            { fieldPath: 'totalTaplis', increment: { integerValue: String(delta) } },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      ],
    };
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.ok;
  }

  // Multi-chunk voice notes are flushed cleanly by the open window client using Firebase SDK
  return false;
}

async function handleBackgroundSyncFlush() {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (clients.length > 0) {
    for (const client of clients) {
      client.postMessage({ type: 'FLUSH_OFFLINE_QUEUE' });
    }
    return;
  }

  // Closed-tab Background Sync fallback: flush text capsules/reviews/taplis directly via Firestore REST
  try {
    const db = await openOfflineSyncDb();
    const items = await readAllQueuedWritesFromIdb(db);
    for (const item of items) {
      try {
        const ok = await commitQueuedItemViaFirestoreRest(item);
        if (ok) {
          await deleteQueuedWriteFromIdb(db, item.id);
        }
      } catch {
        // Retry on next sync or app open
      }
    }
    db.close();
  } catch {
    // Silent fallback
  }
}

// ============================================================================
// Service Worker Lifecycle Events
// ============================================================================

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        // Fetch fresh manifest on install so new JS/CSS shell bundles land in `morgan-shell-<version>`
        // immediately while leaving `morgan-media-v1` (video + audio) 100% intact.
        let shellUrls = [...CORE_INSTALL_ASSETS];
        try {
          const manifestRes = await fetch('/precache-manifest.json', { cache: 'no-store' });
          if (manifestRes && manifestRes.ok) {
            const metaCache = await caches.open(CACHE_META);
            await metaCache.put('/precache-manifest.json', manifestRes.clone());
            const manifest = await manifestRes.json();
            if (manifest && typeof manifest.version === 'string' && manifest.version) {
              activeShellCacheName = `${CACHE_SHELL_PREFIX}${manifest.version}`;
            }
            if (Array.isArray(manifest?.shellAssets) && manifest.shellAssets.length > 0) {
              shellUrls = Array.from(new Set([...shellUrls, ...manifest.shellAssets]));
            }
          }
        } catch {
          // Offline install fallback to core shell list
        }

        const shellCache = await caches.open(activeShellCacheName);
        await Promise.allSettled(
          shellUrls.map((url) => fetchAndStoreUrl(shellCache, url)),
        );
      } catch {
        // Never block install
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        // Clean only older shell caches (`morgan-shell-*`), preserving `morgan-media-v1`,
        // `morgan-images-v1`, `morgan-fonts-v1`, and `morgan-meta-v1`.
        await Promise.all(
          keys
            .filter(
              (k) =>
                k.startsWith(CACHE_SHELL_PREFIX) &&
                k !== activeShellCacheName,
            )
            .map((k) => caches.delete(k)),
        );
      } catch {
        // Silent
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
    return;
  }

  if (data.type === 'START_PROACTIVE_PRECACHE') {
    heavyMediaPaused = false;
    event.waitUntil(runProactivePrecache(Boolean(data.forceRefresh)));
    return;
  }

  if (data.type === 'PAUSE_HEAVY_PRECACHE') {
    heavyMediaPaused = true;
    return;
  }

  if (data.type === 'RESUME_HEAVY_PRECACHE') {
    heavyMediaPaused = false;
    if (!precacheRunning) {
      event.waitUntil(runProactivePrecache(false));
    }
    return;
  }

  if (data.type === 'REQUEST_PRECACHE_STATUS') {
    const source = event.source;
    if (source && typeof source.postMessage === 'function') {
      source.postMessage({ type: 'PRECACHE_STATUS', payload: lastPrecacheProgress });
    }
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === SYNC_TAG_FIREBASE) {
    event.waitUntil(handleBackgroundSyncFlush());
  } else if (event.tag === SYNC_TAG_PRECACHE) {
    event.waitUntil(runProactivePrecache(false));
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === SYNC_TAG_PRECACHE) {
    event.waitUntil(runProactivePrecache(true));
  }
});

// ============================================================================
// Fetch Handler (Offline-First with Range 206 Slicer & Fresh Navigation)
// ============================================================================

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return;
  }

  const strategy = classifyUrl(request.url, request.mode);
  if (strategy === 'bypass') {
    return;
  }

  // 0. SW script & PWA manifests: Always Network-First (no-store) so updates are detected immediately
  if (strategy === 'manifest') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request, { cache: 'no-store' });
          if (fresh && fresh.ok) {
            const metaCache = await caches.open(CACHE_META);
            await metaCache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          const metaCache = await caches.open(CACHE_META);
          const cachedMeta = await metaCache.match(request, { ignoreSearch: true });
          if (cachedMeta) return cachedMeta;
          const anyCached = await caches.match(request, { ignoreSearch: true });
          if (anyCached) return anyCached;
          return new Response('', { status: 503 });
        }
      })(),
    );
    return;
  }

  // 1. Navigation (HTML): Network-first with instant cached `/` fallback when offline
  if (strategy === 'navigation') {
    event.respondWith(
      (async () => {
        const parsed = new URL(request.url);
        const isOwnerOrSim =
          parsed.searchParams.get('pad_sim') === '1' ||
          parsed.searchParams.get('insights') === '9876';

        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok && !isOwnerOrSim) {
            const shellCache = await caches.open(activeShellCacheName);
            await shellCache.put('/', networkResponse.clone());
          }
          return networkResponse;
        } catch {
          // Offline / Airplane Mode: serve cached root SPA shell cleanly
          const shellCache = await caches.open(activeShellCacheName);
          const cachedExact = await shellCache.match(request, { ignoreSearch: true });
          if (cachedExact) return cachedExact;
          const cachedRoot = await shellCache.match('/');
          if (cachedRoot) return cachedRoot;
          const anyCachedRoot = await caches.match('/');
          if (anyCachedRoot) return anyCachedRoot;
          return new Response(
            '<!doctype html><html><body style="font-family:sans-serif;background:#FFF8FB;color:#3A1233;padding:32px;text-align:center;"><h2>Morgan is currently offline</h2><p>Connect once to sync your birthday world.</p></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
          );
        }
      })(),
    );
    return;
  }

  // 2. Media (Video MP4 + Audio MP3 + UI SFX): Cache-First with full HTTP 206 Range slicing
  if (strategy === 'media') {
    event.respondWith(
      (async () => {
        const rangeHeader = request.headers.get('range');
        const isHead = request.method === 'HEAD';
        const mediaCache = await caches.open(CACHE_MEDIA);
        const cached = await mediaCache.match(request.url, { ignoreVary: true });

        if (cached) {
          try {
            const ranged = await buildPartialRangeResponse(cached, rangeHeader, isHead, request.url);
            if (ranged) {
              return ranged;
            }
          } catch {
            // Fall through to purge corrupt entry and fetch live from network
          }
          await mediaCache.delete(request.url, { ignoreVary: true }).catch(() => {});
        }

        // Not yet in cache (or purged corrupt entry): fetch from network without breaking streaming
        try {
          const networkRes = await fetch(request);
          if (
            networkRes &&
            request.method === 'GET' &&
            isCacheableFullResponse(networkRes, true)
          ) {
            mediaCache.put(request.url, networkRes.clone()).catch(() => {});
          } else if (
            networkRes &&
            networkRes.status === 206 &&
            request.method === 'GET' &&
            !heavyMediaPaused &&
            isValidMediaContentType(networkRes.headers.get('Content-Type'))
          ) {
            // Silently populate full 200 OK copy in background so future offline playback works
            fetchAndStoreUrl(mediaCache, request.url, {
              requireCors: true,
              expectMedia: true,
            }).catch(() => {});
          }
          return networkRes;
        } catch {
          return new Response(null, { status: 503, statusText: 'Offline Media Unavailable' });
        }
      })(),
    );
    return;
  }

  // 3. Fonts, Images, and Shell JS/CSS Bundles: Cache-First with network backfill
  event.respondWith(
    (async () => {
      const bucketName = getBucketNameForKind(strategy);
      const cache = await caches.open(bucketName);
      const cached =
        (await cache.match(request, { ignoreVary: true })) ||
        (await caches.match(request, { ignoreVary: true }));

      if (cached) {
        return cached;
      }

      try {
        const networkRes = await fetch(request);
        if (isCacheableFullResponse(networkRes) && request.method === 'GET') {
          await cache.put(request, networkRes.clone());
          if (strategy === 'font' && request.url.includes('fonts.googleapis.com')) {
            cacheGoogleFontStylesheetAndFiles(cache, request.url).catch(() => {});
          }
        }
        return networkRes;
      } catch {
        // Fallback match ignoring query string (e.g. ?v=4 on icons/manifest)
        const fallback = await caches.match(request, { ignoreSearch: true, ignoreVary: true });
        if (fallback) return fallback;
        return new Response(null, { status: 503, statusText: 'Offline Asset Unavailable' });
      }
    })(),
  );
});
