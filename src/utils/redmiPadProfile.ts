/**
 * Master Device-Specific Layout Profile exclusively for Redmi Pad 2 Pro (2509BRP2DI).
 *
 * Engineered from real hardware & browser telemetry:
 *  - Logical screen (2x DPR): 800x1280 (Portrait) / 1280x800 (Landscape)
 *  - Chrome 154 Portrait: 800x1138 (toolbar open) -> ~800x1236 (toolbar collapsed)
 *  - Chrome 154 Landscape: 1280x658 (shortest usable height)
 *  - Instagram In-App Browser Landscape: 1280x706 (reports screen.orientation="portrait"!)
 *  - Chrome 154 Desktop-Mode Spoof: UA reports "Linux Desktop", while screen=800x1280, dpr=2, touch>0.
 *
 * Non-target devices (phones, laptops, desktops, other tablets) NEVER receive `html.redmi-pad-2-pro`
 * unless `?preview_pad=1` is explicitly passed for QA testing.
 */

export const REDMI_PAD_CLASS = 'redmi-pad-2-pro';
export const REDMI_PAD_PORTRAIT_CLASS = 'redmi-pad-portrait';
export const REDMI_PAD_LANDSCAPE_CLASS = 'redmi-pad-landscape';
export const PWA_STANDALONE_CLASS = 'pwa-standalone';
export const REDMI_PAD_MODEL_REGEX = /2509BRP2DI/i;

export type RedmiPadOrientation = 'portrait' | 'landscape';

export interface RedmiPadEnvironment {
  userAgent: string;
  uaModel?: string | null;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  maxTouchPoints: number;
  search?: string;
}

export interface RedmiPadSyncResult {
  active: boolean;
  orientation: RedmiPadOrientation | null;
  viewportHeightPx: number | null;
}

/**
 * Pure check for `?preview_pad=1` DevTools QA override.
 */
export function hasRedmiPadPreviewParam(search?: string): boolean {
  if (!search) return false;
  try {
    const normalized = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(normalized);
    return params.get('preview_pad') === '1';
  } catch {
    return /(?:^|[?&])preview_pad=1(?:&|$)/.test(search);
  }
}

/**
 * Pure check for `?preview_pwa=1` standalone PWA simulator override.
 */
export function hasPwaPreviewParam(search?: string): boolean {
  if (!search) return false;
  try {
    const normalized = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(normalized);
    return params.get('preview_pwa') === '1';
  } catch {
    return /(?:^|[?&])preview_pwa=1(?:&|$)/.test(search);
  }
}

/**
 * Pure standalone PWA environment detector (matches display-mode: standalone,
 * iOS navigator.standalone, or explicit `?preview_pwa=1`).
 */
export function isStandalonePwaEnvironment(env: {
  matchMediaStandalone?: boolean;
  navigatorStandalone?: boolean;
  search?: string;
}): boolean {
  return Boolean(
    env.matchMediaStandalone || env.navigatorStandalone || hasPwaPreviewParam(env.search),
  );
}

/**
 * Pure hardware & UA detector strictly scoped to Redmi Pad 2 Pro (`2509BRP2DI`).
 *
 * Matches ONLY if:
 *  1. `?preview_pad=1` is explicitly set in URL search params, OR
 *  2. Rule A: `userAgent` or `uaModel` contains `2509BRP2DI`, OR
 *  3. Rule B (Chrome Desktop-Mode Spoof):
 *     - `min(screenWidth, screenHeight)` is in `[790, 810]`
 *     - `max(screenWidth, screenHeight)` is in `[1270, 1290]`
 *     - `devicePixelRatio` is in `[1.85, 2.15]`
 *     - `maxTouchPoints > 0` (excludes non-touch 1280x800 laptops)
 */
