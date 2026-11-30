import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOICE_NOTE_AUDIO_BITRATE,
  VOICE_NOTE_CHUNK_BYTES,
  VOICE_NOTE_RETRY_DELAYS_MS,
  VOICE_NOTE_STUDIO_AUDIO_CONSTRAINTS,
  VOICE_NOTE_UPLOAD_BATCH_SIZE,
  base64ToUint8Array,
  buildVoiceNoteDownloadFilename,
  computeChunkSliceRanges,
  createVoiceNoteId,
  detectVoiceNoteDeviceType,
  formatAudioFileSize,
  formatChunkIndexId,
  formatVoiceDuration,
  isAlreadyExistsFirestoreError,
  pickBestSupportedAudioMimeType,
  reconcileLocalSentVoiceNotes,
  resolveAudioFileExtension,
  runWithRetryBackoff,
  sanitizeVoiceNoteTitle,
  stitchBase64ChunksToUint8Array,
  uint8ArrayToBase64,
  type LocalSentVoiceNoteReceipt,
} from './voiceNoteService';

test('formatVoiceDuration formats MM:SS below 1 hour and H:MM:SS at/above 1 hour with zero dashes', () => {
  assert.equal(formatVoiceDuration(0), '00:00');
  assert.equal(formatVoiceDuration(7), '00:07');
  assert.equal(formatVoiceDuration(165), '02:45');
  assert.equal(formatVoiceDuration(3599), '59:59');
  assert.equal(formatVoiceDuration(3600), '1:00:00');
  assert.equal(formatVoiceDuration(3852), '1:04:12');
  assert.equal(formatVoiceDuration(-10), '00:00');
});

test('formatAudioFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatAudioFileSize(512), '512 B');
  assert.equal(formatAudioFileSize(48 * 1024), '48 KB');
  assert.equal(formatAudioFileSize(1.5 * 1024 * 1024), '1.50 MB');
  assert.equal(formatAudioFileSize(12.4 * 1024 * 1024), '12.4 MB');
});

test('sanitizeVoiceNoteTitle removes dashes and clamps to 80 chars', () => {
  assert.equal(sanitizeVoiceNoteTitle('  My — birthday – note - yay!  '), 'My birthday note yay!');
  assert.equal(sanitizeVoiceNoteTitle('a'.repeat(120)).length, 80);
});

test('createVoiceNoteId and formatChunkIndexId produce valid Firestore IDs', () => {
  const id = createVoiceNoteId(1733184000000, 'abc123');
  assert.equal(id, 'vn_1733184000000_abc123');
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
  assert.equal(formatChunkIndexId(0), '0000');
  assert.equal(formatChunkIndexId(14), '0014');
  assert.equal(formatChunkIndexId(1234), '1234');
});

test('computeChunkSliceRanges slices arbitrary audio buffers into exact 360KB ranges', () => {
  assert.equal(VOICE_NOTE_CHUNK_BYTES, 360_000);
  assert.deepEqual(computeChunkSliceRanges(0), []);

  const ranges = computeChunkSliceRanges(800_000, 360_000);
  assert.equal(ranges.length, 3);
  assert.deepEqual(ranges[0], { index: 0, chunkId: '0000', start: 0, end: 360_000 });
  assert.deepEqual(ranges[1], { index: 1, chunkId: '0001', start: 360_000, end: 720_000 });
  assert.deepEqual(ranges[2], { index: 2, chunkId: '0002', start: 720_000, end: 800_000 });
});

