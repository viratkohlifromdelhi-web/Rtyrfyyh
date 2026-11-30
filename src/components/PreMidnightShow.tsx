import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Mic, Sparkles, Volume2, X } from 'lucide-react';
import { computeCountdownParts, UNLOCK_TIME_MS } from '../utils/midnightLock';
import {
  EARLY_MODINO_EYEBROW,
  EARLY_MODINO_FLASH_COPY,
  EARLY_MODINO_FLASH_DURATION_MS,
  MODINO_DEBUT_COPY,
  PHASE_0_FADE_OUT_MS,
  PHASE_0_INTRO_VIDEO_SRC,
  PHASE_0_SOUND_PILL_LABEL,
  PHASE_1_START_REMAINING_SEC,
  PHASE_2_START_ELAPSED_SEC,
  PHASE_B_EYEBROW,
  PRE_MIDNIGHT_STORY_BEATS,
  PRE_MIDNIGHT_WINDOW_SEC,
  type PreMidnightPhase,
  type PreMidnightStartSec,
  advanceIntroVideoLoop,
  computePreMidnightState,
  formatIntroCountdownLabel,
  formatPreMidnightPillClock,
  getFinaleSubtitle,
  getPreflightHypeMessage,
} from '../utils/preMidnightShow';
import { ModinoPet, type ModinoExternalCue } from './ModinoPet';
import { haptics } from '../utils/haptics';
import { playUiSfx } from '../utils/uiSoundEngine';
import { soundEngine } from '../utils/soundEngine';
import { unlockKissAudioContext } from './originStory/kissAudioSingleton';

interface PreMidnightShowProps {
  /** Target birthday timestamp in ms (defaults to 03 Dec 2026 00:00:00 IST). */
  targetTimeMs?: number;
  /** Called once midnight hits (00:00:00) after the 450ms champagne-gold bloom. */
  onComplete: () => void;
  /** Owner-only preview mode (?preview_finale=1 or Admin Tapli & Controls launcher). */
  isPreviewMode?: boolean;
  /** Initial simulated remaining seconds when in preview mode (258, 240, 180, 120, or 30). */
  previewStartRemainingSec?: PreMidnightStartSec;
  /** Exits preview mode (never shown to Anamika in live midnight mode). */
  onExitPreview?: () => void;
}

interface FloatingParticle {
  id: number;
  leftPct: number;
  topPct: number;
  sizePx: number;
  delaySec: number;
  durationSec: number;
  driftX: number;
  kind: 'star' | 'dot';
}

interface SparkleBurstItem {
  id: number;
  xPct: number;
  yPct: number;
  dx: number;
  dy: number;
  color: string;
  size: number;
  rot: number;
}

const SPARKLE_BURST_PALETTE = ['#D94B7D', '#E6B85C', '#C63D77', '#A855F7', '#F59EBD', '#F7D77E'];

function playPastelHarpTestChord(): void {
  try {
    soundEngine.unlock();
    unlockKissAudioContext();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime + 0.02;
    // Warm Cmaj9 harp arpeggio (C5, E5, G5, B5, D6, C6)
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1046.5];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.078;
      const dur = idx === notes.length - 1 ? 0.82 : 0.56;

      const oscMain = ctx.createOscillator();
      const oscOver = ctx.createOscillator();
      const gain = ctx.createGain();

      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(freq, start);

      oscOver.type = 'triangle';
      oscOver.frequency.setValueAtTime(freq * 2, start);

      const overGain = ctx.createGain();
      overGain.gain.setValueAtTime(0.14, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.024);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      oscMain.connect(gain);
      oscOver.connect(overGain);
      overGain.connect(gain);
      gain.connect(ctx.destination);

      oscMain.start(start);
      oscOver.start(start);
      oscMain.stop(start + dur + 0.03);
      oscOver.stop(start + dur + 0.03);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // Graceful silent fallback if audio context is unavailable
  }
}

function MorganRoseGoldCrest() {
  return (
    <div
      className="pre-midnight-crest animate-premidnight-crest mx-auto flex items-center justify-center"
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-[0_10px_22px_rgba(198,61,119,0.22)]">
        <defs>
          <linearGradient id="morganCrestRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5D88B" />
            <stop offset="48%" stopColor="#E6B85C" />
            <stop offset="100%" stopColor="#D94B7D" />
          </linearGradient>
          <radialGradient id="morganCrestFill" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#FFFDF9" />
            <stop offset="70%" stopColor="#FFF0F6" />
            <stop offset="100%" stopColor="#FBE1EC" />
          </radialGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r="54"
          fill="url(#morganCrestFill)"
          stroke="url(#morganCrestRing)"
          strokeWidth="2.4"
        />
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          stroke="#E6B85C"
          strokeWidth="1"
          strokeDasharray="2.5 4"
          opacity="0.72"
        />
        <path
          d="M60 11 L62.2 17 L68 19 L62.2 21 L60 27 L57.8 21 L52 19 L57.8 17 Z"
          fill="#E6B85C"
        />
        <text
          x="60"
          y="74"
          textAnchor="middle"
          fill="#8E224F"
          style={{
            fontFamily: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
            fontSize: '44px',
            fontWeight: 600,
            letterSpacing: '0.02em',
          }}
        >
          M
        </text>
        <path
          d="M42 84 Q60 92 78 84"
          fill="none"
          stroke="#D94B7D"
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.72"
        />
      </svg>
    </div>
  );
}

