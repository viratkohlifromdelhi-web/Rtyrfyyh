import { useCallback, useEffect, useRef, useState } from 'react';
import type { FlingBounds, FlingFrameState, FlingStepResult, PointerVelocitySample } from './modinoTypes';

export type WallSquashMode = 'none' | 'horizontal' | 'vertical';

// Realistic plushie throw/fling constants
export const MODINO_VELOCITY_WINDOW_MS = 100;
export const MODINO_STALE_PAUSE_MS = 90;
export const MODINO_FLING_TRIGGER_SPEED = 0.45; // px/ms
export const MODINO_MAX_FLING_SPEED = 1.35; // px/ms (1350 px/s)
export const MODINO_FLING_AIR_DRAG_PER_16MS = 0.92;
export const MODINO_FLING_GRAVITY_PX_MS2 = 0.0012;
export const MODINO_FLING_WALL_RESTITUTION = 0.55;
export const MODINO_FLING_MIN_STOP_SPEED = 0.08; // px/ms
export const MODINO_FLING_BOUNCE_LIMIT = 2;
export const MODINO_FLING_DURATION_LIMIT_MS = 1100;
export const MODINO_WALL_SQUASH_MS = 140;

// Smooth exponential lerp constants for drag/fling tilt
export const MODINO_TILT_LERP_ALPHA = 0.22;
export const MODINO_TILT_MAX_DEG = 18;

export function clampTiltDeg(deg: number, maxDeg: number = MODINO_TILT_MAX_DEG): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.max(-maxDeg, Math.min(maxDeg, deg));
}

/**
 * Smooths drag/fling tilt using an exponential lerp so noisy touch velocity spikes never jitter.
 */
export function lerpDragTiltDeg(
  currentTiltDeg: number,
  targetTiltDeg: number,
  alpha: number = MODINO_TILT_LERP_ALPHA,
  maxDeg: number = MODINO_TILT_MAX_DEG,
): number {
  const safeCurrent = Number.isFinite(currentTiltDeg) ? currentTiltDeg : 0;
  const clampedTarget = clampTiltDeg(targetTiltDeg, maxDeg);
  const next = safeCurrent + (clampedTarget - safeCurrent) * alpha;
  return Math.round(clampTiltDeg(next, maxDeg) * 100) / 100;
}

/**
 * Computes realistic 1.0x px/ms release velocity strictly from pointer samples inside the
 * trailing 60-100ms window before release.
 * - If the pointer paused > 90ms before lifting, returns 0 (never triggers a random fling).
 * - Clamps launch speed smoothly to MAX_FLING_SPEED (1.35 px/ms).
 */
export function computeWeightedReleaseVelocity(
  samples: readonly PointerVelocitySample[],
  releaseTimeMs?: number,
): { vx: number; vy: number; speed: number } {
  if (samples.length < 2) {
    return { vx: 0, vy: 0, speed: 0 };
  }

  const last = samples[samples.length - 1];
  const nowMs = releaseTimeMs ?? last.t;

  // Stale-pause guard: holding finger still > 90ms before release always snaps back gently
  const pauseSinceLastMs = Math.max(0, nowMs - last.t);
  if (pauseSinceLastMs > MODINO_STALE_PAUSE_MS) {
    return { vx: 0, vy: 0, speed: 0 };
  }

  const windowStart = nowMs - MODINO_VELOCITY_WINDOW_MS;
  let recent = samples.filter((s) => s.t >= windowStart && s.t <= nowMs);

  // Include one anchor point just before the window if only 1 sample landed inside the 100ms window
  if (recent.length < 2) {
    const prev = samples[samples.length - 2];
    if (nowMs - prev.t > MODINO_VELOCITY_WINDOW_MS + 40) {
      return { vx: 0, vy: 0, speed: 0 };
    }
    recent = [prev, last];
  }

  const earliestT = recent[0].t;
  let weightedDx = 0;
  let weightedDy = 0;
  let weightedDt = 0;

  for (let i = 1; i < recent.length; i += 1) {
    const a = recent[i - 1];
    const b = recent[i];
    const segDt = b.t - a.t;
    if (segDt <= 0) continue;
    const segMidT = (a.t + b.t) * 0.5;
    // Newer segments inside the 60-100ms window carry more weight (exact 1.0x for constant speed)
    const recencyWeight = 0.35 + 0.65 * Math.max(0, Math.min(1, (segMidT - earliestT) / Math.max(1, nowMs - earliestT)));
    weightedDx += (b.x - a.x) * recencyWeight;
    weightedDy += (b.y - a.y) * recencyWeight;
    weightedDt += segDt * recencyWeight;
  }

  // Account for any brief pre-lift stillness (24-90ms) so stopping right before release dampens speed
  if (pauseSinceLastMs > 24) {
    weightedDt += pauseSinceLastMs;
  }

  if (weightedDt < 8) {
    return { vx: 0, vy: 0, speed: 0 };
  }

  // Enforce a minimum 16ms effective denominator so 1-2ms touch driver double-events never spike velocity
  const safeDt = Math.max(16, weightedDt);
  let vx = weightedDx / safeDt;
  let vy = weightedDy / safeDt;
  let speed = Math.hypot(vx, vy);

  if (!Number.isFinite(speed) || speed <= 0) {
    return { vx: 0, vy: 0, speed: 0 };
  }

  if (speed > MODINO_MAX_FLING_SPEED) {
    const scale = MODINO_MAX_FLING_SPEED / speed;
    vx *= scale;
    vy *= scale;
    speed = MODINO_MAX_FLING_SPEED;
  }

  return { vx, vy, speed };
}

