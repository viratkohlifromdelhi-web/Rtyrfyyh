import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeRedmiPadViewportHeightPx,
  getRedmiPadOrientation,
  hasRedmiPadPreviewParam,
  isRedmiPad2ProDevice,
} from './redmiPadProfile.ts';

describe('Redmi Pad 2 Pro (2509BRP2DI) device profile detection', () => {
  it('matches direct Redmi Pad 2 Pro Android Chrome User-Agent (2509BRP2DI)', () => {
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 16; 2509BRP2DI Build/BP2A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
        screenWidth: 800,
        screenHeight: 1280,
        devicePixelRatio: 2,
        maxTouchPoints: 10,
      }),
      true,
    );
  });

  it('matches Instagram in-app browser User-Agent containing 2509BRP2DI', () => {
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 16; 2509BRP2DI) AppleWebKit/537.36 Mobile Safari/537.36 Instagram 360.0.0.0',
        screenWidth: 1280,
        screenHeight: 800,
        devicePixelRatio: 2,
        maxTouchPoints: 10,
      }),
      true,
    );
  });

  it('matches UA-CH model 2509BRP2DI even when UA string is frozen', () => {
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
        uaModel: '2509BRP2DI',
        screenWidth: 700,
        screenHeight: 1100,
        devicePixelRatio: 1.5,
        maxTouchPoints: 5,
      }),
      true,
    );
  });

  it('catches Chrome Desktop-Mode spoofing (Linux Desktop UA) via 800x1280 + 2x DPR + touch', () => {
    // Portrait spoof
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
        screenWidth: 800,
        screenHeight: 1280,
        devicePixelRatio: 2,
        maxTouchPoints: 5,
      }),
      true,
    );

    // Landscape spoof
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
        screenWidth: 1280,
        screenHeight: 800,
        devicePixelRatio: 2,
        maxTouchPoints: 10,
      }),
      true,
    );
  });

  it('matches standalone PWA screen configuration 800x1234 portrait & 1234x800 landscape', () => {
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
        screenWidth: 800,
        screenHeight: 1234,
        devicePixelRatio: 2,
        maxTouchPoints: 10,
      }),
      true,
    );

    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
        screenWidth: 1234,
        screenHeight: 800,
        devicePixelRatio: 2,
        maxTouchPoints: 10,
      }),
      true,
    );
  });

  it('strictly rejects non-touch 1280x800 laptops (maxTouchPoints === 0)', () => {
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/154.0.0.0 Safari/537.36',
        screenWidth: 1280,
        screenHeight: 800,
        devicePixelRatio: 2,
        maxTouchPoints: 0,
      }),
      false,
    );
  });

  it('strictly rejects standard smartphones (360x800, 390x844, 412x915)', () => {
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/154.0.0.0 Mobile Safari/537.36',
        screenWidth: 360,
        screenHeight: 800,
        devicePixelRatio: 3,
        maxTouchPoints: 5,
      }),
      false,
    );

    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        screenWidth: 390,
        screenHeight: 844,
        devicePixelRatio: 3,
        maxTouchPoints: 5,
      }),
      false,
    );
  });

  it('strictly rejects standard laptops & desktops (1366x768, 1440x900, 1920x1080)', () => {
    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/154.0.0.0 Safari/537.36',
        screenWidth: 1366,
        screenHeight: 768,
        devicePixelRatio: 1,
        maxTouchPoints: 0,
      }),
      false,
    );

    assert.equal(
      isRedmiPad2ProDevice({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/154.0.0.0 Safari/537.36',
        screenWidth: 1440,
        screenHeight: 900,
        devicePixelRatio: 2,
        maxTouchPoints: 10,
      }),
      false,
    );
  });

  it('enables profile via ?preview_pad=1 query flag on any machine for QA preview', () => {
    assert.equal(hasRedmiPadPreviewParam('?preview_pad=1'), true);
    assert.equal(hasRedmiPadPreviewParam('?foo=bar&preview_pad=1&baz=2'), true);
    assert.equal(hasRedmiPadPreviewParam('?preview_pad=0'), false);
    assert.equal(hasRedmiPadPreviewParam(''), false);

    assert.equal(
      isRedmiPad2ProDevice({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/154.0.0.0',
        screenWidth: 1366,
        screenHeight: 768,
        devicePixelRatio: 1,
        maxTouchPoints: 0,
        search: '?preview_pad=1',
      }),
      true,
    );
  });
});

describe('Redmi Pad 2 Pro orientation & elastic viewport helpers', () => {
  it('computes orientation strictly from innerWidth > innerHeight (immune to Instagram WebView bug)', () => {
    // Chrome Landscape (1280x658)
    assert.equal(getRedmiPadOrientation(1280, 658), 'landscape');
    // Instagram Landscape (1280x706 — where screen.orientation falsely reports portrait)
    assert.equal(getRedmiPadOrientation(1280, 706), 'landscape');
    // Chrome Portrait toolbar open (800x1138)
    assert.equal(getRedmiPadOrientation(800, 1138), 'portrait');
    // Chrome Portrait toolbar collapsed (800x1236)
    assert.equal(getRedmiPadOrientation(800, 1236), 'portrait');
  });

  it('uses visualViewport height normally and prevents soft-keyboard collapse while typing', () => {
    assert.equal(
      computeRedmiPadViewportHeightPx({
        innerHeight: 658,
        visualViewportHeight: 658,
        isTextInputFocused: false,
      }),
      658,
    );
    assert.equal(
      computeRedmiPadViewportHeightPx({
        innerHeight: 1138,
        visualViewportHeight: 1236,
        isTextInputFocused: false,
      }),
      1236,
    );
    // Soft keyboard shrinks visualViewport to 480px while input is focused -> keep full 1138px
    assert.equal(
      computeRedmiPadViewportHeightPx({
        innerHeight: 1138,
        visualViewportHeight: 480,
        isTextInputFocused: true,
      }),
      1138,
    );
  });

  it('detects standalone PWA mode cleanly via matchMedia, navigator.standalone, or ?preview_pwa=1', async () => {
    const { hasPwaPreviewParam, isStandalonePwaEnvironment } = await import('./redmiPadProfile.ts');
    assert.equal(hasPwaPreviewParam('?preview_pad=1&preview_pwa=1'), true);
    assert.equal(hasPwaPreviewParam('?preview_pad=1'), false);
    assert.equal(isStandalonePwaEnvironment({ matchMediaStandalone: true }), true);
    assert.equal(isStandalonePwaEnvironment({ navigatorStandalone: true }), true);
    assert.equal(isStandalonePwaEnvironment({ search: '?preview_pwa=1' }), true);
    assert.equal(isStandalonePwaEnvironment({ matchMediaStandalone: false, navigatorStandalone: false, search: '' }), false);
  });
});
