import { useEffect, useRef } from 'react';
import {
  DISINTEGRATION_PHASE1_END_MS,
  DISINTEGRATION_PHASE2_END_MS,
  DISINTEGRATION_TOTAL_MS,
  INFINITY_STONES,
  clampVaultDt,
  computeStoneOrbitPosition,
  spawnStoneDustParticles,
  stepDustParticles,
  type DustParticle,
  type InfinityStoneId,
} from '../../utils/infinityVault';
import { haptics } from '../../utils/haptics';
import { soundEngine } from '../../utils/soundEngine';

export type DisintegrationStage = 'gather' | 'erode' | 'coalesce' | 'done';

interface StoneDustCanvasProps {
  active: boolean;
  initialAngleRad: number;
  orbitRadiusPx: number;
  chosenStoneId: InfinityStoneId | null;
  onPhaseChange?: (stage: DisintegrationStage) => void;
  onComplete: () => void;
}

function easeInOutCubic(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - u, 4);
}

/**
 * Subtle Web Audio crystal-dissolve shimmer that strictly respects soundEngine mute state.
 * Fails silently on restricted/autoplay-locked devices without ever interrupting visuals.
 */
function playCrystalDissolveShimmer(): () => void {
  const stopNodes: Array<() => void> = [];
  try {
    if (!soundEngine.isEnabled()) return () => {};
    const ctx = soundEngine.getAudioContext();
    if (!ctx) return () => {};
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.065, now + 0.7);
    master.gain.setValueAtTime(0.065, now + 3.6);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 5.15);
    master.connect(ctx.destination);

    // Shimmering crystalline harmonic chord (D5, F#5, A5, C#6, E6)
    const freqs = [587.33, 739.99, 880.0, 1108.73, 1318.51];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const startAt = now + idx * 0.16;
      osc.frequency.setValueAtTime(freq * 0.985, startAt);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, now + 4.8);

      g.gain.setValueAtTime(0.0001, startAt);
      g.gain.linearRampToValueAtTime(0.18 / freqs.length, startAt + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 5.05);

      osc.connect(g);
      g.connect(master);
      osc.start(startAt);
      osc.stop(now + 5.15);
      stopNodes.push(() => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // already stopped
        }
      });
    });

    // Soft filtered crystalline dust breeze during Phase 2 erosion (1.4s -> 4.3s)
    const bufferLen = Math.floor(ctx.sampleRate * 3.1);
    const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferLen; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now + 1.35);
    filter.frequency.exponentialRampToValueAtTime(4200, now + 3.9);
    filter.Q.setValueAtTime(2.6, now + 1.35);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now + 1.3);
    nGain.gain.linearRampToValueAtTime(0.045, now + 2.0);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(master);
    noise.start(now + 1.32);
    noise.stop(now + 4.45);
    stopNodes.push(() => {
      try {
        noise.stop();
        noise.disconnect();
      } catch {
        // already stopped
      }
    });

    // Warm golden reveal chime at Phase 3 bloom (4.25s)
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(1046.5, now + 4.25);
    chime.frequency.exponentialRampToValueAtTime(1567.98, now + 4.65);
    chimeGain.gain.setValueAtTime(0.0001, now + 4.25);
    chimeGain.gain.linearRampToValueAtTime(0.09, now + 4.34);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 5.15);
    chime.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chime.start(now + 4.25);
    chime.stop(now + 5.2);
    stopNodes.push(() => {
      try {
        chime.stop();
        chime.disconnect();
      } catch {
        // already stopped
      }
    });
  } catch {
    // Strictly non-blocking audio shimmer
  }

  return () => {
    stopNodes.forEach((fn) => fn());
  };
}

/**
 * Draws a multi-faceted luminous gemstone with optional hairline golden fracture cracks
 * and progressive outer-edge-inward erosion directly on the 2D canvas.
 */
