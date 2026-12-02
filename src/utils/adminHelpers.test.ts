import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminSnapshotExport,
  buildRecentActivityPulse,
  buildTapliSetSteps,
  classifyVisitArchiveStatus,
  computeHerMilestones,
  computeHerTapliBreakdown,
  countWords,
  filterAdminVisits,
  formatRelativeTimeShort,
  isHerRedmiPad2Pro,
  parseScreenDimensions,
} from './adminHelpers';
import { LAUNCH_ARCHIVE_CUTOFF_MS, type SiteVisitRecord, type VisitEventRecord } from './analyticsCore';
import type { DeveloperReviewDashboardRecord } from './developerReviewCore';
import type { SealedTimeCapsuleRecord } from './timeCapsuleCore';
import type { VoiceNoteMetaRecord } from './voiceNoteService';

function makeVisit(overrides: Partial<SiteVisitRecord> = {}): SiteVisitRecord {
  return {
    sessionId: 'sess_1',
    visitorId: 'vis_1',
    visitNumber: 1,
    openedAtMs: 1_764_380_000_000,
    openedAtIST: '29 Nov 2026, 10:51 AM',
    lastActiveAtMs: 1_764_380_030_000,
    durationSeconds: 30,
    maxScrollPct: 45,
    totalInteractions: 3,
    deviceName: 'Unknown Android',
    deviceType: 'Mobile',
    osName: 'Android',
    osVersion: '15',
    browserName: 'Chrome',
    inAppBrowser: 'Standard Browser',
    screenResolution: '390x844',
    viewportSize: '390x720',
    pixelRatio: 3,
    colorDepth: 24,
    cpuCores: 8,
    ramGb: 8,
    gpuRenderer: 'ANGLE (Mali-G68)',
    touchPoints: 5,
    orientation: 'portrait',
    colorScheme: 'light',
    reducedMotion: false,
    language: 'en-IN',
    timezone: 'Asia/Kolkata',
    referrer: 'direct',
    entryUrl: 'https://baunianamika.vercel.app/',
    userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/131.0',
    batteryLevel: 82,
    batteryCharging: false,
    batteryChargingTime: null,
    batteryDischargingTime: null,
    connectionType: 'wifi',
    effectiveType: '4g',
    downlinkMbps: 10,
    rttMs: 50,
    saveData: false,
    ipAddress: '2401:4900:1234::1',
    city: 'Mumbai',
    region: 'Maharashtra',
    postal: '400001',
    country: 'India',
    approxCoords: '19.076, 72.877',
    isp: 'Jio Fiber',
    ...overrides,
  };
}

describe('parseScreenDimensions', () => {
  it('parses x and multiplication sign formats cleanly', () => {
    assert.deepEqual(parseScreenDimensions('800x1280'), { width: 800, height: 1280 });
    assert.deepEqual(parseScreenDimensions('1280×800'), { width: 1280, height: 800 });
    assert.deepEqual(parseScreenDimensions(' 1280 X 800 '), { width: 1280, height: 800 });
    assert.equal(parseScreenDimensions('invalid'), null);
    assert.equal(parseScreenDimensions(null), null);
  });
});

