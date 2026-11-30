import type { Unsubscribe } from 'firebase/firestore';

export const VAULT_CLAIM_TIMER_STORAGE_KEY = 'morgan_vault_100h_timer';
export const VAULT_CLAIM_DURATION_MS = 100 * 60 * 60 * 1000; // Exact 100 hours = 360,000,000 ms
export const VAULT_CLAIM_TIMER_COLLECTION = 'site_config';
export const VAULT_CLAIM_TIMER_DOC_ID = 'vault_claim_timer';

export interface VaultClaimTimerRecord {
  claimStartedAtMs: number;
  unlockAtMs: number;
}

export type VaultTimerPhaseState = 'ready' | 'counting' | 'unlocked';

export interface VaultTimerEvaluation {
  state: VaultTimerPhaseState;
  remainingMs: number;
  elapsedMs: number;
  totalDurationMs: number;
  hours: number;
  minutes: number;
  seconds: number;
  hoursStr: string;
  minsStr: string;
  secsStr: string;
  formattedHMS: string;
  progressPct: number;
  unlockISTLabel: string;
  compactAdminStatus: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/**
 * Formats an epoch timestamp into a crisp IST unlock label with strictly ZERO visible dashes:
 * e.g. "Unlocks on 07 Dec 2026 · 04:00 AM IST"
 */
export function formatVaultUnlockISTLabel(unlockAtMs: number): string {
  if (!Number.isFinite(unlockAtMs) || unlockAtMs <= 0) {
    return 'Unlocks soon · IST';
  }
  try {
    const datePart = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(unlockAtMs));
    const timePart = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(unlockAtMs));
    return `Unlocks on ${datePart} · ${timePart} IST`.replace(/[-–—]/g, ' ');
  } catch {
    return 'Unlocks after 100 hours · IST';
  }
}

export function createVaultClaimTimer(nowMs: number = Date.now()): VaultClaimTimerRecord {
  const safeStart = Math.floor(Number.isFinite(nowMs) ? nowMs : Date.now());
  return {
    claimStartedAtMs: safeStart,
    unlockAtMs: safeStart + VAULT_CLAIM_DURATION_MS,
  };
}

export function isValidVaultClaimTimerRecord(
  candidate: unknown,
): candidate is VaultClaimTimerRecord {
  if (!candidate || typeof candidate !== 'object') return false;
  const rec = candidate as Partial<VaultClaimTimerRecord>;
  return (
    typeof rec.claimStartedAtMs === 'number' &&
    Number.isFinite(rec.claimStartedAtMs) &&
    rec.claimStartedAtMs > 1700000000000 &&
    typeof rec.unlockAtMs === 'number' &&
    Number.isFinite(rec.unlockAtMs) &&
    rec.unlockAtMs >= rec.claimStartedAtMs
  );
}

/**
 * Evaluates the 3-state 100-Hour Gift Card Claim Timer:
 * - State A ('ready'): no active timer record yet
 * - State B ('counting'): claim started & nowMs < unlockAtMs
 * - State C ('unlocked'): claim started & nowMs >= unlockAtMs
 */
export function evaluateVaultTimerState(
  record: VaultClaimTimerRecord | null,
  nowMs: number = Date.now(),
): VaultTimerEvaluation {
  if (!record || !isValidVaultClaimTimerRecord(record)) {
    return {
      state: 'ready',
      remainingMs: VAULT_CLAIM_DURATION_MS,
      elapsedMs: 0,
      totalDurationMs: VAULT_CLAIM_DURATION_MS,
      hours: 100,
      minutes: 0,
      seconds: 0,
      hoursStr: '100',
      minsStr: '00',
      secsStr: '00',
      formattedHMS: '100 : 00 : 00',
      progressPct: 0,
      unlockISTLabel: '',
      compactAdminStatus: 'Not Claimed',
    };
  }

  const totalDurationMs = Math.max(1, record.unlockAtMs - record.claimStartedAtMs);
  const remainingMs = Math.max(0, record.unlockAtMs - nowMs);
  const elapsedMs = Math.max(0, Math.min(totalDurationMs, nowMs - record.claimStartedAtMs));
  const unlockISTLabel = formatVaultUnlockISTLabel(record.unlockAtMs);

  if (remainingMs <= 0) {
    return {
      state: 'unlocked',
      remainingMs: 0,
      elapsedMs: totalDurationMs,
      totalDurationMs,
      hours: 0,
      minutes: 0,
      seconds: 0,
      hoursStr: '00',
      minsStr: '00',
      secsStr: '00',
      formattedHMS: '00 : 00 : 00',
      progressPct: 100,
      unlockISTLabel,
      compactAdminStatus: 'Unlocked',
    };
  }

  const totalRemainingSec = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalRemainingSec / 3600);
  const minutes = Math.floor((totalRemainingSec % 3600) / 60);
  const seconds = totalRemainingSec % 60;

  const hoursStr = hours >= 100 ? String(hours) : pad2(hours);
  const minsStr = pad2(minutes);
  const secsStr = pad2(seconds);
  const rawPct = (elapsedMs / totalDurationMs) * 100;
  const progressPct = Math.max(0, Math.min(99.9, Number(rawPct.toFixed(1))));

  return {
    state: 'counting',
    remainingMs,
    elapsedMs,
    totalDurationMs,
    hours,
    minutes,
    seconds,
    hoursStr,
    minsStr,
    secsStr,
    formattedHMS: `${hoursStr} : ${minsStr} : ${secsStr}`,
    progressPct,
    unlockISTLabel,
    compactAdminStatus: `Counting Down: ${pad2(hours)}h ${minsStr}m`,
  };
}

