import React from 'react';
import type { ModinoCatchStar, ModinoCustomParticle } from './modinoTypes';

interface ModinoParticlesProps {
  particles: readonly ModinoCustomParticle[];
  catchStars: readonly ModinoCatchStar[];
  onPopStar: (star: ModinoCatchStar) => void;
}

export const ModinoParticles: React.FC<ModinoParticlesProps> = ({
  particles,
  catchStars,
  onPopStar,
}) => {
  return (
    <>
      {/* GPU-accelerated burst particles (hug-wave confetti, snack crumbs, crown unlock, star pops) */}
      {particles.length > 0 && (
        <div
          data-testid="modino-custom-particles"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 overflow-visible"
        >
          {particles.map((p) => (
            <span
              key={p.id}
              className="animate-modino-action-particle absolute select-none"
              style={
                {
                  left: `${p.x}px`,
                  top: `${p.y}px`,
                  fontSize: `${p.sizePx}px`,
                  color: p.color,
                  '--ap-dx': `${p.dx}px`,
                  '--ap-dy': `${p.dy}px`,
                  '--ap-rot': `${p.rotateDeg}deg`,
                  '--ap-dur': `${p.durationMs}ms`,
                  '--ap-delay': `${p.delayMs}ms`,
                } as React.CSSProperties
              }
            >
              {p.symbol}
            </span>
          ))}
        </div>
      )}

      {/* Interactive Catch-the-Stars mini-game targets (5 golden stars around Modino for 7s) */}
      {catchStars.length > 0 && (
        <div
          data-testid="modino-catch-stars-layer"
          className="pointer-events-none absolute inset-0 z-40 overflow-visible"
        >
          {catchStars.map((star) =>
            star.popped ? null : (
              <button
                key={star.id}
                type="button"
                data-testid="modino-catch-star"
                aria-label="Catch golden star"
                onClick={(e) => {
                  e.stopPropagation();
                  onPopStar(star);
                }}
                className="animate-modino-star-float pointer-events-auto absolute flex cursor-pointer items-center justify-center rounded-full border border-amber-300/90 bg-gradient-to-br from-amber-100 via-yellow-200 to-amber-300 shadow-[0_6px_18px_rgba(245,158,11,0.45)] transition-transform duration-150 hover:scale-115 active:scale-90"
                style={{
                  left: `${star.x}px`,
                  top: `${star.y}px`,
                  width: `${star.size}px`,
                  height: `${star.size}px`,
                  animationDelay: `${star.delayMs}ms`,
                }}
              >
                <span className="text-[18px] leading-none" aria-hidden="true">
                  ⭐
                </span>
              </button>
            ),
          )}
        </div>
      )}
    </>
  );
};
