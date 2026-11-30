import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASE_B_EYEBROW,
  PRE_MIDNIGHT_STORY_BEATS,
  formatTopRightCountdown,
  getFinaleSubtitle,
  getPreMidnightShowState,
  parsePreviewFinaleParam,
} from './preMidnightShow';

test('before 11:58 PM (>120s remaining) returns normal Stage 1 countdown state', () => {
  const s = getPreMidnightShowState(120.5);
  assert.equal(s.active, false);
  assert.equal(s.phase, 'normal');
  assert.equal(s.currentBeat, null);
});

test('at & after 12:00 AM (<=0s remaining) strictly skips 2-min show (unlocked)', () => {
  for (const sec of [0, -0.5, -3600]) {
    const s = getPreMidnightShowState(sec);
    assert.equal(s.active, false);
    assert.equal(s.phase, 'unlocked');
    assert.equal(s.currentBeat, null);
  }
});

test('Phase A resolves all 6 editorial beats cleanly including mid-way sync', () => {
  // 120s remaining -> elapsed 0s -> Beat 1 (Meet Morgan)
  const b1 = getPreMidnightShowState(120);
  assert.equal(b1.active, true);
  assert.equal(b1.phase, 'story');
  assert.equal(b1.beatIndex, 0);
  assert.equal(b1.currentBeat?.headline, 'Meet Morgan');
  assert.equal(b1.currentBeat?.showCrest, true);
  assert.equal(b1.topRightCountdownText, '02:00 until 12:00 AM ✨');

  // 100s remaining -> elapsed 20s -> Beat 2 (Diwali)
  const b2 = getPreMidnightShowState(100);
  assert.equal(b2.beatIndex, 1);
  assert.match(b2.currentBeat?.headline ?? '', /Diwali/);

  // 84s remaining -> elapsed 36s -> Beat 3 (4 to 5 Hours)
  const b3 = getPreMidnightShowState(84);
  assert.equal(b3.beatIndex, 2);
  assert.equal(b3.topRightCountdownText, '01:24 until 12:00 AM ✨');

  // 65s remaining -> elapsed 55s -> Beat 4
  const b4 = getPreMidnightShowState(65);
  assert.equal(b4.beatIndex, 3);

  // 50s remaining -> elapsed 70s -> Beat 5
  const b5 = getPreMidnightShowState(50);
  assert.equal(b5.beatIndex, 4);

  // 35s remaining -> elapsed 85s -> Beat 6
  const b6 = getPreMidnightShowState(35);
  assert.equal(b6.beatIndex, 5);
  assert.equal(b6.currentBeat?.headline, 'Your 17th Begins Now ✨');
});

test('Phase B activates at <= 30s with escalating subtitles & final-10 flag', () => {
  const s30 = getPreMidnightShowState(30);
  assert.equal(s30.active, true);
  assert.equal(s30.phase, 'finale30');
  assert.equal(s30.displayCountdownDigit, 30);
  assert.equal(s30.finaleSubtitle, 'Hold your breath, Morgan...');
  assert.equal(s30.isFinalTenSeconds, false);

  const s15 = getPreMidnightShowState(15);
  assert.equal(s15.finaleSubtitle, '17 is almost here ✨');
  assert.equal(s15.isFinalTenSeconds, false);

  const s10 = getPreMidnightShowState(10);
  assert.equal(s10.finaleSubtitle, 'Final 10 seconds! Get ready!');
  assert.equal(s10.isFinalTenSeconds, true);

  const s3 = getPreMidnightShowState(2.2);
  assert.equal(s3.displayCountdownDigit, 3);
  assert.equal(s3.finaleSubtitle, 'Happy 17th Birthday, Anamika! 👑');
  assert.equal(s3.isFinalTenSeconds, true);
});

test('strictly ZERO visible dashes in any Pre-Midnight Show user-facing copy', () => {
  const dashPattern = /[-–—]/;
  assert.equal(dashPattern.test(PHASE_B_EYEBROW), false);
  for (const beat of PRE_MIDNIGHT_STORY_BEATS) {
    assert.equal(dashPattern.test(beat.eyebrow), false, `Dash in eyebrow: ${beat.eyebrow}`);
    assert.equal(dashPattern.test(beat.headline), false, `Dash in headline: ${beat.headline}`);
    assert.equal(dashPattern.test(beat.body), false, `Dash in body: ${beat.body}`);
  }
  for (let sec = 1; sec <= 30; sec += 1) {
    assert.equal(dashPattern.test(getFinaleSubtitle(sec)), false);
  }
  assert.equal(dashPattern.test(formatTopRightCountdown(84)), false);
});

test('parsePreviewFinaleParam parses full 120s and 30s preview modes cleanly', () => {
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=1'), { startRemainingSec: 120 });
  assert.deepEqual(parsePreviewFinaleParam('?preview_pad=1&preview_finale=1'), {
    startRemainingSec: 120,
  });
  assert.deepEqual(parsePreviewFinaleParam('?preview_finale=30'), { startRemainingSec: 30 });
  assert.equal(parsePreviewFinaleParam('?preview_pad=1'), null);
  assert.equal(parsePreviewFinaleParam(''), null);
});
