/**
 * Pure domain state machine and editorial script for the Final 2-Minute
 * Theatrical Pre-Midnight Show (11:58:00 PM to 12:00:00 AM IST on 03 Dec 2026).
 *
 * STRICT POST-MIDNIGHT RULE:
 * At remainingSec <= 0 (12:00:00 AM IST or any time after), this show NEVER runs;
 * the site goes straight into Stage 2 (Intro Video).
 *
 * STRICT ZERO-DASH RULE:
 * All rendered user-facing strings contain strictly ZERO visible dashes (-, –, —).
 */

export const PRE_MIDNIGHT_WINDOW_SEC = 120;
export const PHASE_A_DURATION_SEC = 90;
export const PHASE_B_DURATION_SEC = 30;
export const PRE_MIDNIGHT_BLOOM_MS = 450;

export interface PreMidnightStoryBeat {
  id: string;
  startSec: number;
  endSec: number;
  eyebrow: string;
  headline: string;
  body: string;
  showCrest: boolean;
}

export const PRE_MIDNIGHT_STORY_BEATS: readonly PreMidnightStoryBeat[] = [
  {
    id: 'beat-1-meet-morgan',
    startSec: 0,
    endSec: 16,
    eyebrow: 'PRESENTING · 11:58 PM',
    headline: 'Meet Morgan',
    body: 'Good evening, Anamika. Before the clock strikes twelve, allow me to introduce myself. I am Morgan, your midnight guide for tonight, and there is a quiet story I want you to know before this door opens.',
    showCrest: true,
  },
  {
    id: 'beat-2-diwali',
    startSec: 16,
    endSec: 31,
    eyebrow: 'CHAPTER I · 07 NOVEMBER',
    headline: 'It Began the Day After Diwali 🪔',
    body: 'On 7th November, the very next day after Diwali, this entire birthday world began from a single blank screen with one quiet wish: to make your 17th feel truly unforgettable.',
    showCrest: false,
  },
  {
    id: 'beat-3-daily-craft',
    startSec: 31,
    endSec: 48,
    eyebrow: 'CHAPTER II · EVERY SINGLE DAY',
    headline: '4 to 5 Hours, Every Single Day',
    body: 'From 7th November right up to tonight, work continued for at least 4 to 5 hours every single day. Sketching, coding, tuning every color, fixing every tiny pixel, and tucking surprises into every corner.',
    showCrest: false,
  },
  {
    id: 'beat-4-every-component',
    startSec: 48,
    endSec: 66,
    eyebrow: 'CHAPTER III · CRAFTED WITH PATIENCE',
    headline: 'Every Component Took Hours of Care',
    body: 'Every single component waiting for you inside was built patiently, taking 4 to 5 hours each so that every animation, sound, and detail feels alive.',
    showCrest: false,
  },
  {
    id: 'beat-5-one-request',
    startSec: 66,
    endSec: 81,
    eyebrow: 'CHAPTER IV · ONE SMALL REQUEST',
    headline: 'Visit Every Component Patiently 🎀',
    body: 'So Morgan has just one request for you tonight: please visit every single component patiently. Tap every button, read every line, explore every corner, and enjoy every detail at your own pace.',
    showCrest: false,
  },
  {
    id: 'beat-6-final-handoff',
    startSec: 81,
    endSec: 90,
    eyebrow: '11:59:30 PM · ALMOST MIDNIGHT',
    headline: 'Your 17th Begins Now ✨',
    body: 'Take a deep breath, Anamika. Your final 30 seconds start right now...',
    showCrest: false,
  },
] as const;

export const PHASE_B_EYEBROW = 'THE FINAL 30 SECONDS · 03 DEC 2026';

export type PreMidnightPhase = 'normal' | 'story' | 'finale30' | 'unlocked';

export interface PreMidnightShowState {
  active: boolean;
  phase: PreMidnightPhase;
  elapsedSec: number;
  remainingSec: number;
  displayCountdownDigit: number;
  beatIndex: number;
  currentBeat: PreMidnightStoryBeat | null;
  progressPct: number;
  topRightCountdownText: string;
  finaleSubtitle: string;
  isFinalTenSeconds: boolean;
}

export interface PreviewFinaleConfig {
  startRemainingSec: 120 | 30;
}

