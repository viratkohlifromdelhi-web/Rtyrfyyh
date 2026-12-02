import { SCRAPBOOK_COPY } from '../../utils/scrapbookTimeline';

export const SCRAPBOOK_34_DURATION_MS = 34000;
export const SCRAPBOOK_CANON_INTERVAL_MS = 1400;
export const SCRAPBOOK_CANON_FLASH_MS = 160;
export const SCRAPBOOK_EXIT_CROSSFADE_MS = 500;

export const SCRAPBOOK_34_MARKS = {
  scene1StartMs: 0,
  cloudWipeStartMs: 1800,
  cloudWipeEndMs: 3400,
  scene2StartMs: 3400,
  countdownStartMs: 3550,
  waxAutoPopMs: 6600,
  scene3StartMs: 7400,
  noteLine1StartMs: 7600,
  noteLine1EndMs: 8700,
  noteLine2StartMs: 8700,
  noteLine2EndMs: 9900,
  noteFlourishStartMs: 9900,
  noteFlourishEndMs: 10400,
  scene4StartMs: 11000,
  ticketAutoStampMs: 13600,
  crimsonWipeStartMs: 14000,
  crimsonWipeEndMs: 15200,
  scene5StartMs: 15200,
  scene6StartMs: 22200,
  polaroidLaydownStartMs: 22400,
  scene7StartMs: 27600,
  wishAutoPuffMs: 30200,
  scene8StartMs: 31000,
  skipRevealMs: 3500,
  hintRevealMs: 4000,
  exitFadeStartMs: SCRAPBOOK_34_DURATION_MS - SCRAPBOOK_EXIT_CROSSFADE_MS, // 33500ms
  totalDurationMs: SCRAPBOOK_34_DURATION_MS,
} as const;

export const SCRAPBOOK_34_COUNTDOWN_BEATS = [
  { label: 'Ready', startMs: 3550, endMs: 4300 },
  { label: 'In', startMs: 4300, endMs: 5050 },
  { label: '3', startMs: 5050, endMs: 5800 },
  { label: '2', startMs: 5800, endMs: 6550 },
  { label: '1', startMs: 6550, endMs: 7300 },
] as const;

/** Exact 5 photos from public/ for the 1:1 Canon camera LCD & Washi-Tape Polaroid Wall (zero extras). */
export const SCRAPBOOK_CANON_PHOTOS = [
  {
    src: '/IMG_20261201_235055.jpg',
    alt: 'Anamika birthday memory 1',
    caption: 'Main character ✨',
    tapeColor: 'rgba(244, 169, 194, 0.84)',
    tapeRotate: -4,
    cardRotate: -4.5,
    doodle: '✨',
  },
  {
    src: '/IMG_20261201_235154.jpg',
    alt: 'Anamika birthday memory 2',
    caption: 'Chapter 17 glow ✨',
    tapeColor: 'rgba(167, 222, 193, 0.84)',
    tapeRotate: 3,
    cardRotate: 4,
    doodle: '🎀',
  },
  {
    src: '/IMG_20261201_234948.jpg',
    alt: 'Anamika birthday memory 3',
    caption: '10 / 10 mirror fit 🎀',
    tapeColor: 'rgba(246, 223, 143, 0.84)',
    tapeRotate: -3,
    cardRotate: -2.2,
    doodle: '17',
  },
  {
    src: '/Screenshot_2026-11-29-10-30-02-264_com.android.chrome.png',
    alt: 'Anamika birthday memory 4',
    caption: 'Certified grump mood 😤',
    tapeColor: 'rgba(203, 185, 242, 0.84)',
    tapeRotate: 4,
    cardRotate: 4.6,
    doodle: '✨',
  },
  {
    src: '/IMG_20261117_194409_723.jpg',
    alt: 'Anamika birthday memory 5',
    caption: 'Undefeated side eye 👀',
    tapeColor: 'rgba(245, 192, 163, 0.84)',
    tapeRotate: -3,
    cardRotate: -3.6,
    doodle: '🎀',
  },
] as const;

export type Scrapbook34SceneId =
  | 'cover'
  | 'envelope'
  | 'note'
  | 'ticket'
  | 'digicam'
  | 'polaroids'
  | 'wish'
  | 'finale';

export interface Scrapbook34FrameState {
  elapsedMs: number;
  progress: number;
  isComplete: boolean;
  activeScene: Scrapbook34SceneId;
  ambientBg: string;
  showScene1: boolean;
  coverIntroProgress: number;
  showStationeryBase: boolean;
  showEnvelope: boolean;
  countdownLabel: string | null;
  countdownBeatIndex: number;
  countdownBeatProgress: number;
  showNote: boolean;
  showTicket: boolean;
  showDigicam: boolean;
  showPolaroids: boolean;
  showWishCake: boolean;
  showFinale: boolean;
  showSkipButton: boolean;
}

export interface ScrapbookInteractiveState {
  waxPopAtMs: number | null;
  ticketStampedAtMs: number | null;
  canonTapPulse: number;
  selectedPolaroidIdx: number | null;
  polaroidPopPulse: number;
  wishPuffedAtMs: number | null;
}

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

/**
 * Soft spring overshoot curve for stamps and interactive pops.
 */