export function readLocalVaultClaimTimer(
  storage?: StorageLike | null,
): VaultClaimTimerRecord | null {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return null;
  try {
    const raw = store.getItem(VAULT_CLAIM_TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidVaultClaimTimerRecord(parsed)
      ? {
          claimStartedAtMs: Math.floor(parsed.claimStartedAtMs),
          unlockAtMs: Math.floor(parsed.unlockAtMs),
        }
      : null;
  } catch {
    return null;
  }
}

export function writeLocalVaultClaimTimer(
  record: VaultClaimTimerRecord,
  storage?: StorageLike | null,
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(
      VAULT_CLAIM_TIMER_STORAGE_KEY,
      JSON.stringify({
        claimStartedAtMs: Math.floor(record.claimStartedAtMs),
        unlockAtMs: Math.floor(record.unlockAtMs),
      }),
    );
  } catch {
    // Ignore quota / private browsing errors
  }
}

export function clearLocalVaultClaimTimer(storage?: StorageLike | null): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.removeItem(VAULT_CLAIM_TIMER_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function parseTimerDocData(data: unknown): VaultClaimTimerRecord | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as { claimStartedAtMs?: unknown; unlockAtMs?: unknown };
  if (
    typeof d.claimStartedAtMs === 'number' &&
    Number.isFinite(d.claimStartedAtMs) &&
    typeof d.unlockAtMs === 'number' &&
    Number.isFinite(d.unlockAtMs)
  ) {
    const rec: VaultClaimTimerRecord = {
      claimStartedAtMs: Math.floor(d.claimStartedAtMs),
      unlockAtMs: Math.floor(d.unlockAtMs),
    };
    return isValidVaultClaimTimerRecord(rec) ? rec : null;
  }
  return null;
}

/**
 * Fetches the current `/site_config/vault_claim_timer` document cleanly (offline-safe).
 */
export async function fetchVaultClaimTimer(): Promise<{
  record: VaultClaimTimerRecord | null;
  source: 'firestore' | 'local' | 'none';
}> {
  const local = readLocalVaultClaimTimer();
  try {
    const [{ db }, { doc, getDoc }] = await Promise.all([
      import('../firebase'),
      import('firebase/firestore'),
    ]);
    if (!db) {
      return local ? { record: local, source: 'local' } : { record: null, source: 'none' };
    }
    const snap = await getDoc(doc(db, VAULT_CLAIM_TIMER_COLLECTION, VAULT_CLAIM_TIMER_DOC_ID));
    if (!snap.exists()) {
      return local ? { record: local, source: 'local' } : { record: null, source: 'none' };
    }
    const parsed = parseTimerDocData(snap.data());
    if (parsed) {
      writeLocalVaultClaimTimer(parsed);
      return { record: parsed, source: 'firestore' };
    }
    return local ? { record: local, source: 'local' } : { record: null, source: 'none' };
  } catch {
    return local ? { record: local, source: 'local' } : { record: null, source: 'none' };
  }
}

/**
 * Real-time Firestore listener for `/site_config/vault_claim_timer`.
 * If an admin resets or instant-unlocks the timer, connected devices sync live!
 */
