import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_VIDEO_REMOTE_URL,
  buildOrderedPrecachePlan,
  classifyOfflineRequestUrl,
  computeRetryDelayMs,
  formatOfflineBannerViewModel,
  inferMediaContentType,
  isNetworkOrOfflineError,
  isValidMediaContentType,
  mergeTapliQueueDelta,
  parseByteRangeHeader,
  shouldRunProactivePrecache,
} from './offlineSyncCore';

test('parseByteRangeHeader handles explicit, open-ended, and suffix byte ranges accurately', () => {
  assert.deepEqual(parseByteRangeHeader('bytes=0-1023', 4096), {
    valid: true,
    start: 0,
    end: 1023,
    length: 1024,
    contentRange: 'bytes 0-1023/4096',
  });

  assert.deepEqual(parseByteRangeHeader('bytes=2048-', 4096), {
    valid: true,
    start: 2048,
    end: 4095,
    length: 2048,
    contentRange: 'bytes 2048-4095/4096',
  });

  assert.deepEqual(parseByteRangeHeader('bytes=-512', 4096), {
    valid: true,
    start: 3584,
    end: 4095,
    length: 512,
    contentRange: 'bytes 3584-4095/4096',
  });

  // Clamps end past EOF cleanly
  assert.deepEqual(parseByteRangeHeader('bytes=4000-99999', 4096), {
    valid: true,
    start: 4000,
    end: 4095,
    length: 96,
    contentRange: 'bytes 4000-4095/4096',
  });

  // Invalid / out-of-bounds ranges return valid: false
  assert.equal(parseByteRangeHeader('bytes=5000-6000', 4096).valid, false);
  assert.equal(parseByteRangeHeader('bytes=200-100', 4096).valid, false);
  assert.equal(parseByteRangeHeader('invalid', 4096).valid, false);
  assert.equal(parseByteRangeHeader(null, 4096).valid, false);
});

test('classifyOfflineRequestUrl routes app shell, images, media, fonts, and strictly bypasses Firebase/Geo', () => {
  const origin = 'https://baunianamika.vercel.app';

  assert.equal(classifyOfflineRequestUrl(`${origin}/?source=pwa`, origin, 'navigate'), 'navigation');
  assert.equal(classifyOfflineRequestUrl(`${origin}/assets/index-abc123.js`, origin, 'cors'), 'shell');
  assert.equal(classifyOfflineRequestUrl(`${origin}/assets/index-abc123.css`, origin, 'cors'), 'shell');
  assert.equal(classifyOfflineRequestUrl(`${origin}/manifest.webmanifest?v=4`, origin, 'cors'), 'shell');
  assert.equal(classifyOfflineRequestUrl(`${origin}/Anamika.png`, origin, 'no-cors'), 'image');
  assert.equal(classifyOfflineRequestUrl(`${origin}/IMG_20261126_131911_725.jpg`, origin, 'no-cors'), 'image');
  assert.equal(classifyOfflineRequestUrl(`${origin}/origin-kiss-track.mp3`, origin, 'cors'), 'media');
  assert.equal(
    classifyOfflineRequestUrl(`${origin}/Milky%20-%20Just%20The%20Way%20You%20Are%20(Official%20Audio).mp3`, origin, 'cors'),
    'media',
  );
  assert.equal(classifyOfflineRequestUrl(INTRO_VIDEO_REMOTE_URL, origin, 'cors'), 'media');
  assert.equal(
    classifyOfflineRequestUrl('https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/button_tiny.mp3', origin, 'cors'),
    'media',
  );
  assert.equal(
    classifyOfflineRequestUrl('https://fonts.googleapis.com/css2?family=Fraunces', origin, 'no-cors'),
    'font',
  );
  assert.equal(
    classifyOfflineRequestUrl('https://fonts.gstatic.com/s/fraunces/v31/font.woff2', origin, 'cors'),
    'font',
  );

  // Firebase / Auth / Geo-IP must ALWAYS bypass SW cache
  assert.equal(
    classifyOfflineRequestUrl('https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel', origin, 'cors'),
    'bypass',
  );
  assert.equal(
    classifyOfflineRequestUrl('https://identitytoolkit.googleapis.com/v1/accounts:lookup', origin, 'cors'),
    'bypass',
  );
  assert.equal(classifyOfflineRequestUrl('https://ipapi.co/json/', origin, 'cors'), 'bypass');
  assert.equal(classifyOfflineRequestUrl('https://ipwho.is/', origin, 'cors'), 'bypass');
  assert.equal(classifyOfflineRequestUrl(`${origin}/@vite/client`, origin, 'cors'), 'bypass');
});

test('shouldRunProactivePrecache blocks simulator, owner insights, and iframes', () => {
  assert.equal(shouldRunProactivePrecache({ isTopWindow: true, search: '' }), true);
  assert.equal(shouldRunProactivePrecache({ isTopWindow: true, search: '?source=pwa' }), true);
  assert.equal(shouldRunProactivePrecache({ isTopWindow: true, search: '?pad_sim=1' }), false);
  assert.equal(shouldRunProactivePrecache({ isTopWindow: true, search: '?insights=9876' }), false);
  assert.equal(shouldRunProactivePrecache({ isTopWindow: false, search: '' }), false);
});

