export type GestureMode =
  | 'idle'
  | 'pending'
  | 'head_pat'
  | 'long_press_hug'
  | 'drag'
  | 'pinch_mega';

export type ModinoClosetAccessory =
  | 'auto'
  | 'party_hat'
  | 'sunglasses'
  | 'pink_bow'
  | 'cozy_scarf'
  | 'golden_crown';

export type ModinoSectionProp =
  | 'none'
  | 'case_file'
  | 'tapli_arena'
  | 'time_capsule'
  | 'cake_hero';

export type ModinoHeadgear =
  | 'none'
  | 'party_hat'
  | 'sunglasses'
  | 'pink_bow'
  | 'cozy_scarf'
  | 'golden_crown'
  | 'nightcap'
  | 'detective_glasses'
  | 'tapli_helmet'
  | 'time_capsule_envelope';

export type ModinoSnackId = 'cake' | 'strawberry' | 'carrot';
export type ModinoSpecialEyes = 'none' | 'purr' | 'dizzy' | 'wink_selfie';
export type ModinoEarTwitch = 'none' | 'left' | 'right';
export type ModinoBroadcastAct = 'none' | 'megaphone' | 'whisper' | 'tease';

export interface ModinoCatchStar {
  id: number;
  x: number;
  y: number;
  size: number;
  delayMs: number;
  popped: boolean;
}

export interface ModinoCustomParticle {
  id: number;
  symbol: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  rotateDeg: number;
  durationMs: number;
  delayMs: number;
  sizePx: number;
  color: string;
}

export interface PointerVelocitySample {
  x: number;
  y: number;
  t: number;
}

export interface FlingFrameState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounceCount: number;
}

export interface FlingBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface FlingStepResult {
  next: FlingFrameState;
  hitAxis: 'none' | 'horizontal' | 'vertical' | 'both';
  speed: number;
}

export const MODINO_XP_STORAGE_KEY = 'morgan_modino_xp';
export const MODINO_CLOSET_STORAGE_KEY = 'morgan_modino_closet';
export const MODINO_CROWN_UNLOCKED_KEY = 'morgan_modino_crown_unlocked';
export const MODINO_HEADPHONES_STORAGE_KEY = 'morgan_modino_headphones';

export const MODINO_HEAD_PAT_MAX_REL_Y = 0.42;
export const MODINO_HEAD_PAT_RATIO = 1.6;
export const MODINO_HEAD_PAT_BAND_PX = 50;
export const MODINO_HEAD_PAT_REVERSALS_REQUIRED = 2;

export const MODINO_EAR_TUG_MAX_REL_Y = 0.35;
export const MODINO_EAR_LEFT_MAX_REL_X = 0.36;
export const MODINO_EAR_RIGHT_MIN_REL_X = 0.64;

export const MODINO_HUG_CHARGE_START_MS = 350;
export const MODINO_HUG_BURST_MS = 1800;

export const MODINO_FLING_SPEED_THRESHOLD = 0.65;
export const MODINO_FLING_STOP_SPEED = 0.12;
export const MODINO_FLING_MAX_BOUNCES = 3;
export const MODINO_FLING_MAX_MS = 1600;
export const MODINO_FLING_RESTITUTION = -0.72;
export const MODINO_FLING_FRICTION_PER_16MS = 0.988;

export const MODINO_PINCH_SCALE_THRESHOLD = 1.35;
export const MODINO_MEGA_SCALE = 1.85;
export const MODINO_MEGA_DURATION_MS = 5000;

export const MODINO_PEEK_MIN_MS = 45_000;
export const MODINO_PEEK_MAX_MS = 65_000;

export const MODINO_CATCH_STARS_COUNT = 5;
export const MODINO_CATCH_STARS_DURATION_MS = 7000;

export const MODINO_SHAKE_THRESHOLD = 22;
export const MODINO_SHAKE_COOLDOWN_MS = 10_000;

export const MODINO_XP_REWARDS = {
  head_pat: 10,
  long_press_hug: 15,
  feed_snack: 12,
  catch_stars_win: 25,
  selfie: 6,
  balloon_ride: 6,
  ear_tug: 4,
  mega_modino: 8,
  peek_found: 5,
} as const;

