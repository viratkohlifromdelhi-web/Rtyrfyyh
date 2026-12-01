import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SCRAPBOOK_AUDIO_SRC,
  SCRAPBOOK_COPY,
  SCRAPBOOK_SCENE_MARKS,
  SCRAPBOOK_TOTAL_DURATION_MS,
  computeScrapbookFrame,
  playDigicamShutterTick,
} from '../utils/scrapbookTimeline';
import { soundEngine } from '../utils/soundEngine';
import { haptics } from '../utils/haptics';
import {
  SCRAPBOOK_CANON_PHOTOS,
  SCRAPBOOK_EXIT_CROSSFADE_MS,
  ScrapbookStageLayers,
  computeCanonSlotState,
  cubicBezierEaseOut,
} from './scrapbook/ScrapbookArt';

interface ScrapbookTransitionProps {
  /** Called once the 14.8s scrapbook finishes (or after skip fade-out) to open Stage 4. */
  onComplete: () => void;
  /** Called when the user explicitly taps Skip ✨ after 3.5s. */
  onSkip?: (skippedAtMs: number) => void;
}

const TARGET_AUDIO_VOLUME = 0.85;

export function ScrapbookTransition({ onComplete, onSkip }: ScrapbookTransitionProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [skipFadeOpacity, setSkipFadeOpacity] = useState(0);
  const [needsSoundTap, setNeedsSoundTap] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const elapsedMsRef = useRef(0);
  const needsSoundTapRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const skipFadeRafRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const skippingRef = useRef(false);
  const skipFadeTimerRef = useRef<number | null>(null);
  const lastPhotoSlotRef = useRef<number>(-1);
  const onCompleteRef = useRef(onComplete);
  const onSkipRef = useRef(onSkip);

  useEffect(() => {
    onCompleteRef.current = onComplete;
    onSkipRef.current = onSkip;
  }, [onComplete, onSkip]);

  const stopAudioImmediately = useCallback(() => {
    if (skipFadeRafRef.current !== null) {
      window.cancelAnimationFrame(skipFadeRafRef.current);
      skipFadeRafRef.current = null;
    }
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.pause();
      audio.volume = 0;
      audio.currentTime = 0;
    } catch {
      // silent cleanup fallback
    }
  }, []);

  // Preload all 5 exact Canon digicam photos immediately on mount for instant 800ms swaps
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

  // Synced audio playback (/3f0dce1d-8e43-41a0-88d7-b4a2bca422b3.mp3) with unmuted autoplay attempt + Tap for Sound fallback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    let cancelled = false;
    needsSoundTapRef.current = false;
    setNeedsSoundTap(false);

    try {
      audio.currentTime = 0;
      audio.muted = false;
      audio.volume = TARGET_AUDIO_VOLUME;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise.catch(() => {
          if (cancelled || completedRef.current || skippingRef.current) return;
          needsSoundTapRef.current = true;
          setNeedsSoundTap(true);
        });
      }
    } catch {
      needsSoundTapRef.current = true;
      setNeedsSoundTap(true);
    }

    const handleVisibilityChange = () => {
      const el = audioRef.current;
      if (!el) return;
      if (document.hidden) {
        try {
          el.pause();
        } catch {
          // silent
        }
        return;
      }
      if (!completedRef.current && !skippingRef.current && !needsSoundTapRef.current) {
        try {
          const targetSec = Math.max(0, elapsedMsRef.current / 1000);
          if (Number.isFinite(el.duration) && targetSec < el.duration) {
            el.currentTime = targetSec;
          }
          void el.play().catch(() => {
            if (!cancelled) {
              needsSoundTapRef.current = true;
              setNeedsSoundTap(true);
            }
          });
        } catch {
          // silent
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopAudioImmediately();
    };
  }, [stopAudioImmediately]);

  // Single 60-120fps requestAnimationFrame timeline clock (0ms -> 14800ms) + final 350ms audio fade-out
  useEffect(() => {
    startedAtRef.current = null;
    completedRef.current = false;
    skippingRef.current = false;
    lastPhotoSlotRef.current = -1;
    elapsedMsRef.current = 0;

    const audioFadeStartMs = SCRAPBOOK_TOTAL_DURATION_MS - SCRAPBOOK_EXIT_CROSSFADE_MS;

    const tick = (now: number) => {
      if (completedRef.current || skippingRef.current) return;
      if (startedAtRef.current === null) {
        startedAtRef.current = now;
      }

      const nextElapsed = Math.max(0, now - startedAtRef.current);
      const clampedElapsed = Math.min(SCRAPBOOK_TOTAL_DURATION_MS, nextElapsed);
      elapsedMsRef.current = clampedElapsed;
      setElapsedMs(clampedElapsed);

      // Smooth 500ms audio fade-out synced with the Stage 4 crossfade (14.3s -> 14.8s)
      const audio = audioRef.current;
      if (audio && !audio.paused && clampedElapsed >= audioFadeStartMs) {
        const remainingRatio = Math.max(
          0,
          (SCRAPBOOK_TOTAL_DURATION_MS - clampedElapsed) / SCRAPBOOK_EXIT_CROSSFADE_MS,
        );
        try {
          audio.volume = TARGET_AUDIO_VOLUME * remainingRatio;
        } catch {
          // silent
        }
      }

      if (nextElapsed >= SCRAPBOOK_TOTAL_DURATION_MS) {
        completedRef.current = true;
        stopAudioImmediately();
        onCompleteRef.current();
        return;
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
      if (skipFadeRafRef.current !== null) {
        window.cancelAnimationFrame(skipFadeRafRef.current);
        skipFadeRafRef.current = null;
      }
    };
  }, [stopAudioImmediately]);

  const frame = useMemo(() => computeScrapbookFrame(elapsedMs), [elapsedMs]);
  const canonSlot = useMemo(() => computeCanonSlotState(elapsedMs), [elapsedMs]);

  // Fire ultra-soft Web Audio shutter click on each 800ms Scene 4 Canon LCD photo swap (respecting global mute)
  useEffect(() => {
    if (
      elapsedMs < SCRAPBOOK_SCENE_MARKS.scene4StartMs ||
      elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene5StartMs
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

  const handleEnableSoundTap = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || completedRef.current || skippingRef.current) return;
    try {
      haptics.tap();
      soundEngine.unlock();
    } catch {
      // silent
    }
    try {
      const targetSec = Math.max(0, elapsedMsRef.current / 1000);
      if (!Number.isFinite(audio.duration) || targetSec < audio.duration) {
        audio.currentTime = targetSec;
      }
      audio.muted = false;
      audio.volume = TARGET_AUDIO_VOLUME;
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        void p
          .then(() => {
            needsSoundTapRef.current = false;
            setNeedsSoundTap(false);
          })
          .catch(() => {
            // keep pill visible if browser still rejects
          });
      } else {
        needsSoundTapRef.current = false;
        setNeedsSoundTap(false);
      }
    } catch {
      // silent
    }
  }, []);

  const handleSkipClick = useCallback(() => {
    if (completedRef.current || skippingRef.current) return;
    skippingRef.current = true;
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

    const skippedAt = elapsedMsRef.current;
    setSkipFadeOpacity(1);

    // Smooth 500ms audio fade-out synced with the Stage 4 crossfade so audio never overlaps Stage 4 BGM
    const audio = audioRef.current;
    const initialVol = audio && !audio.paused ? audio.volume : 0;
    const fadeStart = performance.now();

    if (audio && initialVol > 0) {
      const fadeStep = (now: number) => {
        const ratio = Math.max(0, 1 - (now - fadeStart) / SCRAPBOOK_EXIT_CROSSFADE_MS);
        try {
          audio.volume = initialVol * ratio;
        } catch {
          // silent
        }
        if (ratio > 0 && !completedRef.current) {
          skipFadeRafRef.current = window.requestAnimationFrame(fadeStep);
        }
      };
      skipFadeRafRef.current = window.requestAnimationFrame(fadeStep);
    }

    skipFadeTimerRef.current = window.setTimeout(() => {
      completedRef.current = true;
      stopAudioImmediately();
      if (onSkipRef.current) {
        onSkipRef.current(skippedAt);
      } else {
        onCompleteRef.current();
      }
    }, SCRAPBOOK_EXIT_CROSSFADE_MS);
  }, [stopAudioImmediately]);

  // Smooth 500ms crossfade out directly into Stage 4 (14.3s -> 14.8s or on Skip)
  const exitFadeStartMs = SCRAPBOOK_TOTAL_DURATION_MS - SCRAPBOOK_EXIT_CROSSFADE_MS;
  const timelineCrossfadeProgress =
    elapsedMs >= exitFadeStartMs
      ? cubicBezierEaseOut((elapsedMs - exitFadeStartMs) / SCRAPBOOK_EXIT_CROSSFADE_MS)
      : 0;
  const combinedExitFade = Math.max(timelineCrossfadeProgress, skipFadeOpacity);
  const ambientBg =
    elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene5StartMs ? '#FCEEF4' : frame.ambientBg;
  const showSkipControl =
    frame.showSkipButton && elapsedMs < exitFadeStartMs && skipFadeOpacity === 0;

  return (
    <div
      data-testid="scrapbook-transition"
      data-scene={frame.activeScene}
      data-elapsed-ms={Math.round(frame.elapsedMs)}
      role="region"
      aria-label="Animated Birthday Scrapbook Finale"
      className="fixed inset-0 z-[9550] flex h-[100dvh] w-full items-center justify-center overflow-hidden overscroll-none select-none transition-colors duration-500"
      style={{
        backgroundColor: ambientBg,
        opacity: Math.max(0, 1 - combinedExitFade),
        transitionProperty: skipFadeOpacity > 0 ? 'opacity, background-color' : 'background-color',
        transitionDuration: skipFadeOpacity > 0 ? `${SCRAPBOOK_EXIT_CROSSFADE_MS}ms` : '500ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Synced Scrapbook Audio Track (0.0s -> 14.8s with 500ms exit fade & clean unmount pause) */}
      <audio
        ref={audioRef}
        data-testid="scrapbook-audio"
        src={SCRAPBOOK_AUDIO_SRC}
        preload="auto"
        playsInline
      />

      {/* Centered Responsive Aspect-Square Stage (100% proportional across phones, Redmi Pad 2 Pro & desktop) */}
      <div
        data-testid="scrapbook-stage"
        className="relative aspect-square overflow-hidden shadow-[0_28px_80px_-20px_rgba(32,8,18,0.48)]"
        style={{
          width: 'min(100vw, 100dvh)',
          height: 'min(100vw, 100dvh)',
          maxWidth: '100vw',
          maxHeight: '100dvh',
        }}
      >
        <ScrapbookStageLayers frame={frame} />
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
