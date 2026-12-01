import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Music, Pause, Volume2, VolumeX } from 'lucide-react';
import { trackEvent } from '../utils/analytics';
import { haptics } from '../utils/haptics';
import {
  HEADER_EASTER_EGG_MESSAGE,
  HEADER_EASTER_EGG_TOAST_FADE_MS,
  HEADER_EASTER_EGG_TOAST_VISIBLE_MS,
  advanceHeaderTapStreak,
} from '../utils/headerEasterEgg';
import { emitModinoEvent } from '../utils/modinoBus';
import { soundEngine } from '../utils/soundEngine';

import { BGM_MODE_META, type BgmPlaybackMode } from '../utils/musicSynth';

interface TopBarProps {
  isPlaying: boolean;
  onToggleMusic: () => void;
  bgmMode: BgmPlaybackMode;
  onToggleBgmMode: () => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  showMusicHint?: boolean;
  onHeaderEasterEgg?: (originX: number, originY: number) => void;
}

export function TopBar({
  isPlaying,
  onToggleMusic,
  bgmMode,
  onToggleBgmMode,
  sfxEnabled,
  onToggleSfx,
  showMusicHint = false,
  onHeaderEasterEgg,
}: TopBarProps) {
  const tapCountRef = useRef(0);
  const lastTapTimeRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  const [toastVisible, setToastVisible] = useState(false);
  const [toastFading, setToastFading] = useState(false);

  const clearToastTimers = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearToastTimers, [clearToastTimers]);

  const handleBrandTap = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const result = advanceHeaderTapStreak(
        {
          count: tapCountRef.current,
          lastTapMs: lastTapTimeRef.current,
        },
        Date.now(),
      );

      tapCountRef.current = result.nextCount;
      lastTapTimeRef.current = result.nextLastTapMs;

      if (!result.unlocked) {
        try {
          haptics.tap();
        } catch {
          // silent
        }
        return;
      }

      try {
        haptics.celebrate();
      } catch {
        // silent
      }
      try {
        soundEngine.playPastelMarimbaChime();
      } catch {
        // silent
      }
      try {
        trackEvent('header_easter_egg_unlocked', 'Sticky Header');
      } catch {
        // silent
      }

      const rect = event.currentTarget.getBoundingClientRect();
      onHeaderEasterEgg?.(rect.left + rect.width / 2, rect.bottom + 8);

      clearToastTimers();
      setToastFading(false);
      setToastVisible(true);

      dismissTimerRef.current = window.setTimeout(() => {
        setToastFading(true);
        dismissTimerRef.current = null;
        fadeTimerRef.current = window.setTimeout(() => {
          setToastVisible(false);
          setToastFading(false);
          fadeTimerRef.current = null;
        }, HEADER_EASTER_EGG_TOAST_FADE_MS);
      }, HEADER_EASTER_EGG_TOAST_VISIBLE_MS);
    },
    [clearToastTimers, onHeaderEasterEgg],
  );

  return (
    <>
      <header
        data-testid="topbar-header"
        className="topbar-header fixed top-0 right-0 left-0 z-40 border-b border-[#EFE0EE] bg-[#FFFDF8]/95 backdrop-blur-md"
        style={{
          minHeight: 'calc(var(--header-h) + var(--safe-top))',
          height: 'calc(var(--header-h) + var(--safe-top))',
          paddingTop: 'var(--safe-top)',
        }}
      >
        <div className="mx-auto flex h-full w-full max-w-[var(--header-max)] lg:max-w-6xl items-center justify-between gap-1 px-2 py-2 sm:gap-6 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Brand wordmark */}
          <button
            type="button"
            data-testid="header-brand-btn"
            onClick={handleBrandTap}
            className="font-display border-0 bg-transparent p-0 text-left font-semibold italic tracking-tight text-[#3A1233] whitespace-nowrap shrink-0 cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D94B7D]"
            style={{ fontSize: 'clamp(14.5px, 2.5vw, 25px)' }}
          >
            Anamika&rsquo;s 17th
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Birthday sections"
            className="hidden lg:flex items-center gap-6 xl:gap-7 text-sm font-medium text-[#6B3B64]"
          >
            <a
              href="#toggles"
              onClick={() => emitModinoEvent('friends_and_banter', { source: 'nav-toggles' })}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#3A1233] hover:underline underline-offset-4"
            >
              Vibe Controls
            </a>
            <a
              href="#calendar"
              onClick={() => emitModinoEvent('cute', { source: 'nav-calendar' })}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#3A1233] hover:underline underline-offset-4"
            >
              Dec 2026
            </a>
            <a
              href="#backstory"
              onClick={() => emitModinoEvent('backstory', { source: 'nav-backstory' })}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#3A1233] hover:underline underline-offset-4"
            >
              Backstory
            </a>
            <a
              href="#agreement"
              onClick={() => emitModinoEvent('interaction_hype', { source: 'nav-fun-zone' })}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#3A1233] hover:underline underline-offset-4"
            >
              Fun Zone
            </a>
            <a
              href="#gift"
              onClick={() => emitModinoEvent('interaction_hype', { source: 'nav-gift' })}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#3A1233] hover:underline underline-offset-4"
            >
              Surprise Gift
            </a>
          </nav>

          {/* Zone 3: Compact Aligned SFX Toggle + Tiny BGM Mode Pill + Frosted Rose Blush Music Player Pill */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="sfx-toggle-btn"
              onClick={onToggleSfx}
              aria-pressed={sfxEnabled}
              aria-label={sfxEnabled ? 'Mute sound effects' : 'Unmute sound effects'}
              title={sfxEnabled ? 'Sound effects: On' : 'Sound effects: Muted'}
              className={`topbar-mute-btn inline-flex items-center justify-center rounded-full transition-all duration-150 shrink-0 cursor-pointer active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D] ${
                sfxEnabled ? 'topbar-mute-btn--on' : 'topbar-mute-btn--muted'
              }`}
            >
              {sfxEnabled ? (
                <Volume2 className="topbar-mute-icon" aria-hidden="true" />
              ) : (
                <VolumeX className="topbar-mute-icon" aria-hidden="true" />
              )}
            </button>

            {(() => {
              const modeMeta = BGM_MODE_META[bgmMode];
              const isHighlighted = modeMeta.isRemix;
              const isBeMyBaby = bgmMode === 'be_my_baby';
              return (
                <button
                  type="button"
                  data-testid="bgm-mode-toggle-btn"
                  data-bgm-mode={bgmMode}
                  onClick={onToggleBgmMode}
                  aria-pressed={bgmMode !== 'classic'}
                  aria-label={modeMeta.ariaLabel}
                  title={modeMeta.title}
                  className={`inline-flex h-[28px] sm:h-[32px] !min-h-0 items-center justify-center rounded-full px-1.5 sm:px-2.5 text-[9.5px] min-[400px]:text-[10.5px] sm:text-[11.5px] font-semibold leading-none tracking-tight whitespace-nowrap shrink-0 cursor-pointer transition-all duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D] ${
                    isHighlighted
                      ? 'border border-[#D34477] bg-gradient-to-br from-[#DF5586] to-[#BE3264] text-[#FFFDF8] shadow-[0_3px_10px_rgba(206,59,110,0.24)] hover:brightness-[1.03]'
                      : isBeMyBaby
                        ? 'border border-[#E7B6CB] bg-[#FDEAF2] text-[#9A2857] shadow-[0_2px_7px_rgba(182,48,100,0.12)] hover:border-[#DF9AB8] hover:bg-[#FBDCE9]'
                        : 'border border-[#EED5E0] bg-[#FFF8FB]/95 text-[#7A4A63] shadow-[0_2px_6px_rgba(143,31,75,0.06)] hover:border-[#E6BED0] hover:bg-[#FFF0F6] hover:text-[#6B254A]'
                  }`}
                >
                  {modeMeta.label}
                </button>
              );
            })()}

            <button
              type="button"
              data-testid="music-toggle-btn"
              onClick={onToggleMusic}
              aria-pressed={isPlaying}
              aria-label={isPlaying ? 'Pause birthday tune' : 'Play birthday tune'}
              className={`topbar-now-playing-pill relative inline-flex items-center gap-1 sm:gap-2 rounded-full max-sm:!px-2 text-[10.5px] min-[400px]:text-[11px] sm:text-[13px] font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D] ${
                isPlaying
                  ? 'topbar-now-playing-pill--playing'
                  : showMusicHint
                    ? 'topbar-now-playing-pill--hint'
                    : 'topbar-now-playing-pill--paused'
              }`}
            >
              {!isPlaying && showMusicHint && (
                <span
                  aria-hidden="true"
                  className="animate-theatre-sound-pulse pointer-events-none absolute inset-0 rounded-full border-2 border-[#D94B7D] will-change-[transform,opacity]"
                />
              )}
              {isPlaying ? (
                <>
                  <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
                    <span className="animate-eq-1 h-full w-0.5 rounded-full bg-[#C83668]" />
                    <span className="animate-eq-2 h-full w-0.5 rounded-full bg-[#D94B7D]" />
                    <span className="animate-eq-3 h-full w-0.5 rounded-full bg-[#B42A5B]" />
                  </span>
                  <span>Now Playing</span>
                  <Pause className="h-3.5 w-3.5 text-[#C83668]" aria-hidden="true" />
                </>
              ) : showMusicHint ? (
                <span className="relative z-10">Tap for music 🎵</span>
              ) : (
                <>
                  <Music className="h-3.5 w-3.5 text-[#C83668]" aria-hidden="true" />
                  <span>Play Music</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {toastVisible && (
        <div
          role="status"
          aria-live="polite"
          data-testid="header-easter-egg-toast"
          className={`pointer-events-none fixed left-1/2 z-[60] w-max max-w-[92vw] -translate-x-1/2 rounded-full border border-[#E7A8C2] bg-[#FFFDF8]/98 px-4 py-2 text-center text-[11.5px] font-semibold tracking-tight text-[#3A1233] shadow-[0_14px_30px_-10px_rgba(184,50,101,0.34)] backdrop-blur-md transition-opacity duration-[240ms] ease-out sm:text-[14px] ${
            toastFading ? 'opacity-0' : 'opacity-100'
          }`}
          style={{ top: 'calc(var(--header-h) + var(--safe-top) + 10px)' }}
        >
          {HEADER_EASTER_EGG_MESSAGE}
        </div>
      )}
    </>
  );
}
