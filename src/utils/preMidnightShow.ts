/**
 * Pure, framework-agnostic state machine and copy definitions for the
 * Pre-Midnight Theatrical Show (11:55:42 PM -> 12:00:00 AM IST).
 *
 * Strictly active ONLY when 0 < remainingSec <= 258:
 *   - Phase 0 (11:55:42 -> 11:56:00, remaining 258..241s): 3-Loop Pre-Show Video Intro (`/Video-78055.mp4`)
 *   - Phase 1 (11:56:00 -> 11:57:00, remaining 240..181s): Pre-Flight Check & Sparkle Charge
 *   - Phase 2 (11:57:00 -> 11:58:00, remaining 180..121s): Cinematic Modino Debut & Interactive Playground
 *   - Phase 3 (11:58:00 -> 11:59:30, remaining 120..31s):  Classic 6-Beat Morgan Introduction & Making-Of Story
 *   - Phase 4 (11:59:30 -> 12:00:00, remaining 30..0s):    Heroic 30-Second Countdown -> Stage 2 Intro Video
 *
 * At and after 12:00:00 AM IST (remainingSec <= 0), the show NEVER triggers —
 * the app skips directly to Stage 2 (Intro Video).
 *
 * ZERO-DASH RULE: Every user-facing string exported here contains zero dashes (-, –, —).
 */

export const PHASE_0_INTRO_VIDEO_SEC = 18; // 11:55:42 -> 11:56:00 IST
export const PHASE_0_INTRO_VIDEO_SRC = '/Video-78055.mp4';
export const PHASE_0_INTRO_VIDEO_LOOPS = 3;
export const PHASE_0_FADE_OUT_MS = 350;
export const PHASE_0_SOUND_PILL_LABEL = 'Tap for Sound 🔊';

export const PHASE_1_START_REMAINING_SEC = 240; // 11:56:00 PM IST
export const PRE_MIDNIGHT_WINDOW_SEC = 258 as const; // PHASE_1_START_REMAINING_SEC (240) + PHASE_0_INTRO_VIDEO_SEC (18) = 11:55:42 PM IST
export const PHASE_1_PREFLIGHT_SEC = 60;
export const PHASE_2_MODINO_SEC = 60;
export const PHASE_3_STORY_SEC = 90;
export const PHASE_4_FINALE_SEC = 30;

// Backwards-compatible aliases for Phase 3 (Morgan Story) and Phase 4 (30s Finale)
export const PHASE_A_DURATION_SEC = PHASE_3_STORY_SEC;
export const PHASE_B_DURATION_SEC = PHASE_4_FINALE_SEC;

export const PHASE_2_START_ELAPSED_SEC = PHASE_1_PREFLIGHT_SEC; // 60 (11:57:00)
export const PHASE_3_START_ELAPSED_SEC = PHASE_1_PREFLIGHT_SEC + PHASE_2_MODINO_SEC; // 120 (11:58:00)
export const PHASE_4_START_ELAPSED_SEC = PHASE_3_START_ELAPSED_SEC + PHASE_3_STORY_SEC; // 210 (11:59:30)

export const MODINO_ENTRANCE_DURATION_SEC = 12;
export const MODINO_FAREWELL_START_OFFSET_SEC = 55; // 11:57:55 (standard 60s Phase 2)
export const MODINO_FAREWELL_BEFORE_STORY_SEC = 5; // Final 5s before 11:58:00 (remainingSec <= 125)
export const EARLY_MODINO_FLASH_DURATION_MS = 750;
export const EARLY_MODINO_FLASH_COPY = 'All Set! Someone Cute Arrived Early ✨';
export const EARLY_MODINO_EYEBROW = 'EARLY VIP ARRIVAL · SPECIAL GUEST';

export type PreMidnightStartSec = 258 | 240 | 180 | 120 | 30;

export type PreMidnightPhase =
  | 'normal'
  | 'intro_video'
  | 'preflight'
  | 'modino_debut'
  | 'story'
  | 'finale30'
  | 'unlocked';

export type ModinoDebutSubStage = 'entrance' | 'playground' | 'farewell';

export interface PreMidnightStoryBeat {
  id: string;
  startSec: number; // Story-local elapsed seconds (0..90)
  endSec: number;
  eyebrow: string;
  headline: string;
  body: string;
  accent?: 'crest' | 'sparkle' | 'heart' | 'star';
}