export function PreMidnightShow({
  targetTimeMs = UNLOCK_TIME_MS,
  onComplete,
  isPreviewMode = false,
  previewStartRemainingSec = PRE_MIDNIGHT_WINDOW_SEC,
  onExitPreview,
}: PreMidnightShowProps) {
  const [previewAnchor, setPreviewAnchor] = useState<{
    startRemainingSec: PreMidnightStartSec;
    startedAtMs: number;
  }>(() => ({
    startRemainingSec: previewStartRemainingSec,
    startedAtMs: Date.now(),
  }));

  const [remainingSec, setRemainingSec] = useState<number>(() => {
    if (isPreviewMode) return previewStartRemainingSec;
    return Math.max(0, computeCountdownParts(Date.now(), targetTimeMs).remainingMs / 1000);
  });

  const [isBlooming, setIsBlooming] = useState(false);

  // Phase 0 (11:55:42 -> 11:56:00) 3-loop sequential pre-show intro video state
  const [introPlayCount, setIntroPlayCount] = useState(1);
  const [introVideoDone, setIntroVideoDone] = useState(false);
  const [introFadingOut, setIntroFadingOut] = useState(false);
  const [introMutedFallback, setIntroMutedFallback] = useState(false);
  const introPlayCountRef = useRef(1);
  const introVideoRef = useRef<HTMLVideoElement | null>(null);
  const introFadeTimerRef = useRef<number | null>(null);
  const introExitingRef = useRef(false);

  // Phase 1 (Pre-Flight Check) interactive state
  const [micStatus, setMicStatus] = useState<'idle' | 'requesting' | 'granted' | 'fallback'>('idle');
  const [volumeTested, setVolumeTested] = useState(false);
  const [volumeConfirmed, setVolumeConfirmed] = useState(false);
  const [isEarlyDebutFlashing, setIsEarlyDebutFlashing] = useState(false);
  const [modinoStartedAtElapsedSec, setModinoStartedAtElapsedSec] = useState<number | null>(null);
  const [sparkleChargePct, setSparkleChargePct] = useState(0);
  const [sparkleTapCount, setSparkleTapCount] = useState(0);
  const [sparkleBursts, setSparkleBursts] = useState<SparkleBurstItem[]>([]);
  const sparkleBurstIdRef = useRef(1);

  // Phase 2 (Full Modino 3.0 Debut & Playground) scripted cues + arena ref
  const [modinoDebutCue, setModinoDebutCue] = useState<ModinoExternalCue | null>(null);
  const [modinoInstanceKey, setModinoInstanceKey] = useState(0);
  const modinoCueKeyRef = useRef(1);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const earlyFlashTimerRef = useRef<number | null>(null);
  const remainingSecRef = useRef<number>(remainingSec);
  remainingSecRef.current = remainingSec;

  const completedRef = useRef(false);
  const lastBeatIndexRef = useRef<number>(-1);
  const lastFinaleDigitRef = useRef<number>(-1);
  const lastPhaseRef = useRef<PreMidnightPhase | null>(null);
  const farewellTriggeredRef = useRef(false);
  const earlyUnlockTriggeredRef = useRef(false);

  const resetPhase0State = useCallback((shouldRunIntro: boolean) => {
    if (introFadeTimerRef.current) {
      window.clearTimeout(introFadeTimerRef.current);
      introFadeTimerRef.current = null;
    }
    introExitingRef.current = !shouldRunIntro;
    introPlayCountRef.current = 1;
    setIntroPlayCount(1);
    setIntroVideoDone(!shouldRunIntro);
    setIntroFadingOut(false);
    setIntroMutedFallback(false);
    if (!shouldRunIntro && introVideoRef.current) {
      try {
        introVideoRef.current.pause();
      } catch {
        // silent
      }
    }
  }, []);

  // Reset preview anchor whenever prop changes
  useEffect(() => {
    if (!isPreviewMode) return;
    completedRef.current = false;
    earlyUnlockTriggeredRef.current = false;
    if (earlyFlashTimerRef.current) {
      window.clearTimeout(earlyFlashTimerRef.current);
      earlyFlashTimerRef.current = null;
    }
    resetPhase0State(previewStartRemainingSec > PHASE_1_START_REMAINING_SEC);
    setIsEarlyDebutFlashing(false);
    setModinoStartedAtElapsedSec(null);
    setIsBlooming(false);
    setPreviewAnchor({
      startRemainingSec: previewStartRemainingSec,
      startedAtMs: Date.now(),
    });
    setRemainingSec(previewStartRemainingSec);
  }, [isPreviewMode, previewStartRemainingSec, resetPhase0State]);

  // High-resolution tick loop (120ms) locked to exact remaining wall-clock time
  useEffect(() => {
    const computeNextRemaining = (): number => {
      if (isPreviewMode) {
        const elapsed = (Date.now() - previewAnchor.startedAtMs) / 1000;
        return Math.max(0, previewAnchor.startRemainingSec - elapsed);
      }
      const parts = computeCountdownParts(Date.now(), targetTimeMs);
      return Math.max(0, parts.remainingMs / 1000);
    };

    const tick = () => {
      const next = computeNextRemaining();
      setRemainingSec(next);
      if (next <= 0 && !completedRef.current) {
        completedRef.current = true;
        setIsBlooming(true);
        try {
          haptics.celebrate();
        } catch {
          // silent
        }
        window.setTimeout(() => {
          onComplete();
        }, 450);
      }
    };

    tick();
    const timer = window.setInterval(tick, 120);
    return () => window.clearInterval(timer);
  }, [isPreviewMode, onComplete, previewAnchor, targetTimeMs]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (earlyFlashTimerRef.current) window.clearTimeout(earlyFlashTimerRef.current);
      if (introFadeTimerRef.current) window.clearTimeout(introFadeTimerRef.current);
    };
  }, []);

  const micReady = micStatus === 'granted';
  const allPermissionsReady = micReady && volumeConfirmed;

  // Early Unlock Trigger: if micReady && volumeConfirmed before 11:57:00 (remainingSec > 180),
  // fire soft success haptic + brief 750ms celebratory flash, then launch Phase 2 immediately.
  useEffect(() => {
    if (!allPermissionsReady) return;
    if (earlyUnlockTriggeredRef.current) return;
    if (remainingSecRef.current <= PHASE_1_START_REMAINING_SEC - PHASE_2_START_ELAPSED_SEC) return;

    earlyUnlockTriggeredRef.current = true;
    setIsEarlyDebutFlashing(true);
    try {
      haptics.success();
    } catch {
      // silent
    }
    playUiSfx('wake_chirp');

    if (earlyFlashTimerRef.current) {
      window.clearTimeout(earlyFlashTimerRef.current);
    }
    earlyFlashTimerRef.current = window.setTimeout(() => {
      earlyFlashTimerRef.current = null;
      setIsEarlyDebutFlashing(false);
      const currentRem = Math.max(0, Math.min(PHASE_1_START_REMAINING_SEC, remainingSecRef.current));
      const startElapsed = Math.max(
        0,
        Math.min(PHASE_2_START_ELAPSED_SEC, PHASE_1_START_REMAINING_SEC - currentRem),
      );
      setModinoStartedAtElapsedSec(startElapsed);
    }, EARLY_MODINO_FLASH_DURATION_MS);
  }, [allPermissionsReady]);

  const showState = useMemo(
    () =>
      computePreMidnightState(remainingSec, {
        introVideoCompleted: introVideoDone,
        allPermissionsReady: modinoStartedAtElapsedSec !== null,
        modinoStartedAtElapsedSec,
      }),
    [remainingSec, introVideoDone, modinoStartedAtElapsedSec],
  );

  // Smooth 350ms Phase 0 exit into Phase 1 (Permissions & 80% Volume Check)
  const triggerPhase0FadeOut = useCallback(() => {
    if (introExitingRef.current) return;
    introExitingRef.current = true;
    setIntroFadingOut(true);

    if (introFadeTimerRef.current) {
      window.clearTimeout(introFadeTimerRef.current);
    }
    introFadeTimerRef.current = window.setTimeout(() => {
      introFadeTimerRef.current = null;
      if (introVideoRef.current) {
        try {
          introVideoRef.current.pause();
        } catch {
          // silent
        }
      }
      setIntroVideoDone(true);
      setIntroFadingOut(false);
    }, PHASE_0_FADE_OUT_MS);
  }, []);

  // Begin 350ms fade-out right before 11:56:00 PM IST so Phase 1 arrives seamlessly on the dot
  useEffect(() => {
    if (showState.phase !== 'intro_video') return;
    if (remainingSec <= PHASE_1_START_REMAINING_SEC + PHASE_0_FADE_OUT_MS / 1000) {
      triggerPhase0FadeOut();
    }
  }, [remainingSec, showState.phase, triggerPhase0FadeOut]);

  // Start Phase 0 video cleanly: try unmuted autoplay first; if blocked, fallback to muted + floating pill
  useEffect(() => {
    if (showState.phase !== 'intro_video') {
      if (introVideoRef.current) {
        try {
          introVideoRef.current.pause();
        } catch {
          // silent
        }
      }
      return;
    }

    const video = introVideoRef.current;
    if (!video) return;
    let cancelled = false;

    const startPlayback = async () => {
      try {
        video.playsInline = true;
        video.currentTime = 0;
        video.muted = false;
        video.volume = 1;
        await video.play();
        if (!cancelled) {
          setIntroMutedFallback(false);
        }
      } catch {
        if (cancelled) return;
        try {
          video.muted = true;
          setIntroMutedFallback(true);
          await video.play();
        } catch {
          // If media cannot play (e.g., offline miss before precache), countdown still enters Phase 1 at 11:56:00
        }
      }
    };

    void startPlayback();
    return () => {
      cancelled = true;
    };
  }, [showState.phase, previewAnchor]);

  // Explicit 3-loop sequential handler (1 -> 2 -> 3, never using HTML `loop`)
  const handleIntroVideoEnded = useCallback(() => {
    const video = introVideoRef.current;
    const step = advanceIntroVideoLoop(introPlayCountRef.current);
    if (step.shouldReplay && remainingSecRef.current > PHASE_1_START_REMAINING_SEC) {
      introPlayCountRef.current = step.nextPlayCount;
      setIntroPlayCount(step.nextPlayCount);
      if (video) {
        try {
          video.currentTime = 0;
          void video.play().catch(() => {});
        } catch {
          // silent
        }
      }
      return;
    }
    triggerPhase0FadeOut();
  }, [triggerPhase0FadeOut]);

  // Unmute immediately without restarting video when user taps floating "Tap for Sound 🔊" pill
  const handleUnmuteIntroVideo = useCallback(() => {
    const video = introVideoRef.current;
    soundEngine.unlock();
    unlockKissAudioContext();
    try {
      haptics.tap();
    } catch {
      // silent
    }
    if (video) {
      video.muted = false;
      video.volume = 1;
      if (video.paused) {
        void video.play().catch(() => {});
      }
    }
    setIntroMutedFallback(false);
  }, []);

  // Phase transition cues (subtle haptics + full Modino 3.0 entrance burst)
  useEffect(() => {
    if (lastPhaseRef.current === showState.phase) return;
    const prevPhase = lastPhaseRef.current;
    lastPhaseRef.current = showState.phase;

    if (showState.phase === 'modino_debut') {
      farewellTriggeredRef.current = false;
      setModinoInstanceKey((k) => k + 1);
      modinoCueKeyRef.current += 1;
      setModinoDebutCue({
        key: modinoCueKeyRef.current,
        mood: 'jump',
        pose: 'twirl',
        blush: 'blush',
        text: 'Tada! I am Modino! Tap, feed, or drag me ✨',
        particleTheme: 'gold',
        durationMs: 1350,
        playSfx: prevPhase !== null ? 'wake_chirp' : undefined,
      });

      if (prevPhase !== null) {
        try {
          haptics.success();
        } catch {
          // silent
        }
      }
    }
  }, [showState.phase]);

  // Phase 2 Farewell trigger at 11:57:55 (final 5s before 11:58)
  useEffect(() => {
    if (showState.phase !== 'modino_debut' || showState.modinoSubStage !== 'farewell') return;
    if (farewellTriggeredRef.current) return;
    farewellTriggeredRef.current = true;
    modinoCueKeyRef.current += 1;
    setModinoDebutCue({
      key: modinoCueKeyRef.current,
      mood: 'greeting',
      pose: 'cheer_wave',
      blush: 'blush',
      text: MODINO_DEBUT_COPY.farewellBubble,
      particleTheme: 'warm',
      holdPose: true,
    });
    try {
      haptics.light();
    } catch {
      // silent
    }
  }, [showState.phase, showState.modinoSubStage]);

  // Tactile haptic feedback on Phase 3 beat changes & Phase 4 countdown ticks
  useEffect(() => {
    if (showState.phase === 'story' && showState.beatIndex >= 0) {
      if (lastBeatIndexRef.current !== -1 && lastBeatIndexRef.current !== showState.beatIndex) {
        try {
          haptics.light();
        } catch {
          // silent
        }
      }
      lastBeatIndexRef.current = showState.beatIndex;
    } else if (showState.phase === 'finale30') {
      const digit = showState.displayCountdownDigit;
      if (lastFinaleDigitRef.current !== digit && digit > 0) {
        lastFinaleDigitRef.current = digit;
        try {
          if (digit <= 5) {
            haptics.medium();
          } else if (digit <= 10) {
            haptics.light();
          } else if (digit === 30 || digit === 20) {
            haptics.light();
          }
        } catch {
          // silent
        }
      }
    }
  }, [showState.phase, showState.beatIndex, showState.displayCountdownDigit]);

  // Deterministic ambient floating particles
  const particles = useMemo<FloatingParticle[]>(() => {
    const list: FloatingParticle[] = [];
    for (let i = 0; i < 18; i += 1) {
      const seed = (i * 41 + 17) % 100;
      list.push({
        id: i,
        leftPct: (seed * 0.94 + 3) % 94,
        topPct: ((i * 29 + 11) % 86) + 6,
        sizePx: i % 3 === 0 ? 11 : i % 2 === 0 ? 7 : 5,
        delaySec: Number(((i * 0.43) % 4.5).toFixed(2)),
        durationSec: Number((5.2 + (i % 5) * 1.1).toFixed(2)),
        driftX: (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 5),
        kind: i % 3 === 0 ? 'star' : 'dot',
      });
    }
    return list;
  }, []);

  // Phase 1 handlers
  const handleEnableMic = useCallback(async () => {
    if (micStatus === 'requesting' || micStatus === 'granted') return;
    setMicStatus('requesting');
    soundEngine.unlock();
    unlockKissAudioContext();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setMicStatus('fallback');
      try {
        haptics.light();
      } catch {
        // silent
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Immediately release mic tracks after confirming permission so no recording indicator stays active
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // silent
        }
      });
      setMicStatus('granted');
      playUiSfx('awww_chime');
      try {
        haptics.success();
      } catch {
        // silent
      }
    } catch {
      setMicStatus('fallback');
      try {
        haptics.light();
      } catch {
        // silent
      }
    }
  }, [micStatus]);

  const handleTestVolumeSound = useCallback(() => {
    setVolumeTested(true);
    playPastelHarpTestChord();
    try {
      haptics.light();
    } catch {
      // silent
    }
  }, []);

  const handleToggleVolumeConfirmed = useCallback(() => {
    setVolumeConfirmed((prev) => {
      const next = !prev;
      try {
        if (next) haptics.medium();
        else haptics.light();
      } catch {
        // silent
      }
      return next;
    });
  }, []);

  const handleSparkleChargeTap = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
    const yPct = Math.max(12, Math.min(88, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));

    setSparkleTapCount((c) => c + 1);
    setSparkleChargePct((prev) => Math.min(100, prev + 8));

    try {
      haptics.light();
    } catch {
      // silent
    }

    const created: SparkleBurstItem[] = [];
    const count = 6;
    for (let i = 0; i < count; i += 1) {
      sparkleBurstIdRef.current += 1;
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 26 + Math.random() * 26;
      created.push({
        id: sparkleBurstIdRef.current,
        xPct,
        yPct,
        dx: Math.round(Math.cos(angle) * dist),
        dy: Math.round(Math.sin(angle) * dist - 14),
        color: SPARKLE_BURST_PALETTE[i % SPARKLE_BURST_PALETTE.length],
        size: 8 + (i % 3) * 3,
        rot: Math.round((Math.random() - 0.5) * 70),
      });
    }

    setSparkleBursts((prev) => [...prev.slice(-18), ...created]);
    const createdIds = new Set(created.map((item) => item.id));
    window.setTimeout(() => {
      setSparkleBursts((prev) => prev.filter((item) => !createdIds.has(item.id)));
    }, 760);
  }, []);


  // Owner preview jump helper
  const handlePreviewJump = useCallback(
    (targetStartSec: PreMidnightStartSec) => {
      completedRef.current = false;
      earlyUnlockTriggeredRef.current = false;
      if (earlyFlashTimerRef.current) {
        window.clearTimeout(earlyFlashTimerRef.current);
        earlyFlashTimerRef.current = null;
      }
      resetPhase0State(targetStartSec > PHASE_1_START_REMAINING_SEC);
      setIsEarlyDebutFlashing(false);
      setModinoStartedAtElapsedSec(null);
      if (targetStartSec >= PHASE_1_START_REMAINING_SEC) {
        setMicStatus('idle');
        setVolumeTested(false);
        setVolumeConfirmed(false);
      }
      setIsBlooming(false);
      lastBeatIndexRef.current = -1;
      lastFinaleDigitRef.current = -1;
      lastPhaseRef.current = null;
      farewellTriggeredRef.current = false;
      setPreviewAnchor({
        startRemainingSec: targetStartSec,
        startedAtMs: Date.now(),
      });
      setRemainingSec(targetStartSec);
      try {
        haptics.light();
      } catch {
        // silent
      }
    },
    [resetPhase0State],
  );

  const isPhase0 = showState.phase === 'intro_video';
  const isPhase4 = showState.phase === 'finale30' || showState.phase === 'unlocked';
  const isPhase2 = showState.phase === 'modino_debut';
  const isEarlyModinoDebut =
    modinoStartedAtElapsedSec !== null && modinoStartedAtElapsedSec < PHASE_2_START_ELAPSED_SEC;
  const finaleDigit = showState.displayCountdownDigit;
  const finaleSubtitle = getFinaleSubtitle(finaleDigit);
  const pillClock = formatPreMidnightPillClock(remainingSec);
  const introCountdownLabel = formatIntroCountdownLabel(showState.introRemainingSec);
  const preflightHype = getPreflightHypeMessage(sparkleChargePct, sparkleTapCount);
  const checklistReady = (micStatus === 'granted' || micStatus === 'fallback') && volumeConfirmed;

  return (
    <div
      data-testid="pre-midnight-show"
      data-phase={showState.phase}
      data-preview={isPreviewMode ? 'true' : 'false'}
      className={`pre-midnight-shell fixed inset-0 z-[10005] flex h-[100dvh] w-full items-center justify-center overflow-hidden overscroll-none select-none transition-colors duration-700 ${
        isPhase0
          ? 'bg-[#261020]'
          : isPhase4
            ? 'pre-midnight-phase-b'
            : isPhase2
              ? 'pre-midnight-phase-modino'
              : 'pre-midnight-phase-a'
      }`}
    >
      {/* Top 3px rose-gold progress bar (0% -> 100% across the full show) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[3px] bg-black/5"
      >
        <div
          data-testid="pre-midnight-progress-bar"
          className="h-full transition-[width] duration-200 ease-linear"
          style={{
            width: `${showState.progressPct}%`,
            background: isPhase4 || isPhase0
              ? 'linear-gradient(90deg, #F5D88B 0%, #E6B85C 50%, #F472B6 100%)'
              : 'linear-gradient(90deg, #D94B7D 0%, #E6B85C 60%, #F5D88B 100%)',
            boxShadow: isPhase4 || isPhase0
              ? '0 0 12px rgba(245, 216, 139, 0.75)'
              : '0 0 10px rgba(217, 75, 125, 0.4)',
          }}
        />
      </div>

      {/* Live top-right countdown pill (Phases 1, 2, and 3) */}
      {!isPhase0 && !isPhase4 && (
        <div
          data-testid="pre-midnight-countdown-pill"
          className="fixed right-3 top-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-[#E6B85C]/70 bg-[#FFFDF9]/92 px-3 py-1.5 text-[11.5px] font-bold tabular-nums text-[#7A2D4F] shadow-[0_8px_22px_-10px_rgba(122,45,79,0.28)] backdrop-blur-md sm:right-5 sm:top-4 sm:px-3.5 sm:text-[12.5px]"
        >
          <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#D94B7D]" />
          <span>{pillClock} until 12:00 AM ✨</span>
        </div>
      )}

      {/* Ambient GPU-only floating sparkles & stardust */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute left-1/2 top-1/2 h-[min(78vw,620px)] w-[min(78vw,620px)] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-all duration-700"
          style={{
            background: isPhase4
              ? showState.isFinalFiveSeconds
                ? 'radial-gradient(circle, rgba(245, 216, 139, 0.28) 0%, rgba(217, 75, 125, 0.16) 45%, transparent 72%)'
                : 'radial-gradient(circle, rgba(230, 184, 92, 0.2) 0%, rgba(217, 75, 125, 0.12) 48%, transparent 72%)'
              : isPhase2
                ? 'radial-gradient(circle, rgba(245, 216, 139, 0.34) 0%, rgba(244, 184, 212, 0.2) 52%, transparent 74%)'
                : 'radial-gradient(circle, rgba(230, 184, 92, 0.18) 0%, rgba(244, 184, 212, 0.22) 50%, transparent 74%)',
          }}
        />

        {/* Phase 2 soft champagne-gold top spotlight beam */}
        {isPhase2 && (
          <div
            className="pre-midnight-spotlight pointer-events-none absolute left-1/2 top-0 h-[84%] w-[min(86vw,540px)] -translate-x-1/2"
            style={{
              background:
                'conic-gradient(from 180deg at 50% 0%, transparent 152deg, rgba(245, 216, 139, 0.34) 172deg, rgba(255, 248, 224, 0.5) 180deg, rgba(245, 216, 139, 0.34) 188deg, transparent 208deg)',
              filter: 'blur(14px)',
            }}
          />
        )}

        {particles.map((p) => (
          <span
            key={p.id}
            className="animate-premidnight-float absolute"
            style={{
              left: `${p.leftPct}%`,
              top: `${p.topPct}%`,
              width: `${p.sizePx}px`,
              height: `${p.sizePx}px`,
              animationDelay: `${p.delaySec}s`,
              animationDuration: `${p.durationSec}s`,
              ['--pm-drift-x' as string]: `${p.driftX}px`,
            }}
          >
            {p.kind === 'star' ? (
              <svg viewBox="0 0 16 16" className="h-full w-full">
                <path
                  d="M8 0 L9.7 6.3 L16 8 L9.7 9.7 L8 16 L6.3 9.7 L0 8 L6.3 6.3 Z"
                  fill={isPhase4 ? '#F5D88B' : '#E6B85C'}
                  opacity={isPhase4 ? 0.78 : 0.62}
                />
              </svg>
            ) : (
              <span
                className="block h-full w-full rounded-full"
                style={{
                  backgroundColor: isPhase4 ? '#F5D88B' : '#E88EB4',
                  opacity: isPhase4 ? 0.48 : 0.35,
                }}
              />
            )}
          </span>
        ))}
      </div>

      {/* =====================================================================
          PHASE 0 (11:55:42 -> 11:56:00): 3-Loop Sequential Pre-Show Video Intro
          ===================================================================== */}
      {isPhase0 && (
        <main
          data-testid="pre-midnight-phase-intro"
          data-play-count={introPlayCount}
          data-fading={introFadingOut ? 'true' : 'false'}
          className={`relative z-20 flex h-full w-full flex-col items-center justify-center px-3 pt-14 transition-opacity duration-[350ms] ease-out sm:px-5 sm:pt-16 ${
            isPreviewMode ? 'pb-16' : 'pb-6'
          } ${introFadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(92, 34, 68, 0.65) 0%, rgba(44, 18, 37, 0.94) 58%, rgba(28, 11, 24, 0.98) 100%)',
          }}
        >
          {/* Subtle top countdown pill toward 11:56 */}
          <div
            data-testid="pre-midnight-intro-pill"
            className="fixed left-1/2 top-3 z-30 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-[#F5D88B]/55 bg-[#FFFDF9]/90 px-3.5 py-1.5 text-[11.5px] font-bold tabular-nums text-[#7A2D4F] shadow-[0_10px_26px_-10px_rgba(0,0,0,0.45)] backdrop-blur-md sm:top-4 sm:text-[12.5px]"
          >
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#D94B7D]" />
            <span>{introCountdownLabel}</span>
          </div>

          {/* Zero-crop 720x1280 (9:16) portrait theatre frame inside 100dvh */}
          <div
            data-testid="pre-midnight-intro-frame"
            className="relative flex aspect-[9/16] max-h-full max-w-[92vw] items-center justify-center overflow-hidden rounded-[24px] border border-[#F5D88B]/45 bg-[#190914] shadow-[0_28px_72px_-16px_rgba(0,0,0,0.68),0_0_42px_rgba(230,184,92,0.18)]"
            style={{
              height: 'min(82dvh, calc(92vw * 16 / 9))',
            }}
          >
            <video
              ref={introVideoRef}
              data-testid="pre-midnight-intro-video"
              data-play-count={introPlayCount}
              src={PHASE_0_INTRO_VIDEO_SRC}
              playsInline
              preload="auto"
              onEnded={handleIntroVideoEnded}
              className="h-full w-full object-contain"
            />

            {/* Floating pastel unmute pill if mobile browser blocked unmuted autoplay */}
            {introMutedFallback && (
              <button
                type="button"
                data-testid="pre-midnight-intro-unmute-btn"
                onClick={handleUnmuteIntroVideo}
                className="absolute bottom-4 left-1/2 z-30 -translate-x-1/2 inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#F5D88B]/80 bg-gradient-to-r from-[#FFF8FB] to-[#FCE4EE] px-4 py-2 text-[12.5px] font-bold text-[#7A2D4F] shadow-[0_14px_32px_-8px_rgba(0,0,0,0.52)] backdrop-blur-md transition-transform hover:brightness-105 active:scale-95 sm:bottom-5 sm:px-5 sm:py-2.5 sm:text-[13.5px]"
              >
                <span>{PHASE_0_SOUND_PILL_LABEL}</span>
              </button>
            )}
          </div>
        </main>
      )}

      {/* =====================================================================
          PHASE 1 (11:56:00 -> 11:57:00): Midnight Pre Flight Check & Sparkle Charge
          ===================================================================== */}
      {showState.phase === 'preflight' && (
        <main
          data-testid="pre-midnight-phase-preflight"
          className={`relative z-10 flex h-full w-full items-center justify-center px-4 pt-14 sm:px-6 sm:pt-16 ${
            isPreviewMode ? 'pb-16' : 'pb-6'
          }`}
        >
          <section className="pre-midnight-preflight-card relative flex max-h-[calc(100dvh-116px)] w-full max-w-[720px] flex-col justify-between overflow-y-auto rounded-[26px] border border-[#E6B85C]/75 bg-[#FFFDF9]/93 px-6 py-7 text-center shadow-[0_28px_72px_-28px_rgba(122,45,79,0.28)] backdrop-blur-md min-[720px]:px-10 min-[720px]:py-10 [.redmi-pad-2-pro_&]:px-10 [.redmi-pad-2-pro_&]:py-10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[8px] rounded-[20px] border border-[#E6B85C]/30"
            />

            {/* Header */}
            <header className="relative z-10">
              <p className="pre-midnight-eyebrow font-bold uppercase tracking-[0.22em] text-[#B87D28]">
                11:56 PM · PRE FLIGHT CHECK
              </p>
              <h1 className="pre-midnight-preflight-title font-display mt-1.5 text-[24px] leading-tight font-semibold tracking-tight text-[#3A1233] min-[720px]:text-[32px]">
                Midnight Pre Flight Check ✨
              </h1>
              <p className="pre-midnight-preflight-sub mx-auto mt-2 max-w-[52ch] text-[13.5px] leading-relaxed text-[#6B3A56] min-[720px]:text-[15.5px]">
                Quick 60 second warm up before your birthday surprises begin at twelve!
              </p>
            </header>

            {/* 2 Interactive Setup Cards */}
            <div className="pre-midnight-preflight-grid relative z-10 mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
              {/* Card 1: Microphone & Sound */}
              <div
                data-testid="preflight-mic-card"
                className="flex flex-col justify-between rounded-2xl border border-[#F1D5E2] bg-gradient-to-b from-[#FFFDFB] to-[#FFF4F8] p-3 text-left shadow-xs sm:p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[#4A173B] sm:text-[15px]">
                      <Mic className="h-4 w-4 text-[#D94B7D]" aria-hidden="true" />
                      Allow Mic &amp; Sound 🎙️
                    </span>
                    <span className="rounded-full bg-[#FCE7F1] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#A93264]">
                      Step 1
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-snug text-[#6E3E5A] sm:text-[13px]">
                    You will need your microphone later to blow out your birthday cake and send voice notes!
                  </p>
                </div>

                <div className="mt-2.5">
                  {micStatus === 'granted' ? (
                    <div
                      data-testid="preflight-mic-ready"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#8AD1A8] bg-[#ECFDF3] px-3.5 py-2 text-[12.5px] font-bold text-[#1A6B41] shadow-[0_0_16px_rgba(64,185,118,0.22)] sm:text-[13.5px]"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Microphone Ready ✓</span>
                    </div>
                  ) : micStatus === 'fallback' ? (
                    <div
                      data-testid="preflight-mic-fallback"
                      className="rounded-xl border border-[#E6B85C]/55 bg-[#FFF9EB] px-3 py-2 text-center text-[11.5px] font-semibold text-[#8A5620] sm:text-[12.5px]"
                    >
                      No worries! You can still tap to blow the cake later ✨
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid="preflight-mic-btn"
                      disabled={micStatus === 'requesting'}
                      onClick={() => void handleEnableMic()}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#D94B7D] to-[#C63D77] px-4 py-2 text-[12.5px] font-bold text-white shadow-[0_8px_20px_-8px_rgba(198,61,119,0.6)] transition-transform hover:brightness-105 active:scale-97 disabled:opacity-65 sm:text-[13.5px]"
                    >
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{micStatus === 'requesting' ? 'Checking Mic...' : 'Enable Microphone 🎙️'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Card 2: Set Volume to 80% */}
              <div
                data-testid="preflight-volume-card"
                className="flex flex-col justify-between rounded-2xl border border-[#EED9AE] bg-gradient-to-b from-[#FFFDF9] to-[#FFF7EA] p-3 text-left shadow-xs sm:p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[#4A173B] sm:text-[15px]">
                      <Volume2 className="h-4 w-4 text-[#C58724]" aria-hidden="true" />
                      Set Volume to 80% 🔊
                    </span>
                    <span className="rounded-full bg-[#FEF2D6] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9A6315]">
                      Step 2
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-snug text-[#6E3E5A] sm:text-[13px]">
                    Turn your device volume up to <strong className="font-bold text-[#3A1233]">80%</strong> so every song, whisper, and surprise sounds magical!
                  </p>
                </div>

                <div className="mt-2.5 flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    data-testid="preflight-test-sound-btn"
                    onClick={handleTestVolumeSound}
                    className="inline-flex flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-[#E6B85C] bg-white px-2 py-2 text-[11px] font-bold text-[#8E5B1E] transition-colors hover:bg-[#FFF9EB] active:scale-97 lg:px-3 lg:text-[12.5px]"
                  >
                    <span>{volumeTested ? 'Play Again ✨' : 'Test 80% Sound ✨'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="preflight-volume-confirm-btn"
                    onClick={handleToggleVolumeConfirmed}
                    className={`inline-flex flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-2 py-2 text-[11px] font-bold transition-all active:scale-97 lg:px-3 lg:text-[12.5px] ${
                      volumeConfirmed
                        ? 'border border-[#8AD1A8] bg-[#ECFDF3] text-[#1A6B41] shadow-[0_0_16px_rgba(64,185,118,0.2)]'
                        : 'bg-gradient-to-r from-[#E6B85C] to-[#D99B38] text-[#3A1233] shadow-xs hover:brightness-105'
                    }`}
                  >
                    <span>Volume is at 80% ✓</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive Pre-Midnight Sparkle Charge Mini-Game */}
            <div
              data-testid="preflight-sparkle-charge"
              onPointerDown={handleSparkleChargeTap}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSparkleTapCount((c) => c + 1);
                  setSparkleChargePct((prev) => Math.min(100, prev + 8));
                }
              }}
              aria-label="Tap to charge midnight birthday magic"
              className={`relative z-10 mt-4 cursor-pointer overflow-hidden rounded-2xl border px-4 py-3 text-center transition-all active:scale-[0.99] sm:py-3.5 ${
                checklistReady
                  ? 'border-[#E6B85C] bg-gradient-to-r from-[#FFF5FA] via-[#FFFBF0] to-[#F9F0FF] shadow-[0_0_24px_rgba(230,184,92,0.28)]'
                  : 'border-[#EBCDE0] bg-gradient-to-r from-[#FFF7FB] via-[#FFFDF8] to-[#FAF3FF]'
              }`}
            >
              {/* Floating sparkle burst particles */}
              {sparkleBursts.map((b) => (
                <span
                  key={b.id}
                  aria-hidden="true"
                  className="animate-preflight-sparkle-burst pointer-events-none absolute font-bold"
                  style={{
                    left: `${b.xPct}%`,
                    top: `${b.yPct}%`,
                    color: b.color,
                    fontSize: `${b.size}px`,
                    ['--sb-dx' as string]: `${b.dx}px`,
                    ['--sb-dy' as string]: `${b.dy}px`,
                    ['--sb-rot' as string]: `${b.rot}deg`,
                  }}
                >
                  ✦
                </span>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.14em] text-[#A93264] sm:text-[13px]">
                  <Sparkles className="h-3.5 w-3.5 text-[#D94B7D]" aria-hidden="true" />
                  Sparkle Charge
                </span>
                <span
                  data-testid="preflight-charge-counter"
                  className="rounded-full bg-white/90 px-3 py-0.5 text-[12px] font-bold tabular-nums text-[#7A2D4F] shadow-2xs sm:text-[13px]"
                >
                  Magic Charged: {sparkleChargePct}% ✨
                </span>
              </div>

              {/* Slim charge meter */}
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#F3DCE7]">
                <div
                  className="h-full rounded-full transition-[width] duration-200"
                  style={{
                    width: `${Math.max(4, sparkleChargePct)}%`,
                    background: 'linear-gradient(90deg, #E6B85C 0%, #D94B7D 55%, #A855F7 100%)',
                  }}
                />
              </div>

              <p className="mt-1.5 text-[12px] font-semibold text-[#5E2B4C] sm:text-[13px]">
                {sparkleTapCount === 0
                  ? 'Tap anywhere here to charge the midnight magic while we wait for 11:57!'
                  : preflightHype}
              </p>
            </div>
          </section>
        </main>
      )}

      {/* =====================================================================
          PHASE 2 (11:57:00 -> 11:58:00): Cinematic Modino Debut & Playground
          ===================================================================== */}
      {showState.phase === 'modino_debut' && (
        <main
          data-testid="pre-midnight-phase-modino"
          data-substage={showState.modinoSubStage ?? 'playground'}
          className={`relative z-10 flex h-full w-full items-center justify-center px-4 pt-14 sm:px-6 sm:pt-16 ${
            isPreviewMode ? 'pb-16' : 'pb-6'
          }`}
        >
          <section className="pre-midnight-modino-card relative flex max-h-[calc(100dvh-116px)] min-h-[420px] w-full max-w-[440px] flex-col items-center justify-between rounded-[26px] border border-[#E6B85C]/80 bg-[#FFFDF9]/92 px-6 py-7 text-center shadow-[0_28px_72px_-28px_rgba(122,45,79,0.28)] backdrop-blur-md min-[720px]:h-[min(640px,calc(100dvh-124px))] min-[720px]:min-h-[480px] min-[720px]:max-w-[640px] min-[720px]:px-10 min-[720px]:py-10 [.redmi-pad-2-pro_&]:min-h-[480px] [.redmi-pad-2-pro_&]:max-w-[640px] [.redmi-pad-2-pro_&]:px-10 [.redmi-pad-2-pro_&]:py-10">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[8px] rounded-[20px] border border-[#E6B85C]/30"
            />

            {/* Header */}
            <header className="relative z-10">
              <p className="pre-midnight-eyebrow font-bold uppercase tracking-[0.22em] text-[#B87D28]">
                {isEarlyModinoDebut ? EARLY_MODINO_EYEBROW : MODINO_DEBUT_COPY.eyebrow}
              </p>
              <h1 className="pre-midnight-modino-title font-display mt-1.5 text-[25px] leading-tight font-semibold tracking-tight text-[#3A1233] min-[720px]:text-[34px]">
                Say Hello to <span className="whitespace-nowrap">Modino 🐰✨</span>
              </h1>
              <p className="pre-midnight-modino-sub mx-auto mt-2 max-w-[46ch] text-[13.5px] leading-relaxed text-[#5C2E4A] min-[720px]:text-[15.5px]">
                {MODINO_DEBUT_COPY.introLine}
              </p>
            </header>

            {/* Live Interactive Full Modino 3.0 Spotlight Arena */}
            <div
              ref={arenaRef}
              data-testid="pre-midnight-modino-arena"
              className="pre-midnight-modino-arena relative z-10 mt-3 flex min-h-[210px] w-full flex-1 flex-col items-center justify-center overflow-visible pt-12 pb-3 min-[720px]:mt-0 min-[720px]:min-h-[250px] min-[720px]:pt-10"
            >
              {/* Soft spotlight halo under Modino */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute h-36 w-56 rounded-full opacity-75 blur-2xl"
                style={{
                  background:
                    'radial-gradient(circle, rgba(245, 216, 139, 0.52) 0%, rgba(245, 158, 189, 0.22) 60%, transparent 78%)',
                }}
              />

              {/* Full Main-Page ModinoPet 3.0 (all gestures, snacks, closet, catch stars, selfie, XP) */}
              <ModinoPet
                key={modinoInstanceKey}
                variant="pre_midnight"
                isSiteRevealed={true}
                isCurtainComplete={true}
                isBlockedByOverlay={false}
                arenaRef={arenaRef}
                externalCue={modinoDebutCue}
              />

              {/* Soft stage shadow beneath Modino */}
              <div
                aria-hidden="true"
                className="mt-1.5 h-3 w-24 rounded-full bg-[#B64C7D]/15 blur-[3px]"
              />
            </div>

            {/* Compact bottom prompt strip */}
            <footer className="relative z-10 mt-1">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-[#E6B85C]/55 bg-[#FFF8EB]/95 px-4 py-1.5 text-[12px] font-bold text-[#8E5B1E] shadow-2xs sm:text-[13px]">
                {MODINO_DEBUT_COPY.promptStrip}
              </p>
            </footer>
          </section>
        </main>
      )}

      {/* =====================================================================
          PHASE 3 (11:58:00 -> 11:59:30): Classic 6-Beat Morgan Introduction Story
          (100% preserved intact)
          ===================================================================== */}
      {showState.phase === 'story' && showState.beat && (
        <main
          data-testid="pre-midnight-phase-a"
          className={`relative z-10 flex w-full items-center justify-center px-4 pt-14 sm:px-6 sm:pt-16 ${
            isPreviewMode ? 'pb-16' : 'pb-6'
          }`}
        >
          <article
            key={showState.beat.id}
            data-testid={`pre-midnight-beat-${showState.beatIndex}`}
            className="pre-midnight-card relative z-10 flex flex-col items-center justify-center rounded-[26px] border border-[#E6B85C]/75 bg-[#FFFDF9]/92 !px-6 !py-7 text-center shadow-[0_28px_72px_-28px_rgba(122,45,79,0.28)] backdrop-blur-md min-[720px]:!px-10 min-[720px]:!py-10 [.redmi-pad-2-pro_&]:!px-10 [.redmi-pad-2-pro_&]:!py-10"
          >
            {/* Inner rose-gold double frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[8px] rounded-[20px] border border-[#E6B85C]/30"
            />

            {/* Corner rose-gold star flourishes */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-5 top-5 text-[13px] text-[#E6B85C]/75"
            >
              ✦
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-5 top-5 text-[13px] text-[#E6B85C]/75"
            >
              ✦
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 left-5 text-[13px] text-[#E6B85C]/75"
            >
              ✦
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 right-5 text-[13px] text-[#E6B85C]/75"
            >
              ✦
            </span>

            <div className="animate-premidnight-beat relative z-10 flex w-full flex-col items-center">
              {showState.beat.accent === 'crest' ? (
                <MorganRoseGoldCrest />
              ) : (
                <div
                  aria-hidden="true"
                  className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#E6B85C]/65 bg-gradient-to-br from-[#FFFDF9] to-[#FCE4EE] text-[22px] shadow-xs"
                >
                  {showState.beat.accent === 'heart'
                    ? '💖'
                    : showState.beat.accent === 'star'
                      ? '🌟'
                      : '✨'}
                </div>
              )}

              <p
                className={`pre-midnight-eyebrow font-bold uppercase tracking-[0.22em] text-[#B87D28] ${
                  showState.beat.accent === 'crest' ? 'mt-4' : 'mt-1'
                }`}
              >
                {showState.beat.eyebrow}
              </p>

              <h1 className="pre-midnight-headline font-display mt-2.5 text-balance font-semibold tracking-tight text-[#3A1233]">
                {showState.beat.headline}
              </h1>

              {/* Delicate gold divider */}
              <div
                aria-hidden="true"
                className="my-4 flex items-center justify-center gap-2.5 opacity-80"
              >
                <span className="h-[1px] w-10 bg-gradient-to-r from-transparent to-[#E6B85C]" />
                <span className="text-[11px] text-[#D94B7D]">✦</span>
                <span className="h-[1px] w-10 bg-gradient-to-l from-transparent to-[#E6B85C]" />
              </div>

              <p className="pre-midnight-body mx-auto max-w-[46ch] font-normal text-[#5C2E4A]">
                {showState.beat.body}
              </p>

              {/* Subtle 6-beat chapter indicator dots */}
              <div
                aria-hidden="true"
                className="mt-6 flex items-center justify-center gap-2"
              >
                {PRE_MIDNIGHT_STORY_BEATS.map((b, idx) => (
                  <span
                    key={b.id}
                    className={`h-1.5 rounded-full transition-all duration-500 ${
                      idx === showState.beatIndex
                        ? 'w-7 bg-gradient-to-r from-[#D94B7D] to-[#E6B85C]'
                        : idx < showState.beatIndex
                          ? 'w-2 bg-[#E6B85C]/80'
                          : 'w-1.5 bg-[#E9C9D8]'
                    }`}
                  />
                ))}
              </div>
            </div>
          </article>
        </main>
      )}

      {/* =====================================================================
          PHASE 4 (11:59:30 -> 12:00:00): Heroic 30-Second Countdown Finale
          (100% preserved intact)
          ===================================================================== */}
      {isPhase4 && (
        <main
          data-testid="pre-midnight-phase-b"
          className="relative z-10 flex w-full max-w-[880px] flex-col items-center justify-center px-5 text-center"
        >
          <p className="pre-midnight-eyebrow font-bold uppercase tracking-[0.28em] text-[#F5D88B]/90">
            {PHASE_B_EYEBROW}
          </p>

          {/* Expanding champagne-gold radial halo on final 10 seconds */}
          <div className="relative my-3 flex items-center justify-center sm:my-4">
            {showState.isFinalTenSeconds && (
              <div
                key={`halo-${finaleDigit}`}
                aria-hidden="true"
                className="animate-premidnight-halo pointer-events-none absolute h-[240px] w-[240px] rounded-full border-2 border-[#F5D88B]/65 sm:h-[310px] sm:w-[310px]"
                style={{
                  boxShadow: showState.isFinalFiveSeconds
                    ? '0 0 42px rgba(245, 216, 139, 0.55), inset 0 0 28px rgba(217, 75, 125, 0.35)'
                    : '0 0 28px rgba(245, 216, 139, 0.35)',
                }}
              />
            )}

            {/* Golden circular orbit ring */}
            <svg
              aria-hidden="true"
              viewBox="0 0 260 260"
              className="pointer-events-none absolute h-[min(62vw,290px)] w-[min(62vw,290px)] opacity-55 sm:h-[320px] sm:w-[320px]"
            >
              <circle
                cx="130"
                cy="130"
                r="118"
                fill="none"
                stroke="#F5D88B"
                strokeWidth="1.2"
                strokeDasharray="3 7"
                opacity="0.65"
              />
              <circle
                cx="130"
                cy="130"
                r="104"
                fill="none"
                stroke="#F472B6"
                strokeWidth="1"
                opacity="0.4"
              />
            </svg>

            {/* Giant Heroic Countdown Numeral */}
            <div className="relative flex min-h-[150px] min-w-[180px] items-center justify-center sm:min-h-[210px] sm:min-w-[240px]">
              <span
                key={`digit-${finaleDigit}`}
                data-testid="pre-midnight-finale-digit"
                className="pre-midnight-finale-digit animate-premidnight-digit-pop font-display block font-semibold leading-none tabular-nums"
                style={{
                  background:
                    'linear-gradient(180deg, #FFFDF7 0%, #F8E2A3 48%, #E6B85C 84%, #E88EB4 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  filter: showState.isFinalFiveSeconds
                    ? 'drop-shadow(0 0 36px rgba(245, 216, 139, 0.65))'
                    : 'drop-shadow(0 0 22px rgba(245, 216, 139, 0.42))',
                }}
              >
                {finaleDigit}
              </span>
            </div>
          </div>

          <div className="mt-2 min-h-[54px] max-w-[46ch] sm:mt-3">
            <p
              key={finaleSubtitle}
              data-testid="pre-midnight-finale-subtitle"
              className="pre-midnight-finale-sub animate-premidnight-beat font-display italic text-[#FFEBF3]"
            >
              {finaleSubtitle}
            </p>
          </div>
        </main>
      )}

      {/* Owner-only centered bottom preview control strip (NEVER rendered in live midnight mode) */}
      {isPreviewMode && (
        <div
          data-testid="pre-midnight-owner-controls"
          className="fixed bottom-3 left-1/2 z-40 flex max-w-[calc(100vw-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-full border border-white/25 bg-[#2A0E22]/86 px-2.5 py-1.5 text-[11px] font-semibold text-[#FFEBF3] shadow-lg backdrop-blur-md sm:bottom-4 sm:gap-1.5 sm:px-3"
        >
          <button
            type="button"
            data-testid="pre-midnight-jump-1155"
            onClick={() => handlePreviewJump(258)}
            className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
              isPhase0
                ? 'bg-[#E6B85C] font-bold text-[#2D0F24]'
                : 'bg-white/10 text-[#FFF4F8] hover:bg-white/20'
            }`}
          >
            11:55
          </button>
          <button
            type="button"
            data-testid="pre-midnight-jump-1156"
            onClick={() => handlePreviewJump(240)}
            className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
              showState.phase === 'preflight'
                ? 'bg-[#E6B85C] font-bold text-[#2D0F24]'
                : 'bg-white/10 text-[#FFF4F8] hover:bg-white/20'
            }`}
          >
            11:56
          </button>
          <button
            type="button"
            data-testid="pre-midnight-jump-1157"
            onClick={() => handlePreviewJump(180)}
            className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
              showState.phase === 'modino_debut'
                ? 'bg-[#E6B85C] font-bold text-[#2D0F24]'
                : 'bg-white/10 text-[#FFF4F8] hover:bg-white/20'
            }`}
          >
            11:57
          </button>
          <button
            type="button"
            data-testid="pre-midnight-jump-1158"
            onClick={() => handlePreviewJump(120)}
            className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
              showState.phase === 'story'
                ? 'bg-[#E6B85C] font-bold text-[#2D0F24]'
                : 'bg-white/10 text-[#FFF4F8] hover:bg-white/20'
            }`}
          >
            11:58
          </button>
          <button
            type="button"
            data-testid="pre-midnight-jump-30s"
            onClick={() => handlePreviewJump(30)}
            className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
              isPhase4
                ? 'bg-[#E6B85C] font-bold text-[#2D0F24]'
                : 'bg-white/10 text-[#FFF4F8] hover:bg-white/20'
            }`}
          >
            30s
          </button>
          {onExitPreview && (
            <button
              type="button"
              data-testid="pre-midnight-exit-preview"
              onClick={onExitPreview}
              aria-label="Exit preview"
              className="ml-0.5 inline-flex cursor-pointer items-center gap-0.5 rounded-full bg-white/15 px-2.5 py-1 text-white transition-colors hover:bg-white/28"
            >
              <span>Exit</span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Brief 750ms celebratory flash when permissions finish early before 11:57:00 */}
      {isEarlyDebutFlashing && (
        <div
          data-testid="pre-midnight-early-debut-flash"
          role="status"
          aria-live="polite"
          className="animate-premidnight-beat pointer-events-none fixed inset-0 z-50 flex items-center justify-center px-5"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(255, 253, 248, 0.96) 0%, rgba(253, 242, 208, 0.92) 48%, rgba(252, 228, 238, 0.94) 100%)',
          }}
        >
          <div className="rounded-[24px] border border-[#E6B85C]/80 bg-[#FFFDF9]/95 px-6 py-4 text-center shadow-[0_24px_60px_-20px_rgba(122,45,79,0.32)]">
            <p className="font-display text-[22px] font-semibold tracking-tight text-[#3A1233] sm:text-[28px]">
              {EARLY_MODINO_FLASH_COPY}
            </p>
          </div>
        </div>
      )}

      {/* 450ms warm champagne-gold bloom into Stage 2 Intro Video at 00:00:00 */}
      {isBlooming && (
        <div
          data-testid="pre-midnight-bloom"
          aria-hidden="true"
          className="animate-premidnight-bloom pointer-events-none fixed inset-0 z-50"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, #FFFDF8 0%, #FDF2D0 45%, #FCE4EE 100%)',
          }}
        />
      )}
    </div>
  );
}
