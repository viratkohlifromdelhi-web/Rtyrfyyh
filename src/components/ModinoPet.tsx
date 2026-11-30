import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type AnimationEvent as ReactAnimationEvent,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { X } from 'lucide-react';
import { trackEvent } from '../utils/analytics';
import { haptics } from '../utils/haptics';
import {
  MODINO_EVENT_NAME,
  type ModinoEventDetail,
  type ModinoReactionCategory,
} from '../utils/modinoBus';
import {
  MODINO_MAX_ACTIVE_HEARTS,
  createModinoMicroHearts,
  getModinoMicroHeartCount,
  modinoReactionEngine,
  type ModinoMicroHeart,
  type ModinoMood,
  type ModinoReaction,
} from '../utils/modinoReactions';
import {
  MODINO_DRAG_LINES,
  MODINO_LANDING_LINES,
  MODINO_SNAPBACK_DURATION_MS,
  clampModinoDragOffset,
  computeNextIdleIntervalMs,
  createModinoActionParticles,
  getNextTapReactionSpec,
  isDragThresholdExceeded,
  isRapidDoubleTap,
  pickNextIdleActivity,
  shouldTriggerScrollCheer,
  type ModinoActionParticle,
  type ModinoBlushLevel,
  type ModinoIdleActivity,
  type ModinoParticleTheme,
  type ModinoPoseOverride,
  type ModinoRectLike,
} from '../utils/modinoPhysics';
import { playUiSfx, type UiSfxName } from '../utils/uiSoundEngine';
import {
  LIVE_BROADCAST_LOCAL_EVENT,
  computeLiveBroadcastHoldMs,
  isLiveBroadcastDeliverable,
  markLiveBroadcastIdSeen,
  parseLiveBroadcastData,
  readSeenLiveBroadcastIds,
  subscribeToLiveBroadcast,
  type LiveBroadcastMood,
  type LiveBroadcastRecord,
} from '../utils/liveBroadcastService';
import {
  STAGE3_TO_MAIN_TIMING,
  computeModinoEntranceDelayMs,
} from '../utils/preloader';
import { ModinoAvatarSvg } from './ModinoAvatarSvg';
import { ModinoOuterRings, ModinoSvgAccessories } from './modino/ModinoAccessories';
import { ModinoMiniMenu } from './modino/ModinoMiniMenu';
import { ModinoParticles } from './modino/ModinoParticles';
import {
  MODINO_30_LINES,
  MODINO_CATCH_STARS_DURATION_MS,
  MODINO_CLOSET_META,
  MODINO_HEAD_PAT_BAND_PX,
  MODINO_HEAD_PAT_REVERSALS_REQUIRED,
  MODINO_HUG_BURST_MS,
  MODINO_HUG_CHARGE_START_MS,
  MODINO_MEGA_DURATION_MS,
  MODINO_MEGA_SCALE,
  MODINO_PEEK_MAX_MS,
  MODINO_PEEK_MIN_MS,
  MODINO_PINCH_SCALE_THRESHOLD,
  MODINO_SNACKS,
  MODINO_XP_REWARDS,
  addModinoXp,
  computePinchRatio,
  createCatchStars,
  createCrownUnlockParticles,
  createHugWaveParticles,
  createSnackCrumbParticles,
  createStarPopParticles,
  cycleModinoCloset,
  detectEarTugZone,
  detectHeadPatZone,
  isHorizontalHeadRub,
  readModinoCloset,
  readModinoCrownUnlocked,
  readModinoXp,
  resolveActiveHeadgear,
  resolveBroadcastActingMode,
  writeModinoCloset,
  writeModinoCrownUnlocked,
  writeModinoXp,
  type GestureMode,
  type ModinoCatchStar,
  type ModinoClosetAccessory,
  type ModinoCustomParticle,
  type ModinoEarTwitch,
  type ModinoSnackId,
  type ModinoSpecialEyes,
} from './modino/modinoTypes';
import { useModinoPhysics } from './modino/useModinoPhysics';
import { useModinoSensors } from './modino/useModinoSensors';

interface LiveConfettiParticle {
  id: number;
  dx: number;
  dy: number;
  rot: number;
  size: number;
  delayMs: number;
  durationMs: number;
  color: string;
  shape: 'petal' | 'star' | 'dot';
}

const LIVE_CONFETTI_COLORS = [
  '#F59EBD',
  '#E6B85C',
  '#C7B6F5',
  '#F9B493',
  '#D94B7D',
  '#F4D078',
] as const;

const LIVE_MOOD_TO_AVATAR_MOOD: Record<LiveBroadcastMood, ModinoMood> = {
  cheer: 'happy_smile',
  tease: 'laugh',
  hype: 'jump',
  whisper: 'shy_blush',
};

const LIVE_MOOD_TO_SFX: Record<LiveBroadcastMood, UiSfxName> = {
  cheer: 'wake_chirp',
  tease: 'giggle',
  hype: 'surprise_bling',
  whisper: 'awww_chime',
};

const LIVE_MOOD_ANIM_CLASS: Record<LiveBroadcastMood, string> = {
  cheer: 'animate-modino-live-cheer',
  tease: 'animate-modino-live-tease',
  hype: 'animate-modino-live-hype',
  whisper: 'animate-modino-live-whisper',
};

function createLiveConfettiBurst(nextId: () => number): LiveConfettiParticle[] {
  const count = 14;
  const shapes: ReadonlyArray<LiveConfettiParticle['shape']> = ['petal', 'star', 'dot'];
  const particles: LiveConfettiParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    const spreadRatio = (i / (count - 1)) * 2 - 1; // -1..1
    const dx = Math.round(spreadRatio * 58 + (i % 2 === 0 ? 5 : -5));
    const dy = -Math.round(44 + Math.cos(spreadRatio * 1.2) * 34 + (i % 3) * 8);
    const rot = Math.round(spreadRatio * 185 + (i % 2 === 0 ? 40 : -40));
    particles.push({
      id: nextId(),
      dx,
      dy,
      rot,
      size: i % 3 === 1 ? 10 : 7 + (i % 3),
      delayMs: (i % 5) * 28,
      durationMs: 820 + (i % 4) * 70,
      color: LIVE_CONFETTI_COLORS[i % LIVE_CONFETTI_COLORS.length],
      shape: shapes[i % shapes.length],
    });
  }
  return particles;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const MODINO_INACTIVITY_SLEEP_MS = 40_000;
/**
 * Default entrance delay strictly AFTER the Stage 3 -> Stage 4 silk curtain transition completes
 * (1850ms silk curtain reveal + 2000ms post-curtain breathing window = 3850ms from transition start).
 */
export const MODINO_DEFAULT_ENTRANCE_DELAY_MS = STAGE3_TO_MAIN_TIMING.modinoDelayAfterCurtainMs;
const BUBBLE_DURATION_MS = 3400;
const SLEEP_BUBBLE_DURATION_MS = 1800;
const SLEEP_MUTTER_CYCLE_MS = 4600;
const WAKE_BUBBLE_DURATION_MS = 2400;
const WAKE_FOLLOWUP_DELAY_MS = 650;
const ANALYTICS_THROTTLE_MS = 4000;
const DRAG_BUBBLE_CYCLE_MS = 1350;

export interface ModinoExternalCue {
  key: number;
  mood: ModinoMood;
  pose?: ModinoPoseOverride;
  blush?: ModinoBlushLevel;
  text: string;
  particleTheme?: ModinoParticleTheme;
  durationMs?: number;
  playSfx?: UiSfxName;
  holdPose?: boolean;
}

interface FlyingSnackState {
  id: number;
  emoji: string;
  startX: number;
  startY: number;
}

interface ModinoPetProps {
  isSiteRevealed: boolean;
  /** True strictly once the Stage 3 -> Stage 4 silk curtain / crossfade transition has finished */
  isCurtainComplete?: boolean;
  /** Epoch ms timestamp recorded when the silk curtain transition completed (`null` while still running) */
  curtainCompletedAtMs?: number | null;
  isBlockedByOverlay: boolean;
  /** Delay after silk curtain completion before Modino glides into view and delivers its welcome greeting */
  entranceDelayMs?: number;
  /** 'dock' for Stage 4 bottom-left companion, 'pre_midnight' for centered 11:57-11:58 spotlight arena */
  variant?: 'dock' | 'pre_midnight';
  /** Optional arena container used to clamp drag & wall-bounce fling in 'pre_midnight' mode */
  arenaRef?: RefObject<HTMLElement | null>;
  /** Optional scripted entrance / farewell cue delivered by PreMidnightShow */
  externalCue?: ModinoExternalCue | null;
}

const SECTION_OBSERVER_MAP: ReadonlyArray<{
  id: string;
  category: ModinoReactionCategory;
}> = [
  { id: 'backstory', category: 'backstory' },
  { id: 'case-file', category: 'backstory' },
  { id: 'wheel', category: 'spin' },
  { id: 'gift', category: 'interaction_hype' },
  { id: 'make-a-wish', category: 'cute' },
  { id: 'little-coop', category: 'last_playback' },
  { id: 'closing-signoff', category: 'ending' },
];