/**
 * Phase 1 (11:56 -> 11:57) playful Sparkle Charge hype messages (zero dashes).
 */
export const PREFLIGHT_HYPE_MESSAGES: readonly string[] = [
  'Charging birthday energy... ✨',
  'Warming up the midnight sparkles 🌟',
  'Almost 11:57! Someone cute is about to arrive 👀',
  'Sparkle power rising! Your 17th is almost here 🎀',
  'Keep tapping! The midnight curtain is glowing 💖',
  'Maximum birthday magic! Get ready for 11:57 🐰✨',
];

/**
 * Phase 2 (11:57 -> 11:58) Modino Debut copy & interactive reactions (zero dashes).
 */
export const MODINO_DEBUT_COPY = {
  eyebrow: '11:57 PM · SPECIAL GUEST ARRIVAL',
  title: 'Say Hello to Modino 🐰✨',
  introLine:
    'Meet Modino, your tiny birthday companion for tonight! Try tapping, tickling, or dragging Modino around before 11:58!',
  promptStrip: 'Try: Tap · Double Tap · Drag Modino ✨',
  farewellBubble: 'Ooh it is 11:58! Time to meet Morgan! See you inside ✨',
  tapLines: [
    'Hehe I am ready for your 17th!',
    'Boing! Try dragging me!',
    'Wait till you see what is next at 11:58!',
    'Tickles! You found my happy jump 🐰✨',
    'Keep smiling, birthday girl! 💖',
  ],
  doubleTapLines: [
    'Whoa! Super sparkle hop! ✨💖',
    'Double boing! My cheeks are glowing! 🐰💕',
  ],
  dragLines: [
    'Whoa! Put me down!',
    'Wheee!',
    'Hehe floating in midnight sparkles!',
  ],
  snapBackLines: [
    'Boing! Safe landing! ✨',
    'Hehe right back to center! 🐰',
  ],
} as const;

/**
 * Phase 3 (11:58 -> 11:59:30) Classic 6-Beat Morgan Introduction & Making-Of Story.
 * Preserved 100% intact from the original 2-minute show (zero dashes).
 */
export const PRE_MIDNIGHT_STORY_BEATS: readonly PreMidnightStoryBeat[] = [
  {
    id: 'quiet-invitation',
    startSec: 0,
    endSec: 15,
    eyebrow: 'TWO MINUTES TO SEVENTEEN',
    headline: 'Before the clock strikes twelve...',
    body: 'Take a deep breath, smile a little, and stay right here. Something made only for you is waking up.',
    accent: 'sparkle',
  },
  {
    id: 'meet-morgan',
    startSec: 15,
    endSec: 32,
    eyebrow: 'INTRODUCING',
    headline: 'Welcome to Morgan ✨',
    body: 'Not just a website. A little keepsake world built from scratch for Anamika, named with love and wrapped in rose gold.',
    accent: 'crest',
  },
  {
    id: 'making-of',
    startSec: 32,
    endSec: 49,
    eyebrow: 'THE MAKING OF MORGAN',
    headline: 'Crafted in quiet late nights',
    body: 'Every animation, hidden inside joke, gentle chime, and midnight secret inside was stitched together one tiny detail at a time.',
    accent: 'star',
  },
  {
    id: 'crafted-with-care',
    startSec: 49,
    endSec: 65,
    eyebrow: 'BUILT JUST FOR YOU',
    headline: 'For the girl who makes every room warmer',
    body: 'For the laughs, the memories, the playful teasing, and every moment worth remembering long after tonight.',
    accent: 'heart',
  },
  {
    id: 'get-ready',
    startSec: 65,
    endSec: 79,
    eyebrow: 'ALMOST MIDNIGHT',
    headline: 'Turn your sound up & hold on tight',
    body: 'Your candles, your keepsake vault, your songs, and your birthday story are waiting on the other side of twelve.',
    accent: 'sparkle',
  },
  {
    id: 'curtain-rises',
    startSec: 79,
    endSec: 90,
    eyebrow: 'FINAL MOMENTS',
    headline: 'Ready for your 17th year, Anamika?',
    body: 'Let us count the last thirty seconds together.',
    accent: 'crest',
  },
];

export const PHASE_B_EYEBROW = 'COUNTDOWN TO SEVENTEEN';

