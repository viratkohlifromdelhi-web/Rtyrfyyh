import {
  SCRAPBOOK_COPY,
  type ScrapbookFrameState,
  type ScrapbookSceneId,
} from '../../utils/scrapbookTimeline';

export const SCRAPBOOK_215_DURATION_MS = 21500;
export const SCRAPBOOK_CANON_INTERVAL_MS = 1400;
export const SCRAPBOOK_CANON_FLASH_MS = 180;
export const SCRAPBOOK_EXIT_CROSSFADE_MS = 500;

export const SCRAPBOOK_215_MARKS = {
  scene1StartMs: 0,
  cloudWipeStartMs: 1800,
  cloudWipeEndMs: 3400,
  scene2StartMs: 3400,
  countdownStartMs: 3600,
  scene3StartMs: 7600,
  crimsonWipeStartMs: 10000,
  crimsonWipeEndMs: 11600,
  scene4StartMs: 11600,
  scene5StartMs: 18600,
  skipRevealMs: 3500,
  hintRevealMs: 4000,
  exitFadeStartMs: SCRAPBOOK_215_DURATION_MS - SCRAPBOOK_EXIT_CROSSFADE_MS, // 21000ms
  totalDurationMs: SCRAPBOOK_215_DURATION_MS,
} as const;

export const SCRAPBOOK_215_COUNTDOWN_BEATS = [
  { label: 'Ready', startMs: 3600, endMs: 4400 },
  { label: 'In', startMs: 4400, endMs: 5200 },
  { label: '3', startMs: 5200, endMs: 6000 },
  { label: '2', startMs: 6000, endMs: 6800 },
  { label: '1', startMs: 6800, endMs: 7600 },
] as const;

/** Exact 5 photos from public/ for the 1:1 Canon camera LCD (zero extras or fallbacks). */
export const SCRAPBOOK_CANON_PHOTOS = [
  {
    src: '/IMG_20261201_235055.jpg',
    alt: 'Anamika birthday memory 1',
  },
  {
    src: '/IMG_20261201_235154.jpg',
    alt: 'Anamika birthday memory 2',
  },
  {
    src: '/IMG_20261201_234948.jpg',
    alt: 'Anamika birthday memory 3',
  },
  {
    src: '/Screenshot_2026-11-29-10-30-02-264_com.android.chrome.png',
    alt: 'Anamika birthday memory 4',
  },
  {
    src: '/IMG_20261117_194409_723.jpg',
    alt: 'Anamika birthday memory 5',
  },
] as const;