test('mergeTapliQueueDelta and computeRetryDelayMs behave deterministically', () => {
  assert.equal(mergeTapliQueueDelta(0, 15), 15);
  assert.equal(mergeTapliQueueDelta(15, 25), 40);
  assert.equal(mergeTapliQueueDelta(-5, 10), 10);

  assert.equal(computeRetryDelayMs(0), 1500);
  assert.equal(computeRetryDelayMs(1), 3000);
  assert.equal(computeRetryDelayMs(2), 6000);
  assert.equal(computeRetryDelayMs(10), 60000);
});

test('formatOfflineBannerViewModel stays hidden online with zero pending and never emits dashes', () => {
  const hidden = formatOfflineBannerViewModel({
    isOnline: true,
    pendingCount: 0,
    isSyncing: false,
    justSyncedCount: 0,
    offlineReady: true,
  });
  assert.equal(hidden.visible, false);

  const states = [
    formatOfflineBannerViewModel({
      isOnline: false,
      pendingCount: 0,
      isSyncing: false,
      justSyncedCount: 0,
      offlineReady: true,
    }),
    formatOfflineBannerViewModel({
      isOnline: false,
      pendingCount: 2,
      isSyncing: false,
      justSyncedCount: 0,
      offlineReady: false,
    }),
    formatOfflineBannerViewModel({
      isOnline: true,
      pendingCount: 1,
      isSyncing: true,
      justSyncedCount: 0,
      offlineReady: true,
    }),
    formatOfflineBannerViewModel({
      isOnline: true,
      pendingCount: 0,
      isSyncing: false,
      justSyncedCount: 3,
      offlineReady: true,
    }),
  ];

  for (const state of states) {
    assert.equal(state.visible, true);
    assert.ok(state.label.length > 0);
    assert.equal(/[—–-]/.test(state.label), false, `Unexpected dash in "${state.label}"`);
  }
});

test('isNetworkOrOfflineError distinguishes offline/network failures from permission rejections', () => {
  assert.equal(isNetworkOrOfflineError(new Error('anything'), false), true);
  assert.equal(isNetworkOrOfflineError(new Error('Failed to fetch'), true), true);
  assert.equal(isNetworkOrOfflineError(new Error('client is offline'), true), true);
  assert.equal(isNetworkOrOfflineError(new Error('PERMISSION_DENIED: Missing permissions'), true), false);
});

test('buildOrderedPrecachePlan deduplicates URLs and separates light assets from heavy media', () => {
  const plan = buildOrderedPrecachePlan({
    shellAssets: ['/', '/assets/app.js', '/'],
    fontStylesheets: ['https://fonts.googleapis.com/css2?family=Fraunces'],
    imageAssets: ['/Anamika.png', '/abhay.png'],
    sfxAssets: ['https://cdn.jsdelivr.net/gh/IonDen/ion.sound@master/sounds/button_tiny.mp3'],
    mediaAssets: ['/origin-kiss-track.mp3', INTRO_VIDEO_REMOTE_URL, '/origin-kiss-track.mp3'],
  });

  assert.equal(plan.lightAssets.length, 5);
  assert.equal(plan.lightAssets[0].bucket, 'shell');
  assert.equal(plan.lightAssets[2].bucket, 'font');
  assert.equal(plan.lightAssets[3].bucket, 'image');
  assert.equal(plan.heavyMediaAssets.length, 3);
  assert.equal(plan.heavyMediaAssets[2].url, INTRO_VIDEO_REMOTE_URL);
});

test('isValidMediaContentType rejects HTML/JSON fallbacks and inferMediaContentType resolves audio/video MIME types', () => {
  assert.equal(isValidMediaContentType('audio/mpeg'), true);
  assert.equal(isValidMediaContentType('video/mp4; codecs="avc1"'), true);
  assert.equal(isValidMediaContentType('application/octet-stream'), true);
  assert.equal(isValidMediaContentType('text/html; charset=utf-8'), false);
  assert.equal(isValidMediaContentType('application/json'), false);
  assert.equal(isValidMediaContentType('text/plain'), false);

  assert.equal(
    inferMediaContentType('/Milky%20-%20Just%20The%20Way%20You%20Are%20(Official%20Audio).mp3', ''),
    'audio/mpeg',
  );
  assert.equal(
    inferMediaContentType('/Milky.mp3', 'application/octet-stream'),
    'audio/mpeg',
  );
  assert.equal(
    inferMediaContentType('https://res.cloudinary.com/demo/video.mp4', ''),
    'video/mp4',
  );
  assert.equal(
    inferMediaContentType('/origin-kiss-track.mp3', 'audio/mpeg'),
    'audio/mpeg',
  );
});

