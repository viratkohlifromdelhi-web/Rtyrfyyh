/**
 * Pure, framework-agnostic core logic for Morgan's Full Offline-First PWA Engine:
 * - Spec-compliant HTTP byte-Range parsing for offline <video> and <audio> 206 playback
 * - Request URL classification (never caching Firebase/Auth/Geo APIs)
 * - Offline Firestore write queue item contracts, Tapli delta merging, and retry backoff
 * - Zero-dash warm pastel status messaging
 */

export const OFFLINE_SYNC_TAG = 'morgan-offline-firebase-sync';
export const OFFLINE_PRECACHE_SYNC_TAG = 'morgan-precache-refresh';

export const OFFLINE_CACHE_NAMES = {
  shell: 'morgan-shell-v5',
  images: 'morgan-images-v1',
  media: 'morgan-media-v1',
  fonts: 'morgan-fonts-v1',
} as const;

export const INTRO_VIDEO_REMOTE_URL =
  'https://res.cloudinary.com/yloczgpk/video/upload/Sabrina_Carpenter_Kissing_Screen_Wallpaper_4K_HD.mp4';

export type OfflineRequestStrategy =
  | 'bypass'
  | 'navigation'
  | 'shell'
  | 'image'
  | 'media'
  | 'font';

export interface ParsedByteRange {
  valid: boolean;
  start: number;
  end: number;
  length: number;
  contentRange: string;
}

/**
 * Parses an HTTP `Range: bytes=start-end` header against a known total byte length.
 * Supports explicit bounds (`bytes=0-1023`), open-ended (`bytes=1024-`), and suffix (`bytes=-512`).
 */
export function parseByteRangeHeader(
  rangeHeader: string | null | undefined,
  totalSize: number,
): ParsedByteRange {
  if (!rangeHeader || !Number.isFinite(totalSize) || totalSize <= 0) {
    return { valid: false, start: 0, end: 0, length: 0, contentRange: '' };
  }

  const trimmed = rangeHeader.trim();
  const match = /^bytes=(\d*)-(\d*)$/i.exec(trimmed);
  if (!match) {
    return { valid: false, start: 0, end: 0, length: 0, contentRange: '' };
  }

  const rawStart = match[1];
  const rawEnd = match[2];
  const safeTotal = Math.floor(totalSize);

  let start = 0;
  let end = safeTotal - 1;

  if (rawStart === '' && rawEnd === '') {
    return { valid: false, start: 0, end: 0, length: 0, contentRange: '' };
  }

  if (rawStart === '') {
    // Suffix byte range: bytes=-500 (last 500 bytes)
    const suffixLength = Number.parseInt(rawEnd, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return { valid: false, start: 0, end: 0, length: 0, contentRange: '' };
    }
    start = Math.max(0, safeTotal - suffixLength);
    end = safeTotal - 1;
  } else {
    start = Number.parseInt(rawStart, 10);
    end = rawEnd === '' ? safeTotal - 1 : Math.min(safeTotal - 1, Number.parseInt(rawEnd, 10));
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= safeTotal ||
    end < start
  ) {
    return { valid: false, start: 0, end: 0, length: 0, contentRange: '' };
  }

  const length = end - start + 1;
  return {
    valid: true,
    start,
    end,
    length,
    contentRange: `bytes ${start}-${end}/${safeTotal}`,
  };
}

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

/**
 * Classifies a GET request URL into the exact offline Service Worker routing bucket.
 * Strictly bypasses all Firebase/Firestore/Auth/Geo-IP API calls and non-HTTP schemes.
 */
export function classifyOfflineRequestUrl(
  urlString: string,
  appOrigin: string,
  requestMode: string = 'cors',
): OfflineRequestStrategy {
  let parsed: URL;
  try {
    parsed = new URL(urlString, appOrigin);
  } catch {
    return 'bypass';
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'bypass';
  }

  const hostAndPath = `${parsed.hostname}${parsed.pathname}`.toLowerCase();
  for (const pattern of BYPASS_HOST_PATTERNS) {
    if (hostAndPath.includes(pattern)) {
      return 'bypass';
    }
  }

  // Never cache Vite HMR / websocket / dev-only internal endpoints
  if (
    parsed.pathname.startsWith('/@vite') ||
    parsed.pathname.startsWith('/@react-refresh') ||
    parsed.pathname.startsWith('/__vite')
  ) {
    return 'bypass';
  }

  const isSameOrigin = parsed.origin === appOrigin;

  if (requestMode === 'navigate' && isSameOrigin) {
    // Owner simulator / insights dashboard should still load online without overwriting main shell
    return 'navigation';
  }

  if (
    parsed.hostname === 'fonts.googleapis.com' ||
    parsed.hostname === 'fonts.gstatic.com'
  ) {
    return 'font';
  }

  const lowerPath = parsed.pathname.toLowerCase();

  // Media assets: Cloudinary Intro Video, local MP3s, jsDelivr SFX MP3s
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
    (lowerPath.startsWith('/assets/') ||
      lowerPath.endsWith('.js') ||
      lowerPath.endsWith('.css') ||
      lowerPath.endsWith('.webmanifest') ||
      lowerPath === '/precache-manifest.json' ||
      lowerPath === '/' ||
      lowerPath === '/index.html')
  ) {
    return 'shell';
  }

  return 'bypass';
}

