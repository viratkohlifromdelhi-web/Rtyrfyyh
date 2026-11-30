import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export const VOICE_NOTES_COLLECTION = 'developer_voice_notes';
export const VOICE_NOTE_SYNC_COLLECTION = 'site_config';
export const VOICE_NOTE_SYNC_DOC_ID = 'voice_note_sync';
export const VOICE_NOTE_SYNC_MAX_IDS = 100;
export const VOICE_NOTE_CHUNK_BYTES = 360_000;
export const VOICE_NOTE_UPLOAD_BATCH_SIZE = 2;
export const VOICE_NOTE_AUDIO_BITRATE = 128_000;
export const VOICE_NOTE_RETRY_DELAYS_MS = [600, 1500, 3000] as const;
export const VOICE_NOTE_STUDIO_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  sampleRate: { ideal: 48000 },
  channelCount: { ideal: 1 },
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};
export const VOICE_NOTE_MAX_TITLE_LEN = 80;
export const VOICE_NOTE_MAX_CHUNKS = 200;
export const VOICE_NOTE_MAX_BYTES = VOICE_NOTE_CHUNK_BYTES * VOICE_NOTE_MAX_CHUNKS;
export const VOICE_NOTE_LOCAL_RECEIPTS_KEY = 'bauni_sent_voice_notes';

export interface VoiceNoteDeletionSyncState {
  deletedNoteIds: string[];
  clearedBeforeMs: number;
  fromCache?: boolean;
}

export type VoiceNoteDeviceType = 'Mobile' | 'Tablet' | 'Desktop';

export interface VoiceNoteMetaRecord {
  noteId: string;
  title: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  chunkCount: number;
  deviceType: VoiceNoteDeviceType;
  createdAtMs: number;
}

export interface LocalSentVoiceNoteReceipt {
  noteId: string;
  title: string;
  durationSec: number;
  sizeBytes: number;
  createdAtMs: number;
  sentAtIST: string;
}

export interface ChunkSliceRange {
  index: number;
  chunkId: string;
  start: number;
  end: number;
}

export function createVoiceNoteId(nowMs: number = Date.now(), randomSuffix?: string): string {
  const suffix =
    randomSuffix ??
    Math.random()
      .toString(36)
      .slice(2, 8)
      .replace(/[^a-z0-9]/gi, '0')
      .padEnd(6, '0');
  const safeSuffix = suffix.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'note01';
  return `vn_${Math.max(0, Math.floor(nowMs))}_${safeSuffix}`;
}

export function formatChunkIndexId(index: number): string {
  const clamped = Math.max(0, Math.floor(index));
  return String(clamped).padStart(4, '0');
}

/**
 * Formats recording duration without any dashes:
 * - Under 60 min: MM:SS (e.g. "00:05", "14:32")
 * - 60 min or more: H:MM:SS (e.g. "1:04:19")
 */
