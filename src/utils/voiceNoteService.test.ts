import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOICE_NOTE_CHUNK_BYTES,
  base64ToUint8Array,
  buildVoiceNoteDownloadFilename,
  computeChunkSliceRanges,
  createVoiceNoteId,
  detectVoiceNoteDeviceType,
  formatAudioFileSize,
  formatChunkIndexId,
  formatVoiceDuration,
  pickBestSupportedAudioMimeType,
  resolveAudioFileExtension,
  sanitizeVoiceNoteTitle,
  stitchBase64ChunksToUint8Array,
  uint8ArrayToBase64,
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

test('pickBestSupportedAudioMimeType honors opus -> webm -> mp4 -> default priority', () => {
  assert.equal(
    pickBestSupportedAudioMimeType((m) => m === 'audio/webm;codecs=opus' || m === 'audio/webm'),
    'audio/webm;codecs=opus',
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