export type OfflineQueueKind =
  | 'time_capsule'
  | 'developer_review'
  | 'voice_note'
  | 'tapli_delta';

export interface OfflineTimeCapsuleQueuePayload {
  capsuleId: string;
  category: string;
  letter: string;
  capsuleNumber: number;
  unlockDate: string;
  sealedAtMs: number;
  sealedAtIST: string;
  sessionId: string;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
}

export interface OfflineDeveloperReviewQueuePayload {
  reviewId: string;
  rating: number;
  isBonusRating: boolean;
  bestThings: string[];
  message: string;
  noteNumber: number;
  submittedAtMs: number;
  submittedAtIST: string;
  sessionId: string;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  sessionTaplis: number;
}

export interface OfflineVoiceNoteQueuePayload {
  noteId: string;
  title: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  createdAtMs: number;
  /** Stored natively as Blob in IndexedDB (or base64 string if fallback used) */
  audioBlob?: Blob;
  audioBase64?: string;
}

export interface OfflineTapliDeltaQueuePayload {
  delta: number;
  updatedAtMs: number;
}

export type OfflineQueueItem =
  | {
      id: string;
      kind: 'time_capsule';
      createdAtMs: number;
      attempts: number;
      payload: OfflineTimeCapsuleQueuePayload;
    }
  | {
      id: string;
      kind: 'developer_review';
      createdAtMs: number;
      attempts: number;
      payload: OfflineDeveloperReviewQueuePayload;
    }
  | {
      id: string;
      kind: 'voice_note';
      createdAtMs: number;
      attempts: number;
      payload: OfflineVoiceNoteQueuePayload;
    }
  | {
      id: string;
      kind: 'tapli_delta';
      createdAtMs: number;
      attempts: number;
      payload: OfflineTapliDeltaQueuePayload;
    };

export interface OfflinePrecacheProgress {
  status: 'idle' | 'precaching' | 'paused' | 'ready';
  cachedCount: number;
  totalCount: number;
  mediaCached: boolean;
  updatedAtMs: number;
}

export interface OfflineBannerViewModel {
  visible: boolean;
  tone: 'offline' | 'syncing' | 'synced';
  label: string;
}

/**
 * Pure guard preventing proactive precaching inside `?pad_sim=1`, `?insights=9876`,
 * or nested simulator iframes.
 */
export function shouldRunProactivePrecache(params: {
  isTopWindow: boolean;
  search: string;
}): boolean {
  if (!params.isTopWindow) return false;
  try {
    const query = new URLSearchParams(params.search || '');
    if (query.get('pad_sim') === '1') return false;
    if (query.get('insights') === '9876') return false;
  } catch {
    // Ignore malformed query string
  }
  return true;
}

/**
 * Merges an incoming offline Tapli delta into an existing pending Tapli delta,
 * keeping total batched increments strictly positive and safe.
 */
export function mergeTapliQueueDelta(existingDelta: number, additionalDelta: number): number {
  const safeExisting = Number.isFinite(existingDelta) && existingDelta > 0 ? Math.floor(existingDelta) : 0;
  const safeAdd = Number.isFinite(additionalDelta) && additionalDelta > 0 ? Math.floor(additionalDelta) : 0;
  return safeExisting + safeAdd;
}

/**
 * Exponential retry backoff (clamped between 1.5s and 60s) for offline queue flush retries.
 */
export function computeRetryDelayMs(attempts: number): number {
  const safeAttempts = Math.max(0, Math.min(10, Math.floor(attempts)));
  return Math.min(60_000, Math.round(1_500 * Math.pow(2, safeAttempts)));
}

/**
 * Strips any accidental ASCII/typographic dashes so rendered offline status badges
 * strictly uphold the zero-visible-dash rule.
 */