export function isRedmiPad2ProDevice(env: RedmiPadEnvironment): boolean {
  if (hasRedmiPadPreviewParam(env.search)) {
    return true;
  }

  // Rule A: Direct model identifier in User-Agent or UA-CH model
  if (REDMI_PAD_MODEL_REGEX.test(env.userAgent || '')) {
    return true;
  }
  if (env.uaModel && REDMI_PAD_MODEL_REGEX.test(env.uaModel)) {
    return true;
  }

  // Rule B: Chrome Desktop-Mode Spoof hardware fingerprint
  const sw = Number(env.screenWidth);
  const sh = Number(env.screenHeight);
  const dpr = Number(env.devicePixelRatio);
  const touchPoints = Number(env.maxTouchPoints);

  if (
    !Number.isFinite(sw) ||
    !Number.isFinite(sh) ||
    !Number.isFinite(dpr) ||
    !Number.isFinite(touchPoints)
  ) {
    return false;
  }

  const minDim = Math.min(sw, sh);
  const maxDim = Math.max(sw, sh);
  const matchesLogicalLongEdge =
    (maxDim >= 1270 && maxDim <= 1290) || (maxDim >= 1222 && maxDim <= 1246);

  return (
    minDim >= 790 &&
    minDim <= 810 &&
    matchesLogicalLongEdge &&
    dpr >= 1.85 &&
    dpr <= 2.15 &&
    touchPoints > 0
  );
}

/**
 * Pure orientation calculation strictly from actual viewport dimensions.
 * NEVER trusts `screen.orientation` because Instagram WebView on Redmi Pad 2 Pro
 * reports `screen.orientation.type = "portrait"` even at `1280x706` landscape!
 */
export function getRedmiPadOrientation(
  innerWidth: number,
  innerHeight: number,
): RedmiPadOrientation {
  return innerWidth > innerHeight ? 'landscape' : 'portrait';
}

/**
 * Resolves the live usable viewport height in CSS pixels while guarding against
 * virtual keyboard collapse when an input/textarea is focused.
 */
export function computeRedmiPadViewportHeightPx(options: {
  innerHeight: number;
  visualViewportHeight?: number | null;
  isTextInputFocused?: boolean;
}): number {
  const inner = Math.round(Number(options.innerHeight) || 0);
  const vv =
    typeof options.visualViewportHeight === 'number' &&
    Number.isFinite(options.visualViewportHeight) &&
    options.visualViewportHeight > 0
      ? Math.round(options.visualViewportHeight)
      : inner;

  if (options.isTextInputFocused) {
    // Keep layout height anchored to full innerHeight while soft keyboard is open
    return Math.max(inner, vv);
  }

  return vv > 0 ? vv : inner;
}

interface NavigatorUADataLike {
  model?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string }>;
}

function isEditableElementFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (el as HTMLElement).isContentEditable === true;
}

function readBrowserEnv(uaModelOverride?: string | null): RedmiPadEnvironment {
  const nav = navigator as Navigator & { userAgentData?: NavigatorUADataLike };
  return {
    userAgent: navigator.userAgent || '',
    uaModel: uaModelOverride ?? nav.userAgentData?.model ?? null,
    screenWidth: window.screen?.width ?? 0,
    screenHeight: window.screen?.height ?? 0,
    devicePixelRatio: window.devicePixelRatio ?? 1,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    search: window.location?.search ?? '',
  };
}

let activeCleanup: (() => void) | null = null;

/**
 * Synchronously initializes the Redmi Pad 2 Pro layout profile BEFORE React mounts
 * so there is zero flash of unstyled/wrong layout on target hardware, and zero DOM
 * mutations on non-target devices.
 */
