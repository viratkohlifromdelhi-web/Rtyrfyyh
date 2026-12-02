import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Sparkles } from 'lucide-react';
import {
  FLIPKART_GIFT_CARD_CODE_DISPLAY,
  FLIPKART_GIFT_CARD_CODE_RAW,
  FLIPKART_GIFT_CARD_PIN,
  INFINITY_STONES,
  ORBIT_BASE_SPEED_RAD,
  RIGGED_GIFT_DISPLAY,
  VAULT_CLAIM_RESET_EVENT,
  VAULT_STORAGE_KEY,
  buildHardcodedFlipkartClaimRecord,
  clampVaultDt,
  computeStoneOrbitPosition,
  consumeOneTimeSummary,
  getStoneById,
  readVaultClaim,
  writeVaultClaim,
  type InfinityStoneId,
  type OneTimeSummaryGiftData,
  type VaultClaimRecord,
} from '../utils/infinityVault';
import { trackEvent } from '../utils/analytics';
import { haptics } from '../utils/haptics';
import { emitModinoEvent } from '../utils/modinoBus';
import { soundEngine } from '../utils/soundEngine';
import { useInViewAnimation } from '../utils/useInViewAnimation';
import { InfinityStoneSvg } from './InfinityStoneSvg';
import { StoneDustCanvas, type DisintegrationStage } from './vault/StoneDustCanvas';

interface InfinityVaultSectionProps {
  onRevealConfetti?: (originX?: number, originY?: number) => void;
  onFirstClaimUnlock?: (summary: OneTimeSummaryGiftData) => void;
  onCodeUpdated?: (newCode: string) => void;
  onVaultReset?: () => void;
  showFooterSummaryJump?: boolean;
  onOpenKeepsakeModal?: () => void;
}

type VaultViewState = 'unclaimed' | 'disintegrating' | 'claimed';

/**
 * Crisp inline SVG Flipkart logo mark:
 * Yellow shopping-bag badge (#FFE500) with blue stylized 'f' (#2874F0)
 * + bold italic Flipkart wordmark + subtle Gift Card pill.
 */
function FlipkartGiftCardHeader() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5">
        <svg
          width="38"
          height="38"
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="shrink-0 drop-shadow-[0_4px_10px_rgba(40,116,240,0.22)]"
        >
          {/* Bag handle */}
          <path
            d="M14.5 11.5C14.5 8.18629 16.9624 5.5 20 5.5C23.0376 5.5 25.5 8.18629 25.5 11.5"
            stroke="#2874F0"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Rounded yellow shopping-bag badge */}
          <rect
            x="4.5"
            y="10.5"
            width="31"
            height="25"
            rx="7"
            fill="#FFE500"
            stroke="#F6C90E"
            strokeWidth="1.2"
          />
          {/* Subtle top sheen */}
          <path
            d="M11 12.2H29"
            stroke="#FFF9B8"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeOpacity="0.85"
          />
          {/* Stylized blue 'f' */}
          <path
            d="M23.7 15.2H21.2C19.6 15.2 18.8 16.05 18.45 17.65L17.9 20.1H22.25L21.65 22.85H17.3L15.65 30.3H12.45L14.1 22.85H11.85L12.45 20.1H14.7L15.2 17.85C15.95 14.35 18.05 12.55 21.45 12.55H24.35L23.7 15.2Z"
            fill="#2874F0"
          />
          {/* Tiny golden sparkle accent */}
          <path
            d="M29.4 16.2L30.15 18.15L32.1 18.9L30.15 19.65L29.4 21.6L28.65 19.65L26.7 18.9L28.65 18.15L29.4 16.2Z"
            fill="#2874F0"
            fillOpacity="0.72"
          />
        </svg>

        <div className="flex flex-col leading-none">
          <span
            className="text-[22px] font-black italic tracking-[-0.02em] text-[#2874F0] sm:text-[24px]"
            style={{ fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif' }}
          >
            Flipkart
          </span>
          <span className="mt-1 text-[10px] font-semibold tracking-[0.14em] uppercase text-[#8A5A6E]">
            Official Birthday eGift
          </span>
        </div>
      </div>

      <span className="inline-flex items-center gap-1 rounded-full border border-[#E7C986] bg-gradient-to-r from-[#FFF8E6] to-[#FCEEF5] px-3 py-1 text-[11px] font-bold tracking-[0.06em] text-[#6B3B58] shadow-xs">
        Gift Card ✨
      </span>
    </div>
  );
}

