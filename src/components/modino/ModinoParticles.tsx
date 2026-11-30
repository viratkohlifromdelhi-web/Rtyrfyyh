import React from 'react';
import type { ModinoCustomParticle } from './modinoTypes';

interface ModinoParticlesProps {
  particles: readonly ModinoCustomParticle[];
}

export const ModinoParticles: React.FC<ModinoParticlesProps> = ({ particles }) => {
  if (particles.length === 0) return null;

  return (
    /* GPU-accelerated burst particles (hug-wave confetti, snack crumbs, crown unlock) */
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
  );
};