export function initRedmiPadProfile(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }

  const root = document.documentElement;
  let highEntropyModel: string | null = null;
  let lastOrientation: RedmiPadOrientation | null = null;
  let lastVhPx: number | null = null;
  let rafId: number | null = null;
  let listenersAttached = false;

  // Standalone PWA detection (runs cleanly on all devices when installed or ?preview_pwa=1)
  let standaloneMediaQuery: MediaQueryList | null = null;
  try {
    if (typeof window.matchMedia === 'function') {
      standaloneMediaQuery = window.matchMedia('(display-mode: standalone)');
    }
  } catch {
    standaloneMediaQuery = null;
  }

  const syncStandaloneClass = () => {
    const mqMatches = Boolean(standaloneMediaQuery?.matches);
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone = isStandalonePwaEnvironment({
      matchMediaStandalone: mqMatches,
      navigatorStandalone: Boolean(nav?.standalone),
      search: window.location?.search ?? '',
    });
    root.classList.toggle(PWA_STANDALONE_CLASS, isStandalone);
  };

  syncStandaloneClass();
  const handleStandaloneChange = () => {
    syncStandaloneClass();
  };
  try {
    if (standaloneMediaQuery && typeof standaloneMediaQuery.addEventListener === 'function') {
      standaloneMediaQuery.addEventListener('change', handleStandaloneChange);
    }
  } catch {
    // Ignore legacy WebView matchMedia listener issues
  }

  const clearProfileClasses = () => {
    root.classList.remove(
      REDMI_PAD_CLASS,
      REDMI_PAD_PORTRAIT_CLASS,
      REDMI_PAD_LANDSCAPE_CLASS,
    );
    root.style.removeProperty('--rp-vh');
    lastOrientation = null;
    lastVhPx = null;
  };

  const applyOrientationAndViewport = (): RedmiPadSyncResult => {
    const innerW = window.innerWidth;
    const innerH = window.innerHeight;
    const orientation = getRedmiPadOrientation(innerW, innerH);
    const vhPx = computeRedmiPadViewportHeightPx({
      innerHeight: innerH,
      visualViewportHeight: window.visualViewport?.height ?? null,
      isTextInputFocused: isEditableElementFocused(),
    });

    if (!root.classList.contains(REDMI_PAD_CLASS)) {
      root.classList.add(REDMI_PAD_CLASS);
    }

    if (orientation !== lastOrientation) {
      root.classList.toggle(REDMI_PAD_PORTRAIT_CLASS, orientation === 'portrait');
      root.classList.toggle(REDMI_PAD_LANDSCAPE_CLASS, orientation === 'landscape');
      lastOrientation = orientation;
    }

    // Only update --rp-vh when change >= 4px (prevents sub-pixel scrollbar jitter)
    if (lastVhPx === null || Math.abs(vhPx - lastVhPx) >= 4) {
      root.style.setProperty('--rp-vh', `${vhPx}px`);
      lastVhPx = vhPx;
    }

    return { active: true, orientation, viewportHeightPx: lastVhPx };
  };

  const scheduleSync = () => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(() => {
      rafId = null;
      applyOrientationAndViewport();
    });
  };

  const attachListeners = () => {
    if (listenersAttached) return;
    listenersAttached = true;
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('orientationchange', scheduleSync, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleSync, { passive: true });
  };

  const detachListeners = () => {
    if (!listenersAttached) return;
    listenersAttached = false;
    window.removeEventListener('resize', scheduleSync);
    window.removeEventListener('orientationchange', scheduleSync);
    window.visualViewport?.removeEventListener('resize', scheduleSync);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const matchedSync = isRedmiPad2ProDevice(readBrowserEnv(highEntropyModel));
  if (matchedSync) {
    applyOrientationAndViewport();
    attachListeners();
  } else {
    clearProfileClasses();

    // Optional async UA-CH high-entropy model check (catches edge cases where screen dims are spoofed)
    const nav = navigator as Navigator & { userAgentData?: NavigatorUADataLike };
    if (typeof nav.userAgentData?.getHighEntropyValues === 'function') {
      void nav.userAgentData
        .getHighEntropyValues(['model'])
        .then((values) => {
          if (values?.model && REDMI_PAD_MODEL_REGEX.test(values.model)) {
            highEntropyModel = values.model;
            applyOrientationAndViewport();
            attachListeners();
          }
        })
        .catch(() => {
          // Ignore denied UA-CH permissions
        });
    }
  }

  const cleanup = () => {
    detachListeners();
    try {
      if (standaloneMediaQuery && typeof standaloneMediaQuery.removeEventListener === 'function') {
        standaloneMediaQuery.removeEventListener('change', handleStandaloneChange);
      }
    } catch {
      // Ignore cleanup errors
    }
    activeCleanup = null;
  };
  activeCleanup = cleanup;
  return cleanup;
}