function padTwo(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function formatTopRightCountdown(remainingSec: number): string {
  const clamped = Math.max(0, Math.ceil(remainingSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${padTwo(mins)}:${padTwo(secs)} until 12:00 AM ✨`;
}

export function getFinaleSubtitle(displaySec: number): string {
  if (displaySec >= 21) return 'Hold your breath, Morgan...';
  if (displaySec >= 11) return '17 is almost here ✨';
  if (displaySec >= 4) return 'Final 10 seconds! Get ready!';
  return 'Happy 17th Birthday, Anamika! 👑';
}

/**
 * Resolves the exact Phase & Beat from remaining seconds until 03 Dec 2026 00:00:00 IST.
 * Supports joining at any exact second inside the 120-second window.
 */
export function getPreMidnightShowState(remainingSec: number): PreMidnightShowState {
  if (!Number.isFinite(remainingSec) || remainingSec <= 0) {
    return {
      active: false,
      phase: 'unlocked',
      elapsedSec: PRE_MIDNIGHT_WINDOW_SEC,
      remainingSec: 0,
      displayCountdownDigit: 0,
      beatIndex: PRE_MIDNIGHT_STORY_BEATS.length - 1,
      currentBeat: null,
      progressPct: 100,
      topRightCountdownText: formatTopRightCountdown(0),
      finaleSubtitle: getFinaleSubtitle(1),
      isFinalTenSeconds: false,
    };
  }

  if (remainingSec > PRE_MIDNIGHT_WINDOW_SEC) {
    return {
      active: false,
      phase: 'normal',
      elapsedSec: 0,
      remainingSec,
      displayCountdownDigit: Math.ceil(remainingSec),
      beatIndex: 0,
      currentBeat: null,
      progressPct: 0,
      topRightCountdownText: formatTopRightCountdown(remainingSec),
      finaleSubtitle: '',
      isFinalTenSeconds: false,
    };
  }

  const clampedRemaining = Math.max(0, Math.min(PRE_MIDNIGHT_WINDOW_SEC, remainingSec));
  const elapsedSec = Math.max(0, Math.min(PRE_MIDNIGHT_WINDOW_SEC, PRE_MIDNIGHT_WINDOW_SEC - clampedRemaining));
  const progressPct = Math.max(
    0,
    Math.min(100, Number(((elapsedSec / PRE_MIDNIGHT_WINDOW_SEC) * 100).toFixed(2))),
  );
  const displayCountdownDigit = Math.max(1, Math.min(PRE_MIDNIGHT_WINDOW_SEC, Math.ceil(clampedRemaining)));

  // Phase B: Final 30 seconds (remainingSec <= 30)
  if (clampedRemaining <= PHASE_B_DURATION_SEC) {
    const finaleDigit = Math.max(1, Math.min(PHASE_B_DURATION_SEC, Math.ceil(clampedRemaining)));
    return {
      active: true,
      phase: 'finale30',
      elapsedSec,
      remainingSec: clampedRemaining,
      displayCountdownDigit: finaleDigit,
      beatIndex: PRE_MIDNIGHT_STORY_BEATS.length - 1,
      currentBeat: null,
      progressPct,
      topRightCountdownText: formatTopRightCountdown(clampedRemaining),
      finaleSubtitle: getFinaleSubtitle(finaleDigit),
      isFinalTenSeconds: finaleDigit <= 10,
    };
  }

  // Phase A: 11:58:00 -> 11:59:30 (elapsedSec 0 -> 90)
  let beatIndex = PRE_MIDNIGHT_STORY_BEATS.findIndex(
    (b) => elapsedSec >= b.startSec && elapsedSec < b.endSec,
  );
  if (beatIndex === -1) {
    beatIndex = elapsedSec < 0 ? 0 : PRE_MIDNIGHT_STORY_BEATS.length - 1;
  }

  return {
    active: true,
    phase: 'story',
    elapsedSec,
    remainingSec: clampedRemaining,
    displayCountdownDigit,
    beatIndex,
    currentBeat: PRE_MIDNIGHT_STORY_BEATS[beatIndex],
    progressPct,
    topRightCountdownText: formatTopRightCountdown(clampedRemaining),
    finaleSubtitle: '',
    isFinalTenSeconds: false,
  };
}

/**
 * Parses `?preview_finale=1` (starts at full 120s show) or `?preview_finale=30` (jumps straight to 30s finale).
 * Combinable with `?preview_pad=1` inside `?pad_sim=1`.
 */
export function parsePreviewFinaleParam(search: string): PreviewFinaleConfig | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const val = params.get('preview_finale')?.trim().toLowerCase();
    if (!val) return null;
    if (val === '30' || val === 'finale' || val === 'countdown') {
      return { startRemainingSec: 30 };
    }
    if (val === '1' || val === 'true' || val === '120') {
      return { startRemainingSec: 120 };
    }
    return null;
  } catch {
    return null;
  }
}
