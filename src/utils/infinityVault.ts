/**
 * Pure domain constants, hardcoded Flipkart e-Gift Card details, 60fps orbital math,
 * cinematic disintegration helpers, and localStorage persistence for
 * "The Infinity Gift Vault" section.
 */

export const VAULT_STORAGE_KEY = 'morgan_vault_claimed_v2';
export const LEGACY_VAULT_STORAGE_KEY = 'morgan_infinity_vault_v1';
export const SUMMARY_CONSUMED_KEY = 'morgan_summary_consumed_v1';
export const VAULT_CUSTOM_CODE_STORAGE_KEY = 'infinity_vault_custom_code_v1';
export const VAULT_CLAIM_RESET_EVENT = 'morgan-vault-claim-reset';

/** Hardcoded permanent Flipkart Gift Card details (ZERO visible dashes) */
export const FLIPKART_GIFT_CARD_CODE_RAW = '6000170575099229';
export const FLIPKART_GIFT_CARD_CODE_DISPLAY = '6000 1705 7509 9229';
export const FLIPKART_GIFT_CARD_PIN = '299955';
export const FLIPKART_GIFT_CARD_BRAND = 'Flipkart';

export const VAULT_CUSTOM_CODE_MIN_LEN = 16;
export const VAULT_CUSTOM_CODE_MAX_LEN = 20;
export const RIGGED_GIFT_VALUE = 250;
export const RIGGED_GIFT_DISPLAY = '₹250';
export const CLAIMED_DATE_LABEL = '03 Dec 2026';

export const PRIZE_POOL_TIERS = ['₹50', '₹100', '₹150', '₹250', '₹500', '₹1,000'] as const;

export const ORBIT_BASE_SPEED_RAD = 1.05; // smooth regal orbital rotation
export const ORBIT_STOP_DURATION_SEC = 1.4;
export const MAX_VAULT_DT_SEC = 0.05;

/** 5.2-second 3-phase cinematic stones-to-dust timeline (ms) */
export const DISINTEGRATION_PHASE1_END_MS = 1400; // 0.0s -> 1.4s gather + filaments + fracture cracks
export const DISINTEGRATION_PHASE2_END_MS = 4100; // 1.4s -> 4.1s (2.7s) slow-motion edge-inward erosion
export const DISINTEGRATION_TOTAL_MS = 5200; // 4.1s -> 5.2s golden bloom coalescence

export type InfinityStoneId = 'space' | 'mind' | 'reality' | 'power' | 'time' | 'soul';

export interface InfinityStoneSpec {
  id: InfinityStoneId;
  name: string;
  core: string;
  bodyStart: string;
  bodyEnd: string;
  darkEdge: string;
  aura: string;
  glow: string;
  sparkColor: string;
  dustPalette: readonly [string, string, string, string];
}

export const INFINITY_STONES: readonly InfinityStoneSpec[] = [
  {
    id: 'space',
    name: 'Space Stone',
    core: '#EFF6FF',
    bodyStart: '#3B82F6',
    bodyEnd: '#1D4ED8',
    darkEdge: '#0B1D51',
    aura: '#3B82F6',
    glow: 'rgba(59, 130, 246, 0.72)',
    sparkColor: '#BFDBFE',
    dustPalette: ['#EFF6FF', '#93C5FD', '#3B82F6', '#1D4ED8'],
  },
  {
    id: 'mind',
    name: 'Mind Stone',
    core: '#FEFCE8',
    bodyStart: '#FACC15',
    bodyEnd: '#CA8A04',
    darkEdge: '#5E3B00',
    aura: '#FACC15',
    glow: 'rgba(250, 204, 21, 0.72)',
    sparkColor: '#FEF08A',
    dustPalette: ['#FEFCE8', '#FDE047', '#FACC15', '#CA8A04'],
  },
  {
    id: 'reality',
    name: 'Reality Stone',
    core: '#FEF2F2',
    bodyStart: '#EF4444',
    bodyEnd: '#B91C1C',
    darkEdge: '#450A0A',
    aura: '#EF4444',
    glow: 'rgba(239, 68, 68, 0.72)',
    sparkColor: '#FCA5A5',
    dustPalette: ['#FEF2F2', '#F87171', '#EF4444', '#B91C1C'],
  },
  {
    id: 'power',
    name: 'Power Stone',
    core: '#FAF5FF',
    bodyStart: '#A855F7',
    bodyEnd: '#7E22CE',
    darkEdge: '#2E1065',
    aura: '#A855F7',
    glow: 'rgba(168, 85, 247, 0.72)',
    sparkColor: '#E9D5FF',
    dustPalette: ['#FAF5FF', '#D8B4FE', '#A855F7', '#7E22CE'],
  },
  {
    id: 'time',
    name: 'Time Stone',
    core: '#ECFDF5',
    bodyStart: '#10B981',
    bodyEnd: '#047857',
    darkEdge: '#022C22',
    aura: '#10B981',
    glow: 'rgba(16, 185, 129, 0.72)',
    sparkColor: '#A7F3D0',
    dustPalette: ['#ECFDF5', '#6EE7B7', '#10B981', '#047857'],
  },
  {
    id: 'soul',
    name: 'Soul Stone',
    core: '#FFF7ED',
    bodyStart: '#F97316',
    bodyEnd: '#C2410C',
    darkEdge: '#431407',
    aura: '#F97316',
    glow: 'rgba(249, 115, 22, 0.72)',
    sparkColor: '#FED7AA',
    dustPalette: ['#FFF7ED', '#FDBA74', '#F97316', '#C2410C'],
  },
] as const;

