import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { SCRAPBOOK_COPY } from '../utils/scrapbookTimeline';
import {
  SCRAPBOOK_BE_MY_BABY_CUE_SEC,
  SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS,
  computeScrapbookSyncedTimeSec,
} from '../utils/bgmMixer';
import { bgMusicPlayer } from '../utils/musicSynth';
import { soundEngine } from '../utils/soundEngine';
import { haptics } from '../utils/haptics';
import {
  playPolaroidTapSound,
  playShutterClickSound,
  playStampThumpSound,
  playWaxPopSound,
  playWishChimeSound,
} from '../utils/scrapbookAudio';
import {
  SCRAPBOOK_34_DURATION_MS,
  SCRAPBOOK_34_MARKS,
  SCRAPBOOK_CANON_INTERVAL_MS,
  SCRAPBOOK_CANON_PHOTOS,
  SCRAPBOOK_EXIT_CROSSFADE_MS,
  ScrapbookStageLayers,
  computeCanonSlotState,
  computeScrapbook34Frame,
  cubicBezierEaseOut,
} from './scrapbook/ScrapbookArt';

const HOLD_PAUSE_THRESHOLD_MS = 220;
const PULSE_ANIM_DURATION_MS = 260;
const TAP_MAX_MOVE_PX = 22;

interface ScrapbookTransitionProps {
  /** Called once the 34.0s scrapbook finishes naturally to open/restore Stage 4. */
  onComplete: () => void;
  /** Called when the user explicitly taps Skip ✨ / Close ✨. */
  onSkip?: (skippedAtMs: number) => void;
  /** True when launched from Stage 4's Replay Scrapbook 🎞️ button. */
  isReplay?: boolean;
}