describe('isHerRedmiPad2Pro recognition engine', () => {
  it('matches direct model 2509BRP2DI in Chrome Android', () => {
    const visit = makeVisit({
      deviceName: 'Xiaomi 2509BRP2DI',
      deviceType: 'Tablet',
      browserName: 'Chrome',
      inAppBrowser: 'Standard Browser',
      screenResolution: '800x1280',
      pixelRatio: 2,
      userAgent: 'Mozilla/5.0 (Linux; Android 15; 2509BRP2DI) AppleWebKit/537.36 Chrome/131.0',
    });
    const res = isHerRedmiPad2Pro(visit);
    assert.equal(res.isHers, true);
    assert.equal(res.matchReason, 'Model 2509BRP2DI');
    assert.equal(res.browserMode, 'Chrome');
  });

  it('matches direct model 2509BRP2DI inside Instagram WebView', () => {
    const visit = makeVisit({
      deviceName: 'Redmi 2509brp2di',
      deviceType: 'Tablet',
      browserName: 'Chrome',
      inAppBrowser: 'Instagram',
      screenResolution: '1280x800',
      userAgent: 'Mozilla/5.0 (Linux; Android 15; 2509BRP2DI) Instagram 350.0',
    });
    const res = isHerRedmiPad2Pro(visit);
    assert.equal(res.isHers, true);
    assert.equal(res.matchReason, 'Model 2509BRP2DI');
    assert.equal(res.browserMode, 'Instagram');
  });

  it('catches Chrome Linux Desktop spoof mode via exact hardware fingerprint (portrait 800x1280)', () => {
    const visit = makeVisit({
      deviceName: 'Linux Desktop',
      deviceType: 'Desktop',
      osName: 'Linux',
      osVersion: '',
      browserName: 'Chrome',
      inAppBrowser: 'Standard Browser',
      screenResolution: '800x1280',
      pixelRatio: 2,
      gpuRenderer: 'ANGLE (Qualcomm, Adreno (TM) 810, OpenGL ES 3.2)',
      ramGb: 8,
      cpuCores: 8,
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    });
    const res = isHerRedmiPad2Pro(visit);
    assert.equal(res.isHers, true);
    assert.equal(res.matchReason, 'Redmi Pad 2 Pro (Desktop Mode)');
    assert.equal(res.browserMode, 'Chrome Desktop Mode');
  });

  it('catches Chrome Linux Desktop spoof mode in landscape 1280x800 with 2 of 3 hardware signals', () => {
    const visit = makeVisit({
      deviceName: 'Linux Desktop',
      deviceType: 'Desktop',
      osName: 'Linux',
      browserName: 'Chrome',
      screenResolution: '1280×800',
      pixelRatio: 2.0,
      gpuRenderer: null,
      ramGb: 8,
      cpuCores: 8,
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0',
    });
    const res = isHerRedmiPad2Pro(visit);
    assert.equal(res.isHers, true);
    assert.equal(res.browserMode, 'Chrome Desktop Mode');
  });

  it('recognizes standalone PWA app 800x1234 portrait and 1234x800 landscape via hardware fingerprint & tags PWA App', () => {
    const pwaPortrait = makeVisit({
      deviceName: 'Android Tablet',
      deviceType: 'Tablet',
      osName: 'Android',
      browserName: 'Chrome',
      inAppBrowser: 'Standard Browser',
      screenResolution: '800x1234',
      viewportSize: '800x1234',
      pixelRatio: 2,
      gpuRenderer: 'ANGLE (Qualcomm, Adreno (TM) 810)',
      ramGb: 8,
      cpuCores: 8,
      entryUrl: 'https://baunianamika.vercel.app/?source=pwa',
      userAgent: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    });
    const resPortrait = isHerRedmiPad2Pro(pwaPortrait);
    assert.equal(resPortrait.isHers, true);
    assert.equal(resPortrait.browserMode, 'PWA App');
    assert.equal(resPortrait.matchReason, 'Redmi Pad 2 Pro (PWA 800×1234)');

    const pwaLandscape = makeVisit({
      deviceName: 'Android Tablet',
      deviceType: 'Tablet',
      osName: 'Android',
      browserName: 'Chrome',
      screenResolution: '1234×800',
      viewportSize: '1234x800',
      pixelRatio: 2,
      gpuRenderer: null,
      ramGb: 8,
      cpuCores: 8,
      userAgent: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    });
    const resLandscape = isHerRedmiPad2Pro(pwaLandscape);
    assert.equal(resLandscape.isHers, true);
    assert.equal(resLandscape.browserMode, 'PWA App');
  });

  it('does NOT match a standard phone or laptop', () => {
    const phone = makeVisit({
      deviceName: 'Samsung SM-S918B',
      deviceType: 'Mobile',
      screenResolution: '412x915',
      pixelRatio: 2.625,
      ramGb: 8,
      cpuCores: 8,
    });
    assert.equal(isHerRedmiPad2Pro(phone).isHers, false);
    assert.equal(isHerRedmiPad2Pro(phone).deviceTag, 'Other Mobile');

    const laptop = makeVisit({
      deviceName: 'Windows PC',
      deviceType: 'Desktop',
      osName: 'Windows',
      screenResolution: '1920x1080',
      pixelRatio: 1,
      ramGb: 8,
      cpuCores: 8,
    });
    assert.equal(isHerRedmiPad2Pro(laptop).isHers, false);
    assert.equal(isHerRedmiPad2Pro(laptop).deviceTag, 'Desktop');

    // Screen matches 1280x800 but only 1 hardware signal -> should NOT false-positive
    const genericTablet = makeVisit({
      deviceName: 'Generic Tablet',
      deviceType: 'Tablet',
      screenResolution: '1280x800',
      pixelRatio: 2,
      ramGb: 4,
      cpuCores: 4,
      gpuRenderer: 'Mali-G57',
    });
    assert.equal(isHerRedmiPad2Pro(genericTablet).isHers, false);
  });

  it('tags owner pad_sim / insights test sessions cleanly as Your Phone / Test', () => {
    const simVisit = makeVisit({
      entryUrl: 'https://baunianamika.vercel.app/?preview_pad=1',
      deviceType: 'Mobile',
    });
    const res = isHerRedmiPad2Pro(simVisit);
    assert.equal(res.isHers, false);
    assert.equal(res.deviceTag, 'Your Phone / Test');
  });
});