export interface VaultClaimRecord {
  claimed: boolean;
  code: string;
  pin: string;
  stoneName: string;
  stoneId: InfinityStoneId;
  claimedOn: string;
  claimedAtMs: number;
}

export interface OneTimeSummaryGiftData {
  value: string;
  code: string;
  stoneId: InfinityStoneId;
  stoneName: string;
  stoneColor: string;
  stoneGlow: string;
}

export interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  initialSize: number;
  alpha: number;
  lifeSec: number;
  maxLifeSec: number;
  color: string;
  phase: number;
  curlFreq: number;
  curlAmp: number;
  delaySec: number;
  kind?: 'mote' | 'shard' | 'ember';
  rotation?: number;
  rotSpeed?: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function clampVaultDt(dtMs: number): number {
  if (!Number.isFinite(dtMs) || dtMs <= 0) return 0.001;
  return Math.min(Math.max(dtMs / 1000, 0.001), MAX_VAULT_DT_SEC);
}

/**
 * Normalizes alphanumeric gift card codes: uppercase + whitespace stripped.
 */
export function sanitizeVaultGiftCode(raw: string): string {
  return raw.toUpperCase().replace(/\s+/g, '');
}

/**
 * Validator for 16 to 20 uppercase alphanumeric characters (A-Z, 0-9).
 */
export function isValidVaultGiftCode(raw: string): boolean {
  const clean = sanitizeVaultGiftCode(raw);
  return /^[A-Z0-9]{16,20}$/.test(clean);
}

/**
 * Formats a 16-20 char alphanumeric code into clean 4-character space-separated groups
 * (e.g. "6000 1705 7509 9229") with ZERO visible dashes.
 */
export function formatVaultGiftCodeDisplay(raw: string): string {
  const clean = sanitizeVaultGiftCode(raw);
  if (/^[A-Z0-9]{16,20}$/.test(clean)) {
    const groups: string[] = [];
    for (let i = 0; i < clean.length; i += 4) {
      groups.push(clean.slice(i, i + 4));
    }
    return groups.join(' ');
  }
  return raw.replace(/\s*[-–—]\s*/g, ' · ').trim();
}

/**
 * Returns the exact raw string copied to the clipboard (zero spaces, zero dashes).
 */
export function getRawCopyableVaultCode(raw: string): string {
  const clean = sanitizeVaultGiftCode(raw);
  if (/^[A-Z0-9]{16,20}$/.test(clean)) {
    return clean;
  }
  return raw.replace(/\s*[-–—]\s*/g, ' · ').trim();
}

export function readLocalCustomVaultCode(storage?: StorageLike | null): string | null {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return null;
  try {
    const raw = store.getItem(VAULT_CUSTOM_CODE_STORAGE_KEY);
    if (!raw) return null;
    const clean = sanitizeVaultGiftCode(raw);
    return isValidVaultGiftCode(clean) ? clean : null;
  } catch {
    return null;
  }
}

