/**
 * Pure physics, interaction state, and reaction helpers for the interactive Modino pet.
 * Strictly zero visible dashes (—, –, -) in all user-facing strings.
 */

import type { ModinoMood } from './modinoReactions';
import type { UiSfxName } from './uiSoundEngine';

export const MODINO_DRAG_THRESHOLD_PX = 8;
export const MODINO_DOUBLE_TAP_WINDOW_MS = 320;
export const MODINO_SNAPBACK_DURATION_MS = 520;
export const MODINO_IDLE_MIN_MS = 9000;
export const MODINO_IDLE_MAX_MS = 15000;
export const MODINO_SCROLL_CHEER_VELOCITY_PX_S = 1450;
export const MODINO_SCROLL_CHEER_COOLDOWN_MS = 9000;

export type ModinoBlushLevel = 'normal' | 'blush' | 'super';

export type ModinoPoseOverride =
  | 'none'
  | 'dragged'
  | 'snap_land'
  | 'twirl'
  | 'cheer_wave'
  | 'triple_hop'
  | 'mini_hop'
  | 'ear_wiggle'
  | 'head_tilt'
  | 'happy_wiggle';

export type ModinoTapActionKind = 'blush' | 'jump' | 'twirl' | 'wave' | 'tickle';

export type ModinoIdleActivity =
  | 'mini_hop'
  | 'ear_wiggle'
  | 'shy_blush'
  | 'head_tilt'
  | 'happy_wiggle';

export type ModinoParticleTheme = 'blush' | 'gold' | 'warm' | 'tickle' | 'land';

export interface ModinoActionParticle {
  id: number;
  kind: 'heart' | 'sparkle';
  color: string;
  startX: number;
  dx: number;
  dy: number;
  rot: number;
  size: number;
  delayMs: number;
  durationMs: number;
}

export interface ModinoTapReactionSpec {
  action: ModinoTapActionKind;
  mood: ModinoMood;
  pose: ModinoPoseOverride;
  blushLevel: ModinoBlushLevel;
  sfx: UiSfxName;
  text: string;
  particleTheme: ModinoParticleTheme;
  poseDurationMs: number;
}

export const MODINO_DRAG_LINES: readonly string[] = [
  'Whoa! Put me down!',
  'Hey! I am not a toy!',
  'Wheee! Okay too high!',
  'Careful with the ears!',
];

export const MODINO_LANDING_LINES: readonly string[] = [
  'Phew! Home sweet dock!',
  'Do not throw me again!',
];

interface TapCycleTemplate {
  action: Exclude<ModinoTapActionKind, 'tickle'>;
  mood: ModinoMood;
  pose: ModinoPoseOverride;
  blushLevel: ModinoBlushLevel;
  sfx: UiSfxName;
  lines: readonly string[];
  particleTheme: ModinoParticleTheme;
  poseDurationMs: number;
}

export const MODINO_TAP_CYCLE_TEMPLATES: readonly TapCycleTemplate[] = [
  {
    action: 'blush',
    mood: 'shy_blush',
    pose: 'none',
    blushLevel: 'blush',
    sfx: 'awww_chime',
    lines: ['Hehe stop it! 💗', 'Okay I am blushing now! ✨'],
    particleTheme: 'blush',
    poseDurationMs: 2200,
  },
  {
    action: 'jump',
    mood: 'jump',
    pose: 'none',
    blushLevel: 'normal',
    sfx: 'jump',
    lines: ['Boing! 17th birthday energy! ✨', 'Boing! Birthday bounce check! 🎉'],
    particleTheme: 'gold',
    poseDurationMs: 900,
  },
  {
    action: 'twirl',
    mood: 'happy_smile',
    pose: 'twirl',
    blushLevel: 'normal',
    sfx: 'confetti_burst',
    lines: ['Spin check! Still cute! ✨', '360 twirl! Still adorable! 🌟'],
    particleTheme: 'gold',
    poseDurationMs: 850,
  },
  {
    action: 'wave',
    mood: 'greeting',
    pose: 'cheer_wave',
    blushLevel: 'normal',
    sfx: 'wake_chirp',
    lines: ['Having fun yet, Morgan? 👋', 'Hi hi! Best birthday ever! ✨'],
    particleTheme: 'warm',
    poseDurationMs: 1350,
  },
];

