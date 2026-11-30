import { useCallback, useEffect, useRef, useState } from 'react';
import { computeDragTiltDeg } from '../../utils/modinoPhysics';
import {
  MODINO_FLING_MAX_BOUNCES,
  MODINO_FLING_MAX_MS,
  MODINO_FLING_SPEED_THRESHOLD,
  MODINO_FLING_STOP_SPEED,
  computePointerVelocity,
  stepFlingFrame,
  type FlingBounds,
  type PointerVelocitySample,
} from './modinoTypes';

export type WallSquashMode = 'none' | 'horizontal' | 'vertical';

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
    const next = [...samplesRef.current, { x, y, t }];
    samplesRef.current = next.length > 3 ? next.slice(next.length - 3) : next;
  }, []);

  const updateDragOffset = useCallback((x: number, y: number, deltaX: number) => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsFlinging(false);
    setIsSnappingBack(false);
    setIsDizzySpinning(false);
    setWallSquash('none');
    setOffset({ x, y });
    setTiltDeg(computeDragTiltDeg(deltaX));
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

      const { vx, vy, speed } = computePointerVelocity(samplesRef.current);
      samplesRef.current = [];

      const shouldFling = !reducedMotion && speed >= MODINO_FLING_SPEED_THRESHOLD;

      if (!shouldFling) {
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

      // Fast flick: launch 120Hz rAF wall-bounce fling
      const margin = 10;
      const bounds: FlingBounds = {
        minX: margin - dockRect.left,
        maxX: viewportW - margin - dockRect.width - dockRect.left,
        minY: margin - dockRect.top,
        maxY: viewportH - margin - dockRect.height - dockRect.top,
      };

      setIsSnappingBack(false);
      setIsFlinging(true);
      onFlingStart();

      let state = {
        x: currentOffset.x,
        y: currentOffset.y,
        vx: Math.max(-2.6, Math.min(2.6, vx)),
        vy: Math.max(-2.6, Math.min(2.6, vy)),
        bounceCount: 0,
      };
      const startTime = performance.now();
      let lastTime = startTime;

      const finishFling = () => {
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        setIsFlinging(false);
        setWallSquash('none');
        setTiltDeg(0);
        setIsDizzySpinning(true);
        onDizzyStart();

        scheduleTimer(() => {
          setIsDizzySpinning(false);
          setIsSnappingBack(true);
          setOffset({ x: 0, y: 0 });
          scheduleTimer(() => {
            setIsSnappingBack(false);
            onLanded();
          }, 520);
        }, 600);
      };

      const tick = (now: number) => {
        const dt = Math.min(32, Math.max(1, now - lastTime));
        lastTime = now;

        const step = stepFlingFrame(state, bounds, dt);
        state = step.next;

        setOffset({ x: state.x, y: state.y });
        setTiltDeg(Math.max(-24, Math.min(24, state.vx * 18)));

        if (step.hitAxis !== 'none') {
          onWallBounce();
          const axisMode: WallSquashMode =
            step.hitAxis === 'vertical' ? 'vertical' : 'horizontal';
          setWallSquash(axisMode);
          scheduleTimer(() => {
            setWallSquash('none');
          }, 140);
        }

        const elapsed = now - startTime;
        if (
          state.bounceCount >= MODINO_FLING_MAX_BOUNCES ||
          step.speed < MODINO_FLING_STOP_SPEED ||
          elapsed >= MODINO_FLING_MAX_MS
        ) {
          finishFling();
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
