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
  playFoilRevealChime,
  playModinoChirpSound,
  playPageTurnSound,
  playPolaroidTapSound,
  playShutterClickSound,
  playStampThumpSound,
  playWaxPopSound,
  playWishChimeSound,
} from '../utils/scrapbookAudio';
import {
  SCRAPBOOK_46_DURATION_MS,
  SCRAPBOOK_46_MARKS,
  SCRAPBOOK_CANON_INTERVAL_MS,
  SCRAPBOOK_CANON_PHOTOS,
  SCRAPBOOK_EXIT_CROSSFADE_MS,
  SCRAPBOOK_SCENE_WINDOWS,
  ScrapbookStageLayers,
  areDiscreteStatesEqual,
  clampUnit,
  computeCanonPhotoIndex46,
  computeScrapbook46DiscreteState,
  cubicBezierEaseOut,
  cubicBezierPageTurn,
  type Scrapbook46DiscreteState,
} from './scrapbook/ScrapbookArt';

const HOLD_PAUSE_THRESHOLD_MS = 220;
const TAP_MAX_MOVE_PX = 22;
const EDGE_SCRUB_FRACTION = 0.16;

const SCRAPBOOK_SCOPED_CSS = `
@keyframes scrapbookBeat129 {
  0%, 100% { transform: scale3d(1, 1, 1); opacity: 0.88; }
  36% { transform: scale3d(1.12, 1.12, 1); opacity: 1; }
}
@keyframes scrapbookCoverIntro {
  0% { opacity: 0; transform: translate3d(0, 18px, 0); }
  100% { opacity: 1; transform: translate3d(0, 0, 0); }
}
@keyframes scrapbookFlameFlicker {
  0%, 100% { transform: rotate(-4deg) scale(0.95, 1.05); }
  33% { transform: rotate(4.5deg) scale(1.06, 0.94); }
  66% { transform: rotate(-2.5deg) scale(1.03, 1.07); }
}
@keyframes scrapbookTeddyBounce {
  0%, 100% { transform: translate3d(0, 0, 0) scaleY(1); }
  50% { transform: translate3d(0, -4px, 0) scaleY(1.018); }
}
@keyframes scrapbookTulipSway {
  0%, 100% { transform: rotate(-1.4deg); }
  50% { transform: rotate(1.4deg); }
}
@keyframes scrapbookTulipSwayAlt {
  0%, 100% { transform: rotate(1.4deg); }
  50% { transform: rotate(-1.4deg); }
}
@keyframes scrapbookBeatPop {
  0% { opacity: 0; transform: translate3d(-50%, -50%, 0) scale(0.8); }
  26% { opacity: 1; transform: translate3d(-50%, -50%, 0) scale(1.03); }
  82% { opacity: 1; transform: translate3d(-50%, -50%, 0) scale(1); }
  100% { opacity: 0; transform: translate3d(-50%, -50%, 0) scale(0.98); }
}
@keyframes scrapbookCardEnter {
  0% { opacity: 0; transform: translate3d(0, 22px, 0) scale3d(0.94, 0.94, 1); }
  100% { opacity: 1; transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
}
@keyframes scrapbookFadeIn {
  0% { opacity: 0; }
  100% { opacity: 1; }
}
@keyframes scrapbookDustBurst {
  0% { opacity: 0; transform: scale3d(0.42, 0.42, 1); }
  28% { opacity: 1; transform: scale3d(1.04, 1.04, 1); }
  100% { opacity: 0; transform: scale3d(1.22, 1.22, 1); }
}
@keyframes scrapbookInkSweep {
  0% { opacity: 0; clip-path: inset(0 100% 0 0); }
  15% { opacity: 1; }
  100% { opacity: 1; clip-path: inset(0 0% 0 0); }
}
@keyframes scrapbookFlourishDraw {
  0% { stroke-dashoffset: 140; opacity: 0; }
  10% { opacity: 0.92; }
  100% { stroke-dashoffset: 0; opacity: 0.92; }
}
@keyframes scrapbookFlourishStar {
  0% { opacity: 0; transform: scale3d(0.55, 0.55, 1); }
  100% { opacity: 1; transform: scale3d(1, 1, 1); }
}
@keyframes scrapbookStampSlam {
  0% { opacity: 0; transform: rotate(-11deg) scale3d(1.62, 1.62, 1); }
  55% { opacity: 1; transform: rotate(-11deg) scale3d(0.92, 0.92, 1); }
  100% { opacity: 1; transform: rotate(-11deg) scale3d(1, 1, 1); }
}
@keyframes scrapbookDigicamFloat {
  0%, 100% { transform: translate3d(0, -3px, 0) rotate(-5deg); }
  50% { transform: translate3d(0, 3px, 0) rotate(-5deg); }
}
@keyframes scrapbookTapDip {
  0% { transform: scale3d(1, 1, 1); }
  45% { transform: scale3d(0.974, 0.974, 1); }
  100% { transform: scale3d(1, 1, 1); }
}
@keyframes scrapbookPhotoSettle {
  0% { transform: scale3d(1.045, 1.045, 1); }
  100% { transform: scale3d(1, 1, 1); }
}
@keyframes scrapbookShutterFlash {
  0% { opacity: 0.48; }
  100% { opacity: 0; }
}
@keyframes scrapbookPolaroidLaydown {
  0% { opacity: 0; transform: translate3d(0, 34px, 0) scale3d(0.92, 0.92, 1); }
  100% { opacity: 1; transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
}
@keyframes scrapbookModinoHop {
  0% { transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
  32% { transform: translate3d(0, -18px, 0) scale3d(1.04, 1.04, 1); }
  64% { transform: translate3d(0, 4px, 0) scale3d(0.97, 0.97, 1); }
  100% { transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
}
@keyframes scrapbookWishHalo {
  0% { opacity: 0; transform: scale3d(0.9, 0.9, 1); }
  42% { opacity: 0.92; transform: scale3d(2.3, 2.3, 1); }
  100% { opacity: 0; transform: scale3d(3.1, 3.1, 1); }
}
@keyframes scrapbookSmokeRise {
  0% { opacity: 0; transform: translate3d(0, 4px, 0); }
  30% { opacity: 0.78; }
  100% { opacity: 0; transform: translate3d(0, -64px, 0); }
}
@keyframes scrapbookOrbDrift {
  0% { transform: translate3d(0, 0, 0); }
  100% { transform: translate3d(8px, -165px, 0); }
}

.scrapbook-beat-129 {
  animation: scrapbookBeat129 0.465s ease-in-out infinite;
  will-change: transform, opacity;
}
.scrapbook-cover-intro {
  animation: scrapbookCoverIntro 620ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.scrapbook-flame-flicker {
  animation: scrapbookFlameFlicker 0.56s ease-in-out infinite;
}
.scrapbook-teddy-bounce {
  animation: scrapbookTeddyBounce 1.65s ease-in-out infinite;
}
.scrapbook-tulip-sway {
  animation: scrapbookTulipSway 3.2s ease-in-out infinite;
}
.scrapbook-tulip-sway-alt {
  animation: scrapbookTulipSwayAlt 3.4s ease-in-out infinite;
}
.scrapbook-beat-pop {
  animation: scrapbookBeatPop 650ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.scrapbook-card-enter {
  animation: scrapbookCardEnter 460ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.scrapbook-fade-in {
  animation: scrapbookFadeIn 380ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.scrapbook-dust-burst {
  animation: scrapbookDustBurst 680ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.scrapbook-ink-sweep {
  animation: scrapbookInkSweep 850ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.scrapbook-flourish-draw {
  animation: scrapbookFlourishDraw 540ms cubic-bezier(0.22, 1, 0.36, 1) 2320ms both;
}
.scrapbook-flourish-star {
  animation: scrapbookFlourishStar 420ms cubic-bezier(0.22, 1, 0.36, 1) 2620ms both;
}
.scrapbook-stamp-slam {
  animation: scrapbookStampSlam 340ms cubic-bezier(0.22, 1.35, 0.36, 1) both;
}
.scrapbook-digicam-float {
  animation: scrapbookDigicamFloat 2.8s ease-in-out infinite;
}
.scrapbook-tap-dip {
  animation: scrapbookTapDip 180ms ease-out both;
}
.scrapbook-photo-settle {
  animation: scrapbookPhotoSettle 1360ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.scrapbook-shutter-flash {
  animation: scrapbookShutterFlash 165ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.scrapbook-polaroid-laydown {
  animation: scrapbookPolaroidLaydown 480ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.scrapbook-modino-hop {
  animation: scrapbookModinoHop 420ms cubic-bezier(0.22, 1.32, 0.36, 1) both;
}
.scrapbook-wish-halo {
  animation: scrapbookWishHalo 820ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.scrapbook-smoke-rise {
  animation: scrapbookSmokeRise 920ms ease-out forwards;
}
.scrapbook-orb-drift {
  animation: scrapbookOrbDrift 3.6s linear infinite;
}

[data-testid="scrapbook-transition"][data-paused="true"] * {
  animation-play-state: paused !important;
}
`;

function isPreviewScrapbookUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('preview_scrapbook') === '1';
  } catch {
    return false;
  }
}

interface ScrapbookTransitionProps {
  /** Called once the 46.0s scrapbook finishes naturally to open/restore Stage 4. */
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
  const canEdgeScrub = useMemo(() => isReplay || isPreviewScrapbookUrl(), [isReplay]);

  // Discrete React state (ONLY updates at scene/beat/overlay boundaries — ZERO per-frame setState!)
  const [discrete, setDiscrete] = useState<Scrapbook46DiscreteState>(() =>
    computeScrapbook46DiscreteState(0),
  );
  const [isExitingSkip, setIsExitingSkip] = useState(false);
  const [needsSoundTap, setNeedsSoundTap] = useState(false);
  const [isHoldPaused, setIsHoldPaused] = useState(false);
  const [isScratching, setIsScratching] = useState(false);

  // Interactive scene flags ("Tap-to-Play, Auto-to-Flow")
  const [waxPopped, setWaxPopped] = useState(false);
  const [ticketStamped, setTicketStamped] = useState(false);
  const [scratchRevealed, setScratchRevealed] = useState(false);
  const [canonTapNonce, setCanonTapNonce] = useState(0);
  const [selectedPolaroidIdx, setSelectedPolaroidIdx] = useState<number | null>(null);
  const [modinoTapped, setModinoTapped] = useState(false);
  const [wishPuffed, setWishPuffed] = useState(false);

