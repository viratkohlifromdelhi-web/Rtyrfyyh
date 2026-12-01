import { type KeyboardEvent, type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SCRAPBOOK_COPY, playDigicamShutterTick } from '../utils/scrapbookTimeline';
import {
  SCRAPBOOK_BE_MY_BABY_CUE_SEC,
  SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS,
  computeScrapbookSyncedTimeSec,
} from '../utils/bgmMixer';
import { bgMusicPlayer } from '../utils/musicSynth';
import { soundEngine } from '../utils/soundEngine';
import { haptics } from '../utils/haptics';
import {
  SCRAPBOOK_215_DURATION_MS,
  SCRAPBOOK_215_MARKS,
  SCRAPBOOK_CANON_INTERVAL_MS,
  SCRAPBOOK_CANON_PHOTOS,
  SCRAPBOOK_EXIT_CROSSFADE_MS,
  ScrapbookStageLayers,
  computeCanonSlotState,
  computeRelaxedScrapbookFrame,
  cubicBezierEaseOut,
} from './scrapbook/ScrapbookArt';

const HOLD_PAUSE_THRESHOLD_MS = 165;
const CANON_TAP_PULSE_MS = 170;
const CANON_TAP_MAX_MOVE_PX = 22;

interface ScrapbookTransitionProps {
  /** Called once the 21.5s scrapbook finishes (or after skip fade-out) to open Stage 4. */
  onComplete: () => void;
  /** Called when the user explicitly taps Skip ✨ after 3.5s. */
  onSkip?: (skippedAtMs: number) => void;
}