test('base64 encode/decode and out-of-order chunk stitching round-trip binary bytes losslessly', () => {
  const original = new Uint8Array(40_000);
  for (let i = 0; i < original.length; i += 1) {
    original[i] = (i * 37 + 11) % 256;
  }

  const slices = computeChunkSliceRanges(original.length, 15_000);
  const encodedChunks = slices.map((s) => ({
    index: s.index,
    data: uint8ArrayToBase64(original.subarray(s.start, s.end)),
  }));

  // Shuffle order intentionally to verify index sorting during stitch
  const stitched = stitchBase64ChunksToUint8Array([
    encodedChunks[2],
    encodedChunks[0],
    encodedChunks[1],
  ]);

  assert.equal(stitched.byteLength, original.byteLength);
  for (let i = 0; i < original.length; i += 1) {
    assert.equal(stitched[i], original[i]);
  }

  // Direct round-trip check
  const roundTripped = base64ToUint8Array(uint8ArrayToBase64(original.subarray(0, 128)));
  assert.deepEqual(Array.from(roundTripped), Array.from(original.subarray(0, 128)));
});

test('pickBestSupportedAudioMimeType honors opus -> aac mp4 -> webm -> mp4 -> default priority', () => {
  assert.equal(
    pickBestSupportedAudioMimeType(
      (m) => m === 'audio/webm;codecs=opus' || m === 'audio/mp4;codecs=mp4a.40.2' || m === 'audio/webm',
    ),
    'audio/webm;codecs=opus',
  );
  assert.equal(
    pickBestSupportedAudioMimeType(
      (m) => m === 'audio/mp4;codecs=mp4a.40.2' || m === 'audio/webm' || m === 'audio/mp4',
    ),
    'audio/mp4;codecs=mp4a.40.2',
  );
  assert.equal(
    pickBestSupportedAudioMimeType((m) => m === 'audio/webm' || m === 'audio/mp4'),
    'audio/webm',
  );
  assert.equal(
    pickBestSupportedAudioMimeType((m) => m === 'audio/mp4'),
    'audio/mp4',
  );
  assert.equal(
    pickBestSupportedAudioMimeType(() => false),
    '',
  );
});

test('studio audio constants enforce 128 kbps, 48 kHz mono, 360KB chunks, concurrency 2, and exponential backoff', () => {
  assert.equal(VOICE_NOTE_AUDIO_BITRATE, 128_000);
  assert.equal(VOICE_NOTE_CHUNK_BYTES, 360_000);
  assert.equal(VOICE_NOTE_UPLOAD_BATCH_SIZE, 2);
  assert.deepEqual(VOICE_NOTE_RETRY_DELAYS_MS, [600, 1500, 3000]);
  assert.deepEqual(VOICE_NOTE_STUDIO_AUDIO_CONSTRAINTS, {
    sampleRate: { ideal: 48000 },
    channelCount: { ideal: 1 },
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  });
});

test('runWithRetryBackoff retries with exact exponential delays, short-circuits already-exists, and throws on exhaustion', async () => {
  // 1. Succeeds on 3rd try after 600ms and 1500ms backoffs
  const recordedDelays: number[] = [];
  let calls = 0;
  const result = await runWithRetryBackoff(
    async () => {
      calls += 1;
      if (calls < 3) throw new Error('transient network drop');
      return 'ok';
    },
    {
      sleepFn: async (ms) => {
        recordedDelays.push(ms);
      },
    },
  );
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
  assert.deepEqual(recordedDelays, [600, 1500]);

  // 2. Treats already-exists cleanly without sleeping when opted in
  const alreadyDelays: number[] = [];
  const alreadyRes = await runWithRetryBackoff(
    async () => {
      const err = Object.assign(new Error('Document already exists'), { code: 'already-exists' });
      throw err;
    },
    {
      treatAlreadyExistsAsSuccess: true,
      sleepFn: async (ms) => {
        alreadyDelays.push(ms);
      },
    },
  );
  assert.equal(alreadyRes, undefined);
  assert.deepEqual(alreadyDelays, []);
  assert.equal(isAlreadyExistsFirestoreError({ code: 'already-exists' }), true);

  // 3. Exhausts all 3 backoffs (600, 1500, 3000) and rethrows final error
  const failDelays: number[] = [];
  await assert.rejects(
    () =>
      runWithRetryBackoff(
        async () => {
          throw new Error('still offline');
        },
        {
          sleepFn: async (ms) => {
            failDelays.push(ms);
          },
        },
      ),
    /still offline/,
  );
  assert.deepEqual(failDelays, [600, 1500, 3000]);
});