/**
 * Advances one 120Hz-safe plushie fling frame with realistic viscous air drag (0.92 per 16ms),
 * subtle upward-toss gravity arc (0.0012 px/ms^2), and soft plushie wall bounce restitution (0.55).
 */
export function stepPlushieFlingFrame(
  state: FlingFrameState,
  bounds: FlingBounds,
  dtMs: number,
): FlingStepResult {
  const dt = Math.max(1, Math.min(32, dtMs));
  const airDrag = Math.pow(MODINO_FLING_AIR_DRAG_PER_16MS, dt / 16);

  let vx = state.vx * airDrag;
  const flightSpeed = Math.hypot(state.vx, state.vy);
  const gravityScale = Math.min(1, flightSpeed / 0.55);
  let vy = state.vy * airDrag + MODINO_FLING_GRAVITY_PX_MS2 * dt * gravityScale;

  let x = state.x + vx * dt;
  let y = state.y + vy * dt;
  let bounceCount = state.bounceCount;
  let hitX = false;
  let hitY = false;

  if (x < bounds.minX) {
    x = bounds.minX;
    vx = Math.abs(vx) * MODINO_FLING_WALL_RESTITUTION;
    hitX = true;
  } else if (x > bounds.maxX) {
    x = bounds.maxX;
    vx = -Math.abs(vx) * MODINO_FLING_WALL_RESTITUTION;
    hitX = true;
  }

  if (y < bounds.minY) {
    y = bounds.minY;
    vy = Math.abs(vy) * MODINO_FLING_WALL_RESTITUTION;
    hitY = true;
  } else if (y > bounds.maxY) {
    y = bounds.maxY;
    vy = -Math.abs(vy) * MODINO_FLING_WALL_RESTITUTION;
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

export interface ReleaseDragParams {
  currentOffset: { x: number; y: number };
  dockRect: { left: number; top: number; width: number; height: number };
  viewportW: number;
  viewportH: number;
  reducedMotion: boolean;
  onGentleSnapStart: () => void;
  onFlingStart: () => void;
  onWallBounce: () => void;
  onDizzyStart: () => void;
  onLanded: () => void;
}

export function useModinoPhysics() {
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [tiltDeg, setTiltDeg] = useState(0);
  const [isSnappingBack, setIsSnappingBack] = useState(false);
  const [isFlinging, setIsFlinging] = useState(false);
  const [wallSquash, setWallSquash] = useState<WallSquashMode>('none');
  const [isDizzySpinning, setIsDizzySpinning] = useState(false);

  const samplesRef = useRef<PointerVelocitySample[]>([]);
  const offsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const tiltRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const cancelPhysics = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    clearScheduledTimers();
    samplesRef.current = [];
    offsetRef.current = { x: 0, y: 0 };
    tiltRef.current = 0;
    setIsFlinging(false);
    setIsSnappingBack(false);
    setWallSquash('none');
    setIsDizzySpinning(false);
    setTiltDeg(0);
    setOffset({ x: 0, y: 0 });
  }, [clearScheduledTimers]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      clearScheduledTimers();
    };
  }, [clearScheduledTimers]);

  const resetSamples = useCallback(() => {
    samplesRef.current = [];
  }, []);

  const recordPointerSample = useCallback((x: number, y: number, t: number = performance.now()) => {
    const cutoff = t - 220;
    const pruned = samplesRef.current.filter((s) => s.t >= cutoff);
    pruned.push({ x, y, t });
    samplesRef.current = pruned.length > 14 ? pruned.slice(pruned.length - 14) : pruned;
  }, []);

  const updateDragOffset = useCallback((x: number, y: number, deltaX: number) => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    offsetRef.current = { x, y };
    const targetTilt = clampTiltDeg(deltaX * 0.72, MODINO_TILT_MAX_DEG);
    const smoothedTilt = lerpDragTiltDeg(tiltRef.current, targetTilt);
    tiltRef.current = smoothedTilt;

    setIsFlinging(false);
    setIsSnappingBack(false);
    setIsDizzySpinning(false);
    setWallSquash('none');
    setOffset({ x, y });
    setTiltDeg(smoothedTilt);
  }, []);

  const releaseFromDrag = useCallback(
    (params: ReleaseDragParams) => {
      const {
        currentOffset,
        dockRect,
        viewportW,
        viewportH,
        reducedMotion,
        onGentleSnapStart,
        onFlingStart,
        onWallBounce,
        onDizzyStart,
        onLanded,
      } = params;

      clearScheduledTimers();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const releaseNow = performance.now();
      const { vx, vy, speed } = computeWeightedReleaseVelocity(samplesRef.current, releaseNow);
      samplesRef.current = [];

      const shouldFling = !reducedMotion && speed >= MODINO_FLING_TRIGGER_SPEED;

      if (!shouldFling) {
        offsetRef.current = { x: 0, y: 0 };
        tiltRef.current = 0;
        setIsFlinging(false);
        setWallSquash('none');
        setIsDizzySpinning(false);
        setIsSnappingBack(true);
        setTiltDeg(0);
        setOffset({ x: 0, y: 0 });
        onGentleSnapStart();

        scheduleTimer(() => {
          setIsSnappingBack(false);
          onLanded();
        }, reducedMotion ? 180 : 520);
        return;
      }

      // Realistic plushie fling inside safe viewport/arena bounds
      const margin = 10;
      const bounds: FlingBounds = {
        minX: margin - dockRect.left,
        maxX: Math.max(margin - dockRect.left, viewportW - margin - dockRect.width - dockRect.left),
        minY: margin - dockRect.top,
        maxY: Math.max(margin - dockRect.top, viewportH - margin - dockRect.height - dockRect.top),
      };

      const startPos = offsetRef.current ?? currentOffset;
      setIsSnappingBack(false);
      setIsFlinging(true);
      onFlingStart();

      let state: FlingFrameState = {
        x: startPos.x,
        y: startPos.y,
        vx,
        vy,
        bounceCount: 0,
      };
      const startTime = releaseNow;
      let lastTime = startTime;

      const finishFling = (bounced: boolean) => {
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        setIsFlinging(false);
        setWallSquash('none');
        tiltRef.current = 0;
        setTiltDeg(0);

        if (bounced) {
          // Play smooth brief dizzy reaction ONLY if Modino actually bounced off a wall
          setIsDizzySpinning(true);
          onDizzyStart();

          scheduleTimer(() => {
            setIsDizzySpinning(false);
            offsetRef.current = { x: 0, y: 0 };
            setIsSnappingBack(true);
            setOffset({ x: 0, y: 0 });
            scheduleTimer(() => {
              setIsSnappingBack(false);
              onLanded();
            }, 520);
          }, 620);
          return;
        }

        // Gentle mid-air stop without wall bounce -> glide straight back home to dock
        offsetRef.current = { x: 0, y: 0 };
        setIsSnappingBack(true);
        setOffset({ x: 0, y: 0 });
        scheduleTimer(() => {
          setIsSnappingBack(false);
          onLanded();
        }, 520);
      };

      const tick = (now: number) => {
        const dt = Math.min(32, Math.max(1, now - lastTime));
        lastTime = now;

        const step = stepPlushieFlingFrame(state, bounds, dt);
        state = step.next;
        offsetRef.current = { x: state.x, y: state.y };

        // Smooth tilt lerp during flight so velocity reversals never snap
        const targetFlightTilt = clampTiltDeg(state.vx * 14, MODINO_TILT_MAX_DEG);
        const nextTilt = lerpDragTiltDeg(tiltRef.current, targetFlightTilt);
        tiltRef.current = nextTilt;

        setOffset({ x: state.x, y: state.y });
        setTiltDeg(nextTilt);

        if (step.hitAxis !== 'none') {
          onWallBounce();
          const axisMode: WallSquashMode =
            step.hitAxis === 'vertical' ? 'vertical' : 'horizontal';
          setWallSquash(axisMode);
          scheduleTimer(() => {
            setWallSquash('none');
          }, MODINO_WALL_SQUASH_MS);
        }

        const elapsed = now - startTime;
        if (
          state.bounceCount >= MODINO_FLING_BOUNCE_LIMIT ||
          step.speed < MODINO_FLING_MIN_STOP_SPEED ||
          elapsed >= MODINO_FLING_DURATION_LIMIT_MS
        ) {
          finishFling(state.bounceCount > 0);
          return;
        }

        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    [clearScheduledTimers, scheduleTimer],
  );

  return {
    offset,
    tiltDeg,
    isSnappingBack,
    isFlinging,
    wallSquash,
    isDizzySpinning,
    resetSamples,
    recordPointerSample,
    updateDragOffset,
    releaseFromDrag,
    cancelPhysics,
  };
}
