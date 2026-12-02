/**
 * Pure domain helpers for the Owner Admin Command Center (?insights=9876).
 * Strictly isolated from the main birthday website.
 */

import {
  LAUNCH_ARCHIVE_CUTOFF_MS,
  isAdminVisitUrl,
  isPreviewTestUrl,
  type SiteVisitRecord,
  type VisitEventRecord,
} from './analyticsCore';
import type { DeveloperReviewDashboardRecord } from './developerReviewCore';
import type { SealedTimeCapsuleRecord } from './timeCapsuleCore';
import type { VoiceNoteMetaRecord } from './voiceNoteService';

export type AdminTabId =
  | 'overview'
  | 'her_tablet'
  | 'ratings_notes'
  | 'tapli_controls'
  | 'all_visits'
  | 'admin_tools';

export type AdminVisitFilter =
  | 'all'
  | 'her_tablet'
  | 'other'
  | 'instagram'
  | 'chrome';

export type HerBrowserMode =
  | 'Chrome'
  | 'Instagram'
  | 'Chrome Desktop Mode'
  | 'PWA App'
  | string;

export interface HerDeviceMatchResult {
  isHers: boolean;
  matchReason: string;
  browserMode: HerBrowserMode;
  deviceLabel: string;
  deviceTag: string;
}

export interface VisitArchiveClassification {
  isHerTablet: boolean;
  isAdminVisit: boolean;
  isPreviewTest: boolean;
  permanentArchive: boolean;
  /** True ONLY when explicitly flagged as preview/admin test data and NEVER her tablet or permanent launch archive */
  canDeleteAsTestData: boolean;
}

export interface ParsedDimensions {
  width: number;
  height: number;
}

export interface HerMilestoneItem {
  id: string;
  label: string;
  completed: boolean;
  detail: string;
}

export interface HerTapliBreakdown {
  sessionPeak: number;
  milestonesHit: number;
  overdriveTriggers: number;
  icePackCooldowns: number;
  latestTapliAtMs: number | null;
}

export interface ActivityPulseItem {
  id: string;
  kind: 'her_visit' | 'visit' | 'review' | 'voice_note' | 'capsule' | 'milestone';
  title: string;
  meta: string;
  timestampMs: number;
  isHerDevice: boolean;
  targetTab: AdminTabId;
}

export interface AdminOfflinePackStatus {
  cachedCount: number;
  totalCount: number;
  ready: boolean;
}

export interface CleanSlateSelection {
  visits: boolean;
  tapli: boolean;
  reviews: boolean;
  voiceNotes: boolean;
  capsules: boolean;
}

export const DEFAULT_CLEAN_SLATE_SELECTION: CleanSlateSelection = {
  visits: true,
  tapli: true,
  reviews: false,
  voiceNotes: false,
  capsules: false,
};

/**
 * Parses screen/viewport dimension strings such as "800x1280", "1280×800", or "800 x 1280".
 */