export const MODINO_TICKLE_LINES: readonly string[] = [
  'Haha okay okay that tickles! ✨💗',
  'Hehe stoppp that tickles so much! 🤭✨',
];

export const MODINO_IDLE_ACTIVITIES: readonly ModinoIdleActivity[] = [
  'mini_hop',
  'ear_wiggle',
  'shy_blush',
  'head_tilt',
  'happy_wiggle',
];

/**
 * Returns true once pointer travel reaches or exceeds the drag threshold (default 8px).
 */
export function isDragThresholdExceeded(
  dx: number,
  dy: number,
  thresholdPx = MODINO_DRAG_THRESHOLD_PX,
): boolean {
  return Math.hypot(dx, dy) >= thresholdPx;
}

export interface ModinoRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Clamps Modino's drag translation offset so the avatar stays cleanly inside the visible viewport.
 */
export function clampModinoDragOffset(params: {
  dx: number;
  dy: number;
  dockRect: ModinoRectLike;
  viewportW: number;
  viewportH: number;
  marginPx?: number;
}): { x: number; y: number } {
  const { dx, dy, dockRect, viewportW, viewportH, marginPx = 10 } = params;
  const minX = marginPx - dockRect.left;
  const maxX = Math.max(minX, viewportW - marginPx - dockRect.width - dockRect.left);
  const minY = marginPx - dockRect.top;
  const maxY = Math.max(minY, viewportH - marginPx - dockRect.height - dockRect.top);

  return {
    x: Math.round(Math.min(maxX, Math.max(minX, dx))),
    y: Math.round(Math.min(maxY, Math.max(minY, dy))),
  };
}

/**
 * Computes a playful dangling rotation angle from horizontal drag velocity.
 */
export function computeDragTiltDeg(vxPx: number, maxDeg = 20): number {
  if (!Number.isFinite(vxPx)) return 0;
  const raw = Math.max(-maxDeg, Math.min(maxDeg, vxPx * 0.72));
  return Math.round(raw * 10) / 10;
}

/**
 * Determines whether two consecutive taps qualify as a rapid double-tap (Tickle Mode).
 */
export function isRapidDoubleTap(
  prevTapMs: number | null,
  nowMs: number,
  windowMs = MODINO_DOUBLE_TAP_WINDOW_MS,
): boolean {
  if (prevTapMs === null) return false;
  const elapsed = nowMs - prevTapMs;
  return elapsed >= 0 && elapsed <= windowMs;
}

/**
 * Returns the next tactile tap reaction (single-tap cycles Blush -> Jump -> Twirl -> Wave;
 * rapid double-tap triggers Tickle Mode with Super Blush + Triple Hop + Sparkle Burst).
 */
export function getNextTapReactionSpec(params: {
  tapStepIndex: number;
  isDoubleTap: boolean;
  lineVariantIndex?: number;
}): ModinoTapReactionSpec {
  const { tapStepIndex, isDoubleTap, lineVariantIndex = 0 } = params;

  if (isDoubleTap) {
    const text = MODINO_TICKLE_LINES[Math.abs(lineVariantIndex) % MODINO_TICKLE_LINES.length];
    return {
      action: 'tickle',
      mood: 'laugh',
      pose: 'triple_hop',
      blushLevel: 'super',
      sfx: 'confetti_burst',
      text,
      particleTheme: 'tickle',
      poseDurationMs: 1150,
    };
  }

  const normalizedStep =
    ((tapStepIndex % MODINO_TAP_CYCLE_TEMPLATES.length) + MODINO_TAP_CYCLE_TEMPLATES.length) %
    MODINO_TAP_CYCLE_TEMPLATES.length;
  const template = MODINO_TAP_CYCLE_TEMPLATES[normalizedStep];
  const cycleRound = Math.floor(Math.max(0, tapStepIndex) / MODINO_TAP_CYCLE_TEMPLATES.length);
  const text = template.lines[(cycleRound + Math.abs(lineVariantIndex)) % template.lines.length];

  return {
    action: template.action,
    mood: template.mood,
    pose: template.pose,
    blushLevel: template.blushLevel,
    sfx: template.sfx,
    text,
    particleTheme: template.particleTheme,
    poseDurationMs: template.poseDurationMs,
  };
}