export function writeLocalCustomVaultCode(
  code: string | null,
  storage?: StorageLike | null,
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    if (!code) {
      store.removeItem(VAULT_CUSTOM_CODE_STORAGE_KEY);
      return;
    }
    const clean = sanitizeVaultGiftCode(code);
    if (isValidVaultGiftCode(clean)) {
      store.setItem(VAULT_CUSTOM_CODE_STORAGE_KEY, clean);
    } else {
      store.removeItem(VAULT_CUSTOM_CODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export function resolveVaultRewardValue(_stoneId: InfinityStoneId): number {
  return RIGGED_GIFT_VALUE;
}

export function getStoneById(stoneId: InfinityStoneId): InfinityStoneSpec {
  return INFINITY_STONES.find((s) => s.id === stoneId) ?? INFINITY_STONES[0];
}

export function computeStoppingAngularVelocity(
  elapsedSec: number,
  startSpeedRad = ORBIT_BASE_SPEED_RAD,
  durationSec = ORBIT_STOP_DURATION_SEC,
): number {
  if (durationSec <= 0) return 0;
  const u = Math.max(0, Math.min(1, elapsedSec / durationSec));
  return startSpeedRad * Math.pow(1 - u, 3);
}

/**
 * Computes (x, y) pixel offset from ring center for stone `index` (0..5)
 * at orbital angle `baseAngleRad`.
 */
export function computeStoneOrbitPosition(
  index: number,
  baseAngleRad: number,
  radiusPx: number,
): { x: number; y: number } {
  const angle = baseAngleRad + (index * Math.PI * 2) / INFINITY_STONES.length - Math.PI / 2;
  return {
    x: Math.cos(angle) * radiusPx,
    y: Math.sin(angle) * radiusPx,
  };
}

/**
 * Spawns luminous color-tinted ash motes, crystalline micro-shards, and glowing golden embers
 * for the slow-motion edge-inward stone disintegration.
 */
export function spawnStoneDustParticles(params: {
  cx: number;
  cy: number;
  spreadPx: number;
  count: number;
  palette: readonly string[];
  intensity?: 'unselected' | 'chosen';
  rng?: () => number;
}): DustParticle[] {
  const rng = params.rng ?? Math.random;
  const isChosen = params.intensity === 'chosen';
  const out: DustParticle[] = [];
  const goldenEmbers = ['#FFF8DC', '#FDE68A', '#F59E0B', '#FBBF24'];

  for (let i = 0; i < params.count; i++) {
    const angle = rng() * Math.PI * 2;
    // Bias initial spawn toward the outer ring so erosion reads edge-inward
    const radialNorm = 0.25 + Math.pow(rng(), 0.65) * 0.85;
    const dist = radialNorm * params.spreadPx;
    const x = params.cx + Math.cos(angle) * dist;
    const y = params.cy + Math.sin(angle) * dist;

    const roll = rng();
    const kind: 'mote' | 'shard' | 'ember' =
      roll < 0.26 ? 'ember' : roll < 0.54 ? 'shard' : 'mote';

    const driftUp = isChosen ? 34 + rng() * 68 : 26 + rng() * 58;
    const vx = 18 + rng() * 52 + Math.cos(angle) * (kind === 'shard' ? 22 : 10);
    const vy = -driftUp + (rng() - 0.5) * 16;

    const initialSize =
      kind === 'shard'
        ? 2.2 + rng() * 3.4
        : kind === 'ember'
          ? 1.6 + rng() * 2.8
          : 1.3 + rng() * 2.4;

    // Long, lush slow-motion lifetime across Phase 2 & Phase 3
    const maxLifeSec = kind === 'ember' ? 1.85 + rng() * 1.15 : 1.45 + rng() * 1.05;
    // Outer particles detach first, inner core erodes later
    const erosionDelay = (1 - Math.min(1, radialNorm)) * 0.95 + rng() * 0.35;
    const color =
      kind === 'ember'
        ? goldenEmbers[Math.floor(rng() * goldenEmbers.length)] ?? '#FDE68A'
        : params.palette[Math.floor(rng() * params.palette.length)] ?? '#FFFFFF';

    out.push({
      x,
      y,
      vx,
      vy,
      size: initialSize,
      initialSize,
      alpha: 1,
      lifeSec: 0,
      maxLifeSec,
      color,
      phase: rng() * Math.PI * 2,
      curlFreq: 1.8 + rng() * 3.2,
      curlAmp: 16 + rng() * 28,
      delaySec: erosionDelay,
      kind,
      rotation: rng() * Math.PI * 2,
      rotSpeed: (rng() - 0.5) * 6.5,
    });
  }

  return out;
}

/**
 * Advances all active dust particles by `dtSec` along curl-noise / sine-wave ribbons
 * and prunes faded particles (`alpha <= 0`).
 */
export function stepDustParticles(particles: DustParticle[], dtSec: number): DustParticle[] {
  const next: DustParticle[] = [];
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (p.delaySec > 0) {
      p.delaySec = Math.max(0, p.delaySec - dtSec);
      next.push(p);
      continue;
    }

    p.lifeSec += dtSec;
    if (p.lifeSec >= p.maxLifeSec) {
      continue;
    }

    const u = p.lifeSec / p.maxLifeSec;
    const windCurlX =
      Math.sin(p.lifeSec * p.curlFreq + p.phase) * p.curlAmp +
      Math.cos(p.lifeSec * p.curlFreq * 0.55 + p.phase * 1.4) * (p.curlAmp * 0.45);
    const windCurlY =
      Math.cos(p.lifeSec * (p.curlFreq * 0.78) + p.phase) * (p.curlAmp * 0.42);

    p.x += (p.vx + windCurlX) * dtSec;
    p.y += (p.vy + windCurlY) * dtSec;

    // Weightless diagonal upward-right drift
    p.vy -= 14 * dtSec;
    p.vx += 10 * dtSec;

    if (typeof p.rotation === 'number' && typeof p.rotSpeed === 'number') {
      p.rotation += p.rotSpeed * dtSec;
    }

    p.alpha = Math.max(0, Math.pow(1 - u, 1.3));
    p.size = Math.max(0.3, p.initialSize * (1 - u * 0.68));

    if (p.alpha > 0.01) {
      next.push(p);
    }
  }
  return next;
}

export function buildHardcodedFlipkartClaimRecord(
  stoneId: InfinityStoneId = 'reality',
  claimedAtMs: number = Date.now(),
): VaultClaimRecord {
  const stone = getStoneById(stoneId);
  return {
    claimed: true,
    code: FLIPKART_GIFT_CARD_CODE_RAW,
    pin: FLIPKART_GIFT_CARD_PIN,
    stoneId: stone.id,
    stoneName: stone.name,
    claimedOn: CLAIMED_DATE_LABEL,
    claimedAtMs,
  };
}

export function readVaultClaim(storage?: StorageLike | null): VaultClaimRecord | null {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return null;
  try {
    const rawV2 = store.getItem(VAULT_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<VaultClaimRecord>;
      if (parsed && parsed.claimed === true) {
        const validStoneId = INFINITY_STONES.some((s) => s.id === parsed.stoneId)
          ? (parsed.stoneId as InfinityStoneId)
          : 'reality';
        return {
          claimed: true,
          code: FLIPKART_GIFT_CARD_CODE_RAW,
          pin: FLIPKART_GIFT_CARD_PIN,
          stoneId: validStoneId,
          stoneName: getStoneById(validStoneId).name,
          claimedOn:
            typeof parsed.claimedOn === 'string' && parsed.claimedOn
              ? parsed.claimedOn
              : CLAIMED_DATE_LABEL,
          claimedAtMs:
            typeof parsed.claimedAtMs === 'number' && Number.isFinite(parsed.claimedAtMs)
              ? parsed.claimedAtMs
              : Date.now(),
        };
      }
    }

    // Seamless one-way upgrade if a legacy v1 claim existed
    const rawLegacy = store.getItem(LEGACY_VAULT_STORAGE_KEY);
    if (rawLegacy) {
      const parsedLegacy = JSON.parse(rawLegacy) as Partial<VaultClaimRecord>;
      if (parsedLegacy && parsedLegacy.claimed === true) {
        const validStoneId = INFINITY_STONES.some((s) => s.id === parsedLegacy.stoneId)
          ? (parsedLegacy.stoneId as InfinityStoneId)
          : 'reality';
        const upgraded = buildHardcodedFlipkartClaimRecord(validStoneId, Date.now());
        store.setItem(VAULT_STORAGE_KEY, JSON.stringify(upgraded));
        return upgraded;
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function writeVaultClaim(record: VaultClaimRecord, storage?: StorageLike | null): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    const normalized: VaultClaimRecord = {
      ...record,
      claimed: true,
      code: FLIPKART_GIFT_CARD_CODE_RAW,
      pin: FLIPKART_GIFT_CARD_PIN,
    };
    store.setItem(VAULT_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export function clearVaultClaim(storage?: StorageLike | null): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.removeItem(VAULT_STORAGE_KEY);
    store.removeItem(LEGACY_VAULT_STORAGE_KEY);
    store.removeItem('morgan_vault_claim_timer_v1');
  } catch {
    // Ignore storage restrictions
  }
  if (!storage && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(VAULT_CLAIM_RESET_EVENT));
    } catch {
      // Ignore event dispatch issues
    }
  }
}

export function isSummaryConsumed(storage?: StorageLike | null): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    return store.getItem(SUMMARY_CONSUMED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function consumeOneTimeSummary(storage?: StorageLike | null): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return true;
  try {
    if (store.getItem(SUMMARY_CONSUMED_KEY) === 'true') {
      return false;
    }
    store.setItem(SUMMARY_CONSUMED_KEY, 'true');
    return true;
  } catch {
    return true;
  }
}

export function clearSummaryConsumed(storage?: StorageLike | null): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.removeItem(SUMMARY_CONSUMED_KEY);
  } catch {
    // Ignore storage restrictions
  }
}