export function parseScreenDimensions(raw: string | null | undefined): ParsedDimensions | null {
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.trim().match(/(\d{2,5})\s*[x×X]\s*(\d{2,5})/);
  if (!match) return null;
  const width = Number.parseInt(match[1], 10);
  const height = Number.parseInt(match[2], 10);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

function isWithinTolerance(val: number, target: number, tolerance: number): boolean {
  return Math.abs(val - target) <= tolerance;
}

function matchesRedmiPadPwaScreen(rawScreen: string | null | undefined): boolean {
  const dims = parseScreenDimensions(rawScreen);
  if (!dims) return false;
  const portraitMatch =
    isWithinTolerance(dims.width, 800, 12) && isWithinTolerance(dims.height, 1234, 12);
  const landscapeMatch =
    isWithinTolerance(dims.width, 1234, 12) && isWithinTolerance(dims.height, 800, 12);
  return portraitMatch || landscapeMatch;
}

function matchesRedmiPadScreen(rawScreen: string | null | undefined): boolean {
  const dims = parseScreenDimensions(rawScreen);
  if (!dims) return false;
  const portrait1280 =
    isWithinTolerance(dims.width, 800, 12) && isWithinTolerance(dims.height, 1280, 12);
  const landscape1280 =
    isWithinTolerance(dims.width, 1280, 12) && isWithinTolerance(dims.height, 800, 12);
  return portrait1280 || landscape1280 || matchesRedmiPadPwaScreen(rawScreen);
}

function looksLikePwaAppVisit(visit: Partial<SiteVisitRecord>): boolean {
  const entry = (visit.entryUrl ?? '').toLowerCase();
  const inApp = (visit.inAppBrowser ?? '').toLowerCase();
  if (entry.includes('source=pwa') || entry.includes('preview_pwa=1')) {
    return true;
  }
  if (inApp.includes('pwa') || inApp.includes('standalone')) {
    return true;
  }
  return (
    matchesRedmiPadPwaScreen(visit.screenResolution) ||
    matchesRedmiPadPwaScreen(visit.viewportSize)
  );
}

function looksLikeLinuxDesktopSpoof(visit: Partial<SiteVisitRecord>): boolean {
  const os = (visit.osName ?? '').toLowerCase();
  const ua = (visit.userAgent ?? '').toLowerCase();
  const device = (visit.deviceName ?? '').toLowerCase();
  const isLinuxNotAndroid =
    (os.includes('linux') && !os.includes('android')) ||
    (ua.includes('x11') && ua.includes('linux') && !ua.includes('android'));
  return isLinuxNotAndroid || visit.deviceType === 'Desktop' || device.includes('linux desktop');
}

function detectHerBrowserMode(
  visit: Partial<SiteVisitRecord>,
  isDesktopSpoof: boolean,
): HerBrowserMode {
  const inApp = (visit.inAppBrowser ?? '').trim();
  const inAppLower = inApp.toLowerCase();
  const uaLower = (visit.userAgent ?? '').toLowerCase();
  const browserLower = (visit.browserName ?? '').toLowerCase();

  if (inAppLower.includes('instagram') || uaLower.includes('instagram')) {
    return 'Instagram';
  }
  if (inAppLower.includes('whatsapp') || uaLower.includes('whatsapp')) {
    return 'WhatsApp';
  }
  if (inAppLower.includes('snapchat') || uaLower.includes('snapchat')) {
    return 'Snapchat';
  }
  if (inAppLower.includes('telegram') || uaLower.includes('telegram')) {
    return 'Telegram';
  }
  if (isDesktopSpoof) {
    return 'Chrome Desktop Mode';
  }
  if (looksLikePwaAppVisit(visit)) {
    return 'PWA App';
  }
  if (browserLower.includes('chrome') || inAppLower === 'chrome' || inAppLower === 'browser') {
    return 'Chrome';
  }
  if (inApp && inAppLower !== 'standard browser' && inAppLower !== 'browser') {
    return inApp;
  }
  return visit.browserName?.trim() || 'Chrome';
}

function classifyNonMatchingDeviceTag(visit: Partial<SiteVisitRecord>): string {
  const entryUrl = (visit.entryUrl ?? '').toLowerCase();
  if (
    entryUrl.includes('pad_sim=1') ||
    entryUrl.includes('preview_pad=1') ||
    entryUrl.includes('insights=9876') ||
    entryUrl.includes('localhost')
  ) {
    return 'Your Phone / Test';
  }
  if (visit.deviceType === 'Desktop') {
    return 'Desktop';
  }
  if (visit.deviceType === 'Tablet') {
    return 'Other Tablet';
  }
  return 'Other Mobile';
}

/**
 * Dedicated Redmi Pad 2 Pro recognition engine for Anamika's tablet.
 *
 * Matches via:
 * 1. Direct model identifier `2509BRP2DI` in `deviceName` or `userAgent` (case-insensitive).
 * 2. Exact hardware fingerprint (catches Chrome "Linux Desktop" spoof mode):
 *    logical screen dimensions `800×1280` or `1280×800` (±12px)
 *    AND at least 2 of:
 *      - `pixelRatio` in `[1.85, 2.15]`
 *      - `gpuRenderer` contains `Adreno` AND `810` (case-insensitive)
 *      - `ramGb === 8` AND `cpuCores === 8`
 */
export function isHerRedmiPad2Pro(visit: Partial<SiteVisitRecord> | null | undefined): HerDeviceMatchResult {
  if (!visit) {
    return {
      isHers: false,
      matchReason: 'Unknown device',
      browserMode: 'Browser',
      deviceLabel: 'Unknown Device',
      deviceTag: 'Other Mobile',
    };
  }

  const deviceName = visit.deviceName ?? '';
  const userAgent = visit.userAgent ?? '';
  const combinedModelText = `${deviceName} ${userAgent}`;
  const isDesktopSpoof = looksLikeLinuxDesktopSpoof(visit);

  // Rule 1: Direct Model Match (2509BRP2DI)
  if (/2509brp2di/i.test(combinedModelText)) {
    const browserMode = detectHerBrowserMode(visit, isDesktopSpoof);
    return {
      isHers: true,
      matchReason: 'Model 2509BRP2DI',
      browserMode,
      deviceLabel: 'Redmi Pad 2 Pro',
      deviceTag: 'HER TABLET · REDMI PAD 2 PRO ✨',
    };
  }

  // Rule 2: Exact Hardware Fingerprint (800×1280 / 1280×800 or PWA 800×1234 / 1234×800 ±12px + >= 2 hardware signals)
  const matchedScreenOrPwa =
    matchesRedmiPadScreen(visit.screenResolution) || matchesRedmiPadPwaScreen(visit.viewportSize);
  if (matchedScreenOrPwa) {
    const dprMatch =
      typeof visit.pixelRatio === 'number' &&
      Number.isFinite(visit.pixelRatio) &&
      visit.pixelRatio >= 1.85 &&
      visit.pixelRatio <= 2.15;

    const gpu = (visit.gpuRenderer ?? '').toLowerCase();
    const gpuMatch = gpu.includes('adreno') && gpu.includes('810');

    const ramCpuMatch = visit.ramGb === 8 && visit.cpuCores === 8;

    const signalCount = (dprMatch ? 1 : 0) + (gpuMatch ? 1 : 0) + (ramCpuMatch ? 1 : 0);

    if (signalCount >= 2) {
      const browserMode = detectHerBrowserMode(visit, isDesktopSpoof);
      const isPwa = browserMode === 'PWA App';
      return {
        isHers: true,
        matchReason: isDesktopSpoof
          ? 'Redmi Pad 2 Pro (Desktop Mode)'
          : isPwa
            ? 'Redmi Pad 2 Pro (PWA 800×1234)'
            : 'Redmi Pad 2 Pro Hardware',
        browserMode,
        deviceLabel: 'Redmi Pad 2 Pro',
        deviceTag: 'HER TABLET · REDMI PAD 2 PRO ✨',
      };
    }
  }

  // Non-matching device
  const fallbackBrowser =
    visit.inAppBrowser && visit.inAppBrowser !== 'Standard Browser' && visit.inAppBrowser !== 'Browser'
      ? visit.inAppBrowser
      : visit.browserName || 'Browser';

  return {
    isHers: false,
    matchReason: 'Other device',
    browserMode: fallbackBrowser,
    deviceLabel: deviceName.trim() || 'Unknown Device',
    deviceTag: classifyNonMatchingDeviceTag(visit),
  };
}

/**
 * Classifies whether a visit record belongs to the Permanent Archive (her Redmi Pad 2 Pro
 * OR any real non-admin, non-preview visit on/after 2026-12-02 23:50:00 IST) versus
 * safely clearable preview/admin test data.
 *
 * Hard Delete Protection invariant:
 * - `canDeleteAsTestData` is ALWAYS `false` if `isHerTablet === true` OR `permanentArchive === true`.
 */
export function classifyVisitArchiveStatus(
  visit: Partial<SiteVisitRecord> | null | undefined,
): VisitArchiveClassification {
  if (!visit) {
    return {
      isHerTablet: false,
      isAdminVisit: false,
      isPreviewTest: false,
      permanentArchive: false,
      canDeleteAsTestData: false,
    };
  }

  const herMatch = isHerRedmiPad2Pro(visit);
  const isHerTablet = herMatch.isHers;
  const isAdminVisit = isAdminVisitUrl(visit.entryUrl);
  const isPreviewTest = isPreviewTestUrl(visit.entryUrl);
  const openedAtMs =
    typeof visit.openedAtMs === 'number' && Number.isFinite(visit.openedAtMs)
      ? visit.openedAtMs
      : 0;

  const permanentArchive =
    isHerTablet || (!isAdminVisit && !isPreviewTest && openedAtMs >= LAUNCH_ARCHIVE_CUTOFF_MS);

  const canDeleteAsTestData = !isHerTablet && !permanentArchive && (isPreviewTest || isAdminVisit);

  return {
    isHerTablet,
    isAdminVisit,
    isPreviewTest,
    permanentArchive,
    canDeleteAsTestData,
  };
}

/**
 * Compact relative time string such as "Just now", "4m ago", "2h ago", "3d ago".
 */
export function formatRelativeTimeShort(timestampMs: number, nowMs: number = Date.now()): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return 'Never';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return `${diffMonths}mo ago`;
}

