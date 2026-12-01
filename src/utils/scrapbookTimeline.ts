/**
 * Pure, framework-agnostic 14.8-second timeline math and copy for Stage 3.5
 * (ScrapbookTransition — between Stage 3 Origin Story and Stage 4 Main Page).
 *
 * ZERO-DASH RULE: Every user-facing string exported here contains zero dashes (-, –, —).
 */

export const SCRAPBOOK_TOTAL_DURATION_MS = 14800;
export const SCRAPBOOK_SKIP_REVEAL_MS = 3500;
export const SCRAPBOOK_EXIT_FADE_MS = 450;
export const SCRAPBOOK_AUDIO_FADE_OUT_MS = 350;
export const SCRAPBOOK_EXIT_FADE_START_MS = SCRAPBOOK_TOTAL_DURATION_MS - SCRAPBOOK_EXIT_FADE_MS; // 14350ms
export const SCRAPBOOK_AUDIO_SRC = '/3f0dce1d-8e43-41a0-88d7-b4a2bca422b3.mp3';

export const SCRAPBOOK_SCENE_MARKS = {
  scene1StartMs: 0,
  cloudWipeStartMs: 1000,
  cloudWipeEndMs: 2500,
  scene2StartMs: 2500,
  countdownStartMs: 3100,
  scene3StartMs: 5800,
  crimsonWipeStartMs: 7200,
  crimsonWipeEndMs: 8800,
  scene4StartMs: 8900,
  scene5StartMs: 13100,
  totalDurationMs: SCRAPBOOK_TOTAL_DURATION_MS,
} as const;

export const SCRAPBOOK_SLIDESHOW_INTERVAL_MS = 700;

/** Exact 5 birthday photos hosted locally in public/ (zero external fetches). */
export const SCRAPBOOK_DIGICAM_PHOTOS = [
  {
    src: '/IMG_20261201_235055.jpg',
    alt: 'Anamika birthday memory 1',
    objectPosition: '50% 30%',
  },
  {
    src: '/IMG_20261201_235154.jpg',
    alt: 'Anamika birthday memory 2',
    objectPosition: '50% 30%',
  },
  {
    src: '/IMG_20261201_234948.jpg',
    alt: 'Anamika birthday memory 3',
    objectPosition: '50% 30%',
  },
  {
    src: '/IMG_20261117_194409_723.jpg',
    alt: 'Anamika birthday memory 4',
    objectPosition: '50% 30%',
  },
  {
    src: '/IMG_20261126_132204_471.jpg',
    alt: 'Anamika birthday memory 5',
    objectPosition: '50% 42%',
  },
] as const;

export const SCRAPBOOK_COUNTDOWN_BEATS = [
  { label: 'Ready', startMs: 3100, endMs: 3700 },
  { label: 'In', startMs: 3700, endMs: 4200 },
  { label: '3', startMs: 4200, endMs: 4700 },
  { label: '2', startMs: 4700, endMs: 5200 },
  { label: '1', startMs: 5200, endMs: 5800 },
] as const;

export const SCRAPBOOK_COPY = {
  coverStroke1: 'Happy',
  coverStroke2: 'Birthday',
  coverStroke3: 'Morgan!',
  waxSealMonogram: 'M',
  noteHeading: 'Happy 17th Birthday, Anamika!',
  noteBody: 'Wishing you endless laughs, good vibes, and the happiest year ahead ✨',
  digicamBrand: 'Canon',
  digicamDateStamp: '03 DEC 2026',
  finaleHeadline: 'HAPPIEST BIRTHDAYYY!!!',
  skipLabel: 'Skip ✨',
  soundPillLabel: 'Tap for Sound 🔊',
} as const;

export type ScrapbookSceneId = 'cover' | 'envelope' | 'note' | 'digicam' | 'finale';

export interface ScrapbookFrameState {
  elapsedMs: number;
  isComplete: boolean;
  activeScene: ScrapbookSceneId;
  ambientBg: string;

  // Scene 1 (0.0s -> 2.5s)
  showScene1: boolean;
  coverIntroProgress: number;

  // Transition 1 (1.0s -> 2.5s)
  showCloudWipe: boolean;
  cloudWipeProgress: number;

  // Scene 2 & 3 shared blush tulip backdrop (2.45s -> 8.95s)
  showScene2Base: boolean;
  scene2BaseOpacity: number;

  // Scene 2 envelope & countdown (2.5s -> 5.8s)
  showEnvelope: boolean;
  envelopeScale: number;
  envelopeOpacity: number;
  countdownLabel: string | null;
  countdownBeatIndex: number;
  countdownBeatProgress: number;

  // Scene 3 torn parchment note (5.8s -> 7.5s, covered by crimson wipe 7.2s -> 8.9s)
  showNote: boolean;
  noteUnfoldProgress: number;
  noteTextOpacity: number;

  // Transition 2 (7.2s -> 8.9s)
  showCrimsonWipe: boolean;
  crimsonWipeProgress: number;

