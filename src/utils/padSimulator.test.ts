import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAD_SIM_PRESETS,
  buildSimulatorIframeSrc,
  calculateSimulatorScale,
  isPadSimulatorActive,
} from './padSimulator';

test('isPadSimulatorActive activates ONLY when pad_sim=1 AND in top window', () => {
  assert.equal(isPadSimulatorActive('?pad_sim=1', true), true);
  assert.equal(isPadSimulatorActive('?foo=bar&pad_sim=1&autostart=1', true), true);

  // Never active inside inner iframe
  assert.equal(isPadSimulatorActive('?pad_sim=1', false), false);

  // Never active on normal visits or other query values
  assert.equal(isPadSimulatorActive('', true), false);
  assert.equal(isPadSimulatorActive('?preview_pad=1', true), false);
  assert.equal(isPadSimulatorActive('?pad_sim=0', true), false);
  assert.equal(isPadSimulatorActive('?pad_sim=true', true), false);
});

test('buildSimulatorIframeSrc strips pad_sim, enforces preview_pad=1, and toggles preview_pwa=1', () => {
  assert.equal(buildSimulatorIframeSrc('?pad_sim=1'), '/?preview_pad=1');
  assert.equal(
    buildSimulatorIframeSrc('?pad_sim=1&autostart=1'),
    '/?autostart=1&preview_pad=1',
  );
  assert.equal(
    buildSimulatorIframeSrc('?pad_sim=1', { previewPwa: true }),
    '/?preview_pad=1&preview_pwa=1',
  );
  assert.equal(
    buildSimulatorIframeSrc('?pad_sim=1&preview_pwa=1', { previewPwa: false }),
    '/?preview_pad=1',
  );
  assert.equal(PAD_SIM_PRESETS.length, 5);
  assert.ok(PAD_SIM_PRESETS.some((p) => p.id === 'pwa-portrait' && p.width === 800 && p.height === 1234 && p.previewPwa));
  assert.ok(PAD_SIM_PRESETS.some((p) => p.id === 'pwa-landscape' && p.width === 1280 && p.height === 765 && p.previewPwa));
});

test('calculateSimulatorScale fits all 5 Redmi Pad presets inside a 360x800 phone with zero cutoff', () => {
  const topBarHeight = 56;
  const padX = 12;
  const padY = 12;
  const phoneW = 360;
  const phoneH = 800;

  for (const preset of PAD_SIM_PRESETS) {
    const res = calculateSimulatorScale({
      viewportWidth: phoneW,
      viewportHeight: phoneH,
      topBarHeight,
      framePaddingX: padX,
      framePaddingY: padY,
      targetWidth: preset.width,
      targetHeight: preset.height,
    });

    assert.ok(res.scale > 0.2 && res.scale <= 1, `Expected valid scale for ${preset.id}`);
    assert.ok(
      res.scaledWidth <= phoneW - padX * 2,
      `${preset.id} scaledWidth ${res.scaledWidth} exceeds phone width`,
    );
    assert.ok(
      res.scaledHeight <= phoneH - topBarHeight - padY * 2,
      `${preset.id} scaledHeight ${res.scaledHeight} exceeds phone height`,
    );
  }
});

test('calculateSimulatorScale never upscales past 1.0 on large desktop screens', () => {
  const res = calculateSimulatorScale({
    viewportWidth: 1920,
    viewportHeight: 1200,
    topBarHeight: 56,
    framePaddingX: 16,
    framePaddingY: 16,
    targetWidth: 1280,
    targetHeight: 658,
  });

  assert.equal(res.scale, 1);
  assert.equal(res.scaledWidth, 1280);
  assert.equal(res.scaledHeight, 658);
});
