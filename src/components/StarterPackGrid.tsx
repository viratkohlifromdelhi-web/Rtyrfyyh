import { useState, type CSSProperties } from 'react';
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

const SPARKLE_OFFSETS = [
  { sx: '-50px', sy: '-78px', sr: '-25deg', color: '#E04D92', delay: '0ms' },
  { sx: '-16px', sy: '-98px', sr: '-10deg', color: '#FFE27A', delay: '35ms' },
  { sx: '20px', sy: '-92px', sr: '14deg', color: '#A584F8', delay: '20ms' },
  { sx: '52px', sy: '-72px', sr: '26deg', color: '#FF8FC2', delay: '50ms' },
  { sx: '-34px', sy: '-52px', sr: '-18deg', color: '#9A7CE8', delay: '65ms' },
  { sx: '36px', sy: '-56px', sr: '20deg', color: '#F4B936', delay: '45ms' },
];

function StarterPackIcon({ icon }: { icon: StarterPackCard['icon'] }) {
  const iconClass = 'starter-pack-icon h-[40px] w-[40px] transition-transform duration-300 group-hover:scale-105';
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

function InteractiveStarterCard({ card }: { card: StarterPackCard }) {
  const [showBonus, setShowBonus] = useState(false);
  const [bouncing, setBouncing] = useState(false);
  const [sparkles, setSparkles] = useState<SparkleBurstItem[]>([]);

  const handleTap = () => {
    haptics.tap();
    soundEngine.playBubbleClick(showBonus ? 0.94 : 1.12);
    emitModinoEvent('friends_and_banter');
    setShowBonus((prev) => !prev);
    setBouncing(true);
    window.setTimeout(() => setBouncing(false), 260);

    const stamp = Date.now();
    const batch = SPARKLE_OFFSETS.map((o, idx) => ({
      id: `${card.id}-${stamp}-${idx}`,
      ...o,
    }));
    setSparkles(batch);
    window.setTimeout(() => {
      setSparkles((curr) => (curr === batch ? [] : curr));
    }, 900);
  };

  return (
    <div
      data-testid={`starter-pack-card-${card.id}`}
      className="starter-pack-card relative shrink-0 snap-start"
    >
      {/* Animated sparkle burst on tap */}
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
                className="animate-sparkle-pop absolute -top-3 -left-3"
              >
                <SparkleStarSvg className="h-5 w-5" />
              </span>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={handleTap}
        aria-pressed={showBonus}
        className={`starter-pack-card-btn group flex h-full w-full flex-col justify-between rounded-[22px] border border-[#ECD6EA] bg-[#FFFDF8] p-4 text-left shadow-[0_12px_28px_-16px_rgba(59,21,53,0.18)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-16px_rgba(194,55,126,0.26)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#C2377E] ${
          bouncing ? 'scale-[0.96]' : 'scale-100'
        }`}
      >
        <div>
          {/* Crisp compact pastel SVG badge — NO oversized frame */}
          <div
            className={`starter-pack-badge flex h-[52px] w-[52px] items-center justify-center rounded-2xl border border-[#3B1535]/6 ${card.bgClass}`}
          >
            <StarterPackIcon icon={card.icon} />
          </div>

          <h3 className="starter-pack-title font-display mt-3 text-[15.5px] leading-snug font-semibold text-[#3B1535]">
            {card.title}
          </h3>
          <p className="starter-pack-desc mt-1.5 text-[12.5px] leading-relaxed text-[#572B50]">
            {card.description}
          </p>
        </div>

        <div className="starter-pack-footer mt-3.5 border-t border-[#3B1535]/10 pt-2.5">
          {showBonus ? (
            <p className={`starter-pack-bonus animate-pop-in text-[12px] font-semibold leading-relaxed ${card.accentClass}`}>
              {card.bonusQuip}
            </p>
          ) : (
            <span className="starter-pack-hint inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#8C4D7F]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Tap for a little extra
            </span>
          )}
        </div>
      </button>
    </div>
  );
}

export function StarterPackGrid() {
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
          <p className="text-sm text-[#6B3B64]">
            Tap any card for a little extra
          </p>
        </div>

        <div
          data-testid="starter-pack-grid"
          className="starter-pack-track mt-7"
        >
          {MORGAN_STARTER_PACK.map((card) => (
            <InteractiveStarterCard key={card.id} card={card} />
          ))}
        </div>
      </div>
    </section>
  );
}