describe('filterAdminVisits', () => {
  const herIg = makeVisit({
    sessionId: 's_her_ig',
    deviceName: '2509BRP2DI',
    inAppBrowser: 'Instagram',
    durationSeconds: 42,
  });
  const herChromeShort = makeVisit({
    sessionId: 's_her_short',
    deviceName: '2509BRP2DI',
    inAppBrowser: 'Standard Browser',
    browserName: 'Chrome',
    durationSeconds: 1,
  });
  const otherPhone = makeVisit({
    sessionId: 's_other',
    deviceName: 'Pixel 8',
    browserName: 'Chrome',
    durationSeconds: 18,
  });

  const all = [herIg, herChromeShort, otherPhone];

  it('filters by her_tablet, other, instagram, chrome, and hideShortVisits', () => {
    assert.deepEqual(
      filterAdminVisits(all, 'her_tablet', false).map((v) => v.sessionId),
      ['s_her_ig', 's_her_short'],
    );
    assert.deepEqual(
      filterAdminVisits(all, 'her_tablet', true).map((v) => v.sessionId),
      ['s_her_ig'],
    );
    assert.deepEqual(
      filterAdminVisits(all, 'other', false).map((v) => v.sessionId),
      ['s_other'],
    );
    assert.deepEqual(
      filterAdminVisits(all, 'instagram', false).map((v) => v.sessionId),
      ['s_her_ig'],
    );
    assert.deepEqual(
      filterAdminVisits(all, 'chrome', false).map((v) => v.sessionId),
      ['s_her_short', 's_other'],
    );
  });
});

describe('computeHerMilestones & computeHerTapliBreakdown', () => {
  it('accurately derives all 8 milestones and Tapli breakdown', () => {
    const herVisit = makeVisit({
      sessionId: 'her_1',
      deviceName: '2509BRP2DI',
      deviceType: 'Tablet',
      maxScrollPct: 88,
    });
    const herEvents: VisitEventRecord[] = [
      {
        id: 'e1',
        eventTimeMs: 1_764_380_010_000,
        eventTimeIST: '10:51 AM',
        elapsedSeconds: 10,
        eventType: 'intro_completed',
        elementName: 'Opening Curtain Intro',
        details: {},
      },
      {
        id: 'e2',
        eventTimeMs: 1_764_380_050_000,
        eventTimeIST: '10:52 AM',
        elapsedSeconds: 50,
        eventType: 'origin_story_completed',
        elementName: 'Origin Story Play',
        details: {},
      },
      {
        id: 'e3',
        eventTimeMs: 1_764_380_090_000,
        eventTimeIST: '10:53 AM',
        elapsedSeconds: 90,
        eventType: 'tapli_milestone',
        elementName: 'Tapli Arena 50',
        details: { taplis: 50, overdrive: true },
      },
    ];
    const reviews: DeveloperReviewDashboardRecord[] = [
      {
        reviewId: 'r1',
        rating: 10,
        isBonusRating: true,
        bestThings: ['Modino Pet'],
        message: 'Best birthday gift ever!',
        noteNumber: 1,
        submittedAtMs: 1_764_380_120_000,
        submittedAtIST: '29 Nov 2026, 10:54 AM',
        sessionId: 'her_1',
        deviceType: 'Tablet',
        sessionTaplis: 75,
      },
    ];
    const voiceNotes: VoiceNoteMetaRecord[] = [
      {
        noteId: 'vn1',
        title: 'Thank youuu',
        mimeType: 'audio/webm',
        durationSec: 24,
        sizeBytes: 120000,
        chunkCount: 1,
        deviceType: 'Tablet',
        createdAtMs: 1_764_380_150_000,
      },
    ];
    const capsules: SealedTimeCapsuleRecord[] = [
      {
        capsuleId: 'c1',
        category: 'Big 18th Wish ✨',
        letter: 'Dear future 18 year old Anamika stay iconic forever',
        capsuleNumber: 1,
        unlockDate: '03 Dec 2027',
        sealedAtMs: 1_764_380_200_000,
        sealedAtIST: '29 Nov 2026, 10:56 AM',
        sessionId: 'her_1',
        deviceType: 'Tablet',
      },
    ];

    const milestones = computeHerMilestones({
      herVisits: [herVisit],
      herEvents,
      reviews,
      voiceNotes,
      capsules,
    });
    assert.equal(milestones.length, 8);
    assert.equal(milestones.find((m) => m.id === 'stage1')?.completed, true);
    assert.equal(milestones.find((m) => m.id === 'intro')?.completed, true);
    assert.equal(milestones.find((m) => m.id === 'story')?.completed, true);
    assert.equal(milestones.find((m) => m.id === 'vault')?.completed, false);
    assert.equal(milestones.find((m) => m.id === 'tapli')?.completed, true);
    assert.equal(milestones.find((m) => m.id === 'review')?.completed, true);
    assert.equal(milestones.find((m) => m.id === 'voice')?.completed, true);
    assert.equal(milestones.find((m) => m.id === 'capsule')?.completed, true);

    const breakdown = computeHerTapliBreakdown(herEvents, reviews);
    assert.equal(breakdown.sessionPeak, 75);
    assert.equal(breakdown.milestonesHit, 1);
    assert.equal(breakdown.overdriveTriggers, 1);

    const pulse = buildRecentActivityPulse({
      visits: [herVisit],
      reviews,
      voiceNotes,
      capsules,
      herEvents,
      limitCount: 5,
    });
    assert.equal(pulse.length, 5);
    assert.equal(pulse[0].kind, 'capsule');
  });
});

