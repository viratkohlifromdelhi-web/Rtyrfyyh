import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PAD_SIM_PRESETS,
  buildSimulatorIframeSrc,
  calculateSimulatorScale,
  type PadSimPresetId,
} from '../utils/padSimulator';

const TOP_BAR_FALLBACK_PX = 56;
const FRAME_PADDING_X = 10;
const FRAME_PADDING_Y = 12;

function readViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 390, height: 844 };
  }
  const vv = window.visualViewport;
  return {
    width: Math.round(vv?.width || window.innerWidth || 390),
    height: Math.round(vv?.height || window.innerHeight || 844),
  };
}

export default function RedmiPadSimulator() {
  const [activePresetId, setActivePresetId] = useState<PadSimPresetId>('chrome-portrait');
  const [viewport, setViewport] = useState<{ width: number; height: number }>(readViewportSize);
  const [topBarHeight, setTopBarHeight] = useState<number>(TOP_BAR_FALLBACK_PX);
  const topBarRef = useRef<HTMLElement | null>(null);

  const activePreset = useMemo(
    () => PAD_SIM_PRESETS.find((preset) => preset.id === activePresetId) ?? PAD_SIM_PRESETS[0],
    [activePresetId],
  );

  const iframeSrc = useMemo(() => {
    if (typeof window === 'undefined') {
      return activePreset.previewPwa ? '/?preview_pad=1&preview_pwa=1' : '/?preview_pad=1';
    }
    return buildSimulatorIframeSrc(window.location.search, {
      previewPwa: Boolean(activePreset.previewPwa),
    });
  }, [activePreset.previewPwa]);

  useEffect(() => {
    let rafId: number | null = null;
    const syncLayout = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        setViewport(readViewportSize());
        if (topBarRef.current) {
          const measured = Math.ceil(topBarRef.current.getBoundingClientRect().height);
          if (measured > 0) setTopBarHeight(measured);
        }
      });
    };

    syncLayout();
    window.addEventListener('resize', syncLayout, { passive: true });
    window.addEventListener('orientationchange', syncLayout, { passive: true });
    window.visualViewport?.addEventListener('resize', syncLayout, { passive: true });

    return () => {
      window.removeEventListener('resize', syncLayout);
      window.removeEventListener('orientationchange', syncLayout);
      window.visualViewport?.removeEventListener('resize', syncLayout);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const { scale, scaledWidth, scaledHeight } = useMemo(
    () =>
      calculateSimulatorScale({
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        topBarHeight,
        framePaddingX: FRAME_PADDING_X,
        framePaddingY: FRAME_PADDING_Y,
        targetWidth: activePreset.width,
        targetHeight: activePreset.height,
      }),
    [viewport.width, viewport.height, topBarHeight, activePreset.width, activePreset.height],
  );

  return (
    <div
      data-testid="pad-simulator-shell"
      className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#0D0A10] text-white select-none"
    >
      {/* Slim dark studio preset switcher (scrolls cleanly horizontally on narrow phones) */}
      <header
        ref={topBarRef}
        data-testid="pad-simulator-topbar"
        className="flex shrink-0 items-center justify-center border-b border-white/10 bg-[#17111C]/95 px-2 py-2"
        style={{ paddingTop: 'max(8px, env(safe-area-inset-top, 0px))' }}
      >
        <div
          role="tablist"
          aria-label="Redmi Pad 2 Pro viewport presets"
          className="no-scrollbar flex w-full max-w-full flex-nowrap items-center justify-start gap-1.5 overflow-x-auto px-1 sm:w-auto sm:justify-center"
        >
          {PAD_SIM_PRESETS.map((preset) => {
            const isSelected = preset.id === activePreset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`pad-sim-preset-${preset.id}`}
                onClick={() => setActivePresetId(preset.id)}
                className={`shrink-0 cursor-pointer rounded-full px-2.5 py-1.5 text-[11px] leading-none font-semibold tracking-tight whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F39CB8] sm:px-3.5 sm:text-xs ${
                  isSelected
                    ? 'bg-[#D94B7D] text-white shadow-[0_2px_10px_rgba(217,75,125,0.45)]'
                    : 'bg-white/10 text-white/80 hover:bg-white/16 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Centered live scaled tablet viewport */}
      <main className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2.5 py-3">
        <div
          data-testid="pad-simulator-frame"
          data-preset={activePreset.id}
          data-scale={String(scale)}
          className="relative shrink-0 overflow-hidden rounded-[14px] bg-[#FFF8FB] ring-1 ring-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.65)]"
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
          }}
        >
          <iframe
            title={`Redmi Pad 2 Pro ${activePreset.description}`}
            data-testid="pad-simulator-iframe"
            src={iframeSrc}
            allow="autoplay; fullscreen"
            className="block border-0"
            style={{
              width: `${activePreset.width}px`,
              height: `${activePreset.height}px`,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          />
        </div>
      </main>
    </div>
  );
}
