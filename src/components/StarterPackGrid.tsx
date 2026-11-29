import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Sparkles } from 'lucide-react';
import { MORGAN_STARTER_PACK, type StarterPackCard } from '../data/celebrationData';
import {
  RainbowShadesDoodle,
  RibbonCrownDoodle,
  RulerSparkleDoodle,
  SparkleStarSvg,
  TrophyDoodle,
} from './DoodleSvgs';
import { haptics } from '../utils/haptics';
import { emitModinoEvent } from '../utils/modinoBus';
import { soundEngine } from '../utils/soundEngine';

interface SparkleBurstItem {
  id: string;
  sx: string;
  sy: string;
  sr: string;
  color: string;
  delay: string;
}

interface CollectibleCardTheme {
  id: string;
  background: string;
  borderColor: string;
  shadow: string;
  pillBg: string;
  pillText: string;
  itemTagColor: string;
  cornerSparkleColor: string;
  meterFill: string;
  dotActiveBg: string;
  statusLabel: string;
  meterPct: number;
  meterLabel: string;
}

const COLLECTIBLE_THEMES: readonly CollectibleCardTheme[] = [
  {
    // Card 1: Warm Buttercream Yellow (Hero Signature Card)
    id: 'buttercream',
    background: 'linear-gradient(155deg, #FFF9DF 0%, #FFEFC2 100%)',
    borderColor: '#EBD083',
    shadow: '0 12px 26px rgba(214, 169, 64, 0.16)',
    pillBg: '#FDE7A6',
    pillText: '#8A5C10',
    itemTagColor: '#8A5C10',
    cornerSparkleColor: '#D9A12B',
    meterFill: 'linear-gradient(90deg, #E6B85C 0%, #D99B26 100%)',
    dotActiveBg: '#D99B26',
    statusLabel: '100% ESSENTIAL',
    meterPct: 100,
    meterLabel: 'Vibe Check · 100%',
  },
  {
    // Card 2: Soft Blush Rose
    id: 'blush-rose',
    background: 'linear-gradient(155deg, #FFF0F6 0%, #FFDCEB 100%)',
    borderColor: '#F2B5CE',
    shadow: '0 12px 26px rgba(217, 75, 125, 0.14)',
    pillBg: '#FBD0E2',
    pillText: '#A82455',
    itemTagColor: '#A82455',
    cornerSparkleColor: '#D94B7D',
    meterFill: 'linear-gradient(90deg, #F07AA5 0%, #D94B7D 100%)',
    dotActiveBg: '#D94B7D',
    statusLabel: 'CERTIFIED',
    meterPct: 98,
    meterLabel: 'Smol Energy · 98%',
  },
  {
    // Card 3: Warm Peach Apricot
    id: 'peach-apricot',
    background: 'linear-gradient(155deg, #FFF3E6 0%, #FFE1C7 100%)',
    borderColor: '#F2C19B',
    shadow: '0 12px 26px rgba(217, 124, 67, 0.14)',
    pillBg: '#FDD5B4',
    pillText: '#9C491A',
    itemTagColor: '#9C491A',
    cornerSparkleColor: '#D97C43',
    meterFill: 'linear-gradient(90deg, #F3A26D 0%, #D97C43 100%)',
    dotActiveBg: '#D97C43',
    statusLabel: 'ICONIC',
    meterPct: 100,
    meterLabel: 'Rarity · Legendary ✨',
  },
  {
    // Card 4: Soft Lilac Blossom
    id: 'lilac-blossom',
    background: 'linear-gradient(155deg, #F6F0FF 0%, #E8DCFF 100%)',
    borderColor: '#D3BDF7',
    shadow: '0 12px 26px rgba(133, 96, 196, 0.14)',
    pillBg: '#DFCEFC',
    pillText: '#5C3699',
    itemTagColor: '#5C3699',
    cornerSparkleColor: '#8560C4',
    meterFill: 'linear-gradient(90deg, #B692F6 0%, #8560C4 100%)',
    dotActiveBg: '#8560C4',
    statusLabel: 'NON NEGOTIABLE',
    meterPct: 100,
    meterLabel: 'Loyalty · 100%',
  },
  {
    // Card 5: Honey Champagne Cream
    id: 'honey-champagne',
    background: 'linear-gradient(155deg, #FFF6E0 0%, #FDE5BC 100%)',
    borderColor: '#E9C483',
    shadow: '0 12px 26px rgba(199, 142, 48, 0.15)',
    pillBg: '#FBD89C',
    pillText: '#875313',
    itemTagColor: '#875313',
    cornerSparkleColor: '#C78E30',
    meterFill: 'linear-gradient(90deg, #EBC06D 0%, #C78E30 100%)',
    dotActiveBg: '#C78E30',
    statusLabel: 'DAILY RITUAL',
    meterPct: 97,
    meterLabel: 'Chaos Level · 97%',
  },
  {
    // Card 6: Soft Pastel Mint Cream
    id: 'mint-cream',
    background: 'linear-gradient(155deg, #EFFAF3 0%, #D9F2E2 100%)',
    borderColor: '#ABDCC0',
    shadow: '0 12px 26px rgba(37, 102, 68, 0.12)',
    pillBg: '#C8EDD6',
    pillText: '#256644',
    itemTagColor: '#256644',
    cornerSparkleColor: '#2E8055',
    meterFill: 'linear-gradient(90deg, #6BC495 0%, #256644 100%)',
    dotActiveBg: '#256644',
    statusLabel: 'SIGNATURE',
    meterPct: 96,
    meterLabel: 'Aura · Pure Gold ✨',
  },
] as const;