/**
 * Compact IST timestamp format like "29 Nov · 10:51 AM".
 */
export function formatCompactIST(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return 'Unknown time';
  try {
    const d = new Date(timestampMs);
    const datePart = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
    }).format(d);
    const timePart = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
      .format(d)
      .toUpperCase();
    return `${datePart} · ${timePart}`;
  } catch {
    return new Date(timestampMs).toISOString().slice(0, 16).replace('T', ' ');
  }
}

/**
 * Short source label for compact row pills ("IG", "Chrome", "Desktop Chrome", "WA", etc.).
 */
export function getCompactSourceLabel(visit: SiteVisitRecord, match: HerDeviceMatchResult): string {
  const mode = match.browserMode.toLowerCase();
  if (mode.includes('instagram')) return 'IG';
  if (mode.includes('whatsapp')) return 'WA';
  if (mode.includes('pwa')) return 'PWA';
  if (mode.includes('desktop mode')) return 'Chrome Desktop';
  if (mode.includes('chrome')) return 'Chrome';
  if (visit.inAppBrowser && visit.inAppBrowser !== 'Standard Browser' && visit.inAppBrowser !== 'Browser') {
    return visit.inAppBrowser;
  }
  return visit.browserName || 'Browser';
}

/**
 * Filters visits for the All Visits tab.
 */