function clampUnit(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Exact cubic-bezier(0.22, 1, 0.36, 1) evaluator for silky 60-120fps rAF motion.
 */
export function cubicBezierEaseOut(rawT: number): number {
  const x = clampUnit(rawT);
  if (x === 0 || x === 1) return x;
  const x1 = 0.22;
  const y1 = 1.0;
  const x2 = 0.36;
  const y2 = 1.0;

  let lo = 0;
  let hi = 1;
  let u = x;
  for (let i = 0; i < 12; i += 1) {
    const inv = 1 - u;
    const bx = 3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u;
    if (Math.abs(bx - x) < 1e-5) break;
    if (bx < x) {
      lo = u;
    } else {
      hi = u;
    }
    u = 0.5 * (lo + hi);
  }
  const inv = 1 - u;
  return clampUnit(3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u);
}

export function computeCanonSlotState(elapsedMs: number): {
  slotIndex: number;
  photoIndex: number;
  slotElapsedMs: number;
  slotProgress: number;
  shutterFlashOpacity: number;
} {
  const digicamElapsed = Math.max(0, elapsedMs - SCRAPBOOK_215_MARKS.scene4StartMs);
  const rawSlot = Math.floor(digicamElapsed / SCRAPBOOK_CANON_INTERVAL_MS);
  const photoIndex = Math.min(SCRAPBOOK_CANON_PHOTOS.length - 1, rawSlot);
  const slotStartMs = photoIndex * SCRAPBOOK_CANON_INTERVAL_MS;
  const slotElapsedMs = Math.max(0, digicamElapsed - slotStartMs);
  const slotProgress = clampUnit(slotElapsedMs / SCRAPBOOK_CANON_INTERVAL_MS);
  const shutterFlashOpacity =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene4StartMs &&
    elapsedMs < SCRAPBOOK_215_MARKS.scene5StartMs &&
    slotElapsedMs < SCRAPBOOK_CANON_FLASH_MS
      ? 0.45 * (1 - cubicBezierEaseOut(slotElapsedMs / SCRAPBOOK_CANON_FLASH_MS))
      : 0;

  return {
    slotIndex: photoIndex,
    photoIndex,
    slotElapsedMs,
    slotProgress,
    shutterFlashOpacity,
  };
}

/**
 * Relaxed 21.5-second Scrapbook timeline evaluator (0ms -> 21500ms).
 * Keeps every scene, parchment note, and all 5 Canon camera photos unhurried and crisp.
 */
export function computeRelaxedScrapbookFrame(rawElapsedMs: number): ScrapbookFrameState {
  const elapsedMs = Math.max(0, Math.min(SCRAPBOOK_215_DURATION_MS, rawElapsedMs));
  const isComplete = rawElapsedMs >= SCRAPBOOK_215_DURATION_MS;

  let activeScene: ScrapbookSceneId = 'cover';
  if (elapsedMs >= SCRAPBOOK_215_MARKS.scene5StartMs) {
    activeScene = 'finale';
  } else if (elapsedMs >= SCRAPBOOK_215_MARKS.scene4StartMs) {
    activeScene = 'digicam';
  } else if (elapsedMs >= SCRAPBOOK_215_MARKS.scene3StartMs) {
    activeScene = 'note';
  } else if (elapsedMs >= SCRAPBOOK_215_MARKS.scene2StartMs) {
    activeScene = 'envelope';
  }

  let ambientBg = '#B93533';
  if (elapsedMs >= SCRAPBOOK_215_MARKS.scene5StartMs) {
    ambientBg = '#FCEEF4';
  } else if (elapsedMs >= SCRAPBOOK_215_MARKS.crimsonWipeStartMs + 850) {
    ambientBg = '#7E0909';
  } else if (elapsedMs >= SCRAPBOOK_215_MARKS.cloudWipeStartMs + 850) {
    ambientBg = '#E6BECA';
  }

  // Scene 1: 0.0s -> 3.4s (Cloud Wipe 1.8s -> 3.4s)
  const showScene1 = elapsedMs < SCRAPBOOK_215_MARKS.scene2StartMs + 60;
  const coverIntroProgress = cubicBezierEaseOut(elapsedMs / 640);

  const cloudWipeProgress = cubicBezierEaseOut(
    (elapsedMs - SCRAPBOOK_215_MARKS.cloudWipeStartMs) /
      (SCRAPBOOK_215_MARKS.cloudWipeEndMs - SCRAPBOOK_215_MARKS.cloudWipeStartMs),
  );
  const showCloudWipe =
    elapsedMs >= SCRAPBOOK_215_MARKS.cloudWipeStartMs &&
    elapsedMs <= SCRAPBOOK_215_MARKS.cloudWipeEndMs + 220;

  // Scene 2 & 3 shared blush tulip backdrop (3.26s -> 11.68s)
  const showScene2Base =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene2StartMs - 140 &&
    elapsedMs < SCRAPBOOK_215_MARKS.scene4StartMs + 80;
  const scene2BaseOpacity =
    elapsedMs < SCRAPBOOK_215_MARKS.scene2StartMs - 140
      ? 0
      : cubicBezierEaseOut((elapsedMs - (SCRAPBOOK_215_MARKS.scene2StartMs - 140)) / 340);

  // Scene 2 Envelope (3.4s -> 7.6s, smoothly fades out as note unfolds 7.56s -> 7.96s)
  const showEnvelope =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene2StartMs - 80 &&
    elapsedMs < SCRAPBOOK_215_MARKS.scene3StartMs + 380;
  const envelopeIn = cubicBezierEaseOut(
    (elapsedMs - (SCRAPBOOK_215_MARKS.scene2StartMs - 60)) / 480,
  );
  const envelopeOut =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene3StartMs - 40
      ? 1 - cubicBezierEaseOut((elapsedMs - (SCRAPBOOK_215_MARKS.scene3StartMs - 40)) / 400)
      : 1;
  const envelopeScale =
    elapsedMs < SCRAPBOOK_215_MARKS.scene2StartMs + 420
      ? 0.93 + 0.07 * envelopeIn
      : elapsedMs >= SCRAPBOOK_215_MARKS.scene3StartMs - 40
        ? 1 + 0.04 * cubicBezierEaseOut((elapsedMs - (SCRAPBOOK_215_MARKS.scene3StartMs - 40)) / 400)
        : 1;
  const envelopeOpacity =
    elapsedMs < SCRAPBOOK_215_MARKS.scene2StartMs + 260
      ? cubicBezierEaseOut((elapsedMs - (SCRAPBOOK_215_MARKS.scene2StartMs - 80)) / 340)
      : envelopeOut;

  // Slowed 0.8s countdown beats (3.6s -> 7.6s)
  let countdownLabel: string | null = null;
  let countdownBeatIndex = -1;
  let countdownBeatProgress = 0;
  for (let i = 0; i < SCRAPBOOK_215_COUNTDOWN_BEATS.length; i += 1) {
    const beat = SCRAPBOOK_215_COUNTDOWN_BEATS[i];
    if (elapsedMs >= beat.startMs && elapsedMs < beat.endMs) {
      countdownLabel = beat.label;
      countdownBeatIndex = i;
      countdownBeatProgress = clampUnit((elapsedMs - beat.startMs) / (beat.endMs - beat.startMs));
      break;
    }
  }

  // Scene 3 Torn Parchment Note (7.6s -> 11.6s, ~3.2s clear reading before crimson wipe)
  const showNote =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene3StartMs &&
    elapsedMs < SCRAPBOOK_215_MARKS.scene4StartMs + 80;
  const noteUnfoldProgress = cubicBezierEaseOut(
    (elapsedMs - SCRAPBOOK_215_MARKS.scene3StartMs) / 420,
  );
  const noteTextOpacity = cubicBezierEaseOut(
    (elapsedMs - (SCRAPBOOK_215_MARKS.scene3StartMs + 160)) / 380,
  );

  // Transition 2: Crimson Torn-Paper Wipe (10.0s -> 11.6s)
  const crimsonWipeProgress = cubicBezierEaseOut(
    (elapsedMs - SCRAPBOOK_215_MARKS.crimsonWipeStartMs) /
      (SCRAPBOOK_215_MARKS.crimsonWipeEndMs - SCRAPBOOK_215_MARKS.crimsonWipeStartMs),
  );
  const showCrimsonWipe =
    elapsedMs >= SCRAPBOOK_215_MARKS.crimsonWipeStartMs &&
    elapsedMs <= SCRAPBOOK_215_MARKS.crimsonWipeEndMs + 200;

  // Scene 4: Canon Digicam 1:1 Photo Slideshow (11.6s -> 18.6s, 5 photos x 1.4s)
  const showScene4 =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene4StartMs - 140 &&
    elapsedMs < SCRAPBOOK_215_MARKS.scene5StartMs;
  const digicamEntranceProgress = cubicBezierEaseOut(
    (elapsedMs - (SCRAPBOOK_215_MARKS.scene4StartMs - 140)) / 560,
  );
  const canonSlot = computeCanonSlotState(elapsedMs);

  // Scene 5: Warm Pastel Finale (18.6s -> 21.5s)
  const showScene5 = elapsedMs >= SCRAPBOOK_215_MARKS.scene5StartMs;
  const finaleElapsed = Math.max(0, elapsedMs - SCRAPBOOK_215_MARKS.scene5StartMs);
  const finaleEntranceProgress = clampUnit(finaleElapsed / 540);
  const finaleWaveTimeSec = finaleElapsed / 1000;

  // Controls & smooth 500ms exit fade (21.0s -> 21.5s)
  const showSkipButton =
    elapsedMs >= SCRAPBOOK_215_MARKS.skipRevealMs &&
    elapsedMs < SCRAPBOOK_215_MARKS.exitFadeStartMs;
  const exitFadeOpacity =
    elapsedMs >= SCRAPBOOK_215_MARKS.exitFadeStartMs
      ? cubicBezierEaseOut(
          (elapsedMs - SCRAPBOOK_215_MARKS.exitFadeStartMs) / SCRAPBOOK_EXIT_CROSSFADE_MS,
        )
      : 0;

  return {
    elapsedMs,
    isComplete,
    activeScene,
    ambientBg,
    showScene1,
    coverIntroProgress,
    showCloudWipe,
    cloudWipeProgress,
    showScene2Base,
    scene2BaseOpacity,
    showEnvelope,
    envelopeScale,
    envelopeOpacity,
    countdownLabel,
    countdownBeatIndex,
    countdownBeatProgress,
    showNote,
    noteUnfoldProgress,
    noteTextOpacity,
    showCrimsonWipe,
    crimsonWipeProgress,
    showScene4,
    digicamEntranceProgress,
    photoSlotIndex: canonSlot.slotIndex,
    photoIndex: canonSlot.photoIndex,
    photoSlotProgress: canonSlot.slotProgress,
    shutterFlashOpacity: canonSlot.shutterFlashOpacity,
    showScene5,
    finaleEntranceProgress,
    finaleWaveTimeSec,
    showSkipButton,
    exitFadeOpacity,
  };
}

/* ============================================================================
   SCENE 1 (0.0s -> 2.5s): Gingham Scrapbook Cover
   ============================================================================ */

interface GinghamCoverSceneProps {
  elapsedMs: number;
  introProgress: number;
}

export function GinghamCoverScene({ elapsedMs, introProgress }: GinghamCoverSceneProps) {
  const sec = elapsedMs / 1000;
  // Subtle teddy breathing bounce & candle flame flicker
  const teddyBounceY = Math.sin(sec * 3.8) * 3.2;
  const teddyScaleY = 1 + Math.sin(sec * 3.8) * 0.018;
  const flameScaleX = 1 + Math.sin(sec * 16.5) * 0.08;
  const flameScaleY = 1 + Math.cos(sec * 19.2) * 0.1;
  const flameTilt = Math.sin(sec * 11.4) * 5;
  const strokeLift = (1 - introProgress) * 18;

  return (
    <div
      data-testid="scrapbook-scene-cover"
      className="absolute inset-0 overflow-hidden"
      style={{
        backgroundColor: '#F3D5C8',
        backgroundImage:
          'linear-gradient(90deg, rgba(200, 62, 59, 0.52) 50%, transparent 50%), ' +
          'linear-gradient(0deg, rgba(200, 62, 59, 0.52) 50%, transparent 50%)',
        backgroundSize: 'clamp(44px, 11.5vmin, 88px) clamp(44px, 11.5vmin, 88px)',
      }}
    >
      {/* Subtle warm woven fabric vignette across full 100vw x 100dvh */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(243, 213, 200, 0.06) 0%, rgba(168, 42, 40, 0.18) 100%)',
        }}
      />

      {/* Centered Coral-Pink Gouache Brushstrokes + Handwritten Title */}
      <div className="pointer-events-none absolute inset-x-0 top-[5%] z-10 flex justify-center px-3 sm:top-[4%]">
        <svg
          viewBox="0 0 980 540"
          className="h-auto w-[min(94vw,640px)] max-h-[46dvh]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="gouacheCoral" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F5A697" />
              <stop offset="55%" stopColor="#F29A8B" />
              <stop offset="100%" stopColor="#E98677" />
            </linearGradient>
          </defs>

          <g
            style={{
              opacity: introProgress,
              transform: `translate3d(0, ${strokeLift.toFixed(2)}px, 0)`,
            }}
          >
            {/* Stroke 1: Happy */}
            <g transform="translate(290 160) rotate(-20)">
              <path
                d="M -255 -48 C -190 -84, -45 -88, 125 -82 C 210 -78, 266 -46, 268 -4 C 270 40, 222 76, 132 82 C 18 88, -125 84, -225 68 C -274 58, -296 4, -255 -48 Z"
                fill="url(#gouacheCoral)"
                opacity="0.95"
              />
              <path
                d="M -230 -26 C -150 -60, 20 -66, 175 -56 C 232 -52, 250 -14, 222 22 C 186 64, 48 68, -142 56 C -218 50, -264 6, -230 -26 Z"
                fill="#F7AEA0"
                opacity="0.42"
              />
              <text
                x="0"
                y="22"
                textAnchor="middle"
                fill="#190A0B"
                style={{
                  fontFamily: "'Fraunces', Georgia, serif",
                  fontStyle: 'italic',
                  fontWeight: 500,
                  fontSize: '82px',
                  letterSpacing: '0.01em',
                }}
              >
                {SCRAPBOOK_COPY.coverStroke1}
              </text>
            </g>

            {/* Stroke 2: Birthday */}
            <g transform="translate(495 268) rotate(-20)">
              <path
                d="M -318 -52 C -235 -88, -42 -94, 165 -86 C 266 -82, 336 -48, 338 -2 C 340 44, 282 82, 178 86 C 46 92, -146 88, -278 72 C -334 62, -362 4, -318 -52 Z"
                fill="url(#gouacheCoral)"
                opacity="0.96"
              />
              <path
                d="M -288 -28 C -190 -64, 30 -70, 218 -58 C 288 -52, 312 -14, 278 24 C 236 68, 66 72, -172 60 C -268 54, -326 8, -288 -28 Z"
                fill="#F7AEA0"
                opacity="0.4"
              />
              <text
                x="4"
                y="23"
                textAnchor="middle"
                fill="#190A0B"
                style={{
                  fontFamily: "'Fraunces', Georgia, serif",
                  fontStyle: 'italic',
                  fontWeight: 500,
                  fontSize: '84px',
                  letterSpacing: '0.01em',
                }}
              >
                {SCRAPBOOK_COPY.coverStroke2}
              </text>
            </g>

            {/* Stroke 3: Morgan! */}
            <g transform="translate(682 392) rotate(-20)">
              <path
                d="M -258 -48 C -192 -82, -38 -88, 128 -80 C 216 -76, 272 -44, 274 -2 C 276 42, 226 78, 136 82 C 22 88, -124 84, -228 68 C -278 58, -298 4, -258 -48 Z"
                fill="url(#gouacheCoral)"
                opacity="0.96"
              />
              <path
                d="M -232 -26 C -152 -60, 24 -64, 178 -54 C 234 -50, 252 -12, 224 22 C 188 64, 52 68, -142 56 C -218 50, -264 6, -232 -26 Z"
                fill="#F7AEA0"
                opacity="0.42"
              />
              <text
                x="2"
                y="23"
                textAnchor="middle"
                fill="#190A0B"
                style={{
                  fontFamily: "'Fraunces', Georgia, serif",
                  fontStyle: 'italic',
                  fontWeight: 500,
                  fontSize: '80px',
                  letterSpacing: '0.01em',
                }}
              >
                {SCRAPBOOK_COPY.coverStroke3}
              </text>
            </g>
          </g>
        </svg>
      </div>

      {/* Bottom-Left Anchored Torn Cream-Tan Parchment Scrap + 2-Tier Strawberry Cake */}
      <svg
        viewBox="0 460 530 565"
        preserveAspectRatio="xMinYMax meet"
        className="pointer-events-none absolute bottom-0 left-0 h-auto w-[min(64vw,430px)] max-h-[54dvh]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="candleHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF6B8" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#FFD27A" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFD27A" stopOpacity="0" />
          </radialGradient>
          <filter id="scrapDrop" x="-12%" y="-12%" width="128%" height="128%">
            <feDropShadow dx="4" dy="8" stdDeviation="10" floodColor="#5B1715" floodOpacity="0.28" />
          </filter>
        </defs>

        <g filter="url(#scrapDrop)">
          <path
            d="M -30 515 C 30 508, 92 522, 152 512 C 210 502, 266 476, 326 484 C 378 492, 412 528, 430 580 C 446 626, 488 666, 496 720 C 504 776, 466 826, 424 866 C 384 904, 344 956, 326 1030 L -30 1030 Z"
            fill="#E2CFC0"
          />
          <path
            d="M -20 530 C 38 525, 98 538, 156 528 C 212 518, 266 494, 320 502 C 368 508, 398 542, 414 588 C 430 632, 468 670, 476 720 C 482 770, 448 816, 408 854 C 368 892, 330 944, 314 1025 L -20 1025 Z"
            fill="#E8D7C9"
            opacity="0.7"
          />

          {/* Pair of glossy cherries with green stems */}
          <g transform="translate(68 625)">
            <path d="M -18 16 C -16 -6, -6 -20, 6 -28 C 12 -14, 18 -2, 22 14" fill="none" stroke="#3B5D32" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M 6 -28 C 18 -34, 28 -28, 22 -18 C 14 -16, 8 -20, 6 -28 Z" fill="#4C7A3E" />
            <circle cx="-18" cy="20" r="12" fill="#B1121B" />
            <circle cx="-22" cy="16" r="3" fill="#FFFFFF" opacity="0.65" />
            <circle cx="22" cy="18" r="12" fill="#C41620" />
            <circle cx="18" cy="14" r="3" fill="#FFFFFF" opacity="0.65" />
          </g>

          {/* 2-Tier Strawberry Birthday Cake */}
          <g transform="translate(178 796) rotate(-14)">
            <ellipse cx="0" cy="88" rx="94" ry="14" fill="#BFA491" opacity="0.55" />
            <rect x="-86" y="18" width="172" height="66" rx="14" fill="#FAF1EB" stroke="#E5CFC1" strokeWidth="2" />
            <ellipse cx="0" cy="18" rx="86" ry="13" fill="#FFF8F3" stroke="#E5CFC1" strokeWidth="2" />
            <path
              d="M -82 32 Q -62 50 -42 34 Q -22 50 0 34 Q 22 50 42 34 Q 62 50 82 32"
              fill="none"
              stroke="#B51B24"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {[-62, -22, 22, 62].map((bx) => (
              <g key={bx} transform={`translate(${bx} 52)`}>
                <circle cx="0" cy="0" r="4.5" fill="#C41B26" />
                <path d="M -7 12 Q 0 2 7 12" fill="none" stroke="#C41B26" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            ))}

            <rect x="-56" y="-42" width="112" height="56" rx="12" fill="#FFF6F0" stroke="#E5CFC1" strokeWidth="2" />
            <ellipse cx="0" cy="-42" rx="56" ry="10" fill="#FFFBF8" stroke="#E5CFC1" strokeWidth="2" />
            <path
              d="M -52 -28 Q -34 -12 -18 -26 Q 0 -10 18 -26 Q 34 -12 52 -28"
              fill="none"
              stroke="#B51B24"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            {[-34, 0, 34].map((tx) => (
              <circle key={tx} cx={tx} cy="-12" r="3.6" fill="#C41B26" />
            ))}

            {/* Single Glowing Lit Candle */}
            <g transform="translate(0 -44)">
              <rect x="-4.5" y="-52" width="9" height="54" rx="4" fill="#FDE6DD" stroke="#D76E6E" strokeWidth="1.8" />
              <path d="M -4 -36 L 4 -30 M -4 -20 L 4 -14 M -4 -4 L 4 2" stroke="#D94854" strokeWidth="2" />
              <line x1="0" y1="-52" x2="0" y2="-60" stroke="#3D1F1B" strokeWidth="2" strokeLinecap="round" />
              <circle cx="0" cy="-76" r="40" fill="url(#candleHalo)" />
              <g
                transform={`translate(0 -62) rotate(${flameTilt.toFixed(1)}) scale(${flameScaleX.toFixed(2)} ${flameScaleY.toFixed(2)})`}
              >
                <path d="M 0 -28 C 12 -12, 11 2, 0 4 C -11 2, -12 -12, 0 -28 Z" fill="#F68D2E" />
                <path d="M 0 -20 C 6 -10, 6 0, 0 2 C -6 0, -6 -10, 0 -20 Z" fill="#FFF4B8" />
              </g>
            </g>
          </g>

          {/* Crimson Starburst Action Lines around the Cake */}
          <g fill="#9F0E19">
            <path d="M 225 654 L 254 606 L 266 616 Z" />
            <path d="M 244 668 L 302 630 L 310 645 Z" />
            <path d="M 250 682 L 312 678 L 308 692 Z" />
            <path d="M 78 908 L 16 930 L 24 944 Z" />
            <path d="M 88 920 L 38 972 L 52 982 Z" />
            <path d="M 102 928 L 82 990 L 98 992 Z" />
          </g>

          {/* Tiny Floating Crimson Hearts on the Parchment Scrap */}
          {[
            { x: 112, y: 718, s: 0.72, r: -14 },
            { x: 274, y: 742, s: 0.78, r: 16 },
            { x: 282, y: 856, s: 0.9, r: -10 },
            { x: 46, y: 804, s: 0.64, r: 12 },
          ].map((h, i) => (
            <path
              key={i}
              transform={`translate(${h.x} ${h.y}) rotate(${h.r}) scale(${h.s})`}
              d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
              fill="#9E111B"
            />
          ))}
        </g>
      </svg>

      {/* Bottom-Right Anchored Plushie Brown Teddy Bear Hugging a Bright Red Heart */}
      <svg
        viewBox="0 0 360 390"
        preserveAspectRatio="xMaxYMax meet"
        className="pointer-events-none absolute bottom-2 right-2 h-auto w-[min(45vw,290px)] max-h-[44dvh] sm:bottom-5 sm:right-6"
        aria-hidden="true"
      >
        <defs>
          <filter id="plushShadow" x="-15%" y="-10%" width="130%" height="130%">
            <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#3A1010" floodOpacity="0.28" />
          </filter>
        </defs>

        <g
          filter="url(#plushShadow)"
          transform={`translate(185 ${(205 + teddyBounceY).toFixed(2)}) scale(1 ${teddyScaleY.toFixed(3)})`}
        >
          <circle cx="-78" cy="-114" r="36" fill="#5C342E" stroke="#42211C" strokeWidth="5" />
          <circle cx="-78" cy="-114" r="18" fill="#74443D" />
          <circle cx="78" cy="-114" r="36" fill="#5C342E" stroke="#42211C" strokeWidth="5" />
          <circle cx="78" cy="-114" r="18" fill="#74443D" />

          <ellipse cx="-58" cy="116" rx="46" ry="38" fill="#542E28" stroke="#42211C" strokeWidth="5" />
          <ellipse cx="58" cy="116" rx="46" ry="38" fill="#542E28" stroke="#42211C" strokeWidth="5" />

          <ellipse cx="0" cy="44" rx="96" ry="92" fill="#5C342E" stroke="#42211C" strokeWidth="5" />
          <ellipse cx="0" cy="-64" rx="92" ry="78" fill="#633832" stroke="#42211C" strokeWidth="5" />

          <ellipse cx="0" cy="-42" rx="30" ry="22" fill="#8B5A50" opacity="0.88" />
          <ellipse cx="0" cy="-49" rx="11" ry="8" fill="#23100E" />
          <path d="M -8 -36 Q 0 -29 8 -36" fill="none" stroke="#23100E" strokeWidth="3.2" strokeLinecap="round" />

          <circle cx="-36" cy="-70" r="10.5" fill="#180A09" />
          <circle cx="-39" cy="-73" r="3.2" fill="#FFFFFF" opacity="0.9" />
          <circle cx="36" cy="-70" r="10.5" fill="#180A09" />
          <circle cx="33" cy="-73" r="3.2" fill="#FFFFFF" opacity="0.9" />

          <ellipse cx="-54" cy="-54" rx="13" ry="7" fill="#D95E6B" opacity="0.35" />
          <ellipse cx="54" cy="-54" rx="13" ry="7" fill="#D95E6B" opacity="0.35" />

          <path
            d="M 0 112 C -68 68, -86 14, -44 -6 C -16 -18, 0 4, 0 16 C 0 4, 16 -18, 44 -6 C 86 14, 68 68, 0 112 Z"
            fill="#D11D1D"
            stroke="#9E0F12"
            strokeWidth="3.5"
          />
          <path
            d="M -38 10 C -48 16, -48 32, -36 44"
            fill="none"
            stroke="#F57A7A"
            strokeWidth="4.5"
            strokeLinecap="round"
            opacity="0.45"
          />

          <ellipse cx="-82" cy="36" rx="32" ry="24" transform="rotate(24 -82 36)" fill="#5C342E" stroke="#42211C" strokeWidth="4.5" />
          <ellipse cx="82" cy="36" rx="32" ry="24" transform="rotate(-24 82 36)" fill="#5C342E" stroke="#42211C" strokeWidth="4.5" />
        </g>
      </svg>
    </div>
  );
}

