import { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { isPadSimulatorActive } from './utils/padSimulator';
import { initProactiveOfflineEngine } from './utils/offlinePrecache';
import { registerBirthdayServiceWorker } from './utils/pwaInstall';
import { initRedmiPadProfile } from './utils/redmiPadProfile';

function detectPadSimulatorMode(): boolean {
  if (typeof window === 'undefined') return false;
  let isTopWindow = false;
  try {
    isTopWindow = window.self === window.top;
  } catch {
    isTopWindow = false;
  }
  return isPadSimulatorActive(window.location.search, isTopWindow);
}

const isSimulatorSession = detectPadSimulatorMode();

if (!isSimulatorSession) {
  initRedmiPadProfile();
  registerBirthdayServiceWorker();
  initProactiveOfflineEngine();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
  let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.rel = 'canonical';
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.href = canonicalUrl;

  let ogUrlMeta = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
  if (!ogUrlMeta) {
    ogUrlMeta = document.createElement('meta');
    ogUrlMeta.setAttribute('property', 'og:url');
    document.head.appendChild(ogUrlMeta);
  }
  ogUrlMeta.content = canonicalUrl;
}

const rootEl = document.getElementById('root')!;

if (isSimulatorSession) {
  const RedmiPadSimulator = lazy(() => import('./components/RedmiPadSimulator'));
  createRoot(rootEl).render(
    <Suspense fallback={<div className="h-[100dvh] w-screen bg-[#0D0A10]" />}>
      <RedmiPadSimulator />
    </Suspense>,
  );
} else {
  createRoot(rootEl).render(<App />);
}