export function stripVisibleDashes(text: string): string {
  return text.replace(/[—–-]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Computes the minimal, non-intrusive warm pastel offline banner state.
 * Strictly hidden during normal online browsing with zero pending writes.
 */
export function formatOfflineBannerViewModel(params: {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  justSyncedCount: number;
  offlineReady: boolean;
}): OfflineBannerViewModel {
  if (!params.isOnline) {
    if (params.pendingCount > 0) {
      const noun = params.pendingCount === 1 ? 'memory' : 'memories';
      return {
        visible: true,
        tone: 'offline',
        label: stripVisibleDashes(
          `Offline Mode · ${params.pendingCount} ${noun} saved to sync later 💌`,
        ),
      };
    }
    return {
      visible: true,
      tone: 'offline',
      label: stripVisibleDashes(
        params.offlineReady
          ? 'Offline Mode · All memories ready ✨'
          : 'Offline Mode · Viewing cached memories ✨',
      ),
    };
  }

  if (params.isSyncing && params.pendingCount > 0) {
    const noun = params.pendingCount === 1 ? 'memory' : 'memories';
    return {
      visible: true,
      tone: 'syncing',
      label: stripVisibleDashes(`Syncing ${params.pendingCount} saved ${noun}...`),
    };
  }

  if (params.justSyncedCount > 0) {
    const noun = params.justSyncedCount === 1 ? 'memory' : 'memories';
    return {
      visible: true,
      tone: 'synced',
      label: stripVisibleDashes(`${params.justSyncedCount} saved ${noun} synced ✨`),
    };
  }

  return {
    visible: false,
    tone: 'synced',
    label: '',
  };
}

/**
 * Detects whether a thrown error is likely an offline / network connectivity failure
 * (safe to queue in IndexedDB for automatic Background Sync) rather than a schema/permission rejection.
 */
export function isNetworkOrOfflineError(error: unknown, isNavigatorOnline: boolean): boolean {
  if (!isNavigatorOnline) return true;
  if (!error) return false;
  const raw =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : JSON.stringify(error);
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('permission_denied')) {
    return false;
  }
  return (
    lower.includes('offline') ||
    lower.includes('unavailable') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('timeout') ||
    lower.includes('deadline-exceeded') ||
    lower.includes('could not reach cloud firestore')
  );
}

/**
 * Builds a deduplicated, priority-ordered precache plan from manifest sections:
 * 1. Shell (HTML/JS/CSS) -> 2. Fonts -> 3. Photos & Icons -> 4. Audio & SFX -> 5. Intro Video
 */
export function buildOrderedPrecachePlan(manifest: {
  shellAssets?: readonly string[];
  fontStylesheets?: readonly string[];
  imageAssets?: readonly string[];
  mediaAssets?: readonly string[];
  sfxAssets?: readonly string[];
}): {
  lightAssets: Array<{ url: string; bucket: 'shell' | 'font' | 'image' }>;
  heavyMediaAssets: Array<{ url: string; bucket: 'media' }>;
} {
  const seen = new Set<string>();
  const lightAssets: Array<{ url: string; bucket: 'shell' | 'font' | 'image' }> = [];
  const heavyMediaAssets: Array<{ url: string; bucket: 'media' }> = [];

  const pushLight = (urls: readonly string[] | undefined, bucket: 'shell' | 'font' | 'image') => {
    if (!urls) return;
    for (const url of urls) {
      if (!url || seen.has(url)) continue;
      seen.add(url);
      lightAssets.push({ url, bucket });
    }
  };

  pushLight(manifest.shellAssets, 'shell');
  pushLight(manifest.fontStylesheets, 'font');
  pushLight(manifest.imageAssets, 'image');

  const combinedMedia = [...(manifest.sfxAssets ?? []), ...(manifest.mediaAssets ?? [])];
  for (const url of combinedMedia) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    heavyMediaAssets.push({ url, bucket: 'media' });
  }

  return { lightAssets, heavyMediaAssets };
}

/**
 * Validates that a cached or network media response is genuine audio/video (and not an
 * accidental HTML SPA fallback or JSON error body that would silently break `<audio>`/`<video>`).
 */
export function isValidMediaContentType(contentType: string | null | undefined): boolean {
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

/**
 * Infers a reliable MIME type for cached media responses when a static host omits
 * or generalizes the Content-Type header (preventing iOS/Android decode failures).
 */
export function inferMediaContentType(
  urlString: string,
  existingHeader: string | null | undefined,
): string {
  const existing = (existingHeader || '').trim();
  const normalized = existing.split(';')[0].trim().toLowerCase();
  if (normalized.startsWith('audio/') || normalized.startsWith('video/')) {
    return existing;
  }
  const cleanPath = urlString.split('?')[0].split('#')[0].toLowerCase();
  if (cleanPath.endsWith('.mp3')) return 'audio/mpeg';
  if (cleanPath.endsWith('.mp4')) return 'video/mp4';
  if (cleanPath.endsWith('.m4a')) return 'audio/mp4';
  if (cleanPath.endsWith('.webm')) return 'audio/webm';
  if (cleanPath.endsWith('.wav')) return 'audio/wav';
  if (cleanPath.endsWith('.ogg')) return 'audio/ogg';
  return existing || 'application/octet-stream';
}