const DISINTEGRATION_STATUS_COPY: Record<DisintegrationStage, string> = {
  gather: 'Gathering the six cosmic stones...',
  erode: 'Dissolving into golden stardust...',
  coalesce: 'Unsealing your Flipkart Gift Card ✨',
  done: 'Gift Card Unlocked ✨',
};

export function InfinityVaultSection({
  onRevealConfetti,
  onFirstClaimUnlock,
  onVaultReset,
  showFooterSummaryJump = false,
  onOpenKeepsakeModal,
}: InfinityVaultSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const animationsActive = useInViewAnimation(sectionRef);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stoneWrapRefs = useRef<(HTMLDivElement | null)[]>([]);

  const initialClaim = readVaultClaim();
  const [claimRecord, setClaimRecord] = useState<VaultClaimRecord | null>(initialClaim);
  const [viewState, setViewState] = useState<VaultViewState>(() =>
    initialClaim?.claimed ? 'claimed' : 'unclaimed',
  );
  const [returningClaim, setReturningClaim] = useState<boolean>(() => Boolean(initialClaim?.claimed));
  const [chosenStoneId, setChosenStoneId] = useState<InfinityStoneId>(
    initialClaim?.stoneId ?? 'reality',
  );
  const [disintegrationStage, setDisintegrationStage] = useState<DisintegrationStage>('gather');
  const [handoffAngleRad, setHandoffAngleRad] = useState<number>(0);
  const [orbitRadiusPx, setOrbitRadiusPx] = useState<number>(112);

  // Separate crisp copy feedback for Card Number and PIN
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const copyCodeTimerRef = useRef<number | null>(null);
  const copyPinTimerRef = useRef<number | null>(null);

  // Smooth 60fps orbital loop refs (only runs while unclaimed & in view)
  const orbitAngleRef = useRef<number>(0);
  const bobClockRef = useRef<number>(0);
  const orbitRafRef = useRef<number | null>(null);
  const orbitLastTsRef = useRef<number>(0);

  // Measure responsive orbit radius cleanly for phone (360px) and Redmi Pad 2 Pro (800px/1280px)
  useEffect(() => {
    const updateRadius = () => {
      const stageW = stageRef.current?.clientWidth ?? 320;
      const computed = Math.max(88, Math.min(126, Math.round(stageW * 0.32)));
      setOrbitRadiusPx(computed);
    };
    updateRadius();
    window.addEventListener('resize', updateRadius, { passive: true });
    return () => window.removeEventListener('resize', updateRadius);
  }, []);

  // Cleanup copy feedback timers on unmount
  useEffect(() => {
    return () => {
      if (copyCodeTimerRef.current !== null) window.clearTimeout(copyCodeTimerRef.current);
      if (copyPinTimerRef.current !== null) window.clearTimeout(copyPinTimerRef.current);
    };
  }, []);

  // Listen for owner-only Admin Tools -> Reset Vault Claim (same tab + cross-tab storage)
  useEffect(() => {
    const handleResetSync = () => {
      const fresh = readVaultClaim();
      if (!fresh) {
        setClaimRecord(null);
        setViewState('unclaimed');
        setReturningClaim(false);
        setCopiedCode(false);
        setCopiedPin(false);
        onVaultReset?.();
      }
    };

    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === VAULT_STORAGE_KEY || ev.key === null) {
        handleResetSync();
      }
    };

    window.addEventListener(VAULT_CLAIM_RESET_EVENT, handleResetSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(VAULT_CLAIM_RESET_EVENT, handleResetSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, [onVaultReset]);

  // Smooth levitation & orbital rotation while unclaimed
  useEffect(() => {
    if (viewState !== 'unclaimed' || !animationsActive) {
      if (orbitRafRef.current !== null) {
        window.cancelAnimationFrame(orbitRafRef.current);
        orbitRafRef.current = null;
      }
      return;
    }

    orbitLastTsRef.current = 0;

    const tick = (ts: number) => {
      if (orbitLastTsRef.current === 0) {
        orbitLastTsRef.current = ts;
      }
      const dtSec = clampVaultDt(ts - orbitLastTsRef.current);
      orbitLastTsRef.current = ts;

      orbitAngleRef.current += ORBIT_BASE_SPEED_RAD * dtSec;
      bobClockRef.current += dtSec;

      for (let i = 0; i < INFINITY_STONES.length; i++) {
        const el = stoneWrapRefs.current[i];
        if (!el) continue;
        const pos = computeStoneOrbitPosition(i, orbitAngleRef.current, orbitRadiusPx);
        const bobY = Math.sin(bobClockRef.current * 2.2 + i * 1.05) * 4.5;
        el.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${(pos.y + bobY).toFixed(2)}px, 0)`;
      }

      orbitRafRef.current = window.requestAnimationFrame(tick);
    };

    orbitRafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (orbitRafRef.current !== null) {
        window.cancelAnimationFrame(orbitRafRef.current);
        orbitRafRef.current = null;
      }
    };
  }, [animationsActive, orbitRadiusPx, viewState]);

  const handleStartUnlock = useCallback(
    (stoneId: InfinityStoneId = 'reality') => {
      if (viewState !== 'unclaimed') return;
      const stone = getStoneById(stoneId);
      setChosenStoneId(stone.id);
      setHandoffAngleRad(orbitAngleRef.current);
      setDisintegrationStage('gather');
      setViewState('disintegrating');

      haptics.vaultUnlock();
      soundEngine.playBubbleClick(1.18);
      emitModinoEvent('interaction_hype', { force: true, source: 'vault-unlock-start' });
      trackEvent('vault_stone_picked', `Infinity Vault Triggered (${stone.name})`, {
        stoneId: stone.id,
        stoneName: stone.name,
      });
    },
    [viewState],
  );

  const handleDisintegrationComplete = useCallback(() => {
    const stone = getStoneById(chosenStoneId);
    const record = buildHardcodedFlipkartClaimRecord(stone.id, Date.now());
    writeVaultClaim(record);
    setClaimRecord(record);
    setReturningClaim(false);
    setViewState('claimed');

    // Durable Firestore archive event via permitted /site_visits/{sessionId}/events path
    trackEvent('vault_flipkart_claimed', 'Infinity Gift Vault Flipkart Card Claimed', {
      stoneId: stone.id,
      stoneName: stone.name,
      cardLast4: '9229',
      brand: 'Flipkart',
      permanentArchive: true,
      claimedAtMs: record.claimedAtMs,
    });

    emitModinoEvent('interaction_hype', { force: true, source: 'vault-flipkart-revealed' });

    if (stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      onRevealConfetti?.(rect.left + rect.width * 0.5, rect.top + rect.height * 0.45);
    } else {
      onRevealConfetti?.();
    }

    if (consumeOneTimeSummary()) {
      onFirstClaimUnlock?.({
        value: RIGGED_GIFT_DISPLAY,
        code: FLIPKART_GIFT_CARD_CODE_RAW,
        stoneId: stone.id,
        stoneName: stone.name,
        stoneColor: stone.aura,
        stoneGlow: stone.glow,
      });
    }
  }, [chosenStoneId, onFirstClaimUnlock, onRevealConfetti]);

  const copyTextSafely = useCallback(async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }, []);

  const handleCopyCode = useCallback(() => {
    haptics.summaryCopyTap();
    soundEngine.playBubbleClick(1.12);
    void copyTextSafely(FLIPKART_GIFT_CARD_CODE_RAW).then(() => {
      setCopiedCode(true);
      if (copyCodeTimerRef.current !== null) window.clearTimeout(copyCodeTimerRef.current);
      copyCodeTimerRef.current = window.setTimeout(() => {
        setCopiedCode(false);
        copyCodeTimerRef.current = null;
      }, 2200);
    });
    trackEvent('vault_code_copied', 'Flipkart Gift Card Code Copied', {
      cardLast4: '9229',
      brand: 'Flipkart',
    });
  }, [copyTextSafely]);

  const handleCopyPin = useCallback(() => {
    haptics.summaryCopyTap();
    soundEngine.playBubbleClick(1.2);
    void copyTextSafely(FLIPKART_GIFT_CARD_PIN).then(() => {
      setCopiedPin(true);
      if (copyPinTimerRef.current !== null) window.clearTimeout(copyPinTimerRef.current);
      copyPinTimerRef.current = window.setTimeout(() => {
        setCopiedPin(false);
        copyPinTimerRef.current = null;
      }, 2200);
    });
    trackEvent('vault_pin_copied', 'Flipkart Gift Card PIN Copied', {
      brand: 'Flipkart',
    });
  }, [copyTextSafely]);

  const activeStone = getStoneById(claimRecord?.stoneId ?? chosenStoneId);

  return (
    <section
      id="infinity-vault"
      ref={sectionRef}
      data-testid="infinity-vault-section"
      aria-labelledby="infinity-vault-heading"
      className="relative z-[2] mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 sm:py-16"
    >
      <div className="relative overflow-hidden rounded-[30px] border border-[#ECC3D6] bg-gradient-to-b from-[#FFFDF9] via-[#FFF6FA] to-[#FDECF4] p-5 shadow-[0_24px_60px_-28px_rgba(118,41,82,0.34)] sm:p-8">
        {/* Soft ambient pastel rose & champagne corner glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#F9C6DC]/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[#F8DFAC]/35 blur-3xl"
        />

        {/* Editorial Section Header */}
        <div className="relative z-10 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EBC6D8] bg-white/85 px-3.5 py-1 text-[11px] font-bold tracking-[0.14em] uppercase text-[#9A426E] shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#D89B2D]" aria-hidden="true" />
            <span>The Infinity Gift Vault</span>
          </div>

          <h2
            id="infinity-vault-heading"
            className="font-display mt-3 text-[26px] leading-tight font-bold text-[#3A1233] sm:text-[34px]"
          >
            {viewState === 'claimed'
              ? returningClaim
                ? 'Already Claimed ✨'
                : 'Your Birthday Gift Is Unlocked ✨'
              : 'Six Cosmic Stones · One Real Birthday Gift'}
          </h2>

          <p className="mx-auto mt-2 max-w-lg text-[13.5px] leading-relaxed text-[#6F4362] sm:text-[14.5px]">
            {viewState === 'claimed'
              ? 'Your Flipkart Gift Card is safely unlocked below'
              : viewState === 'disintegrating'
                ? DISINTEGRATION_STATUS_COPY[disintegrationStage]
                : 'Tap any orbiting Infinity Stone or press unlock below to dissolve the cosmic seal and reveal your gift card.'}
          </p>
        </div>

        {/* Interactive Cosmic Vault Stage OR Permanent Claimed Flipkart Card */}
        <div className="relative z-10 mt-6 sm:mt-7">
          {viewState !== 'claimed' ? (
            <div className="flex flex-col items-center">
              {/* Cosmic Velvet Chamber holding the 6 Faceted Stones & 5.2s Dust Canvas */}
              <div
                ref={stageRef}
                data-testid="vault-cosmic-stage"
                className="relative flex h-[310px] w-full max-w-[380px] items-center justify-center overflow-hidden rounded-[26px] border border-[#E5C17B]/45 bg-gradient-to-b from-[#1A0D20] via-[#130918] to-[#1E0F24] shadow-[inset_0_0_50px_rgba(243,201,105,0.12),0_20px_44px_-22px_rgba(32,12,42,0.72)] sm:h-[348px] sm:max-w-[420px]"
              >
                {/* Delicate starry backdrop */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-60"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at 22% 24%, rgba(254, 240, 138, 0.22) 0px, transparent 2px), radial-gradient(circle at 78% 30%, rgba(244, 152, 186, 0.28) 0px, transparent 2px), radial-gradient(circle at 65% 78%, rgba(191, 219, 254, 0.22) 0px, transparent 2px), radial-gradient(circle at 30% 72%, rgba(254, 240, 138, 0.2) 0px, transparent 1.5px)',
                  }}
                />

                {/* Rotating Champagne-Gold Orbital Runes (idle unclaimed state) */}
                {viewState === 'unclaimed' && (
                  <svg
                    viewBox="0 0 320 320"
                    aria-hidden="true"
                    className="pointer-events-none absolute h-[284px] w-[284px] opacity-75 sm:h-[314px] sm:w-[314px]"
                  >
                    <g
                      className="origin-center"
                      style={{
                        animation: animationsActive ? 'spin 36s linear infinite' : 'none',
                      }}
                    >
                      <circle
                        cx="160"
                        cy="160"
                        r="118"
                        fill="none"
                        stroke="#F3C969"
                        strokeOpacity="0.34"
                        strokeWidth="1.2"
                        strokeDasharray="6 7"
                      />
                      <circle
                        cx="160"
                        cy="160"
                        r="134"
                        fill="none"
                        stroke="#F8D88B"
                        strokeOpacity="0.18"
                        strokeWidth="1"
                      />
                      {[0, 60, 120, 180, 240, 300].map((deg) => (
                        <g key={deg} transform={`rotate(${deg} 160 160)`}>
                          <polygon
                            points="160,21 163.5,27 160,33 156.5,27"
                            fill="#F3C969"
                            fillOpacity="0.52"
                          />
                        </g>
                      ))}
                    </g>
                    <g
                      className="origin-center"
                      style={{
                        animation: animationsActive ? 'spin 24s linear infinite reverse' : 'none',
                      }}
                    >
                      <circle
                        cx="160"
                        cy="160"
                        r="84"
                        fill="none"
                        stroke="#F5B2CC"
                        strokeOpacity="0.24"
                        strokeWidth="1"
                        strokeDasharray="3 8"
                      />
                    </g>
                  </svg>
                )}

                {/* Center Cosmic Crest (idle unclaimed state) */}
                {viewState === 'unclaimed' && (
                  <button
                    type="button"
                    data-testid="vault-center-seal-btn"
                    onClick={() => handleStartUnlock('reality')}
                    className="group relative z-10 flex h-24 w-24 cursor-pointer flex-col items-center justify-center rounded-full border border-[#F3C969]/55 bg-gradient-to-b from-[#2E1834] to-[#1A0D20] text-center shadow-[0_0_32px_rgba(243,201,105,0.28)] transition-transform duration-200 hover:scale-105 active:scale-95"
                  >
                    <Sparkles
                      className="h-5 w-5 text-[#FDE68A] transition-transform duration-300 group-hover:rotate-12"
                      aria-hidden="true"
                    />
                    <span className="mt-1 text-[10px] font-bold tracking-[0.14em] uppercase text-[#FFF5D6]">
                      Tap Seal
                    </span>
                  </button>
                )}

                {/* 6 Interactive Multi-Layered Faceted Infinity Stones (idle unclaimed state) */}
                {viewState === 'unclaimed' &&
                  INFINITY_STONES.map((stone, idx) => {
                    const initPos = computeStoneOrbitPosition(idx, 0, orbitRadiusPx);
                    return (
                      <div
                        key={stone.id}
                        ref={(el) => {
                          stoneWrapRefs.current[idx] = el;
                        }}
                        style={{
                          transform: `translate3d(${initPos.x.toFixed(2)}px, ${initPos.y.toFixed(2)}px, 0)`,
                        }}
                        className="absolute top-1/2 left-1/2 z-10 -mt-[30px] -ml-[30px] will-change-transform"
                      >
                        <button
                          type="button"
                          data-testid={`vault-stone-${stone.id}`}
                          aria-label={`Unlock vault with ${stone.name}`}
                          onClick={() => handleStartUnlock(stone.id)}
                          className="group flex h-[60px] w-[60px] cursor-pointer items-center justify-center rounded-full transition-transform duration-200 hover:scale-115 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#FDE68A]"
                        >
                          <InfinityStoneSvg
                            stone={stone}
                            size={56}
                            showSparks={animationsActive}
                            className="drop-shadow-[0_0_12px_rgba(255,255,255,0.22)]"
                          />
                        </button>
                      </div>
                    );
                  })}

                {/* 5.2s 3-Phase Cinematic Stones-to-Dust Disintegration Canvas */}
                {viewState === 'disintegrating' && (
                  <StoneDustCanvas
                    active={true}
                    initialAngleRad={handoffAngleRad}
                    orbitRadiusPx={orbitRadiusPx}
                    chosenStoneId={chosenStoneId}
                    onPhaseChange={setDisintegrationStage}
                    onComplete={handleDisintegrationComplete}
                  />
                )}
              </div>

              {/* Stone Legend Dots + Primary Unlock Action */}
              {viewState === 'unclaimed' ? (
                <div className="mt-5 flex flex-col items-center gap-3.5">
                  <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-[#6F4362]">
                    {INFINITY_STONES.map((stone) => (
                      <button
                        key={stone.id}
                        type="button"
                        onClick={() => handleStartUnlock(stone.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBC7D9] bg-white/80 px-2.5 py-1 transition-colors hover:border-[#D94B7D]/50 hover:bg-white"
                      >
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: stone.aura,
                            boxShadow: `0 0 8px ${stone.aura}`,
                          }}
                        />
                        <span>{stone.name.replace(' Stone', '')}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    data-testid="vault-unlock-btn"
                    onClick={() => handleStartUnlock('reality')}
                    className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D94B7D] via-[#C63D72] to-[#B03468] px-7 py-2.5 text-[14px] font-bold tracking-wide text-white shadow-[0_14px_30px_-10px_rgba(198,61,114,0.62)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-105 active:scale-95"
                  >
                    <Sparkles className="h-4 w-4 text-[#FDE68A]" aria-hidden="true" />
                    <span>Unlock Gift Vault ✨</span>
                  </button>
                </div>
              ) : (
                <div
                  data-testid="vault-disintegration-status"
                  className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#E6C57D]/60 bg-white/85 px-4 py-2 text-[12.5px] font-semibold text-[#5E234E] shadow-xs"
                >
                  <span className="h-2 w-2 animate-ping rounded-full bg-[#D89B2D]" />
                  <span>{DISINTEGRATION_STATUS_COPY[disintegrationStage]}</span>
                </div>
              )}
            </div>
          ) : (
            /* Permanent Hardcoded Flipkart e-Gift Card Display (First Unlock & Every Visit Afterward) */
            <div
              data-testid="vault-claimed-card-container"
              className="mx-auto max-w-[580px] space-y-4"
            >
              {/* Permanent Status Pill */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span
                  data-testid="vault-already-claimed-badge"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D8B464]/55 bg-gradient-to-r from-[#FFF9E8] to-[#FFF2F8] px-3.5 py-1 text-[12px] font-bold text-[#6E3659] shadow-xs"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#D59624]" aria-hidden="true" />
                  <span>Already Claimed ✨</span>
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ECC6D8] bg-white/85 px-3 py-1 text-[11.5px] font-semibold text-[#7A4B6C]">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeStone.aura }}
                  />
                  <span>Unlocked via {activeStone.name}</span>
                </span>
              </div>

              {/* Luxury Pastel-Harmonized Flipkart Gift Card */}
              <div
                data-testid="vault-flipkart-gift-card"
                className="relative overflow-hidden rounded-[26px] border-2 border-[#E6C47B]/75 bg-gradient-to-br from-[#FFFDF7] via-[#FFF9EE] to-[#FCEFF6] p-4 shadow-[0_22px_50px_-20px_rgba(142,58,104,0.34)] sm:p-6"
              >
                {/* Decorative champagne shimmer corner ribbon */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-16 -right-16 h-44 w-44 rounded-full bg-[#FFE500]/18 blur-2xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-[#2874F0]/10 blur-2xl"
                />

                <div className="relative z-10 space-y-4 sm:space-y-5">
                  {/* Inline SVG Flipkart Logo Mark & Gift Card Pill */}
                  <FlipkartGiftCardHeader />

                  {/* Divider */}
                  <div className="h-px w-full bg-gradient-to-r from-transparent via-[#E6C47B]/65 to-transparent" />

                  {/* Card Number Block */}
                  <div className="rounded-2xl border border-[#EAD0A2]/70 bg-white/92 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] sm:p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold tracking-[0.14em] uppercase text-[#8E5B74]">
                          Gift Card Number
                        </p>
                        <p
                          data-testid="vault-flipkart-code"
                          className="mt-1 select-all whitespace-nowrap font-mono text-[15px] font-extrabold tracking-[0.07em] tabular-nums text-[#2A1026] min-[390px]:text-[17px] min-[390px]:tracking-[0.09em] sm:text-[18.5px] sm:tracking-[0.08em]"
                        >
                          {FLIPKART_GIFT_CARD_CODE_DISPLAY}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid="vault-copy-code-btn"
                        onClick={handleCopyCode}
                        className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-bold transition-all active:scale-95 ${
                          copiedCode
                            ? 'border border-[#10B981]/50 bg-[#ECFDF5] text-[#047857]'
                            : 'bg-gradient-to-r from-[#2874F0] to-[#1D5FD1] text-white shadow-[0_10px_22px_-8px_rgba(40,116,240,0.6)] hover:brightness-105'
                        }`}
                      >
                        {copiedCode ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copied! ✨</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy Code 📋</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* PIN Block */}
                  <div className="rounded-2xl border border-[#EAD0A2]/70 bg-white/92 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold tracking-[0.14em] uppercase text-[#8E5B74]">
                          Gift Card PIN
                        </p>
                        <p
                          data-testid="vault-flipkart-pin"
                          className="mt-1 select-all font-mono text-[20px] font-extrabold tracking-[0.22em] tabular-nums text-[#2A1026] sm:text-[22px]"
                        >
                          {FLIPKART_GIFT_CARD_PIN}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid="vault-copy-pin-btn"
                        onClick={handleCopyPin}
                        className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-bold transition-all active:scale-95 ${
                          copiedPin
                            ? 'border border-[#10B981]/50 bg-[#ECFDF5] text-[#047857]'
                            : 'border border-[#D9A738]/60 bg-gradient-to-r from-[#FFE500] to-[#FAD824] text-[#1D3E8A] shadow-[0_10px_20px_-10px_rgba(217,167,56,0.65)] hover:brightness-102'
                        }`}
                      >
                        {copiedPin ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copied! ✨</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy PIN 📋</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Redemption Note */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#784A69]">
                    <span>Redeem inside Flipkart App · My Account · Gift Cards</span>
                    <span className="font-semibold text-[#5E234E]">Saved Forever ✨</span>
                  </div>
                </div>
              </div>

              {showFooterSummaryJump && onOpenKeepsakeModal && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={onOpenKeepsakeModal}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EBC6D8] bg-white/85 px-4 py-2 text-[12px] font-semibold text-[#5E234E] transition-colors hover:border-[#D94B7D]/50 hover:bg-white"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#D89B2D]" aria-hidden="true" />
                    <span>Open Birthday Keepsake Card ✨</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