export function ScrapbookTransition({
  onComplete,
  onSkip,
  isReplay = false,
}: ScrapbookTransitionProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isExitingSkip, setIsExitingSkip] = useState(false);
  const [needsSoundTap, setNeedsSoundTap] = useState(false);
  const [isHoldPaused, setIsHoldPaused] = useState(false);

  // Interactive scene states ("Tap-to-Play, Auto-to-Flow")
  const [waxPopAtMs, setWaxPopAtMs] = useState<number | null>(null);
  const [ticketStampedAtMs, setTicketStampedAtMs] = useState<number | null>(null);
  const [canonTapPulse, setCanonTapPulse] = useState(0);
  const [selectedPolaroidIdx, setSelectedPolaroidIdx] = useState<number | null>(null);
  const [polaroidPopPulse, setPolaroidPopPulse] = useState(0);
  const [wishPuffedAtMs, setWishPuffedAtMs] = useState<number | null>(null);

  const elapsedMsRef = useRef(0);
  const audioStartedPerfRef = useRef<number>(0);
  const needsSoundTapRef = useRef(false);
  const isHoldPausedRef = useRef(false);
  const lastRafTsRef = useRef<number | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const skippingRef = useRef(false);
  const skippedAtMsRef = useRef(0);
  const handedOffRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onSkipRef = useRef(onSkip);

  // Audio one-shot guards so auto-triggers & manual taps never double-fire foley
  const waxSoundPlayedRef = useRef(false);
  const stampSoundPlayedRef = useRef(false);
  const wishSoundPlayedRef = useRef(false);
  const lastPhotoSlotRef = useRef<number>(-1);
  const waxPopAtMsRef = useRef<number | null>(null);
  const ticketStampedAtMsRef = useRef<number | null>(null);
  const wishPuffedAtMsRef = useRef<number | null>(null);

  // Hold-to-pause (> 220ms) & Quick-tap (<= 220ms) gesture refs
  const holdTimerRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pressedActionRef = useRef<
    | { kind: 'wax' }
    | { kind: 'ticket' }
    | { kind: 'canon' }
    | { kind: 'polaroid'; idx: number }
    | { kind: 'wish' }
    | null
  >(null);
  const canonTapPulseStartRef = useRef<number | null>(null);
  const polaroidPulseStartRef = useRef<number | null>(null);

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
    pressedActionRef.current = null;
    if (isHoldPausedRef.current) {
      isHoldPausedRef.current = false;
      setIsHoldPaused(false);
      lastRafTsRef.current = null;
    }
  }, [clearHoldTimer]);

  // Preload exact 5 photos immediately on mount (already cached in RAM from Stage 2/3)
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
  // Continues smoothly across hold-to-pause and crossfades cleanly into Stage 4 BGM.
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
      if (!handedOffRef.current) {
        bgMusicPlayer.stopScrapbookSoundtrack();
      }
    };
  }, [releaseHoldPause]);

  // Dedicated React-lifecycle-safe exit timer when Skip ✨ / Close ✨ is triggered
  useEffect(() => {
    if (!isExitingSkip) return;
    const timerId = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      if (onSkipRef.current) {
        onSkipRef.current(skippedAtMsRef.current);
      } else {
        onCompleteRef.current();
      }
    }, SCRAPBOOK_EXIT_CROSSFADE_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isExitingSkip]);

  // Single 60-120fps delta-accumulated requestAnimationFrame timeline clock (0ms -> 34000ms)
  useEffect(() => {
    lastRafTsRef.current = null;
    completedRef.current = false;
    skippingRef.current = false;
    isHoldPausedRef.current = false;
    lastPhotoSlotRef.current = -1;
    waxSoundPlayedRef.current = false;
    stampSoundPlayedRef.current = false;
    wishSoundPlayedRef.current = false;
    waxPopAtMsRef.current = null;
    ticketStampedAtMsRef.current = null;
    wishPuffedAtMsRef.current = null;
    elapsedMsRef.current = 0;

    const tick = (now: number) => {
      if (completedRef.current || skippingRef.current) return;

      if (lastRafTsRef.current === null) {
        lastRafTsRef.current = now;
      }
      const deltaMs = Math.min(80, Math.max(0, now - lastRafTsRef.current));
      lastRafTsRef.current = now;

      if (canonTapPulseStartRef.current !== null) {
        const pulseElapsed = Math.max(0, now - canonTapPulseStartRef.current);
        if (pulseElapsed >= 170) {
          canonTapPulseStartRef.current = null;
          setCanonTapPulse(0);
        } else {
          setCanonTapPulse(pulseElapsed / 170);
        }
      }

      if (polaroidPulseStartRef.current !== null) {
        const pulseElapsed = Math.max(0, now - polaroidPulseStartRef.current);
        if (pulseElapsed >= PULSE_ANIM_DURATION_MS) {
          polaroidPulseStartRef.current = null;
          setPolaroidPopPulse(0);
        } else {
          setPolaroidPopPulse(pulseElapsed / PULSE_ANIM_DURATION_MS);
        }
      }

      if (!isHoldPausedRef.current) {
        const nextElapsed = Math.min(SCRAPBOOK_34_DURATION_MS, elapsedMsRef.current + deltaMs);
        elapsedMsRef.current = nextElapsed;
        setElapsedMs(nextElapsed);

        if (nextElapsed >= SCRAPBOOK_34_DURATION_MS) {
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
      clearHoldTimer();
    };
  }, [clearHoldTimer]);

  const frame = useMemo(() => computeScrapbook34Frame(elapsedMs), [elapsedMs]);
  const canonSlot = useMemo(() => computeCanonSlotState(elapsedMs), [elapsedMs]);

  // Auto-to-Flow micro-foley triggers (fire once cleanly if user lets scenes play automatically)
  useEffect(() => {
    if (!waxSoundPlayedRef.current && elapsedMs >= (waxPopAtMsRef.current ?? SCRAPBOOK_34_MARKS.waxAutoPopMs)) {
      waxSoundPlayedRef.current = true;
      playWaxPopSound();
    }
    if (!stampSoundPlayedRef.current && elapsedMs >= (ticketStampedAtMsRef.current ?? SCRAPBOOK_34_MARKS.ticketAutoStampMs)) {
      stampSoundPlayedRef.current = true;
      playStampThumpSound();
    }
    if (!wishSoundPlayedRef.current && elapsedMs >= (wishPuffedAtMsRef.current ?? SCRAPBOOK_34_MARKS.wishAutoPuffMs)) {
      wishSoundPlayedRef.current = true;
      playWishChimeSound();
    }
  }, [elapsedMs]);

  // Retro digicam mechanical shutter click + soft haptic on each 1.4s Scene 5 photo swap
  useEffect(() => {
    if (
      elapsedMs < SCRAPBOOK_34_MARKS.scene5StartMs ||
      elapsedMs >= SCRAPBOOK_34_MARKS.scene6StartMs
    ) {
      return;
    }
    if (lastPhotoSlotRef.current !== canonSlot.slotIndex) {
      lastPhotoSlotRef.current = canonSlot.slotIndex;
      playShutterClickSound();
      try {
        haptics.tap();
      } catch {
        // silent
      }
    }
  }, [elapsedMs, canonSlot.slotIndex]);

  // Scene 2 interactive wax-seal pop (during beats 2/1)
  const triggerWaxSealPop = useCallback(() => {
    const nowMs = elapsedMsRef.current;
    if (nowMs < 5800 || nowMs >= SCRAPBOOK_34_MARKS.scene3StartMs) return;
    if (waxPopAtMsRef.current !== null) return;
    waxPopAtMsRef.current = nowMs;
    setWaxPopAtMs(nowMs);
    if (!waxSoundPlayedRef.current) {
      waxSoundPlayedRef.current = true;
      playWaxPopSound();
    }
    try {
      haptics.tap();
    } catch {
      // silent
    }
  }, []);

  // Scene 4 interactive Chapter 17 stamp slam
  const triggerTicketStamp = useCallback(() => {
    const nowMs = elapsedMsRef.current;
    if (nowMs < SCRAPBOOK_34_MARKS.scene4StartMs || nowMs >= SCRAPBOOK_34_MARKS.scene5StartMs) {
      return;
    }
    if (ticketStampedAtMsRef.current !== null || nowMs >= SCRAPBOOK_34_MARKS.ticketAutoStampMs) {
      return;
    }
    ticketStampedAtMsRef.current = nowMs;
    setTicketStampedAtMs(nowMs);
    if (!stampSoundPlayedRef.current) {
      stampSoundPlayedRef.current = true;
      playStampThumpSound();
    }
    try {
      haptics.tap();
    } catch {
      // silent
    }
  }, []);

  // Scene 5 interactive Canon LCD quick-tap advance
  const advanceCanonPhoto = useCallback(() => {
    if (completedRef.current || skippingRef.current) return;
    const currentMs = elapsedMsRef.current;
    if (
      currentMs < SCRAPBOOK_34_MARKS.scene5StartMs ||
      currentMs >= SCRAPBOOK_34_MARKS.scene6StartMs
    ) {
      return;
    }

    const currentSlot = computeCanonSlotState(currentMs);
    const isLastPhoto = currentSlot.photoIndex >= SCRAPBOOK_CANON_PHOTOS.length - 1;
    const nextMs = isLastPhoto
      ? SCRAPBOOK_34_MARKS.scene6StartMs
      : SCRAPBOOK_34_MARKS.scene5StartMs +
        (currentSlot.photoIndex + 1) * SCRAPBOOK_CANON_INTERVAL_MS;

    try {
      haptics.tap();
      if (isLastPhoto) {
        playShutterClickSound();
      }
    } catch {
      // silent
    }

    canonTapPulseStartRef.current = performance.now();
    setCanonTapPulse(0.01);
    elapsedMsRef.current = nextMs;
    setElapsedMs(nextMs);
  }, []);

  // Scene 6 interactive Polaroid pop forward / toggle
  const togglePolaroidPop = useCallback((idx: number) => {
    const nowMs = elapsedMsRef.current;
    if (nowMs < SCRAPBOOK_34_MARKS.scene6StartMs || nowMs >= SCRAPBOOK_34_MARKS.scene7StartMs) {
      return;
    }
    setSelectedPolaroidIdx((prev) => (prev === idx ? null : idx));
    polaroidPulseStartRef.current = performance.now();
    setPolaroidPopPulse(0.01);
    playPolaroidTapSound();
    try {
      haptics.tap();
    } catch {
      // silent
    }
  }, []);

  // Scene 7 interactive strawberry cake candle wish blowout
  const triggerCakeWishPuff = useCallback(() => {
    const nowMs = elapsedMsRef.current;
    if (nowMs < SCRAPBOOK_34_MARKS.scene7StartMs || nowMs >= SCRAPBOOK_34_MARKS.scene8StartMs) {
      return;
    }
    if (wishPuffedAtMsRef.current !== null || nowMs >= SCRAPBOOK_34_MARKS.wishAutoPuffMs) {
      return;
    }
    wishPuffedAtMsRef.current = nowMs;
    setWishPuffedAtMs(nowMs);
    if (!wishSoundPlayedRef.current) {
      wishSoundPlayedRef.current = true;
      playWishChimeSound();
    }
    try {
      haptics.celebrate();
    } catch {
      // silent
    }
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

      if (elapsedMsRef.current >= SCRAPBOOK_34_MARKS.exitFadeStartMs) {
        return;
      }

      clearHoldTimer();
      activePointerIdRef.current = event.pointerId;
      pressOriginRef.current = { x: event.clientX, y: event.clientY };

      // Identify dedicated scene tap target (if any) without blocking Hold-to-Pause
      const polaroidEl = target?.closest<HTMLElement>('[data-testid^="scrapbook-polaroid-"]');
      if (polaroidEl) {
        const idx = Number(polaroidEl.dataset.testid?.replace('scrapbook-polaroid-', ''));
        pressedActionRef.current = Number.isFinite(idx) ? { kind: 'polaroid', idx } : null;
      } else if (target?.closest('[data-testid="scrapbook-wax-seal"]')) {
        pressedActionRef.current = { kind: 'wax' };
      } else if (target?.closest('[data-testid="scrapbook-ticket"]')) {
        pressedActionRef.current = { kind: 'ticket' };
      } else if (target?.closest('[data-testid="scrapbook-canon-camera"]')) {
        pressedActionRef.current = { kind: 'canon' };
      } else if (target?.closest('[data-testid="scrapbook-cake-wish"]')) {
        pressedActionRef.current = { kind: 'wish' };
      } else {
        pressedActionRef.current = null;
      }

      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        if (
          completedRef.current ||
          skippingRef.current ||
          activePointerIdRef.current !== event.pointerId ||
          elapsedMsRef.current >= SCRAPBOOK_34_MARKS.exitFadeStartMs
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
      const action = pressedActionRef.current;
      const dx = event.clientX - pressOriginRef.current.x;
      const dy = event.clientY - pressOriginRef.current.y;
      const movedPx = Math.hypot(dx, dy);

      releaseHoldPause();

      if (!wasPaused && action && movedPx <= TAP_MAX_MOVE_PX) {
        switch (action.kind) {
          case 'wax':
            triggerWaxSealPop();
            break;
          case 'ticket':
            triggerTicketStamp();
            break;
          case 'canon':
            advanceCanonPhoto();
            break;
          case 'polaroid':
            togglePolaroidPop(action.idx);
            break;
          case 'wish':
            triggerCakeWishPuff();
            break;
        }
      }
    },
    [
      advanceCanonPhoto,
      releaseHoldPause,
      togglePolaroidPop,
      triggerCakeWishPuff,
      triggerTicketStamp,
      triggerWaxSealPop,
    ],
  );

  const handleStagePointerCancel = useCallback(() => {
    releaseHoldPause();
  }, [releaseHoldPause]);

  const handleStageKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (completedRef.current || skippingRef.current) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target as HTMLElement | null;
      const polaroidEl = target?.closest<HTMLElement>('[data-testid^="scrapbook-polaroid-"]');
      if (polaroidEl) {
        event.preventDefault();
        const idx = Number(polaroidEl.dataset.testid?.replace('scrapbook-polaroid-', ''));
        if (Number.isFinite(idx)) togglePolaroidPop(idx);
      } else if (target?.closest('[data-testid="scrapbook-wax-seal"]')) {
        event.preventDefault();
        triggerWaxSealPop();
      } else if (target?.closest('[data-testid="scrapbook-ticket"]')) {
        event.preventDefault();
        triggerTicketStamp();
      } else if (target?.closest('[data-testid="scrapbook-canon-camera"]')) {
        event.preventDefault();
        advanceCanonPhoto();
      } else if (target?.closest('[data-testid="scrapbook-cake-wish"]')) {
        event.preventDefault();
        triggerCakeWishPuff();
      }
    },
    [
      advanceCanonPhoto,
      togglePolaroidPop,
      triggerCakeWishPuff,
      triggerTicketStamp,
      triggerWaxSealPop,
    ],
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

    // For initial Stage 3.5 -> Stage 4 skip, kick off the 1.2s DJ crossfade inside the live gesture.
    // For Stage 4 Replay mode, App.tsx's finishScrapbook restores the saved Stage 4 BGM mode cleanly.
    if (!isReplay) {
      void bgMusicPlayer.handoffScrapbookToStage4(SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS);
    }

    skippedAtMsRef.current = elapsedMsRef.current;
    setIsExitingSkip(true);
  }, [isReplay, releaseHoldPause]);

  const exitFadeStartMs = SCRAPBOOK_34_MARKS.exitFadeStartMs;
  const timelineCrossfadeProgress =
    elapsedMs >= exitFadeStartMs
      ? cubicBezierEaseOut((elapsedMs - exitFadeStartMs) / SCRAPBOOK_EXIT_CROSSFADE_MS)
      : 0;
  const combinedExitFade = Math.max(timelineCrossfadeProgress, isExitingSkip ? 1 : 0);
  const showSkipControl =
    (isReplay || frame.showSkipButton) && elapsedMs < exitFadeStartMs && !isExitingSkip;
  const showHoldHint =
    elapsedMs >= SCRAPBOOK_34_MARKS.hintRevealMs &&
    elapsedMs < SCRAPBOOK_34_MARKS.scene8StartMs &&
    !needsSoundTap &&
    !isExitingSkip;

  const interactiveState = useMemo(
    () => ({
      waxPopAtMs,
      ticketStampedAtMs,
      canonTapPulse,
      selectedPolaroidIdx,
      polaroidPopPulse,
      wishPuffedAtMs,
    }),
    [
      waxPopAtMs,
      ticketStampedAtMs,
      canonTapPulse,
      selectedPolaroidIdx,
      polaroidPopPulse,
      wishPuffedAtMs,
    ],
  );

  return (
    <div
      data-testid="scrapbook-transition"
      data-scene={frame.activeScene}
      data-elapsed-ms={Math.round(frame.elapsedMs)}
      data-paused={isHoldPaused ? 'true' : 'false'}
      data-replay={isReplay ? 'true' : 'false'}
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
        backgroundColor: frame.ambientBg,
        opacity: Math.max(0, 1 - combinedExitFade),
        transitionProperty: isExitingSkip ? 'opacity, background-color' : 'background-color',
        transitionDuration: isExitingSkip ? `${SCRAPBOOK_EXIT_CROSSFADE_MS}ms` : '500ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Top Champagne-Gold Hairline Progress Ribbon pinned neatly inside safe-area */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 z-50 px-0"
        style={{ top: 'env(safe-area-inset-top, 0px)' }}
      >
        <div className="h-[2.5px] w-full bg-white/18">
          <div
            data-testid="scrapbook-progress-bar"
            className="h-full w-full origin-left will-change-transform"
            style={{
              transform: `scaleX(${frame.progress.toFixed(4)})`,
              background:
                'linear-gradient(90deg, #E5BC62 0%, #F9E3A6 55%, #ECA4BE 100%)',
              boxShadow: '0 0 8px rgba(246, 212, 128, 0.65)',
            }}
          />
        </div>
      </div>

      {/* Full-Bleed Edge-to-Edge Viewport Stage (100vw x 100dvh, zero hard square edges) */}
      <div
        data-testid="scrapbook-stage"
        className="relative h-[100dvh] w-screen overflow-hidden"
      >
        <ScrapbookStageLayers frame={frame} interactive={interactiveState} />
      </div>

      {/* Subtle Bottom-Left Pastel Hold-to-Pause Hint (fades in after 4s, hides in Scene 8) */}
      <div
        data-testid="scrapbook-hold-hint"
        aria-hidden={!showHoldHint || undefined}
        className={`pointer-events-none fixed bottom-4 left-4 z-50 inline-flex items-center rounded-full border px-3 py-1 text-[11.5px] font-medium tracking-wide backdrop-blur-md transition-all duration-500 sm:bottom-6 sm:left-6 sm:px-3.5 sm:text-[12.5px] ${
          isHoldPaused
            ? 'border-[#FCE4EE]/75 bg-[#FFF6FA]/88 text-[#6E1F3F] shadow-[0_8px_20px_-6px_rgba(32,6,16,0.34)]'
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
      {needsSoundTap && !isExitingSkip && !frame.isComplete && (
        <button
          type="button"
          data-testid="scrapbook-sound-btn"
          onClick={handleEnableSoundTap}
          className="fixed bottom-4 left-4 z-50 inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-[#F5D88B]/80 bg-gradient-to-r from-[#FFF8FB] to-[#FCE4EE] px-4 py-1.5 text-[12.5px] font-bold text-[#7A2D4F] shadow-[0_12px_28px_-8px_rgba(20,5,12,0.48)] backdrop-blur-md transition-transform hover:brightness-105 active:scale-95 sm:bottom-6 sm:left-6 sm:px-5 sm:text-[13.5px]"
        >
          <span>{SCRAPBOOK_COPY.soundPillLabel}</span>
        </button>
      )}

      {/* Subtle Viewport Bottom-Right Skip / Close Pill */}
      <button
        type="button"
        data-testid="scrapbook-skip-btn"
        onClick={handleSkipClick}
        disabled={!showSkipControl}
        aria-hidden={!showSkipControl || undefined}
        tabIndex={showSkipControl ? 0 : -1}
        className={`fixed bottom-4 right-4 z-50 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full border border-white/45 bg-[#2B101D]/68 px-4 py-1.5 text-[12.5px] font-semibold tracking-wide text-[#FFF8FB] shadow-[0_8px_22px_-6px_rgba(20,5,12,0.5)] backdrop-blur-md transition-all duration-300 hover:bg-[#2B101D]/84 active:scale-95 sm:bottom-6 sm:right-6 sm:text-[13.5px] ${
          showSkipControl
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-2 opacity-0'
        }`}
      >
        {isReplay ? 'Close ✨' : SCRAPBOOK_COPY.skipLabel}
      </button>
    </div>
  );
}