function drawFacetedStone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  stoneIndex: number,
  crackProgress: number,
  erosionProgress: number,
  isChosen: boolean,
): void {
  const stone = INFINITY_STONES[stoneIndex];
  if (!stone || erosionProgress >= 0.99) return;

  const aliveScale = Math.max(0.01, 1 - erosionProgress * 0.96);
  const r = radius * aliveScale;
  const alpha = Math.max(0, 1 - Math.pow(erosionProgress, 1.45));

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;

  // Outer aura bloom
  const bloomR = r * (isChosen ? 2.45 : 2.1);
  const bloomGrad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, bloomR);
  bloomGrad.addColorStop(0, stone.core);
  bloomGrad.addColorStop(0.32, stone.aura);
  bloomGrad.addColorStop(0.7, `${stone.bodyEnd}33`);
  bloomGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bloomGrad;
  ctx.beginPath();
  ctx.arc(0, 0, bloomR, 0, Math.PI * 2);
  ctx.fill();

  // Bespoke 7-point asymmetrical crystal silhouette per stone
  const sides = 7;
  const rotOffset = stoneIndex * 0.55 - Math.PI / 2;
  const vertices: Array<{ vx: number; vy: number }> = [];
  for (let i = 0; i < sides; i++) {
    const theta = rotOffset + (i * Math.PI * 2) / sides;
    const stretchY = i === 0 || i === 3 ? 1.18 : 0.96;
    const jitter = 0.88 + ((stoneIndex * 17 + i * 31) % 10) * 0.025;
    vertices.push({
      vx: Math.cos(theta) * r * jitter * 0.88,
      vy: Math.sin(theta) * r * jitter * stretchY,
    });
  }

  ctx.beginPath();
  vertices.forEach((v, idx) => {
    if (idx === 0) ctx.moveTo(v.vx, v.vy);
    else ctx.lineTo(v.vx, v.vy);
  });
  ctx.closePath();

  // Deep radial crystalline gradient body
  const bodyGrad = ctx.createRadialGradient(-r * 0.24, -r * 0.26, r * 0.08, 0, 0, r * 1.18);
  bodyGrad.addColorStop(0, stone.core);
  bodyGrad.addColorStop(0.28, stone.bodyStart);
  bodyGrad.addColorStop(0.76, stone.bodyEnd);
  bodyGrad.addColorStop(1, stone.darkEdge);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Faceted inner highlight triangles
  ctx.save();
  ctx.clip();
  for (let i = 0; i < sides; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % sides];
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.06);
    ctx.lineTo(a.vx, a.vy);
    ctx.lineTo(b.vx, b.vy);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.22)';
    ctx.fill();
  }

  // Crisp facet ridge lines
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 0.75;
  for (let i = 0; i < sides; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(vertices[i].vx, vertices[i].vy);
    ctx.stroke();
  }

  // Hairline glowing golden fracture cracks during Phase 1 -> Phase 2
  if (crackProgress > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(254, 240, 138, ${Math.min(1, crackProgress * 1.15)})`;
    ctx.lineWidth = 1.15 + crackProgress * 0.85;
    ctx.lineCap = 'round';
    const crackBranches = 4;
    for (let c = 0; c < crackBranches; c++) {
      const ang = rotOffset + (c * Math.PI * 2) / crackBranches + 0.3;
      const len = r * 1.05 * Math.min(1, crackProgress);
      const midX = Math.cos(ang + 0.18) * (len * 0.52);
      const midY = Math.sin(ang - 0.16) * (len * 0.52);
      const endX = Math.cos(ang) * len;
      const endY = Math.sin(ang) * len;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(midX, midY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();

  // Outer crystal rim stroke
  ctx.strokeStyle = crackProgress > 0.35 ? '#FDE68A' : stone.core;
  ctx.lineWidth = isChosen ? 1.5 : 1.05;
  ctx.stroke();

  // Top-left specular star glint
  const gx = -r * 0.28;
  const gy = -r * 0.32;
  const glintR = Math.max(2.2, r * 0.28);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(gx, gy - glintR);
  ctx.lineTo(gx + glintR * 0.24, gy - glintR * 0.24);
  ctx.lineTo(gx + glintR, gy);
  ctx.lineTo(gx + glintR * 0.24, gy + glintR * 0.24);
  ctx.lineTo(gx, gy + glintR);
  ctx.lineTo(gx - glintR * 0.24, gy + glintR * 0.24);
  ctx.lineTo(gx - glintR, gy);
  ctx.lineTo(gx - glintR * 0.24, gy - glintR * 0.24);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * DPR-scaled (`dpr <= 2`) 120Hz `requestAnimationFrame` canvas rendering the
 * ~5.2s 3-phase cinematic Infinity Stones disintegration into 450+ color-tinted ash motes,
 * crystalline micro-shards, and additive-blended golden embers.
 */
export function StoneDustCanvas({
  active,
  initialAngleRad,
  orbitRadiusPx,
  chosenStoneId,
  onPhaseChange,
  onComplete,
}: StoneDustCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onPhaseChangeRef = useRef(onPhaseChange);
  const onCompleteRef = useRef(onComplete);
  onPhaseChangeRef.current = onPhaseChange;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.clientWidth || 340;
    let height = canvas.clientHeight || 340;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = Math.max(240, canvas.clientWidth || 340);
      height = Math.max(240, canvas.clientHeight || 340);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(canvas);

    // Start subtle crystal dissolve audio shimmer (mute-aware, non-blocking)
    const stopAudio = playCrystalDissolveShimmer();

    let rafId: number | null = null;
    let startTs = 0;
    let lastTs = 0;
    let angleRad = initialAngleRad;
    let currentStage: DisintegrationStage = 'gather';
    let particles: DustParticle[] = [];
    const stoneSpawned = [false, false, false, false, false, false];
    const stoneFrozenPos: Array<{ x: number; y: number } | null> = [
      null,
      null,
      null,
      null,
      null,
      null,
    ];

    // Escalating Phase 1 tactile taps + Phase 2 snap + Phase 3 success bloom
    const hapticScheduleMs = [0, 380, 740, 1060, 1320];
    const hapticFired = hapticScheduleMs.map(() => false);
    let snapHapticFired = false;
    let bloomHapticFired = false;
    let completed = false;

    onPhaseChangeRef.current?.('gather');

    const step = (ts: number) => {
      if (startTs === 0) {
        startTs = ts;
        lastTs = ts;
      }

      const elapsedMs = ts - startTs;
      const dtSec = clampVaultDt(ts - lastTs);
      lastTs = ts;

      // Fire escalating haptics cleanly along timeline
      for (let i = 0; i < hapticScheduleMs.length; i++) {
        if (!hapticFired[i] && elapsedMs >= hapticScheduleMs[i]) {
          hapticFired[i] = true;
          haptics.tap();
        }
      }
      if (!snapHapticFired && elapsedMs >= DISINTEGRATION_PHASE1_END_MS + 60) {
        snapHapticFired = true;
        haptics.vaultDustSnap();
      }
      if (!bloomHapticFired && elapsedMs >= DISINTEGRATION_PHASE2_END_MS + 420) {
        bloomHapticFired = true;
        haptics.success();
      }

      // Stage transitions
      const nextStage: DisintegrationStage =
        elapsedMs < DISINTEGRATION_PHASE1_END_MS
          ? 'gather'
          : elapsedMs < DISINTEGRATION_PHASE2_END_MS
            ? 'erode'
            : elapsedMs < DISINTEGRATION_TOTAL_MS
              ? 'coalesce'
              : 'done';

      if (nextStage !== currentStage) {
        currentStage = nextStage;
        onPhaseChangeRef.current?.(nextStage);
      }

      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseRadius = Math.min(orbitRadiusPx, Math.min(width, height) * 0.36);

      // Phase 1 (0.0s -> 1.4s): Orbital acceleration + energy filaments + golden fracture cracks
      const p1 = Math.min(1, elapsedMs / DISINTEGRATION_PHASE1_END_MS);
      const angularSpeed =
        elapsedMs < DISINTEGRATION_PHASE1_END_MS
          ? 1.15 + easeInOutCubic(p1) * 3.85
          : Math.max(0.2, 5.0 * (1 - Math.min(1, (elapsedMs - DISINTEGRATION_PHASE1_END_MS) / 1200)));
      angleRad += angularSpeed * dtSec;

      const currentRadius =
        elapsedMs < DISINTEGRATION_PHASE1_END_MS
          ? baseRadius * (1 - easeInOutCubic(p1) * 0.22)
          : baseRadius * 0.78;

      // Rotating champagne-gold orbital rune halo fading smoothly across Phase 1 -> 2
      const ringAlpha =
        elapsedMs < DISINTEGRATION_PHASE1_END_MS
          ? 0.42 + p1 * 0.35
          : Math.max(0, 0.77 * (1 - (elapsedMs - DISINTEGRATION_PHASE1_END_MS) / 1700));

      if (ringAlpha > 0.01) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angleRad * 0.45);
        ctx.strokeStyle = `rgba(243, 201, 105, ${ringAlpha * 0.6})`;
        ctx.lineWidth = 1.25;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, currentRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.rotate(-angleRad * 0.9);
        ctx.strokeStyle = `rgba(255, 226, 168, ${ringAlpha * 0.36})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, currentRadius * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Compute stone positions, draw glowing energy filaments, and trigger slow-motion erosion
      const crackProgress = Math.max(0, Math.min(1, (elapsedMs - 380) / 960));
      const stoneDisplayRadius = Math.max(17, Math.min(24, width * 0.068));

      for (let i = 0; i < INFINITY_STONES.length; i++) {
        const stone = INFINITY_STONES[i];
        const isChosen = chosenStoneId ? stone.id === chosenStoneId : i === 2;
        const posOffset = computeStoneOrbitPosition(i, angleRad, currentRadius);
        const sx = cx + posOffset.x;
        const sy = cy + posOffset.y;

        // Stagger erosion start slightly so the dissolution sweeps cinematically around the ring
        const staggerMs = isChosen ? 420 : i * 115;
        const stoneErodeStartMs = DISINTEGRATION_PHASE1_END_MS + staggerMs;
        const stoneErodeDurationMs = 1550;
        const erosionProgress = Math.max(
          0,
          Math.min(1, (elapsedMs - stoneErodeStartMs) / stoneErodeDurationMs),
        );

        // Glowing energy filaments pulled inward toward central core during Phase 1 & early Phase 2
        const filamentAlpha =
          elapsedMs < DISINTEGRATION_PHASE1_END_MS
            ? easeInOutCubic(p1) * 0.78
            : Math.max(0, (1 - erosionProgress * 1.25) * 0.72);

        if (filamentAlpha > 0.02) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const grad = ctx.createLinearGradient(sx, sy, cx, cy);
          grad.addColorStop(0, stone.aura);
          grad.addColorStop(0.55, '#FDE68A');
          grad.addColorStop(1, 'rgba(254, 240, 138, 0.15)');
          ctx.strokeStyle = grad;
          ctx.globalAlpha = filamentAlpha;
          ctx.lineWidth = isChosen ? 2.4 : 1.5;

          // Curved spiral filament path
          const ctrlX = (sx + cx) * 0.5 + (sy - cy) * 0.22;
          const ctrlY = (sy + cy) * 0.5 - (sx - cx) * 0.22;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(ctrlX, ctrlY, cx, cy);
          ctx.stroke();
          ctx.restore();
        }

        // Spawn 78 particles per stone (468+ total across all 6 stones!) when erosion begins
        if (!stoneSpawned[i] && elapsedMs >= stoneErodeStartMs) {
          stoneSpawned[i] = true;
          stoneFrozenPos[i] = { x: sx, y: sy };
          const spawned = spawnStoneDustParticles({
            cx: sx,
            cy: sy,
            spreadPx: stoneDisplayRadius * 1.18,
            count: isChosen ? 96 : 74,
            palette: stone.dustPalette,
            intensity: isChosen ? 'chosen' : 'unselected',
          });
          particles.push(...spawned);
        }

        // Draw eroding crystalline stone while still partially intact
        const drawPos = stoneFrozenPos[i] ?? { x: sx, y: sy };
        if (erosionProgress < 0.98) {
          drawFacetedStone(
            ctx,
            drawPos.x,
            drawPos.y,
            stoneDisplayRadius,
            i,
            crackProgress,
            erosionProgress,
            isChosen,
          );
        }
      }

      // Central convergence core glow (grows in Phase 1 -> pulses in Phase 2)
      const coreGlowAlpha =
        elapsedMs < DISINTEGRATION_PHASE1_END_MS
          ? easeInOutCubic(p1) * 0.65
          : elapsedMs < DISINTEGRATION_PHASE2_END_MS
            ? 0.45 + Math.sin(elapsedMs * 0.008) * 0.12
            : 0;

      if (coreGlowAlpha > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const coreR = 26 + p1 * 40;
        const cGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, coreR);
        cGrad.addColorStop(0, `rgba(255, 250, 232, ${coreGlowAlpha})`);
        cGrad.addColorStop(0.45, `rgba(251, 191, 36, ${coreGlowAlpha * 0.62})`);
        cGrad.addColorStop(1, 'rgba(240, 106, 152, 0)');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Advance & render all luminous dust motes, crystalline micro-shards, and golden embers
      if (particles.length > 0) {
        particles = stepDustParticles(particles, dtSec);

        // Gently draw late-stage golden embers toward the Phase 3 bloom center
        const coalescePull =
          elapsedMs >= DISINTEGRATION_PHASE2_END_MS - 350
            ? Math.min(1, (elapsedMs - (DISINTEGRATION_PHASE2_END_MS - 350)) / 950)
            : 0;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (p.delaySec > 0) continue;

          if (coalescePull > 0 && p.kind === 'ember') {
            p.x += (cx - p.x) * coalescePull * dtSec * 2.2;
            p.y += (cy - p.y) * coalescePull * dtSec * 2.2;
          }

          ctx.save();
          ctx.globalAlpha = p.alpha;
          if (p.kind === 'ember') {
            ctx.globalCompositeOperation = 'lighter';
            const glowR = p.size * 2.5;
            const eGrad = ctx.createRadialGradient(p.x, p.y, 0.2, p.x, p.y, glowR);
            eGrad.addColorStop(0, '#FFFFFF');
            eGrad.addColorStop(0.35, p.color);
            eGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
            ctx.fillStyle = eGrad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.kind === 'shard') {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation ?? 0);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.moveTo(0, -p.size * 1.15);
            ctx.lineTo(p.size * 0.72, 0);
            ctx.lineTo(0, p.size * 0.95);
            ctx.lineTo(-p.size * 0.62, 0);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.65)';
            ctx.lineWidth = 0.5;
            ctx.stroke();
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Phase 3 (4.1s -> 5.2s): Warm golden light bloom coalescing to reveal the Flipkart Gift Card
      if (elapsedMs >= DISINTEGRATION_PHASE2_END_MS) {
        const p3 = Math.min(
          1,
          (elapsedMs - DISINTEGRATION_PHASE2_END_MS) /
            (DISINTEGRATION_TOTAL_MS - DISINTEGRATION_PHASE2_END_MS),
        );
        const bloomBell = p3 < 0.58 ? easeOutQuart(p3 / 0.58) : 1 - (p3 - 0.58) / 0.42;
        const maxBloomR = Math.max(width, height) * 0.62;
        const bloomR = 24 + easeOutQuart(p3) * maxBloomR;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const bGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, bloomR);
        bGrad.addColorStop(0, `rgba(255, 253, 242, ${bloomBell * 0.95})`);
        bGrad.addColorStop(0.32, `rgba(253, 224, 71, ${bloomBell * 0.68})`);
        bGrad.addColorStop(0.65, `rgba(244, 152, 186, ${bloomBell * 0.34})`);
        bGrad.addColorStop(1, 'rgba(255, 248, 220, 0)');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, bloomR, 0, Math.PI * 2);
        ctx.fill();

        // Delicate expanding champagne halo ring
        ctx.strokeStyle = `rgba(254, 240, 138, ${bloomBell * 0.72})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, bloomR * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (elapsedMs >= DISINTEGRATION_TOTAL_MS) {
        if (!completed) {
          completed = true;
          onCompleteRef.current();
        }
        return;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      stopAudio();
    };
  }, [active, chosenStoneId, initialAngleRad, orbitRadiusPx]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="vault-stone-dust-canvas"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
    />
  );
}
