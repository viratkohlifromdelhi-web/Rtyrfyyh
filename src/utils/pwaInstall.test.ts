import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStandaloneDisplayMode,
  shouldRegisterServiceWorker,
  shouldShowPwaInstallPill,
} from './pwaInstall';

test('isStandaloneDisplayMode returns true when either display-mode or iOS navigator.standalone is true', () => {
  assert.equal(isStandaloneDisplayMode({ matchMediaStandalone: false, navigatorStandalone: false }), false);
  assert.equal(isStandaloneDisplayMode({ matchMediaStandalone: true, navigatorStandalone: false }), true);
  assert.equal(isStandaloneDisplayMode({ matchMediaStandalone: false, navigatorStandalone: true }), true);
});

test('shouldShowPwaInstallPill only returns true when deferred prompt exists and not standalone/installed', () => {
  assert.equal(
    shouldShowPwaInstallPill({ hasDeferredPrompt: true, isStandalone: false, isInstalled: false }),
    true,
  );
  assert.equal(
    shouldShowPwaInstallPill({ hasDeferredPrompt: false, isStandalone: false, isInstalled: false }),
    false,
  );
  assert.equal(
    shouldShowPwaInstallPill({ hasDeferredPrompt: true, isStandalone: true, isInstalled: false }),
    false,
  );
  assert.equal(
    shouldShowPwaInstallPill({ hasDeferredPrompt: true, isStandalone: false, isInstalled: true }),
    false,
  );
});

test('shouldRegisterServiceWorker skips pad_sim=1 and nested iframes', () => {
  assert.equal(
    shouldRegisterServiceWorker({ hasServiceWorker: true, isTopWindow: true, search: '' }),
    true,
  );
  assert.equal(
    shouldRegisterServiceWorker({ hasServiceWorker: true, isTopWindow: true, search: '?pad_sim=1' }),
    false,
  );
  assert.equal(
    shouldRegisterServiceWorker({ hasServiceWorker: true, isTopWindow: false, search: '?preview_pad=1' }),
    false,
  );
  assert.equal(
    shouldRegisterServiceWorker({ hasServiceWorker: false, isTopWindow: true, search: '' }),
    false,
  );
});