export function subscribeToVaultClaimTimer(
  onUpdate: (record: VaultClaimTimerRecord | null, existsInCloud: boolean) => void,
  onError?: (error: unknown) => void,
): () => void {
  let active = true;
  let unsub: Unsubscribe | null = null;

  void (async () => {
    try {
      const [{ db }, { doc, onSnapshot }] = await Promise.all([
        import('../firebase'),
        import('firebase/firestore'),
      ]);
      if (!active || !db) return;
      const ref = doc(db, VAULT_CLAIM_TIMER_COLLECTION, VAULT_CLAIM_TIMER_DOC_ID);
      unsub = onSnapshot(
        ref,
        (snap) => {
          if (!active) return;
          if (!snap.exists()) {
            onUpdate(null, false);
            return;
          }
          const parsed = parseTimerDocData(snap.data());
          if (parsed) {
            writeLocalVaultClaimTimer(parsed);
          }
          onUpdate(parsed, true);
        },
        (err) => {
          onError?.(err);
        },
      );
    } catch (err) {
      onError?.(err);
    }
  })();

  return () => {
    active = false;
    if (unsub) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
  };
}

/**
 * Persists a freshly started 100-hour claim timer locally first, then syncs to Firestore
 * `/site_config/vault_claim_timer`. If a document already exists in Firestore, returns the
 * authoritative cloud record (preventing accidental timer restarts across devices).
 */
export async function startVaultClaimTimerInCloud(
  record: VaultClaimTimerRecord,
): Promise<{ ok: boolean; syncedToCloud: boolean; record: VaultClaimTimerRecord }> {
  writeLocalVaultClaimTimer(record);

  try {
    const [{ db }, { doc, getDoc, serverTimestamp, setDoc }] = await Promise.all([
      import('../firebase'),
      import('firebase/firestore'),
    ]);
    if (!db) {
      return { ok: true, syncedToCloud: false, record };
    }

    const ref = doc(db, VAULT_CLAIM_TIMER_COLLECTION, VAULT_CLAIM_TIMER_DOC_ID);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const cloudRecord = parseTimerDocData(existingSnap.data());
      if (cloudRecord) {
        writeLocalVaultClaimTimer(cloudRecord);
        return { ok: true, syncedToCloud: true, record: cloudRecord };
      }
    }

    await setDoc(ref, {
      claimStartedAtMs: Math.floor(record.claimStartedAtMs),
      unlockAtMs: Math.floor(record.unlockAtMs),
      updatedAt: serverTimestamp(),
      updatedAtMs: Date.now(),
    });

    return { ok: true, syncedToCloud: true, record };
  } catch {
    return { ok: true, syncedToCloud: false, record };
  }
}

/**
 * Owner-only action: deletes `/site_config/vault_claim_timer` & clears local storage
 * so the vault returns to State A ("Not Claimed").
 */
export async function ownerResetVaultClaimTimer(): Promise<void> {
  clearLocalVaultClaimTimer();
  const [{ db }, { deleteDoc, doc }] = await Promise.all([
    import('../firebase'),
    import('firebase/firestore'),
  ]);
  if (!db) throw new Error('Firestore is not initialized.');
  await deleteDoc(doc(db, VAULT_CLAIM_TIMER_COLLECTION, VAULT_CLAIM_TIMER_DOC_ID));
}

/**
 * Owner-only action: sets `unlockAtMs` to immediately unlocked (`claimStartedAtMs` in the past,
 * `unlockAtMs = now - 1000`) so the gift card code reveals immediately without waiting 100 hours.
 */
export async function ownerInstantUnlockVaultClaimTimer(
  existingRecord?: VaultClaimTimerRecord | null,
): Promise<VaultClaimTimerRecord> {
  const now = Date.now();
  const claimStartedAtMs =
    existingRecord && existingRecord.claimStartedAtMs <= now - 2000
      ? Math.floor(existingRecord.claimStartedAtMs)
      : Math.floor(now - VAULT_CLAIM_DURATION_MS - 1000);
  const unlockAtMs = Math.max(claimStartedAtMs, Math.floor(now - 1000));
  const nextRecord: VaultClaimTimerRecord = { claimStartedAtMs, unlockAtMs };

  writeLocalVaultClaimTimer(nextRecord);

  const [{ db }, { doc, serverTimestamp, setDoc }] = await Promise.all([
    import('../firebase'),
    import('firebase/firestore'),
  ]);
  if (!db) throw new Error('Firestore is not initialized.');

  await setDoc(doc(db, VAULT_CLAIM_TIMER_COLLECTION, VAULT_CLAIM_TIMER_DOC_ID), {
    claimStartedAtMs,
    unlockAtMs,
    updatedAt: serverTimestamp(),
    updatedAtMs: now,
  });

  return nextRecord;
}