export const MODINO_SNACKS: ReadonlyArray<{
  id: ModinoSnackId;
  emoji: string;
  label: string;
  crumbColors: readonly string[];
}> = [
  {
    id: 'cake',
    emoji: '🍰',
    label: 'Cake',
    crumbColors: ['#F9A8D4', '#FDE68A', '#FFFBEB'],
  },
  {
    id: 'strawberry',
    emoji: '🍓',
    label: 'Strawberry',
    crumbColors: ['#FB7185', '#FDA4AF', '#86EFAC'],
  },
  {
    id: 'carrot',
    emoji: '🥕',
    label: 'Carrot',
    crumbColors: ['#FDBA74', '#FB923C', '#86EFAC'],
  },
];

export const MODINO_CLOSET_ORDER: readonly ModinoClosetAccessory[] = [
  'auto',
  'party_hat',
  'sunglasses',
  'pink_bow',
  'cozy_scarf',
  'golden_crown',
];

export const MODINO_CLOSET_META: Record<
  ModinoClosetAccessory,
  { label: string; emoji: string; reactionLine: string }
> = {
  auto: {
    label: 'Auto',
    emoji: '✨',
    reactionLine: 'Auto style mode on! Ready for every section! ✨',
  },
  party_hat: {
    label: 'Party Hat',
    emoji: '🎉',
    reactionLine: 'Party hat equipped! Birthday vibes only! 🎉',
  },
  sunglasses: {
    label: 'Shades',
    emoji: '😎',
    reactionLine: 'Coolest bunny at the party! 😎',
  },
  pink_bow: {
    label: 'Pink Bow',
    emoji: '🎀',
    reactionLine: 'Extra cute pink bow locked in! 🎀',
  },
  cozy_scarf: {
    label: 'Cozy Scarf',
    emoji: '🧣',
    reactionLine: 'Snuggly scarf mode! So warm and cozy! 🧣',
  },
  golden_crown: {
    label: 'Crown',
    emoji: '👑',
    reactionLine: 'Royal bestie crown! VIP birthday energy! 👑',
  },
};

export const MODINO_30_LINES = {
  headPat: 'Purrrr! Best head pats ever! 💗',
  hugBurst: 'Big birthday hug for Morgan! 🤍',
  flingDizzy: 'Whoa! Too fast! Spinning! 🌀',
  earTugLeft: 'Hey! Watch the ears! 🐰',
  earTugRight: 'No ear pulling, Morgan! 🐰',
  megaModino: 'MEGA MODINO ACTIVATED! ✨',
  snackYum: 'Yum! Happy 17th snack! 🍰',
  peekFound: 'Peek a boo! Found me! ✨',
  starsStart: 'Quick! Catch all 5 golden stars! ⭐',
  starsVictory: '5 out of 5! Certified star catcher! ✨',
  starsTimeout: 'Ooh almost! Those stars are sneaky! ⭐',
  selfiePose: 'Say cheese, Morgan! ✨',
  tapliOverdrive: 'Overdrive! Go Morgan! 👑',
  balloonRide: 'Up up and away! 🎈',
  shakeDizzy: 'Whoa! Earthquake! Dizzy! 🌀',
  lowBattery: 'Plug me in, Morgan! Running low! 🔋',
  crownUnlocked: '100% Besties! Golden Crown unlocked! 👑',
  micBounceOn: 'Sound bounce on! Talk or play music! 🎤',
  micBounceOff: 'Sound bounce resting quietly! 🤍',
  micDenied: 'Mic permission stayed off! All good! 🤍',
  headphonesOn: 'Music mode on! Vibing! 🎧',
  headphonesOff: 'Headphones off! All ears!',
} as const;

export const MODINO_MINI_MENU_LABELS = {
  toggleAria: 'Open Modino toys and closet',
  toggleCloseAria: 'Close Modino toys and closet',
  friendshipPrefix: 'Friendship',
  bestiesPrefix: 'Besties',
  feed: 'Feed',
  closet: 'Closet',
  headphones: 'Headphones',
  headphonesOn: 'On',
  selfie: 'Selfie',
  topRide: 'Top',
  bounce: 'Bounce',
  snackHint: 'Tap or drag a snack onto Modino',
} as const;

export function readModinoXp(storage?: Pick<Storage, 'getItem'> | null): number {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return 0;
  try {
    const raw = store.getItem(MODINO_XP_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return 0;
    return Math.max(0, Math.min(100, parsed));
  } catch {
    return 0;
  }
}

export function writeModinoXp(xp: number, storage?: Pick<Storage, 'setItem'> | null): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(MODINO_XP_STORAGE_KEY, String(Math.max(0, Math.min(100, Math.round(xp)))));
  } catch {
    // Ignore private mode storage failures
  }
}