describe('buildTapliSetSteps (firestore.rules compliant)', () => {
  it('increments directly when delta <= 500', () => {
    assert.deepEqual(buildTapliSetSteps(10, 150), [150]);
  });

  it('chunks large increases into <= 500 increments', () => {
    assert.deepEqual(buildTapliSetSteps(0, 1200), [500, 1000, 1200]);
  });

  it('resets to 0 first when lowering to a positive target', () => {
    assert.deepEqual(buildTapliSetSteps(200, 42), [0, 42]);
    assert.deepEqual(buildTapliSetSteps(200, 0), [0]);
    assert.deepEqual(buildTapliSetSteps(42, 42), []);
  });
});

describe('utility helpers', () => {
  it('formats relative time and word counts accurately', () => {
    const now = 1_764_380_000_000;
    assert.equal(formatRelativeTimeShort(now - 10_000, now), 'Just now');
    assert.equal(formatRelativeTimeShort(now - 5 * 60_000, now), '5m ago');
    assert.equal(formatRelativeTimeShort(now - 3 * 3600_000, now), '3h ago');
    assert.equal(formatRelativeTimeShort(now - 2 * 86400_000, now), '2d ago');
    assert.equal(countWords('Hello future 18th birthday Morgan!'), 5);
    assert.equal(countWords('   '), 0);
  });

  it('builds valid JSON snapshot export', () => {
    const snap = buildAdminSnapshotExport({
      exportedAtMs: 1_764_380_000_000,
      globalTaplis: 88,
      visits: [makeVisit({ deviceName: '2509BRP2DI' })],
      reviews: [],
      voiceNotes: [],
      capsules: [],
    });
    assert.equal((snap.summary as { herTabletVisits: number }).herTabletVisits, 1);
    assert.equal((snap.summary as { globalTaplis: number }).globalTaplis, 88);
  });
});

describe('classifyVisitArchiveStatus hard delete protection', () => {
  it('permanently archives and blocks deletion for Her Tablet visits even on preview URLs', () => {
    const herVisit = makeVisit({
      deviceName: 'Xiaomi 2509BRP2DI',
      deviceType: 'Tablet',
      entryUrl: 'https://baunianamika.vercel.app/',
      openedAtMs: LAUNCH_ARCHIVE_CUTOFF_MS - 10_000,
    });
    const status = classifyVisitArchiveStatus(herVisit);
    assert.equal(status.isHerTablet, true);
    assert.equal(status.permanentArchive, true);
    assert.equal(status.canDeleteAsTestData, false);
  });

  it('permanently archives real non-preview visits on/after 2026-12-02 23:50 IST', () => {
    const launchVisit = makeVisit({
      deviceName: 'iPhone',
      entryUrl: 'https://baunianamika.vercel.app/',
      openedAtMs: LAUNCH_ARCHIVE_CUTOFF_MS + 60_000,
    });
    const status = classifyVisitArchiveStatus(launchVisit);
    assert.equal(status.isHerTablet, false);
    assert.equal(status.permanentArchive, true);
    assert.equal(status.canDeleteAsTestData, false);
  });

  it('allows Clear Test Data ONLY for explicitly flagged preview/admin test sessions', () => {
    const padSim = makeVisit({
      deviceName: 'Pixel 8',
      entryUrl: '/?pad_sim=1',
      openedAtMs: LAUNCH_ARCHIVE_CUTOFF_MS + 60_000,
    });
    const padStatus = classifyVisitArchiveStatus(padSim);
    assert.equal(padStatus.isPreviewTest, true);
    assert.equal(padStatus.permanentArchive, false);
    assert.equal(padStatus.canDeleteAsTestData, true);

    const adminTest = makeVisit({
      deviceName: 'Windows PC',
      entryUrl: '/?insights=9876',
      openedAtMs: LAUNCH_ARCHIVE_CUTOFF_MS + 60_000,
    });
    const adminStatus = classifyVisitArchiveStatus(adminTest);
    assert.equal(adminStatus.isAdminVisit, true);
    assert.equal(adminStatus.permanentArchive, false);
    assert.equal(adminStatus.canDeleteAsTestData, true);
  });
});
