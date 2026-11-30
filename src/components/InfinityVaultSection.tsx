import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Delete, Download, KeyRound, Lock, X } from 'lucide-react';
import {
  CLAIMED_DATE_LABEL,
  INFINITY_STONES,
  ORBIT_BASE_SPEED_RAD,
  ORBIT_STOP_DURATION_SEC,
  PRIZE_POOL_TIERS,
  RIGGED_GIFT_DISPLAY,
  VAULT_CUSTOM_CODE_MAX_LEN,
  VAULT_CUSTOM_CODE_MIN_LEN,
  clearSummaryConsumed,
  clearVaultClaim,
  clampVaultDt,
  computeStoneOrbitPosition,
  computeStoppingAngularVelocity,
  consumeOneTimeSummary,
  evaluateVaultPasscode,
  formatVaultGiftCodeDisplay,
  generateGiftCardCode,
  getRawCopyableVaultCode,
  getStoneById,
  isValidVaultGiftCode,
  readLocalCustomVaultCode,
  readVaultClaim,
  resolveVaultRewardValue,
  sanitizeVaultGiftCode,
  spawnStoneDustParticles,
  stepDustParticles,
  writeVaultClaim,
  type DustParticle,
  type InfinityStoneId,
  type OneTimeSummaryGiftData,
  type VaultClaimRecord,
} from '../utils/infinityVault';
import {
  fetchGiftVaultConfig,
  restoreFakeGiftVaultCode,
  saveRealGiftVaultCode,
} from '../utils/giftVaultConfig';
import {
  VAULT_CLAIM_TIMER_STORAGE_KEY,
  clearLocalVaultClaimTimer,
  createVaultClaimTimer,
  evaluateVaultTimerState,
  readLocalVaultClaimTimer,
  startVaultClaimTimerInCloud,
  subscribeToVaultClaimTimer,
  writeLocalVaultClaimTimer,
  type VaultClaimTimerRecord,
} from '../utils/vaultClaimTimer';
import { trackEvent } from '../utils/analytics';
import { haptics } from '../utils/haptics';
import { emitModinoEvent } from '../utils/modinoBus';
import { bgMusicPlayer } from '../utils/musicSynth';
import { soundEngine } from '../utils/soundEngine';
import { playUiSfx } from '../utils/uiSoundEngine';
import { useInViewAnimation } from '../utils/useInViewAnimation';
import { InfinityStoneSvg } from './InfinityStoneSvg';

import { isAuthorizedOwnerEmail } from '../utils/analyticsCore';

type VaultPhase =
  | 'locked'
  | 'orbiting'
  | 'stopping'
  | 'picking'
  | 'revealing'
  | 'dusting'
  | 'claimed'
  | 'alreadyClaimed';

interface InfinityVaultSectionProps {
  onRevealConfetti?: (originX?: number, originY?: number) => void;
  onFirstClaimUnlock?: (summary: OneTimeSummaryGiftData) => void;
  onCodeUpdated?: (newCode: string) => void;
  onVaultReset?: () => void;
  showFooterSummaryJump?: boolean;
  onOpenKeepsakeModal?: () => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'BACK'] as const;