/* ============================================================================
   TRANSITION 1 (1.0s -> 2.5s): Pastel Pink Cloud & Sparkle Wipe
   ============================================================================ */

const CLOUD_BOKEH_DOTS = [
  { x: 110, y: 140, r: 8, o: 0.72 },
  { x: 245, y: 260, r: 5, o: 0.6 },
  { x: 380, y: 190, r: 10, o: 0.52 },
  { x: 525, y: 310, r: 6, o: 0.8 },
  { x: 690, y: 165, r: 9, o: 0.64 },
  { x: 840, y: 280, r: 7, o: 0.75 },
  { x: 165, y: 495, r: 11, o: 0.6 },
  { x: 310, y: 580, r: 6, o: 0.85 },
  { x: 470, y: 470, r: 13, o: 0.45 },
  { x: 635, y: 555, r: 8, o: 0.75 },
  { x: 785, y: 480, r: 10, o: 0.58 },
  { x: 905, y: 605, r: 6, o: 0.72 },
  { x: 135, y: 740, r: 7, o: 0.85 },
  { x: 265, y: 810, r: 12, o: 0.62 },
  { x: 410, y: 760, r: 8, o: 0.9 },
  { x: 560, y: 830, r: 10, o: 0.75 },
  { x: 715, y: 775, r: 7, o: 0.88 },
  { x: 855, y: 825, r: 11, o: 0.7 },
];

