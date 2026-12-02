import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, RotateCw, X } from 'lucide-react';
import { haptics } from '../utils/haptics';
import { emitModinoEvent } from '../utils/modinoBus';
import { playPolaroidTapSound } from '../utils/scrapbookAudio';
import { trackEvent } from '../utils/analytics';

export interface PolaroidMemoryItem {
  id: string;
  archiveNumber: string;
  src: string;
  alt: string;
  caption: string;
  tapeHex: string;
  tapeRotateDeg: number;
  neatRotateDeg: number;
  scatterX: number;
  scatterY: number;
  scatterRotateDeg: number;
  backStamp: string;
  backNote: string;
  dateFooter: string;
}

export const POLAROID_FLIPPED_STORAGE_KEY = 'morgan_polaroid_flipped_ids';
export const POLAROID_STICKERS_STORAGE_KEY = 'morgan_polaroid_stickers';

export const POLAROID_STICKER_OPTIONS = ['🤍', '✨', '🎀', '😂', '👑'] as const;
export type PolaroidSticker = (typeof POLAROID_STICKER_OPTIONS)[number];

/**
 * Exact 5 precached public/ birthday photos with photo-accurate captions, pastel washi tape,
 * vintage back stamps, and platonic best-friend back notes (strictly zero visible dashes).
 */
export const POLAROID_MEMORIES: readonly PolaroidMemoryItem[] = [
  {
    id: 'polaroid_01',
    archiveNumber: '01',
    src: '/IMG_20261201_235055.jpg',
    alt: 'Morgan wearing sunglasses holding a tiny flame pose',
    caption: 'Main character ✨',
    tapeHex: '#F4A9C2',
    tapeRotateDeg: -4,
    neatRotateDeg: -3.2,
    scatterX: -12,
    scatterY: 8,
    scatterRotateDeg: -9.5,
    backStamp: 'MAIN CHARACTER',
    backNote:
      'Shades on, zero stress, pure iconic energy! Nobody pulls off this cool kid vibe better than you, Morgan ✨',
    dateFooter: 'ARCHIVE 01 · 03 DEC 2026',
  },
  {
    id: 'polaroid_02',
    archiveNumber: '02',
    src: '/IMG_20261201_235154.jpg',
    alt: 'Morgan smiling warmly in cream ethnic wear',
    caption: 'Chapter 17 glow ✨',
    tapeHex: '#A7DEC1',
    tapeRotateDeg: 3,
    neatRotateDeg: 2.1,
    scatterX: 6,
    scatterY: -10,
    scatterRotateDeg: 7.5,
    backStamp: 'SEVENTEEN ✨',
    backNote:
      'Stepping into seventeen with the warmest smile! Stay this effortless, joyful, and radiant all year long ✨',
    dateFooter: 'ARCHIVE 02 · 03 DEC 2026',
  },
  {
    id: 'polaroid_03',
    archiveNumber: '03',
    src: '/IMG_20261201_234948.jpg',
    alt: 'Morgan pink traditional outfit mirror selfie',
    caption: '10 / 10 mirror fit 🎀',
    tapeHex: '#F6DF8F',
    tapeRotateDeg: -3,
    neatRotateDeg: -2.4,
    scatterX: 14,
    scatterY: 11,
    scatterRotateDeg: -7.2,
    backStamp: 'FIT CHECK PASSED',
    backNote:
      'Mirror check passed 10 out of 10! Officially the most iconic traditional fit in the entire birthday archive 🎀',
    dateFooter: 'ARCHIVE 03 · 03 DEC 2026',
  },
  {
    id: 'polaroid_04',
    archiveNumber: '04',
    src: '/Screenshot_2026-11-29-10-30-02-264_com.android.chrome.png',
    alt: 'Morgan grumpy pouting cartoon avatar with bindi',
    caption: 'Certified grump mood 😤',
    tapeHex: '#CBB9F2',
    tapeRotateDeg: 4,
    neatRotateDeg: 3.1,
    scatterX: -14,
    scatterY: -8,
    scatterRotateDeg: 8.8,
    backStamp: '5\'2" ATTITUDE',
    backNote:
      'POV: Someone called you bauni or reminded you that height paused at 5\'2"! Still the funniest mood though 😂✨',
    dateFooter: 'ARCHIVE 04 · 03 DEC 2026',
  },
  {
    id: 'polaroid_05',
    archiveNumber: '05',
    src: '/IMG_20261117_194409_723.jpg',
    alt: 'Morgan dramatic playful side eye close up',
    caption: 'Undefeated side eye 👀',
    tapeHex: '#F5C0A3',
    tapeRotateDeg: -3,
    neatRotateDeg: -2.8,
    scatterX: 11,
    scatterY: 7,
    scatterRotateDeg: -8.4,
    backStamp: 'ICONIC STARE',
    backNote:
      'That dramatic glare could win any argument in two seconds! Pure unfiltered Morgan energy stepping into 17 😂✨',
    dateFooter: 'ARCHIVE 05 · 03 DEC 2026',
  },
] as const;