/**
 * Picks the next autonomous idle micro-activity without repeating the previous one.
 */
export function pickNextIdleActivity(
  lastActivity: ModinoIdleActivity | null,
  randomFn: () => number = Math.random,
): ModinoIdleActivity {
  const candidates =
    lastActivity === null
      ? MODINO_IDLE_ACTIVITIES
      : MODINO_IDLE_ACTIVITIES.filter((item) => item !== lastActivity);
  const idx = Math.floor(randomFn() * candidates.length);
  return candidates[Math.max(0, Math.min(candidates.length - 1, idx))];
}

/**
 * Returns a cozy random interval between 9s and 15s for autonomous idle life.
 */
export function computeNextIdleIntervalMs(randomFn: () => number = Math.random): number {
  const span = MODINO_IDLE_MAX_MS - MODINO_IDLE_MIN_MS;
  return Math.round(MODINO_IDLE_MIN_MS + Math.max(0, Math.min(1, randomFn())) * span);
}

/**
 * Decides whether a fast downward page scroll should trigger a subtle excited Modino hop.
 */
export function shouldTriggerScrollCheer(params: {
  deltaY: number;
  dtMs: number;
  nowMs: number;
  lastCheerMs: number;
  randomFn?: () => number;
}): boolean {
  const { deltaY, dtMs, nowMs, lastCheerMs, randomFn = Math.random } = params;
  if (deltaY <= 36 || dtMs <= 0) return false;
  if (nowMs - lastCheerMs < MODINO_SCROLL_CHEER_COOLDOWN_MS) return false;
  const velocityPxPerSec = (deltaY / dtMs) * 1000;
  if (velocityPxPerSec < MODINO_SCROLL_CHEER_VELOCITY_PX_S) return false;
  return randomFn() < 0.45;
}

const THEME_PALETTES: Record<ModinoParticleTheme, readonly string[]> = {
  blush: ['#F26D9F', '#F7A5C3', '#FCE5A6'],
  gold: ['#E6B85C', '#F7D77E', '#F59EBD'],
  warm: ['#F59EBD', '#E6B85C', '#C7B6F5'],
  tickle: ['#E85D90', '#F59EBD', '#E6B85C', '#F7D77E', '#C7B6F5'],
  land: ['#F59EBD', '#FCE5A6'],
};

/**
 * Spawns lightweight GPU-only floating pastel hearts & golden sparkles for Modino's tactile reactions.
 */
export function createModinoActionParticles(
  theme: ModinoParticleTheme,
  nextId: () => number,
  options?: { reducedMotion?: boolean; randomFn?: () => number },
): ModinoActionParticle[] {
  const reduced = options?.reducedMotion ?? false;
  const rand = options?.randomFn ?? Math.random;
  const palette = THEME_PALETTES[theme];
  const baseCount = theme === 'tickle' ? 7 : theme === 'blush' ? 4 : theme === 'land' ? 2 : 4;
  const count = reduced ? 1 : baseCount;

  const particles: ModinoActionParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    const spread = count > 1 ? (i / (count - 1)) * 2 - 1 : 0.2;
    const isHeart =
      theme === 'blush'
        ? i % 2 === 0
        : theme === 'tickle'
          ? i % 3 === 0
          : theme === 'warm'
            ? i === 0
            : false;

    particles.push({
      id: nextId(),
      kind: isHeart ? 'heart' : 'sparkle',
      color: palette[i % palette.length],
      startX: Math.round(spread * 16),
      dx: Math.round(spread * (theme === 'tickle' ? 44 : 28) + (rand() - 0.5) * 10),
      dy: -Math.round((theme === 'tickle' ? 54 : 42) + rand() * 24),
      rot: Math.round(spread * 28 + (rand() - 0.5) * 16),
      size: isHeart ? Math.round(10 + rand() * 3) : Math.round(9 + rand() * 4),
      delayMs: i * 48,
      durationMs: Math.round(880 + rand() * 240),
    });
  }

  return particles;
}