export function CloudSparkleWipe({
  progress,
  opacity = 1,
}: {
  progress: number;
  opacity?: number;
}) {
  // Sweeps from completely above (-106%) down to 0% with smooth opacity feathering
  const translateY = (progress - 1) * 106;

  return (
    <div
      data-testid="scrapbook-wipe-cloud"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-20 will-change-transform"
      style={{
        height: '122%',
        opacity,
        transform: `translate3d(0, ${translateY.toFixed(3)}%, 0)`,
      }}
    >
      <svg
        viewBox="0 0 1000 1220"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <defs>
          <filter id="cloudMistBlur" x="-10%" y="-10%" width="120%" height="125%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
          <linearGradient id="cloudBodyGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#EAC5D3" />
            <stop offset="82%" stopColor="#EAC5D3" />
            <stop offset="94%" stopColor="#F4DDE6" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>
        </defs>

        {/* Feathered misty white lower wave aura */}
        <path
          d="M -40 0 L 1040 0 L 1040 1040 C 940 1120, 845 1030, 745 1085 C 655 1135, 560 1035, 455 1090 C 350 1145, 255 1038, 155 1095 C 75 1138, 12 1082, -40 1055 Z"
          fill="#FFFFFF"
          opacity="0.88"
          filter="url(#cloudMistBlur)"
        />

        {/* Main pastel pink cloud curtain */}
        <path
          d="M -20 0 L 1020 0 L 1020 995 C 925 1068, 830 982, 730 1036 C 640 1084, 545 990, 445 1042 C 340 1096, 248 994, 150 1048 C 72 1090, 12 1040, -20 1018 Z"
          fill="url(#cloudBodyGrad)"
        />

        {/* Soft puffy translucent cloud billows along the wave rim */}
        <path
          d="M -20 970 C 60 1030, 140 970, 230 1015 C 325 1062, 415 975, 520 1022 C 625 1068, 725 972, 825 1018 C 905 1054, 965 995, 1020 980 L 1020 1025 C 930 1090, 835 1005, 735 1056 C 640 1104, 545 1012, 445 1062 C 340 1114, 245 1014, 148 1066 C 72 1106, 12 1058, -20 1036 Z"
          fill="#FFFFFF"
          opacity="0.72"
          filter="url(#cloudMistBlur)"
        />
      </svg>

      {/* Undistorted twinkling cream/white bokeh sparkles across full 100vw x 100dvh wipe */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-x-0 top-0 h-[84%] w-full"
      >
        {CLOUD_BOKEH_DOTS.map((d, idx) => (
          <g key={idx}>
            <circle cx={d.x} cy={d.y} r={d.r} fill="#FFFDF8" opacity={d.o} />
            {idx % 3 === 0 && (
              <path
                d={`M ${d.x} ${d.y - d.r * 1.9} L ${d.x + 2.5} ${d.y - 2.5} L ${d.x + d.r * 1.9} ${d.y} L ${d.x + 2.5} ${d.y + 2.5} L ${d.x} ${d.y + d.r * 1.9} L ${d.x - 2.5} ${d.y + 2.5} L ${d.x - d.r * 1.9} ${d.y} L ${d.x - 2.5} ${d.y - 2.5} Z`}
                fill="#FFFFFF"
                opacity="0.88"
              />
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

/* ============================================================================
   SCENES 2 & 3 SHARED BACKDROP (2.5s -> 8.9s): Blush Paper + Corner Hearts + Tulips
   ============================================================================ */

function RedTulipHead({ x, y, rotate, scale = 1 }: { x: number; y: number; rotate: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      {/* Back center petal */}
      <path
        d="M 0 -46 C 22 -28, 22 10, 0 22 C -22 10, -22 -28, 0 -46 Z"
        fill="#A10B14"
      />
      {/* Left tulip petal */}
      <path
        d="M -2 22 C -34 12, -38 -26, -16 -44 C -4 -26, -2 -2, -2 22 Z"
        fill="#C6151F"
      />
      {/* Right tulip petal */}
      <path
        d="M 2 22 C 34 12, 38 -26, 16 -44 C 4 -26, 2 -2, 2 22 Z"
        fill="#D7222B"
      />
      {/* Soft inner petal highlight */}
      <path
        d="M 0 14 C -10 -4, -10 -24, 0 -36 C 8 -22, 8 -4, 0 14 Z"
        fill="#EA4E4E"
        opacity="0.45"
      />
    </g>
  );
}

export function TulipEnvelopeBackdrop({
  elapsedMs,
  opacity,
}: {
  elapsedMs: number;
  opacity: number;
}) {
  const sway = Math.sin(elapsedMs * 0.002) * 1.4;

  return (
    <div
      data-testid="scrapbook-tulip-backdrop"
      className="absolute inset-0 overflow-hidden"
      style={{
        backgroundColor: '#EAC5D3',
        backgroundImage:
          'radial-gradient(circle at 50% 50%, rgba(242, 212, 223, 0.72) 0%, rgba(234, 197, 211, 0) 68%)',
        opacity,
      }}
    >
      {/* Subtle pale cream torn-paper perimeter halo tracing actual viewport */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-[28px] border-[10px] border-[#F8E7EE]/55 sm:inset-5 sm:border-[14px]"
      />

      {/* TOP-LEFT CORNER: Torn Cream Parchment Scrap + Crimson Heart */}
      <svg
        viewBox="0 0 210 210"
        className="pointer-events-none absolute left-0 top-0 h-auto w-[min(34vw,190px)]"
        aria-hidden="true"
      >
        <path
          d="M 0 0 L 155 0 C 130 56, 92 110, 52 156 C 30 180, 12 192, 0 200 Z"
          fill="#DECFC2"
        />
        <path
          transform="translate(42 52) rotate(-14) scale(1.7)"
          d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
          fill="#B61C1C"
        />
      </svg>

      {/* TOP-RIGHT CORNER: Torn Cream Parchment Scrap + Crimson Hearts */}
      <svg
        viewBox="0 0 240 250"
        className="pointer-events-none absolute right-0 top-0 h-auto w-[min(36vw,210px)]"
        aria-hidden="true"
      >
        <path
          d="M 35 0 L 240 0 L 240 235 C 192 204, 146 162, 106 112 C 76 74, 50 38, 35 0 Z"
          fill="#DECFC2"
        />
        <path
          transform="translate(184 52) rotate(16) scale(2.15)"
          d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
          fill="#C2241F"
        />
        <path
          transform="translate(196 164) rotate(-8) scale(1.5)"
          d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
          fill="#B41B19"
        />
      </svg>

      {/* TOP-RIGHT EDGE: Hand-Painted Red Tulips curving inward */}
      <svg
        viewBox="560 0 440 360"
        preserveAspectRatio="xMaxYMin meet"
        className="pointer-events-none absolute right-0 top-0 h-auto w-[min(56vw,340px)] max-h-[38dvh]"
        aria-hidden="true"
      >
        <g transform={`rotate(${sway.toFixed(2)} 880 75)`}>
          <path d="M 872 68 C 814 134, 748 172, 656 184" fill="none" stroke="#1D4428" strokeWidth="7" strokeLinecap="round" />
          <path d="M 872 68 C 834 142, 808 202, 782 268" fill="none" stroke="#1D4428" strokeWidth="7" strokeLinecap="round" />
          <path d="M 870 74 C 802 104, 732 108, 672 92 C 734 98, 796 94, 870 74 Z" fill="#1E4A2B" />
          <path d="M 872 78 C 874 154, 872 212, 882 266 C 852 214, 850 156, 872 78 Z" fill="#1A3F24" />
          <RedTulipHead x={636} y={188} rotate={-96} scale={1.18} />
          <RedTulipHead x={776} y={288} rotate={-166} scale={1.16} />
        </g>
      </svg>

      {/* MIDDLE-LEFT EDGE: Hand-Painted Red Tulips curving inward */}
      <svg
        viewBox="0 420 245 310"
        preserveAspectRatio="xMinYMid meet"
        className="pointer-events-none absolute left-0 top-[47%] h-auto w-[min(36vw,235px)] max-h-[38dvh] -translate-y-1/2"
        aria-hidden="true"
      >
        <g transform={`rotate(${(-sway).toFixed(2)} 10 660)`}>
          <path d="M -12 678 C 36 626, 62 572, 76 498" fill="none" stroke="#1D4428" strokeWidth="7" strokeLinecap="round" />
          <path d="M -8 674 C 52 650, 102 628, 152 602" fill="none" stroke="#1D4428" strokeWidth="6.5" strokeLinecap="round" />
          <path d="M 2 670 C 56 668, 106 672, 154 690 C 102 686, 52 682, 2 670 Z" fill="#1E4A2B" />
          <path d="M 10 658 C 12 606, 18 552, 32 512 C 26 566, 22 612, 10 658 Z" fill="#1A3F24" />
          <RedTulipHead x={78} y={482} rotate={4} scale={1.2} />
          <RedTulipHead x={168} y={596} rotate={66} scale={1.0} />
        </g>
      </svg>

      {/* BOTTOM-LEFT CORNER: Torn Cream Parchment Scrap + Crimson Hearts */}
      <svg
        viewBox="0 730 340 270"
        className="pointer-events-none absolute bottom-0 left-0 h-auto w-[min(48vw,290px)]"
        aria-hidden="true"
      >
        <path
          d="M 0 745 C 62 768, 126 812, 186 864 C 236 908, 286 958, 326 1000 L 0 1000 Z"
          fill="#DECFC2"
        />
        <path
          transform="translate(106 906) rotate(-12) scale(3.15)"
          d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
          fill="#B91D1B"
        />
        <path
          transform="translate(216 958) rotate(14) scale(1.85)"
          d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
          fill="#C72A24"
        />
      </svg>

      {/* BOTTOM-RIGHT CORNER: Torn Cream Parchment Scrap + Crimson Heart */}
      <svg
        viewBox="780 750 220 250"
        className="pointer-events-none absolute bottom-0 right-0 h-auto w-[min(34vw,200px)]"
        aria-hidden="true"
      >
        <path
          d="M 1000 760 L 1000 1000 L 795 1000 C 824 950, 868 898, 916 848 C 948 814, 976 786, 1000 760 Z"
          fill="#DECFC2"
        />
        <path
          transform="translate(955 928) rotate(-10) scale(1.75)"
          d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
          fill="#B91D1B"
        />
      </svg>
    </div>
  );
}

/* ============================================================================
   SCENE 2 (2.5s -> 5.8s): Vintage Wax-Sealed Envelope & Countdown
   ============================================================================ */

export function VintageWaxEnvelope({
  scale,
  opacity,
  countdownLabel,
  countdownBeatProgress,
}: {
  scale: number;
  opacity: number;
  countdownLabel: string | null;
  countdownBeatProgress: number;
}) {
  // Crisp pop-in curve for each countdown beat
  const beatIn = Math.min(1, countdownBeatProgress / 0.28);
  const beatPopScale = 0.8 + 0.2 * (1 - Math.pow(1 - beatIn, 3));
  const beatFadeOut = countdownBeatProgress > 0.84 ? (1 - countdownBeatProgress) / 0.16 : 1;
  const beatOpacity = Math.min(1, beatIn * 1.15) * beatFadeOut;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
      {/* Centered Responsive Safe-Zone (max-w-[440px]) */}
      <div className="relative aspect-square w-[min(92vw,440px)] max-h-[78dvh]">
        {/* Top-Left Dark Burgundy Italic Serif Countdown Beat */}
        {countdownLabel && (
          <div
            data-testid="scrapbook-countdown-beat"
            className="absolute left-[18%] top-[14%] z-20 origin-center select-none will-change-transform"
            style={{
              opacity: beatOpacity,
              transform: `translate3d(-50%, -50%, 0) scale(${beatPopScale.toFixed(3)})`,
            }}
          >
            <span
              className="block leading-none tracking-tight text-[#6B121C]"
              style={{
                fontFamily: "'Fraunces', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 500,
                fontSize: 'clamp(34px, 9vmin, 62px)',
                textShadow: '0 2px 10px rgba(107, 18, 28, 0.14)',
              }}
            >
              {countdownLabel}
            </span>
          </div>
        )}

        {/* Centered Warm Beige Vintage Envelope + Glossy Crimson 'M' Wax Seal */}
        <svg
          data-testid="scrapbook-wax-envelope"
          viewBox="150 230 700 540"
          className="h-full w-full will-change-transform"
          style={{
            opacity,
            transform: `scale3d(${scale.toFixed(4)}, ${scale.toFixed(4)}, 1)`,
          }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="envBody" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#DECBB8" />
              <stop offset="55%" stopColor="#D7C2AE" />
              <stop offset="100%" stopColor="#CBB39C" />
            </linearGradient>
            <linearGradient id="envTopFlap" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#E1D0BE" />
              <stop offset="100%" stopColor="#CCB49E" />
            </linearGradient>
            <radialGradient id="waxSealGrad" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#C8343B" />
              <stop offset="45%" stopColor="#961B22" />
              <stop offset="100%" stopColor="#660E14" />
            </radialGradient>
            <filter id="envDrop" x="-10%" y="-10%" width="120%" height="125%">
              <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#7A4C58" floodOpacity="0.26" />
            </filter>
            <filter id="waxDrop" x="-20%" y="-20%" width="140%" height="145%">
              <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#4E0D12" floodOpacity="0.35" />
            </filter>
          </defs>

          <g filter="url(#envDrop)">
            <path
              d="M 218 338 C 218 328, 228 320, 242 320 L 758 320 C 772 320, 782 328, 782 338 L 782 642 C 782 670, 758 692, 728 692 L 272 692 C 242 692, 218 670, 218 642 Z"
              fill="url(#envBody)"
              stroke="#BBA18A"
              strokeWidth="3"
            />
            <path
              d="M 232 672 L 442 522 M 768 672 L 558 522"
              stroke="#B69B84"
              strokeWidth="3.5"
              opacity="0.55"
              strokeLinecap="round"
            />
            <path
              d="M 222 330 L 478 552 C 490 562, 510 562, 522 552 L 778 330 Z"
              fill="#AE917A"
              opacity="0.34"
              transform="translate(0 8)"
            />
            <path
              d="M 224 326 C 230 321, 238 320, 248 320 L 752 320 C 762 320, 770 321, 776 326 L 520 546 C 508 556, 492 556, 480 546 Z"
              fill="url(#envTopFlap)"
              stroke="#B89E87"
              strokeWidth="2.6"
            />
          </g>

          <g filter="url(#waxDrop)" transform="translate(500 554)">
            <path
              d="M -3 -54 C 24 -58, 52 -38, 52 -8 C 54 22, 34 54, 4 56 C -26 58, -54 34, -52 2 C -50 -28, -32 -50, -3 -54 Z"
              fill="url(#waxSealGrad)"
            />
            <circle cx="0" cy="0" r="39" fill="none" stroke="#6B0E14" strokeWidth="3.5" opacity="0.58" />
            <circle cx="-1" cy="-1" r="36" fill="none" stroke="#DF5B61" strokeWidth="1.6" opacity="0.36" />
            <path
              d="M -26 -24 C -16 -36, 0 -40, 14 -34"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.28"
            />
            <text
              x="0"
              y="14"
              textAnchor="middle"
              fill="#56090E"
              opacity="0.88"
              style={{
                fontFamily: "'Fraunces', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 600,
                fontSize: '42px',
              }}
            >
              {SCRAPBOOK_COPY.waxSealMonogram}
            </text>
            <text
              x="-1"
              y="13"
              textAnchor="middle"
              fill="#C73840"
              opacity="0.5"
              style={{
                fontFamily: "'Fraunces', Georgia, serif",
                fontStyle: 'italic',
                fontWeight: 600,
                fontSize: '42px',
              }}
            >
              {SCRAPBOOK_COPY.waxSealMonogram}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}

/* ============================================================================
   SCENE 3 (5.8s -> 7.5s): Vintage Torn Parchment Note Reveal
   ============================================================================ */

export function TornParchmentNote({
  unfoldProgress,
  textOpacity,
}: {
  unfoldProgress: number;
  textOpacity: number;
}) {
  const noteScale = 0.94 + 0.06 * unfoldProgress;
  const noteLiftY = (1 - unfoldProgress) * 10;

  return (
    <div
      data-testid="scrapbook-parchment-note"
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-5"
    >
      {/* Centered Responsive Safe-Zone (max-w-[440px]) */}
      <div
        className="relative flex w-[min(86vw,440px)] max-h-[76dvh] flex-col items-center justify-center px-9 py-12 text-center will-change-transform sm:px-12 sm:py-14"
        style={{
          aspectRatio: '760 / 840',
          opacity: unfoldProgress,
          transform: `translate3d(0, ${noteLiftY.toFixed(2)}px, 0) scale3d(${noteScale.toFixed(4)}, ${noteScale.toFixed(4)}, 1)`,
        }}
      >
        {/* Torn-edge warm parchment sheet SVG */}
        <svg
          viewBox="0 0 760 840"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="parchmentSheet" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#DAC6B4" />
              <stop offset="50%" stopColor="#D5C0AE" />
              <stop offset="100%" stopColor="#C9B09B" />
            </linearGradient>
            <radialGradient id="parchmentVignette" cx="50%" cy="50%" r="58%">
              <stop offset="68%" stopColor="#D5C0AE" stopOpacity="0" />
              <stop offset="100%" stopColor="#9E7F66" stopOpacity="0.46" />
            </radialGradient>
            <filter id="parchmentSoft" x="-8%" y="-8%" width="116%" height="116%">
              <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#784C57" floodOpacity="0.28" />
            </filter>
          </defs>

          <path
            filter="url(#parchmentSoft)"
            d="M 28 24 C 120 12, 240 22, 378 14 C 520 8, 635 20, 732 22 C 746 140, 740 310, 748 440 C 742 580, 750 710, 734 818 C 625 830, 492 818, 376 826 C 245 832, 130 820, 26 816 C 14 690, 22 540, 14 410 C 20 270, 12 135, 28 24 Z"
            fill="#BA9F87"
            opacity="0.88"
          />

          <path
            d="M 40 36 C 132 26, 246 34, 380 28 C 516 22, 626 32, 720 34 C 732 146, 726 312, 734 438 C 728 574, 734 700, 720 804 C 618 814, 490 804, 376 812 C 250 818, 138 806, 38 802 C 28 682, 34 536, 28 410 C 34 274, 26 144, 40 36 Z"
            fill="url(#parchmentSheet)"
          />
          <path
            d="M 40 36 C 132 26, 246 34, 380 28 C 516 22, 626 32, 720 34 C 732 146, 726 312, 734 438 C 728 574, 734 700, 720 804 C 618 814, 490 804, 376 812 C 250 818, 138 806, 38 802 C 28 682, 34 536, 28 410 C 34 274, 26 144, 40 36 Z"
            fill="url(#parchmentVignette)"
          />
        </svg>

        {/* Warm Platonic Birthday Note Copy */}
        <div
          className="relative z-10 flex flex-col items-center px-2"
          style={{ opacity: textOpacity }}
        >
          <span
            aria-hidden="true"
            className="mb-3 text-[#961B22] opacity-80"
            style={{ fontSize: 'clamp(16px, 3vmin, 24px)' }}
          >
            ✦
          </span>
          <h2
            className="text-balance font-semibold leading-snug text-[#3B171D]"
            style={{
              fontFamily: "'Fraunces', Georgia, serif",
              fontStyle: 'italic',
              fontSize: 'clamp(20px, 4.6vmin, 32px)',
            }}
          >
            {SCRAPBOOK_COPY.noteHeading}
          </h2>
          <p
            className="mt-4 max-w-[24ch] text-balance leading-relaxed text-[#4E242B]"
            style={{
              fontFamily: "'Fraunces', Georgia, serif",
              fontSize: 'clamp(14px, 2.8vmin, 20px)',
            }}
          >
            {SCRAPBOOK_COPY.noteBody}
          </p>
          <svg
            viewBox="0 0 64 28"
            className="mt-5 h-5 w-12 opacity-80"
            aria-hidden="true"
          >
            <path
              d="M 4 14 Q 18 14 24 14 M 40 14 Q 46 14 60 14"
              stroke="#961B22"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.5"
            />
            <path
              transform="translate(32 14) scale(0.55)"
              d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
              fill="#961B22"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   TRANSITION 2 (7.2s -> 8.9s): Deep Crimson Torn-Paper Wipe
   ============================================================================ */

export function CrimsonTornWipe({
  progress,
  opacity = 1,
}: {
  progress: number;
  opacity?: number;
}) {
  const translateY = (progress - 1) * 108;

  return (
    <div
      data-testid="scrapbook-wipe-crimson"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-20 will-change-transform"
      style={{
        height: '118%',
        opacity,
        transform: `translate3d(0, ${translateY.toFixed(3)}%, 0)`,
      }}
    >
      <svg
        viewBox="0 0 1000 1180"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <defs>
          <filter id="crimsonTearShadow" x="-5%" y="-5%" width="110%" height="115%">
            <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#3A0303" floodOpacity="0.45" />
          </filter>
        </defs>

        {/* Darker deckled paper edge peeking underneath */}
        <path
          d="M 0 0 L 1000 0 L 1000 1072 L 968 1082 L 932 1068 L 892 1088 L 854 1074 L 810 1094 L 774 1078 L 732 1092 L 690 1072 L 648 1090 L 606 1074 L 560 1096 L 518 1076 L 474 1092 L 432 1072 L 386 1094 L 344 1076 L 300 1088 L 258 1070 L 214 1092 L 172 1074 L 128 1090 L 84 1074 L 40 1088 L 0 1072 Z"
          fill="#6B0606"
          filter="url(#crimsonTearShadow)"
        />

        {/* Primary Rich Crimson Torn Paper Sheet */}
        <path
          d="M 0 0 L 1000 0 L 1000 1062 L 976 1070 L 952 1058 L 926 1072 L 896 1062 L 866 1078 L 838 1064 L 808 1076 L 780 1060 L 748 1074 L 718 1064 L 688 1078 L 656 1062 L 626 1074 L 594 1060 L 562 1076 L 532 1064 L 502 1078 L 468 1060 L 438 1074 L 406 1062 L 376 1078 L 344 1060 L 312 1074 L 282 1062 L 250 1076 L 220 1060 L 188 1074 L 156 1062 L 126 1078 L 94 1060 L 64 1074 L 32 1062 L 0 1070 Z"
          fill="#8F0B0B"
        />
      </svg>
    </div>
  );
}

/* ============================================================================
   SCENE 4 (8.9s -> 13.1s): Retro Silver Canon Digicam Photo-Dump
   ============================================================================ */

const CRIMSON_BG_HEARTS = [
  { x: 64, y: 122, r: -18, s: 1.85, p: 0.2 },
  { x: 222, y: 48, r: 12, s: 1.55, p: 1.1 },
  { x: 392, y: 138, r: -24, s: 1.75, p: 2.0 },
  { x: 562, y: 42, r: -16, s: 1.7, p: 2.8 },
  { x: 752, y: 128, r: 18, s: 1.85, p: 0.6 },
  { x: 924, y: 204, r: 22, s: 1.8, p: 1.9 },
  { x: 240, y: 238, r: -10, s: 1.6, p: 3.1 },
  { x: 908, y: 444, r: -14, s: 2.1, p: 0.9 },
  { x: 92, y: 608, r: 16, s: 2.05, p: 2.4 },
  { x: 432, y: 786, r: -18, s: 1.95, p: 1.3 },
  { x: 696, y: 784, r: 14, s: 1.9, p: 0.4 },
  { x: 904, y: 722, r: -12, s: 1.75, p: 2.9 },
  { x: 68, y: 888, r: 10, s: 1.85, p: 1.6 },
  { x: 248, y: 928, r: -20, s: 1.75, p: 0.8 },
  { x: 576, y: 912, r: 18, s: 1.7, p: 2.2 },
  { x: 896, y: 942, r: -15, s: 1.85, p: 3.4 },
  { x: 74, y: 368, r: -22, s: 1.65, p: 1.5 },
  { x: 540, y: 196, r: 12, s: 1.5, p: 2.6 },
];

interface CrimsonDigicamSceneProps {
  elapsedMs: number;
  entranceProgress: number;
  photoIndex: number;
  photoSlotProgress: number;
  shutterFlashOpacity: number;
  canonTapPulse?: number;
}

export function CrimsonDigicamScene({
  elapsedMs,
  entranceProgress,
  photoIndex,
  photoSlotProgress,
  shutterFlashOpacity,
  canonTapPulse = 0,
}: CrimsonDigicamSceneProps) {
  const sec = elapsedMs / 1000;
  const activePhoto = SCRAPBOOK_CANON_PHOTOS[photoIndex] ?? SCRAPBOOK_CANON_PHOTOS[0];
  // Smooth cubic-bezier scale-in from 0.93 -> 1.0 + gentle tactile shutter micro-pulse on tap
  const tapDip = canonTapPulse > 0 ? Math.sin(clampUnit(canonTapPulse) * Math.PI) * 0.024 : 0;
  const camScale = (0.93 + 0.07 * entranceProgress) * (1 - tapDip);
  const camFloatY = Math.sin(sec * 2.1) * 3;
  // Gentle slow Ken Burns settle from 1.04 -> 1.0 over each 1.4s photo slot
  const photoZoom = 1.04 - 0.04 * cubicBezierEaseOut(photoSlotProgress);

  return (
    <div
      data-testid="scrapbook-scene-digicam"
      className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[#8F0B0B]"
    >
      {/* Scattered hand-painted cream-peach hearts gently bobbing across full 100vw x 100dvh */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {CRIMSON_BG_HEARTS.map((h, idx) => {
          const dy = Math.sin(sec * 2.2 + h.p) * 5;
          const op = 0.86 + Math.sin(sec * 2.8 + h.p) * 0.12;
          return (
            <path
              key={idx}
              transform={`translate(${h.x} ${(h.y + dy).toFixed(1)}) rotate(${h.r}) scale(${h.s})`}
              d="M 0 12 C -14 2, -16 -10, -7 -13 C -2 -15, 0 -9, 0 -6 C 0 -9, 2 -15, 7 -13 C 16 -10, 14 2, 0 12 Z"
              fill="#F7D9C4"
              opacity={op.toFixed(2)}
            />
          );
        })}
      </svg>

      {/* Center Retro Silver Canon Digicam (Back View, balanced around strict 1:1 square LCD) */}
      <div
        data-testid="scrapbook-canon-camera"
        role="button"
        tabIndex={0}
        aria-label="Advance Canon birthday photo"
        className="relative z-10 cursor-pointer will-change-transform"
        style={{
          width: 'min(88vw, 620px, calc(68dvh * 1.52))',
          aspectRatio: '760 / 500',
          transform: `translate3d(0, ${camFloatY.toFixed(2)}px, 0) rotate(-5.5deg) scale3d(${camScale.toFixed(4)}, ${camScale.toFixed(4)}, 1)`,
          opacity: clampUnit(entranceProgress * 1.35),
        }}
      >
        {/* Layered Metallic Silver Camera Body SVG (760x500 with 316x316 exact square LCD opening) */}
        <svg
          viewBox="0 0 760 500"
          className="h-full w-full drop-shadow-[0_22px_28px_rgba(32,2,2,0.52)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="canonMetalBody" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#DFDFDA" />
              <stop offset="28%" stopColor="#C8C8C4" />
              <stop offset="72%" stopColor="#AEADA7" />
              <stop offset="100%" stopColor="#8F8E88" />
            </linearGradient>
            <linearGradient id="canonTopRim" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ECECE8" />
              <stop offset="100%" stopColor="#A9A8A2" />
            </linearGradient>
            <linearGradient id="canonBezel" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7A7B77" />
              <stop offset="50%" stopColor="#B8B8B3" />
              <stop offset="100%" stopColor="#656662" />
            </linearGradient>
            <radialGradient id="dpadMetal" cx="42%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#EAEAE6" />
              <stop offset="55%" stopColor="#C2C1BC" />
              <stop offset="86%" stopColor="#9B9A94" />
              <stop offset="100%" stopColor="#7A7973" />
            </radialGradient>
            <radialGradient id="viewfinderGlass" cx="40%" cy="35%" r="60%">
              <stop offset="0%" stopColor="#354656" />
              <stop offset="55%" stopColor="#16181D" />
              <stop offset="100%" stopColor="#090A0D" />
            </radialGradient>
          </defs>

          {/* Top Shutter / Zoom Cylinder Bump (upper-right) */}
          <rect x="520" y="14" width="114" height="32" rx="10" fill="url(#canonTopRim)" stroke="#82827C" strokeWidth="2" />
          {[536, 548, 560, 572, 584, 596, 608, 620].map((rx) => (
            <line key={rx} x1={rx} y1="18" x2={rx} y2="34" stroke="#7E7E78" strokeWidth="1.6" opacity="0.6" />
          ))}

          {/* Main Brushed Silver Camera Chassis */}
          <rect
            x="16"
            y="38"
            width="728"
            height="444"
            rx="34"
            fill="url(#canonMetalBody)"
            stroke="#73726C"
            strokeWidth="3"
          />
          {/* Subtle inner metallic highlight rim */}
          <rect
            x="22"
            y="44"
            width="716"
            height="432"
            rx="30"
            fill="none"
            stroke="#F4F4F0"
            strokeWidth="2.5"
            opacity="0.58"
          />

          {/* Top Viewfinder Lens Housing (balanced right of the square LCD bezel) */}
          <rect x="414" y="50" width="84" height="62" rx="18" fill="#9A9A94" stroke="#6E6E68" strokeWidth="2.5" />
          <circle cx="456" cy="81" r="23" fill="url(#viewfinderGlass)" stroke="#404247" strokeWidth="4" />
          <circle cx="449" cy="74" r="6" fill="#77B6D9" opacity="0.45" />
          <circle cx="463" cy="87" r="2.8" fill="#B5E5C8" opacity="0.4" />
          {/* Two tiny LED status indicators beside viewfinder */}
          <circle cx="510" cy="73" r="4.5" fill="#4B4C48" />
          <circle cx="510" cy="89" r="4.5" fill="#5A9F64" opacity="0.88" />

          {/* Top-Right Mode Switch Panel */}
          <rect x="530" y="52" width="150" height="58" rx="14" fill="#B3B2AC" stroke="#7F7F79" strokeWidth="2" />
          <rect x="566" y="62" width="76" height="24" rx="8" fill="#D4D3CE" stroke="#787872" strokeWidth="1.8" />
          <rect x="598" y="65" width="38" height="18" rx="5" fill="#8E8D87" />
          {/* Tiny playback / camera symbols */}
          <path d="M 547 99 L 558 94 L 558 104 Z" fill="#3B6299" />
          <rect x="596" y="93" width="14" height="10" rx="2" fill="#B82A2A" />
          <circle cx="603" cy="98" r="2.6" fill="#E8E8E4" />
          <circle cx="656" cy="98" r="4.5" fill="#424340" />

          {/* Tiny Speaker Perforation Dots */}
          {[
            [612, 162], [628, 162], [644, 162],
            [604, 178], [620, 178], [636, 178], [652, 178],
            [612, 194], [628, 194], [644, 194],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="3.4" fill="#3D3E3A" />
          ))}

          {/* Small Print / Share Round Button (upper-right of square LCD) */}
          <circle cx="462" cy="176" r="26" fill="url(#dpadMetal)" stroke="#75746E" strokeWidth="2.4" />
          <rect x="451" y="168" width="22" height="15" rx="3" fill="none" stroke="#3E6EA8" strokeWidth="2.4" />

          {/* Iconic Circular Metallic D-Pad Wheel */}
          <g transform="translate(572 308)">
            <circle cx="0" cy="0" r="96" fill="#8C8B85" stroke="#62615C" strokeWidth="2.5" />
            <circle cx="0" cy="0" r="86" fill="url(#dpadMetal)" stroke="#76756F" strokeWidth="2.2" />
            <line x1="-60" y1="-60" x2="-36" y2="-36" stroke="#85847E" strokeWidth="1.5" opacity="0.65" />
            <line x1="60" y1="-60" x2="36" y2="-36" stroke="#85847E" strokeWidth="1.5" opacity="0.65" />
            <line x1="-60" y1="60" x2="-36" y2="36" stroke="#85847E" strokeWidth="1.5" opacity="0.65" />
            <line x1="60" y1="60" x2="36" y2="36" stroke="#85847E" strokeWidth="1.5" opacity="0.65" />

            <text x="0" y="-56" textAnchor="middle" fill="#323330" style={{ fontSize: '15px', fontWeight: 700, fontFamily: 'sans-serif' }}>
              ISO
            </text>
            <path d="M 58 -12 L 50 2 L 58 2 L 52 14 L 66 -2 L 58 -2 Z" fill="#323330" />
            <circle cx="0" cy="62" r="8" fill="none" stroke="#323330" strokeWidth="2.2" />
            <line x1="0" y1="62" x2="4" y2="57" stroke="#323330" strokeWidth="2" strokeLinecap="round" />
            <circle cx="-60" cy="0" r="6" fill="none" stroke="#323330" strokeWidth="2.2" />
            <circle cx="-60" cy="0" r="2" fill="#323330" />

            <circle cx="0" cy="0" r="38" fill="url(#canonTopRim)" stroke="#686762" strokeWidth="2.6" />
            <text x="0" y="-5" textAnchor="middle" fill="#2A2B28" style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'sans-serif' }}>
              FUNC.
            </text>
            <text x="0" y="12" textAnchor="middle" fill="#2A2B28" style={{ fontSize: '13px', fontWeight: 800, fontFamily: 'sans-serif' }}>
              SET
            </text>
          </g>

          {/* Bottom-Right DISP. and MENU Round Silver Buttons */}
          <g transform="translate(514 438)">
            <circle cx="0" cy="0" r="26" fill="url(#dpadMetal)" stroke="#75746E" strokeWidth="2.4" />
            <text x="0" y="4" textAnchor="middle" fill="#2E2F2C" style={{ fontSize: '11px', fontWeight: 700, fontFamily: 'sans-serif' }}>
              DISP.
            </text>
          </g>
          <g transform="translate(626 438)">
            <circle cx="0" cy="0" r="26" fill="url(#dpadMetal)" stroke="#75746E" strokeWidth="2.4" />
            <text x="0" y="4" textAnchor="middle" fill="#2E2F2C" style={{ fontSize: '11px', fontWeight: 700, fontFamily: 'sans-serif' }}>
              MENU
            </text>
          </g>

          {/* Left Beveled Square LCD Screen Housing Frame (348x376 enclosing 316x316 exact 1:1 LCD) */}
          <rect
            x="40"
            y="96"
            width="348"
            height="376"
            rx="18"
            fill="url(#canonBezel)"
            stroke="#646561"
            strokeWidth="2.5"
          />
          <rect
            x="56"
            y="142"
            width="316"
            height="316"
            rx="8"
            fill="#171718"
            stroke="#444542"
            strokeWidth="2"
          />

          {/* Crisp Canon Wordmark centered directly above 1:1 LCD */}
          <text
            x="214"
            y="128"
            textAnchor="middle"
            fill="#1D1E1D"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 700,
              fontSize: '27px',
              letterSpacing: '-0.015em',
            }}
          >
            {SCRAPBOOK_COPY.digicamBrand}
          </text>
        </svg>

        {/* Strict 1:1 Square LCD Photo Slideshow Overlay (exact 5 photos from public/) */}
        <div
          data-testid="scrapbook-digicam-lcd"
          data-photo-src={activePhoto.src}
          className="absolute bg-[#141416] shadow-[inset_0_0_12px_rgba(0,0,0,0.65)]"
          style={{
            left: '7.3684%',
            top: '28.4%',
            height: '63.2%',
            aspectRatio: '1 / 1',
            overflow: 'hidden',
            borderRadius: '6px',
          }}
        >
          {SCRAPBOOK_CANON_PHOTOS.map((photo, idx) => {
            const isActive = idx === photoIndex;
            return (
              <img
                key={photo.src}
                src={photo.src}
                alt={photo.alt}
                data-active={isActive ? 'true' : 'false'}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full will-change-transform"
                style={{
                  objectFit: 'cover',
                  objectPosition: 'center',
                  opacity: isActive ? 1 : 0,
                  transform: isActive
                    ? `scale3d(${photoZoom.toFixed(4)}, ${photoZoom.toFixed(4)}, 1)`
                    : 'scale3d(1.04, 1.04, 1)',
                  zIndex: isActive ? 2 : 1,
                }}
              />
            );
          })}

          {/* Subtle glossy LCD glass sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 42%, rgba(20,10,16,0.12) 100%)',
            }}
          />

          {/* Retro Digicam Orange-Gold OSD Date Stamp (zero dashes!) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 right-2 z-10 font-mono text-[9px] font-bold tracking-[0.12em] text-[#FFCA6B] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:text-[11px]"
          >
            {SCRAPBOOK_COPY.digicamDateStamp}
          </div>

          {/* Crisp White Shutter Flash Overlay (opacity 0.45 -> 0 over 140ms) */}
          {shutterFlashOpacity > 0.005 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 bg-white"
              style={{ opacity: shutterFlashOpacity }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   SCENE 5 (13.1s -> 14.8s): Clean, Warm Pastel Celebratory Finale
   ============================================================================ */

const FINALE_BOKEH_ORBS = [
  { x: 110, y: 820, r: 24, color: '#F6D48B', speed: 52, phase: 0.2, opacity: 0.36 },
  { x: 235, y: 900, r: 16, color: '#F8BDD4', speed: 64, phase: 1.4, opacity: 0.44 },
  { x: 375, y: 760, r: 30, color: '#FBE1A4', speed: 40, phase: 2.3, opacity: 0.28 },
  { x: 540, y: 880, r: 20, color: '#F6B8CF', speed: 58, phase: 0.9, opacity: 0.4 },
  { x: 690, y: 810, r: 28, color: '#F4CE80', speed: 46, phase: 3.1, opacity: 0.34 },
  { x: 855, y: 890, r: 18, color: '#F7BED6', speed: 68, phase: 1.9, opacity: 0.42 },
  { x: 165, y: 310, r: 14, color: '#F5D185', speed: 36, phase: 2.7, opacity: 0.34 },
  { x: 820, y: 270, r: 22, color: '#F9C4D9', speed: 34, phase: 0.5, opacity: 0.36 },
  { x: 475, y: 210, r: 15, color: '#F5D58E', speed: 42, phase: 1.7, opacity: 0.34 },
];

const FINALE_CONFETTI = [
  { x: 155, y: 240, w: 18, h: 8, color: '#F4A6C1', rot: -24, phase: 0.3 },
  { x: 310, y: 175, w: 14, h: 14, color: '#F3CD79', rot: 45, phase: 1.2 },
  { x: 705, y: 185, w: 18, h: 8, color: '#D7B7F4', rot: 22, phase: 2.1 },
  { x: 850, y: 295, w: 15, h: 7, color: '#F9BE9F', rot: -32, phase: 0.8 },
  { x: 135, y: 695, w: 16, h: 7, color: '#D8B9F5', rot: 28, phase: 1.7 },
  { x: 285, y: 785, w: 12, h: 12, color: '#F6B1C9', rot: 45, phase: 2.6 },
  { x: 725, y: 775, w: 18, h: 8, color: '#F4CE7C', rot: -18, phase: 0.6 },
  { x: 865, y: 675, w: 14, h: 14, color: '#F8BE9D', rot: 45, phase: 2.9 },
];

const FINALE_GOLD_STARS = [
  { x: 215, y: 295, size: 22, phase: 0.4 },
  { x: 785, y: 305, size: 24, phase: 1.6 },
  { x: 175, y: 695, size: 18, phase: 2.4 },
  { x: 825, y: 685, size: 20, phase: 0.9 },
  { x: 500, y: 245, size: 16, phase: 2.1 },
  { x: 500, y: 748, size: 17, phase: 1.1 },
];

export function PastelCelebrationFinaleScene({
  entranceProgress,
  timeSec,
}: {
  entranceProgress: number;
  timeSec: number;
}) {
  const easedEntrance = cubicBezierEaseOut(entranceProgress);
  const cardScale = 0.92 + 0.08 * easedEntrance;
  const cardLiftY = (1 - easedEntrance) * 14;

  return (
    <div
      data-testid="scrapbook-scene-finale"
      className="absolute inset-0 flex items-center justify-center overflow-hidden"
      style={{
        background: 'linear-gradient(155deg, #FFF7F2 0%, #FCE7F3 52%, #F3E8FF 100%)',
      }}
    >
      {/* Subtle warm radial bloom behind typography */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 247, 242, 0.25) 45%, rgba(243, 232, 255, 0) 76%)',
        }}
      />

      {/* Floating Champagne-Gold & Blush Bokeh Sparkles + Minimal Pastel Confetti + Soft Golden 4-Point Stars */}
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <filter id="finaleBokehBlur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <linearGradient id="goldStarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F9DF96" />
            <stop offset="55%" stopColor="#E6B85C" />
            <stop offset="100%" stopColor="#D79E3F" />
          </linearGradient>
        </defs>

        {/* Gently drifting upward champagne-gold and blush bokeh orbs */}
        {FINALE_BOKEH_ORBS.map((orb, idx) => {
          const driftY = orb.y - timeSec * orb.speed;
          const driftX = orb.x + Math.sin(timeSec * 1.6 + orb.phase) * 12;
          const twinkle = orb.opacity * (0.8 + 0.2 * Math.sin(timeSec * 2.8 + orb.phase));
          return (
            <circle
              key={idx}
              cx={driftX.toFixed(1)}
              cy={driftY.toFixed(1)}
              r={orb.r}
              fill={orb.color}
              opacity={twinkle.toFixed(3)}
              filter="url(#finaleBokehBlur)"
            />
          );
        })}

        {/* Minimal pastel confetti pieces gently floating */}
        {FINALE_CONFETTI.map((c, idx) => {
          const cy = c.y - timeSec * 18 + Math.sin(timeSec * 2.2 + c.phase) * 6;
          const cx = c.x + Math.cos(timeSec * 1.7 + c.phase) * 6;
          const rot = c.rot + Math.sin(timeSec * 2 + c.phase) * 8;
          return (
            <rect
              key={idx}
              x={-c.w / 2}
              y={-c.h / 2}
              width={c.w}
              height={c.h}
              rx={c.w === c.h ? 3 : 4}
              fill={c.color}
              opacity="0.82"
              transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${rot.toFixed(1)})`}
            />
          );
        })}

        {/* Soft golden 4-point stars gently shimmering around the centerpiece */}
        {FINALE_GOLD_STARS.map((star, idx) => {
          const shimmerScale = 0.86 + 0.18 * Math.sin(timeSec * 3.4 + star.phase);
          const shimmerOpacity = 0.65 + 0.32 * Math.sin(timeSec * 3.4 + star.phase);
          const s = star.size;
          const inner = s * 0.22;
          const d = `M 0 ${-s} Q ${inner * 0.4} ${-inner * 0.4} ${s} 0 Q ${inner * 0.4} ${inner * 0.4} 0 ${s} Q ${-inner * 0.4} ${inner * 0.4} ${-s} 0 Q ${-inner * 0.4} ${-inner * 0.4} 0 ${-s} Z`;
          return (
            <g
              key={idx}
              transform={`translate(${star.x} ${star.y}) scale(${shimmerScale.toFixed(3)})`}
              opacity={shimmerOpacity.toFixed(3)}
            >
              <path d={d} fill="url(#goldStarGrad)" />
            </g>
          );
        })}
      </svg>

      {/* Clean Editorial Serif Celebratory Centerpiece */}
      <div
        className="relative z-10 flex max-w-[min(88vw,560px)] flex-col items-center px-6 text-center will-change-transform"
        style={{
          opacity: easedEntrance,
          transform: `translate3d(0, ${cardLiftY.toFixed(2)}px, 0) scale3d(${cardScale.toFixed(4)}, ${cardScale.toFixed(4)}, 1)`,
        }}
      >
        <p
          className="font-semibold uppercase tracking-[0.22em] text-[#8E4160]"
          style={{
            fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
            fontSize: 'clamp(11px, 2.2vmin, 16px)',
          }}
        >
          WELCOME TO SEVENTEEN ✨
        </p>

        <h2
          className="mt-4 text-balance font-semibold leading-[1.12] tracking-[-0.015em] text-[#4A192C]"
          style={{
            fontFamily: "'Fraunces', Georgia, serif",
            fontSize: 'clamp(30px, 7.2vmin, 62px)',
            textShadow: '0 6px 24px rgba(142, 65, 96, 0.12)',
          }}
        >
          Happiest Birthday, Morgan! ✨
        </h2>
      </div>
    </div>
  );
}

/* ============================================================================
   UNIFIED STAGE COMPOSITOR HELPER (RELAXED 21.5s CUBIC-BEZIER TRANSITIONS)
   ============================================================================ */

export function ScrapbookStageLayers({
  frame,
  canonTapPulse = 0,
}: {
  frame: ScrapbookFrameState;
  canonTapPulse?: number;
}) {
  const { elapsedMs } = frame;

  // Transition 1: Cloud Wipe (1800ms -> 3400ms, 1.6s) with soft opacity feathering
  const cloudLinear = clampUnit(
    (elapsedMs - SCRAPBOOK_215_MARKS.cloudWipeStartMs) /
      (SCRAPBOOK_215_MARKS.cloudWipeEndMs - SCRAPBOOK_215_MARKS.cloudWipeStartMs),
  );
  const smoothCloudProgress = cubicBezierEaseOut(cloudLinear);
  const cloudEntryOpacity = clampUnit((elapsedMs - SCRAPBOOK_215_MARKS.cloudWipeStartMs) / 240);
  const cloudExitFeather =
    elapsedMs > 3180 ? 1 - cubicBezierEaseOut((elapsedMs - 3180) / 420) : 1;
  const cloudOpacity = cloudEntryOpacity * cloudExitFeather;
  const showCloudWipe =
    elapsedMs >= SCRAPBOOK_215_MARKS.cloudWipeStartMs &&
    elapsedMs <= 3620 &&
    cloudOpacity > 0.005;

  // Scene 2 -> Scene 3 Envelope crossfade out (7560ms -> 7960ms) & Parchment Note scale 0.94 -> 1.0 (420ms)
  const smoothEnvelopeOut =
    elapsedMs >= 7560 ? 1 - cubicBezierEaseOut((elapsedMs - 7560) / 400) : 1;
  const smoothEnvelopeOpacity =
    elapsedMs < 3660 ? cubicBezierEaseOut((elapsedMs - 3320) / 340) : smoothEnvelopeOut;
  const smoothEnvelopeScale =
    elapsedMs >= 7560
      ? 1 + 0.04 * cubicBezierEaseOut((elapsedMs - 7560) / 400)
      : frame.envelopeScale;
  const smoothNoteProgress = cubicBezierEaseOut(
    (elapsedMs - SCRAPBOOK_215_MARKS.scene3StartMs) / 420,
  );
  const smoothNoteTextOpacity = cubicBezierEaseOut(
    (elapsedMs - (SCRAPBOOK_215_MARKS.scene3StartMs + 160)) / 380,
  );

  // Transition 2: Crimson Torn-Paper Wipe (10000ms -> 11600ms, 1.6s) with soft merge
  const crimsonLinear = clampUnit(
    (elapsedMs - SCRAPBOOK_215_MARKS.crimsonWipeStartMs) /
      (SCRAPBOOK_215_MARKS.crimsonWipeEndMs - SCRAPBOOK_215_MARKS.crimsonWipeStartMs),
  );
  const smoothCrimsonProgress = cubicBezierEaseOut(crimsonLinear);
  const crimsonExitFeather =
    elapsedMs > 11480 ? 1 - cubicBezierEaseOut((elapsedMs - 11480) / 300) : 1;
  const showCrimsonWipe =
    elapsedMs >= SCRAPBOOK_215_MARKS.crimsonWipeStartMs &&
    elapsedMs <= 11800 &&
    crimsonExitFeather > 0.005;

  // Scene 4: Canon Digicam smooth scale-in (0.93 -> 1.0) + exact 5 photos every 1.4s (11.6s -> 18.6s)
  const digicamEntranceSmooth = cubicBezierEaseOut(
    (elapsedMs - (SCRAPBOOK_215_MARKS.scene4StartMs - 140)) / 560,
  );
  const canonSlot = computeCanonSlotState(elapsedMs);
  const showScene4 =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene4StartMs - 140 &&
    elapsedMs < SCRAPBOOK_215_MARKS.scene5StartMs;

  // Scene 4 -> Scene 5 Warm Camera-Flash Bloom peaking at 18.6s & fading out smoothly over 380ms
  const flashRampIn =
    elapsedMs >= 18420 && elapsedMs < SCRAPBOOK_215_MARKS.scene5StartMs
      ? Math.pow(clampUnit((elapsedMs - 18420) / 180), 1.6) * 0.96
      : 0;
  const flashFadeOut =
    elapsedMs >= SCRAPBOOK_215_MARKS.scene5StartMs && elapsedMs < 19000
      ? 0.96 * (1 - cubicBezierEaseOut((elapsedMs - SCRAPBOOK_215_MARKS.scene5StartMs) / 380))
      : 0;
  const cameraFlashBloomOpacity = Math.max(flashRampIn, flashFadeOut);

  // Scene 5: Clean Warm Pastel Celebratory Finale (18.6s -> 21.5s, ~2.9s)
  const finaleElapsedMs = Math.max(0, elapsedMs - SCRAPBOOK_215_MARKS.scene5StartMs);
  const finaleEntranceProgress = clampUnit(finaleElapsedMs / 540);

  return (
    <>
      {/* Scene 1: Gingham Scrapbook Cover (0.0s -> 3.4s) */}
      {frame.showScene1 && (
        <GinghamCoverScene
          elapsedMs={elapsedMs}
          introProgress={frame.coverIntroProgress}
        />
      )}

      {/* Scene 2 & 3 Shared Blush Paper + Corner Hearts + Hand-Painted Red Tulips */}
      {frame.showScene2Base && (
        <div className="absolute inset-0 z-10">
          <TulipEnvelopeBackdrop
            elapsedMs={elapsedMs}
            opacity={cubicBezierEaseOut((elapsedMs - 3260) / 340)}
          />

          {/* Scene 2: Wax-Sealed Envelope & Countdown (3.4s -> 7.6s) */}
          {frame.showEnvelope && (
            <VintageWaxEnvelope
              scale={smoothEnvelopeScale}
              opacity={smoothEnvelopeOpacity}
              countdownLabel={frame.countdownLabel}
              countdownBeatProgress={frame.countdownBeatProgress}
            />
          )}

          {/* Scene 3: Vintage Torn Parchment Note Reveal (7.6s -> 11.6s) */}
          {frame.showNote && (
            <TornParchmentNote
              unfoldProgress={smoothNoteProgress}
              textOpacity={smoothNoteTextOpacity}
            />
          )}
        </div>
      )}

      {/* Transition 1: Pastel Pink Cloud & Sparkle Wipe (1.8s -> 3.4s) */}
      {showCloudWipe && (
        <CloudSparkleWipe progress={smoothCloudProgress} opacity={cloudOpacity} />
      )}

      {/* Scene 4: Retro Silver Canon Digicam Photo-Dump (11.6s -> 18.6s, 1.4s per photo) */}
      {showScene4 && (
        <div className="absolute inset-0 z-20">
          <CrimsonDigicamScene
            elapsedMs={elapsedMs}
            entranceProgress={digicamEntranceSmooth}
            photoIndex={canonSlot.photoIndex}
            photoSlotProgress={canonSlot.slotProgress}
            shutterFlashOpacity={canonSlot.shutterFlashOpacity}
            canonTapPulse={canonTapPulse}
          />
        </div>
      )}

      {/* Transition 2: Deep Crimson Torn-Paper Wipe (10.0s -> 11.6s) */}
      {showCrimsonWipe && (
        <CrimsonTornWipe progress={smoothCrimsonProgress} opacity={crimsonExitFeather} />
      )}

      {/* Scene 5: Clean Warm Pastel Celebratory Finale (18.6s -> 21.5s) */}
      {frame.showScene5 && (
        <div className="absolute inset-0 z-30">
          <PastelCelebrationFinaleScene
            entranceProgress={finaleEntranceProgress}
            timeSec={finaleElapsedMs / 1000}
          />
        </div>
      )}

      {/* Warm Cream-White Camera-Flash Bloom bridging Scene 4 -> Scene 5 (peaks at 18.6s, fades 380ms) */}
      {cameraFlashBloomOpacity > 0.005 && (
        <div
          data-testid="scrapbook-camera-flash-bloom"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-40"
          style={{
            opacity: cameraFlashBloomOpacity,
            background:
              'radial-gradient(circle at 50% 50%, #FFFFFF 0%, #FFFBF4 55%, #FFF4EA 100%)',
          }}
        />
      )}
    </>
  );
}