const VALID_IDS = new Set(POLAROID_MEMORIES.map((m) => m.id));
const VALID_STICKERS = new Set<string>(POLAROID_STICKER_OPTIONS);

function readSavedFlippedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(POLAROID_FLIPPED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.filter((id): id is string => typeof id === 'string' && VALID_IDS.has(id))),
    );
  } catch {
    return [];
  }
}

function writeSavedFlippedIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(POLAROID_FLIPPED_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

function readSavedStickers(): Record<string, PolaroidSticker> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(POLAROID_STICKERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const cleaned: Record<string, PolaroidSticker> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (VALID_IDS.has(key) && typeof value === 'string' && VALID_STICKERS.has(value)) {
        cleaned[key] = value as PolaroidSticker;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeSavedStickers(stickers: Record<string, PolaroidSticker>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(POLAROID_STICKERS_STORAGE_KEY, JSON.stringify(stickers));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function playSoftPaperLiftTick(): void {
  try {
    playPolaroidTapSound();
  } catch {
    // Graceful silent fallback
  }
}

function loadCanvasImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Unable to load ${src}`));
    img.src = src;
  });
}

async function exportPolaroidCardPng(
  memory: PolaroidMemoryItem,
  pinnedSticker?: PolaroidSticker,
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const width = 900;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Soft warm pastel backdrop behind the Polaroid so the top washi tape shows crisply
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#FFF8F4');
  bgGrad.addColorStop(1, '#FCECF2');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Polaroid paper card dimensions
  const cardX = 56;
  const cardY = 64;
  const cardW = width - 112; // 788
  const cardH = height - 116; // 964

  // Soft paper drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(116, 48, 72, 0.22)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#FFFEFC';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.restore();

  // Subtle cream border hairline
  ctx.strokeStyle = 'rgba(229, 198, 179, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.stroke();

  // Center-cropped 1:1 square photo viewport
  const photoPad = 38;
  const photoSize = cardW - photoPad * 2; // 712 x 712
  const photoX = cardX + photoPad;
  const photoY = cardY + photoPad;

  const img = await loadCanvasImage(memory.src);
  const srcSize = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = ((img.naturalWidth || img.width) - srcSize) / 2;
  const sy = ((img.naturalHeight || img.height) - srcSize) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoSize, photoSize, 8);
  ctx.clip();
  ctx.drawImage(img, sx, sy, srcSize, srcSize, photoX, photoY, photoSize, photoSize);
  ctx.restore();

  // Subtle inner photo border
  ctx.strokeStyle = 'rgba(58, 18, 51, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoSize, photoSize, 8);
  ctx.stroke();

  // Translucent pastel washi-tape strip pinned across top center edge
  ctx.save();
  ctx.translate(width / 2, cardY + 6);
  ctx.rotate((memory.tapeRotateDeg * Math.PI) / 180);
  ctx.fillStyle = hexToRgba(memory.tapeHex, 0.84);
  ctx.shadowColor = 'rgba(92, 42, 60, 0.14)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.roundRect(-118, -26, 236, 52, 5);
  ctx.fill();
  ctx.restore();

  // Handwritten-style italic caption underneath the 1:1 photo
  ctx.save();
  ctx.fillStyle = '#4B2038';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 600 42px "Fraunces", Georgia, serif';
  ctx.fillText(memory.caption, width / 2, photoY + photoSize + 92);

  // Subtle archive stamp line below caption
  ctx.fillStyle = 'rgba(138, 76, 102, 0.72)';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(memory.dateFooter, width / 2, photoY + photoSize + 150);
  ctx.restore();

  // Optional pinned corner sticker
  if (pinnedSticker) {
    ctx.save();
    ctx.translate(cardX + cardW - 68, cardY + cardH - 68);
    ctx.rotate(0.12);
    ctx.shadowColor = 'rgba(84, 34, 58, 0.18)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 188, 128, 0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.font = '46px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pinnedSticker, 0, 3);
    ctx.restore();
  }

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `morgan_polaroid_${memory.archiveNumber}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

interface PolaroidWallSectionProps {
  onAllFlippedConfetti?: () => void;
}

export function PolaroidWallSection({ onAllFlippedConfetti }: PolaroidWallSectionProps) {
  const [flippedIds, setFlippedIds] = useState<string[]>(() => readSavedFlippedIds());
  const [stickers, setStickers] = useState<Record<string, PolaroidSticker>>(() =>
    readSavedStickers(),
  );
  const [isScattered, setIsScattered] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [isCardFlipped, setIsCardFlipped] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pressedId, setPressedId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const celebratedAllRef = useRef<boolean>(flippedIds.length >= POLAROID_MEMORIES.length);
  const saveResetTimerRef = useRef<number | null>(null);

  const flippedCount = flippedIds.length;
  const allFlipped = flippedCount >= POLAROID_MEMORIES.length;
  const activeMemory = activeIndex !== null ? POLAROID_MEMORIES[activeIndex] : null;

  useEffect(() => {
    return () => {
      if (saveResetTimerRef.current !== null) {
        window.clearTimeout(saveResetTimerRef.current);
      }
    };
  }, []);

  const markMemoryFlipped = useCallback((memoryId: string) => {
    setFlippedIds((prev) => {
      if (prev.includes(memoryId)) return prev;
      const next = [...prev, memoryId];
      writeSavedFlippedIds(next);
      return next;
    });
  }, []);

  // Trigger first-time 5/5 celebration cleanly after render (never inside a setState updater)
  useEffect(() => {
    if (flippedIds.length >= POLAROID_MEMORIES.length && !celebratedAllRef.current) {
      celebratedAllRef.current = true;
      try {
        haptics.success();
      } catch {
        // silent
      }
      onAllFlippedConfetti?.();
      emitModinoEvent('cute', {
        force: true,
        source: 'polaroid-wall-all-flipped',
        customReaction: {
          text: 'You read all five memories! Best gallery ever! 📸✨',
          mood: 'jump',
          sfx: 'confetti_burst',
        },
      });
      try {
        trackEvent('polaroid_wall_completed', 'Flipped All 5 Polaroids');
      } catch {
        // silent
      }
    }
  }, [flippedIds.length, onAllFlippedConfetti]);

  const handleOpenPolaroid = useCallback((idx: number) => {
    playSoftPaperLiftTick();
    try {
      haptics.tap();
    } catch {
      // silent
    }
    setActiveIndex(idx);
    setIsCardFlipped(false);
    setSaveState('idle');
    try {
      trackEvent('polaroid_wall_open', POLAROID_MEMORIES[idx].caption);
    } catch {
      // silent
    }
  }, []);

  const handleCloseModal = useCallback(() => {
    playSoftPaperLiftTick();
    setActiveIndex(null);
    setIsCardFlipped(false);
    setSaveState('idle');
  }, []);

  const handleToggleFlip = useCallback(() => {
    if (!activeMemory) return;
    playSoftPaperLiftTick();
    try {
      haptics.tap();
    } catch {
      // silent
    }
    setIsCardFlipped((prev) => {
      const next = !prev;
      if (next) {
        markMemoryFlipped(activeMemory.id);
      }
      return next;
    });
  }, [activeMemory, markMemoryFlipped]);

  const handleStepModal = useCallback((delta: number) => {
    playSoftPaperLiftTick();
    try {
      haptics.tap();
    } catch {
      // silent
    }
    setActiveIndex((prev) => {
      if (prev === null) return 0;
      const total = POLAROID_MEMORIES.length;
      return (prev + delta + total) % total;
    });
    setIsCardFlipped(false);
    setSaveState('idle');
  }, []);

  const handleToggleLayout = useCallback(() => {
    playSoftPaperLiftTick();
    try {
      haptics.tap();
    } catch {
      // silent
    }
    setIsScattered((prev) => !prev);
  }, []);

  const handleSelectSticker = useCallback(
    (sticker: PolaroidSticker) => {
      if (!activeMemory) return;
      playSoftPaperLiftTick();
      try {
        haptics.tap();
      } catch {
        // silent
      }
      setStickers((prev) => {
        const next = { ...prev };
        if (next[activeMemory.id] === sticker) {
          delete next[activeMemory.id];
        } else {
          next[activeMemory.id] = sticker;
        }
        writeSavedStickers(next);
        return next;
      });
    },
    [activeMemory],
  );

  const handleSavePng = useCallback(async () => {
    if (!activeMemory || saveState === 'saving') return;
    setSaveState('saving');
    try {
      haptics.tap();
    } catch {
      // silent
    }
    try {
      const ok = await exportPolaroidCardPng(activeMemory, stickers[activeMemory.id]);
      if (ok) {
        setSaveState('saved');
        try {
          haptics.success();
        } catch {
          // silent
        }
        if (saveResetTimerRef.current !== null) {
          window.clearTimeout(saveResetTimerRef.current);
        }
        saveResetTimerRef.current = window.setTimeout(() => {
          setSaveState('idle');
        }, 1800);
      } else {
        setSaveState('idle');
      }
    } catch {
      setSaveState('idle');
    }
  }, [activeMemory, saveState, stickers]);

  // Keyboard shortcuts while the focused Polaroid modal is open
  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseModal();
      } else if (e.key === 'ArrowRight') {
        handleStepModal(1);
      } else if (e.key === 'ArrowLeft') {
        handleStepModal(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, handleCloseModal, handleStepModal]);

  const renderPolaroidCard = (memory: PolaroidMemoryItem, idx: number) => {
    const isFlippedMemory = flippedIds.includes(memory.id);
    const pinnedSticker = stickers[memory.id];
    const isHovered = hoveredId === memory.id;
    const isPressed = pressedId === memory.id;

    const baseRotate = isScattered ? memory.scatterRotateDeg : memory.neatRotateDeg;
    const swayDelta = isPressed ? (idx % 2 === 0 ? -2.2 : 2.2) : isHovered ? (idx % 2 === 0 ? 2 : -2) : 0;
    const finalRotate = baseRotate + swayDelta;
    const tx = isScattered ? memory.scatterX : 0;
    const ty = (isScattered ? memory.scatterY : 0) + (isHovered && !isPressed ? -4 : 0);
    const scale = isPressed ? 0.985 : isHovered ? 1.04 : 1;

    return (
      <button
        key={memory.id}
        type="button"
        data-testid={`polaroid-wall-card-${idx}`}
        data-flipped-before={isFlippedMemory ? 'true' : 'false'}
        onClick={() => handleOpenPolaroid(idx)}
        onMouseEnter={() => setHoveredId(memory.id)}
        onMouseLeave={() => {
          setHoveredId((cur) => (cur === memory.id ? null : cur));
          setPressedId((cur) => (cur === memory.id ? null : cur));
        }}
        onPointerDown={() => setPressedId(memory.id)}
        onPointerUp={() => setPressedId((cur) => (cur === memory.id ? null : cur))}
        onPointerCancel={() => setPressedId((cur) => (cur === memory.id ? null : cur))}
        aria-label={`Open Polaroid ${memory.caption}`}
        className="group relative flex w-[130px] min-[390px]:w-[144px] cursor-pointer flex-col items-center rounded-[5px] bg-[#FFFEFC] text-left shadow-[0_14px_26px_-12px_rgba(112,48,74,0.34),0_2px_6px_rgba(112,48,74,0.08)] ring-1 ring-[#EAD3C5]/75 transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.34,1.45,0.64,1)] will-change-transform focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D94B7D] sm:w-[164px] md:w-[186px]"
        style={{
          padding: '8px 8px 26px',
          touchAction: 'pan-y',
          transform: `translate3d(${tx}px, ${ty}px, 0) rotate(${finalRotate.toFixed(2)}deg) scale(${scale})`,
          zIndex: isHovered || isPressed ? 20 : 10 + idx,
        }}
      >
        {/* Translucent Pastel Washi Tape Strip Pinned Across Top Edge */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 left-1/2 h-4 w-14 rounded-[2px] shadow-[0_2px_5px_rgba(94,44,62,0.14)] sm:h-[18px] sm:w-16"
          style={{
            backgroundColor: memory.tapeHex,
            opacity: 0.84,
            transform: `translateX(-50%) rotate(${memory.tapeRotateDeg}deg)`,
          }}
        />

        {/* Subtle Champagne-Gold Flipped Star Indicator */}
        {isFlippedMemory && (
          <span
            aria-hidden="true"
            title="Memory read"
            className="pointer-events-none absolute top-1.5 right-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-[#FFF7DF]/95 text-[10px] shadow-sm ring-1 ring-[#E8C068]/75"
          >
            ✨
          </span>
        )}

        {/* Crisp 1:1 Square Photo Viewport */}
        <div className="relative aspect-square w-full overflow-hidden rounded-[2px] bg-[#F5E7EC] ring-1 ring-[#3A1233]/8">
          <img
            src={memory.src}
            alt={memory.alt}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </div>

        {/* Warm Handwritten-Style Italic Caption */}
        <span
          className="mt-2.5 block w-full px-0.5 text-center text-[10.5px] leading-snug font-semibold tracking-[-0.015em] text-[#53233A] min-[390px]:text-[11.5px] sm:text-[13.5px] sm:tracking-normal"
          style={{
            fontFamily: "'Fraunces', Georgia, serif",
            fontStyle: 'italic',
          }}
        >
          {memory.caption}
        </span>

        {/* Live Pinned Collectible Corner Sticker */}
        {pinnedSticker && (
          <span
            data-testid={`polaroid-wall-sticker-${idx}`}
            aria-hidden="true"
            className="pointer-events-none absolute -right-2 -bottom-2 z-20 flex h-8 w-8 rotate-[8deg] items-center justify-center rounded-full border border-[#EAC68A]/85 bg-[#FFFDF9] text-[17px] shadow-[0_6px_14px_-4px_rgba(88,36,58,0.28)] sm:h-9 sm:w-9 sm:text-[19px]"
          >
            {pinnedSticker}
          </span>
        )}
      </button>
    );
  };

  const modalNode =
    activeMemory && typeof document !== 'undefined'
      ? createPortal(
          <div
            data-testid="polaroid-focus-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Polaroid memory ${activeMemory.caption}`}
            onClick={handleCloseModal}
            className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#3B1D2A]/30 px-4 py-5 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex w-full max-w-[440px] flex-col items-center"
            >
              {/* Top Bar: Archive Counter + Close */}
              <div className="mb-3 flex w-full max-w-[336px] items-center justify-between sm:max-w-[368px]">
                <span className="rounded-full border border-[#F0D5DF]/80 bg-[#FFFDF9]/92 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-[#8E3B5C] shadow-sm">
                  {(activeIndex ?? 0) + 1} / {POLAROID_MEMORIES.length} · ARCHIVE{' '}
                  {activeMemory.archiveNumber}
                </span>

                <button
                  type="button"
                  data-testid="polaroid-modal-close"
                  onClick={handleCloseModal}
                  aria-label="Close Polaroid view"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#F0D5DF] bg-[#FFFDF9]/95 text-[#6E2846] shadow-sm transition-transform hover:scale-105 active:scale-95"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Center Stage: Prev ‹ + 3D Flippable Polaroid + Next › */}
              <div className="relative flex w-full items-center justify-center gap-2 sm:gap-3.5">
                <button
                  type="button"
                  data-testid="polaroid-modal-prev"
                  onClick={() => handleStepModal(-1)}
                  aria-label="Previous Polaroid"
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EFCBD8] bg-[#FFFDF9]/95 text-xl font-bold text-[#6E2846] shadow-[0_8px_18px_-8px_rgba(59,29,42,0.38)] transition-transform hover:scale-105 active:scale-95"
                >
                  ‹
                </button>

                {/* True 3D Flip Container (perspective: 1100px) */}
                <div
                  className="relative w-[min(74vw,308px)] sm:w-[332px]"
                  style={{ perspective: '1100px' }}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    data-testid="polaroid-modal-card"
                    data-flipped={isCardFlipped ? 'true' : 'false'}
                    onClick={handleToggleFlip}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleFlip();
                      }
                    }}
                    aria-label={
                      isCardFlipped ? 'Flip Polaroid back to photo' : 'Flip Polaroid to read note'
                    }
                    className="relative w-full cursor-pointer select-none will-change-transform"
                    style={{
                      aspectRatio: '332 / 408',
                      transformStyle: 'preserve-3d',
                      transition: 'transform 550ms cubic-bezier(0.34, 1.45, 0.64, 1)',
                      transform: isCardFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                    }}
                  >
                    {/* FRONT FACE */}
                    <div
                      data-testid="polaroid-modal-front"
                      className="absolute inset-0 flex flex-col items-center rounded-[8px] bg-[#FFFEFC] p-3.5 pb-6 shadow-[0_24px_44px_-16px_rgba(59,29,42,0.45)] ring-1 ring-[#E8CFC2] sm:p-4 sm:pb-7"
                      style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                    >
                      {/* Translucent Washi Tape Strip */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -top-3 left-1/2 h-5 w-20 rounded-[2px] shadow-[0_3px_6px_rgba(90,42,60,0.16)]"
                        style={{
                          backgroundColor: activeMemory.tapeHex,
                          opacity: 0.84,
                          transform: `translateX(-50%) rotate(${activeMemory.tapeRotateDeg}deg)`,
                        }}
                      />

                      <div className="relative aspect-square w-full overflow-hidden rounded-[3px] bg-[#F5E7EC] ring-1 ring-[#3A1233]/10">
                        <img
                          src={activeMemory.src}
                          alt={activeMemory.alt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-center"
                        />
                      </div>

                      <p
                        className="mt-3.5 text-center text-[17px] font-semibold text-[#4B2038] sm:mt-4 sm:text-[19px]"
                        style={{
                          fontFamily: "'Fraunces', Georgia, serif",
                          fontStyle: 'italic',
                        }}
                      >
                        {activeMemory.caption}
                      </p>

                      {stickers[activeMemory.id] && (
                        <span
                          data-testid="polaroid-modal-pinned-sticker"
                          aria-hidden="true"
                          className="pointer-events-none absolute -right-2.5 -bottom-2.5 flex h-11 w-11 rotate-[8deg] items-center justify-center rounded-full border border-[#E8C078] bg-[#FFFDF9] text-[22px] shadow-[0_8px_18px_-4px_rgba(78,30,52,0.32)]"
                        >
                          {stickers[activeMemory.id]}
                        </span>
                      )}
                    </div>

                    {/* BACK FACE (Vintage Cream Cardstock with Stationery Lines, Stamp & Note) */}
                    <div
                      data-testid="polaroid-modal-back"
                      className="absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[8px] border border-[#E6CAB7] bg-[#FFFBF5] p-5 shadow-[0_24px_44px_-16px_rgba(59,29,42,0.45)] sm:p-6"
                      style={{
                        transform: 'rotateY(180deg)',
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        backgroundImage:
                          'repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, rgba(222, 189, 174, 0.34) 28px)',
                        backgroundPosition: '0 64px',
                      }}
                    >
                      {/* Inner Stitched Stationery Rule */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-2.5 rounded-[5px] border border-dashed border-[#DFBA8A]/75"
                      />

                      {/* Top Row: Tiny Corner Sparkle + Angled Pastel-Crimson Stamp */}
                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <span className="text-sm text-[#D98AA8]" aria-hidden="true">
                          ✨
                        </span>
                        <span
                          data-testid="polaroid-modal-back-stamp"
                          className="inline-block -rotate-[5deg] rounded-[5px] border-2 border-[#C8436A]/80 bg-[#FFF0F4]/90 px-2.5 py-1 text-[10px] font-extrabold tracking-[0.14em] text-[#B32D55] uppercase shadow-xs sm:text-[11px]"
                        >
                          {activeMemory.backStamp}
                        </span>
                      </div>

                      {/* Centered Handwritten Birthday Back Note */}
                      <div className="relative z-10 my-auto px-1 text-center">
                        <p
                          data-testid="polaroid-modal-back-note"
                          className="text-[15px] leading-[1.7] font-medium text-[#4A1E36] sm:text-[16.5px]"
                          style={{
                            fontFamily: "'Fraunces', Georgia, serif",
                            fontStyle: 'italic',
                          }}
                        >
                          &ldquo;{activeMemory.backNote}&rdquo;
                        </p>
                      </div>

                      {/* Bottom Archive Date Footer */}
                      <div className="relative z-10 border-t border-[#E8CBB8]/80 pt-2.5 text-center">
                        <p className="text-[10.5px] font-bold tracking-[0.18em] text-[#9A4B69] uppercase">
                          {activeMemory.dateFooter}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="polaroid-modal-next"
                  onClick={() => handleStepModal(1)}
                  aria-label="Next Polaroid"
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#EFCBD8] bg-[#FFFDF9]/95 text-xl font-bold text-[#6E2846] shadow-[0_8px_18px_-8px_rgba(59,29,42,0.38)] transition-transform hover:scale-105 active:scale-95"
                >
                  ›
                </button>
              </div>

              {/* Collectible Sticker Tray (Persisted in localStorage) */}
              <div
                data-testid="polaroid-sticker-tray"
                className="mt-4 flex items-center justify-center gap-2 rounded-full border border-[#F0D3DF] bg-[#FFFDF9]/94 px-3.5 py-1.5 shadow-[0_10px_22px_-12px_rgba(59,29,42,0.42)]"
              >
                <span className="mr-0.5 text-[11px] font-semibold tracking-wide text-[#8C4563]">
                  Sticker
                </span>
                {POLAROID_STICKER_OPTIONS.map((sticker) => {
                  const isActive = stickers[activeMemory.id] === sticker;
                  return (
                    <button
                      key={sticker}
                      type="button"
                      data-testid={`polaroid-sticker-opt-${sticker}`}
                      aria-pressed={isActive}
                      onClick={() => handleSelectSticker(sticker)}
                      className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[17px] transition-all duration-200 active:scale-90 ${
                        isActive
                          ? 'scale-110 bg-[#FCE6EF] ring-2 ring-[#D94B7D]/70'
                          : 'hover:scale-105 hover:bg-[#FFF2F7]'
                      }`}
                    >
                      {sticker}
                    </button>
                  );
                })}
              </div>

              {/* Modal Action Row: Flip for Note / View Photo + Save Card PNG */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  data-testid="polaroid-flip-btn"
                  onClick={handleToggleFlip}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E6B8CA] bg-gradient-to-r from-[#FFFDF9] to-[#FCEAF2] px-4 py-1.5 text-[12.5px] font-bold text-[#5E2044] shadow-[0_10px_20px_-10px_rgba(59,29,42,0.38)] transition-all hover:-translate-y-0.5 active:scale-95"
                >
                  <RotateCw className="h-3.5 w-3.5 text-[#C94473]" aria-hidden="true" />
                  <span>{isCardFlipped ? 'View Photo 📸' : 'Flip for Note 💌'}</span>
                </button>

                <button
                  type="button"
                  data-testid="polaroid-save-btn"
                  onClick={handleSavePng}
                  disabled={saveState === 'saving'}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E8C784]/85 bg-gradient-to-r from-[#FFFDF6] to-[#FDF0D4] px-4 py-1.5 text-[12.5px] font-bold text-[#6E3D1C] shadow-[0_10px_20px_-10px_rgba(92,52,20,0.34)] transition-all hover:-translate-y-0.5 active:scale-95 disabled:opacity-70"
                >
                  <Download className="h-3.5 w-3.5 text-[#B97B2E]" aria-hidden="true" />
                  <span>{saveState === 'saved' ? 'Saved! ✨' : 'Save Card 📸'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <section
      id="polaroid-wall"
      data-testid="polaroid-wall-section"
      aria-labelledby="polaroid-wall-heading"
      className="relative z-[2] mx-auto block w-full max-w-[var(--card-max,880px)] px-4 py-8 opacity-100 visible sm:px-6 sm:py-10"
      style={{ touchAction: 'pan-y' }}
    >
      {/* Warm Cream-to-Blush Stationery Card Frame */}
      <div
        className="relative overflow-hidden rounded-[var(--card-radius,28px)] border border-[#EFD0DA] p-5 shadow-[0_20px_48px_-24px_rgba(116,44,74,0.22)] sm:p-8"
        style={{
          background: 'linear-gradient(155deg, #FFF8F4 0%, #FFF4F0 52%, #FFF1EC 100%)',
        }}
      >
        {/* Delicate Stitched Champagne-Gold Inner Border */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 border border-dashed border-[#DFB985]/70 sm:inset-3.5"
          style={{ borderRadius: 'calc(var(--card-radius, 28px) - 8px)' }}
        />

        {/* Subtle Corner Sparkles */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3.5 left-4 select-none text-xs text-[#E0B162]/80 sm:top-5 sm:left-6 sm:text-base"
        >
          ✨
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3.5 right-4 select-none text-xs text-[#DF87A8]/80 sm:top-5 sm:right-6 sm:text-base"
        >
          ✨
        </span>

        {/* Section Header */}
        <header className="relative z-10 flex flex-col items-center px-4 pt-3 text-center sm:px-6 sm:pt-1">
          <p className="text-[10px] font-bold tracking-[0.16em] text-[#AD4E72] uppercase sm:text-[11.5px] sm:tracking-[0.18em]">
            KEEPSAKE GALLERY · TAP TO FLIP ✨
          </p>

          <h2
            id="polaroid-wall-heading"
            className="font-display mt-2 text-balance text-[26px] font-semibold tracking-tight text-[#3D1533] sm:text-[34px]"
          >
            Morgan&apos;s Polaroid Wall 📸
          </h2>

          {/* Compact Top Control Bar: Discovery Pill + Scatter / Tidy Up Toggle */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <span
              data-testid="polaroid-discovery-pill"
              className={`inline-flex min-h-[34px] items-center rounded-full border px-3.5 py-1 text-[12px] font-bold tracking-wide transition-colors duration-300 sm:text-[12.5px] ${
                allFlipped
                  ? 'border-[#E2B75B] bg-gradient-to-r from-[#FFF9E6] to-[#FAE6B4] text-[#784911] shadow-[0_6px_16px_-8px_rgba(186,128,32,0.45)]'
                  : 'border-[#EDC9D7] bg-white/85 text-[#7A3050]'
              }`}
            >
              {allFlipped
                ? '5 / 5 Unlocked ✨'
                : `${flippedCount} / ${POLAROID_MEMORIES.length} Flipped ✨`}
            </span>

            <button
              type="button"
              data-testid="polaroid-layout-toggle"
              onClick={handleToggleLayout}
              aria-pressed={isScattered}
              className="inline-flex min-h-[34px] cursor-pointer items-center rounded-full border border-[#E8C5D4] bg-[#FFFDFB] px-3.5 py-1 text-[12px] font-bold tracking-wide text-[#5E234E] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D94B7D]/55 active:scale-95 sm:text-[12.5px]"
            >
              {isScattered ? 'Tidy Up ✨' : 'Scatter ✨'}
            </button>
          </div>
        </header>

        {/* Responsive Polaroid Collage:
            - Phones (< 640px): clean staggered 2 + 2 + 1 centered
            - Tablets & Wide (>= 640px / Redmi Pad 2 Pro): exact 3 Polaroids on Row 1, 2 centered on Row 2 */}
        <div
          data-testid="polaroid-wall-collage"
          data-scattered={isScattered ? 'true' : 'false'}
          className="relative z-10 mx-auto mt-7 flex w-full max-w-[660px] flex-col items-center gap-6 py-2 sm:mt-9 sm:gap-8"
        >
          {/* Mobile (< 640px): 2 + 2 + 1 centered */}
          <div className="flex w-full flex-col items-center gap-5 min-[390px]:gap-6 sm:hidden">
            <div className="flex w-full items-center justify-center gap-3 min-[390px]:gap-4">
              {renderPolaroidCard(POLAROID_MEMORIES[0], 0)}
              {renderPolaroidCard(POLAROID_MEMORIES[1], 1)}
            </div>
            <div className="flex w-full items-center justify-center gap-3 min-[390px]:gap-4">
              {renderPolaroidCard(POLAROID_MEMORIES[2], 2)}
              {renderPolaroidCard(POLAROID_MEMORIES[3], 3)}
            </div>
            <div className="flex w-full items-center justify-center">
              {renderPolaroidCard(POLAROID_MEMORIES[4], 4)}
            </div>
          </div>

          {/* Tablet & Desktop (>= 640px): Exact 3-over-2 centered collage */}
          <div className="hidden w-full flex-col items-center gap-8 sm:flex">
            <div className="flex w-full items-center justify-center gap-5 md:gap-7">
              {renderPolaroidCard(POLAROID_MEMORIES[0], 0)}
              {renderPolaroidCard(POLAROID_MEMORIES[1], 1)}
              {renderPolaroidCard(POLAROID_MEMORIES[2], 2)}
            </div>
            <div className="flex w-full items-center justify-center gap-6 md:gap-9">
              {renderPolaroidCard(POLAROID_MEMORIES[3], 3)}
              {renderPolaroidCard(POLAROID_MEMORIES[4], 4)}
            </div>
          </div>
        </div>

        {/* Centered Bottom Hint Pill */}
        <div className="relative z-10 mt-6 flex justify-center sm:mt-8">
          <span
            data-testid="polaroid-wall-hint"
            className="inline-flex items-center rounded-full border border-[#EBC6D4]/85 bg-white/80 px-4 py-1.5 text-[12px] font-semibold tracking-wide text-[#7E3552] shadow-xs sm:text-[13px]"
          >
            {allFlipped ? 'All 5 memories flipped ✨' : 'Tap any Polaroid ✨'}
          </span>
        </div>
      </div>

      {modalNode}
    </section>
  );
}