  // Direct DOM refs updated smoothly inside rAF (ZERO React re-renders)
  const rootRef = useRef<HTMLDivElement | null>(null);
  const segmentFillRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cloudWipeRef = useRef<HTMLDivElement | null>(null);
  const crimsonWipeRef = useRef<HTMLDivElement | null>(null);
  const pageTurnPageRef = useRef<HTMLDivElement | null>(null);
  const pageTurnShadowRef = useRef<HTMLDivElement | null>(null);
  const champagneBloomRef = useRef<HTMLDivElement | null>(null);

  const motionRefs = useMemo(
    () => ({
      cloudWipeRef,
      crimsonWipeRef,
      pageTurnPageRef,
      pageTurnShadowRef,
      champagneBloomRef,
    }),
    [],
  );

  // Mutable clock & lifecycle refs
  const elapsedMsRef = useRef(0);
  const discreteRef = useRef<Scrapbook46DiscreteState>(discrete);
  const audioStartedPerfRef = useRef<number>(0);
  const needsSoundTapRef = useRef(false);
  const isHoldPausedRef = useRef(false);
  const isScratchingRef = useRef(false);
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
  const foilSoundPlayedRef = useRef(false);
  const pageTurnSoundPlayedRef = useRef(false);
  const wishSoundPlayedRef = useRef(false);
  const lastPhotoSlotRef = useRef<number>(-1);
  const waxPoppedRef = useRef(false);
  const ticketStampedRef = useRef(false);
  const scratchRevealedRef = useRef(false);
  const modinoTappedRef = useRef(false);
  const wishPuffedRef = useRef(false);