export function filterAdminVisits(
  visits: readonly SiteVisitRecord[],
  filter: AdminVisitFilter,
  hideShortVisits: boolean,
): SiteVisitRecord[] {
  return visits.filter((visit) => {
    if (hideShortVisits && visit.durationSeconds < 3) {
      return false;
    }
    const match = isHerRedmiPad2Pro(visit);
    if (filter === 'her_tablet') {
      return match.isHers;
    }
    if (filter === 'other') {
      return !match.isHers;
    }
    if (filter === 'instagram') {
      return (
        match.browserMode === 'Instagram' ||
        visit.inAppBrowser.toLowerCase().includes('instagram') ||
        visit.userAgent.toLowerCase().includes('instagram')
      );
    }
    if (filter === 'chrome') {
      const inAppLower = visit.inAppBrowser.toLowerCase();
      const isInstagram = inAppLower.includes('instagram') || visit.userAgent.toLowerCase().includes('instagram');
      if (isInstagram) return false;
      return (
        match.browserMode === 'Chrome' ||
        match.browserMode === 'Chrome Desktop Mode' ||
        visit.browserName.toLowerCase().includes('chrome')
      );
    }
    return true;
  });
}

/**
 * Computes the 8-item Her Milestone Checklist Strip from her tablet sessions, events, and submissions.
 */