  // Scene 4 Canon digicam photo-dump (8.9s -> 13.1s)
  showScene4: boolean;
  digicamEntranceProgress: number;
  photoSlotIndex: number;
  photoIndex: number;
  photoSlotProgress: number;
  shutterFlashOpacity: number;

  // Scene 5 Wavy lavender checkerboard finale (13.1s -> 14.8s)
  showScene5: boolean;
  finaleEntranceProgress: number;
  finaleWaveTimeSec: number;

  // Controls & Exit
  showSkipButton: boolean;
  exitFadeOpacity: number;
}

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x) * (1 - x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function computeScrapbookFrame(rawElapsedMs: number): ScrapbookFrameState {
  const elapsedMs = Math.max(0, Math.min(SCRAPBOOK_TOTAL_DURATION_MS, rawElapsedMs));
  const isComplete = rawElapsedMs >= SCRAPBOOK_TOTAL_DURATION_MS;

  let activeScene: ScrapbookSceneId = 'cover';
  if (elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene5StartMs) {
    activeScene = 'finale';
  } else if (elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene4StartMs) {
    activeScene = 'digicam';
  } else if (elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene3StartMs) {
    activeScene = 'note';
  } else if (elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene2StartMs) {
    activeScene = 'envelope';
  }

  // Ambient backdrop around the centered 1:1 square stage (no black pillarboxes)
  let ambientBg = '#B93533'; // Warm gingham crimson
  if (elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene5StartMs) {
    ambientBg = '#D8DCEB'; // Soft lavender checkerboard mist
  } else if (elapsedMs >= SCRAPBOOK_SCENE_MARKS.crimsonWipeStartMs + 950) {
    ambientBg = '#7E0909'; // Deep crimson digicam backdrop
  } else if (elapsedMs >= SCRAPBOOK_SCENE_MARKS.cloudWipeStartMs + 900) {
    ambientBg = '#E6BECA'; // Blush pink envelope paper
  }

  // Scene 1: 0ms -> 2550ms
  const showScene1 = elapsedMs < 2550;
  const coverIntroProgress = easeOutCubic(elapsedMs / 520);

  // Transition 1: Pastel Pink Cloud & Sparkle Wipe (1000ms -> 2500ms)
  const cloudWipeProgress = easeInOutCubic(
    (elapsedMs - SCRAPBOOK_SCENE_MARKS.cloudWipeStartMs) /
      (SCRAPBOOK_SCENE_MARKS.cloudWipeEndMs - SCRAPBOOK_SCENE_MARKS.cloudWipeStartMs),
  );
  const showCloudWipe =
    elapsedMs >= SCRAPBOOK_SCENE_MARKS.cloudWipeStartMs &&
    elapsedMs <= SCRAPBOOK_SCENE_MARKS.cloudWipeEndMs + 160;

  // Scene 2 & 3 shared blush tulip backdrop
  const showScene2Base = elapsedMs >= 2420 && elapsedMs < 8950;
  const scene2BaseOpacity =
    elapsedMs < 2420 ? 0 : elapsedMs < 2680 ? easeOutCubic((elapsedMs - 2420) / 260) : 1;

  // Scene 2 Envelope (2500ms -> 5800ms, smoothly fades out as note unfolds 5800ms -> 6120ms)
  const showEnvelope = elapsedMs >= 2440 && elapsedMs < 6140;
  const envelopeIn = easeOutBack((elapsedMs - 2480) / 480);
  const envelopeOut = elapsedMs >= 5800 ? 1 - easeOutCubic((elapsedMs - 5800) / 300) : 1;
  const envelopeScale =
    elapsedMs < 2960
      ? 0.92 + 0.08 * envelopeIn
      : elapsedMs >= 5800
        ? 1 + 0.08 * easeOutCubic((elapsedMs - 5800) / 300)
        : 1;
  const envelopeOpacity =
    elapsedMs < 2760 ? easeOutCubic((elapsedMs - 2440) / 320) : envelopeOut;

  // Countdown beats (3.1s -> 5.8s)
  let countdownLabel: string | null = null;
  let countdownBeatIndex = -1;
  let countdownBeatProgress = 0;
  for (let i = 0; i < SCRAPBOOK_COUNTDOWN_BEATS.length; i += 1) {
    const beat = SCRAPBOOK_COUNTDOWN_BEATS[i];
    if (elapsedMs >= beat.startMs && elapsedMs < beat.endMs) {
      countdownLabel = beat.label;
      countdownBeatIndex = i;
      countdownBeatProgress = clamp01((elapsedMs - beat.startMs) / (beat.endMs - beat.startMs));
      break;
    }
  }

  // Scene 3 Torn Parchment Note (5800ms -> 8950ms)
  const showNote = elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene3StartMs && elapsedMs < 8950;
  const noteUnfoldProgress = easeOutCubic(
    (elapsedMs - SCRAPBOOK_SCENE_MARKS.scene3StartMs) / 560,
  );
  const noteTextOpacity = easeOutCubic(
    (elapsedMs - (SCRAPBOOK_SCENE_MARKS.scene3StartMs + 260)) / 420,
  );

  // Transition 2: Deep Crimson Torn-Paper Wipe (7200ms -> 8800ms, settled through 8950ms)
  const crimsonWipeProgress = easeInOutCubic(
    (elapsedMs - SCRAPBOOK_SCENE_MARKS.crimsonWipeStartMs) /
      (SCRAPBOOK_SCENE_MARKS.crimsonWipeEndMs - SCRAPBOOK_SCENE_MARKS.crimsonWipeStartMs),
  );
  const showCrimsonWipe =
    elapsedMs >= SCRAPBOOK_SCENE_MARKS.crimsonWipeStartMs && elapsedMs < 8960;

  // Scene 4: Retro Silver Canon Digicam Photo-Dump (8900ms -> 13100ms)
  const showScene4 =
    elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene4StartMs - 100 &&
    elapsedMs < SCRAPBOOK_SCENE_MARKS.scene5StartMs;
  const digicamElapsed = Math.max(0, elapsedMs - SCRAPBOOK_SCENE_MARKS.scene4StartMs);
  const digicamEntranceProgress = easeOutBack(
    (elapsedMs - (SCRAPBOOK_SCENE_MARKS.scene4StartMs - 40)) / 420,
  );
  const photoSlotIndex = Math.floor(digicamElapsed / SCRAPBOOK_SLIDESHOW_INTERVAL_MS);
  const photoIndex = photoSlotIndex % SCRAPBOOK_DIGICAM_PHOTOS.length;
  const photoSlotElapsedMs = digicamElapsed % SCRAPBOOK_SLIDESHOW_INTERVAL_MS;
  const photoSlotProgress = clamp01(photoSlotElapsedMs / SCRAPBOOK_SLIDESHOW_INTERVAL_MS);
  // Crisp 135ms white shutter flash right on each photo swap
  const shutterFlashOpacity =
    elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene4StartMs && photoSlotElapsedMs < 135
      ? 0.85 * (1 - photoSlotElapsedMs / 135)
      : 0;

  // Scene 5: Wavy Lavender Checkerboard Finale (13100ms -> 14800ms)
  const showScene5 = elapsedMs >= SCRAPBOOK_SCENE_MARKS.scene5StartMs;
  const finaleElapsed = Math.max(0, elapsedMs - SCRAPBOOK_SCENE_MARKS.scene5StartMs);
  const finaleEntranceProgress = easeOutBack(finaleElapsed / 380);
  const finaleWaveTimeSec = finaleElapsed / 1000;

  // Skip pill & seamless 450ms pastel fade-out into Stage 4
  const showSkipButton =
    elapsedMs >= SCRAPBOOK_SKIP_REVEAL_MS && elapsedMs < SCRAPBOOK_EXIT_FADE_START_MS;
  const exitFadeOpacity =
    elapsedMs >= SCRAPBOOK_EXIT_FADE_START_MS
      ? easeInOutCubic((elapsedMs - SCRAPBOOK_EXIT_FADE_START_MS) / SCRAPBOOK_EXIT_FADE_MS)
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
    photoSlotIndex,
    photoIndex,
    photoSlotProgress,
    shutterFlashOpacity,
    showScene5,
    finaleEntranceProgress,
    finaleWaveTimeSec,
    showSkipButton,
    exitFadeOpacity,
  };
}