const MEDALLION_SPARKLE_OFFSETS = [
  { sx: '-34px', sy: '-32px', sr: '-22deg', color: '#D94B7D', delay: '0ms' },
  { sx: '0px', sy: '-44px', sr: '-8deg', color: '#E6B85C', delay: '30ms' },
  { sx: '36px', sy: '-30px', sr: '18deg', color: '#9A7CE8', delay: '20ms' },
  { sx: '44px', sy: '8px', sr: '26deg', color: '#E88DB0', delay: '45ms' },
  { sx: '-38px', sy: '12px', sr: '-16deg', color: '#F0BD52', delay: '55ms' },
];

function StarterPackIcon({ icon }: { icon: StarterPackCard['icon'] }) {
  const iconClass =
    'starter-pack-icon h-[36px] w-[36px] transition-transform duration-300 group-hover:scale-105';
  switch (icon) {
    case 'ribbonCrown':
      return <RibbonCrownDoodle className={iconClass} />;
    case 'rulerSparkle':
      return <RulerSparkleDoodle className={iconClass} />;
    case 'rainbowShades':
      return <RainbowShadesDoodle className={iconClass} />;
    case 'trophy':
      return <TrophyDoodle className={iconClass} />;
  }
}

interface InteractiveStarterCardProps {
  card: StarterPackCard;
  index: number;
  theme: CollectibleCardTheme;
}

