import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PHASE_B_EYEBROW,
  PRE_MIDNIGHT_BLOOM_MS,
  PRE_MIDNIGHT_STORY_BEATS,
  getPreMidnightShowState,
} from '../utils/preMidnightShow';
import { haptics } from '../utils/haptics';
import { soundEngine } from '../utils/soundEngine';

export interface PreMidnightShowProps {
  /**
   * In live mode (real 11:58 PM -> 12:00 AM IST window), pass `targetTimeMs`.
   * In owner preview mode, pass `previewStartRemainingSec` (120 or 30) and `isPreviewMode={true}`.
   */
  targetTimeMs?: number;
  isPreviewMode?: boolean;
  previewStartRemainingSec?: 120 | 30;
  onComplete: () => void;
  onExitPreview?: () => void;
}

const GOLDEN_DUST_SPECKS = [
  { left: '8%', top: '18%', size: 4, delay: '0s', dur: '8.5s' },
  { left: '19%', top: '74%', size: 3, delay: '1.2s', dur: '9.2s' },
  { left: '31%', top: '28%', size: 5, delay: '0.6s', dur: '10.4s' },
  { left: '44%', top: '82%', size: 3.5, delay: '2.1s', dur: '8.8s' },
  { left: '58%', top: '15%', size: 4, delay: '1.7s', dur: '9.6s' },
  { left: '72%', top: '76%', size: 5, delay: '0.3s', dur: '11s' },
  { left: '84%', top: '30%', size: 3.5, delay: '2.6s', dur: '9.1s' },
  { left: '91%', top: '64%', size: 4.5, delay: '1.1s', dur: '10.2s' },
  { left: '14%', top: '48%', size: 3, delay: '3.1s', dur: '9.8s' },
  { left: '66%', top: '44%', size: 3.5, delay: '2.4s', dur: '8.9s' },
] as const;

const RISING_STARDUST = [
  { left: '10%', size: 4, delay: '0s', dur: '4.6s' },
  { left: '20%', size: 3, delay: '0.8s', dur: '5.2s' },
  { left: '29%', size: 5, delay: '1.5s', dur: '4.4s' },
  { left: '39%', size: 3.5, delay: '0.4s', dur: '5.5s' },
  { left: '51%', size: 4, delay: '1.9s', dur: '4.8s' },
  { left: '62%', size: 4.5, delay: '0.9s', dur: '5.1s' },
  { left: '73%', size: 3, delay: '2.2s', dur: '4.5s' },
  { left: '82%', size: 5, delay: '1.2s', dur: '5.4s' },
  { left: '90%', size: 3.5, delay: '0.3s', dur: '4.9s' },
  { left: '46%', size: 3, delay: '2.6s', dur: '5.0s' },
] as const;

function MorganMonogramCrest() {
  return (
    <div
      data-testid="premidnight-morgan-crest"
      className="pre-midnight-crest animate-premidnight-crest mx-auto flex items-center justify-center"
      aria-hidden="true"
    >
      <svg viewBox="0 0 132 132" fill="none" className="h-full w-full">
        <defs>
          <linearGradient id="morganCrestGold" x1="16" y1="12" x2="116" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8E2A6" />
            <stop offset="48%" stopColor="#DFAC4A" />
            <stop offset="100%" stopColor="#B88029" />
          </linearGradient>
          <radialGradient id="morganCrestBg" cx="50%" cy="38%" r="62%">
            <stop offset="0%" stopColor="#FFFDF8" />
            <stop offset="68%" stopColor="#FFF4F8" />
            <stop offset="100%" stopColor="#FBE6EF" />
          </radialGradient>
        </defs>

        {/* Outer halo ring + dotted champagne aura */}
        <circle cx="66" cy="66" r="59" stroke="url(#morganCrestGold)" strokeWidth="1.25" strokeOpacity="0.65" />
        <circle
          cx="66"
          cy="66"
          r="53"
          stroke="url(#morganCrestGold)"
          strokeWidth="0.9"
          strokeDasharray="2 5"
          strokeOpacity="0.58"
        />

        {/* Medallion body */}
        <circle cx="66" cy="66" r="46" fill="url(#morganCrestBg)" stroke="url(#morganCrestGold)" strokeWidth="1.6" />
        <circle cx="66" cy="66" r="41" stroke="#E6B85C" strokeWidth="0.75" strokeOpacity="0.45" />

        {/* Subtle top & bottom ✦ sparkles on halo */}
        <path
          d="M66 5 L67.6 9.8 L72.4 11.4 L67.6 13 L66 17.8 L64.4 13 L59.6 11.4 L64.4 9.8 Z"
          fill="#DFAC4A"
        />
        <path
          d="M66 114.2 L67.3 118 L71.1 119.3 L67.3 120.6 L66 124.4 L64.7 120.6 L60.9 119.3 L64.7 118 Z"
          fill="#DFAC4A"
          opacity="0.82"
        />
        <circle cx="15" cy="66" r="2.2" fill="#E6B85C" opacity="0.7" />
        <circle cx="117" cy="66" r="2.2" fill="#E6B85C" opacity="0.7" />

        {/* Subtle silk ribbon accent below monogram */}
        <path
          d="M44 92 Q66 101 88 92"
          stroke="#D94B7D"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity="0.52"
        />

        {/* Editorial Serif Monogram M */}
        <text
          x="66"
          y="78"
          textAnchor="middle"
          fill="#5B1B42"
          style={{
            fontFamily: '"Cormorant Garamond", "Playfair Display", Georgia, serif',
            fontSize: '48px',
            fontWeight: 600,
            fontStyle: 'italic',
          }}
        >
          M
        </text>
      </svg>
    </div>
  );
}