export function formatVoiceDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatAudioFileSize(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 1 : 2)} MB`;
}

/**
 * Strips visible dashes and clamps optional voice note title to 80 characters.
 */
export function sanitizeVoiceNoteTitle(raw: string): string {
  return raw
    .replace(/[—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, VOICE_NOTE_MAX_TITLE_LEN);
}

export function resolveAudioFileExtension(mimeType: string): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('mp4') || lower.includes('m4a') || lower.includes('aac')) return 'm4a';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('wav')) return 'wav';
  return 'webm';
}

export function buildVoiceNoteDownloadFilename(
  title: string,
  noteId: string,
  mimeType: string,
): string {
  const ext = resolveAudioFileExtension(mimeType);
  const cleanTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const base = cleanTitle || noteId.replace(/[^a-zA-Z0-9_]/g, '') || 'morgan_voice_note';
  return `${base}.${ext}`;
}

export function computeChunkSliceRanges(
  totalBytes: number,
  chunkBytes: number = VOICE_NOTE_CHUNK_BYTES,
): ChunkSliceRange[] {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return [];
  const safeChunkSize = Math.max(1, Math.floor(chunkBytes));
  const ranges: ChunkSliceRange[] = [];
  let index = 0;
  for (let start = 0; start < totalBytes; start += safeChunkSize) {
    const end = Math.min(totalBytes, start + safeChunkSize);
    ranges.push({
      index,
      chunkId: formatChunkIndexId(index),
      start,
      end,
    });
    index += 1;
  }
  return ranges;
}

/**
 * Safe binary -> base64 encoder working identically in browser & Node.js without call-stack overflow.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const step = 0x4000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + step));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Safe base64 -> binary decoder working identically in browser & Node.js.
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    const buf = Buffer.from(base64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Stitches ordered base64 Firestore chunks back into a single Uint8Array audio payload.
 */
export function stitchBase64ChunksToUint8Array(
  chunks: ReadonlyArray<{ index: number; data: string }>,
): Uint8Array {
  const ordered = [...chunks].sort((a, b) => a.index - b.index);
  const decoded = ordered.map((c) => base64ToUint8Array(c.data));
  const totalLen = decoded.reduce((acc, part) => acc + part.byteLength, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of decoded) {
    merged.set(part, offset);
    offset += part.byteLength;
  }
  return merged;
}

/**
 * Selects optimal studio-quality MediaRecorder MIME type in strict preference order:
 * 1. audio/webm;codecs=opus (Chrome/Android/Redmi Pad 2 Pro studio Opus)
 * 2. audio/mp4;codecs=mp4a.40.2 (Safari/iOS studio AAC)
 * 3. audio/webm
 * 4. audio/mp4
 */
export function pickBestSupportedAudioMimeType(
  isTypeSupported?: (mime: string) => boolean,
): string {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : null);
  if (!checker) return '';

  const candidates = [
    'audio/webm;codecs=opus',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/webm',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (checker(mime)) return mime;
    } catch {
      // Try next candidate
    }
  }
  return '';
}

export function isAlreadyExistsFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '').toLowerCase() : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : '';
  return code === 'already-exists' || msg.includes('already-exists') || msg.includes('already exists');
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Resilient retry wrapper with exponential backoff (600ms, 1500ms, 3000ms) for
 * parent metadata and chunk writes. Treats `already-exists` cleanly when opted in
 * so interrupted retries never collide with `allow update: if false`.
 */
export async function runWithRetryBackoff<T>(
  operation: (attemptIndex: number) => Promise<T>,
  options?: {
    retryDelaysMs?: readonly number[];
    sleepFn?: (ms: number) => Promise<void>;
    treatAlreadyExistsAsSuccess?: boolean;
  },
): Promise<T | undefined> {
  const delays = options?.retryDelaysMs ?? VOICE_NOTE_RETRY_DELAYS_MS;
  const sleepFn = options?.sleepFn ?? defaultSleep;
  const treatAlreadyExists = options?.treatAlreadyExistsAsSuccess ?? false;

  let lastError: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (err) {
      if (treatAlreadyExists && isAlreadyExistsFirestoreError(err)) {
        return undefined;
      }
      lastError = err;
      if (attempt < delays.length) {
        await sleepFn(delays[attempt]);
      }
    }
  }
  throw lastError;
}

export function detectVoiceNoteDeviceType(userAgent?: string): VoiceNoteDeviceType {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');
  if (/iPad|Tablet|PlayBook|Silk|2509BRP2DI|Redmi Pad/i.test(ua)) return 'Tablet';
  if (/Mobi|Android|iPhone|iPod/i.test(ua)) return 'Mobile';
  return 'Desktop';
}

export function formatVoiceNoteISTTimestamp(ms: number): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const parts = formatter.formatToParts(new Date(ms));
    const lookup = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const day = lookup('day');
    const month = lookup('month');
    const year = lookup('year');
    const hour = lookup('hour');
    const minute = lookup('minute');
    const dayPeriod = lookup('dayPeriod').toUpperCase();
    return `${day} ${month} ${year} · ${hour}:${minute} ${dayPeriod} IST`.replace(/[—–-]/g, ' ');
  } catch {
    return '03 Dec 2026 · IST';
  }
}

export function readLocalSentVoiceNotes(): LocalSentVoiceNoteReceipt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(VOICE_NOTE_LOCAL_RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is LocalSentVoiceNoteReceipt => Boolean(item && typeof item.noteId === 'string'))
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function writeLocalSentVoiceNotes(receipts: LocalSentVoiceNoteReceipt[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = receipts.slice(0, 20);
    if (trimmed.length === 0) {
      window.localStorage.removeItem(VOICE_NOTE_LOCAL_RECEIPTS_KEY);
    } else {
      window.localStorage.setItem(VOICE_NOTE_LOCAL_RECEIPTS_KEY, JSON.stringify(trimmed));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function appendLocalSentVoiceNote(
  receipt: LocalSentVoiceNoteReceipt,
): LocalSentVoiceNoteReceipt[] {
  const existing = readLocalSentVoiceNotes().filter((item) => item.noteId !== receipt.noteId);
  const next = [receipt, ...existing].slice(0, 20);
  writeLocalSentVoiceNotes(next);
  return next;
}

/**
 * Pure helper: reconciles local sent voice note receipts against live Firestore deletion
 * tombstones while strictly protecting any voice notes still waiting in the IndexedDB offline outbox.
 */
export function reconcileLocalSentVoiceNotes(
  receipts: LocalSentVoiceNoteReceipt[],
  syncState: Pick<VoiceNoteDeletionSyncState, 'deletedNoteIds' | 'clearedBeforeMs'>,
  pendingOfflineNoteIds: ReadonlySet<string> = new Set(),
): {
  nextReceipts: LocalSentVoiceNoteReceipt[];
  removedNoteIds: string[];
  changed: boolean;
} {
  const deletedSet = new Set(
    Array.isArray(syncState.deletedNoteIds)
      ? syncState.deletedNoteIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [],
  );
  const clearedBefore =
    typeof syncState.clearedBeforeMs === 'number' &&
    Number.isFinite(syncState.clearedBeforeMs) &&
    syncState.clearedBeforeMs > 0
      ? syncState.clearedBeforeMs
      : 0;

  const nextReceipts: LocalSentVoiceNoteReceipt[] = [];
  const removedNoteIds: string[] = [];

  for (const receipt of receipts) {
    // Never drop notes that are still queued locally for offline upload!
    if (pendingOfflineNoteIds.has(receipt.noteId)) {
      nextReceipts.push(receipt);
      continue;
    }
    const isDeletedById = deletedSet.has(receipt.noteId);
    const isClearedByCutoff = clearedBefore > 0 && receipt.createdAtMs <= clearedBefore;
    if (isDeletedById || isClearedByCutoff) {
      removedNoteIds.push(receipt.noteId);
    } else {
      nextReceipts.push(receipt);
    }
  }

  return {
    nextReceipts,
    removedNoteIds,
    changed: removedNoteIds.length > 0,
  };
}

export function removeLocalSentVoiceNotes(
  noteIdsToRemove?: string[],
  clearedBeforeMs = 0,
): LocalSentVoiceNoteReceipt[] {
  const current = readLocalSentVoiceNotes();
  const { nextReceipts, changed } = reconcileLocalSentVoiceNotes(current, {
    deletedNoteIds: noteIdsToRemove ?? [],
    clearedBeforeMs,
  });
  if (changed) {
    writeLocalSentVoiceNotes(nextReceipts);
  }
  return nextReceipts;
}

export async function uploadVoiceNoteToFirestore(params: {
  blob: Blob;
  durationSec: number;
  title: string;
  onProgress?: (pct: number) => void;
  existingNoteId?: string;
  existingCreatedAtMs?: number;
}): Promise<VoiceNoteMetaRecord> {
  if (!db) {
    throw new Error('Cloud database is unavailable right now.');
  }

  const buffer = await params.blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const sizeBytes = bytes.byteLength;
  if (sizeBytes <= 0) {
    throw new Error('Recording is empty. Please record or pick a valid audio clip.');
  }
  if (sizeBytes > VOICE_NOTE_MAX_BYTES) {
    throw new Error('Audio file is larger than 72 MB. Try a slightly shorter clip.');
  }

  const slices = computeChunkSliceRanges(sizeBytes, VOICE_NOTE_CHUNK_BYTES);
  if (slices.length === 0 || slices.length > VOICE_NOTE_MAX_CHUNKS) {
    throw new Error('Audio clip exceeded maximum chunk count.');
  }

  const nowMs = params.existingCreatedAtMs ?? Date.now();
  const noteId = params.existingNoteId || createVoiceNoteId(nowMs);
  const cleanTitle = sanitizeVoiceNoteTitle(params.title);
  const mimeType = (params.blob.type || 'audio/webm').slice(0, 80);
  const safeDurationSec = Math.max(1, Math.min(86400, Math.round(params.durationSec || 1)));
  const deviceType = detectVoiceNoteDeviceType();

  params.onProgress?.(5);

  const parentPath = `${VOICE_NOTES_COLLECTION}/${noteId}`;
  try {
    await runWithRetryBackoff(
      () =>
        setDoc(doc(db!, VOICE_NOTES_COLLECTION, noteId), {
          noteId,
          title: cleanTitle,
          mimeType,
          durationSec: safeDurationSec,
          sizeBytes,
          chunkCount: slices.length,
          deviceType,
          createdAt: serverTimestamp(),
          createdAtMs: nowMs,
        }),
      { treatAlreadyExistsAsSuccess: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, parentPath);
  }

  params.onProgress?.(12);

  let uploadedCount = 0;
  for (let i = 0; i < slices.length; i += VOICE_NOTE_UPLOAD_BATCH_SIZE) {
    const batchSlices = slices.slice(i, i + VOICE_NOTE_UPLOAD_BATCH_SIZE);
    await Promise.all(
      batchSlices.map(async (slice) => {
        const chunkBytes = bytes.subarray(slice.start, slice.end);
        const base64Data = uint8ArrayToBase64(chunkBytes);
        const chunkPath = `${VOICE_NOTES_COLLECTION}/${noteId}/chunks/${slice.chunkId}`;
        try {
          await runWithRetryBackoff(
            () =>
              setDoc(doc(db!, VOICE_NOTES_COLLECTION, noteId, 'chunks', slice.chunkId), {
                index: slice.index,
                data: base64Data,
                createdAt: serverTimestamp(),
              }),
            { treatAlreadyExistsAsSuccess: true },
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, chunkPath);
        }
        uploadedCount += 1;
        const pct = Math.min(99, 12 + Math.round((uploadedCount / slices.length) * 87));
        params.onProgress?.(pct);
      }),
    );
  }

  params.onProgress?.(100);

  return {
    noteId,
    title: cleanTitle,
    mimeType,
    durationSec: safeDurationSec,
    sizeBytes,
    chunkCount: slices.length,
    deviceType,
    createdAtMs: nowMs,
  };
}

export function subscribeToOwnerVoiceNotes(
  onUpdate: (notes: VoiceNoteMetaRecord[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  if (!db) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, VOICE_NOTES_COLLECTION),
    orderBy('createdAtMs', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: VoiceNoteMetaRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const deviceType: VoiceNoteDeviceType =
          d.deviceType === 'Mobile' || d.deviceType === 'Tablet' || d.deviceType === 'Desktop'
            ? d.deviceType
            : 'Mobile';
        return {
          noteId: typeof d.noteId === 'string' ? d.noteId : docSnap.id,
          title: typeof d.title === 'string' ? sanitizeVoiceNoteTitle(d.title) : '',
          mimeType: typeof d.mimeType === 'string' && d.mimeType ? d.mimeType : 'audio/webm',
          durationSec: typeof d.durationSec === 'number' ? d.durationSec : 0,
          sizeBytes: typeof d.sizeBytes === 'number' ? d.sizeBytes : 0,
          chunkCount: typeof d.chunkCount === 'number' ? d.chunkCount : 1,
          deviceType,
          createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
        };
      });
      onUpdate(rows);
    },
    (error) => {
      onError?.(error);
    },
  );
}

export async function loadOwnerVoiceNoteAudioBlob(note: VoiceNoteMetaRecord): Promise<Blob> {
  if (!db) {
    throw new Error('Firestore is unavailable.');
  }
  const chunksPath = `${VOICE_NOTES_COLLECTION}/${note.noteId}/chunks`;
  try {
    const snap = await getDocs(collection(db, VOICE_NOTES_COLLECTION, note.noteId, 'chunks'));
    const rawChunks: Array<{ index: number; data: string }> = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (typeof d.index === 'number' && typeof d.data === 'string') {
        rawChunks.push({ index: d.index, data: d.data });
      }
    });
    if (rawChunks.length === 0) {
      throw new Error('No audio chunks found for this voice note.');
    }
    const merged = stitchBase64ChunksToUint8Array(rawChunks);
    const bufferCopy = new ArrayBuffer(merged.byteLength);
    new Uint8Array(bufferCopy).set(merged);
    return new Blob([bufferCopy], { type: note.mimeType || 'audio/webm' });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, chunksPath);
    throw error;
  }
}

/**
 * Publishes PII-free deletion tombstones to `/site_config/voice_note_sync` so Anamika's
 * live page immediately prunes deleted test notes from her Sent Voice Notes list & localStorage.
 */
export async function publishVoiceNoteDeletionSync(params: {
  deletedNoteId?: string;
  clearedBeforeMs?: number;
}): Promise<void> {
  if (!db) return;
  try {
    const syncRef = doc(db, VOICE_NOTE_SYNC_COLLECTION, VOICE_NOTE_SYNC_DOC_ID);
    let prevIds: string[] = [];
    let prevClearedBeforeMs = 0;

    try {
      const existingSnap = await getDoc(syncRef);
      if (existingSnap.exists()) {
        const d = existingSnap.data();
        if (Array.isArray(d?.deletedNoteIds)) {
          prevIds = d.deletedNoteIds.filter(
            (id): id is string => typeof id === 'string' && id.length >= 4 && id.length <= 128,
          );
        }
        if (typeof d?.clearedBeforeMs === 'number' && Number.isFinite(d.clearedBeforeMs)) {
          prevClearedBeforeMs = Math.max(0, Math.floor(d.clearedBeforeMs));
        }
      }
    } catch {
      // Proceed cleanly even if doc does not exist yet
    }

    const nextIds = params.deletedNoteId
      ? [params.deletedNoteId, ...prevIds.filter((id) => id !== params.deletedNoteId)].slice(
          0,
          VOICE_NOTE_SYNC_MAX_IDS,
        )
      : prevIds.slice(0, VOICE_NOTE_SYNC_MAX_IDS);

    const nextClearedBeforeMs =
      typeof params.clearedBeforeMs === 'number' && Number.isFinite(params.clearedBeforeMs)
        ? Math.max(prevClearedBeforeMs, Math.floor(params.clearedBeforeMs))
        : prevClearedBeforeMs;

    await setDoc(syncRef, {
      deletedNoteIds: nextIds,
      clearedBeforeMs: nextClearedBeforeMs,
      updatedAt: serverTimestamp(),
      updatedAtMs: Math.floor(Date.now()),
    });
  } catch {
    // Non-fatal: never block the actual voice note deletion
  }
}

/**
 * Real-time listener on `/site_config/voice_note_sync` for the main site so deleted
 * voice notes disappear on both Admin Panel and Main Site without requiring a reload.
 */
export function subscribeToVoiceNoteSync(
  onSync: (state: VoiceNoteDeletionSyncState) => void,
): Unsubscribe {
  if (!db) return () => {};
  const syncRef = doc(db, VOICE_NOTE_SYNC_COLLECTION, VOICE_NOTE_SYNC_DOC_ID);
  return onSnapshot(
    syncRef,
    (snap) => {
      const fromCache = Boolean(snap.metadata?.fromCache);
      if (!snap.exists()) return;
      const d = snap.data();
      const deletedNoteIds = Array.isArray(d?.deletedNoteIds)
        ? d.deletedNoteIds.filter(
            (id): id is string => typeof id === 'string' && id.length >= 4 && id.length <= 128,
          )
        : [];
      const clearedBeforeMs =
        typeof d?.clearedBeforeMs === 'number' && Number.isFinite(d.clearedBeforeMs)
          ? Math.max(0, Math.floor(d.clearedBeforeMs))
          : 0;
      onSync({ deletedNoteIds, clearedBeforeMs, fromCache });
    },
    () => {
      // Silent offline/permission fallback so main site never surfaces errors
    },
  );
}

export async function deleteOwnerVoiceNote(
  noteId: string,
  options?: { skipSyncPublish?: boolean },
): Promise<void> {
  if (!db) {
    throw new Error('Firestore is unavailable.');
  }
  const chunksPath = `${VOICE_NOTES_COLLECTION}/${noteId}/chunks`;
  try {
    const snap = await getDocs(collection(db, VOICE_NOTES_COLLECTION, noteId, 'chunks'));
    const chunkDocs = snap.docs;
    for (let i = 0; i < chunkDocs.length; i += 400) {
      const batch = writeBatch(db);
      for (const chunkDoc of chunkDocs.slice(i, i + 400)) {
        batch.delete(chunkDoc.ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, chunksPath);
  }

  try {
    await deleteDoc(doc(db, VOICE_NOTES_COLLECTION, noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${VOICE_NOTES_COLLECTION}/${noteId}`);
  }

  removeLocalSentVoiceNotes([noteId]);
  if (!options?.skipSyncPublish) {
    await publishVoiceNoteDeletionSync({ deletedNoteId: noteId });
  }
}

export async function wipeAllOwnerVoiceNotes(): Promise<number> {
  if (!db) {
    throw new Error('Firestore is unavailable.');
  }
  const notesSnap = await getDocs(collection(db, VOICE_NOTES_COLLECTION));
  for (const noteDoc of notesSnap.docs) {
    await deleteOwnerVoiceNote(noteDoc.id, { skipSyncPublish: true });
  }
  const clearedBeforeMs = Math.floor(Date.now());
  removeLocalSentVoiceNotes(undefined, clearedBeforeMs);
  await publishVoiceNoteDeletionSync({ clearedBeforeMs });
  return notesSnap.docs.length;
}
