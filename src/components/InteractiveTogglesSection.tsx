import { useState } from 'react';
import { Flame, HeartHandshake, Sparkles, Trophy } from 'lucide-react';
import { FRIEND_LEADERBOARD_BASE } from '../data/celebrationData';
import { getOrderedFriendList } from '../utils/birthdayMath';
import { haptics } from '../utils/haptics';
import { emitModinoEvent } from '../utils/modinoBus';
import { soundEngine } from '../utils/soundEngine';
import { BirthdayNoteDeck } from './BirthdayNoteDeck';

function MiniInstagramIcon({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function UpArrowMicroSvg({ className = 'h-[10px] w-[10px]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 12.5V3.5" />
      <path d="M4.25 7.25L8 3.5L11.75 7.25" />
    </svg>
  );
}

interface InteractiveTogglesSectionProps {
  isBirthdayTruce: boolean;
  onToggleBirthdayTruce: () => void;
  onSetBirthdayTruce: (next: boolean) => void;
  friendOverride: boolean;
  onToggleFriendOverride: () => void;
  sparkleRain: boolean;
  onToggleSparkleRain: () => void;
  onReplayOriginStory?: () => void;
}

const AVATAR_STYLES: Record<string, string> = {
  'friend-abhay': 'bg-[#FFF3C4] text-[#7A5200] border-[#E8C563]',
  'anamika-morgan': 'bg-[#D94B7D] text-[#FFFDFB] border-[#B93364]',
  'friend-ankit': 'bg-[#F1E9FF] text-[#562B66] border-[#D8C5F4]',
  'friend-ayush': 'bg-[#FFE6F0] text-[#7D2953] border-[#F2B5CC]',
  'friend-harsh': 'bg-[#F6ECF2] text-[#4E2347] border-[#DFC4D6]',
};

export function InteractiveTogglesSection({
  isBirthdayTruce,
  onToggleBirthdayTruce,
  onSetBirthdayTruce,
  friendOverride,
  onToggleFriendOverride,
  sparkleRain,
  onToggleSparkleRain,
  onReplayOriginStory,
}: InteractiveTogglesSectionProps) {
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const isNoFilterActive = !isBirthdayTruce;
  const orderedFriends = getOrderedFriendList(FRIEND_LEADERBOARD_BASE, friendOverride);

  // Map each friend to its visual slot index so GPU translate3d smoothly slides Morgan between #5 and #2
  const indexById = new Map<string, number>();
  orderedFriends.forEach((f, idx) => indexById.set(f.id, idx));
  const friendCount = FRIEND_LEADERBOARD_BASE.length;

  const setFriendOverrideState = (desired: boolean) => {
    if (desired !== friendOverride) {
      onToggleFriendOverride();
    }
  };

  return (
    <section
      id="toggles"
      className="cv-auto-section relative z-[2] scroll-mt-16 bg-transparent py-14 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:items-end sm:text-left">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-[#D94B7D]">
              Quick Switches
            </p>
            <h2 className="font-display text-balance text-3xl font-semibold tracking-tight text-[#3A1233] sm:text-4xl">
              Try flipping these
            </h2>
          </div>

          {onReplayOriginStory && (
            <button
              type="button"
              data-testid="replay-origin-story-btn"
              onClick={onReplayOriginStory}
              className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#E8C5D8] bg-[#FFFDF8] px-4 py-1.5 text-xs font-semibold text-[#3A1233] shadow-[0_6px_16px_-10px_rgba(58,18,51,0.22)] transition-all hover:border-[#D94B7D]/45 hover:bg-[#FFF6F9] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D]"
            >
              <svg viewBox="0 0 14 14" className="h-3 w-3 shrink-0 text-[#D94B7D]" aria-hidden="true">
                <path d="M3.2 2.2L11.4 7L3.2 11.8V2.2Z" fill="currentColor" />
              </svg>
              <span className="whitespace-nowrap">Replay Origin Story</span>
            </button>
          )}
        </div>

        {/* 3 Cohesive Toggle Switches (Deep Plum / Warm Rose Berry / Soft Blush) */}
        <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Toggle 1: No Filter (default ON) vs Birthday Truce */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border-[1.5px] border-[#F0C2D5] bg-[#FFE6F0]/70 p-4 shadow-[0_10px_24px_-18px_rgba(58,18,51,0.2)] transition-colors">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold text-[#3A1233]">
                {isNoFilterActive ? (
                  <Flame className="h-4 w-4 shrink-0 text-[#D94B7D]" aria-hidden="true" />
                ) : (
                  <HeartHandshake className="h-4 w-4 shrink-0 text-[#D94B7D]" aria-hidden="true" />
                )}
                <span className="truncate">
                  {isNoFilterActive ? 'No Filter' : 'Birthday Truce'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#6B3B64]">
                Switch between teasing and birthday truce
              </p>
            </div>
            <button
              type="button"
              role="switch"
              data-testid="note-mode-switch"
              aria-checked={isNoFilterActive}
              aria-label="Toggle between No Filter and Birthday Truce"
              onClick={onToggleBirthdayTruce}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3A1233] ${
                isNoFilterActive
                  ? 'border-[#D94B7D] bg-[#D94B7D]'
                  : 'border-[#E6B2C8] bg-[#FFFDFB]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-6 w-6 rounded-full shadow-sm transition-transform duration-200 ${
                  isNoFilterActive
                    ? 'translate-x-7 bg-[#FFFDFB]'
                    : 'translate-x-1 bg-[#D94B7D]'
                }`}
              />
            </button>
          </div>

          {/* Toggle 2: Friend List Override (No electric indigo — cohesive Deep Plum & Rose Berry) */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border-[1.5px] border-[#DFCDF4] bg-[#F1E9FF]/80 p-4 shadow-[0_10px_24px_-18px_rgba(58,18,51,0.2)] transition-colors">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold text-[#3A1233]">
                <Trophy className="h-4 w-4 shrink-0 text-[#D94B7D]" aria-hidden="true" />
                <span className="truncate">Friend List Override 🏆</span>
              </div>
              <p className="mt-0.5 text-xs text-[#63386B]">
                {friendOverride
                  ? 'Morgan is at #2 right behind Abhay'
                  : 'Move Morgan up to #2 behind Abhay'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              data-testid="friend-override-switch"
              aria-checked={friendOverride}
              aria-label="Toggle Friend List Override"
              onClick={onToggleFriendOverride}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D] ${
                friendOverride
                  ? 'border-[#CE3B6E] bg-[#D94B7D]'
                  : 'border-[#D7BCE5] bg-[#FFFDFB]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-6 w-6 rounded-full shadow-sm transition-transform duration-200 ${
                  friendOverride
                    ? 'translate-x-7 bg-[#FFFDFB]'
                    : 'translate-x-1 bg-[#D94B7D]'
                }`}
              />
            </button>
          </div>

          {/* Toggle 3: Sparkle Rain */}
          <div className="flex items-center justify-between gap-4 rounded-2xl border-[1.5px] border-[#ECD594] bg-[#FFF3C4]/75 p-4 shadow-[0_10px_24px_-18px_rgba(58,18,51,0.2)] transition-colors">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold text-[#3A1233]">
                <Sparkles className="h-4 w-4 shrink-0 text-[#B37C00]" aria-hidden="true" />
                <span className="truncate">Sparkle Rain ✨</span>
              </div>
              <p
                data-testid="sparkle-rain-subtitle"
                className="mt-0.5 text-xs text-[#6D501A]"
              >
                {sparkleRain ? 'Floating stars are on' : 'Floating stars are off'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              data-testid="sparkle-rain-switch"
              aria-checked={sparkleRain}
              aria-label="Toggle Sparkle Rain"
              onClick={onToggleSparkleRain}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D] ${
                sparkleRain
                  ? 'border-[#CE3B6E] bg-[#D94B7D]'
                  : 'border-[#DEC37B] bg-[#FFFDFB]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-6 w-6 rounded-full shadow-sm transition-transform duration-200 ${
                  sparkleRain
                    ? 'translate-x-7 bg-[#FFF9E2]'
                    : 'translate-x-1 bg-[#D94B7D]'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Live Reactive Panels: Featured Mode Card + Sleek Modern Friend List Leaderboard */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Tactile 4-Card Stacked Note Deck (No Filter vs Birthday Truce) */}
          <BirthdayNoteDeck
            isBirthdayTruce={isBirthdayTruce}
            onSelectMode={onSetBirthdayTruce}
          />

          {/* Right: Clean Editorial Friend List Rankings */}
          <div
            data-testid="friend-leaderboard"
            data-override={String(friendOverride)}
            className="flex flex-col justify-between rounded-[26px] border-[1.5px] border-[#E8C5D8] bg-[#FFFDFB] px-4 py-5 shadow-[0_18px_42px_-22px_rgba(58,18,51,0.22),0_4px_14px_-4px_rgba(217,75,125,0.08)] sm:p-7 lg:col-span-7"
          >
            {/* Header + Matching Sliding Segmented Switch */}
            <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#3A1233] sm:text-2xl">
                  Friend List Rankings
                </h3>
                <p className="mt-0.5 text-xs text-[#6B3B64]">
                  {friendOverride
                    ? 'Morgan jumped straight to #2 right behind Abhay.'
                    : 'Before 21 July. Switch to After 21 July to see the jump.'}
                </p>
              </div>

              {/* Tactile Sliding Segmented Pill Switch matching No Filter / Birthday Truce */}
              <div
                role="tablist"
                aria-label="Friend list timeline view"
                data-testid="friend-segmented-switch"
                className="relative grid w-full grid-cols-2 rounded-full border border-[#F0C2D5] bg-[#FFE6F0]/75 p-1 sm:w-auto sm:min-w-[244px]"
              >
                <span
                  aria-hidden="true"
                  style={{
                    background: 'linear-gradient(135deg, #EB6392 0%, #CE3B6E 100%)',
                    boxShadow: '0 4px 12px rgba(206, 59, 110, 0.24)',
                  }}
                  className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    friendOverride ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                <button
                  type="button"
                  role="tab"
                  data-testid="friend-tab-before"
                  aria-selected={!friendOverride}
                  onClick={() => setFriendOverrideState(false)}
                  className={`relative z-10 cursor-pointer rounded-full px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3A1233] ${
                    !friendOverride ? 'text-[#FFFDFB]' : 'text-[#6B2B56] hover:text-[#3A1233]'
                  }`}
                >
                  Before 21 July
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="friend-tab-after"
                  aria-selected={friendOverride}
                  onClick={() => setFriendOverrideState(true)}
                  className={`relative z-10 cursor-pointer rounded-full px-3 py-2 text-xs font-bold whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3A1233] ${
                    friendOverride ? 'text-[#FFFDFB]' : 'text-[#6B2B56] hover:text-[#3A1233]'
                  }`}
                >
                  After 21 July
                </button>
              </div>
            </div>

            {/* Smoothly Animated GPU-Composited Ranking Rows (Zero Descriptions, Static Handles) */}
            <div
              data-testid="friend-rankings-list"
              className="relative mt-5 [--friend-row-h:70px] [--friend-row-gap:10px] sm:[--friend-row-h:84px] sm:[--friend-row-gap:12px] lg:[--friend-row-h:88px]"
              style={{
                height: `calc(${friendCount} * var(--friend-row-h) + ${friendCount - 1} * var(--friend-row-gap))`,
              }}
            >
              {FRIEND_LEADERBOARD_BASE.map((entry) => {
                const rankIndex = indexById.get(entry.id) ?? 0;
                const rankNum = rankIndex + 1;
                const isMorganHighlighted = Boolean(entry.isAnamika && friendOverride);
                const isRankOne = rankNum === 1;
                const initial = entry.name.charAt(0).toUpperCase();

                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-rank={rankNum}
                    data-friend-name={entry.name}
                    data-testid={`friend-row-${entry.id}`}
                    onClick={() => {
                      haptics.tap();
                      soundEngine.playBubbleClick(entry.isAnamika ? 1.1 : 1.02);
                      emitModinoEvent('friends_and_banter', { source: `friend-row-${entry.id}` });
                    }}
                    style={{
                      height: 'var(--friend-row-h)',
                      transform: `translate3d(0, calc(${rankIndex} * (var(--friend-row-h) + var(--friend-row-gap))), 0)`,
                      transition:
                        'transform 480ms cubic-bezier(0.22, 1, 0.36, 1), background-color 320ms ease, border-color 320ms ease, box-shadow 320ms ease',
                      ...(isMorganHighlighted
                        ? {
                            backgroundColor: '#FFF2F7',
                            borderColor: 'rgba(217, 75, 125, 0.28)',
                          }
                        : undefined),
                    }}
                    className={`absolute inset-x-0 top-0 flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border pr-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94B7D] sm:pr-5 ${
                      isMorganHighlighted
                        ? 'z-20 pl-4 shadow-[0_10px_24px_-16px_rgba(217,75,125,0.34)] sm:pl-5'
                        : isRankOne
                          ? 'z-10 border-[#EFE3C2] bg-[#FFFBF0] pl-3.5 sm:pl-5'
                          : 'z-10 border-[#F0E3EC] bg-[#FFFFFF] pl-3.5 sm:pl-5'
                    }`}
                  >
                    {/* Sleek 3px Warm Rose Berry Inset Left Accent Bar for Morgan's #2 Row */}
                    {isMorganHighlighted && (
                      <span
                        aria-hidden="true"
                        data-testid="morgan-left-accent-bar"
                        className="pointer-events-none absolute top-[10px] bottom-[10px] left-[5px] w-[3px] rounded-full bg-[#D94B7D]"
                      />
                    )}

                    <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
                      {/* Crisp Tabular Rank Numeral (No Clunky Box, Muted Gold #1) */}
                      <span
                        data-testid={`friend-rank-num-${entry.id}`}
                        className={`w-7 shrink-0 text-center text-[clamp(13px,1.7vw,16px)] font-bold tracking-tight tabular-nums ${
                          isRankOne
                            ? 'text-[#A67C2E]'
                            : isMorganHighlighted
                              ? 'text-[#C4376B]'
                              : 'text-[#8C5873]'
                        }`}
                      >
                        #{rankNum}
                      </span>

                      {/* Crisp Circular Friend PFP with Pastel Stationery Ring & Per-Friend Fallback */}
                      {entry.avatarSrc && !failedAvatars[entry.id] ? (
                        <span
                          className={`relative block h-[46px] w-[46px] shrink-0 overflow-hidden rounded-full border-[1.5px] bg-[#FFF5F9] sm:h-[60px] sm:w-[60px] lg:h-[64px] lg:w-[64px] ${
                            isRankOne
                              ? 'border-[#DFB958] shadow-[0_4px_14px_-4px_rgba(181,134,26,0.34)]'
                              : isMorganHighlighted
                                ? 'border-[rgba(217,75,125,0.48)] shadow-[0_4px_14px_-4px_rgba(217,75,125,0.32)]'
                                : 'border-[rgba(217,75,125,0.24)] shadow-[0_4px_12px_-4px_rgba(58,18,51,0.18)]'
                          }`}
                        >
                          <img
                            src={entry.avatarSrc}
                            alt={entry.name}
                            width={64}
                            height={64}
                            decoding="async"
                            data-testid={`friend-avatar-img-${entry.id}`}
                            onError={() =>
                              setFailedAvatars((prev) =>
                                prev[entry.id] ? prev : { ...prev, [entry.id]: true },
                              )
                            }
                            className="h-full w-full rounded-full object-cover object-top"
                          />
                        </span>
                      ) : (
                        <span
                          aria-hidden="true"
                          data-testid={`friend-avatar-fallback-${entry.id}`}
                          className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border-[1.5px] text-sm font-bold sm:h-[60px] sm:w-[60px] sm:text-base lg:h-[64px] lg:w-[64px] ${
                            AVATAR_STYLES[entry.id] ?? 'bg-[#FFE6F0] text-[#3A1233] border-[#F2B5CC]'
                          }`}
                        >
                          {initial}
                        </span>
                      )}

                      {/* Name + Clean Non-Clickable Plain-Text Instagram Handle Underneath */}
                      <div className="min-w-0">
                        <p className="text-[clamp(14.5px,2vw,18.5px)] leading-tight font-bold text-[#3A1233]">
                          {entry.name}
                        </p>
                        {entry.instagramHandle && (
                          <span
                            data-testid={`friend-ig-${entry.id}`}
                            className="mt-0.5 inline-flex items-center gap-1 text-[clamp(12px,1.5vw,14px)] leading-snug font-medium text-[#8C5873]"
                          >
                            <MiniInstagramIcon className="h-3.5 w-3.5 shrink-0 opacity-70" />
                            <span>{entry.instagramHandle}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Refined Editorial Stationery Tag for Morgan's #2 Highlight (Zero Generative Pills) */}
                    {isMorganHighlighted && (
                      <div
                        data-testid="morgan-editorial-tag"
                        className="flex shrink-0 flex-col items-end gap-1"
                      >
                        <span
                          className="inline-block rounded-[6px] bg-[#FFFFFF] px-[9px] py-[3px] text-[10px] leading-none font-semibold tracking-[0.08em] text-[#B53263] uppercase whitespace-nowrap sm:px-2.5 sm:py-1 sm:text-[11px]"
                          style={{ border: '1px solid rgba(217, 75, 125, 0.35)' }}
                        >
                          GREATEST HG
                        </span>
                        <span
                          data-testid="morgan-rank-up"
                          className="inline-flex items-center gap-1 text-[11px] leading-none font-semibold whitespace-nowrap text-[#D94B7D] sm:text-xs"
                        >
                          <UpArrowMicroSvg className="h-[10px] w-[10px] shrink-0" />
                          <span>Up 3 spots</span>
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