export function computeHerMilestones(params: {
  herVisits: readonly SiteVisitRecord[];
  herEvents: readonly VisitEventRecord[];
  reviews: readonly DeveloperReviewDashboardRecord[];
  voiceNotes: readonly VoiceNoteMetaRecord[];
  capsules: readonly SealedTimeCapsuleRecord[];
}): HerMilestoneItem[] {
  const { herVisits, herEvents, reviews, voiceNotes, capsules } = params;
  const herSessionIds = new Set(herVisits.map((v) => v.sessionId));
  const eventTypes = new Set(herEvents.map((e) => e.eventType));

  const herReviews = reviews.filter(
    (r) => herSessionIds.has(r.sessionId) || r.deviceType === 'Tablet',
  );
  const herCapsules = capsules.filter(
    (c) => herSessionIds.has(c.sessionId) || c.deviceType === 'Tablet',
  );
  const herVoiceNotes = voiceNotes.filter((v) => v.deviceType === 'Tablet');

  const watchedIntro =
    eventTypes.has('intro_completed') ||
    eventTypes.has('intro_replayed') ||
    eventTypes.has('origin_story_started') ||
    eventTypes.has('origin_story_completed');

  const finishedStory =
    eventTypes.has('origin_story_completed') ||
    eventTypes.has('origin_story_skipped') ||
    eventTypes.has('origin_story_replayed');

  const hasStage4Scroll = herVisits.some((v) => v.maxScrollPct >= 10);
  const unlockedStage1 =
    eventTypes.has('midnight_auto_unlocked') ||
    herEvents.some(
      (e) =>
        e.eventType === 'midnight_bypass_attempt' &&
        (e.details?.unlocked === true ||
          e.details?.result === 'unlocked' ||
          e.details?.success === true),
    ) ||
    watchedIntro ||
    finishedStory ||
    hasStage4Scroll;

  const openedVault =
    eventTypes.has('vault_flipkart_claimed') ||
    eventTypes.has('vault_stone_picked') ||
    eventTypes.has('vault_ring_stopped') ||
    eventTypes.has('vault_code_copied') ||
    eventTypes.has('vault_pin_copied');

  const playedTapli =
    eventTypes.has('tapli_milestone') ||
    eventTypes.has('tapli_overdrive') ||
    eventTypes.has('tapli_ice_pack') ||
    herReviews.some((r) => r.sessionTaplis > 0);

  const sentReview = eventTypes.has('developer_review_submitted') || herReviews.length > 0;
  const sentVoiceNote = eventTypes.has('voice_note_sent') || herVoiceNotes.length > 0;
  const sealedCapsule = eventTypes.has('time_capsule_sealed') || herCapsules.length > 0;

  return [
    {
      id: 'stage1',
      label: 'Unlocked Stage 1',
      completed: unlockedStage1,
      detail: unlockedStage1 ? 'Passed countdown' : 'Pending',
    },
    {
      id: 'intro',
      label: 'Watched Intro',
      completed: watchedIntro,
      detail: watchedIntro ? 'Video finished' : 'Pending',
    },
    {
      id: 'story',
      label: 'Finished Story',
      completed: finishedStory,
      detail: finishedStory ? 'Play completed' : 'Pending',
    },
    {
      id: 'vault',
      label: 'Opened Vault',
      completed: openedVault,
      detail: openedVault ? 'Vault interacted' : 'Pending',
    },
    {
      id: 'tapli',
      label: 'Played Tapli',
      completed: playedTapli,
      detail: playedTapli ? 'Bonked!' : 'Pending',
    },
    {
      id: 'review',
      label: 'Sent Review',
      completed: sentReview,
      detail: herReviews.length > 0 ? `${herReviews.length} note${herReviews.length === 1 ? '' : 's'}` : sentReview ? 'Submitted' : 'Pending',
    },
    {
      id: 'voice',
      label: 'Sent Voice Note',
      completed: sentVoiceNote,
      detail: herVoiceNotes.length > 0 ? `${herVoiceNotes.length} audio` : sentVoiceNote ? 'Recorded' : 'Pending',
    },
    {
      id: 'capsule',
      label: 'Sealed Capsule',
      completed: sealedCapsule,
      detail: herCapsules.length > 0 ? `${herCapsules.length} sealed` : sealedCapsule ? 'Sealed' : 'Pending',
    },
  ];
}

/**
 * Extracts Tapli event breakdown from her device's events and reviews.
 */
