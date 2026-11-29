import { useCallback, useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

/**
 * Pure check determining whether the browser is already running in installed standalone mode.
 */
export function isStandaloneDisplayMode(params: {
  matchMediaStandalone?: boolean;
  navigatorStandalone?: boolean;
}): boolean {
  return Boolean(params.matchMediaStandalone || params.navigatorStandalone);
}

/**
 * Pure check determining whether the subtle Stage 4 "Save as Tablet App ✨" pill should appear.
 */
export function shouldShowPwaInstallPill(params: {
  hasDeferredPrompt: boolean;
  isStandalone: boolean;
  isInstalled: boolean;
}): boolean {
  return params.hasDeferredPrompt && !params.isStandalone && !params.isInstalled;
}

/**
 * Pure guard preventing service worker registration inside the owner ?pad_sim=1 wrapper
 * or nested preview iframes.
 */
export function shouldRegisterServiceWorker(params: {
  hasServiceWorker: boolean;
  isTopWindow: boolean;
  search: string;
}): boolean {
  if (!params.hasServiceWorker || !params.isTopWindow) return false;
  try {
    const query = new URLSearchParams(params.search || '');
    if (query.get('pad_sim') === '1') return false;
  } catch {
    // Ignore malformed query
  }
  return true;
}

function detectCurrentStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  let matchMediaStandalone = false;
  try {
    matchMediaStandalone =
      typeof window.matchMedia === 'function' &&
      (window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches);
  } catch {
    matchMediaStandalone = false;
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  let previewPwa = false;
  try {
    previewPwa = new URLSearchParams(window.location.search).get('preview_pwa') === '1';
  } catch {
    previewPwa = false;
  }
  const hasHtmlStandaloneClass =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('pwa-standalone');
  return (
    isStandaloneDisplayMode({
      matchMediaStandalone,
      navigatorStandalone: Boolean(nav?.standalone),
    }) ||
    previewPwa ||
    hasHtmlStandaloneClass
  );
}

/**
 * Silently registers /sw.js on top-level non-simulator sessions without ever throwing.
 */
export function registerBirthdayServiceWorker(): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  let isTopWindow = false;
  try {
    isTopWindow = window.self === window.top;
  } catch {
    isTopWindow = false;
  }

  const allowed = shouldRegisterServiceWorker({
    hasServiceWorker: 'serviceWorker' in navigator,
    isTopWindow,
    search: window.location.search,
  });
  if (!allowed) return;

  const doRegister = () => {
    try {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Silent fallback on restricted in-app WebViews or HTTP dev contexts
      });
    } catch {
      // Silent fallback
    }
  };

  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}

/**
 * Captures Chrome/HyperOS `beforeinstallprompt` cleanly for the non-intrusive Stage 4 footer pill.
 */
export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectCurrentStandalone());
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstalling(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt || installing) return 'unavailable';
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return choice.outcome;
    } catch {
      return 'dismissed';
    } finally {
      setInstalling(false);
    }
  }, [deferredPrompt, installing]);

  const canInstall = shouldShowPwaInstallPill({
    hasDeferredPrompt: Boolean(deferredPrompt),
    isStandalone: detectCurrentStandalone(),
    isInstalled,
  });

  return {
    canInstall,
    isInstalled,
    installing,
    promptInstall,
  };
}