export function InfinityVaultSection({
  onRevealConfetti,
  onFirstClaimUnlock,
  onCodeUpdated,
  onVaultReset,
  showFooterSummaryJump = false,
  onOpenKeepsakeModal,
}: InfinityVaultSectionProps) {
  const grainFilterId = useId().replace(/:/g, '');
  const sectionRef = useRef<HTMLElement | null>(null);
  const animationsActive = useInViewAnimation(sectionRef);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dustCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stoneWrapRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Stable refs for zero-re-render 60fps orbital & canvas loops
  const phaseRef = useRef<VaultPhase>('locked');
  const isVisibleRef = useRef(true);
  const orbitRafRef = useRef<number | null>(null);
  const orbitLastTsRef = useRef<number>(0);
  const orbitAngleRef = useRef<number>(0);
  const orbitSpeedRef = useRef<number>(ORBIT_BASE_SPEED_RAD);
  const stopElapsedRef = useRef<number>(0);
  const bobClockRef = useRef<number>(0);
  const orbitRadiusRef = useRef<number>(112);

  const dustRafRef = useRef<number | null>(null);
  const dustLastTsRef = useRef<number>(0);
  const dustParticlesRef = useRef<DustParticle[]>([]);
  const timersRef = useRef<number[]>([]);
  const pickedGuardRef = useRef<boolean>(false);

  // React UI state (only changes on discrete milestones — never per animation frame)
  const [phase, setPhase] = useState<VaultPhase>('locked');
  const [claimRecord, setClaimRecord] = useState<VaultClaimRecord | null>(() => readVaultClaim());
  const [pickedStoneId, setPickedStoneId] = useState<InfinityStoneId | null>(null);
  const [unselectedFading, setUnselectedFading] = useState(false);
  const [chosenBursting, setChosenBursting] = useState(false);
  const [shockwaveColor, setShockwaveColor] = useState<string | null>(null);

  // Main lock keypad state
  const [codeDigits, setCodeDigits] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);

  // Copy feedback
  const [copied, setCopied] = useState(false);

  // Secret reset toast & emerald flash
  const [resetToastVisible, setResetToastVisible] = useState(false);
  const [emeraldFlashKey, setEmeraldFlashKey] = useState(0);

  // Discreet corner 🔑 reset modal
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [modalDigits, setModalDigits] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalShakeCount, setModalShakeCount] = useState(0);

  // Secret 1507 Owner Real Gift Card Editor state (Firestore site_config/gift_vault + localStorage)
  const [customRealCode, setCustomRealCode] = useState<string | null>(() =>
    readLocalCustomVaultCode(),
  );
  const [ownerEditorOpen, setOwnerEditorOpen] = useState(false);
  const [ownerDraftCode, setOwnerDraftCode] = useState('');
  const [ownerSaving, setOwnerSaving] = useState(false);
  const [ownerStatusMsg, setOwnerStatusMsg] = useState<string | null>(null);
  const [ownerStatusKind, setOwnerStatusKind] = useState<'idle' | 'success' | 'error'>('idle');
  const [ownerAuthEmail, setOwnerAuthEmail] = useState<string | null>(null);
  const [ownerAuthVerified, setOwnerAuthVerified] = useState(false);
  const [ownerSigningIn, setOwnerSigningIn] = useState(false);
  const customRealCodeRef = useRef<string | null>(customRealCode);

  // 100-Hour Gift Card Claim Cooldown state (localStorage + Firestore /site_config/vault_claim_timer)
  const [claimTimerRecord, setClaimTimerRecord] = useState<VaultClaimTimerRecord | null>(() =>
    readLocalVaultClaimTimer(),
  );
  const [timerNowMs, setTimerNowMs] = useState<number>(() => Date.now());
  const [startingClaimTimer, setStartingClaimTimer] = useState(false);
  const isClaimWritingRef = useRef(false);
  const lastLocalClaimAtRef = useRef(0);
  const prevTimerStateRef = useRef<'ready' | 'counting' | 'unlocked'>(
    evaluateVaultTimerState(readLocalVaultClaimTimer(), Date.now()).state,
  );

  useEffect(() => {
    customRealCodeRef.current = customRealCode;
  }, [customRealCode]);

  // Live Firestore subscription for /site_config/vault_claim_timer (syncs admin Reset, Custom Adjust & Instant Unlock live)
  useEffect(() => {
    const VAULT_LOCAL_CLAIM_GUARD_MS = 2500;
    const unsub = subscribeToVaultClaimTimer(
      (cloudRecord, existsInCloud, meta) => {
        if (existsInCloud && cloudRecord) {
          writeLocalVaultClaimTimer(cloudRecord);
          setClaimTimerRecord(cloudRecord);
          setTimerNowMs(Date.now());
        } else if (!existsInCloud) {
          const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
          const isRecentlyClaimedLocally =
            isClaimWritingRef.current ||
            (lastLocalClaimAtRef.current > 0 &&
              Date.now() - lastLocalClaimAtRef.current < VAULT_LOCAL_CLAIM_GUARD_MS);

          if (!meta?.fromCache && isOnline && !isRecentlyClaimedLocally) {
            // Authoritative server confirmation (while idle) that Admin deleted/reset the timer -> immediately return to State A!
            clearLocalVaultClaimTimer();
            setClaimTimerRecord(null);
            setTimerNowMs(Date.now());
            prevTimerStateRef.current = 'ready';
          } else {
            // Offline cache miss or in-flight local claim write -> keep locked State B safely
            setClaimTimerRecord((prev) => prev ?? readLocalVaultClaimTimer());
          }
        }
      },
      () => {
        // Offline / Firestore unavailable -> keep localStorage state safely
      },
    );

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key !== VAULT_CLAIM_TIMER_STORAGE_KEY) return;
      const updated = readLocalVaultClaimTimer();
      setClaimTimerRecord(updated);
      setTimerNowMs(Date.now());
      if (!updated) {
        prevTimerStateRef.current = 'ready';
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('storage', handleStorageSync);
      unsub();
    };
  }, []);

  const timerEval = evaluateVaultTimerState(claimTimerRecord, timerNowMs);

  // Live 1-second tick while State B (100-hour countdown) is active
  useEffect(() => {
    if (timerEval.state !== 'counting') return;
    const tick = () => setTimerNowMs(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [timerEval.state]);

  // Lazy-check Firebase Auth owner status strictly when 1507 Owner Editor opens
  useEffect(() => {
    if (!ownerEditorOpen) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;

    void Promise.all([import('../firebase'), import('firebase/auth')])
      .then(([{ auth }, { onAuthStateChanged }]) => {
        if (!active || !auth) return;
        unsubscribe = onAuthStateChanged(auth, (user) => {
          if (!active) return;
          const email = user?.email ?? null;
          setOwnerAuthEmail(email);
          setOwnerAuthVerified(Boolean(user && user.emailVerified && isAuthorizedOwnerEmail(email)));
        });
      })
      .catch(() => {
        // Offline or auth unavailable; local save still works
      });

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOwnerEditorOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      active = false;
      unsubscribe?.();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [ownerEditorOpen]);

  // Lock body scroll and bind Escape key while portaled 9876 reset modal is open
  useEffect(() => {
    if (!resetModalOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setResetModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [resetModalOpen]);

  // Non-blockingly fetch live gift_vault real code config from Firestore on mount
  useEffect(() => {
    let cancelled = false;
    void fetchGiftVaultConfig().then((cfg) => {
      if (cancelled) return;
      setCustomRealCode(cfg.isRealCode && cfg.code ? cfg.code : null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setVaultPhase = useCallback((next: VaultPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const scheduleTimer = useCallback((fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const stopDustLoop = useCallback((clearCanvas = false) => {
    if (dustRafRef.current !== null) {
      window.cancelAnimationFrame(dustRafRef.current);
      dustRafRef.current = null;
    }
    if (clearCanvas) {
      dustParticlesRef.current = [];
      const canvas = dustCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  }, []);

  const stopOrbitLoop = useCallback(() => {
    if (orbitRafRef.current !== null) {
      window.cancelAnimationFrame(orbitRafRef.current);
      orbitRafRef.current = null;
    }
  }, []);

  // Measure responsive orbital radius scaling generously on tablets/desktop while staying safely inside vault stage
  const updateOrbitRadius = useCallback(() => {
    const stageEl = stageRef.current;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
    const stageWidth = stageEl ? stageEl.clientWidth : vw - 48;
    const maxDesired = stageWidth >= 500 ? 164 : stageWidth >= 400 ? 146 : 128;
    const desired = Math.min(vw * 0.34, maxDesired);
    const maxSafe = Math.max(88, stageWidth / 2 - 48);
    orbitRadiusRef.current = Math.min(desired, maxSafe);
  }, []);

  // Apply orbital positions directly to DOM refs without triggering React re-renders
  const applyStoneTransforms = useCallback((angleRad: number, bobSec = 0) => {
    const radius = orbitRadiusRef.current;
    for (let i = 0; i < INFINITY_STONES.length; i++) {
      const el = stoneWrapRefs.current[i];
      if (!el) continue;
      const pos = computeStoneOrbitPosition(i, angleRad, radius);
      const bobY = bobSec > 0 ? Math.sin(bobSec * 2.4 + i * 1.05) * 5.5 : 0;
      el.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${(pos.y + bobY).toFixed(2)}px, 0)`;
    }
  }, []);

  // Start / resume the 60fps orbital rAF loop (only while visible & in orbiting/stopping)
  const ensureOrbitLoop = useCallback(() => {
    const activePhase = phaseRef.current;
    const shouldRun =
      isVisibleRef.current && (activePhase === 'orbiting' || activePhase === 'stopping');

    if (!shouldRun) {
      stopOrbitLoop();
      return;
    }

    if (orbitRafRef.current !== null) return;
    orbitLastTsRef.current = performance.now();

    const tick = (now: number) => {
      const current = phaseRef.current;
      if (!isVisibleRef.current || (current !== 'orbiting' && current !== 'stopping')) {
        orbitRafRef.current = null;
        return;
      }

      const dt = clampVaultDt(now - orbitLastTsRef.current);
      orbitLastTsRef.current = now;

      if (current === 'orbiting') {
        orbitAngleRef.current += ORBIT_BASE_SPEED_RAD * dt;
        applyStoneTransforms(orbitAngleRef.current, 0);
      } else if (current === 'stopping') {
        stopElapsedRef.current += dt;
        const speed = computeStoppingAngularVelocity(
          stopElapsedRef.current,
          orbitSpeedRef.current,
          ORBIT_STOP_DURATION_SEC,
        );
        orbitAngleRef.current += speed * dt;
        applyStoneTransforms(orbitAngleRef.current, 0);

        if (stopElapsedRef.current >= ORBIT_STOP_DURATION_SEC) {
          bobClockRef.current = 0;
          orbitRafRef.current = null;
          setVaultPhase('picking');
          return;
        }
      }

      orbitRafRef.current = window.requestAnimationFrame(tick);
    };

    orbitRafRef.current = window.requestAnimationFrame(tick);
  }, [applyStoneTransforms, setVaultPhase, stopOrbitLoop]);

  // Size dust canvas cleanly with DPR capped at 2
  const syncDustCanvasSize = useCallback(() => {
    const canvas = dustCanvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return null;
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return { rect, width, height, ctx };
  }, []);

  // 2D Canvas Thanos-snap dust particle animation loop (auto-stops when particles fade out)
  const ensureDustLoop = useCallback(() => {
    if (dustRafRef.current !== null) return;
    dustLastTsRef.current = performance.now();

    const step = (now: number) => {
      const canvas = dustCanvasRef.current;
      if (!canvas) {
        dustRafRef.current = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        dustRafRef.current = null;
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.width / dpr;
      const cssH = canvas.height / dpr;

      const dt = clampVaultDt(now - dustLastTsRef.current);
      dustLastTsRef.current = now;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const remaining = stepDustParticles(dustParticlesRef.current, dt);
      dustParticlesRef.current = remaining;

      for (let i = 0; i < remaining.length; i++) {
        const p = remaining[i];
        if (p.delaySec > 0) continue;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (remaining.length > 0) {
        dustRafRef.current = window.requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, cssW, cssH);
        dustRafRef.current = null;
      }
    };

    dustRafRef.current = window.requestAnimationFrame(step);
  }, []);

  // Pause orbital rAF automatically when off-screen or tab is hidden
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    let intersecting = true;

    const syncVisibility = () => {
      const visible = intersecting && !document.hidden;
      isVisibleRef.current = visible;
      if (visible) {
        ensureOrbitLoop();
      } else {
        stopOrbitLoop();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        intersecting = entries.some((entry) => entry.isIntersecting);
        syncVisibility();
      },
      { threshold: 0.05 },
    );

    io.observe(el);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [ensureOrbitLoop, stopOrbitLoop]);

  // Initial stone layout & resize observer
  useEffect(() => {
    updateOrbitRadius();
    applyStoneTransforms(orbitAngleRef.current, 0);

    const handleResize = () => {
      updateOrbitRadius();
      if (
        phaseRef.current === 'locked' ||
        phaseRef.current === 'orbiting' ||
        phaseRef.current === 'stopping' ||
        phaseRef.current === 'picking'
      ) {
        applyStoneTransforms(orbitAngleRef.current, bobClockRef.current);
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      ro = new ResizeObserver(handleResize);
      ro.observe(stageRef.current);
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      ro?.disconnect();
    };
  }, [applyStoneTransforms, updateOrbitRadius]);

  // Sync orbital loop whenever phase changes
  useEffect(() => {
    if (phase === 'locked' || phase === 'picking') {
      updateOrbitRadius();
      applyStoneTransforms(orbitAngleRef.current, 0);
      stopOrbitLoop();
    } else if (phase === 'orbiting' || phase === 'stopping') {
      updateOrbitRadius();
      applyStoneTransforms(orbitAngleRef.current, 0);
      ensureOrbitLoop();
    } else {
      stopOrbitLoop();
    }
  }, [applyStoneTransforms, ensureOrbitLoop, phase, stopOrbitLoop, updateOrbitRadius]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      stopOrbitLoop();
      stopDustLoop(true);
      bgMusicPlayer.endVaultSequenceImmediate();
    };
  }, [clearAllTimers, stopDustLoop, stopOrbitLoop]);

  // Secret Reset (`9876`): wipes localStorage, resets refs/canvas/timers, plays reverse-time shimmer
  const executeSecretReset = useCallback(() => {
    trackEvent('vault_reset_triggered', 'Infinity Gift Vault Reset');
    emitModinoEvent('interaction_hype', { force: true, source: 'vault-reset' });
    clearAllTimers();
    stopOrbitLoop();
    stopDustLoop(true);
    clearVaultClaim();
    clearSummaryConsumed();
    onVaultReset?.();
    bgMusicPlayer.endVaultSequenceImmediate();

    pickedGuardRef.current = false;
    orbitAngleRef.current = 0;
    orbitSpeedRef.current = ORBIT_BASE_SPEED_RAD;
    stopElapsedRef.current = 0;
    bobClockRef.current = 0;

    setClaimRecord(null);
    setPickedStoneId(null);
    setUnselectedFading(false);
    setChosenBursting(false);
    setShockwaveColor(null);
    setCodeDigits('');
    setCodeError(null);
    setCopied(false);
    setResetModalOpen(false);
    setModalDigits('');
    setModalError(null);
    setVaultPhase('locked');

    soundEngine.playVaultTimeReset();
    setEmeraldFlashKey((k) => k + 1);
    setResetToastVisible(true);

    scheduleTimer(() => {
      setResetToastVisible(false);
    }, 1500);
  }, [clearAllTimers, onVaultReset, scheduleTimer, setVaultPhase, stopDustLoop, stopOrbitLoop]);

  const openOwnerCodeEditor = useCallback(() => {
    try {
      soundEngine.playBubbleClick(1.08);
    } catch {
      // silent
    }
    try {
      haptics.tap();
    } catch {
      // silent
    }
    setCodeDigits('');
    setCodeError(null);
    setModalDigits('');
    setModalError(null);
    setResetModalOpen(false);
    setOwnerDraftCode(customRealCodeRef.current ?? '');
    setOwnerStatusMsg(null);
    setOwnerStatusKind('idle');
    setOwnerEditorOpen(true);
  }, []);

  const handleOwnerGoogleSignIn = useCallback(async () => {
    if (ownerSigningIn) return;
    setOwnerSigningIn(true);
    setOwnerStatusMsg(null);
    try {
      const [{ auth, googleProvider }, { signInWithPopup }] = await Promise.all([
        import('../firebase'),
        import('firebase/auth'),
      ]);
      if (!auth) {
        setOwnerStatusKind('error');
        setOwnerStatusMsg('Firebase Auth is unavailable right now');
        return;
      }
      const cred = await signInWithPopup(auth, googleProvider);
      const email = cred.user?.email ?? null;
      const verified = Boolean(cred.user?.emailVerified && isAuthorizedOwnerEmail(email));
      setOwnerAuthEmail(email);
      setOwnerAuthVerified(verified);
      if (verified) {
        setOwnerStatusKind('success');
        setOwnerStatusMsg('Owner verified · cloud sync ready');
      } else {
        setOwnerStatusKind('error');
        setOwnerStatusMsg('Signed in account is not an authorized owner');
      }
    } catch {
      setOwnerStatusKind('error');
      setOwnerStatusMsg('Owner sign in was cancelled or blocked');
    } finally {
      setOwnerSigningIn(false);
    }
  }, [ownerSigningIn]);

  const handleSaveRealGiftCode = useCallback(async () => {
    if (ownerSaving) return;
    const clean = sanitizeVaultGiftCode(ownerDraftCode);
    if (!isValidVaultGiftCode(clean)) {
      try {
        haptics.error();
      } catch {
        // silent
      }
      setOwnerStatusKind('error');
      setOwnerStatusMsg('Enter 16 to 20 letters A to Z or numbers 0 to 9');
      return;
    }

    setOwnerSaving(true);
    setOwnerStatusMsg(null);
    try {
      const result = await saveRealGiftVaultCode(clean);
      if (result.ok && result.code) {
        setCustomRealCode(result.code);
        setOwnerDraftCode(result.code);
        onCodeUpdated?.(result.code);
        setOwnerStatusKind('success');
        setOwnerStatusMsg(
          result.syncedToCloud
            ? 'Real code synced live across devices'
            : 'Saved on this device only (sign in as owner above to sync live)',
        );
        try {
          haptics.success();
          soundEngine.playBubbleClick(1.14);
        } catch {
          // silent
        }
      } else {
        setOwnerStatusKind('error');
        setOwnerStatusMsg('Enter 16 to 20 letters A to Z or numbers 0 to 9');
      }
    } finally {
      setOwnerSaving(false);
    }
  }, [onCodeUpdated, ownerDraftCode, ownerSaving]);

  const handleRestoreFakeGiftCode = useCallback(async () => {
    if (ownerSaving) return;
    setOwnerSaving(true);
    setOwnerStatusMsg(null);
    try {
      const result = await restoreFakeGiftVaultCode();
      setCustomRealCode(null);
      setOwnerDraftCode('');
      if (claimRecord?.code) {
        onCodeUpdated?.(claimRecord.code);
      }
      setOwnerStatusKind('success');
      setOwnerStatusMsg(
        result.syncedToCloud
          ? 'Restored default 12 digit placeholder code live'
          : 'Restored locally (sign in as owner above to sync live)',
      );
      try {
        haptics.tap();
        soundEngine.playBubbleClick(0.96);
      } catch {
        // silent
      }
    } finally {
      setOwnerSaving(false);
    }
  }, [claimRecord?.code, onCodeUpdated, ownerSaving]);

  // Evaluate 4-digit code on the main locked keypad
  const submitMainCode = useCallback(
    (fourDigits: string) => {
      const latestClaim = readVaultClaim();
      setClaimRecord(latestClaim);
      const resolution = evaluateVaultPasscode(fourDigits, latestClaim);
      const trackedResult =
        resolution === 'unlock'
          ? 'unlocked'
          : resolution === 'alreadyClaimed'
            ? 'already_claimed'
            : resolution === 'reset'
              ? 'reset'
              : resolution === 'ownerEdit'
                ? 'owner_editor'
                : 'wrong';
      trackEvent('vault_passcode_attempt', 'Infinity Vault Keypad', {
        codeEntered: fourDigits,
        result: trackedResult,
      });

      if (resolution === 'reset') {
        executeSecretReset();
        return;
      }

      if (resolution === 'ownerEdit') {
        openOwnerCodeEditor();
        return;
      }

      if (resolution === 'alreadyClaimed') {
        soundEngine.playVaultUnlock();
        haptics.vaultUnlock();
        playUiSfx('surprise_bling');
        emitModinoEvent('interaction_hype', { force: true });
        setCodeDigits('');
        setCodeError(null);
        setVaultPhase('alreadyClaimed');
        return;
      }

      if (resolution === 'unlock') {
        soundEngine.playVaultUnlock();
        haptics.vaultUnlock();
        playUiSfx('surprise_bling');
        emitModinoEvent('interaction_hype', { force: true });
        bgMusicPlayer.beginVaultSequence();
        pickedGuardRef.current = false;
        setCodeDigits('');
        setCodeError(null);
        setPickedStoneId(null);
        setUnselectedFading(false);
        setChosenBursting(false);
        setShockwaveColor(null);
        orbitSpeedRef.current = ORBIT_BASE_SPEED_RAD;
        stopElapsedRef.current = 0;
        setVaultPhase('orbiting');
        return;
      }

      // Wrong passcode
      soundEngine.playVaultWrongCode();
      haptics.vaultWrongCode();
      emitModinoEvent('gift_ew', { force: true });
      setCodeError('Wrong passcode, try again.');
      setShakeCount((c) => c + 1);
      scheduleTimer(() => {
        setCodeDigits('');
      }, 360);
    },
    [executeSecretReset, openOwnerCodeEditor, scheduleTimer, setVaultPhase],
  );

  // Append digit to main locked keypad
  const handleMainDigitInput = useCallback(
    (nextDigits: string) => {
      const cleaned = nextDigits.replace(/\D/g, '').slice(0, 4);
      setCodeError(null);
      setCodeDigits(cleaned);
      if (cleaned.length === 4) {
        submitMainCode(cleaned);
      }
    },
    [submitMainCode],
  );

  const handleMainKeyTap = useCallback(
    (key: (typeof KEYPAD_KEYS)[number]) => {
      soundEngine.playVaultKeypadTap();
      haptics.vaultKeypadTap();
      if (key === 'CLEAR') {
        setCodeDigits('');
        setCodeError(null);
        return;
      }
      if (key === 'BACK') {
        setCodeDigits((prev) => prev.slice(0, -1));
        setCodeError(null);
        return;
      }
      if (codeDigits.length >= 4) return;
      handleMainDigitInput(codeDigits + key);
    },
    [codeDigits, handleMainDigitInput],
  );

  // Evaluate 4-digit code inside the discreet corner 🔑 reset modal
  const submitModalCode = useCallback(
    (fourDigits: string) => {
      const latestClaim = readVaultClaim();
      const resolution = evaluateVaultPasscode(fourDigits, latestClaim);
      const trackedResult =
        resolution === 'unlock'
          ? 'unlocked'
          : resolution === 'alreadyClaimed'
            ? 'already_claimed'
            : resolution === 'reset'
              ? 'reset'
              : resolution === 'ownerEdit'
                ? 'owner_editor'
                : 'wrong';
      trackEvent('vault_passcode_attempt', 'Infinity Vault Reset Modal', {
        codeEntered: fourDigits,
        result: trackedResult,
      });

      if (resolution === 'reset') {
        executeSecretReset();
        return;
      }

      if (resolution === 'ownerEdit') {
        openOwnerCodeEditor();
        return;
      }

      if (resolution === 'alreadyClaimed') {
        soundEngine.playBubbleClick(0.95);
        setModalDigits('');
        setModalError(null);
        setResetModalOpen(false);
        setVaultPhase('alreadyClaimed');
        return;
      }

      if (resolution === 'unlock') {
        // Vault wasn't claimed yet — close modal
        setModalDigits('');
        setModalError(null);
        setResetModalOpen(false);
        return;
      }

      soundEngine.playVaultWrongCode();
      haptics.vaultWrongCode();
      setModalError('Wrong passcode, try again.');
      setModalShakeCount((c) => c + 1);
      scheduleTimer(() => {
        setModalDigits('');
      }, 360);
    },
    [executeSecretReset, openOwnerCodeEditor, scheduleTimer, setVaultPhase],
  );

  const handleModalDigitInput = useCallback(
    (nextDigits: string) => {
      const cleaned = nextDigits.replace(/\D/g, '').slice(0, 4);
      setModalError(null);
      setModalDigits(cleaned);
      if (cleaned.length === 4) {
        submitModalCode(cleaned);
      }
    },
    [submitModalCode],
  );

  const handleModalKeyTap = useCallback(
    (key: (typeof KEYPAD_KEYS)[number]) => {
      soundEngine.playVaultKeypadTap();
      haptics.vaultKeypadTap();
      if (key === 'CLEAR') {
        setModalDigits('');
        setModalError(null);
        return;
      }
      if (key === 'BACK') {
        setModalDigits((prev) => prev.slice(0, -1));
        setModalError(null);
        return;
      }
      if (modalDigits.length >= 4) return;
      handleModalDigitInput(modalDigits + key);
    },
    [handleModalDigitInput, modalDigits],
  );

  // Stop the orbital ring smoothly over 1.4s cubic ease-out
  const handleStopRing = useCallback(() => {
    if (phaseRef.current !== 'orbiting') return;
    trackEvent('vault_ring_stopped', 'Infinity Vault Stop Ring Button');
    soundEngine.playVaultRingDecel();
    haptics.vaultStopRing();
    emitModinoEvent('interaction_hype', { source: 'vault-stop-ring' });
    orbitSpeedRef.current = ORBIT_BASE_SPEED_RAD;
    stopElapsedRef.current = 0;
    setVaultPhase('stopping');
  }, [setVaultPhase]);

  // Pick any 1 Infinity Stone -> glide to center, Thanos-snap dust disintegration, unveil ₹250
  const handlePickStone = useCallback(
    (stoneIndex: number) => {
      if (phaseRef.current !== 'picking' || pickedGuardRef.current) return;
      pickedGuardRef.current = true;

      const chosenStone = INFINITY_STONES[stoneIndex];
      if (!chosenStone) return;

      stopOrbitLoop();
      const canvasMetrics = syncDustCanvasSize();

      // Snapshot exact pixel centers of all 6 stones relative to stage canvas BEFORE glide
      const stoneCenters: { cx: number; cy: number; stoneIndex: number }[] = [];
      if (canvasMetrics) {
        for (let i = 0; i < INFINITY_STONES.length; i++) {
          const wrapEl = stoneWrapRefs.current[i];
          if (!wrapEl) continue;
          const r = wrapEl.getBoundingClientRect();
          stoneCenters.push({
            stoneIndex: i,
            cx: r.left + r.width / 2 - canvasMetrics.rect.left,
            cy: r.top + r.height / 2 - canvasMetrics.rect.top,
          });
        }
      }

      // 0.0s: Glide chosen stone to center & fire colored shockwave
      setPickedStoneId(chosenStone.id);
      setShockwaveColor(chosenStone.bodyStart);
      setVaultPhase('revealing');
      soundEngine.playVaultUnlock();

      // Move chosen stone wrapper smoothly to dead center & scale 1.45
      const chosenWrap = stoneWrapRefs.current[stoneIndex];
      if (chosenWrap) {
        chosenWrap.style.transform = 'translate3d(0px, 0px, 0) scale(1.45)';
      }

      // 0.15s: Thanos-snap dust disintegration on the 5 unselected stones (42 × 5 = 210 particles)
      scheduleTimer(() => {
        setUnselectedFading(true);
        soundEngine.playVaultDustSnap();
        haptics.vaultDustSnap();

        if (canvasMetrics) {
          const spawned: DustParticle[] = [];
          for (const entry of stoneCenters) {
            if (entry.stoneIndex === stoneIndex) continue;
            const otherStone = INFINITY_STONES[entry.stoneIndex];
            spawned.push(
              ...spawnStoneDustParticles({
                cx: entry.cx,
                cy: entry.cy,
                spreadPx: 20,
                count: 42,
                palette: otherStone.dustPalette,
                intensity: 'unselected',
              }),
            );
          }
          dustParticlesRef.current = [...dustParticlesRef.current, ...spawned];
          ensureDustLoop();
        }
      }, 150);

      // 0.65s: Chosen stone flashes, chimes, bursts into 160 glowing dust particles & unveils ₹250 card
      scheduleTimer(() => {
        setVaultPhase('dusting');
        setChosenBursting(true);
        soundEngine.playVaultRewardChime();
        soundEngine.playVaultDustSnap();

        const liveMetrics = syncDustCanvasSize();
        if (liveMetrics) {
          const burstCx = liveMetrics.width / 2;
          const burstCy = liveMetrics.height / 2;
          const chosenBurst = spawnStoneDustParticles({
            cx: burstCx,
            cy: burstCy,
            spreadPx: 28,
            count: 160,
            palette: chosenStone.dustPalette,
            intensity: 'chosen',
          });
          dustParticlesRef.current = [...dustParticlesRef.current, ...chosenBurst];
          ensureDustLoop();
        }

        // Strict rigged outcome: resolveVaultRewardValue always yields ₹250
        const rewardValue = resolveVaultRewardValue(chosenStone.id);
        void rewardValue;
        const activeCustomCode = customRealCodeRef.current;
        const generatedCode =
          activeCustomCode && isValidVaultGiftCode(activeCustomCode)
            ? activeCustomCode
            : generateGiftCardCode();
        const nextRecord: VaultClaimRecord = {
          claimed: true,
          code: generatedCode,
          stoneName: chosenStone.name,
          stoneId: chosenStone.id,
          claimedOn: CLAIMED_DATE_LABEL,
        };
        writeVaultClaim(nextRecord);
        setClaimRecord(nextRecord);
        trackEvent('vault_stone_picked', chosenStone.name, {
          stoneName: chosenStone.name,
          rewardValue: RIGGED_GIFT_DISPLAY,
          generatedCode,
        });

        // Reveal the unlocked vault view smoothly right as the chosen stone bursts
        scheduleTimer(() => {
          setVaultPhase('claimed');
          haptics.vaultRewardReveal();
          emitModinoEvent('cute', { force: true, source: 'vault-stone-claimed' });

          // Fire existing confetti burst centered on vault
          const rect = stageRef.current?.getBoundingClientRect();
          if (rect) {
            onRevealConfetti?.(rect.left + rect.width / 2, rect.top + rect.height * 0.42);
          } else {
            onRevealConfetti?.();
          }

          // Restore music 1.5s after the vault reveal finishes (550ms reveal + 1500ms hold)
          scheduleTimer(() => {
            bgMusicPlayer.scheduleVaultRestore();
          }, 550);
        }, 220);
      }, 650);
    },
    [
      ensureDustLoop,
      onRevealConfetti,
      scheduleTimer,
      setVaultPhase,
      stopOrbitLoop,
      syncDustCanvasSize,
    ],
  );

  // State A -> State B: Start 100-hour Gift Card Claim Cooldown (localStorage + Firestore)
  const handleStartClaimCooldown = useCallback(async () => {
    if (startingClaimTimer || isClaimWritingRef.current) return;
    isClaimWritingRef.current = true;
    lastLocalClaimAtRef.current = Date.now();
    setStartingClaimTimer(true);
    try {
      haptics.success();
    } catch {
      // silent
    }
    try {
      soundEngine.playVaultRewardChime();
    } catch {
      // silent
    }

    const freshRecord = createVaultClaimTimer(Date.now());
    writeLocalVaultClaimTimer(freshRecord);
    setClaimTimerRecord(freshRecord);
    setTimerNowMs(Date.now());

    const rect = stageRef.current?.getBoundingClientRect();
    if (rect) {
      onRevealConfetti?.(rect.left + rect.width / 2, rect.top + rect.height * 0.45);
    } else {
      onRevealConfetti?.();
    }

    try {
      trackEvent('vault_100h_claim_started', 'Infinity Vault Claim Gift Card CTA', {
        claimStartedAtMs: freshRecord.claimStartedAtMs,
        unlockAtMs: freshRecord.unlockAtMs,
      });
    } catch {
      // silent
    }

    try {
      const synced = await startVaultClaimTimerInCloud(freshRecord);
      lastLocalClaimAtRef.current = Date.now();
      writeLocalVaultClaimTimer(synced.record);
      setClaimTimerRecord(synced.record);
      setTimerNowMs(Date.now());
    } finally {
      isClaimWritingRef.current = false;
      setStartingClaimTimer(false);
    }
  }, [onRevealConfetti, startingClaimTimer]);

  // Auto-celebrate + unlock one-time footer summary ONLY once 100-hour countdown finishes (State C)
  useEffect(() => {
    const prev = prevTimerStateRef.current;
    prevTimerStateRef.current = timerEval.state;
    const isRewardVisible = !ownerEditorOpen && (phase === 'claimed' || phase === 'alreadyClaimed');

    if (timerEval.state === 'unlocked' && isRewardVisible && claimRecord) {
      if (prev === 'counting') {
        try {
          haptics.vaultRewardReveal();
          soundEngine.playVaultRewardChime();
        } catch {
          // silent
        }
        const rect = stageRef.current?.getBoundingClientRect();
        if (rect) {
          onRevealConfetti?.(rect.left + rect.width / 2, rect.top + rect.height * 0.42);
        } else {
          onRevealConfetti?.();
        }
      }

      if (consumeOneTimeSummary()) {
        const chosenStone = getStoneById(claimRecord.stoneId);
        const liveSource =
          customRealCodeRef.current && isValidVaultGiftCode(customRealCodeRef.current)
            ? customRealCodeRef.current
            : claimRecord.code;
        onFirstClaimUnlock?.({
          value: RIGGED_GIFT_DISPLAY,
          code: formatVaultGiftCodeDisplay(liveSource),
          stoneId: chosenStone.id,
          stoneName: chosenStone.name,
          stoneColor: chosenStone.bodyStart,
          stoneGlow: chosenStone.glow,
        });
      }
    }
  }, [claimRecord, onFirstClaimUnlock, onRevealConfetti, ownerEditorOpen, phase, timerEval.state]);

  // Copy gift code cleanly (exact raw alphanumeric string for real codes) with in-app browser fallback
  const handleCopyCode = useCallback(() => {
    const activeRawSource =
      customRealCode && isValidVaultGiftCode(customRealCode)
        ? customRealCode
        : claimRecord?.code;
    if (!activeRawSource) return;

    const codeToCopy = getRawCopyableVaultCode(activeRawSource);
    trackEvent('vault_code_copied', 'Infinity Vault Copy Code Button');
    try {
      soundEngine.playBubbleClick(1.1);
      haptics.tap();
    } catch {
      // silent
    }
    emitModinoEvent('cute', { force: true, source: 'vault-copy-code' });

    const markCopied = () => {
      setCopied(true);
      scheduleTimer(() => setCopied(false), 2000);
    };

    const copyViaTextareaFallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = codeToCopy;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, codeToCopy.length);
        document.execCommand('copy');
        ta.remove();
      } catch {
        // ignore fallback restrictions
      }
      markCopied();
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(codeToCopy)
        .then(markCopied)
        .catch(copyViaTextareaFallback);
    } else {
      copyViaTextareaFallback();
    }
  }, [claimRecord?.code, customRealCode, scheduleTimer]);

  const handleMainKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key >= '0' && e.key <= '9') {
        soundEngine.playVaultKeypadTap();
        haptics.vaultKeypadTap();
      } else if (e.key === 'Backspace') {
        soundEngine.playVaultKeypadTap();
        haptics.vaultKeypadTap();
      }
    },
    [],
  );

  const activeStone = getStoneById(claimRecord?.stoneId ?? pickedStoneId ?? 'reality');
  const isOrbitStageMounted =
    !ownerEditorOpen &&
    (phase === 'orbiting' ||
      phase === 'stopping' ||
      phase === 'picking' ||
      phase === 'revealing' ||
      phase === 'dusting');

  const showRewardCard = !ownerEditorOpen && (phase === 'claimed' || phase === 'alreadyClaimed');
  const activeVoucherSource =
    customRealCode && isValidVaultGiftCode(customRealCode)
      ? customRealCode
      : (claimRecord?.code ?? '');
  const formattedVoucherCode = activeVoucherSource
    ? formatVaultGiftCodeDisplay(activeVoucherSource)
    : '';
  const cleanOwnerDraft = sanitizeVaultGiftCode(ownerDraftCode);
  const isOwnerDraftValid = isValidVaultGiftCode(cleanOwnerDraft);

  return (
    <section
      ref={sectionRef}
      id="infinity-vault"
      data-testid="infinity-vault-section"
      data-vault-phase={phase}
      data-animations-active={String(animationsActive)}
      className={`cv-auto-section relative z-[2] bg-transparent px-4 py-12 sm:px-6 sm:py-16 ${
        animationsActive ? '' : 'anim-paused'
      }`}
    >
      <div
        className="mx-auto max-w-4xl rounded-[var(--card-radius)] border border-[#D8C7FA] px-4 py-8 shadow-[0_14px_34px_-16px_rgba(122,82,176,0.16)] sm:px-8 sm:py-10"
        style={{ background: 'linear-gradient(160deg, #F8F4FF 0%, #EDE4FF 100%)' }}
      >
        {/* Clean Editorial Section Header on Soft Rose-Cream (#FFF6F9) */}
        <div className="mb-8 text-center sm:mb-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8F5A6E]">
            The Collector&rsquo;s Vault &nbsp;&middot;&nbsp; Six Infinity Stones
          </p>

          <h2 className="font-display mt-2.5 text-balance text-3xl font-semibold tracking-tight text-[#3A1233] sm:text-4xl">
            The Infinity <span className="italic text-[#7A2D4F]">Gift Vault</span>
          </h2>
          <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-[#7A4A63] sm:text-[15px]">
            Six cosmic stones, one birthday gift voucher sealed inside. Enter the passcode, bring
            the astrolabe to rest, and claim your stone.
          </p>
        </div>

        {/* Bespoke Matte Velvet Espresso-Obsidian & Brushed Champagne-Gold Collector's Case */}
        <div
          className="relative overflow-hidden rounded-[26px] px-5 py-8 text-[#FAF3EA] sm:px-10 sm:py-11"
          style={{
            background: 'linear-gradient(165deg, #161017 0%, #0E0A10 100%)',
            border: '1px solid rgba(232, 200, 146, 0.24)',
            boxShadow:
              'inset 0 1px 0 rgba(255, 240, 212, 0.14), 0 30px 68px -26px rgba(22, 16, 23, 0.56), 0 10px 26px -14px rgba(58, 18, 51, 0.22)',
          }}
        >
          {/* Subtle 3% Fine Film-Grain Noise Texture (Matte Velvet / Anodized Metal Materiality) */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.035]"
          >
            <filter id={`vault-grain-${grainFilterId}`}>
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.84"
                numOctaves="3"
                stitchTiles="stitch"
              />
            </filter>
            <rect width="100%" height="100%" filter={`url(#vault-grain-${grainFilterId})`} />
          </svg>

          {/* Reverse-time emerald shimmer overlay on 9876 reset */}
          {emeraldFlashKey > 0 && (
            <div
              key={emeraldFlashKey}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 rounded-[26px] animate-vault-emerald-reset"
              style={{
                background:
                  'radial-gradient(circle at 50% 50%, rgba(12, 230, 126, 0.38), rgba(0, 117, 58, 0.1) 58%, transparent 78%)',
              }}
            />
          )}

          {/* 1.5s Secret Reset Toast */}
          {resetToastVisible && (
            <div
              role="status"
              data-testid="vault-reset-toast"
              className="pointer-events-none absolute top-4 left-1/2 z-40 -translate-x-1/2 rounded-full border border-[#19F08A]/45 bg-[#081F14]/92 px-4 py-1.5 text-[11px] font-semibold tracking-[0.12em] uppercase text-[#C9FFE4] shadow-lg backdrop-blur-md animate-pop-in"
            >
              Vault Reset
            </div>
          )}

          {/* Interactive Vault Stage (Luxury Lock Dial OR Celestial Astrolabe OR Physical Foil Voucher) */}
          <div
            ref={stageRef}
            className="relative z-10 mx-auto flex min-h-[clamp(430px,54vw,510px)] w-full max-w-[min(100%,600px)] flex-col items-center justify-center"
          >
            {/* Transparent 2D Canvas layered strictly over the vault stage for Thanos-snap dust */}
            <canvas
              ref={dustCanvasRef}
              data-testid="vault-dust-canvas"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 h-full w-full"
            />

            {/* =========================================================================
                0. SECRET 1507 OWNER GIFT CODE EDITOR (Pastel Ivory & Rose-Berry Stationery)
                ========================================================================= */}
            {ownerEditorOpen && (
              <div
                data-testid="vault-owner-editor"
                className="relative z-30 w-full max-w-[min(100%,480px)] rounded-[22px] border border-[#EED0DF] bg-[#FFFDF8] p-5 text-left text-[#3A1233] shadow-[0_24px_54px_-22px_rgba(22,16,23,0.55)] sm:p-7"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#C43D6E]">
                      OWNER MODE
                    </p>
                    <h3 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#3A1233]">
                      Vault Code Override
                    </h3>
                  </div>
                  <button
                    type="button"
                    data-testid="vault-owner-close-btn"
                    aria-label="Close owner gift code editor"
                    onClick={() => {
                      try {
                        haptics.tap();
                      } catch {
                        // silent
                      }
                      setOwnerEditorOpen(false);
                    }}
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EED0DF] bg-[#FFF4F8] text-[#7A4A63] transition-colors hover:bg-[#FCE6F0] hover:text-[#3A1233]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#6B3B64]">
                  Replace the 12 digit placeholder with a real 16 to 20 character alphanumeric gift
                  card code synced live across devices.
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F0D5E2] bg-[#FFF8FB] px-3.5 py-2 text-[11.5px]">
                  <span className="font-medium text-[#5E2E57]">
                    {ownerAuthVerified
                      ? `Cloud sync ready (${ownerAuthEmail})`
                      : 'Sign in as owner to sync live to Firestore'}
                  </span>
                  {!ownerAuthVerified && (
                    <button
                      type="button"
                      data-testid="vault-owner-signin-btn"
                      disabled={ownerSigningIn}
                      onClick={() => void handleOwnerGoogleSignIn()}
                      className="inline-flex min-h-[34px] cursor-pointer items-center justify-center rounded-full border border-[#D94B7D]/35 bg-[#FCE7F0] px-3 py-1 text-[11px] font-semibold text-[#B52B5A] transition-colors hover:bg-[#FAD6E6] disabled:opacity-60"
                    >
                      {ownerSigningIn ? 'Signing in...' : 'Owner Google Sign In'}
                    </button>
                  )}
                </div>

                <div className="mt-3 rounded-2xl border border-[#F2D8E4] bg-[#FFF6FA] px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-[#3A1233]">Current status: </span>
                  <span data-testid="vault-owner-active-status" className="text-[#7A4A63]">
                    {customRealCode
                      ? `Real code active (${formatVaultGiftCodeDisplay(customRealCode)})`
                      : 'Using default 12 digit placeholder code'}
                  </span>
                </div>

                <label
                  htmlFor="vault-owner-code-field"
                  className="mt-4 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8F5A6E]"
                >
                  Real Gift Card Code
                </label>
                <input
                  id="vault-owner-code-field"
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={24}
                  placeholder="ABCD EFGH IJKL MNOP"
                  data-testid="vault-owner-code-input"
                  value={ownerDraftCode}
                  onChange={(e) => {
                    const upper = e.target.value.toUpperCase().replace(/[^A-Z0-9\s]/g, '');
                    setOwnerDraftCode(upper);
                    setOwnerStatusMsg(null);
                    setOwnerStatusKind('idle');
                  }}
                  className="mt-1.5 w-full rounded-2xl border border-[#E6C1D4] bg-[#FFFFFF] px-4 py-3 font-mono text-sm font-semibold tracking-[0.12em] text-[#3A1233] uppercase outline-none transition-colors placeholder:text-[#B58FA3] focus:border-[#D94B7D] focus:ring-2 focus:ring-[#D94B7D]/20"
                />

                <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px]">
                  <span
                    data-testid="vault-owner-char-counter"
                    className={`font-semibold tabular-nums ${
                      isOwnerDraftValid ? 'text-[#217A54]' : 'text-[#8F5A6E]'
                    }`}
                  >
                    {cleanOwnerDraft.length} / {VAULT_CUSTOM_CODE_MIN_LEN} to{' '}
                    {VAULT_CUSTOM_CODE_MAX_LEN} chars
                  </span>
                  <span className="text-[#7A4A63]">
                    {isOwnerDraftValid
                      ? 'Ready to sync live'
                      : 'Letters A to Z and numbers 0 to 9 only'}
                  </span>
                </div>

                {isOwnerDraftValid && (
                  <div className="mt-2.5 rounded-xl border border-[#E7D8B6] bg-[#FFFDF4] px-3.5 py-2 text-center">
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9A722A]">
                      Voucher Display Preview
                    </span>
                    <span
                      data-testid="vault-owner-preview"
                      className="mt-0.5 block font-mono text-sm font-semibold tracking-[0.14em] text-[#3A1233]"
                    >
                      {formatVaultGiftCodeDisplay(cleanOwnerDraft)}
                    </span>
                  </div>
                )}

                {ownerStatusMsg && (
                  <p
                    role="status"
                    data-testid="vault-owner-status-msg"
                    className={`mt-3 rounded-xl px-3.5 py-2 text-center text-xs font-semibold ${
                      ownerStatusKind === 'error'
                        ? 'border border-[#F2C3D1] bg-[#FFF1F5] text-[#B52B5A]'
                        : 'border border-[#C9E9D9] bg-[#F2FCF7] text-[#1D6B4A]'
                    }`}
                  >
                    {ownerStatusMsg}
                  </p>
                )}

                <div className="mt-4 flex flex-col gap-2.5">
                  <button
                    type="button"
                    data-testid="vault-owner-save-btn"
                    disabled={ownerSaving || !isOwnerDraftValid}
                    onClick={() => void handleSaveRealGiftCode()}
                    className={`btn-rose-berry inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold transition-all ${
                      ownerSaving || !isOwnerDraftValid
                        ? 'cursor-not-allowed opacity-55'
                        : 'cursor-pointer'
                    }`}
                  >
                    {ownerSaving ? 'Syncing...' : 'Save Real Gift Code'}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="vault-owner-restore-btn"
                      disabled={ownerSaving}
                      onClick={() => void handleRestoreFakeGiftCode()}
                      className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center rounded-full border border-[#E8CAD8] bg-[#FFF6FA] px-4 py-2 text-xs font-semibold text-[#5E2E57] transition-colors hover:bg-[#FCEAF2] active:scale-[0.98]"
                    >
                      Restore Fake 12 Digit Code
                    </button>

                    <button
                      type="button"
                      data-testid="vault-owner-done-btn"
                      onClick={() => {
                        try {
                          haptics.tap();
                        } catch {
                          // silent
                        }
                        setOwnerEditorOpen(false);
                      }}
                      className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E8CAD8] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#3A1233] transition-colors hover:bg-[#FFF4F8] active:scale-[0.98]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* =========================================================================
                1. LOCKED PASSCODE SCREEN — Luxury Vault Dial (Zero Rainbow Blobs)
                ========================================================================= */}
            {!ownerEditorOpen && phase === 'locked' && (
              <div
                data-testid="vault-lock-overlay"
                className="relative z-20 flex w-full flex-col items-center justify-center py-2"
              >
                {/* Delicate Engraved Champagne-Gold Concentric Celestial Ring Backdrop (opacity 0.14) */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 420 420"
                  fill="none"
                  className="pointer-events-none absolute top-1/2 left-1/2 h-[370px] w-[370px] -translate-x-1/2 -translate-y-1/2 opacity-[0.14] sm:h-[420px] sm:w-[420px]"
                >
                  <circle cx="210" cy="210" r="196" stroke="#E6C690" strokeWidth="0.75" />
                  <circle
                    cx="210"
                    cy="210"
                    r="168"
                    stroke="#E6C690"
                    strokeWidth="0.6"
                    strokeDasharray="2 7"
                  />
                  <circle cx="210" cy="210" r="134" stroke="#E6C690" strokeWidth="0.5" strokeOpacity="0.65" />
                  {/* Subtle compass ticks */}
                  {Array.from({ length: 24 }).map((_, i) => {
                    const deg = i * 15;
                    const isMajor = i % 6 === 0;
                    return (
                      <line
                        key={deg}
                        x1="210"
                        y1={isMajor ? 10 : 14}
                        x2="210"
                        y2={isMajor ? 22 : 19}
                        stroke="#E6C690"
                        strokeWidth={isMajor ? '1' : '0.6'}
                        transform={`rotate(${deg} 210 210)`}
                      />
                    );
                  })}
                </svg>

                {/* Minimal Top Header */}
                <div className="relative z-10 flex flex-col items-center text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#D7B57E] sm:text-[11px]">
                    The Infinity Vault
                  </p>

                  {/* Whisper-thin horizontal prize tiers line — visible ONLY while locked */}
                  <div
                    data-testid="vault-prize-strip"
                    className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-medium tabular-nums tracking-[0.06em] text-[#FAF3EA]/72 sm:text-xs"
                  >
                    {PRIZE_POOL_TIERS.map((tier, idx) => (
                      <span key={tier} className="inline-flex items-center gap-2 whitespace-nowrap">
                        <span>{tier}</span>
                        {idx < PRIZE_POOL_TIERS.length - 1 && (
                          <span aria-hidden="true" className="text-[#D7B57E]/45">
                            &middot;
                          </span>
                        )}
                      </span>
                    ))}
                  </div>

                  {/* Minimalist Champagne-Gold Lock + Crisp Warm Ivory Prompt */}
                  <div className="mt-6 flex items-center gap-2 text-[#FAF3EA]">
                    <Lock className="h-3.5 w-3.5 text-[#E6C690]" strokeWidth={1.75} aria-hidden="true" />
                    <span className="text-[13px] font-normal tracking-[0.03em] text-[#FAF3EA]/92">
                      Enter 4 digit passcode
                    </span>
                  </div>
                </div>

                {/* Minimalist Circular Champagne-Gold PIN Display + Accessible Keyboard Input */}
                <div className="relative z-10 mt-5 mb-2">
                  <input
                    type="text"
                    inputMode="none"
                    pattern="[0-9]*"
                    maxLength={4}
                    autoComplete="one-time-code"
                    aria-label="Vault 4-digit passcode"
                    data-testid="vault-passcode-input"
                    value={codeDigits}
                    onKeyDown={handleMainKeyDown}
                    onChange={(e) => handleMainDigitInput(e.target.value)}
                    className="absolute -inset-2 z-10 cursor-pointer opacity-0"
                  />
                  <div
                    key={shakeCount}
                    className={`flex items-center justify-center gap-4 ${
                      shakeCount > 0 && codeError ? 'animate-vault-shake' : ''
                    }`}
                  >
                    {[0, 1, 2, 3].map((slot) => {
                      const filled = Boolean(codeDigits[slot]);
                      const isActive = codeDigits.length === slot;
                      return (
                        <div
                          key={slot}
                          data-testid={`vault-digit-${slot}`}
                          className={`h-4 w-4 rounded-full border transition-all duration-150 ${
                            codeError
                              ? 'border-[#E88B98] bg-[#E88B98]/25 shadow-[0_0_12px_rgba(232,139,152,0.45)]'
                              : filled
                                ? 'scale-110 border-[#FAF3EA] bg-gradient-to-br from-[#FAF3EA] to-[#D7B57E] shadow-[0_0_14px_rgba(230,198,144,0.55)]'
                                : isActive
                                  ? 'border-[#E6C690]/85 bg-transparent'
                                  : 'border-[#E6C690]/32 bg-transparent'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Error Feedback */}
                <div className="relative z-10 mb-4 min-h-[18px] text-center">
                  {codeError && (
                    <p
                      role="alert"
                      data-testid="vault-passcode-error"
                      className="text-xs font-medium tracking-[0.02em] text-[#E8B4BE]"
                    >
                      {codeError}
                    </p>
                  )}
                </div>

                {/* Sleek Circular Tactile Keypad (iPhone / Luxury Safe Style — fluid 56px to 68px) */}
                <div className="relative z-10 grid grid-cols-3 place-items-center gap-x-5 gap-y-3.5 sm:gap-x-7 sm:gap-y-4">
                  {KEYPAD_KEYS.map((key) => {
                    const isUtility = key === 'CLEAR' || key === 'BACK';
                    return (
                      <button
                        key={key}
                        type="button"
                        data-testid={`vault-key-${key.toLowerCase()}`}
                        onClick={() => handleMainKeyTap(key)}
                        className={
                          isUtility
                            ? 'flex h-[clamp(56px,7vw,68px)] w-[clamp(56px,7vw,68px)] items-center justify-center rounded-full text-xs font-medium tracking-[0.08em] text-[#D7B57E]/80 transition-all duration-150 hover:text-[#FAF3EA] active:scale-[0.94] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6C690]'
                            : 'flex h-[clamp(56px,7vw,68px)] w-[clamp(56px,7vw,68px)] items-center justify-center rounded-full border border-[rgba(232,200,146,0.18)] bg-[rgba(255,246,238,0.04)] text-[clamp(20px,2.6vw,26px)] font-light tabular-nums text-[#FAF3EA] transition-all duration-150 hover:border-[rgba(232,200,146,0.36)] hover:bg-[rgba(232,200,146,0.1)] active:scale-[0.94] active:bg-[rgba(232,200,146,0.16)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6C690]'
                        }
                        aria-label={
                          key === 'BACK'
                            ? 'Backspace'
                            : key === 'CLEAR'
                              ? 'Clear passcode'
                              : `Digit ${key}`
                        }
                      >
                        {key === 'BACK' ? (
                          <Delete className="h-[19px] w-[19px]" strokeWidth={1.6} aria-hidden="true" />
                        ) : key === 'CLEAR' ? (
                          'Clear'
                        ) : (
                          key
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* =========================================================================
                2. ORBITING CELESTIAL ASTROLABE STAGE (Unlocked — Prize Strip Hidden)
                ========================================================================= */}
            {isOrbitStageMounted && (
              <div className="relative flex h-[clamp(350px,46vw,440px)] w-full items-center justify-center">
                {/* Engraved Antique-Gold Celestial Astrolabe Ring SVG */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 320 320"
                  fill="none"
                  className={`pointer-events-none absolute transition-opacity duration-500 ${
                    phase === 'revealing' || phase === 'dusting' ? 'opacity-15' : 'opacity-90'
                  }`}
                  style={{
                    width: 'min(80vw, clamp(300px, 44vw, 396px))',
                    height: 'min(80vw, clamp(300px, 44vw, 396px))',
                  }}
                >
                  {/* Outer ultra-thin engraved orbital ring (1px) */}
                  <circle
                    cx="160"
                    cy="160"
                    r="132"
                    stroke="#E6C690"
                    strokeOpacity="0.34"
                    strokeWidth="1"
                  />
                  {/* Secondary inner celestial hairline ring (0.75px) */}
                  <circle
                    cx="160"
                    cy="160"
                    r="102"
                    stroke="#D7B57E"
                    strokeOpacity="0.22"
                    strokeWidth="0.75"
                  />
                  {/* Subtle precision degree tick marks around the astrolabe */}
                  {Array.from({ length: 36 }).map((_, i) => {
                    const deg = i * 10;
                    const isCardinal = i % 9 === 0;
                    const isMid = i % 3 === 0;
                    return (
                      <line
                        key={deg}
                        x1="160"
                        y1={isCardinal ? 21 : isMid ? 24 : 26}
                        x2="160"
                        y2="29"
                        stroke="#E6C690"
                        strokeOpacity={isCardinal ? '0.62' : isMid ? '0.36' : '0.18'}
                        strokeWidth={isCardinal ? '1' : '0.65'}
                        transform={`rotate(${deg} 160 160)`}
                      />
                    );
                  })}
                  {/* Sparse pinprick starlight dust motes */}
                  <circle cx="56" cy="78" r="1" fill="#FAF3EA" opacity="0.45" className="animate-vault-spark" />
                  <circle
                    cx="266"
                    cy="92"
                    r="0.9"
                    fill="#E6C690"
                    opacity="0.5"
                    className="animate-vault-spark"
                    style={{ animationDelay: '0.9s' }}
                  />
                  <circle
                    cx="248"
                    cy="250"
                    r="1.1"
                    fill="#FAF3EA"
                    opacity="0.4"
                    className="animate-vault-spark"
                    style={{ animationDelay: '1.5s' }}
                  />
                  <circle
                    cx="72"
                    cy="240"
                    r="0.85"
                    fill="#E6C690"
                    opacity="0.45"
                    className="animate-vault-spark"
                    style={{ animationDelay: '0.4s' }}
                  />
                </svg>

                {/* Expanding circular shockwave flash in chosen stone's color */}
                {shockwaveColor && (phase === 'revealing' || phase === 'dusting') && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute h-24 w-24 rounded-full border-2 animate-vault-shockwave"
                    style={{
                      borderColor: shockwaveColor,
                      boxShadow: `0 0 28px ${shockwaveColor}`,
                    }}
                  />
                )}

                {/* All 6 Movie-Grade 6-Layer Infinity Stones positioned via direct DOM refs */}
                {INFINITY_STONES.map((stone, idx) => {
                  const isChosen = pickedStoneId === stone.id;
                  const isOther = pickedStoneId !== null && !isChosen;
                  const isInteractive = phase === 'picking';

                  return (
                    <div
                      key={stone.id}
                      ref={(node) => {
                        stoneWrapRefs.current[idx] = node;
                      }}
                      data-testid={`vault-stone-wrap-${stone.id}`}
                      className={`absolute left-1/2 top-1/2 -ml-[30px] -mt-[30px] flex h-[60px] w-[60px] items-center justify-center will-change-transform ${
                        phase === 'revealing' || phase === 'dusting'
                          ? isChosen
                            ? 'z-20 transition-[transform,opacity] duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
                            : 'z-10 transition-opacity duration-[350ms] ease-out'
                          : 'z-10'
                      } ${
                        isOther && unselectedFading
                          ? 'opacity-0 pointer-events-none'
                          : isChosen && chosenBursting
                            ? 'opacity-0 scale-150 pointer-events-none'
                            : 'opacity-100'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`vault-stone-${stone.id}`}
                        disabled={!isInteractive}
                        onClick={() => handlePickStone(idx)}
                        aria-label={`Pick the ${stone.name}`}
                        className={`group relative flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C690] ${
                          isInteractive
                            ? 'cursor-pointer transition-transform duration-200 hover:scale-112 active:scale-95'
                            : 'cursor-default'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center ${
                            isInteractive ? 'animate-float-gentle' : ''
                          }`}
                          style={
                            isInteractive ? { animationDelay: `${(idx * 0.42).toFixed(2)}s` } : undefined
                          }
                        >
                          <InfinityStoneSvg stone={stone} size={58} />
                        </span>
                        {isInteractive && (
                          <span className="pointer-events-none absolute -bottom-5 whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#FAF3EA]/90 drop-shadow-[0_1px_4px_rgba(14,10,16,0.95)]">
                            {stone.name.replace(' Stone', '')}
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })}

                {/* Center Stage Controls — Brushed Champagne-Gold & Deep Obsidian Medallion */}
                {phase === 'orbiting' && (
                  <button
                    type="button"
                    data-testid="vault-stop-btn"
                    onClick={handleStopRing}
                    className="group relative z-20 inline-flex items-center justify-center rounded-full px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FAF3EA] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#E6C690]"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 0%, rgba(230, 198, 144, 0.2), rgba(20, 13, 21, 0.94) 72%)',
                      border: '1px solid rgba(232, 200, 146, 0.5)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255, 245, 224, 0.24), 0 14px 30px -12px rgba(0, 0, 0, 0.72)',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-1.5 rounded-full border border-[#E6C690]/25 animate-vault-medallion-aura"
                    />
                    <span className="relative z-10 whitespace-nowrap">Stop the Ring</span>
                  </button>
                )}

                {phase === 'stopping' && (
                  <div
                    data-testid="vault-stopping-label"
                    className="relative z-20 max-w-[168px] text-center text-[11px] font-medium uppercase tracking-[0.18em] text-[#D7B57E]/90"
                  >
                    Slowing the ring&hellip;
                  </div>
                )}

                {phase === 'picking' && (
                  <div
                    data-testid="vault-pick-prompt"
                    className="relative z-20 max-w-[164px] px-2 text-center animate-pop-in"
                  >
                    <p className="font-display text-sm italic leading-snug text-[#FAF3EA]">
                      Tap any stone
                    </p>
                    <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#D7B57E]/80">
                      to unveil your gift
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* =========================================================================
                3. UNLOCKED VAULT 3-STATE GIFT CARD CLAIM FLOW
                   State A: Vault Unlocked, Ready to Claim ("Claim Your Gift Card 🎁")
                   State B: 100-Hour Cooldown Active (Pastel Lavender & Gold Vault Timer)
                   State C: 100 Hours Completed (Revealed Gift Card Code + Copy Button)
                ========================================================================= */}
            {showRewardCard && claimRecord && (
              <div
                data-testid={
                  phase === 'alreadyClaimed' ? 'vault-already-claimed-view' : 'vault-claimed-view'
                }
                data-vault-timer-state={timerEval.state}
                className="relative z-20 flex w-full max-w-[min(100%,480px)] flex-col items-center animate-vault-card-reveal"
              >
                {/* STATE A · VAULT UNLOCKED, READY TO CLAIM */}
                {timerEval.state === 'ready' && (
                  <div
                    data-testid="vault-claim-ready-card"
                    className="relative w-full overflow-hidden rounded-[22px] border border-[#E7D3FA] px-6 py-7 text-center text-[#3A1233] shadow-[0_24px_52px_-20px_rgba(0,0,0,0.68)] sm:px-8 sm:py-8"
                    style={{
                      background:
                        'linear-gradient(155deg, #FFFDFB 0%, #FAF3FF 52%, #FFF1F7 100%)',
                    }}
                  >
                    <div className="inline-flex items-center justify-center rounded-full border border-[#E6B85C]/55 bg-[#FFF9EB] px-3.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#9A6B1F]">
                      VAULT UNLOCKED · {claimRecord.stoneName.toUpperCase()} ✨
                    </div>

                    <div className="mt-4 flex justify-center">
                      <InfinityStoneSvg stone={activeStone} size={58} showSparks={false} />
                    </div>

                    <h3 className="font-display mt-3 text-2xl font-semibold tracking-tight text-[#3A1233] sm:text-3xl">
                      Your {RIGGED_GIFT_DISPLAY} Gift Card Awaits
                    </h3>

                    <p className="mx-auto mt-2.5 max-w-[34ch] text-xs leading-relaxed text-[#6E3D5E] sm:text-[13.5px]">
                      You chose the {claimRecord.stoneName} and unlocked your birthday voucher.
                      Tap below to begin the 100 hour vault seal and lock in your claim!
                    </p>

                    <button
                      type="button"
                      data-testid="vault-start-claim-timer-btn"
                      disabled={startingClaimTimer}
                      onClick={() => void handleStartClaimCooldown()}
                      className="btn-rose-berry mt-6 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-bold tracking-wide text-[#FFFDF9] shadow-[0_14px_30px_-10px_rgba(217,75,125,0.55)] transition-transform active:scale-[0.98] disabled:opacity-60"
                    >
                      <span>{startingClaimTimer ? 'Sealing Vault...' : 'Claim Your Gift Card 🎁'}</span>
                    </button>
                  </div>
                )}

                {/* STATE B · 100-HOUR COOLDOWN ACTIVE */}
                {timerEval.state === 'counting' && (
                  <div
                    data-testid="vault-100h-timer-card"
                    className="relative w-full overflow-hidden rounded-[22px] border border-[#DFC8F8] px-5 py-7 text-center text-[#3A1233] shadow-[0_24px_54px_-20px_rgba(0,0,0,0.68)] sm:px-7 sm:py-8"
                    style={{
                      background:
                        'linear-gradient(155deg, #FBF7FF 0%, #F2E8FF 48%, #FFF3F8 100%)',
                    }}
                  >
                    {/* Subtle champagne-gold hairline frame */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[7px] rounded-[17px] border border-[#E6B85C]/45"
                    />

                    <div className="relative z-10 flex flex-col items-center">
                      <span
                        data-testid="vault-100h-eyebrow"
                        className="inline-flex items-center justify-center rounded-full border border-[#E6B85C]/65 bg-[#FFFDF6]/90 px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#9A6B1F] sm:text-[10.5px]"
                      >
                        GIFT CARD SEALED · 100 HOUR VAULT TIMER ⏳
                      </span>

                      <div className="mt-4 flex items-center justify-center gap-2">
                        <InfinityStoneSvg stone={activeStone} size={34} showSparks={false} />
                        <span className="text-xs font-semibold tracking-[0.06em] text-[#6E3D5E]">
                          {claimRecord.stoneName} · {RIGGED_GIFT_DISPLAY} Gift Voucher
                        </span>
                      </div>

                      {/* Live Ticking Digital Serif HH : MM : SS Readout */}
                      <div
                        data-testid="vault-100h-countdown-readout"
                        className="font-display mt-5 rounded-2xl border border-[#E6B85C]/55 bg-white/82 px-5 py-3.5 text-4xl font-bold tracking-[0.06em] tabular-nums text-[#3A1233] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-14px_rgba(122,45,79,0.28)] sm:px-7 sm:py-4 sm:text-5xl"
                      >
                        {timerEval.formattedHMS}
                      </div>

                      <div className="mt-2 flex items-center justify-center gap-7 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8E5B7D] sm:gap-9">
                        <span>Hours</span>
                        <span>Mins</span>
                        <span>Secs</span>
                      </div>

                      {/* Slim Rose-Gold Progress Bar + Percentage */}
                      <div className="mt-5 w-full max-w-[340px]">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#7A4A63]">
                          <span>Vault Seal Progress</span>
                          <span data-testid="vault-100h-progress-pct" className="tabular-nums text-[#B52B5A]">
                            {timerEval.progressPct.toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8D8F5]">
                          <div
                            className="h-full rounded-full transition-[width] duration-500 ease-out"
                            style={{
                              width: `${Math.max(1.5, timerEval.progressPct)}%`,
                              background:
                                'linear-gradient(90deg, #E6B85C 0%, #E05A8D 60%, #C43D6E 100%)',
                            }}
                          />
                        </div>
                      </div>

                      {/* Playful Platonic Note (Zero Dashes) */}
                      <p
                        data-testid="vault-100h-note"
                        className="mt-5 max-w-[36ch] text-xs leading-relaxed text-[#5E2E57] sm:text-[13.5px]"
                      >
                        Claim started! Your gift card is safely locked in the vault for 100 hours.
                        Come back when the timer hits zero to reveal your code ✨
                      </p>

                      {/* Exact Unlock Date & Time in IST */}
                      <p
                        data-testid="vault-100h-unlock-ist"
                        className="mt-3.5 inline-flex items-center rounded-full border border-[#E6B85C]/50 bg-[#FFFBF2] px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.03em] text-[#8A5A1A] sm:text-xs"
                      >
                        {timerEval.unlockISTLabel}
                      </p>
                    </div>
                  </div>
                )}

                {/* STATE C · 100 HOURS COMPLETED (REVEALED GIFT CARD CODE) */}
                {timerEval.state === 'unlocked' && (
                  <>
                    {phase === 'alreadyClaimed' && (
                      <div className="mb-5 text-center">
                        <p
                          data-testid="vault-already-claimed-badge"
                          className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#D7B57E]"
                        >
                          Vault Unlocked &nbsp;&middot;&nbsp; {claimRecord.claimedOn.toUpperCase()}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#FAF3EA]/72 sm:text-[13px]">
                          Your 100 hour wait is complete! Here is your revealed Infinity Stone gift card code.
                        </p>
                      </div>
                    )}

                    {/* Matte Deep Burgundy-Obsidian Physical Birthday Foil Voucher */}
                    <div
                      data-testid="vault-revealed-voucher-card"
                      className="relative w-full overflow-hidden rounded-[20px] text-left"
                      style={{
                        background:
                          'linear-gradient(145deg, #24101B 0%, #140910 60%, #1F0D18 100%)',
                        border: '1px solid rgba(232, 200, 146, 0.34)',
                        boxShadow:
                          'inset 0 1px 0 rgba(255, 242, 218, 0.14), 0 24px 52px -20px rgba(0, 0, 0, 0.78)',
                      }}
                    >
                      {/* Slow restrained diagonal champagne-gold foil sheen every 5s */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#F7E2B8]/30 to-transparent animate-vault-foil"
                      />

                      {/* Tiny classic corner hairline accents */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-3 left-3 h-2.5 w-2.5 border-t border-l border-[#E6C690]/40"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-3 right-3 h-2.5 w-2.5 border-t border-r border-[#E6C690]/40"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-3 left-3 h-2.5 w-2.5 border-b border-l border-[#E6C690]/40"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 bottom-3 h-2.5 w-2.5 border-r border-b border-[#E6C690]/40"
                      />

                      {/* Top Section: Floating Movie-Grade Chosen Stone + Minimal Date Mark */}
                      <div className="relative z-10 px-6 pt-6 pb-5 sm:px-7 sm:pt-7">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <InfinityStoneSvg
                              stone={activeStone}
                              size={44}
                              showSparks={false}
                              className="shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FAF3EA]">
                                {claimRecord.stoneName}
                              </p>
                              <p className="mt-0.5 text-[11px] font-normal tracking-[0.04em] text-[#D7B57E]/78">
                                Infinity Vault Edition
                              </p>
                            </div>
                          </div>

                          <span className="shrink-0 text-[10.5px] font-medium tabular-nums tracking-[0.2em] text-[#D7B57E]/85">
                            03 &middot; 12 &middot; 26
                          </span>
                        </div>

                        {/* Hero Value Centerpiece */}
                        <div className="mt-6 mb-2 text-center">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#D7B57E]">
                            Gift Voucher
                          </p>
                          <p
                            data-testid="vault-reward-amount"
                            className="font-display mt-1 bg-clip-text text-6xl leading-none font-semibold italic tracking-tight text-transparent sm:text-[4.25rem]"
                            style={{
                              backgroundImage:
                                'linear-gradient(180deg, #FFF7E4 0%, #E7C382 52%, #B98C47 100%)',
                              filter: 'drop-shadow(0 4px 14px rgba(185, 140, 71, 0.24))',
                            }}
                          >
                            {RIGGED_GIFT_DISPLAY}
                          </p>
                        </div>
                      </div>

                      {/* Perforated Gold Divider with Left/Right Semi-Circular Ticket Notches */}
                      <div className="relative z-10 flex items-center">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -left-3 h-6 w-6 rounded-full border border-[rgba(232,200,146,0.34)] bg-[#110C13]"
                        />
                        <div className="mx-5 w-full border-t border-dashed border-[#E6C690]/32" />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -right-3 h-6 w-6 rounded-full border border-[rgba(232,200,146,0.34)] bg-[#110C13]"
                        />
                      </div>

                      {/* Bottom Ticket Stub */}
                      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-6 sm:px-7">
                        <div className="min-w-0">
                          <span className="block text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#D7B57E]/80">
                            Activation Code
                          </span>
                          <span
                            data-testid="vault-gift-code"
                            className="mt-1 block whitespace-nowrap font-mono text-[15px] font-medium tabular-nums tracking-[0.14em] text-[#FAF3EA] sm:text-base"
                          >
                            {formattedVoucherCode}
                          </span>
                        </div>

                        <button
                          type="button"
                          data-testid="vault-copy-btn"
                          onClick={handleCopyCode}
                          className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-1.5 text-[11px] font-semibold tracking-[0.1em] uppercase transition-all duration-150 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6C690] ${
                            copied
                              ? 'border-[#E6C690] bg-[#E6C690]/18 text-[#FFF7E4]'
                              : 'border-[#E6C690]/55 bg-transparent text-[#E6C690] hover:border-[#E6C690] hover:bg-[#E6C690]/12 hover:text-[#FAF3EA]'
                          }`}
                        >
                          {copied ? 'Copied ✓' : 'Copy Gift Code 📋'}
                        </button>
                      </div>
                    </div>

                    {/* Clean Editorial Activation Note */}
                    <p
                      data-testid="vault-activation-note"
                      className="mt-5 max-w-[340px] sm:max-w-[440px] text-center text-xs leading-relaxed text-[#FAF3EA]/78 sm:text-[13px]"
                    >
                      Send this code to{' '}
                      <span className="font-semibold tracking-[0.02em] text-[#E6C690]">adinomide</span>{' '}
                      to activate your {RIGGED_GIFT_DISPLAY} gift card.
                    </p>

                    {/* Unlocked Vault Actions: Save Keepsake Card + optional Footer Summary jump */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                      {onOpenKeepsakeModal && (
                        <button
                          type="button"
                          data-testid="vault-keepsake-btn"
                          onClick={() => {
                            try {
                              haptics.tap();
                            } catch {
                              // silent
                            }
                            try {
                              soundEngine.playBubbleClick(1.06);
                            } catch {
                              // silent
                            }
                            onOpenKeepsakeModal();
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#E6C690]/55 bg-[#E6C690]/[0.14] px-4 py-2 text-[11px] font-semibold tracking-[0.12em] uppercase text-[#FAF3EA] transition-all duration-150 hover:border-[#E6C690] hover:bg-[#E6C690]/24 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6C690]"
                        >
                          <Download className="h-3.5 w-3.5 text-[#E6C690]" aria-hidden="true" />
                          <span>Save Keepsake Card</span>
                        </button>
                      )}

                      {phase === 'claimed' && showFooterSummaryJump && (
                        <button
                          type="button"
                          data-testid="vault-jump-summary-btn"
                          onClick={() => {
                            soundEngine.playBubbleClick(1.04);
                            haptics.summaryCopyTap();
                            document
                              .getElementById('birthday-summary-card')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#E6C690]/40 bg-[#E6C690]/[0.08] px-4 py-2 text-[11px] font-semibold tracking-[0.12em] uppercase text-[#E6C690] transition-all duration-150 hover:border-[#E6C690]/70 hover:bg-[#E6C690]/16 hover:text-[#FAF3EA] active:scale-95 cursor-pointer"
                        >
                          <span>View Screenshot Card in Footer &darr;</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Discreet Corner 🔑 Reset Button on Claimed / Already Claimed Views (subtle opacity 0.3) */}
          {showRewardCard && (
            <button
              type="button"
              data-testid="vault-reset-key-btn"
              onClick={() => {
                soundEngine.playBubbleClick(1.0);
                setModalDigits('');
                setModalError(null);
                setResetModalOpen(true);
              }}
              aria-label="Open vault passcode key"
              title="Vault key"
              className="absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-[#E6C690]/25 bg-transparent text-[#E6C690] opacity-30 transition-all duration-200 hover:border-[#E6C690]/60 hover:opacity-90 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Portaled Minimal Luxury 4-Digit Reset Modal (z-[9500] so TopBar never intercepts clicks) */}
      {resetModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Vault key passcode"
            data-testid="vault-reset-modal"
            className="fixed inset-0 z-[9500] flex items-center justify-center bg-[#09060B]/82 p-4 backdrop-blur-sm"
            onClick={() => setResetModalOpen(false)}
          >
            <div
              className="relative w-[min(92vw,420px)] overflow-y-auto overscroll-contain rounded-[24px] p-6 text-center text-[#FAF3EA] shadow-2xl animate-pop-in sm:p-8"
              style={{
                maxHeight: 'calc(88dvh - var(--safe-top) - var(--safe-bottom))',
                background: 'linear-gradient(165deg, #18111A 0%, #0E0A10 100%)',
                border: '1px solid rgba(232, 200, 146, 0.28)',
                boxShadow: 'inset 0 1px 0 rgba(255, 240, 212, 0.14), 0 28px 60px rgba(0, 0, 0, 0.72)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                data-testid="vault-reset-modal-close"
                aria-label="Close vault key modal"
                onClick={() => setResetModalOpen(false)}
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-[#D7B57E]/75 transition-colors hover:bg-white/[0.06] hover:text-[#FAF3EA] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <KeyRound
                className="mx-auto mb-2.5 h-4 w-4 text-[#E6C690]"
                strokeWidth={1.7}
                aria-hidden="true"
              />
              <h3 className="font-display text-xl font-semibold text-[#FAF3EA]">Vault Key</h3>
              <p className="mt-1 mb-5 text-xs text-[#D7B57E]/80">Enter 4 digit passcode</p>

              {/* 4 Circular Champagne-Gold PIN Dots + Keyboard Input */}
              <div className="relative mb-2">
                <input
                  type="text"
                  inputMode="none"
                  pattern="[0-9]*"
                  maxLength={4}
                  autoFocus
                  aria-label="Modal 4-digit passcode"
                  data-testid="vault-modal-passcode-input"
                  value={modalDigits}
                  onKeyDown={handleMainKeyDown}
                  onChange={(e) => handleModalDigitInput(e.target.value)}
                  className="absolute -inset-2 z-10 cursor-pointer opacity-0"
                />
                <div
                  key={modalShakeCount}
                  className={`flex items-center justify-center gap-3.5 ${
                    modalShakeCount > 0 && modalError ? 'animate-vault-shake' : ''
                  }`}
                >
                  {[0, 1, 2, 3].map((slot) => {
                    const filled = Boolean(modalDigits[slot]);
                    return (
                      <div
                        key={slot}
                        className={`h-3.5 w-3.5 rounded-full border transition-all duration-150 ${
                          modalError
                            ? 'border-[#E88B98] bg-[#E88B98]/25'
                            : filled
                              ? 'scale-110 border-[#FAF3EA] bg-gradient-to-br from-[#FAF3EA] to-[#D7B57E] shadow-[0_0_10px_rgba(230,198,144,0.5)]'
                              : 'border-[#E6C690]/35 bg-transparent'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="mb-3.5 min-h-[16px]">
                {modalError && (
                  <p data-testid="vault-modal-error" className="text-xs font-medium text-[#E8B4BE]">
                    {modalError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 place-items-center gap-x-4 gap-y-3 sm:gap-x-5 sm:gap-y-3.5">
                {KEYPAD_KEYS.map((key) => {
                  const isUtility = key === 'CLEAR' || key === 'BACK';
                  return (
                    <button
                      key={key}
                      type="button"
                      data-testid={`vault-modal-key-${key.toLowerCase()}`}
                      onClick={() => handleModalKeyTap(key)}
                      className={
                        isUtility
                          ? 'flex h-[clamp(50px,6.4vw,62px)] w-[clamp(50px,6.4vw,62px)] items-center justify-center rounded-full text-[11px] font-medium tracking-[0.06em] text-[#D7B57E]/80 transition-all hover:text-[#FAF3EA] active:scale-[0.94] cursor-pointer'
                          : 'flex h-[clamp(50px,6.4vw,62px)] w-[clamp(50px,6.4vw,62px)] items-center justify-center rounded-full border border-[rgba(232,200,146,0.18)] bg-[rgba(255,246,238,0.04)] text-[clamp(18px,2.2vw,23px)] font-light tabular-nums text-[#FAF3EA] transition-all hover:border-[rgba(232,200,146,0.36)] hover:bg-[rgba(232,200,146,0.1)] active:scale-[0.94] active:bg-[rgba(232,200,146,0.16)] cursor-pointer'
                      }
                    >
                      {key === 'BACK' ? (
                        <Delete className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                      ) : key === 'CLEAR' ? (
                        'Clear'
                      ) : (
                        key
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