export function readModinoCrownUnlocked(storage?: Pick<Storage, 'getItem'> | null): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    if (store.getItem(MODINO_CROWN_UNLOCKED_KEY) === 'true') return true;
    return readModinoXp(store) >= 100;
  } catch {
    return false;
  }
}

export function writeModinoCrownUnlocked(
  unlocked: boolean,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(MODINO_CROWN_UNLOCKED_KEY, unlocked ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function addModinoXp(
  currentXp: number,
  delta: number,
  alreadyUnlockedCrown: boolean,
): { nextXp: number; crownUnlocked: boolean; justUnlockedCrown: boolean } {
  const safeCurrent = Math.max(0, Math.min(100, Math.round(currentXp)));
  const nextXp = Math.max(0, Math.min(100, safeCurrent + Math.max(0, Math.round(delta))));
  const crownUnlocked = alreadyUnlockedCrown || nextXp >= 100;
  const justUnlockedCrown = !alreadyUnlockedCrown && nextXp >= 100;
  return { nextXp, crownUnlocked, justUnlockedCrown };
}

export function readModinoCloset(storage?: Pick<Storage, 'getItem'> | null): ModinoClosetAccessory {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return 'auto';
  try {
    const raw = store.getItem(MODINO_CLOSET_STORAGE_KEY);
    if (raw && (MODINO_CLOSET_ORDER as readonly string[]).includes(raw)) {
      return raw as ModinoClosetAccessory;
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function writeModinoCloset(
  accessory: ModinoClosetAccessory,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(MODINO_CLOSET_STORAGE_KEY, accessory);
  } catch {
    // Ignore storage errors
  }
}

export function readModinoHeadphones(storage?: Pick<Storage, 'getItem'> | null): boolean {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return false;
  try {
    return store.getItem(MODINO_HEADPHONES_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeModinoHeadphones(
  on: boolean,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(MODINO_HEADPHONES_STORAGE_KEY, on ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function cycleModinoCloset(
  current: ModinoClosetAccessory,
  crownUnlocked: boolean,
): ModinoClosetAccessory {
  const available = crownUnlocked
    ? MODINO_CLOSET_ORDER
    : MODINO_CLOSET_ORDER.filter((item) => item !== 'golden_crown');
  const idx = available.indexOf(current);
  if (idx === -1) return available[0];
  return available[(idx + 1) % available.length];
}

/**
 * Checks whether the given timestamp falls inside 11:00 PM to 5:00 AM IST (UTC+5:30).
 */
export function isMidnightPajamaHourIST(nowMs: number = Date.now()): boolean {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(nowMs + istOffsetMs);
  const istHour = istDate.getUTCHours();
  return istHour >= 23 || istHour < 5;
}

/**
 * Single-slot headgear priority stack (zero visual overlap):
 * 1. Manual Closet selection (unless 'auto')
 * 2. Section-Aware auto prop (Case #0721, Tapli Arena, Time Capsule, Cake/Hero)
 * 3. IST Midnight Pajama Nightcap (11 PM to 5 AM IST)
 * 4. Default (Modino's original pink ear bow)
 */
export function resolveActiveHeadgear(params: {
  manualCloset: ModinoClosetAccessory;
  sectionProp: ModinoSectionProp;
  isMidnightPajama: boolean;
  crownUnlocked: boolean;
}): ModinoHeadgear {
  const { manualCloset, sectionProp, isMidnightPajama, crownUnlocked } = params;
  if (manualCloset !== 'auto') {
    if (manualCloset === 'golden_crown' && !crownUnlocked) {
      return 'none';
    }
    return manualCloset;
  }

  switch (sectionProp) {
    case 'case_file':
      return 'detective_glasses';
    case 'tapli_arena':
      return 'tapli_helmet';
    case 'time_capsule':
      return 'time_capsule_envelope';
    case 'cake_hero':
      return 'party_hat';
    default:
      break;
  }

  if (isMidnightPajama) {
    return 'nightcap';
  }
  return 'none';
}

export function detectHeadPatZone(relY: number): boolean {
  return relY >= 0 && relY < MODINO_HEAD_PAT_MAX_REL_Y;
}

export function detectEarTugZone(relX: number, relY: number): 'left' | 'right' | null {
  if (relY < 0 || relY >= MODINO_EAR_TUG_MAX_REL_Y) return null;
  if (relX >= 0 && relX < MODINO_EAR_LEFT_MAX_REL_X) return 'left';
  if (relX > MODINO_EAR_RIGHT_MIN_REL_X && relX <= 1) return 'right';
  return null;
}

export function isHorizontalHeadRub(dx: number, dy: number): boolean {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  return absX >= 6 && absX > absY * MODINO_HEAD_PAT_RATIO;
}

export function computeClampedEyeOffset(
  tapX: number,
  tapY: number,
  centerX: number,
  centerY: number,
  maxPx: number = 2.5,
): { x: number; y: number } {
  const dx = tapX - centerX;
  const dy = tapY - centerY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: 0, y: 0 };
  const scale = Math.min(1, dist / 180) * maxPx;
  return {
    x: Math.round(((dx / dist) * scale) * 100) / 100,
    y: Math.round(((dy / dist) * scale) * 100) / 100,
  };
}

export function isShakeSpike(
  ax: number,
  ay: number,
  az: number,
  prevAx: number,
  prevAy: number,
  prevAz: number,
  threshold: number = MODINO_SHAKE_THRESHOLD,
): boolean {
  const delta = Math.hypot(ax - prevAx, ay - prevAy, az - prevAz);
  return delta > threshold;
}

export function computePinchRatio(currentDist: number, startDist: number): number {
  if (startDist <= 0 || currentDist <= 0) return 1;
  return currentDist / startDist;
}

export function resolveBroadcastActingMode(mood?: string | null): ModinoBroadcastAct {
  if (!mood) return 'none';
  if (mood === 'cheer' || mood === 'hype' || mood === 'confetti') return 'megaphone';
  if (mood === 'whisper' || mood === 'cute') return 'whisper';
  if (mood === 'tease') return 'tease';
  return 'none';
}

export function computePointerVelocity(
  samples: readonly PointerVelocitySample[],
): { vx: number; vy: number; speed: number } {
  if (samples.length < 2) {
    return { vx: 0, vy: 0, speed: 0 };
  }
  const first = samples[0];
  const last = samples[samples.length - 1];
  const dt = Math.max(8, last.t - first.t);
  const vx = (last.x - first.x) / dt;
  const vy = (last.y - first.y) / dt;
  return {
    vx,
    vy,
    speed: Math.hypot(vx, vy),
  };
}

export function stepFlingFrame(
  state: FlingFrameState,
  bounds: FlingBounds,
  dtMs: number,
): FlingStepResult {
  const clampedDt = Math.max(1, Math.min(32, dtMs));
  const friction = Math.pow(MODINO_FLING_FRICTION_PER_16MS, clampedDt / 16);

  let vx = state.vx * friction;
  let vy = state.vy * friction;
  let x = state.x + vx * clampedDt;
  let y = state.y + vy * clampedDt;
  let bounceCount = state.bounceCount;
  let hitX = false;
  let hitY = false;

  if (x < bounds.minX) {
    x = bounds.minX;
    vx = Math.abs(vx) * Math.abs(MODINO_FLING_RESTITUTION);
    hitX = true;
  } else if (x > bounds.maxX) {
    x = bounds.maxX;
    vx = -Math.abs(vx) * Math.abs(MODINO_FLING_RESTITUTION);
    hitX = true;
  }

  if (y < bounds.minY) {
    y = bounds.minY;
    vy = Math.abs(vy) * Math.abs(MODINO_FLING_RESTITUTION);
    hitY = true;
  } else if (y > bounds.maxY) {
    y = bounds.maxY;
    vy = -Math.abs(vy) * Math.abs(MODINO_FLING_RESTITUTION);
    hitY = true;
  }

  if (hitX || hitY) {
    bounceCount += 1;
  }

  const hitAxis: FlingStepResult['hitAxis'] =
    hitX && hitY ? 'both' : hitX ? 'horizontal' : hitY ? 'vertical' : 'none';

  return {
    next: { x, y, vx, vy, bounceCount },
    hitAxis,
    speed: Math.hypot(vx, vy),
  };
}

export function createCatchStars(
  nextId: () => number,
  randomFn: () => number = Math.random,
): ModinoCatchStar[] {
  // Arc comfortably above and to the right of bottom-left Modino so stars never clip off-screen
  const presets = [
    { x: 18, y: -116 },
    { x: 76, y: -136 },
    { x: 132, y: -102 },
    { x: 146, y: -42 },
    { x: 88, y: -62 },
  ];
  return presets.slice(0, MODINO_CATCH_STARS_COUNT).map((pos, idx) => ({
    id: nextId(),
    x: pos.x + Math.round((randomFn() - 0.5) * 14),
    y: pos.y + Math.round((randomFn() - 0.5) * 14),
    size: 36,
    delayMs: idx * 70,
    popped: false,
  }));
}

export function createHugWaveParticles(
  nextId: () => number,
  reducedMotion: boolean,
  randomFn: () => number = Math.random,
): ModinoCustomParticle[] {
  const count = reducedMotion ? 3 : 12;
  const symbols = ['🤍', '💗', '✨', '🌸', '🎀'];
  const colors = ['#F472B6', '#FB7185', '#FBBF24', '#F9A8D4', '#C084FC'];
  return Array.from({ length: count }, (_, i) => {
    const angle = (Math.PI * 2 * i) / count + (randomFn() - 0.5) * 0.25;
    const radius = reducedMotion ? 34 : 52 + randomFn() * 34;
    return {
      id: nextId(),
      symbol: symbols[i % symbols.length],
      x: 42,
      y: 36,
      dx: Math.round(Math.cos(angle) * radius),
      dy: Math.round(Math.sin(angle) * radius - 16),
      rotateDeg: Math.round((randomFn() - 0.5) * 90),
      durationMs: reducedMotion ? 700 : 1050 + Math.round(randomFn() * 250),
      delayMs: i * 24,
      sizePx: 14 + (i % 3) * 2,
      color: colors[i % colors.length],
    };
  });
}

export function createSnackCrumbParticles(
  nextId: () => number,
  snackId: ModinoSnackId,
  reducedMotion: boolean,
  randomFn: () => number = Math.random,
): ModinoCustomParticle[] {
  const snack = MODINO_SNACKS.find((s) => s.id === snackId) ?? MODINO_SNACKS[0];
  const count = reducedMotion ? 2 : 7;
  const symbols = [snack.emoji, '✨', '•', '★'];
  return Array.from({ length: count }, (_, i) => ({
    id: nextId(),
    symbol: symbols[i % symbols.length],
    x: 42,
    y: 44,
    dx: Math.round((randomFn() - 0.5) * 68),
    dy: Math.round(-28 - randomFn() * 42),
    rotateDeg: Math.round((randomFn() - 0.5) * 110),
    durationMs: reducedMotion ? 600 : 880 + Math.round(randomFn() * 180),
    delayMs: i * 40,
    sizePx: i === 0 ? 17 : 12 + (i % 2) * 3,
    color: snack.crumbColors[i % snack.crumbColors.length],
  }));
}

export function createCrownUnlockParticles(
  nextId: () => number,
  reducedMotion: boolean,
  randomFn: () => number = Math.random,
): ModinoCustomParticle[] {
  const count = reducedMotion ? 3 : 12;
  const symbols = ['👑', '✨', '⭐', '💛', '🎉'];
  return Array.from({ length: count }, (_, i) => {
    const angle = (Math.PI * 2 * i) / count;
    const dist = reducedMotion ? 32 : 56 + randomFn() * 28;
    return {
      id: nextId(),
      symbol: symbols[i % symbols.length],
      x: 42,
      y: 26,
      dx: Math.round(Math.cos(angle) * dist),
      dy: Math.round(Math.sin(angle) * dist - 20),
      rotateDeg: Math.round((randomFn() - 0.5) * 70),
      durationMs: reducedMotion ? 750 : 1200,
      delayMs: i * 28,
      sizePx: i % 3 === 0 ? 18 : 14,
      color: '#F59E0B',
    };
  });
}

export function createStarPopParticles(
  nextId: () => number,
  x: number,
  y: number,
  reducedMotion: boolean,
  randomFn: () => number = Math.random,
): ModinoCustomParticle[] {
  const count = reducedMotion ? 1 : 5;
  const symbols = ['✨', '⭐', '💛'];
  return Array.from({ length: count }, (_, i) => ({
    id: nextId(),
    symbol: symbols[i % symbols.length],
    x,
    y,
    dx: Math.round((randomFn() - 0.5) * 56),
    dy: Math.round(-20 - randomFn() * 34),
    rotateDeg: Math.round((randomFn() - 0.5) * 80),
    durationMs: reducedMotion ? 500 : 760,
    delayMs: i * 20,
    sizePx: 14,
    color: '#F59E0B',
  }));
}