export function PreMidnightShow({
  targetTimeMs,
  isPreviewMode = false,
  previewStartRemainingSec = 120,
  onComplete,
  onExitPreview,
}: PreMidnightShowProps) {
  // In preview mode, maintain a mutable simulated targetTimeMs so "Jump to 30s ▶" works smoothly
  const [simTargetMs, setSimTargetMs] = useState<number>(() =>
    isPreviewMode ? Date.now() + previewStartRemainingSec * 1000 : (targetTimeMs ?? Date.now() + 120_000),
  );

  useEffect(() => {
    if (isPreviewMode) {
      setSimTargetMs(Date.now() + previewStartRemainingSec * 1000);
    } else if (typeof targetTimeMs === 'number') {
      setSimTargetMs(targetTimeMs);
    }
  }, [isPreviewMode, previewStartRemainingSec, targetTimeMs]);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isBlooming, setIsBlooming] = useState(false);

  const completedRef = useRef(false);
  const lastHapticDigitRef = useRef<number | null>(null);
  const bloomTimerRef = useRef<number | null>(null);

  const effectiveTargetMs = isPreviewMode ? simTargetMs : (targetTimeMs ?? simTargetMs);
  const remainingSec = Math.max(0, (effectiveTargetMs - nowMs) / 1000);
  const showState = useMemo(() => getPreMidnightShowState(remainingSec), [remainingSec]);

  const triggerFinishBloom = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    try {
      haptics.success();
    } catch {
      // silent
    }
    try {
      soundEngine.playVaultUnlock();
    } catch {
      // silent
    }
    setIsBlooming(true);
    bloomTimerRef.current = window.setTimeout(() => {
      bloomTimerRef.current = null;
      onComplete();
    }, PRE_MIDNIGHT_BLOOM_MS);
  }, [onComplete]);

  // High-precision 100ms ticker for butter-smooth progress bar, exact beat sync & 1s finale pops
  useEffect(() => {
    completedRef.current = false;
    setIsBlooming(false);
    lastHapticDigitRef.current = null;

    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      if (current >= effectiveTargetMs) {
        triggerFinishBloom();
      }
    };

    tick();
    const id = window.setInterval(tick, 100);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      if (bloomTimerRef.current !== null) {
        window.clearTimeout(bloomTimerRef.current);
        bloomTimerRef.current = null;
      }
    };
  }, [effectiveTargetMs, triggerFinishBloom]);

  // Soft tap haptic on each of the final 10 seconds (10 -> 1)
  useEffect(() => {
    if (showState.phase !== 'finale30' || !showState.isFinalTenSeconds) return;
    const digit = showState.displayCountdownDigit;
    if (digit >= 1 && digit <= 10 && lastHapticDigitRef.current !== digit) {
      lastHapticDigitRef.current = digit;
      try {
        haptics.tap();
      } catch {
        // silent
      }
    }
  }, [showState.displayCountdownDigit, showState.isFinalTenSeconds, showState.phase]);

  const handleJumpTo30s = useCallback(() => {
    if (!isPreviewMode) return;
    completedRef.current = false;
    setIsBlooming(false);
    lastHapticDigitRef.current = null;
    try {
      haptics.tap();
      soundEngine.playBubbleClick(1.08);
    } catch {
      // silent
    }
    const nextTarget = Date.now() + 30_000;
    setSimTargetMs(nextTarget);
    setNowMs(Date.now());
  }, [isPreviewMode]);

  const handleExit = useCallback(() => {
    try {
      haptics.tap();
      soundEngine.playBubbleClick(0.95);
    } catch {
      // silent
    }
    if (bloomTimerRef.current !== null) {
      window.clearTimeout(bloomTimerRef.current);
      bloomTimerRef.current = null;
    }
    onExitPreview?.();
  }, [onExitPreview]);

  const isPhaseB = showState.phase === 'finale30' || isBlooming;
  const activeBeat = showState.currentBeat ?? PRE_MIDNIGHT_STORY_BEATS[0];
  const finaleDigit = Math.max(1, Math.min(30, showState.displayCountdownDigit || 1));

  return (
    <div
      data-testid="pre-midnight-show"
      data-show-phase={isPhaseB ? 'finale30' : 'story'}
      data-preview-mode={String(isPreviewMode)}
      className={`pre-midnight-shell fixed inset-0 z-[10005] flex h-[100dvh] w-full items-center justify-center overflow-hidden overscroll-none select-none transition-colors duration-700 ${
        isPhaseB ? 'pre-midnight-phase-b' : 'pre-midnight-phase-a'
      }`}
    >
      {/* Slim 3px Rose-Gold Top Progress Bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 right-0 left-0 z-30 h-[3px] bg-black/5"
      >
        <div
          data-testid="premidnight-progress-bar"
          className="h-full transition-[width] duration-150 ease-linear"
          style={{
            width: `${Math.min(100, Math.max(0, showState.progressPct))}%`,
            background: isPhaseB
              ? 'linear-gradient(90deg, #F3C969 0%, #FFE8AE 55%, #F06A98 100%)'
              : 'linear-gradient(90deg, #E6B85C 0%, #D94B7D 100%)',
          }}
        />
      </div>

      {/* =====================================================================
          PHASE A: Classic Editorial Morgan Introduction & Making-Of Story
          (11:58:00 PM to 11:59:30 PM IST)
          ===================================================================== */}
      {!isPhaseB && (
        <>
          {/* Soft golden ambient dust */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {GOLDEN_DUST_SPECKS.map((d, idx) => (
              <span
                key={idx}
                className="animate-premidnight-dust absolute rounded-full will-change-transform"
                style={{
                  left: d.left,
                  top: d.top,
                  width: `${d.size}px`,
                  height: `${d.size}px`,
                  background: 'radial-gradient(circle, #F5D68B 0%, rgba(230,184,92,0.18) 100%)',
                  animationDelay: d.delay,
                  animationDuration: d.dur,
                }}
              />
            ))}
          </div>

          {/* Subtle top-right countdown pill */}
          <div
            data-testid="premidnight-top-countdown"
            className="fixed z-20 inline-flex items-center rounded-full border border-[#E6B85C]/55 bg-[#FFFDF9]/88 px-3.5 py-1.5 text-[11.5px] font-semibold tabular-nums tracking-[0.04em] text-[#7A3856] shadow-[0_6px_18px_-8px_rgba(143,49,95,0.22)] backdrop-blur-md sm:text-xs"
            style={{
              top: 'calc(14px + var(--safe-top))',
              right: 'calc(16px + var(--safe-right))',
            }}
          >
            {showState.topRightCountdownText}
          </div>

          {/* Centered Classic Editorial Frame */}
          <div
            data-testid="premidnight-story-card"
            className="pre-midnight-card relative z-10 flex flex-col items-center justify-center rounded-[26px] border border-[#E6B85C]/75 bg-[#FFFDF9]/92 text-center shadow-[0_28px_72px_-28px_rgba(122,45,79,0.28)] backdrop-blur-md"
          >
            {/* Inner delicate double-line champagne-gold border */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[8px] rounded-[20px] border border-[#E6B85C]/45"
            />

            {/* Vintage corner filigree ✦ */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3.5 left-4 text-[11px] leading-none text-[#D8A342]/80"
            >
              ✦
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3.5 right-4 text-[11px] leading-none text-[#D8A342]/80"
            >
              ✦
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3.5 left-4 text-[11px] leading-none text-[#D8A342]/80"
            >
              ✦
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-4 bottom-3.5 text-[11px] leading-none text-[#D8A342]/80"
            >
              ✦
            </span>

            {/* Animated Editorial Beat Content */}
            <div
              key={activeBeat.id}
              data-testid="premidnight-beat-content"
              data-beat-id={activeBeat.id}
              className="animate-premidnight-beat relative z-10 flex w-full flex-col items-center"
            >
              {activeBeat.showCrest && <MorganMonogramCrest />}

              <p
                data-testid="premidnight-beat-eyebrow"
                className={`pre-midnight-eyebrow font-bold uppercase tracking-[0.22em] text-[#B87D28] ${
                  activeBeat.showCrest ? 'mt-3.5' : ''
                }`}
              >
                {activeBeat.eyebrow}
              </p>

              <h1
                data-testid="premidnight-beat-headline"
                className="pre-midnight-headline font-display mt-2.5 text-balance font-semibold tracking-tight text-[#3A1233]"
              >
                {activeBeat.headline}
              </h1>

              {/* Champagne-gold hairline flourish */}
              <div
                aria-hidden="true"
                className="my-3.5 flex items-center justify-center gap-2.5"
              >
                <span className="h-[1px] w-10 bg-gradient-to-r from-transparent to-[#E6B85C]" />
                <span className="text-[10px] leading-none text-[#D8A342]">✦</span>
                <span className="h-[1px] w-10 bg-gradient-to-l from-transparent to-[#E6B85C]" />
              </div>

              <p
                data-testid="premidnight-beat-body"
                className="pre-midnight-body mx-auto max-w-[46ch] font-normal text-[#5C2E4A]"
              >
                {activeBeat.body}
              </p>
            </div>

            {/* Subtle 6-beat chapter pip indicator */}
            <div
              aria-hidden="true"
              className="relative z-10 mt-5 flex items-center justify-center gap-2"
            >
              {PRE_MIDNIGHT_STORY_BEATS.map((beat, idx) => {
                const isActive = idx === showState.beatIndex;
                const isDone = idx < showState.beatIndex;
                return (
                  <span
                    key={beat.id}
                    className={`rounded-full transition-all duration-300 ${
                      isActive
                        ? 'h-1.5 w-6 bg-gradient-to-r from-[#E6B85C] to-[#D94B7D]'
                        : isDone
                          ? 'h-1.5 w-1.5 bg-[#D94B7D]/55'
                          : 'h-1.5 w-1.5 bg-[#E6B85C]/35'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* =====================================================================
          PHASE B: Heroic Champagne-Gold & Royal Rose-Plum Final 30s Countdown
          (11:59:30 PM to 12:00:00 AM IST)
          ===================================================================== */}
      {isPhaseB && (
        <div
          data-testid="premidnight-finale-stage"
          className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-5 text-center"
        >
          {/* Softly rotating champagne-gold conic light rays */}
          <div
            aria-hidden="true"
            className="animate-premidnight-rays pointer-events-none absolute top-1/2 left-1/2 h-[170vmax] w-[170vmax] -translate-x-1/2 -translate-y-1/2 opacity-22 will-change-transform"
            style={{
              background:
                'repeating-conic-gradient(from 0deg, rgba(247, 217, 146, 0.24) 0deg 10deg, transparent 10deg 30deg)',
            }}
          />

          {/* Soft radial royal rose-gold spotlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(240, 106, 152, 0.22) 0%, rgba(230, 184, 92, 0.1) 34%, transparent 66%)',
            }}
          />

          {/* Rising golden stardust */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {RISING_STARDUST.map((star, idx) => (
              <span
                key={idx}
                className="animate-premidnight-rise absolute bottom-0 rounded-full will-change-transform"
                style={{
                  left: star.left,
                  width: `${star.size}px`,
                  height: `${star.size}px`,
                  background: '#FCE4A6',
                  boxShadow: '0 0 8px rgba(247, 217, 146, 0.7)',
                  animationDelay: star.delay,
                  animationDuration: star.dur,
                }}
              />
            ))}
          </div>

          {/* 3 Concentric pulsing champagne-gold & rose-berry energy rings expanding on each tick */}
          <div
            key={`rings-${finaleDigit}`}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center"
          >
            <span className="animate-premidnight-ring-1 absolute h-44 w-44 rounded-full border border-[#F5D68B]/55 sm:h-60 sm:w-60" />
            <span className="animate-premidnight-ring-2 absolute h-44 w-44 rounded-full border border-[#F06A98]/45 sm:h-60 sm:w-60" />
            <span className="animate-premidnight-ring-3 absolute h-44 w-44 rounded-full border border-[#FFE9B8]/38 sm:h-60 sm:w-60" />
          </div>

          {/* Heroic Countdown Stack */}
          <div className="relative z-10 flex flex-col items-center justify-center">
            <p
              data-testid="premidnight-finale-eyebrow"
              className="whitespace-nowrap rounded-full border border-[#F3C969]/45 bg-[#2A0E22]/65 px-3.5 py-1.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#F7DDA0] backdrop-blur-sm sm:px-4 sm:text-xs sm:tracking-[0.22em]"
            >
              {PHASE_B_EYEBROW}
            </p>

            {/* Giant Heroic Serif Digit with spring pop every second */}
            <div className="relative my-3 flex items-center justify-center sm:my-4">
              <span
                key={`digit-${finaleDigit}`}
                data-testid="premidnight-finale-digit"
                className="pre-midnight-finale-digit animate-premidnight-digit-pop font-display block font-semibold leading-none tabular-nums"
                style={{
                  backgroundImage:
                    'linear-gradient(180deg, #FFFDF7 0%, #FCE3A1 50%, #D99E38 100%)',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                  filter: 'drop-shadow(0 10px 28px rgba(230, 184, 92, 0.34))',
                }}
              >
                {finaleDigit}
              </span>
            </div>

            <p
              key={showState.finaleSubtitle}
              data-testid="premidnight-finale-subtitle"
              className="pre-midnight-finale-sub animate-premidnight-beat font-display italic text-[#FFEBF3]"
            >
              {showState.finaleSubtitle}
            </p>
          </div>
        </div>
      )}

      {/* 450ms Warm Champagne-Gold Light Bloom into Stage 2 Intro Video */}
      {isBlooming && (
        <div
          aria-hidden="true"
          data-testid="premidnight-gold-bloom"
          className="animate-premidnight-bloom pointer-events-none fixed inset-0 z-40"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, #FFFDF8 0%, #FCE6B4 45%, #F8C9DC 100%)',
          }}
        />
      )}

      {/* Owner Preview Mode ONLY Discreet Controls (Never visible to Anamika!) */}
      {isPreviewMode && (
        <div
          data-testid="premidnight-preview-controls"
          className="fixed z-50 flex items-center gap-2"
          style={{
            left: 'calc(14px + var(--safe-left))',
            bottom: 'calc(14px + var(--safe-bottom))',
          }}
        >
          <button
            type="button"
            data-testid="premidnight-jump-30s-btn"
            onClick={handleJumpTo30s}
            className={`cursor-pointer rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition-all active:scale-95 ${
              isPhaseB
                ? 'border-[#F3C969]/45 bg-[#1E0B1A]/65 text-[#F8E2A6] hover:bg-[#2E1228]/80'
                : 'border-[#E6B85C]/55 bg-[#FFFDF9]/78 text-[#6E2C4C] hover:bg-[#FFF3F8]'
            }`}
          >
            Jump to 30s ▶
          </button>

          <button
            type="button"
            data-testid="premidnight-exit-preview-btn"
            onClick={handleExit}
            className={`cursor-pointer rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition-all active:scale-95 ${
              isPhaseB
                ? 'border-white/25 bg-[#1E0B1A]/65 text-[#FFE8F2] hover:bg-[#2E1228]/80'
                : 'border-[#E8B8CB]/70 bg-[#FFFDF9]/78 text-[#7A4A63] hover:bg-[#FFF3F8]'
            }`}
          >
            Exit Preview ×
          </button>
        </div>
      )}
    </div>
  );
}