function easeOutBack(rawT: number): number {
  const x = clampUnit(rawT);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function computeCanonSlotState(elapsedMs: number): {
  slotIndex: number;
  photoIndex: number;
  slotElapsedMs: number;
  slotProgress: number;
  shutterFlashOpacity: number;
} {
  const digicamElapsed = Math.max(0, elapsedMs - SCRAPBOOK_34_MARKS.scene5StartMs);
  const rawSlot = Math.floor(digicamElapsed / SCRAPBOOK_CANON_INTERVAL_MS);
  const photoIndex = Math.min(SCRAPBOOK_CANON_PHOTOS.length - 1, rawSlot);
  const slotStartMs = photoIndex * SCRAPBOOK_CANON_INTERVAL_MS;
  const slotElapsedMs = Math.max(0, digicamElapsed - slotStartMs);
  const slotProgress = clampUnit(slotElapsedMs / SCRAPBOOK_CANON_INTERVAL_MS);
  const shutterFlashOpacity =
    elapsedMs >= SCRAPBOOK_34_MARKS.scene5StartMs &&
    elapsedMs < SCRAPBOOK_34_MARKS.scene6StartMs &&
    slotElapsedMs < SCRAPBOOK_CANON_FLASH_MS
      ? 0.48 * (1 - cubicBezierEaseOut(slotElapsedMs / SCRAPBOOK_CANON_FLASH_MS))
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
 * 34.0-second 8-scene Scrapbook timeline evaluator (0ms -> 34000ms).
 */
export function computeScrapbook34Frame(rawElapsedMs: number): Scrapbook34FrameState {
  const elapsedMs = Math.max(0, Math.min(SCRAPBOOK_34_DURATION_MS, rawElapsedMs));
  const isComplete = rawElapsedMs >= SCRAPBOOK_34_DURATION_MS;

  let activeScene: Scrapbook34SceneId = 'cover';
  if (elapsedMs >= SCRAPBOOK_34_MARKS.scene8StartMs) {
    activeScene = 'finale';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.scene7StartMs) {
    activeScene = 'wish';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.scene6StartMs) {
    activeScene = 'polaroids';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.scene5StartMs) {
    activeScene = 'digicam';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.scene4StartMs) {
    activeScene = 'ticket';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.scene3StartMs) {
    activeScene = 'note';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.scene2StartMs) {
    activeScene = 'envelope';
  }

  let ambientBg = '#B93533';
  if (elapsedMs >= SCRAPBOOK_34_MARKS.scene8StartMs) {
    ambientBg = '#FCEEF4';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.scene7StartMs) {
    ambientBg = '#F9E6EE';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.scene6StartMs) {
    ambientBg = '#FFF6F0';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.crimsonWipeStartMs + 650) {
    ambientBg = '#8F0B0B';
  } else if (elapsedMs >= SCRAPBOOK_34_MARKS.cloudWipeStartMs + 850) {
    ambientBg = '#EAC5D3';
  }

  let countdownLabel: string | null = null;
  let countdownBeatIndex = -1;
  let countdownBeatProgress = 0;
  for (let i = 0; i < SCRAPBOOK_34_COUNTDOWN_BEATS.length; i += 1) {
    const beat = SCRAPBOOK_34_COUNTDOWN_BEATS[i];
    if (elapsedMs >= beat.startMs && elapsedMs < beat.endMs) {
      countdownLabel = beat.label;
      countdownBeatIndex = i;
      countdownBeatProgress = clampUnit((elapsedMs - beat.startMs) / (beat.endMs - beat.startMs));
      break;
    }
  }

  return {
    elapsedMs,
    progress: clampUnit(elapsedMs / SCRAPBOOK_34_DURATION_MS),
    isComplete,
    activeScene,
    ambientBg,
    showScene1: elapsedMs < SCRAPBOOK_34_MARKS.scene2StartMs + 60,
    coverIntroProgress: cubicBezierEaseOut(elapsedMs / 640),
    showStationeryBase:
      elapsedMs >= SCRAPBOOK_34_MARKS.scene2StartMs - 140 &&
      elapsedMs < SCRAPBOOK_34_MARKS.scene5StartMs + 80,
    showEnvelope:
      elapsedMs >= SCRAPBOOK_34_MARKS.scene2StartMs - 80 &&
      elapsedMs < SCRAPBOOK_34_MARKS.scene3StartMs + 420,
    countdownLabel,
    countdownBeatIndex,
    countdownBeatProgress,
    showNote:
      elapsedMs >= SCRAPBOOK_34_MARKS.scene3StartMs &&
      elapsedMs < SCRAPBOOK_34_MARKS.scene4StartMs + 420,
    showTicket:
      elapsedMs >= SCRAPBOOK_34_MARKS.scene4StartMs - 60 &&
      elapsedMs < SCRAPBOOK_34_MARKS.scene5StartMs + 100,
    showDigicam:
      elapsedMs >= SCRAPBOOK_34_MARKS.scene5StartMs - 140 &&
      elapsedMs < SCRAPBOOK_34_MARKS.scene6StartMs + 480,
    showPolaroids:
      elapsedMs >= SCRAPBOOK_34_MARKS.scene6StartMs &&
      elapsedMs < SCRAPBOOK_34_MARKS.scene7StartMs + 480,
    showWishCake:
      elapsedMs >= SCRAPBOOK_34_MARKS.scene7StartMs &&
      elapsedMs < SCRAPBOOK_34_MARKS.scene8StartMs + 340,
    showFinale: elapsedMs >= SCRAPBOOK_34_MARKS.scene8StartMs,
    showSkipButton:
      elapsedMs >= SCRAPBOOK_34_MARKS.skipRevealMs &&
      elapsedMs < SCRAPBOOK_34_MARKS.exitFadeStartMs,
  };
}

/* ============================================================================
   SCENE 1 (0.0s -> 3.4s): Gingham Scrapbook Cover
   ============================================================================ */

export function GinghamCoverScene({
  elapsedMs,
  introProgress,
}: {
  elapsedMs: number;
  introProgress: number;
}) {
  const sec = elapsedMs / 1000;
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

      {/* Bottom-Left Anchored Torn Parchment Scrap + 2-Tier Strawberry Cake */}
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

          <g transform="translate(68 625)">
            <path d="M -18 16 C -16 -6, -6 -20, 6 -28 C 12 -14, 18 -2, 22 14" fill="none" stroke="#3B5D32" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M 6 -28 C 18 -34, 28 -28, 22 -18 C 14 -16, 8 -20, 6 -28 Z" fill="#4C7A3E" />
            <circle cx="-18" cy="20" r="12" fill="#B1121B" />
            <circle cx="-22" cy="16" r="3" fill="#FFFFFF" opacity="0.65" />
            <circle cx="22" cy="18" r="12" fill="#C41620" />
            <circle cx="18" cy="14" r="3" fill="#FFFFFF" opacity="0.65" />
          </g>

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

          <g fill="#9F0E19">
            <path d="M 225 654 L 254 606 L 266 616 Z" />
            <path d="M 244 668 L 302 630 L 310 645 Z" />
            <path d="M 250 682 L 312 678 L 308 692 Z" />
            <path d="M 78 908 L 16 930 L 24 944 Z" />
            <path d="M 88 920 L 38 972 L 52 982 Z" />
            <path d="M 102 928 L 82 990 L 98 992 Z" />
          </g>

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

      {/* Bottom-Right Anchored Plushie Brown Teddy Bear Hugging a Red Heart */}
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
   TRANSITION 1 (1.8s -> 3.4s): Pastel Pink Cloud & Sparkle Wipe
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
      <svg viewBox="0 0 1000 1220" preserveAspectRatio="none" className="h-full w-full">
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

        <path
          d="M -40 0 L 1040 0 L 1040 1040 C 940 1120, 845 1030, 745 1085 C 655 1135, 560 1035, 455 1090 C 350 1145, 255 1038, 155 1095 C 75 1138, 12 1082, -40 1055 Z"
          fill="#FFFFFF"
          opacity="0.88"
          filter="url(#cloudMistBlur)"
        />
        <path
          d="M -20 0 L 1020 0 L 1020 995 C 925 1068, 830 982, 730 1036 C 640 1084, 545 990, 445 1042 C 340 1096, 248 994, 150 1048 C 72 1090, 12 1040, -20 1018 Z"
          fill="url(#cloudBodyGrad)"
        />
        <path
          d="M -20 970 C 60 1030, 140 970, 230 1015 C 325 1062, 415 975, 520 1022 C 625 1068, 725 972, 825 1018 C 905 1054, 965 995, 1020 980 L 1020 1025 C 930 1090, 835 1005, 735 1056 C 640 1104, 545 1012, 445 1062 C 340 1114, 245 1014, 148 1066 C 72 1106, 12 1058, -20 1036 Z"
          fill="#FFFFFF"
          opacity="0.72"
          filter="url(#cloudMistBlur)"
        />
      </svg>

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
   SCENES 2, 3 & 4 SHARED BACKDROP (3.4s -> 15.2s): Blush Paper + Hearts + Tulips
   ============================================================================ */

function RedTulipHead({
  x,
  y,
  rotate,
  scale = 1,
}: {
  x: number;
  y: number;
  rotate: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <path d="M 0 -46 C 22 -28, 22 10, 0 22 C -22 10, -22 -28, 0 -46 Z" fill="#A10B14" />
      <path d="M -2 22 C -34 12, -38 -26, -16 -44 C -4 -26, -2 -2, -2 22 Z" fill="#C6151F" />
      <path d="M 2 22 C 34 12, 38 -26, 16 -44 C 4 -26, 2 -2, 2 22 Z" fill="#D7222B" />
      <path d="M 0 14 C -10 -4, -10 -24, 0 -36 C 8 -22, 8 -4, 0 14 Z" fill="#EA4E4E" opacity="0.45" />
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
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-[28px] border-[10px] border-[#F8E7EE]/55 sm:inset-5 sm:border-[14px]"
      />

      {/* TOP-LEFT CORNER */}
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

      {/* TOP-RIGHT CORNER */}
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

      {/* TOP-RIGHT EDGE TULIPS */}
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

      {/* MIDDLE-LEFT EDGE TULIPS */}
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

      {/* BOTTOM-LEFT CORNER */}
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

      {/* BOTTOM-RIGHT CORNER */}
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
   SCENE 2 (3.4s -> 7.4s): Vintage Wax-Sealed Envelope, Countdown & Flap Pop
   ============================================================================ */

const WAX_DUST_SPECKS = [
  { dx: -52, dy: -46, s: 1.0 },
  { dx: 54, dy: -42, s: 0.9 },
  { dx: -64, dy: 8, s: 0.8 },
  { dx: 66, dy: 14, s: 1.05 },
  { dx: -32, dy: 52, s: 0.85 },
  { dx: 36, dy: 48, s: 0.9 },
  { dx: 0, dy: -66, s: 1.1 },
  { dx: -16, dy: -54, s: 0.7 },
];

export function VintageWaxEnvelope({
  scale,
  opacity,
  countdownLabel,
  countdownBeatProgress,
  flapOpenProgress,
  sealTapReady,
}: {
  scale: number;
  opacity: number;
  countdownLabel: string | null;
  countdownBeatProgress: number;
  flapOpenProgress: number;
  sealTapReady: boolean;
}) {
  const beatIn = Math.min(1, countdownBeatProgress / 0.28);
  const beatPopScale = 0.8 + 0.2 * (1 - Math.pow(1 - beatIn, 3));
  const beatFadeOut = countdownBeatProgress > 0.84 ? (1 - countdownBeatProgress) / 0.16 : 1;
  const beatOpacity = Math.min(1, beatIn * 1.15) * beatFadeOut;

  const easedFlap = cubicBezierEaseOut(flapOpenProgress);
  const flapRotateX = easedFlap * 180;
  const sealBurstOpacity =
    flapOpenProgress > 0 ? Math.max(0, 1 - cubicBezierEaseOut(flapOpenProgress * 2.2)) : 1;
  const sealBurstScale = 1 + cubicBezierEaseOut(flapOpenProgress * 2) * 0.45;
  const dustOpacity =
    flapOpenProgress > 0 && flapOpenProgress < 0.88
      ? Math.sin(clampUnit(flapOpenProgress / 0.88) * Math.PI)
      : 0;
  const letterSlideProgress = cubicBezierEaseOut((flapOpenProgress - 0.22) / 0.78);
  const letterTranslateY = 26 - letterSlideProgress * 72;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
      <div className="relative aspect-square w-[min(92vw,440px)] max-h-[78dvh]">
        {/* Top-Left Burgundy Italic Serif Countdown Beat */}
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

        {/* Centered Vintage Envelope + Animated 3D Flap + Sliding Parchment Sheet */}
        <div
          data-testid="scrapbook-wax-envelope"
          className="relative flex h-full w-full items-center justify-center will-change-transform"
          style={{
            opacity,
            perspective: '960px',
            transform: `scale3d(${scale.toFixed(4)}, ${scale.toFixed(4)}, 1)`,
          }}
        >
          {/* Back Pocket & Sliding Parchment Letter */}
          <div className="relative aspect-[564/372] w-[82%]">
            {/* Envelope Base Body */}
            <svg
              viewBox="218 320 564 372"
              className="absolute inset-0 h-full w-full drop-shadow-[0_14px_16px_rgba(122,76,88,0.28)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="envBody34" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#DECBB8" />
                  <stop offset="55%" stopColor="#D7C2AE" />
                  <stop offset="100%" stopColor="#CBB39C" />
                </linearGradient>
              </defs>
              <path
                d="M 218 338 C 218 328, 228 320, 242 320 L 758 320 C 772 320, 782 328, 782 338 L 782 642 C 782 670, 758 692, 728 692 L 272 692 C 242 692, 218 670, 218 642 Z"
                fill="url(#envBody34)"
                stroke="#BBA18A"
                strokeWidth="3"
              />
            </svg>

            {/* Sliding Torn Parchment Letter Gliding Upward Out of Open Envelope */}
            {flapOpenProgress > 0.05 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[9%] top-[10%] z-10 h-[76%] rounded-[8px] border border-[#BA9F87]/70 bg-gradient-to-br from-[#DFCBB9] to-[#CEB5A0] shadow-[0_8px_18px_-6px_rgba(92,50,62,0.28)] will-change-transform"
                style={{
                  opacity: clampUnit(letterSlideProgress * 1.4),
                  transform: `translate3d(0, ${letterTranslateY.toFixed(2)}%, 0)`,
                }}
              >
                <div className="flex h-full flex-col items-center justify-center px-5 text-center opacity-55">
                  <span className="text-xs text-[#961B22]">✦</span>
                  <div className="mt-2 h-1.5 w-2/3 rounded-full bg-[#6B3B45]/35" />
                  <div className="mt-2 h-1.5 w-1/2 rounded-full bg-[#6B3B45]/25" />
                </div>
              </div>
            )}

            {/* Front Lower Pocket Fold (keeps letter tucked inside bottom half while sliding out) */}
            <svg
              viewBox="218 320 564 372"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full"
              aria-hidden="true"
            >
              <path
                d="M 218 345 L 446 520 L 554 520 L 782 345 L 782 642 C 782 670, 758 692, 728 692 L 272 692 C 242 692, 218 670, 218 642 Z"
                fill="#D4BFA9"
                stroke="#B69B84"
                strokeWidth="2.5"
              />
              <path
                d="M 232 672 L 442 522 M 768 672 L 558 522"
                stroke="#B69B84"
                strokeWidth="3.2"
                opacity="0.58"
                strokeLinecap="round"
              />
            </svg>

            {/* Animated 3D Top Triangular Flap (flips open upward 0 -> 180deg) */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[64%] origin-top will-change-transform"
              style={{
                zIndex: easedFlap > 0.45 ? 5 : 30,
                transform: `rotateX(${flapRotateX.toFixed(2)}deg)`,
                transformStyle: 'preserve-3d',
              }}
            >
              <svg viewBox="218 320 564 242" className="h-full w-full" aria-hidden="true">
                <defs>
                  <linearGradient id="envTopFlap34" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#E1D0BE" />
                    <stop offset="100%" stopColor="#CCB49E" />
                  </linearGradient>
                </defs>
                <path
                  d="M 224 326 C 230 321, 238 320, 248 320 L 752 320 C 762 320, 770 321, 776 326 L 520 546 C 508 556, 492 556, 480 546 Z"
                  fill="url(#envTopFlap34)"
                  stroke="#B89E87"
                  strokeWidth="2.6"
                />
              </svg>
            </div>

            {/* Interactive Glossy Crimson 'M' Wax Seal + Golden Sparkle Dust Burst */}
            <div
              data-testid="scrapbook-wax-seal"
              role={sealTapReady && flapOpenProgress === 0 ? 'button' : undefined}
              tabIndex={sealTapReady && flapOpenProgress === 0 ? 0 : -1}
              aria-label="Open Morgan wax seal"
              className={`absolute left-1/2 top-[63%] z-40 h-[84px] w-[84px] -translate-x-1/2 -translate-y-1/2 will-change-transform ${
                sealTapReady && flapOpenProgress === 0 ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
              }`}
            >
              {/* Subtle pulsing golden ring hint when seal is ready to tap during 2/1 */}
              {sealTapReady && flapOpenProgress === 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-2 animate-ping rounded-full border-2 border-[#F5D88B]/75"
                  style={{ animationDuration: '1.5s' }}
                />
              )}

              {/* Golden Sparkle Dust on Pop */}
              {dustOpacity > 0.01 && (
                <svg
                  viewBox="-90 -90 180 180"
                  className="pointer-events-none absolute -inset-10 h-[calc(100%+80px)] w-[calc(100%+80px)] overflow-visible"
                  style={{ opacity: dustOpacity }}
                  aria-hidden="true"
                >
                  {WAX_DUST_SPECKS.map((sp, i) => {
                    const spread = cubicBezierEaseOut(flapOpenProgress * 1.35);
                    const px = sp.dx * spread;
                    const py = sp.dy * spread;
                    return (
                      <path
                        key={i}
                        transform={`translate(${px.toFixed(1)} ${py.toFixed(1)}) scale(${(sp.s * (1.15 - spread * 0.35)).toFixed(2)})`}
                        d="M 0 -9 Q 1.5 -1.5 9 0 Q 1.5 1.5 0 9 Q -1.5 1.5 -9 0 Q -1.5 -1.5 0 -9 Z"
                        fill="#F6D47A"
                      />
                    );
                  })}
                </svg>
              )}

              <svg
                viewBox="-64 -64 128 128"
                className="h-full w-full drop-shadow-[0_6px_8px_rgba(78,13,18,0.38)]"
                style={{
                  opacity: sealBurstOpacity,
                  transform: `scale3d(${sealBurstScale.toFixed(3)}, ${sealBurstScale.toFixed(3)}, 1)`,
                }}
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="waxSealGrad34" cx="38%" cy="32%" r="65%">
                    <stop offset="0%" stopColor="#C8343B" />
                    <stop offset="45%" stopColor="#961B22" />
                    <stop offset="100%" stopColor="#660E14" />
                  </radialGradient>
                </defs>
                <path
                  d="M -3 -54 C 24 -58, 52 -38, 52 -8 C 54 22, 34 54, 4 56 C -26 58, -54 34, -52 2 C -50 -28, -32 -50, -3 -54 Z"
                  fill="url(#waxSealGrad34)"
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
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   SCENE 3 (7.4s -> 11.0s): Torn Parchment Note With Handwritten Ink Reveal
   ============================================================================ */

export function TornParchmentNote({
  unfoldProgress,
  exitProgress,
  line1Reveal,
  line2Reveal,
  flourishReveal,
}: {
  unfoldProgress: number;
  exitProgress: number;
  line1Reveal: number;
  line2Reveal: number;
  flourishReveal: number;
}) {
  const noteScale = (0.94 + 0.06 * unfoldProgress) * (1 - exitProgress * 0.05);
  const noteLiftY = (1 - unfoldProgress) * 26 - exitProgress * 46;
  const noteOpacity = unfoldProgress * (1 - exitProgress);

  const line1ClipRight = ((1 - cubicBezierEaseOut(line1Reveal)) * 100).toFixed(2);
  // Split Line 2 across two soft calligraphic rows for a genuine left-to-right ink sweep
  const row2aProgress = clampUnit(line2Reveal * 2);
  const row2bProgress = clampUnit((line2Reveal - 0.45) / 0.55);
  const row2aClipRight = ((1 - cubicBezierEaseOut(row2aProgress)) * 100).toFixed(2);
  const row2bClipRight = ((1 - cubicBezierEaseOut(row2bProgress)) * 100).toFixed(2);
  const flourishEased = cubicBezierEaseOut(flourishReveal);
  const dashOffset = ((1 - flourishEased) * 140).toFixed(1);

  return (
    <div
      data-testid="scrapbook-parchment-note"
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-5"
    >
      <div
        className="relative flex w-[min(86vw,440px)] max-h-[76dvh] flex-col items-center justify-center px-8 py-12 text-center will-change-transform sm:px-11 sm:py-14"
        style={{
          aspectRatio: '760 / 840',
          opacity: noteOpacity,
          transform: `translate3d(0, ${noteLiftY.toFixed(2)}px, 0) scale3d(${noteScale.toFixed(4)}, ${noteScale.toFixed(4)}, 1)`,
        }}
      >
        <svg
          viewBox="0 0 760 840"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="parchmentSheet34" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#DAC6B4" />
              <stop offset="50%" stopColor="#D5C0AE" />
              <stop offset="100%" stopColor="#C9B09B" />
            </linearGradient>
            <radialGradient id="parchmentVignette34" cx="50%" cy="50%" r="58%">
              <stop offset="68%" stopColor="#D5C0AE" stopOpacity="0" />
              <stop offset="100%" stopColor="#9E7F66" stopOpacity="0.46" />
            </radialGradient>
            <filter id="parchmentSoft34" x="-8%" y="-8%" width="116%" height="116%">
              <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#784C57" floodOpacity="0.28" />
            </filter>
          </defs>

          <path
            filter="url(#parchmentSoft34)"
            d="M 28 24 C 120 12, 240 22, 378 14 C 520 8, 635 20, 732 22 C 746 140, 740 310, 748 440 C 742 580, 750 710, 734 818 C 625 830, 492 818, 376 826 C 245 832, 130 820, 26 816 C 14 690, 22 540, 14 410 C 20 270, 12 135, 28 24 Z"
            fill="#BA9F87"
            opacity="0.88"
          />
          <path
            d="M 40 36 C 132 26, 246 34, 380 28 C 516 22, 626 32, 720 34 C 732 146, 726 312, 734 438 C 728 574, 734 700, 720 804 C 618 814, 490 804, 376 812 C 250 818, 138 806, 38 802 C 28 682, 34 536, 28 410 C 34 274, 26 144, 40 36 Z"
            fill="url(#parchmentSheet34)"
          />
          <path
            d="M 40 36 C 132 26, 246 34, 380 28 C 516 22, 626 32, 720 34 C 732 146, 726 312, 734 438 C 728 574, 734 700, 720 804 C 618 814, 490 804, 376 812 C 250 818, 138 806, 38 802 C 28 682, 34 536, 28 410 C 34 274, 26 144, 40 36 Z"
            fill="url(#parchmentVignette34)"
          />
        </svg>

        {/* Line-by-Line Left-to-Right Handwritten Ink Reveal */}
        <div className="relative z-10 flex flex-col items-center px-1">
          <span
            aria-hidden="true"
            className="mb-3 text-[#961B22]"
            style={{
              fontSize: 'clamp(16px, 3vmin, 24px)',
              opacity: clampUnit(line1Reveal * 2) * 0.85,
            }}
          >
            ✦
          </span>

          <h2
            data-testid="scrapbook-note-line1"
            className="text-balance font-semibold leading-snug text-[#3B171D]"
            style={{
              fontFamily: "'Fraunces', Georgia, serif",
              fontStyle: 'italic',
              fontSize: 'clamp(20px, 4.5vmin, 31px)',
              clipPath: `inset(0 ${line1ClipRight}% 0 0)`,
              opacity: clampUnit(line1Reveal * 1.6),
            }}
          >
            Happy 17th Birthday, Anamika!
          </h2>

          <div
            data-testid="scrapbook-note-line2"
            className="mt-4 flex flex-col items-center gap-0.5 leading-relaxed text-[#4E242B]"
            style={{
              fontFamily: "'Fraunces', Georgia, serif",
              fontSize: 'clamp(14px, 2.75vmin, 19.5px)',
            }}
          >
            <span
              className="block"
              style={{
                clipPath: `inset(0 ${row2aClipRight}% 0 0)`,
                opacity: clampUnit(row2aProgress * 1.6),
              }}
            >
              Wishing you endless laughs, good vibes,
            </span>
            <span
              className="block"
              style={{
                clipPath: `inset(0 ${row2bClipRight}% 0 0)`,
                opacity: clampUnit(row2bProgress * 1.6),
              }}
            >
              and the happiest year ahead
            </span>
          </div>

          {/* Animated Champagne-Gold Underline & Sparkle Flourish */}
          <div className="mt-5 flex flex-col items-center">
            <svg viewBox="0 0 156 26" className="h-6 w-36 overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="goldFlourishGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#D79E3F" />
                  <stop offset="50%" stopColor="#F5D782" />
                  <stop offset="100%" stopColor="#C98834" />
                </linearGradient>
              </defs>
              <path
                d="M 10 14 Q 44 6, 78 14 T 146 12"
                fill="none"
                stroke="url(#goldFlourishGrad)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeDasharray="140"
                strokeDashoffset={dashOffset}
                opacity={flourishEased > 0.02 ? 0.92 : 0}
              />
            </svg>
            <span
              aria-hidden="true"
              className="-mt-1 text-base will-change-transform"
              style={{
                opacity: flourishEased,
                transform: `scale3d(${(0.6 + flourishEased * 0.4).toFixed(3)}, ${(0.6 + flourishEased * 0.4).toFixed(3)}, 1)`,
              }}
            >
              ✨
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   SCENE 4 (11.0s -> 15.2s): Interactive "Chapter 17" Keepsake Ticket & Stamp
   ============================================================================ */

const STAMP_FLECKS = [
  { dx: -44, dy: -38, color: '#E8B854', r: 3.4 },
  { dx: 46, dy: -34, color: '#D95377', r: 3.0 },
  { dx: -52, dy: 12, color: '#F2C974', r: 2.8 },
  { dx: 54, dy: 16, color: '#E8B854', r: 3.6 },
  { dx: -26, dy: 44, color: '#D95377', r: 2.8 },
  { dx: 30, dy: 42, color: '#F4D484', r: 3.2 },
  { dx: 4, dy: -50, color: '#F4D484', r: 2.9 },
];

export function Chapter17KeepsakeTicket({
  entranceProgress,
  stampElapsedMs,
}: {
  entranceProgress: number;
  stampElapsedMs: number | null;
}) {
  const easedIn = cubicBezierEaseOut(entranceProgress);
  const ticketLiftY = (1 - easedIn) * 34;
  const ticketScale = 0.93 + 0.07 * easedIn;

  const isStamped = stampElapsedMs !== null && stampElapsedMs >= 0;
  const stampT = isStamped ? clampUnit(stampElapsedMs / 320) : 0;
  const stampScale = isStamped ? 1.55 - 0.55 * easeOutBack(stampT) : 1.55;
  const stampOpacity = isStamped ? clampUnit(stampT * 2.5) : 0;
  const fleckT = isStamped ? clampUnit(stampElapsedMs / 620) : 0;
  const fleckOpacity = isStamped && fleckT < 1 ? Math.sin(fleckT * Math.PI) : 0;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-5">
      <div
        data-testid="scrapbook-ticket"
        data-stamped={isStamped ? 'true' : 'false'}
        role="button"
        tabIndex={0}
        aria-label="Tap Chapter 17 keepsake ticket to stamp Approved 17"
        className="pointer-events-auto relative w-[min(90vw,460px)] cursor-pointer select-none will-change-transform"
        style={{
          opacity: easedIn,
          transform: `translate3d(0, ${ticketLiftY.toFixed(2)}px, 0) scale3d(${ticketScale.toFixed(4)}, ${ticketScale.toFixed(4)}, 1)`,
        }}
      >
        {/* Scalloped Vintage Cream Keepsake Ticket SVG Background */}
        <svg
          viewBox="0 0 640 370"
          className="h-auto w-full drop-shadow-[0_18px_26px_rgba(114,52,70,0.28)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ticketCream" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFBF4" />
              <stop offset="55%" stopColor="#FAF0E4" />
              <stop offset="100%" stopColor="#F3E2D2" />
            </linearGradient>
          </defs>

          {/* Outer scalloped ticket silhouette with crisp vintage side notches */}
          <path
            d="M 28 12 L 612 12 Q 628 12 628 28 L 628 160 A 25 25 0 0 0 628 210 L 628 342 Q 628 358 612 358 L 28 358 Q 12 358 12 342 L 12 210 A 25 25 0 0 0 12 160 L 12 28 Q 12 12 28 12 Z"
            fill="url(#ticketCream)"
            stroke="#D6B18E"
            strokeWidth="2.5"
          />
          {/* Inner champagne-gold stationery rule */}
          <rect
            x="40"
            y="26"
            width="560"
            height="318"
            rx="12"
            fill="none"
            stroke="#DFBA8A"
            strokeWidth="1.6"
            strokeDasharray="6 4"
            opacity="0.82"
          />
          {/* Subtle vertical perforation stub line on right */}
          <line
            x1="448"
            y1="32"
            x2="448"
            y2="338"
            stroke="#D9B29A"
            strokeWidth="1.5"
            strokeDasharray="4 6"
            opacity="0.7"
          />
        </svg>

        {/* Ticket Content Overlay */}
        <div className="absolute inset-0 flex items-stretch py-5 pl-9 pr-8 sm:py-7 sm:pl-12 sm:pr-11">
          {/* Left Main Keepsake Copy */}
          <div className="flex w-[69%] flex-col justify-between pr-3 text-left">
            <div>
              <p
                className="font-semibold uppercase tracking-[0.16em] text-[#9A4260]"
                style={{ fontSize: 'clamp(8.5px, 2.1vw, 11.5px)' }}
              >
                OFFICIAL KEEPSAKE · 03 DEC 2026
              </p>

              <h2
                className="mt-1.5 font-bold leading-[1.1] tracking-tight text-[#431526]"
                style={{
                  fontFamily: "'Fraunces', Georgia, serif",
                  fontSize: 'clamp(17px, 4.5vw, 27px)',
                }}
              >
                CHAPTER 17 · MORGAN EDITION
              </h2>
            </div>

            <div className="mt-2 border-t border-[#E6C9B3] pt-2">
              <p
                className="font-semibold tracking-[0.05em] text-[#7D364F]"
                style={{ fontSize: 'clamp(8.5px, 2.15vw, 11.5px)' }}
              >
                CERTIFIED 5&apos;2&quot; FOREVER · BEST VIBES ONLY ✨
              </p>
            </div>
          </div>

          {/* Right Stub: Pulsing Rose-Gold Stamp Zone & APPROVED 17 Stamp */}
          <div className="relative flex w-[31%] flex-col items-center justify-center pl-2">
            {/* Softly pulsing rose-gold outline before stamp */}
            <div
              className="flex h-[68px] w-[68px] flex-col items-center justify-center rounded-full border-[1.8px] border-dashed border-[#D88EA3]/80 bg-[#FCEBF0]/45 text-center transition-opacity duration-300 sm:h-[86px] sm:w-[86px]"
              style={{ opacity: isStamped ? 0.2 : 1 }}
            >
              <span
                className="px-1 font-semibold leading-tight text-[#9D3F5F]"
                style={{ fontSize: 'clamp(8.5px, 2vw, 11px)' }}
              >
                Tap to stamp ✨
              </span>
            </div>

            {/* Golden Confetti Flecks Burst on Stamp */}
            {fleckOpacity > 0.01 && (
              <svg
                viewBox="-70 -70 140 140"
                className="pointer-events-none absolute inset-0 m-auto h-36 w-36 overflow-visible"
                style={{ opacity: fleckOpacity }}
                aria-hidden="true"
              >
                {STAMP_FLECKS.map((f, idx) => {
                  const spread = cubicBezierEaseOut(fleckT);
                  return (
                    <circle
                      key={idx}
                      cx={(f.dx * spread).toFixed(1)}
                      cy={(f.dy * spread).toFixed(1)}
                      r={f.r}
                      fill={f.color}
                    />
                  );
                })}
              </svg>
            )}

            {/* Slammed Vintage Rubber Stamp: APPROVED 17 ✨ */}
            {isStamped && (
              <div
                data-testid="scrapbook-ticket-stamp"
                className="pointer-events-none absolute flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-[3px] border-[#B81F3A] bg-[#FFF2F5]/88 text-center shadow-[0_6px_14px_-4px_rgba(148,18,46,0.35)] will-change-transform sm:h-[94px] sm:w-[94px]"
                style={{
                  opacity: stampOpacity,
                  transform: `rotate(-11deg) scale3d(${stampScale.toFixed(3)}, ${stampScale.toFixed(3)}, 1)`,
                }}
              >
                <div className="flex h-[62px] w-[62px] flex-col items-center justify-center rounded-full border border-[#B81F3A]/65 sm:h-[80px] sm:w-[80px]">
                  <span
                    className="font-extrabold uppercase tracking-[0.09em] text-[#A91833]"
                    style={{ fontSize: 'clamp(9px, 2.1vw, 11px)' }}
                  >
                    APPROVED
                  </span>
                  <span
                    className="font-black leading-none text-[#A91833]"
                    style={{
                      fontFamily: "'Fraunces', Georgia, serif",
                      fontSize: 'clamp(16px, 3.8vw, 22px)',
                    }}
                  >
                    17 ✨
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   TRANSITION 2 (14.0s -> 15.2s): Deep Crimson Torn-Paper Wipe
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
      <svg viewBox="0 0 1000 1180" preserveAspectRatio="none" className="h-full w-full">
        <defs>
          <filter id="crimsonTearShadow34" x="-5%" y="-5%" width="110%" height="115%">
            <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#3A0303" floodOpacity="0.45" />
          </filter>
        </defs>
        <path
          d="M 0 0 L 1000 0 L 1000 1072 L 968 1082 L 932 1068 L 892 1088 L 854 1074 L 810 1094 L 774 1078 L 732 1092 L 690 1072 L 648 1090 L 606 1074 L 560 1096 L 518 1076 L 474 1092 L 432 1072 L 386 1094 L 344 1076 L 300 1088 L 258 1070 L 214 1092 L 172 1074 L 128 1090 L 84 1074 L 40 1088 L 0 1072 Z"
          fill="#6B0606"
          filter="url(#crimsonTearShadow34)"
        />
        <path
          d="M 0 0 L 1000 0 L 1000 1062 L 976 1070 L 952 1058 L 926 1072 L 896 1062 L 866 1078 L 838 1064 L 808 1076 L 780 1060 L 748 1074 L 718 1064 L 688 1078 L 656 1062 L 626 1074 L 594 1060 L 562 1076 L 532 1064 L 502 1078 L 468 1060 L 438 1074 L 406 1062 L 376 1078 L 344 1060 L 312 1074 L 282 1062 L 250 1076 L 220 1060 L 188 1074 L 156 1062 L 126 1078 L 94 1060 L 64 1074 L 32 1062 L 0 1070 Z"
          fill="#8F0B0B"
        />
      </svg>
    </div>
  );
}

/* ============================================================================
   SCENE 5 (15.2s -> 22.2s): Canon Digicam 1:1 Slideshow + Retro HUD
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

export function CrimsonDigicamScene({
  elapsedMs,
  entranceProgress,
  photoIndex,
  photoSlotProgress,
  shutterFlashOpacity,
  canonTapPulse = 0,
}: {
  elapsedMs: number;
  entranceProgress: number;
  photoIndex: number;
  photoSlotProgress: number;
  shutterFlashOpacity: number;
  canonTapPulse?: number;
}) {
  const sec = elapsedMs / 1000;
  const activePhoto = SCRAPBOOK_CANON_PHOTOS[photoIndex] ?? SCRAPBOOK_CANON_PHOTOS[0];
  const tapDip = canonTapPulse > 0 ? Math.sin(clampUnit(canonTapPulse) * Math.PI) * 0.024 : 0;
  const camScale = (0.93 + 0.07 * entranceProgress) * (1 - tapDip);
  const camFloatY = Math.sin(sec * 2.1) * 3;
  const photoZoom = 1.04 - 0.04 * cubicBezierEaseOut(photoSlotProgress);
  const recDotOpacity = Math.sin(sec * 6.4) > -0.15 ? 0.96 : 0.25;

  return (
    <div
      data-testid="scrapbook-scene-digicam"
      className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[#8F0B0B]"
    >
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

      {/* Center Retro Silver Canon Digicam (Back View, strict 1:1 square LCD) */}
      <div
        data-testid="scrapbook-canon-camera"
        role="button"
        tabIndex={0}
        aria-label="Advance Canon birthday photo"
        className="relative z-10 cursor-pointer will-change-transform"
        style={{
          width: 'min(88vw, 620px, calc(68dvh * 1.52))',
          aspectRatio: '760 / 500',
          transform: `translate3d(0, ${camFloatY.toFixed(2)}px, 0) rotate(-5deg) scale3d(${camScale.toFixed(4)}, ${camScale.toFixed(4)}, 1)`,
          opacity: clampUnit(entranceProgress * 1.35),
        }}
      >
        <svg
          viewBox="0 0 760 500"
          className="h-full w-full drop-shadow-[0_22px_28px_rgba(32,2,2,0.52)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="canonMetalBody34" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#DFDFDA" />
              <stop offset="28%" stopColor="#C8C8C4" />
              <stop offset="72%" stopColor="#AEADA7" />
              <stop offset="100%" stopColor="#8F8E88" />
            </linearGradient>
            <linearGradient id="canonTopRim34" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ECECE8" />
              <stop offset="100%" stopColor="#A9A8A2" />
            </linearGradient>
            <linearGradient id="canonBezel34" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7A7B77" />
              <stop offset="50%" stopColor="#B8B8B3" />
              <stop offset="100%" stopColor="#656662" />
            </linearGradient>
            <radialGradient id="dpadMetal34" cx="42%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#EAEAE6" />
              <stop offset="55%" stopColor="#C2C1BC" />
              <stop offset="86%" stopColor="#9B9A94" />
              <stop offset="100%" stopColor="#7A7973" />
            </radialGradient>
            <radialGradient id="viewfinderGlass34" cx="40%" cy="35%" r="60%">
              <stop offset="0%" stopColor="#354656" />
              <stop offset="55%" stopColor="#16181D" />
              <stop offset="100%" stopColor="#090A0D" />
            </radialGradient>
          </defs>

          <rect x="520" y="14" width="114" height="32" rx="10" fill="url(#canonTopRim34)" stroke="#82827C" strokeWidth="2" />
          {[536, 548, 560, 572, 584, 596, 608, 620].map((rx) => (
            <line key={rx} x1={rx} y1="18" x2={rx} y2="34" stroke="#7E7E78" strokeWidth="1.6" opacity="0.6" />
          ))}

          <rect x="16" y="38" width="728" height="444" rx="34" fill="url(#canonMetalBody34)" stroke="#73726C" strokeWidth="3" />
          <rect x="22" y="44" width="716" height="432" rx="30" fill="none" stroke="#F4F4F0" strokeWidth="2.5" opacity="0.58" />

          <rect x="414" y="50" width="84" height="62" rx="18" fill="#9A9A94" stroke="#6E6E68" strokeWidth="2.5" />
          <circle cx="456" cy="81" r="23" fill="url(#viewfinderGlass34)" stroke="#404247" strokeWidth="4" />
          <circle cx="449" cy="74" r="6" fill="#77B6D9" opacity="0.45" />
          <circle cx="463" cy="87" r="2.8" fill="#B5E5C8" opacity="0.4" />
          <circle cx="510" cy="73" r="4.5" fill="#4B4C48" />
          <circle cx="510" cy="89" r="4.5" fill="#5A9F64" opacity="0.88" />

          <rect x="530" y="52" width="150" height="58" rx="14" fill="#B3B2AC" stroke="#7F7F79" strokeWidth="2" />
          <rect x="566" y="62" width="76" height="24" rx="8" fill="#D4D3CE" stroke="#787872" strokeWidth="1.8" />
          <rect x="598" y="65" width="38" height="18" rx="5" fill="#8E8D87" />
          <path d="M 547 99 L 558 94 L 558 104 Z" fill="#3B6299" />
          <rect x="596" y="93" width="14" height="10" rx="2" fill="#B82A2A" />
          <circle cx="603" cy="98" r="2.6" fill="#E8E8E4" />
          <circle cx="656" cy="98" r="4.5" fill="#424340" />

          {[
            [612, 162], [628, 162], [644, 162],
            [604, 178], [620, 178], [636, 178], [652, 178],
            [612, 194], [628, 194], [644, 194],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="3.4" fill="#3D3E3A" />
          ))}

          <circle cx="462" cy="176" r="26" fill="url(#dpadMetal34)" stroke="#75746E" strokeWidth="2.4" />
          <rect x="451" y="168" width="22" height="15" rx="3" fill="none" stroke="#3E6EA8" strokeWidth="2.4" />

          <g transform="translate(572 308)">
            <circle cx="0" cy="0" r="96" fill="#8C8B85" stroke="#62615C" strokeWidth="2.5" />
            <circle cx="0" cy="0" r="86" fill="url(#dpadMetal34)" stroke="#76756F" strokeWidth="2.2" />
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

            <circle cx="0" cy="0" r="38" fill="url(#canonTopRim34)" stroke="#686762" strokeWidth="2.6" />
            <text x="0" y="-5" textAnchor="middle" fill="#2A2B28" style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'sans-serif' }}>
              FUNC.
            </text>
            <text x="0" y="12" textAnchor="middle" fill="#2A2B28" style={{ fontSize: '13px', fontWeight: 800, fontFamily: 'sans-serif' }}>
              SET
            </text>
          </g>

          <g transform="translate(514 438)">
            <circle cx="0" cy="0" r="26" fill="url(#dpadMetal34)" stroke="#75746E" strokeWidth="2.4" />
            <text x="0" y="4" textAnchor="middle" fill="#2E2F2C" style={{ fontSize: '11px', fontWeight: 700, fontFamily: 'sans-serif' }}>
              DISP.
            </text>
          </g>
          <g transform="translate(626 438)">
            <circle cx="0" cy="0" r="26" fill="url(#dpadMetal34)" stroke="#75746E" strokeWidth="2.4" />
            <text x="0" y="4" textAnchor="middle" fill="#2E2F2C" style={{ fontSize: '11px', fontWeight: 700, fontFamily: 'sans-serif' }}>
              MENU
            </text>
          </g>

          <rect x="40" y="96" width="348" height="376" rx="18" fill="url(#canonBezel34)" stroke="#646561" strokeWidth="2.5" />
          <rect x="56" y="142" width="316" height="316" rx="8" fill="#171718" stroke="#444542" strokeWidth="2" />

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

        {/* Strict 1:1 Square LCD Photo Slideshow + Retro Digicam HUD Overlay */}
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
                'linear-gradient(135deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 42%, rgba(20,10,16,0.14) 100%)',
            }}
          />

          {/* Top-Left Retro HUD: Blinking Red-Coral Dot + Monospace 1 / 5 Counter */}
          <div
            data-testid="scrapbook-digicam-counter"
            className="pointer-events-none absolute left-2 top-1.5 z-10 flex items-center gap-1.5 rounded-sm bg-black/28 px-1.5 py-0.5 backdrop-blur-[2px]"
          >
            <span
              aria-hidden="true"
              className="inline-block h-1.5 w-1.5 rounded-full bg-[#FF4D63] shadow-[0_0_6px_#FF4D63]"
              style={{ opacity: recDotOpacity }}
            />
            <span className="font-mono text-[9.5px] font-bold tracking-[0.08em] text-[#FFF9F2] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] sm:text-[11px]">
              {photoIndex + 1} / {SCRAPBOOK_CANON_PHOTOS.length}
            </span>
          </div>

          {/* Bottom-Right Retro Warm-Amber Digicam Date Stamp (spaces only, ZERO dashes!) */}
          <div
            data-testid="scrapbook-digicam-date"
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 right-2 z-10 font-mono text-[9.5px] font-bold tracking-[0.12em] text-[#FFBE55] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] sm:text-[11.5px]"
            style={{ textShadow: '0 0 8px rgba(255, 180, 64, 0.55), 0 1px 2px rgba(0,0,0,0.95)' }}
          >
            03 12 2026
          </div>

          {/* Crisp 160ms White Shutter Flash */}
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
   SCENE 6 (22.2s -> 27.6s): Developed Polaroids & Washi-Tape Scrapbook Wall
   ============================================================================ */

export function PolaroidWashiWallScene({
  elapsedMs,
  opacity,
  selectedIdx,
  popPulse,
}: {
  elapsedMs: number;
  opacity: number;
  selectedIdx: number | null;
  popPulse: number;
}) {
  const laydownBase = SCRAPBOOK_34_MARKS.polaroidLaydownStartMs;

  return (
    <div
      data-testid="scrapbook-scene-polaroids"
      className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden px-3 py-12 sm:px-6"
      style={{
        opacity,
        backgroundColor: '#FFF6F0',
        backgroundImage:
          'radial-gradient(circle at 20% 18%, rgba(252, 224, 236, 0.65) 0%, rgba(255, 246, 240, 0) 48%), ' +
          'radial-gradient(circle at 82% 80%, rgba(246, 226, 186, 0.45) 0%, rgba(255, 246, 240, 0) 52%)',
      }}
    >
      {/* Delicate Stationery Corner Doodles */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-5 top-8 select-none text-lg text-[#D988A6]/70 sm:left-9 sm:top-10 sm:text-2xl"
      >
        ✨
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-6 top-8 select-none text-lg text-[#D988A6]/70 sm:right-10 sm:top-10 sm:text-2xl"
      >
        🎀
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-16 right-6 select-none font-serif text-base font-bold italic text-[#C5839A]/50 sm:right-10 sm:text-xl"
      >
        17
      </span>

      {/* Balanced Non-Overlapping 5-Polaroid Collage (flex-wrap 2+2+1 on phones, 3+2 on wide tablets) */}
      <div className="relative z-10 flex w-full max-w-[min(94vw,660px)] flex-wrap items-center justify-center gap-x-3.5 gap-y-4 sm:gap-x-5 sm:gap-y-5">
        {SCRAPBOOK_CANON_PHOTOS.map((photo, idx) => {
          const cardStart = laydownBase + idx * 320;
          const cardT = cubicBezierEaseOut((elapsedMs - cardStart) / 480);
          const isSelected = selectedIdx === idx;
          const rotateDeg = isSelected ? 0 : photo.cardRotate;
          const baseScale = isSelected ? 1.14 : 0.92 + 0.08 * cardT;
          const slideY = (1 - cardT) * 38;
          const sparkleOpacity = isSelected ? Math.sin(clampUnit(popPulse) * Math.PI) : 0;

          return (
            <div
              key={photo.src}
              data-testid={`scrapbook-polaroid-${idx}`}
              data-selected={isSelected ? 'true' : 'false'}
              role="button"
              tabIndex={0}
              aria-label={`Inspect Polaroid ${photo.caption}`}
              className="relative flex w-[clamp(108px,36vw,176px)] cursor-pointer flex-col items-center rounded-[4px] bg-[#FFFEFC] p-1.5 pb-2.5 shadow-[0_12px_24px_-10px_rgba(112,56,74,0.34)] transition-[transform,box-shadow] duration-300 sm:w-[clamp(142px,24vw,182px)] sm:p-2 sm:pb-3"
              style={{
                zIndex: isSelected ? 30 : 10 + idx,
                opacity: cardT,
                transform: `translate3d(0, ${slideY.toFixed(1)}px, 0) rotate(${rotateDeg}deg) scale3d(${baseScale.toFixed(3)}, ${baseScale.toFixed(3)}, 1)`,
                boxShadow: isSelected
                  ? '0 24px 40px -12px rgba(104, 34, 58, 0.44), 0 0 0 2px rgba(244, 206, 128, 0.85)'
                  : undefined,
              }}
            >
              {/* Semi-Transparent Pastel Washi-Tape Strip Pinned at Top */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 left-1/2 h-4 w-12 -translate-x-1/2 rounded-[2px] shadow-[0_2px_4px_rgba(90,48,60,0.12)] sm:h-4.5 sm:w-14"
                style={{
                  backgroundColor: photo.tapeColor,
                  transform: `translateX(-50%) rotate(${photo.tapeRotate}deg)`,
                }}
              />

              {/* Corner Golden Sparkles on Pop */}
              {isSelected && sparkleOpacity > 0.02 && (
                <>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-2 -top-2 text-sm text-[#EAB949]"
                    style={{ opacity: sparkleOpacity }}
                  >
                    ✦
                  </span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-2 -right-2 text-sm text-[#EAB949]"
                    style={{ opacity: sparkleOpacity }}
                  >
                    ✨
                  </span>
                </>
              )}

              {/* Crisp 1:1 Developed Photo Frame */}
              <div className="relative aspect-square w-full overflow-hidden rounded-[2px] bg-[#22161A]">
                <img
                  src={photo.src}
                  alt={photo.alt}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center"
                />
              </div>

              {/* Playful Platonic Handwritten Caption on Bottom White Border */}
              <p
                className={`mt-1.5 truncate px-0.5 text-center transition-colors duration-200 ${
                  isSelected ? 'font-bold text-[#9B224B]' : 'font-medium text-[#5A2D3E]'
                }`}
                style={{
                  fontFamily: "'Fraunces', Georgia, serif",
                  fontStyle: 'italic',
                  fontSize: 'clamp(10.5px, 2.5vw, 13px)',
                }}
              >
                {photo.caption}
              </p>
            </div>
          );
        })}
      </div>

      {/* Subtle Interactive Hint Underneath Collage */}
      <p
        data-testid="scrapbook-polaroid-hint"
        className="pointer-events-none relative z-10 mt-5 rounded-full border border-[#EBC6D4]/80 bg-white/75 px-3.5 py-1 text-[11.5px] font-semibold tracking-wide text-[#7E3552] shadow-sm backdrop-blur-sm sm:mt-6 sm:text-[13px]"
        style={{
          opacity: cubicBezierEaseOut((elapsedMs - (laydownBase + 900)) / 420),
        }}
      >
        Tap any Polaroid ✨
      </p>
    </div>
  );
}

/* ============================================================================
   SCENE 7 (27.6s -> 31.0s): Strawberry Cake Wish Callback
   ============================================================================ */

export function StrawberryCakeWishScene({
  elapsedMs,
  opacity,
  wishElapsedMs,
}: {
  elapsedMs: number;
  opacity: number;
  wishElapsedMs: number | null;
}) {
  const sec = elapsedMs / 1000;
  const isPuffed = wishElapsedMs !== null && wishElapsedMs >= 0;
  const puffT = isPuffed ? clampUnit(wishElapsedMs / 820) : 0;

  const flameScaleX = 1 + Math.sin(sec * 15.5) * 0.08;
  const flameScaleY = 1 + Math.cos(sec * 18.2) * 0.11;
  const flameTilt = Math.sin(sec * 10.6) * 5.2;
  const flameOpacity = isPuffed ? Math.max(0, 1 - puffT * 5) : 1;

  const smokeRiseY = -puffT * 64;
  const smokeOpacity = isPuffed ? Math.sin(clampUnit(puffT) * Math.PI) * 0.78 : 0;
  const wishHaloScale = isPuffed ? 1 + cubicBezierEaseOut(puffT) * 2.1 : 1;
  const wishHaloOpacity = isPuffed ? Math.sin(clampUnit(puffT) * Math.PI) * 0.9 : 0;

  return (
    <div
      data-testid="scrapbook-scene-wish"
      className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden px-4"
      style={{
        opacity,
        background: 'radial-gradient(circle at 50% 44%, #FFF9F5 0%, #FCE7F0 58%, #F4D5E3 100%)',
      }}
    >
      {/* Soft Golden Radiant Aura on Candle Blowout */}
      {wishHaloOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute h-64 w-64 rounded-full will-change-transform"
          style={{
            opacity: wishHaloOpacity,
            transform: `scale3d(${wishHaloScale.toFixed(3)}, ${wishHaloScale.toFixed(3)}, 1)`,
            background:
              'radial-gradient(circle, rgba(255,244,196,0.95) 0%, rgba(247,210,126,0.5) 45%, rgba(247,210,126,0) 75%)',
          }}
        />
      )}

      {/* Centered Upgraded 2-Tier Strawberry Birthday Cake (Full-Circle Callback to Scene 1) */}
      <div
        data-testid="scrapbook-cake-wish"
        data-puffed={isPuffed ? 'true' : 'false'}
        role="button"
        tabIndex={0}
        aria-label="Tap the birthday candle flame for a wish"
        className="relative z-10 flex cursor-pointer flex-col items-center select-none"
      >
        <svg
          viewBox="-155 -170 310 295"
          className="h-auto w-[min(78vw,320px)] drop-shadow-[0_18px_28px_rgba(140,46,74,0.22)]"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="wishCandleHalo34" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFF7BE" stopOpacity="0.96" />
              <stop offset="48%" stopColor="#FFD37C" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#FFD37C" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="cakePlateGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F1DDE4" />
              <stop offset="50%" stopColor="#FFFBF8" />
              <stop offset="100%" stopColor="#E9CDD8" />
            </linearGradient>
          </defs>

          {/* Scalloped Porcelain Cake Stand Plate */}
          <ellipse cx="0" cy="95" rx="126" ry="20" fill="#D4AEBC" opacity="0.4" />
          <ellipse cx="0" cy="90" rx="118" ry="18" fill="url(#cakePlateGrad)" stroke="#E3C4CF" strokeWidth="2" />

          {/* Bottom Tier */}
          <rect x="-94" y="16" width="188" height="72" rx="16" fill="#FAF1EB" stroke="#E5CFC1" strokeWidth="2.2" />
          <ellipse cx="0" cy="16" rx="94" ry="14" fill="#FFF9F5" stroke="#E5CFC1" strokeWidth="2" />
          <path
            d="M -90 32 Q -68 52 -45 34 Q -22 52 0 34 Q 22 52 45 34 Q 68 52 90 32"
            fill="none"
            stroke="#C11F2D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {[-68, -22, 22, 68].map((bx) => (
            <g key={bx} transform={`translate(${bx} 56)`}>
              <circle cx="0" cy="0" r="5" fill="#C92231" />
              <path d="M -8 13 Q 0 3 8 13" fill="none" stroke="#C92231" strokeWidth="2.6" strokeLinecap="round" />
            </g>
          ))}

          {/* Top Tier */}
          <rect x="-62" y="-48" width="124" height="62" rx="14" fill="#FFF7F2" stroke="#E5CFC1" strokeWidth="2.2" />
          <ellipse cx="0" cy="-48" rx="62" ry="11" fill="#FFFCF9" stroke="#E5CFC1" strokeWidth="2" />
          <path
            d="M -58 -32 Q -38 -15 -20 -30 Q 0 -13 20 -30 Q 38 -15 58 -32"
            fill="none"
            stroke="#C11F2D"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Glossy Strawberries Crowning the Top Tier */}
          {[-38, 38].map((sx) => (
            <g key={sx} transform={`translate(${sx} -52)`}>
              <path d="M 0 10 C -11 8, -12 -6, 0 -10 C 12 -6, 11 8, 0 10 Z" fill="#C81E2B" />
              <path d="M -6 -8 L 0 -4 L 6 -8 L 3 -12 L 0 -9 L -3 -12 Z" fill="#467A3B" />
              <circle cx="-3" cy="-1" r="1.3" fill="#FFF3D2" opacity="0.85" />
              <circle cx="3" cy="2" r="1.3" fill="#FFF3D2" opacity="0.85" />
            </g>
          ))}

          {/* Striped Birthday Candle */}
          <g transform="translate(0 -50)">
            <rect x="-5.5" y="-58" width="11" height="60" rx="4.5" fill="#FDE7DF" stroke="#D86E70" strokeWidth="1.9" />
            <path d="M -5 -42 L 5 -35 M -5 -24 L 5 -17 M -5 -6 L 5 1" stroke="#D94854" strokeWidth="2.3" />
            <line x1="0" y1="-58" x2="0" y2="-67" stroke="#3D1F1B" strokeWidth="2.2" strokeLinecap="round" />

            {/* Flickering Golden Candle Flame */}
            {flameOpacity > 0.01 && (
              <g style={{ opacity: flameOpacity }}>
                <circle cx="0" cy="-84" r="46" fill="url(#wishCandleHalo34)" />
                <g
                  transform={`translate(0 -70) rotate(${flameTilt.toFixed(1)}) scale(${flameScaleX.toFixed(2)} ${flameScaleY.toFixed(2)})`}
                >
                  <path d="M 0 -32 C 14 -14, 12 3, 0 5 C -12 3, -14 -14, 0 -32 Z" fill="#F68D2E" />
                  <path d="M 0 -22 C 7 -11, 7 1, 0 3 C -7 1, -7 -11, 0 -22 Z" fill="#FFF4B8" />
                </g>
              </g>
            )}

            {/* Delicate Curling Pastel Smoke Ribbon + Sparkles Once Extinguished */}
            {smokeOpacity > 0.01 && (
              <g
                style={{
                  opacity: smokeOpacity,
                  transform: `translate3d(0, ${smokeRiseY.toFixed(1)}px, 0)`,
                }}
              >
                <path
                  d="M 0 -70 C -12 -86, 14 -102, -4 -120 C -16 -132, 8 -144, 0 -158"
                  fill="none"
                  stroke="#E9CBD8"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                <path
                  d="M 2 -74 C 14 -88, -10 -106, 6 -124"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  opacity="0.75"
                />
                <circle cx="-22" cy="-98" r="3" fill="#F2C667" />
                <circle cx="24" cy="-112" r="2.6" fill="#E89CB7" />
                <circle cx="14" cy="-84" r="2.2" fill="#F7DA8A" />
              </g>
            )}
          </g>
        </svg>

        {/* Soft Floating Wish Prompt */}
        <p
          data-testid="scrapbook-wish-prompt"
          className="mt-2 rounded-full border border-[#EBC0D1]/85 bg-white/80 px-4 py-1.5 text-[13px] font-semibold tracking-wide text-[#732645] shadow-[0_8px_20px_-8px_rgba(146,56,88,0.3)] backdrop-blur-sm transition-all duration-300 sm:text-[14.5px]"
          style={{
            fontFamily: "'Fraunces', Georgia, serif",
            fontStyle: 'italic',
          }}
        >
          {isPuffed ? 'Wish made ✨' : 'Tap the flame for a wish ✨'}
        </p>
      </div>
    </div>
  );
}

/* ============================================================================
   SCENE 8 (31.0s -> 34.0s): Warm Pastel Celebratory Finale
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
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 247, 242, 0.25) 45%, rgba(243, 232, 255, 0) 76%)',
        }}
      />

      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <filter id="finaleBokehBlur34" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <linearGradient id="goldStarGrad34" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F9DF96" />
            <stop offset="55%" stopColor="#E6B85C" />
            <stop offset="100%" stopColor="#D79E3F" />
          </linearGradient>
        </defs>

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
              filter="url(#finaleBokehBlur34)"
            />
          );
        })}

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
              <path d={d} fill="url(#goldStarGrad34)" />
            </g>
          );
        })}
      </svg>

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
          Happiest Birthday, Morgan!
        </h2>
      </div>
    </div>
  );
}

/* ============================================================================
   UNIFIED 8-SCENE STAGE COMPOSITOR + PAPER GRAIN + WARM VIGNETTE
   ============================================================================ */

export function ScrapbookStageLayers({
  frame,
  interactive,
}: {
  frame: Scrapbook34FrameState;
  interactive: ScrapbookInteractiveState;
}) {
  const { elapsedMs } = frame;

  // Transition 1: Pastel Cloud Wipe (1800ms -> 3400ms)
  const cloudLinear = clampUnit(
    (elapsedMs - SCRAPBOOK_34_MARKS.cloudWipeStartMs) /
      (SCRAPBOOK_34_MARKS.cloudWipeEndMs - SCRAPBOOK_34_MARKS.cloudWipeStartMs),
  );
  const smoothCloudProgress = cubicBezierEaseOut(cloudLinear);
  const cloudEntryOpacity = clampUnit((elapsedMs - SCRAPBOOK_34_MARKS.cloudWipeStartMs) / 240);
  const cloudExitFeather =
    elapsedMs > 3180 ? 1 - cubicBezierEaseOut((elapsedMs - 3180) / 420) : 1;
  const cloudOpacity = cloudEntryOpacity * cloudExitFeather;
  const showCloudWipe =
    elapsedMs >= SCRAPBOOK_34_MARKS.cloudWipeStartMs &&
    elapsedMs <= 3620 &&
    cloudOpacity > 0.005;

  // Scene 2: Envelope + Wax Seal Pop (6600ms auto or user tap during beats 2/1)
  const effectiveWaxPopMs = interactive.waxPopAtMs ?? SCRAPBOOK_34_MARKS.waxAutoPopMs;
  const flapOpenProgress =
    elapsedMs >= effectiveWaxPopMs ? clampUnit((elapsedMs - effectiveWaxPopMs) / 760) : 0;
  const sealTapReady = elapsedMs >= 5800 && elapsedMs < SCRAPBOOK_34_MARKS.scene3StartMs;
  const smoothEnvelopeOut =
    elapsedMs >= 7360 ? 1 - cubicBezierEaseOut((elapsedMs - 7360) / 400) : 1;
  const smoothEnvelopeOpacity =
    elapsedMs < 3680 ? cubicBezierEaseOut((elapsedMs - 3320) / 340) : smoothEnvelopeOut;
  const smoothEnvelopeScale =
    elapsedMs < 3820
      ? 0.93 + 0.07 * cubicBezierEaseOut((elapsedMs - 3340) / 480)
      : elapsedMs >= 7360
        ? 1 + 0.04 * cubicBezierEaseOut((elapsedMs - 7360) / 400)
        : 1;

  // Scene 3: Torn Parchment Note + Line-by-Line Handwritten Ink Reveal (7.4s -> 11.0s)
  const smoothNoteUnfold = cubicBezierEaseOut(
    (elapsedMs - SCRAPBOOK_34_MARKS.scene3StartMs) / 420,
  );
  const smoothNoteExit =
    elapsedMs >= 10620 ? cubicBezierEaseOut((elapsedMs - 10620) / 380) : 0;
  const line1Reveal = clampUnit(
    (elapsedMs - SCRAPBOOK_34_MARKS.noteLine1StartMs) /
      (SCRAPBOOK_34_MARKS.noteLine1EndMs - SCRAPBOOK_34_MARKS.noteLine1StartMs),
  );
  const line2Reveal = clampUnit(
    (elapsedMs - SCRAPBOOK_34_MARKS.noteLine2StartMs) /
      (SCRAPBOOK_34_MARKS.noteLine2EndMs - SCRAPBOOK_34_MARKS.noteLine2StartMs),
  );
  const flourishReveal = clampUnit(
    (elapsedMs - SCRAPBOOK_34_MARKS.noteFlourishStartMs) /
      (SCRAPBOOK_34_MARKS.noteFlourishEndMs - SCRAPBOOK_34_MARKS.noteFlourishStartMs),
  );

  // Scene 4: Chapter 17 Keepsake Ticket & Stamp (11.0s -> 15.2s)
  const ticketEntrance = cubicBezierEaseOut(
    (elapsedMs - (SCRAPBOOK_34_MARKS.scene4StartMs - 60)) / 420,
  );
  const effectiveStampMs = interactive.ticketStampedAtMs ?? SCRAPBOOK_34_MARKS.ticketAutoStampMs;
  const stampElapsedMs = elapsedMs >= effectiveStampMs ? elapsedMs - effectiveStampMs : null;

  // Transition 2: Crimson Torn-Paper Wipe (14.0s -> 15.2s)
  const crimsonLinear = clampUnit(
    (elapsedMs - SCRAPBOOK_34_MARKS.crimsonWipeStartMs) /
      (SCRAPBOOK_34_MARKS.crimsonWipeEndMs - SCRAPBOOK_34_MARKS.crimsonWipeStartMs),
  );
  const smoothCrimsonProgress = cubicBezierEaseOut(crimsonLinear);
  const crimsonExitFeather =
    elapsedMs > 15080 ? 1 - cubicBezierEaseOut((elapsedMs - 15080) / 280) : 1;
  const showCrimsonWipe =
    elapsedMs >= SCRAPBOOK_34_MARKS.crimsonWipeStartMs &&
    elapsedMs <= 15380 &&
    crimsonExitFeather > 0.005;

  // Scene 5: Canon Digicam 1:1 Slideshow (15.2s -> 22.2s)
  const digicamEntrance = cubicBezierEaseOut(
    (elapsedMs - (SCRAPBOOK_34_MARKS.scene5StartMs - 140)) / 520,
  );
  const canonSlot = computeCanonSlotState(elapsedMs);

  // Scene 6: Warm Cream Paper Cross-Wipe into Washi-Tape Polaroid Wall (22.2s -> 27.6s)
  const polaroidFadeIn = cubicBezierEaseOut(
    (elapsedMs - SCRAPBOOK_34_MARKS.scene6StartMs) / 450,
  );

  // Scene 7: Dissolve into Strawberry Cake Wish Callback (27.6s -> 31.0s)
  const wishFadeIn = cubicBezierEaseOut(
    (elapsedMs - SCRAPBOOK_34_MARKS.scene7StartMs) / 450,
  );
  const effectiveWishPuffMs = interactive.wishPuffedAtMs ?? SCRAPBOOK_34_MARKS.wishAutoPuffMs;
  const wishElapsedMs = elapsedMs >= effectiveWishPuffMs ? elapsedMs - effectiveWishPuffMs : null;

  // Champagne-Gold Sparkle Bloom Bridging Scene 7 -> Scene 8 (peaks at 31.0s)
  const bloomRampIn =
    elapsedMs >= 30640 && elapsedMs < SCRAPBOOK_34_MARKS.scene8StartMs
      ? Math.pow(clampUnit((elapsedMs - 30640) / 360), 1.5) * 0.96
      : 0;
  const bloomFadeOut =
    elapsedMs >= SCRAPBOOK_34_MARKS.scene8StartMs && elapsedMs < 31440
      ? 0.96 * (1 - cubicBezierEaseOut((elapsedMs - SCRAPBOOK_34_MARKS.scene8StartMs) / 440))
      : 0;
  const champagneBloomOpacity = Math.max(bloomRampIn, bloomFadeOut);

  // Scene 8: Warm Pastel Celebratory Finale (31.0s -> 34.0s)
  const finaleElapsedMs = Math.max(0, elapsedMs - SCRAPBOOK_34_MARKS.scene8StartMs);
  const finaleEntranceProgress = clampUnit(finaleElapsedMs / 540);

  return (
    <>
      {/* Scene 1: Gingham Scrapbook Cover (0.0s -> 3.4s) */}
      {frame.showScene1 && (
        <GinghamCoverScene elapsedMs={elapsedMs} introProgress={frame.coverIntroProgress} />
      )}

      {/* Scenes 2, 3 & 4 Shared Blush Stationery Desk + Corner Hearts + Tulips */}
      {frame.showStationeryBase && (
        <div className="absolute inset-0 z-10">
          <TulipEnvelopeBackdrop
            elapsedMs={elapsedMs}
            opacity={cubicBezierEaseOut((elapsedMs - 3260) / 340)}
          />

          {frame.showEnvelope && (
            <VintageWaxEnvelope
              scale={smoothEnvelopeScale}
              opacity={smoothEnvelopeOpacity}
              countdownLabel={frame.countdownLabel}
              countdownBeatProgress={frame.countdownBeatProgress}
              flapOpenProgress={flapOpenProgress}
              sealTapReady={sealTapReady}
            />
          )}

          {frame.showNote && (
            <TornParchmentNote
              unfoldProgress={smoothNoteUnfold}
              exitProgress={smoothNoteExit}
              line1Reveal={line1Reveal}
              line2Reveal={line2Reveal}
              flourishReveal={flourishReveal}
            />
          )}

          {frame.showTicket && (
            <Chapter17KeepsakeTicket
              entranceProgress={ticketEntrance}
              stampElapsedMs={stampElapsedMs}
            />
          )}
        </div>
      )}

      {/* Transition 1: Pastel Pink Cloud & Sparkle Wipe (1.8s -> 3.4s) */}
      {showCloudWipe && (
        <CloudSparkleWipe progress={smoothCloudProgress} opacity={cloudOpacity} />
      )}

      {/* Scene 5: Canon Digicam 1:1 Slideshow + Retro HUD (15.2s -> 22.2s) */}
      {frame.showDigicam && (
        <div className="absolute inset-0 z-20">
          <CrimsonDigicamScene
            elapsedMs={elapsedMs}
            entranceProgress={digicamEntrance}
            photoIndex={canonSlot.photoIndex}
            photoSlotProgress={canonSlot.slotProgress}
            shutterFlashOpacity={canonSlot.shutterFlashOpacity}
            canonTapPulse={interactive.canonTapPulse}
          />
        </div>
      )}

      {/* Transition 2: Deep Crimson Torn-Paper Wipe (14.0s -> 15.2s) */}
      {showCrimsonWipe && (
        <CrimsonTornWipe progress={smoothCrimsonProgress} opacity={crimsonExitFeather} />
      )}

      {/* Scene 6: Developed Polaroids & Washi-Tape Wall (22.2s -> 27.6s) */}
      {frame.showPolaroids && (
        <div className="absolute inset-0 z-25">
          <PolaroidWashiWallScene
            elapsedMs={elapsedMs}
            opacity={polaroidFadeIn}
            selectedIdx={interactive.selectedPolaroidIdx}
            popPulse={interactive.polaroidPopPulse}
          />
        </div>
      )}

      {/* Scene 7: Strawberry Cake Wish Callback (27.6s -> 31.0s) */}
      {frame.showWishCake && (
        <div className="absolute inset-0 z-30">
          <StrawberryCakeWishScene
            elapsedMs={elapsedMs}
            opacity={wishFadeIn}
            wishElapsedMs={wishElapsedMs}
          />
        </div>
      )}

      {/* Scene 8: Warm Pastel Celebratory Finale (31.0s -> 34.0s) */}
      {frame.showFinale && (
        <div className="absolute inset-0 z-35">
          <PastelCelebrationFinaleScene
            entranceProgress={finaleEntranceProgress}
            timeSec={finaleElapsedMs / 1000}
          />
        </div>
      )}

      {/* Champagne-Gold Sparkle Bloom bridging Scene 7 -> Scene 8 (peaks at 31.0s) */}
      {champagneBloomOpacity > 0.005 && (
        <div
          data-testid="scrapbook-champagne-bloom"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-40"
          style={{
            opacity: champagneBloomOpacity,
            background:
              'radial-gradient(circle at 50% 48%, #FFFDF5 0%, #FFF2CF 42%, #FCE8F0 100%)',
          }}
        />
      )}

      {/* Global Analog Paper Grain Texture (opacity 0.06) + Soft Warm Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-45"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(255,250,245,0) 58%, rgba(62,18,34,0.14) 100%)',
        }}
      >
        <svg className="h-full w-full opacity-[0.06]" aria-hidden="true">
          <filter id="scrapbookPaperGrain34">
            <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter="url(#scrapbookPaperGrain34)" />
        </svg>
      </div>
    </>
  );
}