export function computeHerTapliBreakdown(
  herEvents: readonly VisitEventRecord[],
  herReviews: readonly DeveloperReviewDashboardRecord[],
): HerTapliBreakdown {
  let sessionPeak = 0;
  let milestonesHit = 0;
  let overdriveTriggers = 0;
  let icePackCooldowns = 0;
  let latestTapliAtMs: number | null = null;

  for (const ev of herEvents) {
    const t = ev.eventType.toLowerCase();
    if (t.includes('tapli')) {
      if (latestTapliAtMs === null || ev.eventTimeMs > latestTapliAtMs) {
        latestTapliAtMs = ev.eventTimeMs;
      }
      if (t === 'tapli_milestone') {
        milestonesHit += 1;
        const rawTaplis = ev.details?.taplis;
        if (typeof rawTaplis === 'number' && rawTaplis > sessionPeak) {
          sessionPeak = rawTaplis;
        }
      }
      if (t.includes('overdrive') || ev.details?.overdrive === true) {
        overdriveTriggers += 1;
      }
      if (t.includes('ice') || t.includes('cool')) {
        icePackCooldowns += 1;
      }
    }
  }

  for (const rev of herReviews) {
    if (rev.sessionTaplis > sessionPeak) {
      sessionPeak = rev.sessionTaplis;
    }
  }

  return {
    sessionPeak,
    milestonesHit,
    overdriveTriggers,
    icePackCooldowns,
    latestTapliAtMs,
  };
}

/**
 * Builds the top 5 newest meaningful interactions for the Overview tab's Recent Activity Pulse.
 */
export function buildRecentActivityPulse(params: {
  visits: readonly SiteVisitRecord[];
  reviews: readonly DeveloperReviewDashboardRecord[];
  voiceNotes: readonly VoiceNoteMetaRecord[];
  capsules: readonly SealedTimeCapsuleRecord[];
  herEvents: readonly VisitEventRecord[];
  limitCount?: number;
}): ActivityPulseItem[] {
  const { visits, reviews, voiceNotes, capsules, herEvents, limitCount = 5 } = params;
  const herSessionIds = new Set(
    visits.filter((v) => isHerRedmiPad2Pro(v).isHers).map((v) => v.sessionId),
  );
  const items: ActivityPulseItem[] = [];

  for (const rev of reviews.slice(0, 6)) {
    const isHer = herSessionIds.has(rev.sessionId) || rev.deviceType === 'Tablet';
    items.push({
      id: `rev_${rev.reviewId}`,
      kind: 'review',
      title: `Rated ${rev.rating}/5 ★${rev.isBonusRating ? ' (Bonus!)' : ''}`,
      meta: rev.message ? rev.message.slice(0, 44) : `Note #${rev.noteNumber} · ${rev.deviceType}`,
      timestampMs: rev.submittedAtMs,
      isHerDevice: isHer,
      targetTab: 'ratings_notes',
    });
  }

  for (const note of voiceNotes.slice(0, 6)) {
    const isHer = note.deviceType === 'Tablet';
    items.push({
      id: `voice_${note.noteId}`,
      kind: 'voice_note',
      title: `Voice Note · ${note.title || 'Untitled'}`,
      meta: `${note.durationSec}s · ${note.deviceType}`,
      timestampMs: note.createdAtMs,
      isHerDevice: isHer,
      targetTab: 'ratings_notes',
    });
  }

  for (const cap of capsules.slice(0, 6)) {
    const isHer = herSessionIds.has(cap.sessionId) || cap.deviceType === 'Tablet';
    items.push({
      id: `cap_${cap.capsuleId}`,
      kind: 'capsule',
      title: `Sealed 2027 Capsule · ${cap.category}`,
      meta: `Capsule #${cap.capsuleNumber} · ${countWords(cap.letter)} words`,
      timestampMs: cap.sealedAtMs,
      isHerDevice: isHer,
      targetTab: 'ratings_notes',
    });
  }

  const meaningfulEventTypes = new Set([
    'midnight_auto_unlocked',
    'intro_completed',
    'origin_story_completed',
    'vault_flipkart_claimed',
    'vault_stone_picked',
    'vault_code_copied',
    'vault_pin_copied',
    'tapli_milestone',
    'cake_candles_blown',
    'yes_button_clicked',
    'baad_me_answer_revealed',
  ]);

  for (const ev of herEvents) {
    if (!meaningfulEventTypes.has(ev.eventType)) continue;
    items.push({
      id: `ev_${ev.id}_${ev.eventTimeMs}`,
      kind: 'milestone',
      title: ev.elementName || ev.eventType,
      meta: `Her Tablet · ${ev.eventType.replace(/_/g, ' ')}`,
      timestampMs: ev.eventTimeMs,
      isHerDevice: true,
      targetTab: ev.eventType === 'tapli_milestone' ? 'tapli_controls' : 'her_tablet',
    });
  }

  for (const visit of visits.slice(0, 8)) {
    const match = isHerRedmiPad2Pro(visit);
    items.push({
      id: `visit_${visit.sessionId}`,
      kind: match.isHers ? 'her_visit' : 'visit',
      title: match.isHers
        ? `Her Tablet opened via ${match.browserMode}`
        : `${visit.deviceName} · Visit #${visit.visitNumber}`,
      meta: `${visit.maxScrollPct}% scroll · ${visit.totalInteractions} ev`,
      timestampMs: visit.openedAtMs,
      isHerDevice: match.isHers,
      targetTab: match.isHers ? 'her_tablet' : 'all_visits',
    });
  }

  items.sort((a, b) => b.timestampMs - a.timestampMs);
  return items.slice(0, limitCount);
}