  // Hold-to-pause (> 220ms) & Quick-tap (<= 220ms) gesture refs
  const holdTimerRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pressedActionRef = useRef<
    | { kind: 'wax' }
    | { kind: 'ticket' }
    | { kind: 'canon' }
    | { kind: 'polaroid'; idx: number }
    | { kind: 'modino' }
    | { kind: 'wish' }
    | null
  >(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
    onSkipRef.current = onSkip;
  }, [onComplete, onSkip]);

  /**
   * Direct DOM motion synchronizer invoked from rAF & scene-scrubbing without triggering React renders.
   */
  const syncMotionRefs = useCallback((ms: number) => {
    const rootEl = rootRef.current;
    if (rootEl) {
      rootEl.dataset.elapsedMs = String(Math.round(ms));
      if (!skippingRef.current) {
        if (ms >= SCRAPBOOK_46_MARKS.exitFadeStartMs) {
          const fadeT = cubicBezierEaseOut(
            (ms - SCRAPBOOK_46_MARKS.exitFadeStartMs) / SCRAPBOOK_EXIT_CROSSFADE_MS,
          );
          rootEl.style.opacity = String(Math.max(0, 1 - fadeT));
        } else if (rootEl.style.opacity !== '1') {
          rootEl.style.opacity = '1';
        }
      }
    }

    // 10-segment Instagram-Stories top progress bar
    for (let i = 0; i < SCRAPBOOK_SCENE_WINDOWS.length; i += 1) {
      const segEl = segmentFillRefs.current[i];
      if (!segEl) continue;
      const win = SCRAPBOOK_SCENE_WINDOWS[i];
      let ratio = 0;
      if (ms >= win.endMs) {
        ratio = 1;
      } else if (ms > win.startMs) {
        ratio = clampUnit((ms - win.startMs) / (win.endMs - win.startMs));
      }
      segEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    // Transition 1: Cloud Sparkle Wipe (1800ms -> 3400ms, feathers out 3180ms -> 3600ms)
    const cloudEl = cloudWipeRef.current;
    if (cloudEl) {
      const cloudLinear = clampUnit(
        (ms - SCRAPBOOK_46_MARKS.cloudWipeStartMs) /
          (SCRAPBOOK_46_MARKS.cloudWipeEndMs - SCRAPBOOK_46_MARKS.cloudWipeStartMs),
      );
      const smoothCloud = cubicBezierEaseOut(cloudLinear);
      const entryOp = clampUnit((ms - SCRAPBOOK_46_MARKS.cloudWipeStartMs) / 240);
      const exitOp = ms > 3180 ? 1 - cubicBezierEaseOut((ms - 3180) / 420) : 1;
      const translateY = (smoothCloud - 1) * 106;
      cloudEl.style.opacity = (entryOp * exitOp).toFixed(3);
      cloudEl.style.transform = `translate3d(0, ${translateY.toFixed(3)}%, 0)`;
    }

    // Transition 2: Deep Crimson Torn-Paper Wipe (19200ms -> 20400ms, feathers out 20280ms -> 20560ms)
    const crimsonEl = crimsonWipeRef.current;
    if (crimsonEl) {
      const crimsonLinear = clampUnit(
        (ms - SCRAPBOOK_46_MARKS.crimsonWipeStartMs) /
          (SCRAPBOOK_46_MARKS.crimsonWipeEndMs - SCRAPBOOK_46_MARKS.crimsonWipeStartMs),
      );
      const smoothCrimson = cubicBezierEaseOut(crimsonLinear);
      const exitOp = ms > 20280 ? 1 - cubicBezierEaseOut((ms - 20280) / 280) : 1;
      const translateY = (smoothCrimson - 1) * 108;
      crimsonEl.style.opacity = exitOp.toFixed(3);
      crimsonEl.style.transform = `translate3d(0, ${translateY.toFixed(3)}%, 0)`;
    }

    // Scene 7 -> Scene 8: 3D Notebook Page-Turn (32300ms -> 33200ms)
    const pageEl = pageTurnPageRef.current;
    const shadowEl = pageTurnShadowRef.current;
    if (pageEl) {
      if (ms >= SCRAPBOOK_46_MARKS.pageTurnStartMs && ms <= SCRAPBOOK_46_MARKS.pageTurnEndMs) {
        const rawT =
          (ms - SCRAPBOOK_46_MARKS.pageTurnStartMs) /
          (SCRAPBOOK_46_MARKS.pageTurnEndMs - SCRAPBOOK_46_MARKS.pageTurnStartMs);
        const eased = cubicBezierPageTurn(rawT);
        const angle = -(eased * 108);
        pageEl.style.transform = `rotateY(${angle.toFixed(2)}deg)`;
        if (shadowEl) {
          const shadowOp = Math.sin(clampUnit(rawT) * Math.PI);
          shadowEl.style.opacity = shadowOp.toFixed(3);
        }
      } else if (ms < SCRAPBOOK_46_MARKS.pageTurnStartMs) {
        pageEl.style.transform = 'rotateY(0deg)';
        if (shadowEl) shadowEl.style.opacity = '0';
      }
    }

    // Champagne-Gold Sparkle Bloom bridging Scene 9 -> Scene 10 (peaks at 42400ms)
    const bloomEl = champagneBloomRef.current;
    if (bloomEl) {
      const rampIn =
        ms >= SCRAPBOOK_46_MARKS.bloomStartMs && ms < SCRAPBOOK_46_MARKS.scene10StartMs
          ? Math.pow(
              clampUnit(
                (ms - SCRAPBOOK_46_MARKS.bloomStartMs) /
                  (SCRAPBOOK_46_MARKS.scene10StartMs - SCRAPBOOK_46_MARKS.bloomStartMs),
              ),
              1.5,
            ) * 0.96
          : 0;
      const fadeOut =
        ms >= SCRAPBOOK_46_MARKS.scene10StartMs && ms < SCRAPBOOK_46_MARKS.bloomEndMs
          ? 0.96 *
            (1 -
              cubicBezierEaseOut(
                (ms - SCRAPBOOK_46_MARKS.scene10StartMs) /
                  (SCRAPBOOK_46_MARKS.bloomEndMs - SCRAPBOOK_46_MARKS.scene10StartMs),
              ))
          : 0;
      bloomEl.style.opacity = Math.max(rampIn, fadeOut).toFixed(3);
    }
  }, []);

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

  // Preload exact 5 photos with img.decode() immediately on mount
  useEffect(() => {
    SCRAPBOOK_CANON_PHOTOS.forEach((photo) => {
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = photo.src;
        if (typeof img.decode === 'function') {
          void img.decode().catch(() => {
            // silent
          });
        }
      } catch {
        // silent
      }
    });
  }, []);

  // Shared Deck C playback (/The Ronettes - Be My Baby.mp3 cued strictly at 1:07 / 67.0s)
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

  // Helper to commit a discrete timeline jump (used by Canon quick-tap & Replay/Preview edge scrubbing)
  const seekTimelineToMs = useCallback(
    (targetMs: number, syncAudioTrack: boolean) => {
      const clampedMs = Math.max(0, Math.min(SCRAPBOOK_46_DURATION_MS - 100, targetMs));
      elapsedMsRef.current = clampedMs;
      lastRafTsRef.current = null;

      // Reset downstream one-shot states when scrubbing backward so re-playing any scene feels fresh
      if (clampedMs < SCRAPBOOK_46_MARKS.waxAutoPopMs) {
        waxPoppedRef.current = false;
        setWaxPopped(false);
        waxSoundPlayedRef.current = false;
      }
      if (clampedMs < SCRAPBOOK_46_MARKS.ticketAutoStampMs) {
        ticketStampedRef.current = false;
        setTicketStamped(false);
        stampSoundPlayedRef.current = false;
      }
      if (clampedMs < SCRAPBOOK_46_MARKS.scratchAutoRevealMs) {
        scratchRevealedRef.current = false;
        setScratchRevealed(false);
        foilSoundPlayedRef.current = false;
      }
      if (clampedMs < SCRAPBOOK_46_MARKS.scene6StartMs) {
        lastPhotoSlotRef.current = -1;
      }
      if (clampedMs < SCRAPBOOK_46_MARKS.scene7StartMs) {
        setSelectedPolaroidIdx(null);
      }
      if (clampedMs < SCRAPBOOK_46_MARKS.pageTurnStartMs) {
        pageTurnSoundPlayedRef.current = false;
      }
      if (clampedMs < SCRAPBOOK_46_MARKS.scene8StartMs) {
        modinoTappedRef.current = false;
        setModinoTapped(false);
      }
      if (clampedMs < SCRAPBOOK_46_MARKS.wishAutoPuffMs) {
        wishPuffedRef.current = false;
        setWishPuffed(false);
        wishSoundPlayedRef.current = false;
      }

      if (syncAudioTrack) {
        const targetSec = SCRAPBOOK_BE_MY_BABY_CUE_SEC + clampedMs / 1000;
        audioStartedPerfRef.current = performance.now() - clampedMs;
        if (!needsSoundTapRef.current) {
          void bgMusicPlayer.resumeScrapbookSoundtrackAfterVisible(targetSec);
        }
      }

      const nextDiscrete = computeScrapbook46DiscreteState(clampedMs);
      if (!areDiscreteStatesEqual(discreteRef.current, nextDiscrete)) {
        discreteRef.current = nextDiscrete;
        setDiscrete(nextDiscrete);
      }
      syncMotionRefs(clampedMs);
    },
    [syncMotionRefs],
  );

  // Sync motion refs right after any discrete mount/unmount (ensures newly mounted wipes/page-turn start accurately)
  useEffect(() => {
    syncMotionRefs(elapsedMsRef.current);
  }, [discrete, syncMotionRefs]);

  // Single 60-120fps delta-accumulated requestAnimationFrame clock (ZERO per-frame setState!)
  useEffect(() => {
    lastRafTsRef.current = null;
    completedRef.current = false;
    skippingRef.current = false;
    isHoldPausedRef.current = false;
    isScratchingRef.current = false;
    lastPhotoSlotRef.current = -1;
    waxSoundPlayedRef.current = false;
    stampSoundPlayedRef.current = false;
    foilSoundPlayedRef.current = false;
    pageTurnSoundPlayedRef.current = false;
    wishSoundPlayedRef.current = false;
    waxPoppedRef.current = false;
    ticketStampedRef.current = false;
    scratchRevealedRef.current = false;
    modinoTappedRef.current = false;
    wishPuffedRef.current = false;
    elapsedMsRef.current = 0;

    const tick = (now: number) => {
      if (completedRef.current || skippingRef.current) return;

      if (lastRafTsRef.current === null) {
        lastRafTsRef.current = now;
      }
      const deltaMs = Math.min(80, Math.max(0, now - lastRafTsRef.current));
      lastRafTsRef.current = now;

      if (!isHoldPausedRef.current && !isScratchingRef.current) {
        const nextElapsed = Math.min(SCRAPBOOK_46_DURATION_MS, elapsedMsRef.current + deltaMs);
        elapsedMsRef.current = nextElapsed;

        // Fire timed Auto-to-Flow micro-foley cues strictly once
        if (
          !waxSoundPlayedRef.current &&
          nextElapsed >= SCRAPBOOK_46_MARKS.waxAutoPopMs &&
          nextElapsed < SCRAPBOOK_46_MARKS.scene3StartMs
        ) {
          waxSoundPlayedRef.current = true;
          playWaxPopSound();
        }
        if (
          !stampSoundPlayedRef.current &&
          nextElapsed >= SCRAPBOOK_46_MARKS.ticketAutoStampMs &&
          nextElapsed < SCRAPBOOK_46_MARKS.scene5StartMs
        ) {
          stampSoundPlayedRef.current = true;
          playStampThumpSound();
        }
        if (
          !foilSoundPlayedRef.current &&
          nextElapsed >= SCRAPBOOK_46_MARKS.scratchAutoRevealMs &&
          nextElapsed < SCRAPBOOK_46_MARKS.scene6StartMs
        ) {
          foilSoundPlayedRef.current = true;
          playFoilRevealChime();
          try {
            haptics.success();
          } catch {
            // silent
          }
        }
        if (
          nextElapsed >= SCRAPBOOK_46_MARKS.scene6StartMs &&
          nextElapsed < SCRAPBOOK_46_MARKS.scene7StartMs
        ) {
          const slotIdx = computeCanonPhotoIndex46(nextElapsed);
          if (lastPhotoSlotRef.current !== slotIdx) {
            lastPhotoSlotRef.current = slotIdx;
            playShutterClickSound();
            try {
              haptics.tap();
            } catch {
              // silent
            }
          }
        }
        if (
          !pageTurnSoundPlayedRef.current &&
          nextElapsed >= SCRAPBOOK_46_MARKS.pageTurnStartMs &&
          nextElapsed < SCRAPBOOK_46_MARKS.scene8StartMs
        ) {
          pageTurnSoundPlayedRef.current = true;
          playPageTurnSound();
        }
        if (
          !wishSoundPlayedRef.current &&
          nextElapsed >= SCRAPBOOK_46_MARKS.wishAutoPuffMs &&
          nextElapsed < SCRAPBOOK_46_MARKS.scene10StartMs
        ) {
          wishSoundPlayedRef.current = true;
          playWishChimeSound();
        }

        // Direct DOM motion update (0 React re-renders!)
        syncMotionRefs(nextElapsed);

        // Update React state ONLY on discrete scene/beat/flag changes
        const nextDiscrete = computeScrapbook46DiscreteState(nextElapsed);
        if (!areDiscreteStatesEqual(discreteRef.current, nextDiscrete)) {
          discreteRef.current = nextDiscrete;
          setDiscrete(nextDiscrete);
        }

        if (nextElapsed >= SCRAPBOOK_46_DURATION_MS) {
          completedRef.current = true;
          handedOffRef.current = true;
          clearHoldTimer();
          onCompleteRef.current();
          return;
        }
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    syncMotionRefs(0);
    rafIdRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      clearHoldTimer();
    };
  }, [clearHoldTimer, syncMotionRefs]);

  // Scene 2 interactive wax-seal pop
  const triggerWaxSealPop = useCallback(() => {
    const nowMs = elapsedMsRef.current;
    if (nowMs < SCRAPBOOK_46_MARKS.waxTapReadyMs || nowMs >= SCRAPBOOK_46_MARKS.scene3StartMs) {
      return;
    }
    if (waxPoppedRef.current) return;
    waxPoppedRef.current = true;
    setWaxPopped(true);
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
    if (nowMs < SCRAPBOOK_46_MARKS.scene4StartMs || nowMs >= SCRAPBOOK_46_MARKS.scene5StartMs) {
      return;
    }
    if (ticketStampedRef.current || nowMs >= SCRAPBOOK_46_MARKS.ticketAutoStampMs) return;
    ticketStampedRef.current = true;
    setTicketStamped(true);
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

  // Scene 5 Golden Foil Scratch-Off callbacks
  const handleScratchStart = useCallback(() => {
    clearHoldTimer();
    if (!isScratchingRef.current) {
      isScratchingRef.current = true;
      setIsScratching(true);
    }
  }, [clearHoldTimer]);

  const handleScratchEnd = useCallback(() => {
    if (isScratchingRef.current) {
      isScratchingRef.current = false;
      setIsScratching(false);
      lastRafTsRef.current = null;
    }
  }, []);

  const handleScratchReveal = useCallback(() => {
    if (scratchRevealedRef.current) return;
    scratchRevealedRef.current = true;
    setScratchRevealed(true);
    if (!foilSoundPlayedRef.current) {
      foilSoundPlayedRef.current = true;
      playFoilRevealChime();
    }
    try {
      haptics.success();
    } catch {
      // silent
    }
  }, []);

  // Scene 6 interactive Canon LCD quick-tap advance
  const advanceCanonPhoto = useCallback(() => {
    if (completedRef.current || skippingRef.current) return;
    const currentMs = elapsedMsRef.current;
    if (
      currentMs < SCRAPBOOK_46_MARKS.scene6StartMs ||
      currentMs >= SCRAPBOOK_46_MARKS.scene7StartMs
    ) {
      return;
    }

    const photoIndex = computeCanonPhotoIndex46(currentMs);
    const isLastPhoto = photoIndex >= SCRAPBOOK_CANON_PHOTOS.length - 1;
    const nextMs = isLastPhoto
      ? SCRAPBOOK_46_MARKS.scene7StartMs
      : SCRAPBOOK_46_MARKS.scene6StartMs + (photoIndex + 1) * SCRAPBOOK_CANON_INTERVAL_MS;

    try {
      haptics.tap();
      playShutterClickSound();
    } catch {
      // silent
    }

    if (!isLastPhoto) {
      lastPhotoSlotRef.current = photoIndex + 1;
    }
    setCanonTapNonce((n) => n + 1);
    seekTimelineToMs(nextMs, false);
  }, [seekTimelineToMs]);

  // Scene 7 interactive Polaroid pop forward / toggle
  const togglePolaroidPop = useCallback((idx: number) => {
    const nowMs = elapsedMsRef.current;
    if (
      nowMs < SCRAPBOOK_46_MARKS.scene7StartMs ||
      nowMs >= SCRAPBOOK_46_MARKS.pageTurnStartMs
    ) {
      return;
    }
    setSelectedPolaroidIdx((prev) => (prev === idx ? null : idx));
    playPolaroidTapSound();
    try {
      haptics.tap();
    } catch {
      // silent
    }
  }, []);

  // Scene 8 interactive Modino cameo tap
  const triggerModinoTap = useCallback(() => {
    const nowMs = elapsedMsRef.current;
    if (nowMs < SCRAPBOOK_46_MARKS.scene8StartMs || nowMs >= SCRAPBOOK_46_MARKS.scene9StartMs) {
      return;
    }
    if (!modinoTappedRef.current) {
      modinoTappedRef.current = true;
      setModinoTapped(true);
    }
    playModinoChirpSound();
    try {
      haptics.tap();
    } catch {
      // silent
    }
  }, []);

  // Scene 9 interactive strawberry cake candle wish blowout
  const triggerCakeWishPuff = useCallback(() => {
    const nowMs = elapsedMsRef.current;
    if (nowMs < SCRAPBOOK_46_MARKS.scene9StartMs || nowMs >= SCRAPBOOK_46_MARKS.scene10StartMs) {
      return;
    }
    if (wishPuffedRef.current || nowMs >= SCRAPBOOK_46_MARKS.wishAutoPuffMs) return;
    wishPuffedRef.current = true;
    setWishPuffed(true);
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

  // Replay/Preview edge-tap scene scrubber (left 16% -> previous scene, right 16% -> next scene)
  const scrubBySceneDelta = useCallback(
    (delta: -1 | 1) => {
      if (!canEdgeScrub || completedRef.current || skippingRef.current) return;
      const currentIdx = discreteRef.current.activeSceneIndex;
      const targetIdx = Math.max(
        0,
        Math.min(SCRAPBOOK_SCENE_WINDOWS.length - 1, currentIdx + delta),
      );
      const targetWindow = SCRAPBOOK_SCENE_WINDOWS[targetIdx];
      if (!targetWindow) return;
      try {
        haptics.tap();
      } catch {
        // silent
      }
      seekTimelineToMs(targetWindow.startMs, true);
    },
    [canEdgeScrub, seekTimelineToMs],
  );

  const handleStagePointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (completedRef.current || skippingRef.current) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          '[data-testid="scrapbook-skip-btn"], [data-testid="scrapbook-sound-btn"], [data-testid="scrapbook-foil-canvas"]',
        )
      ) {
        return;
      }

      if (elapsedMsRef.current >= SCRAPBOOK_46_MARKS.exitFadeStartMs) {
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
      } else if (target?.closest('[data-testid="scrapbook-modino-cameo"]')) {
        pressedActionRef.current = { kind: 'modino' };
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
          isScratchingRef.current ||
          activePointerIdRef.current !== event.pointerId ||
          elapsedMsRef.current >= SCRAPBOOK_46_MARKS.exitFadeStartMs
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

      if (wasPaused || movedPx > TAP_MAX_MOVE_PX) return;

      // Opportunistically unlock autoplay-blocked soundtrack on any live stage tap
      if (needsSoundTapRef.current) {
        try {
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
      }

      // Safe 16% left/right edge-tap scene scrubbing (ONLY enabled in Replay / ?preview_scrapbook=1)
      if (canEdgeScrub && typeof window !== 'undefined' && window.innerWidth > 0) {
        const xRatio = event.clientX / window.innerWidth;
        if (xRatio <= EDGE_SCRUB_FRACTION) {
          scrubBySceneDelta(-1);
          return;
        }
        if (xRatio >= 1 - EDGE_SCRUB_FRACTION) {
          scrubBySceneDelta(1);
          return;
        }
      }

      if (action) {
        switch (action.kind) {
          case 'wax':
            triggerWaxSealPop();
            return;
          case 'ticket':
            triggerTicketStamp();
            return;
          case 'canon':
            advanceCanonPhoto();
            return;
          case 'polaroid':
            togglePolaroidPop(action.idx);
            return;
          case 'modino':
            triggerModinoTap();
            return;
          case 'wish':
            triggerCakeWishPuff();
            return;
        }
      }
    },
    [
      advanceCanonPhoto,
      canEdgeScrub,
      releaseHoldPause,
      scrubBySceneDelta,
      togglePolaroidPop,
      triggerCakeWishPuff,
      triggerModinoTap,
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
      if (canEdgeScrub && event.key === 'ArrowLeft') {
        event.preventDefault();
        scrubBySceneDelta(-1);
        return;
      }
      if (canEdgeScrub && event.key === 'ArrowRight') {
        event.preventDefault();
        scrubBySceneDelta(1);
        return;
      }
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
      } else if (target?.closest('[data-testid="scrapbook-modino-cameo"]')) {
        event.preventDefault();
        triggerModinoTap();
      } else if (target?.closest('[data-testid="scrapbook-cake-wish"]')) {
        event.preventDefault();
        triggerCakeWishPuff();
      }
    },
    [
      advanceCanonPhoto,
      canEdgeScrub,
      scrubBySceneDelta,
      togglePolaroidPop,
      triggerCakeWishPuff,
      triggerModinoTap,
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

    if (!isReplay) {
      void bgMusicPlayer.handoffScrapbookToStage4(SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS);
    }

    skippedAtMsRef.current = elapsedMsRef.current;
    setIsExitingSkip(true);
  }, [isReplay, releaseHoldPause]);

  const showSkipControl =
    (isReplay || discrete.showSkipButton) && !discrete.isComplete && !isExitingSkip;
  const showScrubBanner = canEdgeScrub && discrete.showScrubHint && !needsSoundTap && !isExitingSkip;
  const showHoldPill =
    (discrete.showHoldHint || isHoldPaused) && !needsSoundTap && !isExitingSkip && !showScrubBanner;

  const interactiveState = useMemo(
    () => ({
      waxPopped,
      ticketStamped,
      scratchRevealed,
      canonTapNonce,
      selectedPolaroidIdx,
      modinoTapped,
      wishPuffed,
      onScratchStart: handleScratchStart,
      onScratchEnd: handleScratchEnd,
      onScratchReveal: handleScratchReveal,
    }),
    [
      waxPopped,
      ticketStamped,
      scratchRevealed,
      canonTapNonce,
      selectedPolaroidIdx,
      modinoTapped,
      wishPuffed,
      handleScratchStart,
      handleScratchEnd,
      handleScratchReveal,
    ],
  );

  return (
    <div
      ref={rootRef}
      data-testid="scrapbook-transition"
      data-scene={discrete.activeScene}
      data-scene-index={discrete.activeSceneIndex}
      data-elapsed-ms="0"
      data-paused={isHoldPaused ? 'true' : 'false'}
      data-scratching={isScratching ? 'true' : 'false'}
      data-replay={isReplay ? 'true' : 'false'}
      data-edge-scrub={canEdgeScrub ? 'true' : 'false'}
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
        backgroundColor: discrete.ambientBg,
        opacity: isExitingSkip ? 0 : 1,
        transitionProperty: isExitingSkip ? 'opacity, background-color' : 'background-color',
        transitionDuration: isExitingSkip ? `${SCRAPBOOK_EXIT_CROSSFADE_MS}ms` : '500ms',
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Scoped GPU-Composited Keyframes & 129 BPM Pulses (keeps src/index.css untouched) */}
      <style>{SCRAPBOOK_SCOPED_CSS}</style>

      {/* Top Instagram-Stories 10-Segment Champagne-Gold Progress Bar */}
      <div
        data-testid="scrapbook-progress-bar"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 z-50 flex items-center gap-[3px] px-2 pt-1.5 sm:px-3 sm:pt-2"
        style={{ top: 'env(safe-area-inset-top, 0px)' }}
      >
        {SCRAPBOOK_SCENE_WINDOWS.map((win, idx) => (
          <div
            key={win.id}
            data-testid={`scrapbook-segment-${idx}`}
            className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/24 shadow-[0_1px_3px_rgba(24,6,14,0.25)]"
          >
            <div
              ref={(el) => {
                segmentFillRefs.current[idx] = el;
              }}
              className="h-full w-full origin-left rounded-full will-change-transform"
              style={{
                transform: 'scaleX(0)',
                background:
                  'linear-gradient(90deg, #E5BC62 0%, #F9E3A6 55%, #ECA4BE 100%)',
                boxShadow: '0 0 6px rgba(246, 212, 128, 0.65)',
              }}
            />
          </div>
        ))}
      </div>

      {/* Full-Bleed Edge-to-Edge Viewport Stage (100vw x 100dvh, max 2 scenes mounted) */}
      <div
        data-testid="scrapbook-stage"
        className="relative h-[100dvh] w-screen overflow-hidden"
      >
        <ScrapbookStageLayers
          discrete={discrete}
          interactive={interactiveState}
          motionRefs={motionRefs}
        />
      </div>

      {/* Subtle Bottom-Left Hint Pill (Scrubbing tip for first 3.0s in Replay/Preview, then Hold-to-Pause) */}
      <div
        data-testid="scrapbook-hold-hint"
        aria-hidden={!(showScrubBanner || showHoldPill) || undefined}
        className={`pointer-events-none fixed bottom-4 left-4 z-50 inline-flex items-center rounded-full border px-3 py-1 text-[11.5px] font-medium tracking-wide backdrop-blur-md transition-all duration-500 sm:bottom-6 sm:left-6 sm:px-3.5 sm:text-[12.5px] ${
          isHoldPaused
            ? 'border-[#FCE4EE]/75 bg-[#FFF6FA]/88 text-[#6E1F3F] shadow-[0_8px_20px_-6px_rgba(32,6,16,0.34)]'
            : 'border-white/30 bg-[#2B101D]/48 text-[#FFF8FB]/92 shadow-[0_6px_16px_-6px_rgba(20,5,12,0.35)]'
        } ${
          showScrubBanner || showHoldPill
            ? isHoldPaused
              ? 'translate-y-0 opacity-95'
              : 'translate-y-0 opacity-85'
            : 'translate-y-1.5 opacity-0'
        }`}
      >
        <span>
          {isHoldPaused
            ? 'Paused ✨'
            : showScrubBanner
              ? 'Tap edges to skip scenes · Hold to pause ✨'
              : 'Hold to pause ✨'}
        </span>
      </div>

      {/* Floating Pastel Autoplay Fallback Pill (shown only if browser blocked unmuted autoplay) */}
      {needsSoundTap && !isExitingSkip && !discrete.isComplete && (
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
