import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ConfettiCanvas, type ConfettiCanvasHandle } from './components/ConfettiCanvas';
import { SparkleStarSvg } from './components/DoodleSvgs';
import { FloatingConfettiButton } from './components/FloatingConfettiButton';
import { HeroSection } from './components/HeroSection';
import { MidnightLockOverlay } from './components/MidnightLockOverlay';
import { OfflineStatusPill } from './components/OfflineStatusPill';
import { PolaroidWallSection } from './components/PolaroidWallSection';
import { PreMidnightShow } from './components/PreMidnightShow';
import { ScrapbookTransition } from './components/ScrapbookTransition';
import { parsePreviewFinaleParam, type PreMidnightStartSec } from './utils/preMidnightShow';
import { parsePreviewScrapbookParam } from './utils/scrapbookTimeline';
import { SparkleRainCanvas } from './components/SparkleRainCanvas';
import {
  TheatreIntroOverlay,
  type TheatreIntroOverlayHandle,
} from './components/TheatreIntroOverlay';
import { TopBar } from './components/TopBar';
import { ANAMIKA } from './data/celebrationData';
import { initAnalytics, trackEvent } from './utils/analytics';
import { isInsightsQuery } from './utils/analyticsCore';
import { haptics } from './utils/haptics';
import type { OneTimeSummaryGiftData } from './utils/infinityVault';
import { shouldShowMidnightLock } from './utils/midnightLock';
import {
  BGM_MODE_META,
  DEFAULT_BGM_MODE,
  SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS,
  SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS,
  bgMusicPlayer,
  type BgmPlaybackMode,
} from './utils/musicSynth';
import {
  MAIN_PREMOUNT_BREATHER_MS,
  STAGE3_TO_MAIN_TIMING,
  getDefaultPreloadImageUrls,
  preloadMainPageDuringStory,
  startBackgroundWarmup,
  startIntroPlaybackPreload,
} from './utils/preloader';
import {
  BACKGROUND_SECTION_LOADERS,
  TIER1_MAIN_LOADERS,
  TIER2_MAIN_LOADERS,
  WAVE3_MAIN_PAGE_LOADERS,
  loadAdoptionCertificateSection,
  loadBackstorySection,
  loadBauniMeterSection,
  loadBirthdaySummaryCard,
  loadCalendarAndCounterSection,
  loadCaseFileSection,
  loadBaadMeRevealSection,
  loadChickenFarmSection,
  loadClosingSignOffFooter,
  loadDeveloperReviewSection,
  loadDeveloperVoiceNoteSection,
  loadInfinityVaultSection,
  loadInteractiveTogglesSection,
  loadKeepsakePreviewModal,
  loadLifeStatsSection,
  loadMakeAWishCake,
  loadModinoPet,
  loadOwnerAnalyticsDashboard,
  loadPhotoJigsawSection,
  loadRunawayAgreementSection,
  loadScratchCouponsSection,
  loadSpinWheelSection,
  loadStarterPackGrid,
  loadSurpriseGiftSection,
  loadTapliArenaSection,
  loadTimeCapsuleSection,
} from './utils/sectionLoaders';
import {
  pauseHeavyOfflinePrecache,
  resumeHeavyOfflinePrecache,
  setPwaUpdateBusy,
} from './utils/offlinePrecache';
import { usePWAInstall } from './utils/pwaInstall';
import {
  StageBridgeTransition,
  type StageBridgeMode,
  type StageBridgePhase,
} from './components/StageBridgeTransition';
import { emitModinoEvent } from './utils/modinoBus';
import { playUiSfx } from './utils/uiSoundEngine';
import { soundEngine } from './utils/soundEngine';
import {
  BG_MUSIC_AUTOPLAY_FADE_MS,
  STAGE3_AUDIO_INTERRUPT_FADE_MS,
} from './utils/theatrePhysics';
import { unlockKissAudioContext } from './components/originStory/kissAudioSingleton';

// Code-split below-the-fold sections & owner-only dashboard into independent lazy chunks
const InteractiveTogglesSection = lazy(() =>
  loadInteractiveTogglesSection().then((m) => ({ default: m.InteractiveTogglesSection })),
);
const CalendarAndCounterSection = lazy(() =>
  loadCalendarAndCounterSection().then((m) => ({ default: m.CalendarAndCounterSection })),
);
const LifeStatsSection = lazy(() =>
  loadLifeStatsSection().then((m) => ({ default: m.LifeStatsSection })),
);
const BackstorySection = lazy(() =>
  loadBackstorySection().then((m) => ({ default: m.BackstorySection })),
);
const StarterPackGrid = lazy(() =>
  loadStarterPackGrid().then((m) => ({ default: m.StarterPackGrid })),
);
const PhotoJigsawSection = lazy(() =>
  loadPhotoJigsawSection().then((m) => ({ default: m.PhotoJigsawSection })),
);
const RunawayAgreementSection = lazy(() =>
  loadRunawayAgreementSection().then((m) => ({ default: m.RunawayAgreementSection })),
);
const BauniMeterSection = lazy(() =>
  loadBauniMeterSection().then((m) => ({ default: m.BauniMeterSection })),
);
const AdoptionCertificateSection = lazy(() =>
  loadAdoptionCertificateSection().then((m) => ({ default: m.AdoptionCertificateSection })),
);
const CaseFileSection = lazy(() =>
  loadCaseFileSection().then((m) => ({ default: m.CaseFileSection })),
);
const BaadMeRevealSection = lazy(() =>
  loadBaadMeRevealSection().then((m) => ({ default: m.BaadMeRevealSection })),
);
const ScratchCouponsSection = lazy(() =>
  loadScratchCouponsSection().then((m) => ({ default: m.ScratchCouponsSection })),
);
const InfinityVaultSection = lazy(() =>
  loadInfinityVaultSection().then((m) => ({ default: m.InfinityVaultSection })),
);
const SpinWheelSection = lazy(() =>
  loadSpinWheelSection().then((m) => ({ default: m.SpinWheelSection })),
);
const SurpriseGiftSection = lazy(() =>
  loadSurpriseGiftSection().then((m) => ({ default: m.SurpriseGiftSection })),
);
const MakeAWishCake = lazy(() =>
  loadMakeAWishCake().then((m) => ({ default: m.MakeAWishCake })),
);
const BirthdaySummaryCard = lazy(() =>
  loadBirthdaySummaryCard().then((m) => ({ default: m.BirthdaySummaryCard })),
);
const TapliArenaSection = lazy(() =>
  loadTapliArenaSection().then((m) => ({ default: m.TapliArenaSection })),
);
const ChickenFarmSection = lazy(() =>
  loadChickenFarmSection().then((m) => ({ default: m.ChickenFarmSection })),
);
const TimeCapsuleSection = lazy(() =>
  loadTimeCapsuleSection().then((m) => ({ default: m.TimeCapsuleSection })),
);
const DeveloperReviewSection = lazy(() =>
  loadDeveloperReviewSection().then((m) => ({ default: m.DeveloperReviewSection })),
);
const DeveloperVoiceNoteSection = lazy(() =>
  loadDeveloperVoiceNoteSection().then((m) => ({ default: m.DeveloperVoiceNoteSection })),
);
const ClosingSignOffFooter = lazy(() =>
  loadClosingSignOffFooter().then((m) => ({ default: m.ClosingSignOffFooter })),
);
const OwnerAnalyticsDashboard = lazy(() =>
  loadOwnerAnalyticsDashboard().then((m) => ({ default: m.OwnerAnalyticsDashboard })),
);
const KeepsakePreviewModal = lazy(() =>
  loadKeepsakePreviewModal().then((m) => ({ default: m.KeepsakePreviewModal })),
);
const ModinoPet = lazy(() =>
  loadModinoPet().then((m) => ({ default: m.ModinoPet })),
);
const loadOriginStoryPlay = () => import('./components/originStory/OriginStoryPlay');
const OriginStoryPlay = lazy(loadOriginStoryPlay);

