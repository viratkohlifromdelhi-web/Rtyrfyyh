import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCRAPBOOK_COPY,
  SCRAPBOOK_COUNTDOWN_BEATS,
  SCRAPBOOK_DIGICAM_PHOTOS,
  SCRAPBOOK_EXIT_FADE_START_MS,
  SCRAPBOOK_SKIP_REVEAL_MS,
  SCRAPBOOK_SLIDESHOW_INTERVAL_MS,
  SCRAPBOOK_TOTAL_DURATION_MS,
  computeScrapbookFrame,
  parsePreviewScrapbookParam,
} from './scrapbookTimeline';

test('Scene 1 cover and Transition 1 cloud wipe progress smoothly from 0s to 2.5s', () => {
  const start = computeScrapbookFrame(0);
  assert.equal(start.activeScene, 'cover');
  assert.equal(start.showScene1, true);
  assert.equal(start.showCloudWipe, false);
  assert.equal(start.showSkipButton, false);

  const midWipe = computeScrapbookFrame(1750);
  assert.equal(midWipe.activeScene, 'cover');
  assert.equal(midWipe.showCloudWipe, true);
  assert.ok(midWipe.cloudWipeProgress > 0.45 && midWipe.cloudWipeProgress < 0.55);

  const endWipe = computeScrapbookFrame(2500);
  assert.equal(endWipe.activeScene, 'envelope');
  assert.equal(endWipe.cloudWipeProgress, 1);
  assert.equal(endWipe.showScene2Base, true);
});

test('Scene 2 displays all 5 countdown beats (Ready, In, 3, 2, 1) between 3.1s and 5.8s', () => {
  assert.equal(computeScrapbookFrame(2800).countdownLabel, null);
  assert.equal(computeScrapbookFrame(3200).countdownLabel, 'Ready');
  assert.equal(computeScrapbookFrame(3800).countdownLabel, 'In');
  assert.equal(computeScrapbookFrame(4300).countdownLabel, '3');
  assert.equal(computeScrapbookFrame(4800).countdownLabel, '2');
  assert.equal(computeScrapbookFrame(5400).countdownLabel, '1');
  assert.equal(computeScrapbookFrame(5800).countdownLabel, null);
});

test('Skip button fades in strictly at 3.5s and hides during final 450ms exit fade', () => {
  assert.equal(computeScrapbookFrame(SCRAPBOOK_SKIP_REVEAL_MS - 1).showSkipButton, false);
  assert.equal(computeScrapbookFrame(SCRAPBOOK_SKIP_REVEAL_MS).showSkipButton, true);
  assert.equal(computeScrapbookFrame(12000).showSkipButton, true);
  assert.equal(computeScrapbookFrame(SCRAPBOOK_EXIT_FADE_START_MS).showSkipButton, false);
});

test('Scene 3 unfolds parchment note at 5.8s and Transition 2 crimson wipe runs 7.2s -> 8.8s', () => {
  const noteStart = computeScrapbookFrame(5850);
  assert.equal(noteStart.activeScene, 'note');
  assert.equal(noteStart.showNote, true);
  assert.equal(noteStart.showCrimsonWipe, false);

  const noteMid = computeScrapbookFrame(6600);
  assert.equal(noteMid.noteUnfoldProgress, 1);
  assert.ok(noteMid.noteTextOpacity > 0.9);

  const wipeMid = computeScrapbookFrame(8000);
  assert.equal(wipeMid.showCrimsonWipe, true);
  assert.ok(wipeMid.crimsonWipeProgress > 0.45 && wipeMid.crimsonWipeProgress < 0.55);
});

test('Scene 4 Canon digicam cycles through the exact 5 photos every 700ms with shutter flash', () => {
  assert.deepEqual(
    SCRAPBOOK_DIGICAM_PHOTOS.map((p) => p.src),
    [
      '/IMG_20261201_235055.jpg',
      '/IMG_20261201_235154.jpg',
      '/IMG_20261201_234948.jpg',
      '/IMG_20261117_194409_723.jpg',
      '/IMG_20261126_132204_471.jpg',
    ],
  );
  assert.equal(SCRAPBOOK_SLIDESHOW_INTERVAL_MS, 700);

  const first = computeScrapbookFrame(8910);
  assert.equal(first.activeScene, 'digicam');
  assert.equal(first.showScene4, true);
  assert.equal(first.photoIndex, 0);
  assert.ok(first.shutterFlashOpacity > 0.5);

  const steady = computeScrapbookFrame(8900 + 300);
  assert.equal(steady.photoIndex, 0);
  assert.equal(steady.shutterFlashOpacity, 0);

  const second = computeScrapbookFrame(8900 + SCRAPBOOK_SLIDESHOW_INTERVAL_MS + 20);
  assert.equal(second.photoIndex, 1);
  assert.ok(second.shutterFlashOpacity > 0.4);

  const fifth = computeScrapbookFrame(8900 + SCRAPBOOK_SLIDESHOW_INTERVAL_MS * 4 + 20);
  assert.equal(fifth.photoIndex, 4);
});

test('Scene 5 wavy lavender finale cuts at 13.1s and fades cleanly to complete at 14.8s', () => {
  const cut = computeScrapbookFrame(13100);
  assert.equal(cut.activeScene, 'finale');
  assert.equal(cut.showScene5, true);
  assert.equal(cut.showScene4, false);
  assert.equal(cut.exitFadeOpacity, 0);
  assert.equal(cut.isComplete, false);

  const midFade = computeScrapbookFrame(14575);
  assert.ok(midFade.exitFadeOpacity > 0.4 && midFade.exitFadeOpacity < 0.6);

  const done = computeScrapbookFrame(SCRAPBOOK_TOTAL_DURATION_MS);
  assert.equal(done.isComplete, true);
  assert.equal(done.exitFadeOpacity, 1);
});

test('parsePreviewScrapbookParam detects ?preview_scrapbook=1 cleanly', () => {
  assert.equal(parsePreviewScrapbookParam('?preview_scrapbook=1'), true);
  assert.equal(parsePreviewScrapbookParam('?preview_scrapbook=1&pad_sim=1'), true);
  assert.equal(parsePreviewScrapbookParam('?preview_scrapbook=true'), true);
  assert.equal(parsePreviewScrapbookParam('?preview_scrapbook=0'), false);
  assert.equal(parsePreviewScrapbookParam('?pad_sim=1'), false);
  assert.equal(parsePreviewScrapbookParam(''), false);
});

test('all user-facing Scrapbook copy obeys strict zero-dash rule', () => {
  const dashPattern = /[-–—]/;
  for (const [key, val] of Object.entries(SCRAPBOOK_COPY)) {
    assert.equal(dashPattern.test(val), false, `SCRAPBOOK_COPY.${key} must not contain dashes`);
  }
  for (const beat of SCRAPBOOK_COUNTDOWN_BEATS) {
    assert.equal(dashPattern.test(beat.label), false, `Countdown beat "${beat.label}" must not contain dashes`);
  }
});