export function ScrapbookTransition({ onComplete, onSkip }: ScrapbookTransitionProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [skipFadeOpacity, setSkipFadeOpacity] = useState(0);
  const [needsSoundTap, setNeedsSoundTap] = useState(false);
  const [isHoldPaused, setIsHoldPaused] = useState(false);
  const [canonTapPulse, setCanonTapPulse] = useState(0);

  const elapsedMsRef = useRef(0);
  const audioStartedPerfRef = useRef<number>(0);
  const needsSoundTapRef = useRef(false);
  const isHoldPausedRef = useRef(false);
  const lastRafTsRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const skippingRef = useRef(false);
  const handedOffRef = useRef(false);
  const skipFadeTimerRef = useRef<number | null>(null);
  const lastPhotoSlotRef = useRef<number>(-1);
  const onCompleteRef = useRef(onComplete);
  const onSkipRef = useRef(onSkip);

  // Press-and-hold & Canon quick-tap refs
  const holdTimerRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pressedCanonRef = useRef(false);
  const canonTapPulseStartRef = useRef<number | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
    onSkipRef.current = onSkip;
  }, [onComplete, onSkip]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const releaseHoldPause = useCallback(() => {
    clearHoldTimer();
    activePointerIdRef.current = null;
    pressedCanonRef.current = false;
    if (isHoldPausedRef.current) {
      isHoldPausedRef.current = false;
      setIsHoldPaused(false);
      lastRafTsRef.current = null;
    }
  }, [clearHoldTimer]);

  // Preload all 5 exact Canon digicam photos immediately on mount for instant 1.4s swaps
  useEffect(() => {
    SCRAPBOOK_CANON_PHOTOS.forEach((photo) => {
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = photo.src;
      } catch {
        // silent
      }
    });
  }, []);

  // Shared Deck C playback (/The Ronettes - Be My Baby.mp3 cued strictly at 1:07 / 67.0s)
  // Plays continuously even during press-and-hold pause and crossfades smoothly into Stage 4.
  useEffect(() => {
    let cancelled = false;
    handedOffRef.current = false;
    needsSoundTapRef.current = false;
    setNeedsSoundTap(false);
    audioStartedPerfRef.current = performance.now();

    void bgMusicPlayer
      .startScrapbookSoundtrack(SCRAPBOOK_BE_MY_BABY_CUE_SEC)
      .then((started) => {
        if (cancelled || completedRef.current || skippingRef.current) return;
        if (!started) {
          needsSoundTapRef.current = true;
          setNeedsSoundTap(true);
        }
      });

    const handleVisibilityChange = () => {
      if (completedRef.current || skippingRef.current || handedOffRef.current) return;
      if (document.hidden) {
        releaseHoldPause();
        bgMusicPlayer.pauseScrapbookSoundtrackForHidden();
        return;
      }
      lastRafTsRef.current = null;
      if (!needsSoundTapRef.current) {
        const audioElapsedMs = Math.max(0, performance.now() - audioStartedPerfRef.current);
        const syncedSec = computeScrapbookSyncedTimeSec(audioElapsedMs);
        void bgMusicPlayer.resumeScrapbookSoundtrackAfterVisible(syncedSec).then((resumed) => {
          if (!cancelled && !resumed && !completedRef.current && !skippingRef.current) {
            needsSoundTapRef.current = true;
            setNeedsSoundTap(true);
          }
        });
      }
    };

    const handleWindowBlur = () => {
      releaseHoldPause();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      releaseHoldPause();
      // Only stop Deck C if unmounted abnormally without handing off into Stage 4's crossfade
      if (!handedOffRef.current) {
        bgMusicPlayer.stopScrapbookSoundtrack();
      }
    };
  }, [releaseHoldPause]);

  // Single 60-120fps delta-accumulated requestAnimationFrame timeline clock (0ms -> 21500ms)
  // Delta accumulation allows smooth hold-to-pause and instant Canon tap jumps without drift.
  useEffect(() => {
    lastRafTsRef.current = null;
    completedRef.current = false;
    skippingRef.current = false;
    isHoldPausedRef.current = false;
    lastPhotoSlotRef.current = -1;
    elapsedMsRef.current = 0;

    const tick = (now: number) => {
      if (completedRef.current || skippingRef.current) return;

      if (lastRafTsRef.current === null) {
        lastRafTsRef.current = now;
      }
      const deltaMs = Math.min(80, Math.max(0, now - lastRafTsRef.current));
      lastRafTsRef.current = now;

      // Update Canon shutter-tap micro-pulse if active
      if (canonTapPulseStartRef.current !== null) {
        const pulseElapsed = Math.max(0, now - canonTapPulseStartRef.current);
        if (pulseElapsed >= CANON_TAP_PULSE_MS) {
          canonTapPulseStartRef.current = null;
          setCanonTapPulse(0);
        } else {
          setCanonTapPulse(pulseElapsed / CANON_TAP_PULSE_MS);
        }
      }

      if (!isHoldPausedRef.current) {
        const nextElapsed = Math.min(SCRAPBOOK_215_DURATION_MS, elapsedMsRef.current + deltaMs);
        elapsedMsRef.current = nextElapsed;
        setElapsedMs(nextElapsed);

        if (nextElapsed >= SCRAPBOOK_215_DURATION_MS) {
          completedRef.current = true;
          handedOffRef.current = true;
          clearHoldTimer();
          onCompleteRef.current();
          return;
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (skipFadeTimerRef.current !== null) {
        window.clearTimeout(skipFadeTimerRef.current);
        skipFadeTimerRef.current = null;
      }
      clearHoldTimer();
    };
  }, [clearHoldTimer]);

  const frame = useMemo(() => computeRelaxedScrapbookFrame(elapsedMs), [elapsedMs]);
  const canonSlot = useMemo(() => computeCanonSlotState(elapsedMs), [elapsedMs]);

  // Fire ultra-soft Web Audio shutter click on each 1.4s Scene 4 Canon LCD photo swap (respecting global mute)
  useEffect(() => {
    if (
      elapsedMs < SCRAPBOOK_215_MARKS.scene4StartMs ||
      elapsedMs >= SCRAPBOOK_215_MARKS.scene5StartMs
    ) {
      return;
    }
    if (lastPhotoSlotRef.current !== canonSlot.slotIndex) {
      lastPhotoSlotRef.current = canonSlot.slotIndex;
      if (soundEngine.isEnabled()) {
        playDigicamShutterTick();
      }
    }
  }, [elapsedMs, canonSlot.slotIndex]);

  const advanceCanonPhoto = useCallback(() => {
    if (completedRef.current || skippingRef.current) return;
    const currentMs = elapsedMsRef.current;
    if (
      currentMs < SCRAPBOOK_215_MARKS.scene4StartMs ||
      currentMs >= SCRAPBOOK_215_MARKS.scene5StartMs
    ) {
      return;
    }

    const currentSlot = computeCanonSlotState(currentMs);
    const isLastPhoto = currentSlot.photoIndex >= SCRAPBOOK_CANON_PHOTOS.length - 1;
    const nextMs = isLastPhoto
      ? SCRAPBOOK_215_MARKS.scene5StartMs
      : SCRAPBOOK_215_MARKS.scene4StartMs + (currentSlot.photoIndex + 1) * SCRAPBOOK_CANON_INTERVAL_MS;

    try {
      haptics.tap();
      if (isLastPhoto && soundEngine.isEnabled()) {
        playDigicamShutterTick();
      }
    } catch {
      // silent
    }

    canonTapPulseStartRef.current = performance.now();
    setCanonTapPulse(0.01);
    elapsedMsRef.current = nextMs;
    setElapsedMs(nextMs);
  }, []);

  const handleStagePointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (completedRef.current || skippingRef.current) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      const target = event.target as HTMLElement | null;
      if (
        target?.closest('[data-testid="scrapbook-skip-btn"], [data-testid="scrapbook-sound-btn"]')
      ) {
        return;
      }

      // Allow the final 500ms exit crossfade to complete cleanly without pausing
      if (elapsedMsRef.current >= SCRAPBOOK_215_MARKS.exitFadeStartMs) {
        return;
      }

      clearHoldTimer();
      activePointerIdRef.current = event.pointerId;
      pressOriginRef.current = { x: event.clientX, y: event.clientY };
      pressedCanonRef.current = Boolean(target?.closest('[data-testid="scrapbook-canon-camera"]'));

      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        if (
          completedRef.current ||
          skippingRef.current ||
          activePointerIdRef.current !== event.pointerId ||
          elapsedMsRef.current >= SCRAPBOOK_215_MARKS.exitFadeStartMs
        ) {
          return;
        }
        isHoldPausedRef.current = true;
        setIsHoldPaused(true);
        try {
          haptics.tap();
        } catch {
          // silent
        }
      }, HOLD_PAUSE_THRESHOLD_MS);
    },
    [clearHoldTimer],
  );

  const handleStagePointerUp = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== event.pointerId) return;

      const wasPaused = isHoldPausedRef.current;
      const wasCanon = pressedCanonRef.current;
      const dx = event.clientX - pressOriginRef.current.x;
      const dy = event.clientY - pressOriginRef.current.y;
      const movedPx = Math.hypot(dx, dy);

      releaseHoldPause();

      // Quick tap on Canon camera during Scene 4 advances cleanly to the next photo
      if (!wasPaused && wasCanon && movedPx <= CANON_TAP_MAX_MOVE_PX) {
        advanceCanonPhoto();
      }
    },
    [advanceCanonPhoto, releaseHoldPause],
  );

  const handleStagePointerCancel = useCallback(() => {
    releaseHoldPause();
  }, [releaseHoldPause]);

  const handleStageKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (completedRef.current || skippingRef.current) return;
      const target = event.target as HTMLElement | null;
      if (
        (event.key === 'Enter' || event.key === ' ') &&
        target?.closest('[data-testid="scrapbook-canon-camera"]')
      ) {
        event.preventDefault();
        advanceCanonPhoto();
      }
    },
    [advanceCanonPhoto],
  );

  const handleEnableSoundTap = useCallback(() => {
    if (completedRef.current || skippingRef.current) return;
    try {
      haptics.tap();
      soundEngine.unlock();
    } catch {
      // silent
    }
    const audioElapsedMs = Math.max(0, performance.now() - audioStartedPerfRef.current);
    const syncedSec = computeScrapbookSyncedTimeSec(audioElapsedMs);
    void bgMusicPlayer.unlockScrapbookSoundtrack(syncedSec).then((started) => {
      if (started) {
        needsSoundTapRef.current = false;
        setNeedsSoundTap(false);
      }
    });
  }, []);

  const handleSkipClick = useCallback(() => {
    if (completedRef.current || skippingRef.current) return;
    releaseHoldPause();
    skippingRef.current = true;
    handedOffRef.current = true;
    needsSoundTapRef.current = false;
    setNeedsSoundTap(false);

    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    try {
      haptics.tap();
      soundEngine.unlock();
    } catch {
      // silent
    }

    // Trigger smooth 1.2s DJ crossfade into Stage 4 Classic BGM right inside the live user gesture
    void bgMusicPlayer.handoffScrapbookToStage4(SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS);

    const skippedAt = elapsedMsRef.current;
    setSkipFadeOpacity(1);

    skipFadeTimerRef.current = window.setTimeout(() => {
      completedRef.current = true;
      if (onSkipRef.current) {
        onSkipRef.current(skippedAt);
      } else {
        onCompleteRef.current();
      }
    }, SCRAPBOOK_EXIT_CROSSFADE_MS);
  }, [releaseHoldPause]);

  // Smooth 500ms visual crossfade out directly into Stage 4 (21.0s -> 21.5s or on Skip)
  const exitFadeStartMs = SCRAPBOOK_215_MARKS.exitFadeStartMs;
  const timelineCrossfadeProgress =
    elapsedMs >= exitFadeStartMs
      ? cubicBezierEaseOut((elapsedMs - exitFadeStartMs) / SCRAPBOOK_EXIT_CROSSFADE_MS)
      : 0;
  const combinedExitFade = Math.max(timelineCrossfadeProgress, skipFadeOpacity);
  const ambientBg =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene5StartMs ? '#FCEEF4' : frame.ambientBg;
  const showSkipControl =
    frame.showSkipButton && elapsedMs < exitFadeStartMs && skipFadeOpacity === 0;
  const showHoldHint =
    elapsedMs >= SCRAPBOOK_215_MARKS.hintRevealMs &&
    elapsedMs < SCRAPBOOK_215_MARKS.scene5StartMs &&
    !needsSoundTap &&
    skipFadeOpacity === 0;

  return (
    <div
      data-testid="scrapbook-transition"
      data-scene={frame.activeScene}
      data-elapsed-ms={Math.round(frame.elapsedMs)}
      data-paused={isHoldPaused ? 'true' : 'false'}
      role="region"
      aria-label="Animated Birthday Scrapbook Finale"
      onPointerDown={handleStagePointerDown}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerCancel}
      onKeyDown={handleStageKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      className="fixed inset-0 z-[9550] flex h-[100dvh] w-full items-center justify-center overflow-hidden overscroll-none select-none transition-colors duration-500"
      style={{
        touchAction: 'manipulation',
        backgroundColor: ambientBg,
        opacity: Math.max(0, 1 - combinedExitFade),
        transitionProperty: skipFadeOpacity > 0 ? 'opacity, background-color' : 'background-color',
        transitionDuration: skipFadeOpacity > 0 ? `${SCRAPBOOK_EXIT_CROSSFADE_MS}ms` : '500ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Full-Bleed Edge-to-Edge Viewport Stage (100vw x 100dvh, zero hard square edges) */}
      <div
        data-testid="scrapbook-stage"
        className="relative h-[100dvh] w-screen overflow-hidden"
      >
        <ScrapbookStageLayers frame={frame} canonTapPulse={canonTapPulse} />
      </div>

      {/* Subtle Bottom-Left Pastel Interaction Hint (fades in after 4s, hides in Scene 5, zero dashes) */}
      <div
        data-testid="scrapbook-hold-hint"
        aria-hidden={!showHoldHint || undefined}
        className={`pointer-events-none fixed bottom-4 left-4 z-30 inline-flex items-center rounded-full border px-3 py-1 text-[11.5px] font-medium tracking-wide backdrop-blur-md transition-all duration-500 sm:bottom-6 sm:left-6 sm:px-3.5 sm:text-[12.5px] ${
          isHoldPaused
            ? 'border-[#FCE4EE]/75 bg-[#FFF6FA]/85 text-[#6E1F3F] shadow-[0_8px_20px_-6px_rgba(32,6,16,0.34)]'
            : 'border-white/30 bg-[#2B101D]/42 text-[#FFF8FB]/90 shadow-[0_6px_16px_-6px_rgba(20,5,12,0.35)]'
        } ${
          showHoldHint
            ? isHoldPaused
              ? 'translate-y-0 opacity-95'
              : 'translate-y-0 opacity-75'
            : 'translate-y-1.5 opacity-0'
        }`}
      >
        <span>{isHoldPaused ? 'Paused ✨' : 'Hold to pause ✨'}</span>
      </div>

      {/* Floating Pastel Autoplay Fallback Pill (shown only if browser blocked unmuted autoplay) */}
      {needsSoundTap && skipFadeOpacity === 0 && !frame.isComplete && (
        <button
          type="button"
          data-testid="scrapbook-sound-btn"
          onClick={handleEnableSoundTap}
          className="fixed bottom-4 left-4 z-40 inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#F5D88B]/80 bg-gradient-to-r from-[#FFF8FB] to-[#FCE4EE] px-4 py-1.5 text-[12.5px] font-bold text-[#7A2D4F] shadow-[0_12px_28px_-8px_rgba(20,5,12,0.48)] backdrop-blur-md transition-transform hover:brightness-105 active:scale-95 sm:bottom-6 sm:left-6 sm:px-5 sm:text-[13.5px]"
        >
          <span>{SCRAPBOOK_COPY.soundPillLabel}</span>
        </button>
      )}

      {/* Subtle Viewport Bottom-Right Skip Pill (fades in after 3.5s, never overlaps square artwork on phones) */}
      <button
        type="button"
        data-testid="scrapbook-skip-btn"
        onClick={handleSkipClick}
        disabled={!showSkipControl}
        aria-hidden={!showSkipControl || undefined}
        tabIndex={showSkipControl ? 0 : -1}
        className={`fixed bottom-4 right-4 z-40 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full border border-white/45 bg-[#2B101D]/68 px-4 py-1.5 text-[12.5px] font-semibold tracking-wide text-[#FFF8FB] shadow-[0_8px_22px_-6px_rgba(20,5,12,0.5)] backdrop-blur-md transition-all duration-300 hover:bg-[#2B101D]/84 active:scale-95 sm:bottom-6 sm:right-6 sm:text-[13.5px] ${
          showSkipControl
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-2 opacity-0'
        }`}
      >
        {SCRAPBOOK_COPY.skipLabel}
      </button>
    </div>
  );
}