test('resolveAudioFileExtension, buildVoiceNoteDownloadFilename, and detectVoiceNoteDeviceType behave accurately', () => {
  assert.equal(resolveAudioFileExtension('audio/webm;codecs=opus'), 'webm');
  assert.equal(resolveAudioFileExtension('audio/mp4'), 'm4a');
  assert.equal(resolveAudioFileExtension('audio/mpeg'), 'mp3');
  assert.equal(
    buildVoiceNoteDownloadFilename('Midnight Rant 🎀', 'vn_123_abc', 'audio/webm;codecs=opus'),
    'midnight_rant.webm',
  );
  assert.equal(
    buildVoiceNoteDownloadFilename('', 'vn_123_abc', 'audio/mp4'),
    'vn_123_abc.m4a',
  );
  assert.equal(detectVoiceNoteDeviceType('Mozilla/5.0 (Linux; Android 16; 2509BRP2DI)'), 'Tablet');
  assert.equal(detectVoiceNoteDeviceType('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)'), 'Mobile');
  assert.equal(detectVoiceNoteDeviceType('Mozilla/5.0 (Macintosh; Intel Mac OS X)'), 'Desktop');
});

test('reconcileLocalSentVoiceNotes prunes admin-deleted notes and wipe cutoffs while protecting offline outbox notes', () => {
  const receipts: LocalSentVoiceNoteReceipt[] = [
    {
      noteId: 'vn_1000_old',
      title: 'Old Note',
      durationSec: 12,
      sizeBytes: 120_000,
      createdAtMs: 1_750_000_000_000,
      sentAtIST: '01 Dec 2026 · 10:00 AM IST',
    },
    {
      noteId: 'vn_2000_deleted',
      title: 'Deleted Test Note',
      durationSec: 8,
      sizeBytes: 80_000,
      createdAtMs: 1_750_000_200_000,
      sentAtIST: '02 Dec 2026 · 10:00 AM IST',
    },
    {
      noteId: 'vn_3000_offline',
      title: 'Queued Offline Note',
      durationSec: 18,
      sizeBytes: 180_000,
      createdAtMs: 1_750_000_050_000,
      sentAtIST: '02 Dec 2026 · 10:05 AM IST',
    },
    {
      noteId: 'vn_4000_keep',
      title: 'Fresh Keepsake Note',
      durationSec: 25,
      sizeBytes: 250_000,
      createdAtMs: 1_750_000_500_000,
      sentAtIST: '03 Dec 2026 · 12:05 AM IST',
    },
  ];

  const pendingOffline = new Set(['vn_3000_offline']);

  const res = reconcileLocalSentVoiceNotes(
    receipts,
    {
      deletedNoteIds: ['vn_2000_deleted', 'vn_3000_offline'],
      clearedBeforeMs: 1_750_000_100_000,
    },
    pendingOffline,
  );

  assert.equal(res.changed, true);
  assert.deepEqual(res.removedNoteIds, ['vn_1000_old', 'vn_2000_deleted']);
  assert.deepEqual(
    res.nextReceipts.map((r) => r.noteId),
    ['vn_3000_offline', 'vn_4000_keep'],
  );

  // Calling again on already-reconciled receipts is a no-op
  const res2 = reconcileLocalSentVoiceNotes(
    res.nextReceipts,
    {
      deletedNoteIds: ['vn_2000_deleted', 'vn_3000_offline'],
      clearedBeforeMs: 1_750_000_100_000,
    },
    pendingOffline,
  );
  assert.equal(res2.changed, false);
  assert.deepEqual(res2.removedNoteIds, []);
});