export function ModinoPet({
  isSiteRevealed,
  isCurtainComplete = true,
  curtainCompletedAtMs,
  isBlockedByOverlay,
  entranceDelayMs = MODINO_DEFAULT_ENTRANCE_DELAY_MS,
  variant = 'dock',
  arenaRef,
  externalCue = null,
}: ModinoPetProps) {
  const isPreMidnight = variant === 'pre_midnight';
  const [mood, setMood] = useState<ModinoMood>(isPreMidnight ? 'happy_smile' : 'idle');
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [bubbleKey, setBubbleKey] = useState(0);
  const [tapRippleKey, setTapRippleKey] = useState(0);
  const [isBubbleSleepy, setIsBubbleSleepy] = useState(false);
  const [isBubbleLive, setIsBubbleLive] = useState(false);
  const [activeLiveMood, setActiveLiveMood] = useState<LiveBroadcastMood | null>(null);
  const [liveAnimKey, setLiveAnimKey] = useState(0);
  const [liveConfetti, setLiveConfetti] = useState<LiveConfettiParticle[]>([]);
  const [isTucked, setIsTucked] = useState(false);
  const [hasEntered, setHasEntered] = useState(isPreMidnight);
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden,
  );
  const [microHearts, setMicroHearts] = useState<ModinoMicroHeart[]>([]);
  const [blushLevel, setBlushLevel] = useState<ModinoBlushLevel>('normal');
  const [poseOverride, setPoseOverride] = useState<ModinoPoseOverride>('none');
  const [poseAnimKey, setPoseAnimKey] = useState(0);
  const [actionParticles, setActionParticles] = useState<ModinoActionParticle[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [lastTapAction, setLastTapAction] = useState<string>('idle');

  // Modino 3.0 modular states
  const [gestureMode, setGestureMode] = useState<GestureMode>('idle');
  const [isHugCharging, setIsHugCharging] = useState(false);
  const [isMegaModino, setIsMegaModino] = useState(false);
  const [isPeekABoo, setIsPeekABoo] = useState(false);
  const [isMiniMenuOpen, setIsMiniMenuOpen] = useState(false);
  const [xp, setXp] = useState<number>(() => readModinoXp());
  const [crownUnlocked, setCrownUnlocked] = useState<boolean>(() => readModinoCrownUnlocked());
  const [manualCloset, setManualCloset] = useState<ModinoClosetAccessory>(() => readModinoCloset());
  const [specialEyes, setSpecialEyes] = useState<ModinoSpecialEyes>('none');
  const [earTwitch, setEarTwitch] = useState<ModinoEarTwitch>('none');
  const [isPurring, setIsPurring] = useState(false);
  const [isDizzyWobble, setIsDizzyWobble] = useState(false);
  const [isBackflipping, setIsBackflipping] = useState(false);
  const [isChomping, setIsChomping] = useState(false);
  const [isBalloonRide, setIsBalloonRide] = useState(false);
  const [isTapliCheer, setIsTapliCheer] = useState(false);
  const [showSelfieFlash, setShowSelfieFlash] = useState(false);
  const [catchStars, setCatchStars] = useState<ModinoCatchStar[]>([]);
  const [customParticles, setCustomParticles] = useState<ModinoCustomParticle[]>([]);
  const [flyingSnack, setFlyingSnack] = useState<FlyingSnackState | null>(null);
  const [debutEnterDone, setDebutEnterDone] = useState<boolean>(!isPreMidnight);

  const dockRef = useRef<HTMLDivElement | null>(null);
  const avatarBtnRef = useRef<HTMLButtonElement | null>(null);
  const moodRef = useRef<ModinoMood>(isPreMidnight ? 'happy_smile' : 'idle');

  const {
    offset: dragOffset,
    tiltDeg: dragTiltDeg,
    isSnappingBack,
    isFlinging,
    wallSquash,
    isDizzySpinning,
    resetSamples: resetPhysicsSamples,
    recordPointerSample: recordPhysicsSample,
    updateDragOffset: updatePhysicsDragOffset,
    releaseFromDrag: releasePhysicsFromDrag,
    cancelPhysics,
  } = useModinoPhysics();

  const applyMood = useCallback((nextMood: ModinoMood) => {
    moodRef.current = nextMood;
    setMood(nextMood);
  }, []);

  const isReadyAfterCurtain = isCurtainComplete && curtainCompletedAtMs !== null;
  const isActive = isSiteRevealed && isReadyAfterCurtain && !isBlockedByOverlay && !isTabHidden;
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;

  const isTuckedRef = useRef(isTucked);
  isTuckedRef.current = isTucked;

  const hasEnteredRef = useRef(hasEntered);
  hasEnteredRef.current = hasEntered;

  const isDraggingRef = useRef(isDragging);
  isDraggingRef.current = isDragging;

  const isSnappingBackRef = useRef(isSnappingBack);
  isSnappingBackRef.current = isSnappingBack;

  const isLiveBroadcastActiveRef = useRef(false);
  const pendingLiveBroadcastRef = useRef<LiveBroadcastRecord | null>(null);
  const seenBroadcastIdsRef = useRef<Set<string>>(readSeenLiveBroadcastIds());

  const bubbleVisibleRef = useRef(false);
  bubbleVisibleRef.current = Boolean(bubbleText && !isBubbleSleepy);

  const sleepTimerRef = useRef<number | null>(null);
  const sleepMutterTimerRef = useRef<number | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const moodResetTimerRef = useRef<number | null>(null);
  const wakeFollowupTimerRef = useRef<number | null>(null);
  const greetingTimerRef = useRef<number | null>(null);
  const untuckTimerRef = useRef<number | null>(null);
  const liveConfettiTimerRef = useRef<number | null>(null);
  const poseResetTimerRef = useRef<number | null>(null);
  const blushResetTimerRef = useRef<number | null>(null);
  const snapBackTimerRef = useRef<number | null>(null);
  const dragBubbleTimerRef = useRef<number | null>(null);
  const idleLifeTimerRef = useRef<number | null>(null);
  const actionParticleTimerRef = useRef<number | null>(null);
  const liveConfettiIdCounterRef = useRef(1);
  const actionParticleIdCounterRef = useRef(1);
  const heartTimersRef = useRef<Map<number, number>>(new Map());
  const heartIdCounterRef = useRef(1);
  const heartColorCursorRef = useRef(0);
  const hasGreetedRef = useRef(false);
  const lastScrollActivityRef = useRef(0);
  const lastScrollYRef = useRef(typeof window !== 'undefined' ? window.scrollY : 0);
  const lastScrollTimeRef = useRef(0);
  const lastScrollCheerMsRef = useRef(-Infinity);
  const lastAnalyticsRef = useRef(-Infinity);
  const observedSectionsRef = useRef<Set<string>>(new Set());
  const tapCycleIndexRef = useRef(0);
  const lastTapAtMsRef = useRef<number | null>(null);
  const tickleVariantRef = useRef(0);
  const dragLineIndexRef = useRef(0);
  const landingLineIndexRef = useRef(0);
  const lastIdleActivityRef = useRef<ModinoIdleActivity | null>(null);
  const suppressNextClickRef = useRef(false);

  const gestureModeRef = useRef<GestureMode>('idle');
  gestureModeRef.current = gestureMode;
  const isPeekABooRef = useRef(isPeekABoo);
  isPeekABooRef.current = isPeekABoo;
  const isMiniMenuOpenRef = useRef(isMiniMenuOpen);
  isMiniMenuOpenRef.current = isMiniMenuOpen;
  const xpRef = useRef(xp);
  xpRef.current = xp;
  const crownUnlockedRef = useRef(crownUnlocked);
  crownUnlockedRef.current = crownUnlocked;
  const customParticleIdRef = useRef(1);
  const catchStarIdRef = useRef(1);
  const hugChargeTimerRef = useRef<number | null>(null);
  const hugBurstTimerRef = useRef<number | null>(null);
  const megaTimerRef = useRef<number | null>(null);
  const peekTimerRef = useRef<number | null>(null);
  const starsTimerRef = useRef<number | null>(null);
  const specialEffectTimerRef = useRef<number | null>(null);
  const tapliCheerTimerRef = useRef<number | null>(null);
  const customParticleTimerRef = useRef<number | null>(null);
  const flyingSnackTimerRef = useRef<number | null>(null);
  const flyingSnackIdRef = useRef(1);
  const lastExternalCueKeyRef = useRef<number | null>(null);
  const lastPatHapticMsRef = useRef(0);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);

  const pointerSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    clientStartX: number;
    clientStartY: number;
    lastX: number;
    lastY: number;
    relX: number;
    relY: number;
    dockRect: ModinoRectLike;
    hasDragged: boolean;
    rubDir: -1 | 0 | 1;
    rubReversals: number;
    rubAnchorX: number;
  } | null>(null);

  const clearTimer = (ref: { current: number | null }) => {
    if (ref.current !== null) {
      window.clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const clearAllHeartTimers = useCallback(() => {
    for (const timerId of heartTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    heartTimersRef.current.clear();
    setMicroHearts([]);
  }, []);

  const clearAllTimers = useCallback(() => {
    clearTimer(sleepTimerRef);
    clearTimer(sleepMutterTimerRef);
    clearTimer(bubbleTimerRef);
    clearTimer(moodResetTimerRef);
    clearTimer(wakeFollowupTimerRef);
    clearTimer(greetingTimerRef);
    clearTimer(untuckTimerRef);
    clearTimer(liveConfettiTimerRef);
    clearTimer(poseResetTimerRef);
    clearTimer(blushResetTimerRef);
    clearTimer(snapBackTimerRef);
    clearTimer(dragBubbleTimerRef);
    clearTimer(idleLifeTimerRef);
    clearTimer(actionParticleTimerRef);
    clearTimer(hugChargeTimerRef);
    clearTimer(hugBurstTimerRef);
    clearTimer(megaTimerRef);
    clearTimer(peekTimerRef);
    clearTimer(starsTimerRef);
    clearTimer(specialEffectTimerRef);
    clearTimer(tapliCheerTimerRef);
    clearTimer(customParticleTimerRef);
    clearTimer(flyingSnackTimerRef);
    setLiveConfetti([]);
    setActionParticles([]);
    setCustomParticles([]);
    setCatchStars([]);
    setFlyingSnack(null);
    setPoseOverride('none');
    setBlushLevel('normal');
    setIsDragging(false);
    setGestureMode('idle');
    setIsHugCharging(false);
    setIsMegaModino(false);
    setIsPeekABoo(false);
    setSpecialEyes('none');
    setEarTwitch('none');
    setIsPurring(false);
    setIsDizzyWobble(false);
    setIsBackflipping(false);
    setIsChomping(false);
    setIsBalloonRide(false);
    setIsTapliCheer(false);
    setShowSelfieFlash(false);
    cancelPhysics();
    pointerSessionRef.current = null;
    activePointersRef.current.clear();
    pinchStartDistRef.current = null;
    isLiveBroadcastActiveRef.current = false;
    setIsBubbleLive(false);
    setActiveLiveMood(null);
    clearAllHeartTimers();
  }, [cancelPhysics, clearAllHeartTimers]);

  const spawnActionParticles = useCallback((theme: ModinoParticleTheme) => {
    if (!isActiveRef.current || isTuckedRef.current) return;
    clearTimer(actionParticleTimerRef);
    const created = createModinoActionParticles(
      theme,
      () => {
        const next = actionParticleIdCounterRef.current;
        actionParticleIdCounterRef.current += 1;
        return next;
      },
      { reducedMotion: prefersReducedMotion() },
    );
    setActionParticles(created);
    actionParticleTimerRef.current = window.setTimeout(() => {
      actionParticleTimerRef.current = null;
      setActionParticles([]);
    }, 1300);
  }, []);

  const emitMicroHearts = useCallback(
    (params: {
      trigger: 'direct_tap' | 'category';
      mood: ModinoMood;
      category?: ModinoReactionCategory;
    }) => {
      if (!isActiveRef.current || isTuckedRef.current) return;

      const reduced = prefersReducedMotion();
      const count = getModinoMicroHeartCount({
        trigger: params.trigger,
        mood: params.mood,
        category: params.category,
        reducedMotion: reduced,
      });

      if (count <= 0) return;

      const colorOffset = heartColorCursorRef.current;
      heartColorCursorRef.current = (heartColorCursorRef.current + count) % 4;

      const spawned = createModinoMicroHearts(
        count,
        () => {
          const next = heartIdCounterRef.current;
          heartIdCounterRef.current += 1;
          return next;
        },
        { reducedMotion: reduced, colorOffset },
      );

      if (spawned.length === 0) return;

      setMicroHearts((prev) => {
        const combined = [...prev, ...spawned];
        if (combined.length > MODINO_MAX_ACTIVE_HEARTS) {
          const overflowCount = combined.length - MODINO_MAX_ACTIVE_HEARTS;
          const dropped = combined.slice(0, overflowCount);
          for (const d of dropped) {
            const existingTimer = heartTimersRef.current.get(d.id);
            if (existingTimer !== undefined) {
              window.clearTimeout(existingTimer);
              heartTimersRef.current.delete(d.id);
            }
          }
          return combined.slice(overflowCount);
        }
        return combined;
      });

      for (const heart of spawned) {
        const lifetimeMs = heart.delayMs + heart.durationMs + 90;
        const timerId = window.setTimeout(() => {
          heartTimersRef.current.delete(heart.id);
          setMicroHearts((prev) => prev.filter((item) => item.id !== heart.id));
        }, lifetimeMs);
        heartTimersRef.current.set(heart.id, timerId);
      }
    },
    [],
  );

  const logModinoAnalytics = useCallback((reaction: ModinoReaction) => {
    const now = Date.now();
    if (now - lastAnalyticsRef.current < ANALYTICS_THROTTLE_MS) return;
    lastAnalyticsRef.current = now;
    try {
      trackEvent('modino_pet_interacted', 'Modino Pet', {
        mood: reaction.mood,
        text: reaction.text,
      });
    } catch {
      // silent
    }
  }, []);

  /**
   * Displays the next non-repeating sleepy mutter while Modino stays in `sleepy_zzz`,
   * then schedules the next periodic mutter until user activity wakes Modino up.
   */
  const showNextSleepMutter = useCallback((playSigh: boolean) => {
    clearTimer(sleepMutterTimerRef);
    clearTimer(bubbleTimerRef);
    if (!isActiveRef.current || isTuckedRef.current || moodRef.current !== 'sleepy_zzz') {
      return;
    }

    if (playSigh) {
      playUiSfx('sleep_sigh');
    }

    const mutter = modinoReactionEngine.nextSleepMutter();
    setIsBubbleSleepy(true);
    setBubbleText(mutter);
    setBubbleKey((k) => k + 1);

    bubbleTimerRef.current = window.setTimeout(() => {
      bubbleTimerRef.current = null;
      setBubbleText(null);
      setIsBubbleSleepy(false);

      // Keep cycling through sleepy mutters gently while Modino stays asleep
      if (isActiveRef.current && !isTuckedRef.current && moodRef.current === 'sleepy_zzz') {
        sleepMutterTimerRef.current = window.setTimeout(() => {
          sleepMutterTimerRef.current = null;
          showNextSleepMutter(false);
        }, SLEEP_MUTTER_CYCLE_MS);
      }
    }, SLEEP_BUBBLE_DURATION_MS);
  }, []);

  const scheduleSleepCountdown = useCallback(() => {
    clearTimer(sleepTimerRef);
    clearTimer(sleepMutterTimerRef);
    if (!isActiveRef.current || isTuckedRef.current || !hasEnteredRef.current) return;
    if (isLiveBroadcastActiveRef.current || isDraggingRef.current) return;
    if (moodRef.current === 'sleepy_zzz') return;

    sleepTimerRef.current = window.setTimeout(() => {
      sleepTimerRef.current = null;
      if (
        !isActiveRef.current ||
        isTuckedRef.current ||
        isLiveBroadcastActiveRef.current ||
        isDraggingRef.current
      ) {
        return;
      }
      if (bubbleVisibleRef.current) {
        // Wait gently until the active important speech bubble finishes
        scheduleSleepCountdown();
        return;
      }

      clearTimer(moodResetTimerRef);
      clearTimer(wakeFollowupTimerRef);
      clearTimer(poseResetTimerRef);
      clearTimer(blushResetTimerRef);
      setPoseOverride('none');
      setBlushLevel('normal');
      applyMood('sleepy_zzz');
      showNextSleepMutter(true);
    }, MODINO_INACTIVITY_SLEEP_MS);
  }, [applyMood, showNextSleepMutter]);

  const showReaction = useCallback(
    (
      reaction: ModinoReaction,
      options?: {
        triggerRipple?: boolean;
        logAnalytics?: boolean;
        heartTrigger?: 'direct_tap' | 'category';
        heartMood?: ModinoMood;
        category?: ModinoReactionCategory;
      },
    ) => {
      if (!isActiveRef.current) return;

      clearTimer(sleepTimerRef);
      clearTimer(sleepMutterTimerRef);
      clearTimer(moodResetTimerRef);
      clearTimer(bubbleTimerRef);
      clearTimer(wakeFollowupTimerRef);

      isLiveBroadcastActiveRef.current = false;
      setIsBubbleLive(false);
      setActiveLiveMood(null);
      applyMood(reaction.mood);
      setIsBubbleSleepy(false);
      setBubbleText(reaction.text);
      setBubbleKey((k) => k + 1);

      if (options?.triggerRipple) {
        setTapRippleKey((k) => k + 1);
      }

      emitMicroHearts({
        trigger: options?.heartTrigger ?? 'category',
        mood: options?.heartMood ?? reaction.mood,
        category: options?.category,
      });

      playUiSfx(reaction.sfx);

      if (options?.logAnalytics) {
        logModinoAnalytics(reaction);
      }

      const settleDelayMs = reaction.mood === 'jump' || reaction.mood === 'surprised' ? 1400 : 2800;
      moodResetTimerRef.current = window.setTimeout(() => {
        moodResetTimerRef.current = null;
        if (moodRef.current !== 'sleepy_zzz') {
          applyMood('idle');
        }
      }, settleDelayMs);

      bubbleTimerRef.current = window.setTimeout(() => {
        setBubbleText(null);
        setIsBubbleSleepy(false);
        bubbleTimerRef.current = null;
        scheduleSleepCountdown();
      }, BUBBLE_DURATION_MS);

      scheduleSleepCountdown();
    },
    [applyMood, emitMicroHearts, logModinoAnalytics, scheduleSleepCountdown],
  );

  const wakeUpStartled = useCallback(
    (followup?: () => void) => {
      if (!isActiveRef.current || isTuckedRef.current) return;
      if (moodRef.current !== 'sleepy_zzz') {
        followup?.();
        return;
      }

      clearTimer(sleepTimerRef);
      clearTimer(sleepMutterTimerRef);
      clearTimer(wakeFollowupTimerRef);
      clearTimer(moodResetTimerRef);
      clearTimer(bubbleTimerRef);

      const wakeReaction = modinoReactionEngine.nextWakeUp();
      applyMood(wakeReaction.mood);
      setIsBubbleSleepy(false);
      setBubbleText(wakeReaction.text);
      setBubbleKey((k) => k + 1);

      try {
        haptics.light();
      } catch {
        // silent
      }
      playUiSfx(wakeReaction.sfx);

      if (followup) {
        wakeFollowupTimerRef.current = window.setTimeout(() => {
          wakeFollowupTimerRef.current = null;
          if (!isActiveRef.current || isTuckedRef.current) return;
          followup();
        }, WAKE_FOLLOWUP_DELAY_MS);
      } else {
        const wakeSettleMs = wakeReaction.mood === 'jump' ? 1400 : 1200;
        moodResetTimerRef.current = window.setTimeout(() => {
          moodResetTimerRef.current = null;
          if (moodRef.current !== 'sleepy_zzz') {
            applyMood('idle');
          }
        }, wakeSettleMs);

        bubbleTimerRef.current = window.setTimeout(() => {
          setBubbleText(null);
          setIsBubbleSleepy(false);
          bubbleTimerRef.current = null;
          scheduleSleepCountdown();
        }, WAKE_BUBBLE_DURATION_MS);
      }
    },
    [applyMood, scheduleSleepCountdown],
  );

  const triggerCategoryReaction = useCallback(
    (category: ModinoReactionCategory, options?: { triggerRipple?: boolean; logAnalytics?: boolean }) => {
      if (!isActiveRef.current || isTuckedRef.current) return;
      // Preserve active owner live broadcast & active drag against passive section/scroll chatter
      if (isLiveBroadcastActiveRef.current || isDraggingRef.current) return;

      const deliver = () => {
        const reaction = modinoReactionEngine.next(category);
        showReaction(reaction, {
          ...options,
          heartTrigger: category === 'direct_tap' ? 'direct_tap' : 'category',
          heartMood: reaction.mood,
          category,
        });
      };

      if (moodRef.current === 'sleepy_zzz') {
        wakeUpStartled(deliver);
        return;
      }

      deliver();
    },
    [showReaction, wakeUpStartled],
  );

  const deliverLiveBroadcastNow = useCallback(
    (record: LiveBroadcastRecord) => {
      if (!isActiveRef.current || !hasEnteredRef.current) return;

      clearTimer(sleepTimerRef);
      clearTimer(sleepMutterTimerRef);
      clearTimer(moodResetTimerRef);
      clearTimer(bubbleTimerRef);
      clearTimer(wakeFollowupTimerRef);
      clearTimer(liveConfettiTimerRef);
      clearTimer(dragBubbleTimerRef);
      clearTimer(poseResetTimerRef);
      clearTimer(blushResetTimerRef);
      setPoseOverride('none');
      setBlushLevel(record.mood === 'whisper' ? 'super' : 'normal');
      setSpecialEyes(record.mood === 'tease' ? 'wink_selfie' : 'none');
      setIsPeekABoo(false);
      setIsMiniMenuOpen(false);

      const avatarMood = LIVE_MOOD_TO_AVATAR_MOOD[record.mood];
      isLiveBroadcastActiveRef.current = true;
      setIsBubbleLive(true);
      setActiveLiveMood(record.mood);
      setLiveAnimKey((k) => k + 1);
      setIsBubbleSleepy(false);
      applyMood(avatarMood);
      setBubbleText(record.message);
      setBubbleKey((k) => k + 1);
      setTapRippleKey((k) => k + 1);

      emitMicroHearts({
        trigger: 'direct_tap',
        mood: avatarMood,
      });

      if (record.confetti && !prefersReducedMotion()) {
        const burst = createLiveConfettiBurst(() => {
          const next = liveConfettiIdCounterRef.current;
          liveConfettiIdCounterRef.current += 1;
          return next;
        });
        setLiveConfetti(burst);
        liveConfettiTimerRef.current = window.setTimeout(() => {
          liveConfettiTimerRef.current = null;
          setLiveConfetti([]);
        }, 1250);
      } else {
        setLiveConfetti([]);
      }

      try {
        haptics.success();
      } catch {
        // silent
      }
      playUiSfx(LIVE_MOOD_TO_SFX[record.mood]);

      const holdMs = computeLiveBroadcastHoldMs(record.message);

      moodResetTimerRef.current = window.setTimeout(() => {
        moodResetTimerRef.current = null;
        if (moodRef.current !== 'sleepy_zzz') {
          applyMood('idle');
        }
      }, 2200);

      bubbleTimerRef.current = window.setTimeout(() => {
        bubbleTimerRef.current = null;
        isLiveBroadcastActiveRef.current = false;
        setIsBubbleLive(false);
        setActiveLiveMood(null);
        setSpecialEyes('none');
        setBlushLevel('normal');
        setBubbleText(null);
        setIsBubbleSleepy(false);
        scheduleSleepCountdown();
      }, holdMs);
    },
    [applyMood, emitMicroHearts, scheduleSleepCountdown],
  );

  const handleIncomingLiveBroadcast = useCallback(
    (record: LiveBroadcastRecord | null) => {
      if (!record) return;
      if (!isSiteRevealed || !isReadyAfterCurtain || isBlockedByOverlay || !hasEnteredRef.current) {
        return;
      }

      if (!isLiveBroadcastDeliverable(record, seenBroadcastIdsRef.current, Date.now())) {
        return;
      }

      // Mark seen immediately in both memory and sessionStorage so reloads never replay
      seenBroadcastIdsRef.current = markLiveBroadcastIdSeen(record.broadcastId);

      // If Modino was tucked away, auto-untuck first and deliver cleanly once mounted
      if (isTuckedRef.current) {
        pendingLiveBroadcastRef.current = record;
        setIsTucked(false);
        return;
      }

      deliverLiveBroadcastNow(record);
    },
    [deliverLiveBroadcastNow, isBlockedByOverlay, isReadyAfterCurtain, isSiteRevealed],
  );

  // Track document visibility so timers pause cleanly when tab is hidden
  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Reset entrance state cleanly whenever a full Replay Intro clears `curtainCompletedAtMs` back to `null`
  useEffect(() => {
    if (isPreMidnight) return;
    if (curtainCompletedAtMs === null) {
      clearTimer(greetingTimerRef);
      hasGreetedRef.current = false;
      hasEnteredRef.current = false;
      setHasEntered(false);
    }
  }, [curtainCompletedAtMs, isPreMidnight]);

  // Staggered entrance + signature welcome greeting strictly 2.0s AFTER silk curtain completion.
  // In 'pre_midnight' mode, Modino enters immediately on the centered spotlight stage.
  useEffect(() => {
    if (!isActive) {
      clearAllTimers();
      applyMood('idle');
      setBubbleText(null);
      setIsBubbleSleepy(false);
      return;
    }

    if (isPreMidnight) {
      hasGreetedRef.current = true;
      hasEnteredRef.current = true;
      setHasEntered(true);
      scheduleSleepCountdown();
      return () => {
        clearAllTimers();
      };
    }

    if (!hasGreetedRef.current && !isTucked) {
      const remainingDelayMs =
        typeof curtainCompletedAtMs === 'number'
          ? computeModinoEntranceDelayMs({
              curtainCompletedAtMs,
              nowMs: Date.now(),
              delayAfterCurtainMs: entranceDelayMs,
            })
          : Math.max(0, entranceDelayMs);

      if (remainingDelayMs === null) {
        return;
      }

      greetingTimerRef.current = window.setTimeout(() => {
        greetingTimerRef.current = null;
        if (!isActiveRef.current || isTuckedRef.current) return;
        hasGreetedRef.current = true;
        hasEnteredRef.current = true;
        setHasEntered(true);

        const greeting = modinoReactionEngine.next('greeting');
        showReaction(greeting, {
          heartTrigger: 'category',
          heartMood: greeting.mood,
          category: 'greeting',
        });
      }, remainingDelayMs);
    } else if (hasEnteredRef.current) {
      scheduleSleepCountdown();
    }

    return () => {
      clearAllTimers();
    };
  }, [
    isActive,
    isPreMidnight,
    isTucked,
    entranceDelayMs,
    curtainCompletedAtMs,
    applyMood,
    clearAllTimers,
    scheduleSleepCountdown,
    showReaction,
  ]);

  // Listen to global Modino CustomEvent bus (Stage 4 dock only).
  useEffect(() => {
    if (isPreMidnight) return;
    const handleBusEvent = (event: Event) => {
      const detail = (event as CustomEvent<ModinoEventDetail>).detail;
      if (!detail?.category) return;
      if (!isActiveRef.current || isTuckedRef.current) return;

      if (!hasEnteredRef.current) {
        clearTimer(greetingTimerRef);
        hasGreetedRef.current = true;
        hasEnteredRef.current = true;
        setHasEntered(true);
      }

      if (detail.category === 'tapli_milestone') {
        clearTimer(tapliCheerTimerRef);
        setIsTapliCheer(true);
        tapliCheerTimerRef.current = window.setTimeout(() => {
          tapliCheerTimerRef.current = null;
          setIsTapliCheer(false);
        }, 3200);

        if (detail.source === 'tapli-overdrive' && !detail.customReaction) {
          showReaction(
            {
              mood: 'jump',
              text: MODINO_30_LINES.tapliOverdrive,
              sfx: 'jump',
            },
            {
              triggerRipple: true,
              logAnalytics: false,
              heartTrigger: 'category',
              heartMood: 'jump',
              category: 'tapli_milestone',
            },
          );
          return;
        }
      }

      if (detail.customReaction) {
        const custom = detail.customReaction;
        const deliverCustom = () => {
          showReaction(custom, {
            triggerRipple: true,
            logAnalytics: false,
            heartTrigger: 'category',
            heartMood: custom.mood,
            category: detail.category,
          });
        };
        if (moodRef.current === 'sleepy_zzz') {
          wakeUpStartled(deliverCustom);
        } else {
          deliverCustom();
        }
        return;
      }

      triggerCategoryReaction(detail.category, {
        logAnalytics: detail.category === 'direct_tap',
      });
    };

    window.addEventListener(MODINO_EVENT_NAME, handleBusEvent);
    return () => {
      window.removeEventListener(MODINO_EVENT_NAME, handleBusEvent);
    };
  }, [showReaction, triggerCategoryReaction, wakeUpStartled]);

  // Flush any live broadcast that triggered an auto-untuck once Modino is untucked and active
  useEffect(() => {
    if (!isActive || isTucked || !hasEntered) return;
    const pending = pendingLiveBroadcastRef.current;
    if (!pending) return;
    pendingLiveBroadcastRef.current = null;
    const frameId = window.requestAnimationFrame(() => {
      deliverLiveBroadcastNow(pending);
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [deliverLiveBroadcastNow, hasEntered, isActive, isTucked]);

  // Real-time Firestore listener for Remote Modino Live Broadcasts (/site_config/live_broadcast).
  // Strictly gated to Stage 4 after Modino's +2s post-curtain arrival (never interrupts Stages 1, 2, or 3 or PreMidnightShow).
  // Remains active even when Modino is sleeping or tucked so live messages auto-wake and untuck her.
  useEffect(() => {
    if (isPreMidnight || !isSiteRevealed || !isReadyAfterCurtain || isBlockedByOverlay || !hasEntered) {
      return;
    }

    const unsubscribe = subscribeToLiveBroadcast(
      (record) => {
        handleIncomingLiveBroadcast(record);
      },
      () => {
        // Silent graceful fallback on transient offline or rule rejections
      },
    );

    const onLocalBroadcast = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      const parsed = parseLiveBroadcastData(detail);
      if (parsed) {
        handleIncomingLiveBroadcast(parsed);
      }
    };
    window.addEventListener(LIVE_BROADCAST_LOCAL_EVENT, onLocalBroadcast);

    return () => {
      unsubscribe();
      window.removeEventListener(LIVE_BROADCAST_LOCAL_EVENT, onLocalBroadcast);
    };
  }, [
    handleIncomingLiveBroadcast,
    hasEntered,
    isBlockedByOverlay,
    isPreMidnight,
    isReadyAfterCurtain,
    isSiteRevealed,
  ]);

  // Global passive activity tracker for 40s inactivity sleep, instant wake-up, and fast scroll cheer
  useEffect(() => {
    if (isPreMidnight || !isActive || isTucked || !hasEntered) return;

    lastScrollYRef.current = window.scrollY;
    lastScrollTimeRef.current = performance.now();

    const handleActivity = (source: 'scroll' | 'input', event?: Event) => {
      if (source === 'scroll') {
        const now = performance.now();
        const currentY = window.scrollY;
        const deltaY = currentY - lastScrollYRef.current;
        const dtMs = now - lastScrollTimeRef.current;
        lastScrollYRef.current = currentY;
        lastScrollTimeRef.current = now;

        if (
          !isDraggingRef.current &&
          !isSnappingBackRef.current &&
          !isLiveBroadcastActiveRef.current &&
          moodRef.current === 'idle' &&
          !bubbleVisibleRef.current &&
          shouldTriggerScrollCheer({
            deltaY,
            dtMs,
            nowMs: now,
            lastCheerMs: lastScrollCheerMsRef.current,
          })
        ) {
          lastScrollCheerMsRef.current = now;
          clearTimer(poseResetTimerRef);
          setPoseOverride('mini_hop');
          setPoseAnimKey((k) => k + 1);
          spawnActionParticles('gold');
          poseResetTimerRef.current = window.setTimeout(() => {
            poseResetTimerRef.current = null;
            if (!isDraggingRef.current) {
              setPoseOverride('none');
            }
          }, 680);
        }

        if (now - lastScrollActivityRef.current < 250) return;
        lastScrollActivityRef.current = now;
      }

      // Let direct interactions on Modino's own controls flow through their dedicated handlers
      if (
        source === 'input' &&
        event?.target instanceof Node &&
        dockRef.current?.contains(event.target)
      ) {
        return;
      }

      if (moodRef.current === 'sleepy_zzz') {
        wakeUpStartled();
        return;
      }

      scheduleSleepCountdown();
    };

    const onPointerDown = (e: Event) => handleActivity('input', e);
    const onTouchStart = (e: Event) => handleActivity('input', e);
    const onClick = (e: Event) => handleActivity('input', e);
    const onKeyDown = (e: Event) => handleActivity('input', e);
    const onScroll = () => handleActivity('scroll');

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('click', onClick, { passive: true });
    window.addEventListener('keydown', onKeyDown, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [isActive, isTucked, hasEntered, scheduleSleepCountdown, spawnActionParticles, wakeUpStartled]);

  // Autonomous cozy idle life every 9s to 15s (pauses during drag, sleep, tucked, or LIVE broadcast)
  useEffect(() => {
    if (!isActive || isTucked || !hasEntered) {
      clearTimer(idleLifeTimerRef);
      return;
    }

    let cancelled = false;
    const scheduleNextIdle = () => {
      clearTimer(idleLifeTimerRef);
      if (cancelled) return;
      const delayMs = computeNextIdleIntervalMs();
      idleLifeTimerRef.current = window.setTimeout(() => {
        idleLifeTimerRef.current = null;
        if (cancelled) return;

        if (
          isActiveRef.current &&
          !isTuckedRef.current &&
          !isDraggingRef.current &&
          !isSnappingBackRef.current &&
          !isLiveBroadcastActiveRef.current &&
          moodRef.current === 'idle' &&
          !bubbleVisibleRef.current
        ) {
          const activity = pickNextIdleActivity(lastIdleActivityRef.current);
          lastIdleActivityRef.current = activity;
          clearTimer(poseResetTimerRef);
          clearTimer(blushResetTimerRef);

          if (activity === 'shy_blush') {
            setBlushLevel('blush');
            setPoseOverride('happy_wiggle');
            setPoseAnimKey((k) => k + 1);
            poseResetTimerRef.current = window.setTimeout(() => {
              poseResetTimerRef.current = null;
              if (!isDraggingRef.current) setPoseOverride('none');
            }, 1050);
            blushResetTimerRef.current = window.setTimeout(() => {
              blushResetTimerRef.current = null;
              setBlushLevel('normal');
            }, 1850);
          } else {
            const dur =
              activity === 'mini_hop'
                ? 680
                : activity === 'ear_wiggle'
                  ? 1100
                  : activity === 'head_tilt'
                    ? 1350
                    : 1000;
            setPoseOverride(activity);
            setPoseAnimKey((k) => k + 1);
            poseResetTimerRef.current = window.setTimeout(() => {
              poseResetTimerRef.current = null;
              if (!isDraggingRef.current) setPoseOverride('none');
            }, dur);
          }
        }

        scheduleNextIdle();
      }, delayMs);
    };

    scheduleNextIdle();
    return () => {
      cancelled = true;
      clearTimer(idleLifeTimerRef);
    };
  }, [isActive, isTucked, hasEntered]);

  // Single lightweight IntersectionObserver fallback for non-clicked sections (Stage 4 dock only)
  useEffect(() => {
    if (isPreMidnight || !isActive || isTucked || !hasEntered || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.55) continue;
          const id = entry.target.id;
          if (!id || observedSectionsRef.current.has(id)) continue;
          const mapping = SECTION_OBSERVER_MAP.find((item) => item.id === id);
          if (!mapping) continue;

          observedSectionsRef.current.add(id);
          // Do not interrupt an already-visible active speech bubble
          if (!bubbleVisibleRef.current) {
            triggerCategoryReaction(mapping.category);
          }
        }
      },
      { threshold: [0.55] },
    );

    const attached = new Set<Element>();
    const attachAvailableSections = () => {
      for (const { id } of SECTION_OBSERVER_MAP) {
        const el = document.getElementById(id);
        if (el && !attached.has(el)) {
          attached.add(el);
          observer.observe(el);
        }
      }
    };

    attachAvailableSections();
    // Re-scan once after lazy chunks finish mounting
    const rescanTimer = window.setTimeout(attachAvailableSections, 1800);

    return () => {
      window.clearTimeout(rescanTimer);
      observer.disconnect();
    };
  }, [isActive, isPreMidnight, isTucked, hasEntered, triggerCategoryReaction]);

  const executeLivelyTap = useCallback(() => {
    const nowMs = Date.now();
    const isDoubleTap = isRapidDoubleTap(lastTapAtMsRef.current, nowMs);
    lastTapAtMsRef.current = isDoubleTap ? null : nowMs;

    try {
      haptics.tap();
    } catch {
      // silent
    }
    setTapRippleKey((k) => k + 1);

    const runTapSpec = () => {
      const spec = getNextTapReactionSpec({
        tapStepIndex: tapCycleIndexRef.current,
        isDoubleTap,
        lineVariantIndex: isDoubleTap ? tickleVariantRef.current++ : 0,
      });

      if (!isDoubleTap) {
        tapCycleIndexRef.current += 1;
      }

      setLastTapAction(spec.action);
      clearTimer(poseResetTimerRef);
      clearTimer(blushResetTimerRef);

      setBlushLevel(spec.blushLevel);
      setPoseOverride(spec.pose);
      setPoseAnimKey((k) => k + 1);
      spawnActionParticles(spec.particleTheme);

      if (spec.pose !== 'none') {
        poseResetTimerRef.current = window.setTimeout(() => {
          poseResetTimerRef.current = null;
          if (!isDraggingRef.current) {
            setPoseOverride('none');
            if (spec.action === 'tickle' && isActiveRef.current && !isTuckedRef.current) {
              try {
                haptics.modinoTickleComplete();
              } catch {
                // silent
              }
            }
          }
        }, spec.poseDurationMs);
      }

      if (spec.blushLevel !== 'normal') {
        blushResetTimerRef.current = window.setTimeout(() => {
          blushResetTimerRef.current = null;
          setBlushLevel('normal');
        }, isDoubleTap ? 2600 : 2300);
      }

      // Strictly preserve active LIVE broadcast bubble while still letting Modino react physically!
      if (isLiveBroadcastActiveRef.current) {
        playUiSfx(spec.sfx);
        return;
      }

      showReaction(
        {
          text: spec.text,
          mood: spec.mood,
          sfx: spec.sfx,
        },
        {
          triggerRipple: true,
          logAnalytics: true,
          heartTrigger: 'direct_tap',
          heartMood: spec.mood,
          category: 'direct_tap',
        },
      );
    };

    if (moodRef.current === 'sleepy_zzz') {
      wakeUpStartled(runTapSpec);
      return;
    }

    runTapSpec();
  }, [showReaction, spawnActionParticles, wakeUpStartled]);

  const handlePetClick = useCallback(() => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    executeLivelyTap();
  }, [executeLivelyTap]);

  const showTemporaryStatusBubble = useCallback(
    (text: string, durationMs: number) => {
      if (isLiveBroadcastActiveRef.current) return;
      clearTimer(bubbleTimerRef);
      setIsBubbleSleepy(false);
      setBubbleText(text);
      setBubbleKey((k) => k + 1);
      if (durationMs > 0) {
        bubbleTimerRef.current = window.setTimeout(() => {
          bubbleTimerRef.current = null;
          if (!isDraggingRef.current && !isLiveBroadcastActiveRef.current) {
            setBubbleText(null);
            setIsBubbleSleepy(false);
            scheduleSleepCountdown();
          }
        }, durationMs);
      }
    },
    [scheduleSleepCountdown],
  );

  const scheduleDragBubbleCycle = useCallback(() => {
    clearTimer(dragBubbleTimerRef);
    dragBubbleTimerRef.current = window.setTimeout(() => {
      dragBubbleTimerRef.current = null;
      if (!isDraggingRef.current || isLiveBroadcastActiveRef.current) return;
      dragLineIndexRef.current = (dragLineIndexRef.current + 1) % MODINO_DRAG_LINES.length;
      showTemporaryStatusBubble(MODINO_DRAG_LINES[dragLineIndexRef.current], 0);
      scheduleDragBubbleCycle();
    }, DRAG_BUBBLE_CYCLE_MS);
  }, [showTemporaryStatusBubble]);

  const spawnCustomParticles = useCallback((items: ModinoCustomParticle[], clearAfterMs = 1400) => {
    if (!isActiveRef.current || isTuckedRef.current) return;
    clearTimer(customParticleTimerRef);
    setCustomParticles(items);
    customParticleTimerRef.current = window.setTimeout(() => {
      customParticleTimerRef.current = null;
      setCustomParticles([]);
    }, clearAfterMs);
  }, []);

  const awardFriendshipXp = useCallback(
    (delta: number) => {
      const result = addModinoXp(xpRef.current, delta, crownUnlockedRef.current);
      xpRef.current = result.nextXp;
      setXp(result.nextXp);
      writeModinoXp(result.nextXp);
      if (result.justUnlockedCrown) {
        crownUnlockedRef.current = true;
        setCrownUnlocked(true);
        writeModinoCrownUnlocked(true);
        setManualCloset('golden_crown');
        writeModinoCloset('golden_crown');
        spawnCustomParticles(
          createCrownUnlockParticles(() => customParticleIdRef.current++, prefersReducedMotion()),
          1500,
        );
        try {
          haptics.success();
        } catch {
          // silent
        }
        playUiSfx('wake_chirp');
        if (!isLiveBroadcastActiveRef.current) {
          showTemporaryStatusBubble(MODINO_30_LINES.crownUnlocked, 3600);
        }
      }
    },
    [showTemporaryStatusBubble, spawnCustomParticles],
  );

  // Modino 3.0 Sensor & Ambient Hook (Eye-Tracking, Shake-to-Dizzy, Battery, Section Costumes, Music, IST Pajamas, Opt-in Mic Bounce)
  const triggerDizzySpell = useCallback(
    (line: string, durationMs = 2500) => {
      if (!isActiveRef.current || isTuckedRef.current || isLiveBroadcastActiveRef.current) return;
      clearTimer(specialEffectTimerRef);
      setIsPeekABoo(false);
      setSpecialEyes('dizzy');
      setIsDizzyWobble(true);
      applyMood('surprised');
      showTemporaryStatusBubble(line, durationMs);
      try {
        haptics.light();
      } catch {
        // silent
      }
      playUiSfx('giggle');
      specialEffectTimerRef.current = window.setTimeout(() => {
        specialEffectTimerRef.current = null;
        setSpecialEyes('none');
        setIsDizzyWobble(false);
        if (moodRef.current !== 'sleepy_zzz' && !isDraggingRef.current) {
          applyMood('idle');
        }
      }, durationMs);
    },
    [applyMood, showTemporaryStatusBubble],
  );

  const sensors = useModinoSensors({
    enabled: isActive && hasEntered,
    isTucked,
    avatarRef: avatarBtnRef,
    onShakeDizzy: () => triggerDizzySpell(MODINO_30_LINES.shakeDizzy, 2500),
    onLowBatteryYawn: () => {
      if (isLiveBroadcastActiveRef.current || isDraggingRef.current) return;
      showTemporaryStatusBubble(MODINO_30_LINES.lowBattery, 3200);
    },
    onMicMessage: (msg) => {
      if (!isLiveBroadcastActiveRef.current) {
        showTemporaryStatusBubble(msg, 2400);
      }
    },
  });

  // Feature #8: Peek-a-Boo Mode (Stage 4 dock only — disabled in PreMidnightShow spotlight)
  useEffect(() => {
    if (isPreMidnight || !isActive || isTucked || !hasEntered) {
      clearTimer(peekTimerRef);
      return;
    }

    let cancelled = false;
    const schedulePeek = () => {
      clearTimer(peekTimerRef);
      if (cancelled) return;
      const delayMs =
        MODINO_PEEK_MIN_MS + Math.round(Math.random() * (MODINO_PEEK_MAX_MS - MODINO_PEEK_MIN_MS));
      peekTimerRef.current = window.setTimeout(() => {
        peekTimerRef.current = null;
        if (cancelled) return;
        if (
          isActiveRef.current &&
          !isTuckedRef.current &&
          !isDraggingRef.current &&
          !isSnappingBackRef.current &&
          !isLiveBroadcastActiveRef.current &&
          !isMiniMenuOpenRef.current &&
          gestureModeRef.current === 'idle' &&
          moodRef.current === 'idle' &&
          !bubbleVisibleRef.current
        ) {
          setIsPeekABoo(true);
        }
        schedulePeek();
      }, delayMs);
    };

    schedulePeek();
    return () => {
      cancelled = true;
      clearTimer(peekTimerRef);
    };
  }, [isActive, isPreMidnight, isTucked, hasEntered]);

  // Deliver scripted PreMidnightShow entrance spin & 11:57:55 farewell wave cues cleanly
  useEffect(() => {
    if (!externalCue || !isActive) return;
    if (lastExternalCueKeyRef.current === externalCue.key) return;
    lastExternalCueKeyRef.current = externalCue.key;

    clearTimer(poseResetTimerRef);
    clearTimer(blushResetTimerRef);
    setIsPeekABoo(false);
    setIsMiniMenuOpen(false);
    applyMood(externalCue.mood);
    setPoseOverride(externalCue.pose ?? 'none');
    setPoseAnimKey((k) => k + 1);
    setBlushLevel(externalCue.blush ?? 'normal');
    if (externalCue.particleTheme) {
      spawnActionParticles(externalCue.particleTheme);
    }
    if (externalCue.playSfx) {
      playUiSfx(externalCue.playSfx);
    }
    showTemporaryStatusBubble(
      externalCue.text,
      externalCue.holdPose ? 0 : externalCue.durationMs ?? 4500,
    );

    if (!externalCue.holdPose) {
      poseResetTimerRef.current = window.setTimeout(() => {
        poseResetTimerRef.current = null;
        if (!isDraggingRef.current) {
          setPoseOverride('none');
          setBlushLevel('normal');
          if (moodRef.current !== 'sleepy_zzz') {
            applyMood('happy_smile');
          }
        }
      }, externalCue.durationMs ?? 1350);
    }
  }, [applyMood, externalCue, isActive, showTemporaryStatusBubble, spawnActionParticles]);

  // Mini-Menu Action Handlers (Feed, Closet, Catch Stars, Selfie, Balloon Top Ride)
  const handleFeedSnack = useCallback(
    (
      snackId: ModinoSnackId,
      meta?: { emoji: string; originX?: number; originY?: number },
    ) => {
      if (!isActiveRef.current || isTuckedRef.current) return;
      setIsPeekABoo(false);
      clearTimer(specialEffectTimerRef);
      clearTimer(flyingSnackTimerRef);

      const snackDef = MODINO_SNACKS.find((s) => s.id === snackId);
      const emoji = meta?.emoji ?? snackDef?.emoji ?? '🍰';
      let startX = -22;
      let startY = 26;
      const btnEl = avatarBtnRef.current;
      if (btnEl && typeof meta?.originX === 'number' && typeof meta?.originY === 'number') {
        const rect = btnEl.getBoundingClientRect();
        const mouthX = rect.left + rect.width * 0.5;
        const mouthY = rect.top + rect.height * 0.58;
        startX = Math.max(-140, Math.min(140, Math.round(meta.originX - mouthX)));
        startY = Math.max(-140, Math.min(140, Math.round(meta.originY - mouthY)));
      }

      if (!prefersReducedMotion()) {
        flyingSnackIdRef.current += 1;
        setFlyingSnack({
          id: flyingSnackIdRef.current,
          emoji,
          startX,
          startY,
        });
        flyingSnackTimerRef.current = window.setTimeout(() => {
          flyingSnackTimerRef.current = null;
          setFlyingSnack(null);
        }, 370);
      }

      setIsChomping(true);
      setBlushLevel('blush');
      applyMood('happy_smile');
      spawnCustomParticles(
        createSnackCrumbParticles(
          () => customParticleIdRef.current++,
          snackId,
          prefersReducedMotion(),
        ),
        1250,
      );
      try {
        haptics.tap();
      } catch {
        // silent
      }
      playUiSfx('giggle');
      showTemporaryStatusBubble(MODINO_30_LINES.snackYum, 2800);
      awardFriendshipXp(MODINO_XP_REWARDS.feed_snack);

      specialEffectTimerRef.current = window.setTimeout(() => {
        specialEffectTimerRef.current = null;
        setIsChomping(false);
        setBlushLevel('normal');
        if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
      }, 1350);
    },
    [applyMood, awardFriendshipXp, showTemporaryStatusBubble, spawnCustomParticles],
  );

  const handleCycleCloset = useCallback(() => {
    setIsPeekABoo(false);
    const next = cycleModinoCloset(manualCloset, crownUnlockedRef.current);
    setManualCloset(next);
    writeModinoCloset(next);
    try {
      haptics.tap();
    } catch {
      // silent
    }
    playUiSfx('toggle_click');
    setPoseOverride('mini_hop');
    setPoseAnimKey((k) => k + 1);
    showTemporaryStatusBubble(MODINO_CLOSET_META[next].reactionLine, 2400);
    clearTimer(poseResetTimerRef);
    poseResetTimerRef.current = window.setTimeout(() => {
      poseResetTimerRef.current = null;
      setPoseOverride('none');
    }, 620);
  }, [manualCloset, showTemporaryStatusBubble]);

  const handleStartCatchStars = useCallback(() => {
    if (!isActiveRef.current || isTuckedRef.current) return;
    setIsPeekABoo(false);
    clearTimer(starsTimerRef);
    const spawned = createCatchStars(() => catchStarIdRef.current++);
    setCatchStars(spawned);
    applyMood('jump');
    showTemporaryStatusBubble(MODINO_30_LINES.starsStart, 2200);
    try {
      haptics.light();
    } catch {
      // silent
    }
    playUiSfx('surprise_bling');

    starsTimerRef.current = window.setTimeout(() => {
      starsTimerRef.current = null;
      setCatchStars((prev) => {
        if (prev.some((s) => !s.popped)) {
          showTemporaryStatusBubble(MODINO_30_LINES.starsTimeout, 2200);
        }
        return [];
      });
    }, MODINO_CATCH_STARS_DURATION_MS);
  }, [applyMood, showTemporaryStatusBubble]);

  const handlePopCatchStar = useCallback(
    (star: ModinoCatchStar) => {
      try {
        haptics.tap();
      } catch {
        // silent
      }
      playUiSfx('wake_chirp');
      spawnCustomParticles(
        createStarPopParticles(
          () => customParticleIdRef.current++,
          star.x + 14,
          star.y + 14,
          prefersReducedMotion(),
        ),
        900,
      );

      setCatchStars((prev) => {
        const updated = prev.map((s) => (s.id === star.id ? { ...s, popped: true } : s));
        const remaining = updated.filter((s) => !s.popped).length;
        if (remaining === 0 && prev.length > 0) {
          clearTimer(starsTimerRef);
          clearTimer(specialEffectTimerRef);
          setIsBackflipping(true);
          setBlushLevel('super');
          applyMood('laugh');
          spawnCustomParticles(
            createHugWaveParticles(() => customParticleIdRef.current++, prefersReducedMotion()),
            1450,
          );
          try {
            haptics.success();
          } catch {
            // silent
          }
          playUiSfx('wake_chirp');
          showTemporaryStatusBubble(MODINO_30_LINES.starsVictory, 3200);
          awardFriendshipXp(MODINO_XP_REWARDS.catch_stars_win);
          specialEffectTimerRef.current = window.setTimeout(() => {
            specialEffectTimerRef.current = null;
            setIsBackflipping(false);
            setBlushLevel('normal');
            if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
          }, 1050);
          return [];
        }
        return updated;
      });
    },
    [applyMood, awardFriendshipXp, showTemporaryStatusBubble, spawnCustomParticles],
  );

  const handleTriggerSelfie = useCallback(() => {
    if (!isActiveRef.current || isTuckedRef.current) return;
    setIsPeekABoo(false);
    clearTimer(specialEffectTimerRef);
    setSpecialEyes('wink_selfie');
    setBlushLevel('blush');
    setShowSelfieFlash(true);
    applyMood('happy_smile');
    try {
      haptics.light();
    } catch {
      // silent
    }
    playUiSfx('surprise_bling');
    showTemporaryStatusBubble(MODINO_30_LINES.selfiePose, 2400);
    awardFriendshipXp(MODINO_XP_REWARDS.selfie);

    window.setTimeout(() => setShowSelfieFlash(false), 600);
    specialEffectTimerRef.current = window.setTimeout(() => {
      specialEffectTimerRef.current = null;
      setSpecialEyes('none');
      setBlushLevel('normal');
      if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
    }, 1700);
  }, [applyMood, awardFriendshipXp, showTemporaryStatusBubble]);

  const handleBalloonRide = useCallback(() => {
    if (!isActiveRef.current || isTuckedRef.current) return;
    setIsPeekABoo(false);
    clearTimer(specialEffectTimerRef);
    setIsBalloonRide(true);
    applyMood('happy_smile');
    try {
      haptics.light();
    } catch {
      // silent
    }
    playUiSfx('jump');
    showTemporaryStatusBubble(MODINO_30_LINES.balloonRide, 2400);
    awardFriendshipXp(MODINO_XP_REWARDS.balloon_ride);

    try {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    } catch {
      window.scrollTo(0, 0);
    }

    specialEffectTimerRef.current = window.setTimeout(() => {
      specialEffectTimerRef.current = null;
      setIsBalloonRide(false);
      if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
    }, 1850);
  }, [applyMood, awardFriendshipXp, showTemporaryStatusBubble]);

  // Strict Single-Active-Gesture State Machine (Head Pats, Long-Press Hug, Ear Tug, Drag/Fling, Pinch Mega-Modino)
  const triggerLongPressHugBurst = useCallback(() => {
    clearTimer(hugChargeTimerRef);
    clearTimer(hugBurstTimerRef);
    setIsHugCharging(false);
    setGestureMode('long_press_hug');
    setBlushLevel('super');
    applyMood('happy_smile');
    setPoseOverride('mini_hop');
    setPoseAnimKey((k) => k + 1);
    spawnCustomParticles(
      createHugWaveParticles(() => customParticleIdRef.current++, prefersReducedMotion()),
      1450,
    );
    try {
      haptics.success();
    } catch {
      // silent
    }
    playUiSfx('awww_chime');
    showTemporaryStatusBubble(MODINO_30_LINES.hugBurst, 3000);
    awardFriendshipXp(MODINO_XP_REWARDS.long_press_hug);

    clearTimer(blushResetTimerRef);
    blushResetTimerRef.current = window.setTimeout(() => {
      blushResetTimerRef.current = null;
      setBlushLevel('normal');
      setPoseOverride('none');
      setGestureMode('idle');
      if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
    }, 1800);
  }, [applyMood, awardFriendshipXp, showTemporaryStatusBubble, spawnCustomParticles]);

  const handleAvatarPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const btn = avatarBtnRef.current;
      if (!btn) return;

      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Two-finger pinch detection -> arbitrate immediately into pinch_mega candidate
      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        pinchStartDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        clearTimer(hugChargeTimerRef);
        clearTimer(hugBurstTimerRef);
        setIsHugCharging(false);
        return;
      }

      if (isPeekABooRef.current) {
        setIsPeekABoo(false);
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 360);
        setPoseOverride('mini_hop');
        setPoseAnimKey((k) => k + 1);
        applyMood('happy_smile');
        playUiSfx('wake_chirp');
        try {
          haptics.tap();
        } catch {
          // silent
        }
        showTemporaryStatusBubble(MODINO_30_LINES.peekFound, 2400);
        awardFriendshipXp(MODINO_XP_REWARDS.peek_found);
        clearTimer(poseResetTimerRef);
        poseResetTimerRef.current = window.setTimeout(() => {
          poseResetTimerRef.current = null;
          setPoseOverride('none');
          if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
        }, 720);
        return;
      }

      clearTimer(snapBackTimerRef);
      clearTimer(hugChargeTimerRef);
      clearTimer(hugBurstTimerRef);
      resetPhysicsSamples();
      recordPhysicsSample(e.clientX, e.clientY, performance.now());

      const rect = btn.getBoundingClientRect();
      const arenaRect = isPreMidnight && arenaRef?.current ? arenaRef.current.getBoundingClientRect() : null;
      const homeRect: ModinoRectLike = arenaRect
        ? {
            left: rect.left - arenaRect.left - dragOffset.x,
            top: rect.top - arenaRect.top - dragOffset.y,
            width: rect.width,
            height: rect.height,
          }
        : {
            left: rect.left - dragOffset.x,
            top: rect.top - dragOffset.y,
            width: rect.width,
            height: rect.height,
          };
      const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;

      setGestureMode('pending');
      pointerSessionRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX - dragOffset.x,
        startY: e.clientY - dragOffset.y,
        clientStartX: e.clientX,
        clientStartY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        relX,
        relY,
        dockRect: homeRect,
        hasDragged: false,
        rubDir: 0,
        rubReversals: 0,
        rubAnchorX: e.clientX,
      };

      // Feature #2: Long-Press Hug charge at 350ms, burst at 1800ms if stationary < 8px
      hugChargeTimerRef.current = window.setTimeout(() => {
        hugChargeTimerRef.current = null;
        if (gestureModeRef.current !== 'pending' || !pointerSessionRef.current) return;
        setIsHugCharging(true);
        try {
          haptics.light();
        } catch {
          // silent
        }
      }, MODINO_HUG_CHARGE_START_MS);

      hugBurstTimerRef.current = window.setTimeout(() => {
        hugBurstTimerRef.current = null;
        if (gestureModeRef.current !== 'pending' || !pointerSessionRef.current) return;
        pointerSessionRef.current = null;
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 420);
        triggerLongPressHugBurst();
      }, MODINO_HUG_BURST_MS);

      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic events in automated browsers may not support pointer capture
      }
    },
    [
      applyMood,
      arenaRef,
      awardFriendshipXp,
      dragOffset.x,
      dragOffset.y,
      isPreMidnight,
      recordPhysicsSample,
      resetPhysicsSamples,
      showTemporaryStatusBubble,
      triggerLongPressHugBurst,
    ],
  );

  const handleAvatarPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Feature #5: Two-Finger Pinch to Mega-Modino (ratio > 1.35 -> scale 1.85 for 5s)
      if (activePointersRef.current.size >= 2 && pinchStartDistRef.current) {
        const pts = Array.from(activePointersRef.current.values());
        const currDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (
          computePinchRatio(currDist, pinchStartDistRef.current) > MODINO_PINCH_SCALE_THRESHOLD &&
          gestureModeRef.current !== 'pinch_mega'
        ) {
          pinchStartDistRef.current = null;
          pointerSessionRef.current = null;
          clearTimer(hugChargeTimerRef);
          clearTimer(hugBurstTimerRef);
          setIsHugCharging(false);
          setGestureMode('pinch_mega');
          setIsMegaModino(true);
          applyMood('jump');
          try {
            haptics.success();
          } catch {
            // silent
          }
          playUiSfx('surprise_bling');
          showTemporaryStatusBubble(MODINO_30_LINES.megaModino, 2800);
          awardFriendshipXp(MODINO_XP_REWARDS.mega_modino);
          clearTimer(megaTimerRef);
          megaTimerRef.current = window.setTimeout(() => {
            megaTimerRef.current = null;
            setIsMegaModino(false);
            setGestureMode('idle');
            if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
          }, MODINO_MEGA_DURATION_MS);
        }
        return;
      }

      const session = pointerSessionRef.current;
      if (!session || session.pointerId !== e.pointerId) return;

      const moveDxFromStart = e.clientX - session.clientStartX;
      const moveDyFromStart = e.clientY - session.clientStartY;

      // Cancel hug charge as soon as pointer moves >= 8px
      if (isDragThresholdExceeded(moveDxFromStart, moveDyFromStart)) {
        clearTimer(hugChargeTimerRef);
        clearTimer(hugBurstTimerRef);
        setIsHugCharging(false);
      }

      // Feature #1: Head Pats (Rub to Purr) — top 42% head zone + horizontal back-and-forth rub
      if (gestureModeRef.current === 'head_pat') {
        const now = performance.now();
        if (now - lastPatHapticMsRef.current >= 350) {
          lastPatHapticMsRef.current = now;
          try {
            haptics.tap();
          } catch {
            // silent
          }
          emitMicroHearts({ trigger: 'direct_tap', mood: 'shy_blush' });
        }
        return;
      }

      if (
        gestureModeRef.current === 'pending' &&
        detectHeadPatZone(session.relY) &&
        Math.abs(moveDxFromStart) <= MODINO_HEAD_PAT_BAND_PX
      ) {
        const stepDx = e.clientX - session.lastX;
        const stepDy = e.clientY - session.lastY;
        if (isHorizontalHeadRub(stepDx, stepDy)) {
          const dir: -1 | 1 = stepDx > 0 ? 1 : -1;
          if (session.rubDir !== 0 && dir !== session.rubDir) {
            session.rubReversals += 1;
          }
          session.rubDir = dir;
          session.lastX = e.clientX;
          session.lastY = e.clientY;
          if (session.rubReversals >= MODINO_HEAD_PAT_REVERSALS_REQUIRED) {
            setGestureMode('head_pat');
            setIsPurring(true);
            setSpecialEyes('purr');
            setBlushLevel('blush');
            lastPatHapticMsRef.current = performance.now();
            try {
              haptics.tap();
            } catch {
              // silent
            }
            playUiSfx('awww_chime');
            emitMicroHearts({ trigger: 'direct_tap', mood: 'shy_blush' });
            showTemporaryStatusBubble(MODINO_30_LINES.headPat, 2600);
            awardFriendshipXp(MODINO_XP_REWARDS.head_pat);
          }
          return;
        }
      }

      const rawDx = e.clientX - session.startX;
      const rawDy = e.clientY - session.startY;

      if (!session.hasDragged) {
        if (!isDragThresholdExceeded(moveDxFromStart, moveDyFromStart)) {
          return;
        }
        session.hasDragged = true;
        setDebutEnterDone(true);
        setGestureMode('drag');
        setIsDragging(true);
        setIsMiniMenuOpen(false);
        clearTimer(sleepTimerRef);
        clearTimer(sleepMutterTimerRef);
        clearTimer(moodResetTimerRef);
        clearTimer(poseResetTimerRef);
        clearTimer(blushResetTimerRef);
        setBlushLevel('normal');
        setPoseOverride('dragged');
        setPoseAnimKey((k) => k + 1);
        applyMood('surprised');

        try {
          haptics.modinoDragStart();
        } catch {
          // silent
        }
        playUiSfx('surprise_bling');

        if (!isLiveBroadcastActiveRef.current) {
          const line = MODINO_DRAG_LINES[dragLineIndexRef.current % MODINO_DRAG_LINES.length];
          dragLineIndexRef.current = (dragLineIndexRef.current + 1) % MODINO_DRAG_LINES.length;
          showTemporaryStatusBubble(line, 0);
          scheduleDragBubbleCycle();
        }
      }

      const deltaX = e.clientX - session.lastX;
      session.lastX = e.clientX;
      session.lastY = e.clientY;
      recordPhysicsSample(e.clientX, e.clientY, performance.now());

      const arenaRect =
        isPreMidnight && arenaRef?.current ? arenaRef.current.getBoundingClientRect() : null;
      const clamped = clampModinoDragOffset({
        dx: rawDx,
        dy: rawDy,
        dockRect: session.dockRect,
        viewportW: arenaRect ? arenaRect.width : window.innerWidth,
        viewportH: arenaRect ? arenaRect.height : window.innerHeight,
        marginPx: arenaRect ? 10 : 14,
      });

      updatePhysicsDragOffset(clamped.x, clamped.y, deltaX);
    },
    [
      applyMood,
      arenaRef,
      awardFriendshipXp,
      emitMicroHearts,
      isPreMidnight,
      recordPhysicsSample,
      scheduleDragBubbleCycle,
      showTemporaryStatusBubble,
      updatePhysicsDragOffset,
    ],
  );

  const finishPointerSession = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) {
        pinchStartDistRef.current = null;
      }

      clearTimer(hugChargeTimerRef);
      clearTimer(hugBurstTimerRef);
      setIsHugCharging(false);

      const session = pointerSessionRef.current;
      if (!session || session.pointerId !== e.pointerId) return;
      pointerSessionRef.current = null;

      try {
        if (avatarBtnRef.current?.hasPointerCapture(e.pointerId)) {
          avatarBtnRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // silent
      }

      // Finishing a Head Pat rub
      if (gestureModeRef.current === 'head_pat') {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 360);
        setIsPurring(false);
        setSpecialEyes('none');
        setBlushLevel('normal');
        setGestureMode('idle');
        if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
        scheduleSleepCountdown();
        return;
      }

      // Finishing a Drag -> Delegate to 120Hz physics hook (Gentle Snap-Back OR Fast Wall-Bounce Fling)
      if (session.hasDragged) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 380);

        clearTimer(dragBubbleTimerRef);
        setIsDragging(false);

        const triggerLandingSquash = () => {
          setGestureMode('idle');
          if (!isActiveRef.current || isTuckedRef.current) return;

          setSpecialEyes('none');
          setIsDizzyWobble(false);
          setPoseOverride('snap_land');
          setPoseAnimKey((k) => k + 1);
          setBlushLevel('blush');
          applyMood('shy_blush');
          spawnActionParticles('land');
          playUiSfx('jump');

          if (!isLiveBroadcastActiveRef.current) {
            const landLine =
              MODINO_LANDING_LINES[landingLineIndexRef.current % MODINO_LANDING_LINES.length];
            landingLineIndexRef.current += 1;
            showTemporaryStatusBubble(landLine, 2600);
          }

          clearTimer(poseResetTimerRef);
          poseResetTimerRef.current = window.setTimeout(() => {
            poseResetTimerRef.current = null;
            if (!isDraggingRef.current) setPoseOverride('none');
          }, 680);

          clearTimer(blushResetTimerRef);
          blushResetTimerRef.current = window.setTimeout(() => {
            blushResetTimerRef.current = null;
            setBlushLevel('normal');
            if (moodRef.current !== 'sleepy_zzz' && !isDraggingRef.current) {
              applyMood('idle');
            }
          }, 1900);

          scheduleSleepCountdown();
        };

        const arenaRect =
          isPreMidnight && arenaRef?.current ? arenaRef.current.getBoundingClientRect() : null;
        releasePhysicsFromDrag({
          currentOffset: dragOffset,
          dockRect: session.dockRect,
          viewportW: arenaRect ? arenaRect.width : window.innerWidth,
          viewportH: arenaRect ? arenaRect.height : window.innerHeight,
          reducedMotion: prefersReducedMotion(),
          onGentleSnapStart: () => {
            try {
              haptics.modinoSnapBack();
            } catch {
              // silent
            }
          },
          onFlingStart: () => {
            try {
              haptics.modinoSnapBack();
            } catch {
              // silent
            }
            playUiSfx('jump');
          },
          onWallBounce: () => {
            try {
              haptics.tap();
            } catch {
              // silent
            }
            playUiSfx('toggle_click');
          },
          onDizzyStart: () => {
            setSpecialEyes('dizzy');
            setIsDizzyWobble(true);
            showTemporaryStatusBubble(MODINO_30_LINES.flingDizzy, 1600);
          },
          onLanded: triggerLandingSquash,
        });
        return;
      }

      setGestureMode('idle');

      if (!cancelled) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 380);

        // Feature #4: Ear Tug Reaction (quick tap on left or right ear zone)
        const earHit = detectEarTugZone(session.relX, session.relY);
        if (earHit) {
          clearTimer(specialEffectTimerRef);
          setEarTwitch(earHit);
          setBlushLevel('blush');
          applyMood('shy_blush');
          try {
            haptics.tap();
          } catch {
            // silent
          }
          playUiSfx('giggle');
          showTemporaryStatusBubble(
            earHit === 'left' ? MODINO_30_LINES.earTugLeft : MODINO_30_LINES.earTugRight,
            2200,
          );
          awardFriendshipXp(MODINO_XP_REWARDS.ear_tug);
          specialEffectTimerRef.current = window.setTimeout(() => {
            specialEffectTimerRef.current = null;
            setEarTwitch('none');
            setBlushLevel('normal');
            if (moodRef.current !== 'sleepy_zzz') applyMood('idle');
          }, 900);
          return;
        }

        executeLivelyTap();
      }
    },
    [
      applyMood,
      arenaRef,
      awardFriendshipXp,
      dragOffset,
      executeLivelyTap,
      isPreMidnight,
      releasePhysicsFromDrag,
      scheduleSleepCountdown,
      showTemporaryStatusBubble,
      spawnActionParticles,
    ],
  );

  const handleTuck = useCallback(() => {
    try {
      haptics.tap();
    } catch {
      // silent
    }
    playUiSfx('toggle_click');
    clearAllTimers();
    applyMood('idle');
    setBubbleText(null);
    setIsBubbleSleepy(false);
    setIsTucked(true);
  }, [applyMood, clearAllTimers]);

  const handleUntuck = useCallback(() => {
    try {
      haptics.tap();
    } catch {
      // silent
    }
    setIsTucked(false);
    clearTimer(untuckTimerRef);
    untuckTimerRef.current = window.setTimeout(() => {
      untuckTimerRef.current = null;
      if (!isActiveRef.current || isTuckedRef.current) return;
      const reaction = modinoReactionEngine.next('direct_tap');
      showReaction(reaction, {
        triggerRipple: true,
        logAnalytics: true,
        heartTrigger: 'direct_tap',
        heartMood: reaction.mood,
        category: 'direct_tap',
      });
    }, 80);
  }, [showReaction]);

  const handleDismissBubble = useCallback(() => {
    clearTimer(bubbleTimerRef);
    isLiveBroadcastActiveRef.current = false;
    setIsBubbleLive(false);
    setActiveLiveMood(null);
    setBubbleText(null);
    setIsBubbleSleepy(false);
    if (moodRef.current === 'sleepy_zzz') {
      wakeUpStartled();
      return;
    }
    scheduleSleepCountdown();
  }, [scheduleSleepCountdown, wakeUpStartled]);

  if (!isSiteRevealed || !isReadyAfterCurtain || isBlockedByOverlay) {
    return null;
  }

  // Collapsed ear-peek tab on left viewport edge for clean card screenshots
  if (isTucked) {
    return (
      <div
        className="pointer-events-none fixed z-[36]"
        style={{
          left: 'var(--safe-left)',
          bottom: 'calc(24px + var(--safe-bottom))',
        }}
      >
        <button
          type="button"
          data-testid="modino-peek-tab"
          onClick={handleUntuck}
          aria-label="Bring Modino back"
          title="Bring Modino back"
          className="pointer-events-auto flex min-h-[44px] items-center gap-1 rounded-r-[14px] rounded-l-none border border-l-0 border-[rgba(217,75,125,0.28)] bg-[#FFFDFB]/95 py-1.5 pr-2.5 pl-2 text-[9px] font-bold tracking-[0.03em] text-[#3A1233] shadow-[0_8px_20px_-8px_rgba(176,62,106,0.28)] backdrop-blur-sm transition-transform duration-150 hover:translate-x-0.5 active:scale-95 cursor-pointer"
        >
          <span>Modino</span>
          <span
            aria-hidden="true"
            className="inline-block h-4 w-2.5 rotate-12 rounded-full bg-gradient-to-b from-[#E6DCFA] to-[#D1C1F2]"
          />
        </button>
      </div>
    );
  }

  const activeHeadgear = resolveActiveHeadgear({
    manualCloset,
    sectionProp: sensors.sectionProp,
    isMidnightPajama: sensors.isMidnightPajama,
    crownUnlocked,
  });
  const hideDefaultBow =
    activeHeadgear === 'party_hat' ||
    activeHeadgear === 'golden_crown' ||
    activeHeadgear === 'pink_bow' ||
    activeHeadgear === 'nightcap' ||
    activeHeadgear === 'tapli_helmet';
  const broadcastAct = isBubbleLive ? resolveBroadcastActingMode(activeLiveMood) : 'none';

  const scaleTransform =
    wallSquash === 'horizontal'
      ? 'scale(0.84, 1.16)'
      : wallSquash === 'vertical'
        ? 'scale(1.16, 0.84)'
        : isMegaModino
          ? `scale(${MODINO_MEGA_SCALE}, ${MODINO_MEGA_SCALE})`
          : isHugCharging
            ? 'scale(1.16, 1.16)'
            : 'scale(1, 1)';

  const peekTranslateX = isPeekABoo && !isDragging && !isFlinging ? '-38%' : '0px';

  // LAYER 1: Outer Position Layer — translate3d(x, y, 0) ONLY.
  // Strictly transition: none during active drag & rAF fling; spring transition ONLY during snap-back.
  const positionLayerStyle: CSSProperties = {
    transform: `translate3d(calc(${dragOffset.x}px + ${peekTranslateX}), ${dragOffset.y}px, 0)`,
    transformOrigin: '50% 50%',
    transition:
      isDragging || isFlinging
        ? 'none'
        : isSnappingBack
          ? `transform ${MODINO_SNAPBACK_DURATION_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1)`
          : isPeekABoo
            ? 'transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1)'
            : 'none',
    willChange: 'transform',
  };

  // LAYER 2: Middle Scale / Squash & Drag-Tilt Layer — scale(sx, sy) rotate(tiltDeg) ONLY.
  // Zero transition during live drag/fling frames so 0.22 lerp tilt stays 120Hz silky smooth.
  const scaleTiltLayerStyle: CSSProperties = {
    transform: `${scaleTransform} rotate(${dragTiltDeg}deg)`,
    transformOrigin: '50% 50%',
    transition:
      isDragging || isFlinging
        ? 'none'
        : isSnappingBack
          ? `transform ${MODINO_SNAPBACK_DURATION_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1)`
          : isMegaModino || isHugCharging
            ? 'transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1)'
            : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
    willChange: 'transform',
  };

  // LAYER 3: Inner Animation Layer — Pure CSS @keyframes ONLY (ZERO inline transform, transition: none).
  const innerAnimClass = !isActive
    ? ''
    : isBubbleLive && activeLiveMood
      ? LIVE_MOOD_ANIM_CLASS[activeLiveMood]
      : isBackflipping
        ? 'modino-anim-backflip'
        : isDizzyWobble || isDizzySpinning
          ? 'modino-anim-dizzy'
          : poseOverride === 'twirl'
            ? 'modino-anim-twirl'
            : poseOverride === 'happy_wiggle'
              ? 'modino-anim-wiggle'
              : mood === 'jump' && poseOverride === 'none' && !isDragging && !isFlinging
                ? 'modino-anim-jump'
                : isPreMidnight && !debutEnterDone && !isDragging && !isFlinging && !isSnappingBack
                  ? 'animate-modino-debut-enter'
                  : '';

  const handleInnerAnimationEnd = (e: ReactAnimationEvent<HTMLSpanElement>) => {
    // Ignore bubbled animationend events from nested SVG children (blink, ear idle, etc.)
    if (e.target !== e.currentTarget) return;
    if (e.animationName === 'modino-twirl-smooth' || e.animationName === 'modino-wiggle-smooth') {
      clearTimer(poseResetTimerRef);
      if (!isDraggingRef.current) {
        setPoseOverride('none');
      }
      return;
    }
    if (e.animationName === 'modino-backflip-smooth') {
      setIsBackflipping(false);
      return;
    }
    if (e.animationName === 'modino-debut-enter') {
      setDebutEnterDone(true);
    }
  };

  return (
    <div
      ref={dockRef}
      data-testid={isPreMidnight ? 'modino-pre-midnight-stage' : 'modino-pet-dock'}
      data-variant={variant}
      data-mood={mood}
      data-pose={poseOverride}
      data-blush={blushLevel}
      data-dragging={isDragging ? 'true' : 'false'}
      data-gesture-mode={gestureMode}
      data-headgear={activeHeadgear}
      data-xp={xp}
      data-peek-a-boo={isPeekABoo ? 'true' : 'false'}
      data-last-action={lastTapAction}
      data-modino-entered={hasEntered ? 'true' : 'false'}
      data-sleep-state={mood === 'sleepy_zzz' ? 'sleeping' : 'awake'}
      aria-hidden={!hasEntered || undefined}
      className={
        isPreMidnight
          ? 'relative z-[30] flex flex-col items-center justify-center select-none'
          : `pointer-events-none fixed ${isMiniMenuOpen ? 'z-[75]' : 'z-[36]'} flex flex-col items-start ${
              hasEntered
                ? 'animate-modino-entrance opacity-100'
                : 'translate-y-[22px] opacity-0'
            }`
      }
      style={
        isPreMidnight
          ? undefined
          : {
              left: 'calc(clamp(10px, 2.2vmin, 24px) + var(--safe-left))',
              bottom: 'calc(clamp(12px, 2.2vmin, 24px) + var(--safe-bottom))',
            }
      }
    >
      {/* LAYER 1: Outer Position Layer — translate3d(x, y, 0) ONLY (zero keyframe/scale/rotate collisions) */}
      <div
        data-testid="modino-drag-stage"
        data-transform-layer="position"
        className={`modino-layer-position relative flex flex-col items-center ${
          hasEntered ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={positionLayerStyle}
      >
        {/* Crisp Pastel Speech Bubble anchored above Modino (hidden while Mini-Menu is open unless LIVE) */}
        {bubbleText && (!isMiniMenuOpen || isBubbleLive) && (
          <button
            key={`bubble-${bubbleKey}`}
            type="button"
            data-testid={isPreMidnight ? 'modino-pre-midnight-speech-bubble' : 'modino-speech-bubble'}
            data-sleepy={isBubbleSleepy ? 'true' : 'false'}
            data-live-broadcast={isBubbleLive ? 'true' : 'false'}
            data-live-mood={isBubbleLive && activeLiveMood ? activeLiveMood : ''}
            onClick={(e) => {
              e.stopPropagation();
              handleDismissBubble();
            }}
            aria-label={isBubbleLive ? 'Dismiss live broadcast message' : 'Dismiss Modino speech bubble'}
            className={`animate-modino-bubble pointer-events-auto absolute z-10 w-max rounded-[18px] px-3.5 py-2 sm:px-4 sm:py-2.5 text-[12px] sm:text-[14px] lg:text-[14.5px] leading-[1.35] font-semibold text-[#3A1233] cursor-pointer transition-opacity duration-200 ${
              isPreMidnight
                ? 'left-1/2 -translate-x-1/2 origin-bottom text-center max-w-[min(82vw,310px)] border-[1.2px] border-[#E6B85C]/70 bg-[#FFFDFB]/97 shadow-[0_12px_28px_-10px_rgba(122,45,79,0.28)]'
                : isBubbleLive
                  ? 'left-[4px] right-auto origin-bottom-left text-left border-[1.5px] border-[rgba(230,184,92,0.72)] bg-[#FFFDF8] shadow-[0_14px_30px_-8px_rgba(217,156,64,0.34),0_6px_14px_-6px_rgba(217,75,125,0.2)]'
                  : 'left-[4px] right-auto origin-bottom-left text-left max-w-[min(195px,calc(100vw-32px))] sm:max-w-[min(260px,calc(100vw-32px))] lg:max-w-[min(285px,calc(100vw-32px))] border-[1.2px] border-[rgba(217,75,125,0.24)] bg-[#FFFDFB] shadow-[0_10px_26px_-10px_rgba(176,62,106,0.24)]'
            } ${isBubbleSleepy ? 'opacity-85' : 'opacity-100'}`}
            style={
              isPreMidnight
                ? { bottom: 'calc(100% + 10px)' }
                : {
                    bottom: 'calc(clamp(58px, 10.5vmin, 100px) + 12px)',
                    ...(isBubbleLive
                      ? {
                          maxWidth: 'min(300px, calc(100vw - 32px - var(--safe-left) - var(--safe-right)))',
                        }
                      : {}),
                  }
            }
          >
            {isBubbleLive && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-[17px]"
              >
                <span className="modino-live-shimmer-sweep absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#FBE9C0]/45 to-transparent" />
              </span>
            )}
            {isBubbleLive && (
              <span
                data-testid="modino-live-badge"
                className="modino-live-badge-pulse relative z-[1] mb-1 inline-flex items-center gap-1 rounded-full border border-[rgba(230,184,92,0.58)] bg-gradient-to-r from-[#FFF3DB] to-[#FFE9F1] px-2 py-[1.5px] text-[9.5px] font-extrabold tracking-[0.08em] text-[#9A5B1A] shadow-[0_2px_8px_-3px_rgba(230,184,92,0.55)]"
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#E05387]"
                />
                <span>LIVE ✨</span>
              </span>
            )}
            <span className="relative z-[1] block break-words">{bubbleText}</span>
            {/* Tiny rotated cream pointer tail aiming straight down toward Modino's head */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-[6px] h-3 w-3 rotate-45 rounded-[2px] ${
                isPreMidnight
                  ? 'left-1/2 -translate-x-1/2 border-r-[1.2px] border-b-[1.2px] border-[#E6B85C]/70 bg-[#FFFDFB]'
                  : isBubbleLive
                    ? 'left-[22px] sm:left-[28px] right-auto border-r-[1.5px] border-b-[1.5px] border-[rgba(230,184,92,0.72)] bg-[#FFFDF8]'
                    : 'left-[22px] sm:left-[28px] right-auto border-r-[1.2px] border-b-[1.2px] border-[rgba(217,75,125,0.24)] bg-[#FFFDFB]'
              }`}
            />
          </button>
        )}

        {/* Lightweight GPU-only Action Particles (Pastel Hearts & Golden Sparkles for Blush / Twirl / Tickle / Landing) */}
        {actionParticles.length > 0 && (
          <div
            data-testid="modino-action-particles"
            aria-hidden="true"
            className="pointer-events-none absolute top-[6px] left-1/2 z-[6] h-0 w-0 overflow-visible"
          >
            {actionParticles.map((p) => {
              const pStyle = {
                left: `${p.startX}px`,
                '--ap-dx': `${p.dx}px`,
                '--ap-dy': `${p.dy}px`,
                '--ap-rot': `${p.rot}deg`,
                '--ap-dur': `${p.durationMs}ms`,
                '--ap-delay': `${p.delayMs}ms`,
              } as CSSProperties;
              return (
                <span
                  key={p.id}
                  style={pStyle}
                  className="animate-modino-action-particle pointer-events-none absolute -top-[4px] -ml-[5px] inline-flex items-center justify-center opacity-0"
                >
                  {p.kind === 'heart' ? (
                    <svg viewBox="0 0 16 16" width={p.size} height={p.size} aria-hidden="true">
                      <path
                        d="M8 14.1C7.7 14.1 7.4 14 7.2 13.8C4.4 11.4 1.6 8.8 1.6 5.6C1.6 3.5 3.2 2 5.2 2C6.4 2 7.4 2.6 8 3.5C8.6 2.6 9.6 2 10.8 2C12.8 2 14.4 3.5 14.4 5.6C14.4 8.8 11.6 11.4 8.8 13.8C8.6 14 8.3 14.1 8 14.1Z"
                        fill={p.color}
                      />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 14 14" width={p.size} height={p.size} aria-hidden="true">
                      <path
                        d="M7 0.6L8.7 5.2L13.4 7L8.7 8.8L7 13.4L5.3 8.8L0.6 7L5.3 5.2Z"
                        fill={p.color}
                      />
                    </svg>
                  )}
                </span>
              );
            })}
          </div>
        )}

        {/* Lightweight GPU-only Mini Confetti Burst Layer for Live Broadcasts */}
        {liveConfetti.length > 0 && (
          <div
            data-testid="modino-live-confetti"
            aria-hidden="true"
            className="pointer-events-none absolute top-[6px] left-1/2 z-[5] h-0 w-0 overflow-visible"
          >
            {liveConfetti.map((p) => {
              const pStyle = {
                '--lc-dx': `${p.dx}px`,
                '--lc-dy': `${p.dy}px`,
                '--lc-rot': `${p.rot}deg`,
                '--lc-dur': `${p.durationMs}ms`,
                '--lc-delay': `${p.delayMs}ms`,
              } as CSSProperties;
              return (
                <span
                  key={p.id}
                  data-testid="modino-live-confetti-particle"
                  style={pStyle}
                  className="animate-modino-live-confetti pointer-events-none absolute -top-[4px] -left-[4px] inline-flex items-center justify-center opacity-0"
                >
                  {p.shape === 'star' ? (
                    <svg
                      viewBox="0 0 12 12"
                      width={p.size}
                      height={p.size}
                      aria-hidden="true"
                      className="block overflow-visible"
                    >
                      <path
                        d="M6 0.5L7.4 4.3L11.4 6L7.4 7.7L6 11.5L4.6 7.7L0.6 6L4.6 4.3Z"
                        fill={p.color}
                      />
                    </svg>
                  ) : p.shape === 'petal' ? (
                    <span
                      style={{
                        width: `${p.size}px`,
                        height: `${Math.max(4, Math.round(p.size * 0.62))}px`,
                        backgroundColor: p.color,
                      }}
                      className="block rounded-full"
                    />
                  ) : (
                    <span
                      style={{
                        width: `${Math.max(4, p.size - 2)}px`,
                        height: `${Math.max(4, p.size - 2)}px`,
                        backgroundColor: p.color,
                      }}
                      className="block rounded-full"
                    />
                  )}
                </span>
              );
            })}
          </div>
        )}

        {/* 60fps Progressive-Fade Pastel Micro-Hearts Layer above Modino's ears/head */}
        <div
          data-testid="modino-micro-hearts"
          aria-hidden="true"
          className="pointer-events-none absolute top-[2px] left-1/2 z-[4] h-0 w-0 overflow-visible"
        >
          {microHearts.map((heart) => {
            const style = {
              left: `${heart.startX}px`,
              '--dx': `${heart.dx}px`,
              '--dx-mid': `${heart.dxMid}px`,
              '--dy': `${heart.dy}px`,
              '--rot': `${heart.rot}deg`,
              '--heart-dur': `${heart.durationMs}ms`,
              '--heart-delay': `${heart.delayMs}ms`,
            } as CSSProperties;

            return (
              <span
                key={heart.id}
                data-testid="modino-micro-heart"
                style={style}
                className={`pointer-events-none absolute -top-[4px] -ml-[6px] inline-flex items-center justify-center opacity-0 ${
                  heart.reducedMotion
                    ? 'animate-modino-micro-heart-reduced'
                    : 'animate-modino-micro-heart'
                }`}
              >
                <svg
                  viewBox="0 0 16 16"
                  width={heart.size}
                  height={heart.size}
                  aria-hidden="true"
                  className="block overflow-visible"
                >
                  <path
                    d="M8 14.1C7.7 14.1 7.4 14 7.2 13.8C4.4 11.4 1.6 8.8 1.6 5.6C1.6 3.5 3.2 2 5.2 2C6.4 2 7.4 2.6 8 3.5C8.6 2.6 9.6 2 10.8 2C12.8 2 14.4 3.5 14.4 5.6C14.4 8.8 11.6 11.4 8.8 13.8C8.6 14 8.3 14.1 8 14.1Z"
                    fill={heart.color}
                  />
                </svg>
              </span>
            );
          })}
        </div>

        {/* Modino 3.0 GPU Burst Particles & Interactive Catch-the-Stars targets */}
        <ModinoParticles
          particles={customParticles}
          catchStars={catchStars}
          onPopStar={handlePopCatchStar}
        />

        {/* Animated Snack Arcing Straight into Modino's Mouth (350ms) */}
        {flyingSnack && (
          <span
            key={`snack-${flyingSnack.id}`}
            data-testid="modino-flying-snack"
            aria-hidden="true"
            className="animate-modino-snack-arc pointer-events-none absolute left-1/2 top-[58%] z-[35] -ml-3 -mt-3 select-none text-[24px] leading-none drop-shadow-sm"
            style={
              {
                '--snack-sx': `${flyingSnack.startX}px`,
                '--snack-sy': `${flyingSnack.startY}px`,
              } as CSSProperties
            }
          >
            {flyingSnack.emoji}
          </span>
        )}

        <button
          ref={avatarBtnRef}
          type="button"
          data-testid={isPreMidnight ? 'modino-pre-midnight-avatar-btn' : 'modino-avatar-btn'}
          onClick={handlePetClick}
          onPointerDown={handleAvatarPointerDown}
          onPointerMove={handleAvatarPointerMove}
          onPointerUp={(e) => finishPointerSession(e, false)}
          onPointerCancel={(e) => finishPointerSession(e, true)}
          aria-label="Tap, rub, hug, or drag Modino companion pet"
          className={`relative flex items-center justify-center rounded-full border-0 bg-transparent p-0 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D] ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{
            width: isPreMidnight ? 'clamp(96px, 16vmin, 144px)' : 'clamp(58px, 10.5vmin, 100px)',
            height: isPreMidnight ? 'clamp(96px, 16vmin, 144px)' : 'clamp(58px, 10.5vmin, 100px)',
            touchAction: 'none',
          }}
        >
          {/* LAYER 2: Middle Scale / Squash & Smoothed Drag-Tilt Layer */}
          <span
            data-testid="modino-scale-tilt-layer"
            data-transform-layer="scale-tilt"
            className="modino-layer-scale-tilt pointer-events-none relative block h-full w-full"
            style={scaleTiltLayerStyle}
          >
            <ModinoOuterRings
              isCharging={sensors.isCharging}
              isHugCharging={isHugCharging}
              showSelfieFlash={showSelfieFlash}
            />
            {/* LAYER 3: Inner Keyframe Animation Layer (Zero inline transform, transition: none for clean 360deg -> 0deg reset) */}
            <span
              key={isBubbleLive && activeLiveMood ? `live-${liveAnimKey}` : 'modino-anim-stable'}
              data-testid="modino-anim-layer"
              data-transform-layer="animation"
              data-anim-class={innerAnimClass || 'idle'}
              data-pose-seq={poseAnimKey}
              onAnimationEnd={handleInnerAnimationEnd}
              className={`modino-layer-anim pointer-events-none block h-full w-full ${innerAnimClass}`}
            >
              <ModinoAvatarSvg
                mood={mood}
                tapRippleKey={tapRippleKey}
                paused={!isActive}
                blushLevel={blushLevel}
                poseOverride={poseOverride}
                eyeOffset={sensors.eyeOffset}
                specialEyes={specialEyes}
                earTwitch={earTwitch}
                soundBounceLevel={sensors.soundBounceLevel}
                isMusicBouncing={sensors.isMusicPlaying && mood === 'idle'}
                isPurring={isPurring}
                isDizzyWobble={isDizzyWobble || isDizzySpinning}
                isBackflipping={isBackflipping}
                isChomping={isChomping}
                isBalloonRide={isBalloonRide}
                hideDefaultBow={hideDefaultBow}
                accessoriesNode={
                  <ModinoSvgAccessories
                    headgear={activeHeadgear}
                    showHeadphones={sensors.isMusicPlaying}
                    broadcastAct={broadcastAct}
                    isBalloonRide={isBalloonRide}
                    isTapliCheer={isTapliCheer}
                  />
                }
              />
            </span>
          </span>
        </button>
      </div>

      {/* Layer 9: Compact Modino Name Label + Collapsible ✨ Mini-Menu + Clean Edge-Tuck Control */}
      <div
        className={`${isPreMidnight ? 'mt-1.5' : '-mt-2'} flex items-center justify-center gap-1.5 self-center transition-opacity duration-200 ${
          hasEntered ? 'pointer-events-auto' : 'pointer-events-none'
        } ${isDragging || isFlinging ? 'opacity-45' : 'opacity-100'}`}
      >
        <span
          data-testid="modino-name-pill"
          className="inline-flex items-center rounded-full border border-[rgba(217,75,125,0.18)] bg-[rgba(255,253,250,0.92)] px-[7px] py-[2px] sm:px-[10px] sm:py-[3px] text-[8.5px] sm:text-[10.5px] leading-[1.1] font-bold tracking-[0.04em] text-[#3A1233]/90 shadow-[0_2px_6px_-2px_rgba(176,62,106,0.16)] select-none"
        >
          Modino
        </span>

        <ModinoMiniMenu
          isOpen={isMiniMenuOpen}
          onToggleOpen={() => {
            setIsPeekABoo(false);
            setIsMiniMenuOpen((prev) => !prev);
          }}
          onClose={() => setIsMiniMenuOpen(false)}
          xp={xp}
          crownUnlocked={crownUnlocked}
          manualCloset={manualCloset}
          isCatchStarsActive={catchStars.length > 0}
          isMicBounceOn={sensors.isMicBounceOn}
          avatarRef={avatarBtnRef}
          onFeedSnack={handleFeedSnack}
          onCycleCloset={handleCycleCloset}
          onStartCatchStars={handleStartCatchStars}
          onTriggerSelfie={handleTriggerSelfie}
          onBalloonRide={handleBalloonRide}
          onToggleMicBounce={() => {
            void sensors.toggleMicBounce();
          }}
          hideBalloonRide={isPreMidnight}
          panelAlign={isPreMidnight ? 'center' : 'left'}
        />

        {!isPreMidnight && (
          <button
            type="button"
            data-testid="modino-tuck-btn"
            onClick={(e) => {
              e.stopPropagation();
              handleTuck();
            }}
            aria-label="Hide Modino to left edge"
            title="Hide Modino"
            className="-ml-1 group flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D94B7D]"
          >
            <span className="flex h-[20px] w-[20px] sm:h-[24px] sm:w-[24px] items-center justify-center rounded-full border border-[rgba(217,75,125,0.22)] bg-[rgba(255,253,250,0.95)] text-[#7A4A63] shadow-xs transition-colors group-hover:border-[#D94B7D] group-hover:text-[#3A1233] group-active:scale-95">
              <X className="h-2.5 w-2.5 sm:h-3 sm:w-3" aria-hidden="true" />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