export function getFinaleSubtitle(remainingSecCeil: number): string {
  if (remainingSecCeil > 20) {
    return 'Hold your breath, Anamika... ✨';
  }
  if (remainingSecCeil > 10) {
    return 'Morgan is unlocking its doors... 🎀';
  }
  if (remainingSecCeil > 5) {
    return 'Ten seconds to your 17th birthday! 💖';
  }
  if (remainingSecCeil > 1) {
    return 'Make a wish... 🌟';
  }
  return 'Happy 17th Birthday, Anamika! 🎂✨';
}

export function getPreflightHypeMessage(chargePct: number, tapCount: number): string {
  if (chargePct >= 100) {
    return PREFLIGHT_HYPE_MESSAGES[PREFLIGHT_HYPE_MESSAGES.length - 1];
  }
  if (tapCount <= 0) {
    return PREFLIGHT_HYPE_MESSAGES[0];
  }
  const idx = Math.min(
    PREFLIGHT_HYPE_MESSAGES.length - 2,
    Math.floor((chargePct / 100) * (PREFLIGHT_HYPE_MESSAGES.length - 1)),
  );
  return PREFLIGHT_HYPE_MESSAGES[Math.max(0, idx)];
}

export function formatPreMidnightPillClock(remainingSec: number): string {
  const safe = Math.max(0, Math.ceil(remainingSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats the subtle Phase 0 top countdown pill toward 11:56:00 (strictly zero dashes).
 */
export function formatIntroCountdownLabel(introRemainingSec: number): string {
  const secs = Math.max(1, Math.ceil(introRemainingSec));
  return `Starting in ${secs}s ✨`;
}

/**
 * Explicit 3-loop sequential progression helper for Phase 0 `/Video-78055.mp4` (`1 -> 2 -> 3`).
 */
export function advanceIntroVideoLoop(
  currentPlayCount: number,
  maxLoops: number = PHASE_0_INTRO_VIDEO_LOOPS,
): { nextPlayCount: number; shouldReplay: boolean; completed: boolean } {
  if (currentPlayCount < maxLoops) {
    return {
      nextPlayCount: currentPlayCount + 1,
      shouldReplay: true,
      completed: false,
    };
  }
  return {
    nextPlayCount: currentPlayCount,
    shouldReplay: false,
    completed: true,
  };
}

export interface PreMidnightState {
  phase: PreMidnightPhase;
  remainingSec: number;
  /** Seconds remaining in Phase 0 until 11:56:00 PM IST (18 down to 0). */
  introRemainingSec: number;
  /** Main 4-minute show elapsed seconds anchored at 11:56:00 PM IST (0..240). */
  elapsedSec: number;
  progressPct: number;
  /** Phase 2 sub-stage (null outside Phase 2). */
  modinoSubStage: ModinoDebutSubStage | null;
  /** Story beat index 0..5 during Phase 3, or -1 outside Phase 3. */
  beatIndex: number;
  beat: PreMidnightStoryBeat | null;
  /** Integer display second for Phase 4 countdown (30 down to 1). */
  displayCountdownDigit: number;
  isFinalTenSeconds: boolean;
  isFinalFiveSeconds: boolean;
}

export interface PreMidnightStateOptions {
  /** True once Phase 0 finishes its 3 sequential video loops early (before 11:56:00). */
  introVideoCompleted?: boolean;
  /** True once both micReady (micStatus === 'granted') and volumeConfirmed are completed. */
  allPermissionsReady?: boolean;
  /**
   * Main-show elapsed second (0..60 from 11:56:00) when Phase 2 (Modino Debut) began
   * (e.g., 22 if permissions completed at 11:56:22, or 60 if auto-advanced at 11:57:00).
   */
  modinoStartedAtElapsedSec?: number | null;
}

/**
 * Computes the deterministic Pre-Midnight Show state from remaining seconds until
 * 12:00:00 AM IST on 03 Dec 2026.
 *
 * - Phase 0 (11:55:42 -> 11:56:00, remainingSec > 240): 3-loop pre-show video intro
 * - Phase 1 (11:56:00 -> 11:57:00, remainingSec 240..181): Permissions & 80% Volume Check
 * - Phase 2 (11:57:00 -> 11:58:00, remainingSec 180..121): Modino 3.0 Debut & Playground
 * - Phase 3 (11:58:00 -> 11:59:30, remainingSec 120..31): Classic 6-Beat Morgan Story
 * - Phase 4 (11:59:30 -> 12:00:00, remainingSec 30..0): Heroic 30s Countdown -> Stage 2 Intro Video
 */
export function computePreMidnightState(
  remainingSec: number,
  options?: PreMidnightStateOptions,
): PreMidnightState {
  if (!Number.isFinite(remainingSec) || remainingSec <= 0) {
    return {
      phase: 'unlocked',
      remainingSec: 0,
      introRemainingSec: 0,
      elapsedSec: PHASE_1_START_REMAINING_SEC,
      progressPct: 100,
      modinoSubStage: null,
      beatIndex: -1,
      beat: null,
      displayCountdownDigit: 0,
      isFinalTenSeconds: false,
      isFinalFiveSeconds: false,
    };
  }

  if (remainingSec > PRE_MIDNIGHT_WINDOW_SEC) {
    return {
      phase: 'normal',
      remainingSec,
      introRemainingSec: PHASE_0_INTRO_VIDEO_SEC,
      elapsedSec: 0,
      progressPct: 0,
      modinoSubStage: null,
      beatIndex: -1,
      beat: null,
      displayCountdownDigit: Math.ceil(remainingSec),
      isFinalTenSeconds: false,
      isFinalFiveSeconds: false,
    };
  }

  const clampedRemaining = Math.max(0, Math.min(PRE_MIDNIGHT_WINDOW_SEC, remainingSec));
  const introRemainingSec = Math.max(0, clampedRemaining - PHASE_1_START_REMAINING_SEC);
  const totalElapsedSec = Math.max(
    0,
    Math.min(PRE_MIDNIGHT_WINDOW_SEC, PRE_MIDNIGHT_WINDOW_SEC - clampedRemaining),
  );
  const elapsedSec = Math.max(
    0,
    Math.min(PHASE_1_START_REMAINING_SEC, PHASE_1_START_REMAINING_SEC - clampedRemaining),
  );
  const progressPct = Math.max(
    0,
    Math.min(100, Number(((totalElapsedSec / PRE_MIDNIGHT_WINDOW_SEC) * 100).toFixed(2))),
  );
  const displayCountdownDigit = Math.max(
    1,
    Math.min(PRE_MIDNIGHT_WINDOW_SEC, Math.ceil(clampedRemaining)),
  );

  // Phase 0: Pre-Show 3-Loop Video Intro (11:55:42 -> 11:56:00 IST, remainingSec > 240)
  if (clampedRemaining > PHASE_1_START_REMAINING_SEC && !options?.introVideoCompleted) {
    return {
      phase: 'intro_video',
      remainingSec: clampedRemaining,
      introRemainingSec,
      elapsedSec: 0,
      progressPct,
      modinoSubStage: null,
      beatIndex: -1,
      beat: null,
      displayCountdownDigit,
      isFinalTenSeconds: false,
      isFinalFiveSeconds: false,
    };
  }

  // Phase 4: Heroic 30-second countdown (remainingSec <= 30, elapsedSec >= 210)
  if (clampedRemaining <= PHASE_4_FINALE_SEC) {
    const finaleDigit = Math.max(1, Math.min(PHASE_4_FINALE_SEC, Math.ceil(clampedRemaining)));
    return {
      phase: 'finale30',
      remainingSec: clampedRemaining,
      introRemainingSec: 0,
      elapsedSec,
      progressPct,
      modinoSubStage: null,
      beatIndex: -1,
      beat: null,
      displayCountdownDigit: finaleDigit,
      isFinalTenSeconds: finaleDigit <= 10,
      isFinalFiveSeconds: finaleDigit <= 5,
    };
  }

  // Phase 1 & Phase 2 window (11:56:00 -> 11:58:00, elapsedSec 0..119.999, remainingSec > 120)
  if (elapsedSec < PHASE_3_START_ELAPSED_SEC) {
    const hasEarlyStartAnchor =
      typeof options?.modinoStartedAtElapsedSec === 'number' &&
      Number.isFinite(options.modinoStartedAtElapsedSec) &&
      elapsedSec >= options.modinoStartedAtElapsedSec;
    const isEarlyUnlocked = Boolean(options?.allPermissionsReady) || hasEarlyStartAnchor;

    // Phase 1: Stay on Pre-Flight Check until 11:57:00 unless permissions unlocked Modino early
    if (elapsedSec < PHASE_2_START_ELAPSED_SEC && !isEarlyUnlocked) {
      return {
        phase: 'preflight',
        remainingSec: clampedRemaining,
        introRemainingSec,
        elapsedSec,
        progressPct,
        modinoSubStage: null,
        beatIndex: -1,
        beat: null,
        displayCountdownDigit,
        isFinalTenSeconds: false,
        isFinalFiveSeconds: false,
      };
    }

    // Phase 2: Cinematic Modino Debut & Playground (either early after permissions or auto at 11:57:00)
    const effectiveModinoStartSec =
      typeof options?.modinoStartedAtElapsedSec === 'number' &&
      Number.isFinite(options.modinoStartedAtElapsedSec)
        ? Math.max(0, Math.min(PHASE_2_START_ELAPSED_SEC, options.modinoStartedAtElapsedSec))
        : elapsedSec < PHASE_2_START_ELAPSED_SEC
          ? elapsedSec
          : PHASE_2_START_ELAPSED_SEC;

    const modinoElapsed = Math.max(0, elapsedSec - effectiveModinoStartSec);
    const farewellStartElapsedSec = PHASE_3_START_ELAPSED_SEC - MODINO_FAREWELL_BEFORE_STORY_SEC;

    let modinoSubStage: ModinoDebutSubStage = 'playground';
    if (elapsedSec >= farewellStartElapsedSec) {
      modinoSubStage = 'farewell';
    } else if (modinoElapsed < MODINO_ENTRANCE_DURATION_SEC) {
      modinoSubStage = 'entrance';
    }

    return {
      phase: 'modino_debut',
      remainingSec: clampedRemaining,
      introRemainingSec: 0,
      elapsedSec,
      progressPct,
      modinoSubStage,
      beatIndex: -1,
      beat: null,
      displayCountdownDigit,
      isFinalTenSeconds: false,
      isFinalFiveSeconds: false,
    };
  }

  // Phase 3: Classic 6-Beat Morgan Introduction & Making-Of Story (11:58:00 -> 11:59:30)
  const storyElapsed = Math.max(0, elapsedSec - PHASE_3_START_ELAPSED_SEC);
  let beatIndex = PRE_MIDNIGHT_STORY_BEATS.length - 1;
  for (let i = 0; i < PRE_MIDNIGHT_STORY_BEATS.length; i += 1) {
    const b = PRE_MIDNIGHT_STORY_BEATS[i];
    if (storyElapsed >= b.startSec && storyElapsed < b.endSec) {
      beatIndex = i;
      break;
    }
  }

  return {
    phase: 'story',
    remainingSec: clampedRemaining,
    introRemainingSec: 0,
    elapsedSec,
    progressPct,
    modinoSubStage: null,
    beatIndex,
    beat: PRE_MIDNIGHT_STORY_BEATS[beatIndex],
    displayCountdownDigit,
    isFinalTenSeconds: false,
    isFinalFiveSeconds: false,
  };
}

/**
 * Parses URL query `?preview_finale=...` so the owner can test any phase of the
 * Pre-Midnight Show immediately (defaulting to 11:55:42 Phase 0 intro video).
 */
export function parsePreviewFinaleParam(
  search: string,
): { startRemainingSec: PreMidnightStartSec } | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('preview_finale');
    if (!raw) return null;
    const normalized = raw.trim().toLowerCase();
    if (normalized === '30' || normalized === '30s' || normalized === 'finale' || normalized === 'countdown') {
      return { startRemainingSec: 30 };
    }
    if (normalized === '120' || normalized === 'story' || normalized === 'morgan' || normalized === '1158') {
      return { startRemainingSec: 120 };
    }
    if (normalized === '180' || normalized === 'modino' || normalized === '1157') {
      return { startRemainingSec: 180 };
    }
    if (normalized === '240' || normalized === 'preflight' || normalized === '1156') {
      return { startRemainingSec: 240 };
    }
    if (
      normalized === '1' ||
      normalized === 'true' ||
      normalized === 'full' ||
      normalized === '258' ||
      normalized === 'intro' ||
      normalized === '1155'
    ) {
      return { startRemainingSec: 258 };
    }
    return null;
  } catch {
    return null;
  }
}