/**
 * Parses ?preview_scrapbook=1 (or =true) for instant Stage 3.5 previewing.
 */
export function parsePreviewScrapbookParam(search: string): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('preview_scrapbook')?.trim().toLowerCase();
    return raw === '1' || raw === 'true' || raw === 'yes';
  } catch {
    return false;
  }
}

/**
 * Ultra-soft offline Web Audio API digicam shutter tick (zero external audio files).
 */
let sharedShutterCtx: AudioContext | null = null;

export function playDigicamShutterTick(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedShutterCtx || sharedShutterCtx.state === 'closed') {
      sharedShutterCtx = new AudioCtx();
    }
    if (sharedShutterCtx.state === 'suspended') {
      void sharedShutterCtx.resume();
    }

    const ctx = sharedShutterCtx;
    const now = ctx.currentTime;

    // 1. Short filtered white-noise micro-burst (mechanical shutter leaf click)
    const bufferLength = Math.floor(ctx.sampleRate * 0.028);
    const noiseBuffer = ctx.createBuffer(1, bufferLength, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferLength; i += 1) {
      const env = Math.exp(-i / (bufferLength * 0.22));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(2400, now);
    bandpass.Q.setValueAtTime(1.8, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.085, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);

    // 2. Subtle high metallic release click 18ms later
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1650, now + 0.016);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.036);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.setValueAtTime(0.032, now + 0.016);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now + 0.015);
    osc.stop(now + 0.042);
  } catch {
    // Graceful silent fallback
  }
}