type ExperienceStage = 'intro' | 'origin_story' | 'scrapbook' | 'main';

function SectionPlaceholder({ id, minHeight }: { id?: string; minHeight: number }) {
  return (
    <div
      id={id}
      aria-hidden="true"
      className="w-full bg-[#FFF8FB]"
      style={{ minHeight: `${minHeight}px` }}
    />
  );
}

function shouldSkipIntroFromQuery(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function BirthdayWebsiteShell({
  initialPreviewScrapbook = false,
}: {
  initialPreviewScrapbook?: boolean;
}) {
  const confettiRef = useRef<ConfettiCanvasHandle | null>(null);
  const theatreOverlayRef = useRef<TheatreIntroOverlayHandle | null>(null);
  const cancelWarmupRef = useRef<(() => void) | null>(null);

  const initialBypassIntro = shouldSkipIntroFromQuery();
  const startInScrapbook = initialPreviewScrapbook && !initialBypassIntro;
  const initialStage: ExperienceStage = startInScrapbook
    ? 'scrapbook'
    : initialBypassIntro
      ? 'main'
      : 'intro';
  const [stage, setStage] = useState<ExperienceStage>(initialStage);
  const stageRef = useRef<ExperienceStage>(initialStage);
  const [showIntro, setShowIntro] = useState<boolean>(() => !initialBypassIntro && !startInScrapbook);
  const [showOriginStory, setShowOriginStory] = useState<boolean>(false);
  const [showScrapbook, setShowScrapbook] = useState<boolean>(() => startInScrapbook);
  const [introRunId, setIntroRunId] = useState(0);
  const [originStoryRunId, setOriginStoryRunId] = useState(0);
  const [scrapbookRunId, setScrapbookRunId] = useState(0);
  const [siteRevealed, setSiteRevealed] = useState<boolean>(() => initialBypassIntro);
  const [visualExitDone, setVisualExitDone] = useState<boolean>(() => initialBypassIntro);
  const [curtainCompletedAtMs, setCurtainCompletedAtMs] = useState<number | null>(() =>
    initialBypassIntro ? Date.now() : null,
  );
  const [hasReachedMainStage, setHasReachedMainStage] = useState<boolean>(
    () => initialBypassIntro,
  );
  const [shouldPreMountMain, setShouldPreMountMain] = useState<boolean>(
    () => initialBypassIntro || startInScrapbook,
  );
  const [bridgeTransition, setBridgeTransition] = useState<{
    mode: StageBridgeMode;
    phase: StageBridgePhase;
  } | null>(null);
  const enteredOriginForRunRef = useRef(false);
  const originExitHandledRef = useRef(false);
  const scrapbookExitHandledRef = useRef(false);
  const scrapbookModeRef = useRef<'pipeline' | 'replay'>('pipeline');
  const [isScrapbookReplay, setIsScrapbookReplay] = useState(false);
  const savedScrapbookScrollYRef = useRef(0);
  const savedScrapbookBgmModeRef = useRef<BgmPlaybackMode>(DEFAULT_BGM_MODE);
  const wasMusicPlayingBeforeScrapbookReplayRef = useRef(false);
  const originStoryModeRef = useRef<'pipeline' | 'replay'>('pipeline');
  const wasMusicPlayingBeforeReplayRef = useRef(false);
  const savedReplayScrollYRef = useRef(0);
  const pendingReplayRestoreScrollRef = useRef<number | null>(null);
  const originReturnTimerRef = useRef<number | null>(null);
  const bridgeTimersRef = useRef<number[]>([]);

  const [showMusicHint, setShowMusicHint] = useState(false);
  const [isPhotoLightboxOpen, setIsPhotoLightboxOpen] = useState(false);
  const [isCaseFileLightboxOpen, setIsCaseFileLightboxOpen] = useState(false);
  const [isBaadMeLightboxOpen, setIsBaadMeLightboxOpen] = useState(false);
  const [isKeepsakeModalOpen, setIsKeepsakeModalOpen] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [bgmMode, setBgmMode] = useState<BgmPlaybackMode>(DEFAULT_BGM_MODE);
  const [sfxEnabled, setSfxEnabled] = useState(() => soundEngine.isEnabled());
  const [isBirthdayTruce, setIsBirthdayTruce] = useState(false);
  const [friendOverride, setFriendOverride] = useState(true);
  const [isSparkleRainOn, setIsSparkleRainOn] = useState(true);
  // Session-only one-time footer summary card state (strictly false on every page load)
  const [showOneTimeSummary, setShowOneTimeSummary] = useState(false);
  const [summaryGiftData, setSummaryGiftData] = useState<OneTimeSummaryGiftData | null>(null);
  const { canInstall: canInstallPwa, installing: installingPwa, promptInstall: promptPwaInstall } =
    usePWAInstall();

  const clearBridgeTimers = useCallback(() => {
    bridgeTimersRef.current.forEach((id) => window.clearTimeout(id));
    bridgeTimersRef.current = [];
  }, []);

  const scheduleBridgeTimer = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      bridgeTimersRef.current = bridgeTimersRef.current.filter((item) => item !== id);
      fn();
    }, delayMs);
    bridgeTimersRef.current.push(id);
    return id;
  }, []);

  const triggerBackgroundWarmup = useCallback(() => {
    if (cancelWarmupRef.current) return;
    cancelWarmupRef.current = startBackgroundWarmup({
      imageUrls: getDefaultPreloadImageUrls(import.meta.env.BASE_URL),
      chunkLoaders: BACKGROUND_SECTION_LOADERS,
      onUpgradeAudioPreload: () => {
        bgMusicPlayer.upgradePreloadToAuto();
      },
    });
  }, []);

  useEffect(() => {
    bgMusicPlayer.warmUp();
    const unsubMusic = bgMusicPlayer.subscribe((snap) => {
      setIsPlaying(snap.isPlaying);
      setShowMusicHint(snap.showMusicHint);
      setBgmMode(snap.bgmMode);
    });
    const unsubscribeSfx = soundEngine.subscribe(setSfxEnabled);
    return () => {
      unsubMusic();
      unsubscribeSfx();
      cancelWarmupRef.current?.();
      cancelWarmupRef.current = null;
      clearBridgeTimers();
      if (originReturnTimerRef.current !== null) {
        window.clearTimeout(originReturnTimerRef.current);
        originReturnTimerRef.current = null;
      }
    };
  }, [clearBridgeTimers]);

  // Stage 2 preload is intentionally NOT fired at 0ms here so the Intro Video gets 100% of
  // startup bandwidth. Instead, `handleVideoSmoothPlayback` fires `startIntroPlaybackPreload()`
  // right after `<video>` confirms `playing` + 350ms breather (with a 1200ms safety fallback).

  // Stage 3 -> Stage 4 true silent background loading + pre-painting while Origin Story is ongoing:
  // 1. Trigger staggered Tier 1 (350ms) & Tier 2 (180ms idle slices) preload immediately on Stage 3 mount
  // 2. Begin pre-mounting & pre-painting the Main Page behind Stage 3 after a 450ms Scene 1 breather
  useEffect(() => {
    if (!showOriginStory) return;

    const cancelStoryPreload = preloadMainPageDuringStory({
      imageUrls: getDefaultPreloadImageUrls(import.meta.env.BASE_URL),
      tier1ChunkLoaders: TIER1_MAIN_LOADERS,
      tier2ChunkLoaders: TIER2_MAIN_LOADERS,
      onUpgradeAudioPreload: () => {
        bgMusicPlayer.upgradePreloadToAuto();
      },
    });

    const preMountTimer = window.setTimeout(() => {
      setShouldPreMountMain(true);
    }, MAIN_PREMOUNT_BREATHER_MS);

    return () => {
      window.clearTimeout(preMountTimer);
      // Only cancel if still unmounted before reaching Stage 4; keeping preload running across transition is safe
      if (stageRef.current === 'intro') {
        cancelStoryPreload();
      }
    };
  }, [showOriginStory]);

  // Authoritative scroll lock across Stages 2, 3 & silk curtain bridge:
  // Locks both <html> and <body> via .stage-scroll-locked (!important) so swiping/scrolling
  // on Stage 3 can never scroll the document or reveal the pre-painted Main Page behind it.
  // Immediately unlocks & resets scrollY = 0 on Stage 4 interactive entry so Backstory sticky stays unbroken.
  const isIntroVisualActiveForLock = showIntro && stage === 'intro';
  const isMainStageInteractive =
    stage === 'main' &&
    siteRevealed &&
    !isIntroVisualActiveForLock &&
    !showOriginStory &&
    !showScrapbook;
  const isStageScrollLocked = !isMainStageInteractive || bridgeTransition !== null;

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    if (isStageScrollLocked) {
      html.classList.add('stage-scroll-locked');
      body.classList.add('stage-scroll-locked');
      return;
    }

    html.classList.remove('stage-scroll-locked');
    body.classList.remove('stage-scroll-locked');
    html.style.overflow = '';
    body.style.overflow = '';

    try {
      if (pendingReplayRestoreScrollRef.current !== null) {
        const targetY = pendingReplayRestoreScrollRef.current;
        pendingReplayRestoreScrollRef.current = null;
        window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
        window.requestAnimationFrame(() => {
          try {
            window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
          } catch {
            // silent
          }
        });
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    } catch {
      // silent
    }
  }, [isStageScrollLocked]);

  useEffect(() => {
    return () => {
      document.documentElement.classList.remove('stage-scroll-locked');
      document.body.classList.remove('stage-scroll-locked');
    };
  }, []);

  // If the intro is bypassed (?autostart=1) or skipped before smooth playback fired,
  // kick off the staggered background warmup after a 300ms breathing gap.
  useEffect(() => {
    if (!siteRevealed) return;
    setShouldPreMountMain(true);
    const timer = window.setTimeout(() => {
      triggerBackgroundWarmup();
    }, 300);
    return () => {
      window.clearTimeout(timer);
    };
  }, [siteRevealed, triggerBackgroundWarmup]);

  // Pause heavy SW media precaching during Stage 2 video startup so 100% bandwidth serves video first;
  // resumes automatically once smooth playback confirms or Stage 2 ends.
  useEffect(() => {
    const isIntroBusy = showIntro && stage === 'intro';
    setPwaUpdateBusy('stage2_intro_video', isIntroBusy);
    setPwaUpdateBusy('stage3_origin_story', stage === 'origin_story' || stage === 'scrapbook');

    if (isIntroBusy) {
      pauseHeavyOfflinePrecache();
      return () => {
        setPwaUpdateBusy('stage2_intro_video', false);
        resumeHeavyOfflinePrecache();
      };
    }
    resumeHeavyOfflinePrecache();
    return () => {
      setPwaUpdateBusy('stage2_intro_video', false);
      setPwaUpdateBusy('stage3_origin_story', false);
    };
  }, [showIntro, stage]);

  const handleVideoSmoothPlayback = useCallback(() => {
    resumeHeavyOfflinePrecache();
    startIntroPlaybackPreload({
      loadOriginStoryChunk: loadOriginStoryPlay,
      imageUrls: getDefaultPreloadImageUrls(import.meta.env.BASE_URL),
      wave3ChunkLoaders: WAVE3_MAIN_PAGE_LOADERS,
      onUpgradeAudioPreload: () => {
        bgMusicPlayer.upgradePreloadToAuto();
      },
    });
  }, []);

  // Idempotent safety backup at currentTime > 1.0s (no-op if smooth playback already kicked off Waves 1-3)
  const handleVideoPastOneSecond = useCallback(() => {
    handleVideoSmoothPlayback();
  }, [handleVideoSmoothPlayback]);

  const handleToggleSfx = useCallback(() => {
    haptics.tap();
    soundEngine.toggle();
    emitModinoEvent('interaction_hype', { source: 'sfx-toggle' });
  }, []);

  const handleToggleMusic = useCallback(() => {
    haptics.tap();
    soundEngine.playBubbleClick(isPlaying ? 0.92 : 1.08);
    emitModinoEvent(isPlaying ? 'interaction_hype' : 'cute', { source: 'music-toggle' });
    trackEvent('music_toggled', isPlaying ? 'Pause Music Button' : 'Play Music Button', {
      action: isPlaying ? 'pause' : 'play',
    });
    if (isPlaying) {
      // Fade smoothly to 0 over 0.45s, pause, and set userPaused = true
      bgMusicPlayer.pauseManual();
    } else {
      // If user taps Play Music early while hidden intro video audio is still fading (15.6s-21.0s),
      // immediately ramp hidden intro video down to 0 over 0.4s and unmount cleanly
      theatreOverlayRef.current?.fadeOutForMusicTakeover();
      void bgMusicPlayer.playManual();
    }
  }, [isPlaying]);

  const handleToggleBgmMode = useCallback(() => {
    haptics.tap();
    const nextMode = bgMusicPlayer.toggleBgmMode();
    const meta = BGM_MODE_META[nextMode];
    const pitch =
      nextMode === 'classic'
        ? 0.96
        : nextMode === 'be_my_baby'
          ? 1.04
          : nextMode === 'mix1'
            ? 1.1
            : 1.16;
    soundEngine.playBubbleClick(pitch);
    emitModinoEvent(meta.isRemix || nextMode === 'be_my_baby' ? 'cute' : 'interaction_hype', {
      source: 'bgm-mode-toggle',
    });
    trackEvent('bgm_mode_toggled', `${meta.label} Mode`, {
      mode: nextMode,
    });
  }, []);

  const handleBurstConfetti = useCallback((originX?: number, originY?: number) => {
    confettiRef.current?.pop(originX, originY, 56);
  }, []);

  const handleCelebrationBurst = useCallback(() => {
    confettiRef.current?.fireCannons();
  }, []);

  const handleHeroPopConfetti = useCallback((originX?: number, originY?: number) => {
    confettiRef.current?.popWithCannons(originX, originY);
  }, []);

  const handleFirstVaultClaimUnlock = useCallback((summary: OneTimeSummaryGiftData) => {
    setSummaryGiftData(summary);
    setShowOneTimeSummary(true);
  }, []);

  const handleVaultReset = useCallback(() => {
    setShowOneTimeSummary(false);
    setSummaryGiftData(null);
  }, []);

  const handleVaultCodeUpdated = useCallback((newCode: string) => {
    setSummaryGiftData((prev) => (prev ? { ...prev, code: newCode } : prev));
  }, []);

  const handleHeaderEasterEgg = useCallback((originX: number, originY: number) => {
    confettiRef.current?.pop(originX, originY, 34);
    emitModinoEvent('friends_and_banter', { force: true, source: 'header-easter-egg' });
  }, []);

  const handleOpenKeepsakeModal = useCallback(() => {
    playUiSfx('tap');
    emitModinoEvent('cute', { force: true, source: 'keepsake-modal' });
    setIsKeepsakeModalOpen(true);
  }, []);

  const handleCloseKeepsakeModal = useCallback(() => {
    setIsKeepsakeModalOpen(false);
  }, []);

  // Entering Stage 3 (Origin Story Play) the moment Intro Video begins collapsing its curtain:
  // Mount OriginStoryPlay (z-9500) right behind the collapsing curtain (z-9999) for zero flash,
  // keep Milky strictly paused (volume = 0), and let 100% of any leftover unmuted Stage 2 intro
  // video audio fade progressively to 0 right until the video's natural end.
  const handleBeginMainReveal = useCallback(
    (opts: { audioUnlocked: boolean; willContinueVideoAudio: boolean }) => {
      bgMusicPlayer.resetForReplayIntro(80);
      if (opts.willContinueVideoAudio) {
        theatreOverlayRef.current?.startStage3TrailingAudioFade();
      } else {
        theatreOverlayRef.current?.interruptTrailingAudio(STAGE3_AUDIO_INTERRUPT_FADE_MS);
      }
      if (enteredOriginForRunRef.current) return;
      enteredOriginForRunRef.current = true;
      originStoryModeRef.current = 'pipeline';
      originExitHandledRef.current = false;
      stageRef.current = 'origin_story';
      setStage('origin_story');
      setOriginStoryRunId((n) => n + 1);
      setShowOriginStory(true);
      try {
        trackEvent('origin_story_started', 'Origin Story Play');
      } catch {
        // silent analytics fallback
      }
    },
    [],
  );

  // Only fire reveal cannons when Stage 4 is active (Stage 3 owns the screen during intro exit)
  const handleFireRevealConfetti = useCallback(() => {
    if (stageRef.current === 'main') {
      confettiRef.current?.fireCannons();
    }
  }, []);

  // Visual curtains have collapsed — do NOT kill or unmount TheatreIntroOverlay here if its
  // Stage 3 full-tail trailing audio fade is running; onFinishUnmount will unmount it cleanly
  // as soon as the video reaches its natural end or an interrupt fires.
  const handleVisualExitDone = useCallback(() => {
    if (!enteredOriginForRunRef.current) {
      enteredOriginForRunRef.current = true;
      originStoryModeRef.current = 'pipeline';
      originExitHandledRef.current = false;
      stageRef.current = 'origin_story';
      setStage('origin_story');
      setOriginStoryRunId((n) => n + 1);
      setShowOriginStory(true);
      try {
        trackEvent('origin_story_started', 'Origin Story Play');
      } catch {
        // silent analytics fallback
      }
    }
  }, []);

  // Guarded so Milky - Just The Way You Are NEVER starts during Stage 2 or Stage 3
  const handleIntroAudioFinished = useCallback((fadeMs = BG_MUSIC_AUTOPLAY_FADE_MS) => {
    if (stageRef.current !== 'main') return;
    void bgMusicPlayer.autoplayAfterIntro(fadeMs).then((started) => {
      if (started) {
        trackEvent('music_autoplay_started', 'Background Music Autoplay');
      }
    });
  }, []);

  const handleFinishIntroUnmount = useCallback(() => {
    setShowIntro(false);
  }, []);

  const handleInterruptIntroAudio = useCallback(() => {
    theatreOverlayRef.current?.interruptTrailingAudio(STAGE3_AUDIO_INTERRUPT_FADE_MS);
  }, []);

  const finishOriginStory = useCallback(
    (outcome: { kind: 'completed' } | { kind: 'skipped'; skippedAtMs: number }) => {
      if (originExitHandledRef.current) return;
      originExitHandledRef.current = true;
      clearBridgeTimers();

      // Immediately fast-fade (180ms) & stop any lingering Stage 2 intro audio before Stage 4 / Milky opens
      theatreOverlayRef.current?.interruptTrailingAudio(STAGE3_AUDIO_INTERRUPT_FADE_MS);

      const mode = originStoryModeRef.current;

      try {
        if (outcome.kind === 'completed') {
          trackEvent('origin_story_completed', 'Origin Story Play', { durationMs: 36500 });
        } else {
          trackEvent('origin_story_skipped', 'Origin Story Play', {
            skippedAtMs: Math.round(outcome.skippedAtMs),
          });
        }
      } catch {
        // silent analytics fallback
      }

      // Replay Origin Story return: snappy 350ms smooth warm crossfade back to saved scroll position
      // without re-running initial welcome confetti or Modino's first-time greeting.
      if (mode === 'replay') {
        setBridgeTransition({ mode: 'replay', phase: 'gather' });

        scheduleBridgeTimer(() => {
          stageRef.current = 'main';
          setShowOriginStory(false);
          setStage('main');
          setSiteRevealed(true);
          setVisualExitDone(true);
          setHasReachedMainStage(true);
          setBridgeTransition({ mode: 'replay', phase: 'parting' });

          try {
            window.scrollTo({ top: savedReplayScrollYRef.current, behavior: 'instant' });
          } catch {
            // silent
          }

          if (wasMusicPlayingBeforeReplayRef.current) {
            wasMusicPlayingBeforeReplayRef.current = false;
            try {
              void bgMusicPlayer.playManual(600);
            } catch {
              // silent
            }
          }
        }, STAGE3_TO_MAIN_TIMING.replayCrossfadeSwapMs);

        scheduleBridgeTimer(() => {
          pendingReplayRestoreScrollRef.current = savedReplayScrollYRef.current;
          setBridgeTransition(null);
          setCurtainCompletedAtMs((prev) => prev ?? Date.now());
        }, STAGE3_TO_MAIN_TIMING.replayCrossfadeTotalMs);
        return;
      }

      // Pipeline Mode (Initial Watch): Stage 3 -> Stage 3.5 (34.0s Interactive Scrapbook Finale) -> Stage 4
      setShouldPreMountMain(true);
      scrapbookModeRef.current = 'pipeline';
      setIsScrapbookReplay(false);
      scrapbookExitHandledRef.current = false;
      stageRef.current = 'scrapbook';
      setShowOriginStory(false);
      setStage('scrapbook');
      setCurtainCompletedAtMs(null);
      setScrapbookRunId((n) => n + 1);
      setShowScrapbook(true);
      try {
        trackEvent('scrapbook_started', 'Stage 3.5 Scrapbook Finale');
      } catch {
        // silent analytics fallback
      }
    },
    [clearBridgeTimers, scheduleBridgeTimer],
  );

  const finishScrapbook = useCallback(
    (outcome: { kind: 'completed' } | { kind: 'skipped'; skippedAtMs: number }) => {
      if (scrapbookExitHandledRef.current) return;
      scrapbookExitHandledRef.current = true;
      clearBridgeTimers();

      const mode = scrapbookModeRef.current;
      scrapbookModeRef.current = 'pipeline';
      setIsScrapbookReplay(false);

      // Replay Scrapbook return: restore exact Stage 4 scroll position, active BGM mode (~2.0s crossfade),
      // and Modino without losing any puzzle, vault, or coupon progress.
      if (mode === 'replay') {
        try {
          if (outcome.kind === 'completed') {
            trackEvent('scrapbook_completed', 'Stage 4 Scrapbook Replay', {
              durationMs: 34000,
              replay: true,
            });
          } else {
            trackEvent('scrapbook_skipped', 'Stage 4 Scrapbook Replay', {
              skippedAtMs: Math.round(outcome.skippedAtMs),
              replay: true,
            });
          }
        } catch {
          // silent analytics fallback
        }

        const restoreMode = savedScrapbookBgmModeRef.current;
        const shouldResumeMusic = wasMusicPlayingBeforeScrapbookReplayRef.current;
        wasMusicPlayingBeforeScrapbookReplayRef.current = false;

        if (shouldResumeMusic) {
          try {
            void bgMusicPlayer.handoffScrapbookToStage4(2000).then(() => {
              if (restoreMode !== DEFAULT_BGM_MODE) {
                bgMusicPlayer.setBgmMode(restoreMode);
              }
            });
          } catch {
            // silent fallback
          }
        } else {
          try {
            bgMusicPlayer.stopScrapbookSoundtrack();
          } catch {
            // silent fallback
          }
        }

        const targetScrollY = savedScrapbookScrollYRef.current;
        pendingReplayRestoreScrollRef.current = targetScrollY;
        stageRef.current = 'main';
        setShowScrapbook(false);
        setStage('main');
        setSiteRevealed(true);
        setVisualExitDone(true);
        setHasReachedMainStage(true);
        setBridgeTransition(null);

        window.requestAnimationFrame(() => {
          try {
            window.scrollTo({ top: targetScrollY, left: 0, behavior: 'instant' });
          } catch {
            // silent
          }
        });
        return;
      }

      // Defensive audio stop for any trailing intro video
      theatreOverlayRef.current?.interruptTrailingAudio(STAGE3_AUDIO_INTERRUPT_FADE_MS);

      try {
        soundEngine.unlock();
      } catch {
        // silent unlock fallback
      }
      try {
        haptics.celebrate();
      } catch {
        // silent haptic fallback
      }

      try {
        if (outcome.kind === 'completed') {
          trackEvent('scrapbook_completed', 'Stage 3.5 Scrapbook Finale', { durationMs: 34000 });
        } else {
          trackEvent('scrapbook_skipped', 'Stage 3.5 Scrapbook Finale', {
            skippedAtMs: Math.round(outcome.skippedAtMs),
          });
        }
      } catch {
        // silent analytics fallback
      }

      // Seamless zero-gap DJ crossfade from Stage 3.5 Be My Baby (~1:41) into Stage 4 Classic Milky
      const handoffFadeMs =
        outcome.kind === 'skipped'
          ? SCRAPBOOK_SKIP_HANDOFF_CROSSFADE_MS
          : SCRAPBOOK_NATURAL_HANDOFF_CROSSFADE_MS;
      try {
        void bgMusicPlayer.handoffScrapbookToStage4(handoffFadeMs).then((started) => {
          if (started) {
            try {
              trackEvent('music_autoplay_started', 'Background Music Autoplay');
            } catch {
              // silent
            }
          }
        });
      } catch {
        // autoplay safety fallback
      }

      setShouldPreMountMain(true);
      stageRef.current = 'main';
      setShowScrapbook(false);
      setStage('main');
      setSiteRevealed(true);
      setVisualExitDone(true);
      setHasReachedMainStage(true);
      setBridgeTransition(null);
      setCurtainCompletedAtMs(Date.now());

      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      } catch {
        // silent
      }

      // Welcome confetti cannons right as Stage 4 opens
      scheduleBridgeTimer(() => {
        confettiRef.current?.fireCannons();
      }, 180);
    },
    [clearBridgeTimers, scheduleBridgeTimer],
  );

  const handleScrapbookComplete = useCallback(() => {
    finishScrapbook({ kind: 'completed' });
  }, [finishScrapbook]);

  const handleScrapbookSkip = useCallback(
    (skippedAtMs: number) => {
      finishScrapbook({ kind: 'skipped', skippedAtMs });
    },
    [finishScrapbook],
  );

  const handleReplayScrapbook = useCallback(() => {
    haptics.tap();
    soundEngine.playBubbleClick(1.06);
    try {
      trackEvent('scrapbook_started', 'Stage 4 Scrapbook Replay', { replay: true });
    } catch {
      // silent
    }
    try {
      savedScrapbookScrollYRef.current = window.scrollY || 0;
    } catch {
      savedScrapbookScrollYRef.current = 0;
    }

    const snap = bgMusicPlayer.getSnapshot();
    savedScrapbookBgmModeRef.current = bgMusicPlayer.getBgmMode();
    wasMusicPlayingBeforeScrapbookReplayRef.current = Boolean(snap.isPlaying);

    scrapbookModeRef.current = 'replay';
    setIsScrapbookReplay(true);
    scrapbookExitHandledRef.current = false;
    setScrapbookRunId((n) => n + 1);
    setShowScrapbook(true);
  }, []);

  const handleOriginStoryComplete = useCallback(() => {
    finishOriginStory({ kind: 'completed' });
  }, [finishOriginStory]);

  const handleOriginStorySkip = useCallback(
    (skippedAtMs: number) => {
      finishOriginStory({ kind: 'skipped', skippedAtMs });
    },
    [finishOriginStory],
  );

  const handleReplayOriginStory = useCallback(() => {
    try {
      haptics.tap();
    } catch {
      // silent
    }
    unlockKissAudioContext();
    try {
      trackEvent('origin_story_replayed', 'Origin Story Play');
    } catch {
      // silent
    }

    // Never allow any trailing Stage 2 intro audio during a later Replay Origin Story
    theatreOverlayRef.current?.interruptTrailingAudio(STAGE3_AUDIO_INTERRUPT_FADE_MS);

    try {
      savedReplayScrollYRef.current = window.scrollY || 0;
    } catch {
      savedReplayScrollYRef.current = 0;
    }

    const snap = bgMusicPlayer.getSnapshot();
    wasMusicPlayingBeforeReplayRef.current = Boolean(snap.isPlaying);
    if (snap.isPlaying) {
      bgMusicPlayer.pauseManual(250);
    }

    originStoryModeRef.current = 'replay';
    originExitHandledRef.current = false;
    stageRef.current = 'origin_story';
    setStage('origin_story');
    setOriginStoryRunId((n) => n + 1);
    setShowOriginStory(true);
  }, []);

  const handleReplayIntro = useCallback(() => {
    haptics.tap();
    soundEngine.playBubbleClick(1.06);
    trackEvent('intro_replayed', 'Replay Intro Button');
    clearBridgeTimers();
    setBridgeTransition(null);
    // Smoothly fade local MP3 down to 0 (0.4s), pause, reset currentTime = 0 & button state
    bgMusicPlayer.resetForReplayIntro();
    window.scrollTo({ top: 0, behavior: 'instant' });
    enteredOriginForRunRef.current = false;
    originExitHandledRef.current = false;
    scrapbookExitHandledRef.current = false;
    stageRef.current = 'intro';
    setStage('intro');
    setShowOriginStory(false);
    setShowScrapbook(false);
    setSiteRevealed(false);
    setVisualExitDone(false);
    setCurtainCompletedAtMs(null);
    setIntroRunId((n) => n + 1);
    setShowIntro(true);
  }, [clearBridgeTimers]);

  const handleSetBirthdayTruce = useCallback(
    (next: boolean) => {
      if (isBirthdayTruce === next) return;
      haptics.modeSwitch();
      soundEngine.playModeChime(next);
      playUiSfx('toggle_click');
      emitModinoEvent('friends_and_banter', { source: 'note-deck-mode' });
      trackEvent(
        'note_mode_switched',
        next ? 'Birthday Truce Mode' : 'No Filter Mode',
        { mode: next ? 'Birthday Truce' : 'No Filter' },
      );
      // No Filter = 0.40, Birthday Truce = 0.50 (1.0s smooth GainNode transition)
      bgMusicPlayer.setVibeMode(next);
      setIsBirthdayTruce(next);
    },
    [isBirthdayTruce],
  );

  const handleToggleBirthdayTruce = useCallback(() => {
    const next = !isBirthdayTruce;
    haptics.modeSwitch();
    soundEngine.playModeChime(next);
    playUiSfx('toggle_click');
    emitModinoEvent('friends_and_banter', { source: 'truce-toggle' });
    trackEvent(
      'note_mode_switched',
      next ? 'Birthday Truce Mode' : 'No Filter Mode',
      { mode: next ? 'Birthday Truce' : 'No Filter' },
    );
    bgMusicPlayer.setVibeMode(next);
    setIsBirthdayTruce(next);
  }, [isBirthdayTruce]);

  const handleToggleSparkleRain = useCallback(() => {
    const next = !isSparkleRainOn;
    haptics.sparkleToggle();
    playUiSfx('toggle_click');
    emitModinoEvent('interaction_hype', { source: 'sparkle-toggle' });
    if (next) {
      soundEngine.playSparkleTwinkle();
    } else {
      soundEngine.playBubbleClick(0.92);
    }
    trackEvent(
      'sparkle_rain_toggled',
      next ? 'Sparkle Rain On' : 'Sparkle Rain Off',
      { enabled: next },
    );
    setIsSparkleRainOn(next);
  }, [isSparkleRainOn]);

  const handleToggleFriendOverride = useCallback(() => {
    const next = !friendOverride;
    setFriendOverride(next);
    haptics.rankSlide();
    soundEngine.playPaperSlideTick(next);
    playUiSfx('toggle_click');
    emitModinoEvent('friends_and_banter', { source: 'friend-override' });
    if (next) {
      confettiRef.current?.pop(window.innerWidth * 0.65, window.innerHeight * 0.45, 52);
    }
  }, [friendOverride]);

  // Pause background floating sparkles & 1s ticking timers while Stage 2 (Intro visual) or Stage 3 (Origin Story) owns the screen
  const isIntroVisualActive = showIntro && stage === 'intro';
  const isMainStageActive =
    stage === 'main' && siteRevealed && !isIntroVisualActive && !showOriginStory && !showScrapbook;
  const pauseBackgroundWork = !isMainStageActive;
  const suppressSparkleRain =
    pauseBackgroundWork ||
    isPhotoLightboxOpen ||
    isCaseFileLightboxOpen ||
    isBaadMeLightboxOpen ||
    isKeepsakeModalOpen;

  return (
    <div
      data-stage={stage}
      className="relative z-0 min-h-screen overflow-x-clip bg-[#FFF8FB] text-[#3A1233]"
    >
      {showIntro && (
        <TheatreIntroOverlay
          ref={theatreOverlayRef}
          key={introRunId}
          onBeginMainReveal={handleBeginMainReveal}
          onFireRevealConfetti={handleFireRevealConfetti}
          onVisualExitDone={handleVisualExitDone}
          onIntroAudioFinished={handleIntroAudioFinished}
          onFinishUnmount={handleFinishIntroUnmount}
          onVideoSmoothPlayback={handleVideoSmoothPlayback}
          onVideoPastOneSecond={handleVideoPastOneSecond}
        />
      )}

      {showOriginStory && (
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="fixed inset-0 z-[9500] bg-[#FFF8FB]"
            />
          }
        >
          <OriginStoryPlay
            key={originStoryRunId}
            onComplete={handleOriginStoryComplete}
            onSkip={handleOriginStorySkip}
            onInterruptIntroAudio={handleInterruptIntroAudio}
          />
        </Suspense>
      )}

      {showScrapbook && (
        <ScrapbookTransition
          key={scrapbookRunId}
          isReplay={isScrapbookReplay}
          onComplete={handleScrapbookComplete}
          onSkip={handleScrapbookSkip}
        />
      )}

      {bridgeTransition && (
        <StageBridgeTransition
          mode={bridgeTransition.mode}
          phase={bridgeTransition.phase}
        />
      )}

      <SparkleRainCanvas enabled={isSparkleRainOn} suppressed={suppressSparkleRain} />
      <ConfettiCanvas ref={confettiRef} />

      {isMainStageActive && (
        <TopBar
          isPlaying={isPlaying}
          onToggleMusic={handleToggleMusic}
          bgmMode={bgmMode}
          onToggleBgmMode={handleToggleBgmMode}
          sfxEnabled={sfxEnabled}
          onToggleSfx={handleToggleSfx}
          showMusicHint={showMusicHint}
          onHeaderEasterEgg={handleHeaderEasterEgg}
        />
      )}

      {/* Pre-mounted & pre-painted main birthday website:
          - Behind Stage 2 / Stage 3 (or during curtain gather): isolated in fixed 100dvh overflow:hidden opacity:0
            so DOM & GPU-decoded images stay warm in RAM without extending document height or bleeding through.
          - During parting silk curtain: flips to opacity:1 behind z-[9600] curtain for zero-flash reveal at top:0.
          - On Stage 4 interactive entry (curtain finished): returns to normal document flow (relative, height:auto)
            with ZERO overflow:hidden / transform on ancestors so BackstorySection position:sticky stays 100% unbroken. */}
      <div
        data-testid="main-site-shell"
        data-revealed={String(siteRevealed)}
        data-premounted={String(shouldPreMountMain)}
        data-bg-paused={String(pauseBackgroundWork)}
        aria-hidden={!isMainStageActive || undefined}
        style={
          !isMainStageActive
            ? {
                position: 'fixed',
                inset: 0,
                width: '100%',
                height: '100dvh',
                overflow: 'hidden',
                pointerEvents: 'none',
                zIndex: 1,
                opacity: 0,
              }
            : bridgeTransition !== null
              ? {
                  position: 'fixed',
                  inset: 0,
                  width: '100%',
                  height: '100dvh',
                  overflow: 'hidden',
                  pointerEvents: 'none',
                  zIndex: 1,
                  opacity: 1,
                }
              : undefined
        }
        className={
          isMainStageActive && bridgeTransition === null
            ? 'relative opacity-100'
            : isMainStageActive && !visualExitDone
              ? 'stage-bridge-hero-settle will-change-[transform,opacity]'
              : ''
        }
      >
        {/* CRITICAL: Keep <main> free of content-visibility / contain / overflow:hidden so Backstory sticky stacking never breaks */}
        <main className="overflow-x-clip" style={{ paddingTop: 'calc(var(--header-h) + var(--safe-top))' }}>
          {isMainStageActive && <OfflineStatusPill placement="sticky-below-header" />}
          {/* Keep Main Page DOM pre-painting starting cleanly behind Stage 3 (after 450ms breather),
              never competing with Stage 2 Intro Video decoding — while benefiting from 100% pre-fetched
              JS chunks, GPU-decoded images, and buffered songs already warm in memory from Stage 2. */}
          {(shouldPreMountMain || stage === 'main') && (
            <>
          {/* 1. Hero Section (Pre-painted behind Stage 3 with already GPU-decoded portrait for instant zero-flash reveal) */}
          <HeroSection
            isBirthdayTruce={isBirthdayTruce}
            onPopConfetti={handleHeroPopConfetti}
            isSiteRevealed={isMainStageActive}
            onPhotoLightboxChange={setIsPhotoLightboxOpen}
          />

          {/* 2. Interactive Toggles & Control Bar */}
          <Suspense fallback={<SectionPlaceholder id="toggles" minHeight={720} />}>
            <InteractiveTogglesSection
              isBirthdayTruce={isBirthdayTruce}
              onToggleBirthdayTruce={handleToggleBirthdayTruce}
              onSetBirthdayTruce={handleSetBirthdayTruce}
              friendOverride={friendOverride}
              onToggleFriendOverride={handleToggleFriendOverride}
              sparkleRain={isSparkleRainOn}
              onToggleSparkleRain={handleToggleSparkleRain}
              onReplayOriginStory={handleReplayOriginStory}
            />
          </Suspense>

          {/* 3. December 2026 Calendar & Live Friendship Counter */}
          <Suspense fallback={<SectionPlaceholder id="calendar" minHeight={640} />}>
            <CalendarAndCounterSection
              onBirthdayDateTap={handleBurstConfetti}
              paused={pauseBackgroundWork}
            />
          </Suspense>

          {/* 4. Live "Time on Earth" Fun Stats Dashboard (Since 03 Dec 2009) */}
          <Suspense fallback={<SectionPlaceholder id="life-stats" minHeight={520} />}>
            <LifeStatsSection paused={pauseBackgroundWork} />
          </Suspense>

          {/* 5. Our Backstory Timeline ("From Classmates to #1 HG") */}
          <Suspense fallback={<SectionPlaceholder id="backstory" minHeight={980} />}>
            <BackstorySection isSiteRevealed={isMainStageActive} />
          </Suspense>

          {/* 6. Tappable Inside-Joke Cards ("The Morgan Starter Pack" — Icons/SVGs Only) */}
          <Suspense fallback={<SectionPlaceholder id="starter-pack" minHeight={560} />}>
            <StarterPackGrid />
          </Suspense>

          {/* 7. The Runaway "No" Button Card ("Official Best-Friend Agreement") */}
          <Suspense fallback={<SectionPlaceholder id="agreement" minHeight={480} />}>
            <RunawayAgreementSection onAcceptConfetti={handleCelebrationBurst} />
          </Suspense>

          {/* 8. Fake "Bauni-Meter" Height Scanner */}
          <Suspense fallback={<SectionPlaceholder id="bauni-meter" minHeight={520} />}>
            <BauniMeterSection />
          </Suspense>

          {/* 9. Official "Daughter Morgan" Adoption Certificate */}
          <Suspense fallback={<SectionPlaceholder id="adoption-certificate" minHeight={540} />}>
            <AdoptionCertificateSection onStampConfetti={handleBurstConfetti} />
          </Suspense>

          {/* 10. Case File #0721 — Animated Pastel Evidence Folder (First-Text Receipt) */}
          <Suspense fallback={<SectionPlaceholder id="case-file" minHeight={560} />}>
            <CaseFileSection onLightboxChange={setIsCaseFileLightboxOpen} />
          </Suspense>

          {/* 10B. The "Baad Me" Mystery Reveal Card (Companion Instagram Receipt Exhibit) */}
          <Suspense fallback={null}>
            <BaadMeRevealSection onLightboxChange={setIsBaadMeLightboxOpen} />
          </Suspense>

          {/* 11. Finger Scratch-Off Coupons Section ("Morgan's Birthday Scratch Cards") */}
          <Suspense fallback={<SectionPlaceholder id="scratch-coupons" minHeight={600} />}>
            <ScratchCouponsSection onCardRevealConfetti={handleBurstConfetti} />
          </Suspense>

          {/* 11A. Interactive Washi-Tape Polaroid Memory Wall */}
          <PolaroidWallSection onAllFlippedConfetti={handleCelebrationBurst} />

          {/* 11B. Magnetic Soft-Snap Landscape Jigsaw Puzzle */}
          <Suspense fallback={<SectionPlaceholder id="photo-jigsaw" minHeight={640} />}>
            <PhotoJigsawSection onCompleteConfetti={handleCelebrationBurst} />
          </Suspense>

          {/* Compact Stage 4 Keepsake Toolbar: Replay 34s Interactive Scrapbook Anytime */}
          <div className="relative z-[2] mx-auto -mt-3 mb-4 flex max-w-[var(--card-max)] justify-center px-4">
            <button
              type="button"
              data-testid="replay-scrapbook-btn"
              onClick={handleReplayScrapbook}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-full border border-[#EAC5D6] bg-gradient-to-r from-[#FFFDF9] via-[#FFF6FA] to-[#FCEEF4] px-4 py-1.5 text-[12.5px] font-semibold tracking-wide text-[#5E234E] shadow-[0_8px_20px_-10px_rgba(176,62,106,0.34)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D94B7D]/55 hover:shadow-[0_12px_24px_-10px_rgba(217,75,125,0.36)] active:scale-95 sm:px-5 sm:text-[13.5px]"
            >
              <span>Replay Scrapbook 🎞️</span>
            </button>
          </div>

          {/* 12. The Infinity Gift Vault (6 Avengers Infinity Stones + ₹250 Reveal) */}
          <Suspense fallback={<SectionPlaceholder id="infinity-vault" minHeight={680} />}>
            <InfinityVaultSection
              onRevealConfetti={handleBurstConfetti}
              onFirstClaimUnlock={handleFirstVaultClaimUnlock}
              onVaultReset={handleVaultReset}
              onCodeUpdated={handleVaultCodeUpdated}
              showFooterSummaryJump={showOneTimeSummary}
              onOpenKeepsakeModal={handleOpenKeepsakeModal}
            />
          </Suspense>

          {/* 13. Rigged "Spin the Wheel for Your Birthday Gift" Section */}
          <Suspense fallback={<SectionPlaceholder id="spin-wheel" minHeight={640} />}>
            <SpinWheelSection />
          </Suspense>

          {/* 14. "Tap to Reveal" Surprise Gift Section ("GAWAAR") */}
          <Suspense fallback={<SectionPlaceholder id="gift" minHeight={540} />}>
            <SurpriseGiftSection onRevealConfetti={handleCelebrationBurst} />
          </Suspense>

          {/* 15. Interactive "Make a Wish" Cake Footer */}
          <Suspense fallback={<SectionPlaceholder id="make-a-wish" minHeight={560} />}>
            <MakeAWishCake onBlowOutConfetti={handleCelebrationBurst} />
          </Suspense>
            </>
          )}
        </main>

        <div className="relative z-[2] border-t border-[#F2C6D8] bg-transparent pt-8 pb-2">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
            <div className="flex items-center justify-center gap-2 text-sm text-[#6B3B64] sm:justify-start">
              <SparkleStarSvg className="h-4 w-4 shrink-0 text-[#D94B7D]" />
              <span className="font-display italic text-[#3A1233]">
                Made for {ANAMIKA.fullName} (aka {ANAMIKA.nickname}) &middot; Turning {ANAMIKA.age} on{' '}
                {ANAMIKA.birthdayLabel}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <button
                type="button"
                data-testid="replay-intro-btn"
                onClick={handleReplayIntro}
                className="text-xs font-semibold text-[#6B3B64] transition-colors hover:text-[#3A1233] hover:underline underline-offset-4 cursor-pointer"
              >
                Replay Intro 🎬
              </button>
              <span aria-hidden="true" className="text-[#E3B8CC]">
                &middot;
              </span>
              <a
                href="#top"
                onClick={() => {
                  trackEvent('back_to_top_clicked', 'Back to Top Link');
                  emitModinoEvent('interaction_hype', { source: 'back-to-top' });
                }}
                className="text-xs font-semibold text-[#D94B7D] transition-colors hover:text-[#3A1233] hover:underline underline-offset-4"
              >
                Back to top
              </a>
            </div>
          </div>

          {/* One-Time Screenshot-Ready Birthday Summary Card (renders strictly once on first Vault unlock, directly above The Little Coop & Closing Sign-Off Footer) */}
          {showOneTimeSummary && summaryGiftData && (
            <Suspense fallback={<SectionPlaceholder id="birthday-summary-card" minHeight={360} />}>
              <BirthdaySummaryCard
                data={summaryGiftData}
                onOpenKeepsakeModal={handleOpenKeepsakeModal}
              />
            </Suspense>
          )}
        </div>

        {(shouldPreMountMain || stage === 'main') && (
          <>
            {/* Interactive Digitapli-inspired Tapli Arena Mini-Game (directly above Mini Chicken Farm) */}
            <Suspense fallback={null}>
              <TapliArenaSection />
            </Suspense>

            {/* Bonus Canon Lore Mini Pastel Chicken Farm Comic Card */}
            <Suspense fallback={<SectionPlaceholder id="little-coop" minHeight={360} />}>
              <ChickenFarmSection isSiteRevealed={isMainStageActive} />
            </Suspense>

            {/* Wax-Sealed Time Capsule for 18 Year Old Anamika (03 Dec 2027) */}
            <Suspense fallback={null}>
              <TimeCapsuleSection />
            </Suspense>

            {/* Final Pastel Stationery Review & Postcard Card */}
            <Suspense fallback={null}>
              <DeveloperReviewSection />
            </Suspense>

            {/* Unlimited-Duration Voice Note Mailbox for Developer */}
            <Suspense fallback={null}>
              <DeveloperVoiceNoteSection />
            </Suspense>

            {/* Subtle, non-intrusive Stage 4 PWA install pill (shown ONLY when Chrome/HyperOS fires beforeinstallprompt and not already standalone) */}
            {canInstallPwa && isMainStageActive && (
              <div
                data-testid="pwa-install-pill-wrap"
                className="relative z-[2] mx-auto flex max-w-[var(--card-max)] justify-center px-4 pt-2 pb-1"
              >
                <button
                  type="button"
                  data-testid="pwa-install-pill-btn"
                  disabled={installingPwa}
                  onClick={() => {
                    haptics.tap();
                    void promptPwaInstall();
                  }}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[#EAC5D6] bg-[#FFFDF9]/92 px-4 py-1.5 text-[12.5px] font-semibold text-[#5E234E] shadow-[0_6px_18px_-10px_rgba(176,62,106,0.28)] transition-all hover:border-[#D94B7D]/45 hover:bg-white active:scale-97 disabled:opacity-60"
                >
                  <span>{installingPwa ? 'Opening Install Prompt...' : 'Save as Tablet App ✨'}</span>
                </button>
              </div>
            )}

            <Suspense fallback={<SectionPlaceholder id="closing-signoff" minHeight={260} />}>
              <ClosingSignOffFooter isSiteRevealed={isMainStageActive} />
            </Suspense>
          </>
        )}
      </div>

      {isMainStageActive && <FloatingConfettiButton onPop={handleBurstConfetti} />}

      {stage === 'main' && !showScrapbook && isMainStageActive && hasReachedMainStage && (
        <Suspense fallback={null}>
          <ModinoPet
            key={`stage4-modino-${scrapbookRunId}`}
            isSiteRevealed={isMainStageActive}
            isCurtainComplete={visualExitDone && bridgeTransition === null}
            curtainCompletedAtMs={curtainCompletedAtMs}
            entranceDelayMs={1800}
            isBlockedByOverlay={
              isIntroVisualActive ||
              showOriginStory ||
              showScrapbook ||
              bridgeTransition !== null ||
              isPhotoLightboxOpen ||
              isCaseFileLightboxOpen ||
              isBaadMeLightboxOpen ||
              isKeepsakeModalOpen
            }
          />
        </Suspense>
      )}

      {isKeepsakeModalOpen && (
        <Suspense fallback={null}>
          <KeepsakePreviewModal onClose={handleCloseKeepsakeModal} />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  const [showOwnerDashboard, setShowOwnerDashboard] = useState<boolean>(
    () => typeof window !== 'undefined' && isInsightsQuery(window.location.search),
  );
  const [previewFinaleStartSec, setPreviewFinaleStartSec] = useState<PreMidnightStartSec | null>(() => {
    if (typeof window === 'undefined') return null;
    return parsePreviewFinaleParam(window.location.search)?.startRemainingSec ?? null;
  });
  const [initialPreviewScrapbook] = useState<boolean>(
    () => typeof window !== 'undefined' && parsePreviewScrapbookParam(window.location.search),
  );
  const [previewReturnToAdmin, setPreviewReturnToAdmin] = useState(false);
  const [isMidnightLocked, setIsMidnightLocked] = useState<boolean>(
    () => !initialPreviewScrapbook && shouldShowMidnightLock(Date.now()),
  );

  useEffect(() => {
    if (showOwnerDashboard) {
      try {
        bgMusicPlayer.pauseManual();
      } catch {
        // silent
      }
      return;
    }
    initAnalytics({ isMidnightLocked });
  }, [showOwnerDashboard, isMidnightLocked]);

  const handleCloseOwnerDashboard = useCallback(() => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('insights');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // silent
    }
    setShowOwnerDashboard(false);
  }, []);

  const handlePreviewMidnightShow = useCallback((startSec: PreMidnightStartSec) => {
    setPreviewReturnToAdmin(true);
    setShowOwnerDashboard(false);
    setPreviewFinaleStartSec(startSec);
  }, []);

  const handleExitPreviewFinale = useCallback(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('preview_finale')) {
        url.searchParams.delete('preview_finale');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // silent
    }
    setPreviewFinaleStartSec(null);
    if (previewReturnToAdmin) {
      setPreviewReturnToAdmin(false);
      setShowOwnerDashboard(true);
    }
  }, [previewReturnToAdmin]);

  const handleCompletePreviewFinale = useCallback(() => {
    unlockKissAudioContext();
    soundEngine.unlock();
    bgMusicPlayer.warmUp();
    setPreviewReturnToAdmin(false);
    setPreviewFinaleStartSec(null);
    setIsMidnightLocked(false);
  }, []);

  // Synchronously unlock Web AudioContexts on the very first user tap/key anywhere
  // so mobile Chrome/Safari/in-app browsers pre-decode Scene 5 & Stage 4 background music cleanly.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleFirstGesture = () => {
      unlockKissAudioContext();
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, []);

  // Lock document scroll during Stage 1 (Midnight Countdown Lock) or Pre-Midnight Show Preview
  useEffect(() => {
    if (!isMidnightLocked && previewFinaleStartSec === null) return;
    document.documentElement.classList.add('stage-scroll-locked');
    document.body.classList.add('stage-scroll-locked');
    return () => {
      document.documentElement.classList.remove('stage-scroll-locked');
      document.body.classList.remove('stage-scroll-locked');
    };
  }, [isMidnightLocked, previewFinaleStartSec]);

  const handleMidnightUnlock = useCallback(() => {
    unlockKissAudioContext();
    soundEngine.unlock();
    bgMusicPlayer.warmUp();
    setIsMidnightLocked(false);
  }, []);

  if (showOwnerDashboard) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#120A16]" />}>
        <OwnerAnalyticsDashboard
          onClose={handleCloseOwnerDashboard}
          onPreviewMidnightShow={handlePreviewMidnightShow}
        />
      </Suspense>
    );
  }

  if (previewFinaleStartSec !== null) {
    return (
      <PreMidnightShow
        isPreviewMode={true}
        previewStartRemainingSec={previewFinaleStartSec}
        onComplete={handleCompletePreviewFinale}
        onExitPreview={handleExitPreviewFinale}
      />
    );
  }

  if (isMidnightLocked) {
    return (
      <>
        <MidnightLockOverlay onUnlock={handleMidnightUnlock} />
        <OfflineStatusPill />
      </>
    );
  }

  return <BirthdayWebsiteShell initialPreviewScrapbook={initialPreviewScrapbook} />;
}
