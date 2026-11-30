import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PWA_UPDATE_PILL_LABEL,
  createPwaUpdateController,
  shouldCheckForSwUpdate,
} from './pwaUpdateCore';

test('PWA update pill label has strictly zero visible dashes', () => {
  const dashRegex = /[\u2014\u2013-]/;
  assert.equal(dashRegex.test(PWA_UPDATE_PILL_LABEL), false);
  assert.equal(PWA_UPDATE_PILL_LABEL, 'Fresh Update Ready · Tap to Refresh ✨');
});

test('First-time visitors without an initial controller never reload on first claim', () => {
  const ctrl = createPwaUpdateController(false);
  assert.equal(ctrl.handleControllerChange(), 'ignore');
  assert.equal(ctrl.isUpdatePending(), false);

  // Subsequent real update after first claim reloads cleanly once
  assert.equal(ctrl.handleControllerChange(), 'reload_now');
  // Duplicate controllerchange does not loop
  assert.equal(ctrl.handleControllerChange(), 'ignore');
});

test('Busy flows (Stage 2 video, Stage 3 story, Voice Note) defer update to pastel pill instead of interrupting', () => {
  const ctrl = createPwaUpdateController(true);

  ctrl.setBusy('stage2_intro_video', true);
  assert.equal(ctrl.isBusy(), true);
  assert.equal(ctrl.handleControllerChange(), 'defer_with_pill');
  assert.equal(ctrl.isUpdatePending(), true);

  ctrl.setBusy('stage2_intro_video', false);
  assert.equal(ctrl.isBusy(), false);
  assert.equal(ctrl.markReloadStarted(), true);
  assert.equal(ctrl.isUpdatePending(), false);
  // Prevent double reload
  assert.equal(ctrl.markReloadStarted(), false);
});

test('Voice Note recording and Origin Story busy flags compose independently', () => {
  const ctrl = createPwaUpdateController(true);
  ctrl.setBusy('stage3_origin_story', true);
  ctrl.setBusy('voice_note_recording', true);
  ctrl.setBusy('stage3_origin_story', false);
  assert.equal(ctrl.isBusy(), true);
  assert.equal(ctrl.handleControllerChange(), 'defer_with_pill');
  ctrl.setBusy('voice_note_recording', false);
  assert.equal(ctrl.isBusy(), false);
});

test('shouldCheckForSwUpdate respects online state, visibility, and throttle interval', () => {
  assert.equal(
    shouldCheckForSwUpdate({
      isOnline: true,
      isDocumentHidden: false,
      nowMs: 30_000,
      lastCheckMs: 0,
    }),
    true,
  );
  assert.equal(
    shouldCheckForSwUpdate({
      isOnline: false,
      isDocumentHidden: false,
      nowMs: 30_000,
      lastCheckMs: 0,
    }),
    false,
  );
  assert.equal(
    shouldCheckForSwUpdate({
      isOnline: true,
      isDocumentHidden: true,
      nowMs: 30_000,
      lastCheckMs: 0,
    }),
    false,
  );
  assert.equal(
    shouldCheckForSwUpdate({
      isOnline: true,
      isDocumentHidden: false,
      nowMs: 10_000,
      lastCheckMs: 5_000,
      minIntervalMs: 15_000,
    }),
    false,
  );
});