/**
 * Counts words in a text block cleanly.
 */
export function countWords(text: string | null | undefined): number {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Computes the exact sequence of Firestore `totalTaplis` values to write so that
 * `Set Exact Count` always satisfies the hardened `firestore.rules` without modifying rules:
 * - Reset to 0 is allowed for `isOwner()` (`isValidTapliCounterOwnerReset`)
 * - Increments of `1..500` per step are allowed (`isValidTapliCounterUpdate` / `Create`)
 */
export function buildTapliSetSteps(currentCount: number, targetCount: number): number[] {
  const safeCurrent = Math.max(0, Math.floor(currentCount));
  const safeTarget = Math.max(0, Math.min(100000, Math.floor(targetCount)));
  if (safeTarget === safeCurrent) return [];

  const steps: number[] = [];
  let cursor = safeCurrent;

  if (safeTarget === 0) {
    return [0];
  }

  if (safeTarget < cursor) {
    steps.push(0);
    cursor = 0;
  }

  while (cursor < safeTarget) {
    const next = Math.min(safeTarget, cursor + 500);
    steps.push(next);
    cursor = next;
  }

  return steps;
}

/**
 * Builds a clean, portable JSON backup payload for Admin Tools -> Download Snapshot JSON.
 */
export function buildAdminSnapshotExport(params: {
  exportedAtMs: number;
  globalTaplis: number;
  visits: readonly SiteVisitRecord[];
  reviews: readonly DeveloperReviewDashboardRecord[];
  voiceNotes: readonly VoiceNoteMetaRecord[];
  capsules: readonly SealedTimeCapsuleRecord[];
}): Record<string, unknown> {
  const herVisits = params.visits.filter((v) => isHerRedmiPad2Pro(v).isHers);
  return {
    app: 'Morgan Birthday Admin Snapshot',
    exportedAtMs: params.exportedAtMs,
    exportedAtIST: formatCompactIST(params.exportedAtMs),
    summary: {
      totalVisits: params.visits.length,
      herTabletVisits: herVisits.length,
      globalTaplis: params.globalTaplis,
      reviewsCount: params.reviews.length,
      voiceNotesCount: params.voiceNotes.length,
      capsulesCount: params.capsules.length,
    },
    herTabletVisits: herVisits.map((v) => ({
      ...v,
      match: isHerRedmiPad2Pro(v),
    })),
    visits: params.visits,
    developerReviews: params.reviews,
    voiceNotesMetadata: params.voiceNotes,
    timeCapsules: params.capsules,
  };
}