function InteractiveStarterCard({ card, index, theme }: InteractiveStarterCardProps) {
  const [showBonus, setShowBonus] = useState(false);
  const [popKey, setPopKey] = useState(0);
  const [sparkles, setSparkles] = useState<SparkleBurstItem[]>([]);

  const itemNumber = `ITEM ${String(index + 1).padStart(2, '0')}`;

  const handleTap = () => {
    try {
      haptics.tap();
    } catch {
      // Ignore unsupported haptic devices
    }
    soundEngine.playBubbleClick(showBonus ? 0.94 : 1.12);
    emitModinoEvent('friends_and_banter');
    setShowBonus((prev) => !prev);
    setPopKey((k) => k + 1);

    const stamp = Date.now();
    const batch = MEDALLION_SPARKLE_OFFSETS.map((o, idx) => ({
      id: `${card.id}-${stamp}-${idx}`,
      ...o,
    }));
    setSparkles(batch);
    window.setTimeout(() => {
      setSparkles((curr) => (curr === batch ? [] : curr));
    }, 850);
  };

  return (
    <div
      data-testid={`starter-pack-card-${card.id}`}
      data-card-theme={theme.id}
      className="starter-pack-card relative shrink-0 snap-start"
    >
      <button
        key={popKey > 0 ? `pop-${popKey}` : 'idle'}
        type="button"
        onClick={handleTap}
        aria-pressed={showBonus}
        className={`starter-pack-card-btn group relative flex h-full w-full flex-col justify-between overflow-hidden text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#C2377E] ${
          popKey > 0 ? 'starter-pack-tap-pop' : ''
        }`}
        style={{
          background: theme.background,
          border: `1.5px solid ${theme.borderColor}`,
          boxShadow: theme.shadow,
        }}
      >
        {/* Soft diagonal translucent cream corner sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 94% 6%, rgba(255, 253, 249, 0.72) 0%, rgba(255, 253, 249, 0) 56%)',
          }}
        />

        {/* Delicate handmade stationery foil sparkle accent */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[54px] right-4 opacity-50"
          style={{ color: theme.cornerSparkleColor }}
        >
          <SparkleStarSvg className="h-3 w-3" />
        </span>

        {/* Top content block */}
        <div className="relative z-10 w-full">
          {/* Top Collectible Header Row */}
          <div className="starter-pack-header-row flex items-center justify-between gap-2">
            <span
              className="starter-pack-item-tag font-mono font-bold tracking-[0.11em] uppercase"
              style={{ color: theme.itemTagColor }}
            >
              {itemNumber}
            </span>
            <span
              className="starter-pack-status-pill inline-flex items-center rounded-full font-bold tracking-[0.07em] uppercase whitespace-nowrap"
              style={{
                backgroundColor: theme.pillBg,
                color: theme.pillText,
              }}
            >
              {theme.statusLabel}
            </span>
          </div>

          {/* Elevated Frosted Circular Medallion + Medallion Sparkle Burst */}
          <div className="relative mt-3.5 inline-flex items-center">
            <div
              className="starter-pack-badge relative flex items-center justify-center rounded-full"
              style={{
                background: 'rgba(255, 253, 249, 0.78)',
                border: '1.5px solid rgba(255, 255, 255, 0.9)',
                boxShadow: '0 6px 14px rgba(58, 18, 51, 0.08)',
              }}
            >
              <StarterPackIcon icon={card.icon} />

              {/* Sparkle burst anchored right around the icon medallion */}
              {sparkles.length > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-1/2 z-40"
                >
                  {sparkles.map((s) => {
                    const style = {
                      '--sx': s.sx,
                      '--sy': s.sy,
                      '--sr': s.sr,
                      animationDelay: s.delay,
                      color: s.color,
                    } as CSSProperties;
                    return (
                      <span
                        key={s.id}
                        style={style}
                        className="animate-sparkle-pop absolute -top-2.5 -left-2.5"
                      >
                        <SparkleStarSvg className="h-4 w-4" />
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Gentle floating sparkle beside medallion */}
            <SparkleStarSvg
              aria-hidden="true"
              className="ml-2 h-3.5 w-3.5 opacity-70 transition-transform duration-300 group-hover:scale-115 group-hover:rotate-12"
              style={{ color: theme.cornerSparkleColor }}
            />
          </div>

          {/* Expressive Deep Plum Title & Readable Soft Muted Plum Description */}
          <h3 className="starter-pack-title font-display font-bold text-[#3A1233]">
            {card.title}
          </h3>
          <p className="starter-pack-desc text-[#5F344D]">
            {card.description}
          </p>
        </div>

        {/* Playful Bottom Footer Strip with Hairline Dotted Divider & Collectible Meter */}
        <div
          className="starter-pack-footer relative z-10 w-full"
          style={{ borderTop: '1px dashed rgba(58, 18, 51, 0.14)' }}
        >
          {showBonus ? (
            <p
              className="starter-pack-bonus animate-pop-in font-semibold"
              style={{ color: theme.pillText }}
            >
              {card.bonusQuip}
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="starter-pack-meter-label font-semibold"
                  style={{ color: theme.pillText }}
                >
                  {theme.meterLabel}
                </span>
                <span className="starter-pack-hint inline-flex items-center gap-1 font-medium text-[#7A4A63]">
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Tap card
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/65">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${theme.meterPct}%`,
                    background: theme.meterFill,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </button>
    </div>
  );
}

export function StarterPackGrid() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const syncActiveDot = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.querySelectorAll<HTMLElement>('.starter-pack-card'));
    if (cards.length === 0) return;

    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    if (maxScroll <= 2) {
      setActiveIndex(0);
      return;
    }

    // If scrolled right to the end, highlight the last card cleanly
    if (track.scrollLeft >= maxScroll - 8) {
      setActiveIndex(cards.length - 1);
      return;
    }

    const trackLeft = track.scrollLeft;
    let closestIdx = 0;
    let minDist = Number.POSITIVE_INFINITY;
    cards.forEach((card, idx) => {
      const dist = Math.abs(card.offsetLeft - track.offsetLeft - trackLeft);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = idx;
      }
    });
    setActiveIndex(closestIdx);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let rafId: number | null = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncActiveDot();
      });
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      track.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [syncActiveDot]);

  const scrollToCard = (idx: number) => {
    const track = trackRef.current;
    if (!track) return;
    const cards = track.querySelectorAll<HTMLElement>('.starter-pack-card');
    const target = cards[idx];
    if (!target) return;
    try {
      haptics.tap();
    } catch {
      // Ignore unsupported haptic devices
    }
    setActiveIndex(idx);
    track.scrollTo({
      left: Math.max(0, target.offsetLeft - track.offsetLeft - 4),
      behavior: 'smooth',
    });
  };

  return (
    <section
      id="starter-pack"
      className="cv-auto-section relative z-[2] scroll-mt-16 bg-transparent py-14 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 text-center md:flex-row md:items-end md:justify-between md:text-left">
          <div>
            <p className="text-sm font-semibold text-[#C2377E]">
              Inside Jokes
            </p>
            <h2 className="font-display mt-1.5 text-balance text-3xl font-semibold tracking-tight text-[#3B1535] sm:text-4xl lg:text-5xl">
              The Morgan Starter Pack
            </h2>
          </div>
          <p className="text-sm text-[#7A4A63]">
            Tap any card for a little extra
          </p>
        </div>

        <div
          ref={trackRef}
          data-testid="starter-pack-grid"
          className="starter-pack-track mt-7"
        >
          {MORGAN_STARTER_PACK.map((card, idx) => (
            <InteractiveStarterCard
              key={card.id}
              card={card}
              index={idx}
              theme={COLLECTIBLE_THEMES[idx % COLLECTIBLE_THEMES.length]}
            />
          ))}
        </div>

        {/* Interactive Pastel Scroll Indicator Pills & Subtle Swipe Cue */}
        <div
          data-testid="starter-pack-dots"
          className="mt-3.5 flex flex-wrap items-center justify-center gap-3"
        >
          <div className="flex items-center gap-2" role="tablist" aria-label="Starter pack cards">
            {MORGAN_STARTER_PACK.map((card, idx) => {
              const theme = COLLECTIBLE_THEMES[idx % COLLECTIBLE_THEMES.length];
              const isActive = idx === activeIndex;
              return (
                <button
                  key={card.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`View ${card.title}`}
                  data-testid={`starter-pack-dot-${idx}`}
                  onClick={() => scrollToCard(idx)}
                  className="h-2 cursor-pointer rounded-full border-0 p-0 transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D]"
                  style={{
                    width: isActive ? '24px' : '8px',
                    backgroundColor: isActive ? theme.dotActiveBg : 'rgba(217, 75, 125, 0.24)',
                  }}
                />
              );
            })}
          </div>
          <span className="starter-pack-swipe-cue text-[12px] font-medium text-[#7A4A63]">
            Swipe cards ✨
          </span>
        </div>
      </div>
    </section>
  );
}
