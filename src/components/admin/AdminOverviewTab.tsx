import {
  ChevronRight,
  Clock,
  HardDrive,
  Mail,
  Mic,
  Sparkles,
  Star,
  Tablet,
  Zap,
} from 'lucide-react';
import type { SiteVisitRecord, VisitEventRecord } from '../../utils/analyticsCore';
import type { DeveloperReviewDashboardRecord } from '../../utils/developerReviewCore';
import type { SealedTimeCapsuleRecord } from '../../utils/timeCapsuleCore';
import type { VoiceNoteMetaRecord } from '../../utils/voiceNoteService';
import {
  buildRecentActivityPulse,
  formatCompactIST,
  formatRelativeTimeShort,
  isHerRedmiPad2Pro,
  type AdminOfflinePackStatus,
  type AdminTabId,
} from '../../utils/adminHelpers';

interface AdminOverviewTabProps {
  visits: readonly SiteVisitRecord[];
  herVisits: readonly SiteVisitRecord[];
  herEvents: readonly VisitEventRecord[];
  reviews: readonly DeveloperReviewDashboardRecord[];
  voiceNotes: readonly VoiceNoteMetaRecord[];
  capsules: readonly SealedTimeCapsuleRecord[];
  globalTaplis: number;
  offlinePack: AdminOfflinePackStatus;
  onSelectTab: (tab: AdminTabId) => void;
}

export function AdminOverviewTab({
  visits,
  herVisits,
  herEvents,
  reviews,
  voiceNotes,
  capsules,
  globalTaplis,
  offlinePack,
  onSelectTab,
}: AdminOverviewTabProps) {
  const latestHerVisit = herVisits[0] ?? null;
  const latestHerMatch = latestHerVisit ? isHerRedmiPad2Pro(latestHerVisit) : null;
  const deepestHerScroll = herVisits.reduce((max, v) => Math.max(max, v.maxScrollPct), 0);
  const latestHerEvent = herEvents[0] ?? null;

  const latestReview = reviews[0] ?? null;
  const hasBonusRating = reviews.some((r) => r.isBonusRating || r.rating === 10);

  const pulseItems = buildRecentActivityPulse({
    visits,
    reviews,
    voiceNotes,
    capsules,
    herEvents,
    limitCount: 5,
  });

  return (
    <div data-testid="admin-tab-overview" className="space-y-4">
      {/* Top Highlight Banner: Anamika Live Status (clickable -> Her Tablet) */}
      <button
        type="button"
        data-testid="overview-her-status-banner"
        onClick={() => onSelectTab('her_tablet')}
        className="group block w-full cursor-pointer rounded-2xl border border-[#F06A98]/35 bg-gradient-to-br from-[#231428] via-[#1B1220] to-[#261423] p-4 text-left transition-colors hover:border-[#F06A98]/60"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F06A98]/45 bg-[#F06A98]/18 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FFD5E6]">
                <Sparkles className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
                Anamika Live Status
              </span>
              {latestHerMatch && (
                <span className="rounded-full border border-[#F3C969]/35 bg-[#F3C969]/12 px-2 py-0.5 text-[10px] font-semibold text-[#F3C969]">
                  {latestHerMatch.browserMode}
                </span>
              )}
            </div>

            {latestHerVisit ? (
              <>
                <p className="mt-2 text-base font-bold text-[#FAF4F7] sm:text-lg">
                  Last seen {formatRelativeTimeShort(latestHerVisit.lastActiveAtMs || latestHerVisit.openedAtMs)}
                  <span className="ml-2 font-mono text-xs font-normal text-[#B9A3B3]">
                    {formatCompactIST(latestHerVisit.openedAtMs)} IST
                  </span>
                </p>
                <p className="mt-1 truncate text-xs text-[#B9A3B3]">
                  Latest action:{' '}
                  <span className="font-medium text-[#FAF4F7]">
                    {latestHerEvent
                      ? `${latestHerEvent.elementName} (${formatCompactIST(latestHerEvent.eventTimeMs)})`
                      : `Opened ${latestHerVisit.deviceName} · ${latestHerVisit.maxScrollPct}% scroll`}
                  </span>
                </p>
              </>
            ) : (
              <>
                <p className="mt-2 text-base font-bold text-[#FAF4F7]">
                  Waiting for Redmi Pad 2 Pro
                </p>
                <p className="mt-1 text-xs text-[#B9A3B3]">
                  Model 2509BRP2DI &amp; 800×1280 Adreno 810 tracker is armed and listening live.
                </p>
              </>
            )}
          </div>

          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#F06A98]/35 bg-[#F06A98]/15 text-[#FFD5E6] transition-transform group-hover:translate-x-0.5">
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>

        {/* 3 Compact Inline Metrics */}
        <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-[#F4B2CE]/14 pt-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Her Visits
            </p>
            <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#FAF4F7]">
              {herVisits.length}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Deepest Scroll
            </p>
            <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#F3C969]">
              {deepestHerScroll}%
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Her Events
            </p>
            <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#34D399]">
              {herVisits.reduce((sum, v) => sum + v.totalInteractions, 0)}
            </p>
          </div>
        </div>
      </button>

      {/* Compact 2×3 KPI Bento Grid (2 cols phone, 3 cols desktop) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onSelectTab('her_tablet')}
          className="cursor-pointer rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3.5 text-left transition-colors hover:border-[#F06A98]/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Her Visits
            </span>
            <Tablet className="h-3.5 w-3.5 text-[#F06A98]" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-her-visits"
            className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#FAF4F7]"
          >
            {herVisits.length}
          </p>
          <p className="mt-0.5 truncate text-[10.5px] text-[#B9A3B3]">
            {visits.length} total all devices
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('tapli_controls')}
          className="cursor-pointer rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3.5 text-left transition-colors hover:border-[#F06A98]/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Tapli Count
            </span>
            <Zap className="h-3.5 w-3.5 text-[#F3C969]" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-tapli-count"
            className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#F3C969]"
          >
            {globalTaplis}
          </p>
          <p className="mt-0.5 truncate text-[10.5px] text-[#B9A3B3]">
            Live Firestore counter
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('ratings_notes')}
          className="cursor-pointer rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3.5 text-left transition-colors hover:border-[#F06A98]/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Latest Rating
            </span>
            <Star className="h-3.5 w-3.5 text-[#F3C969]" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-latest-rating"
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              hasBonusRating ? 'text-[#F3C969]' : 'text-[#FAF4F7]'
            }`}
          >
            {latestReview ? `${latestReview.rating}/5` : '—'}
          </p>
          <p className="mt-0.5 truncate text-[10.5px] text-[#B9A3B3]">
            {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
            {hasBonusRating ? ' · 10/5 gold!' : ''}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('ratings_notes')}
          className="cursor-pointer rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3.5 text-left transition-colors hover:border-[#F06A98]/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Voice Notes
            </span>
            <Mic className="h-3.5 w-3.5 text-[#F06A98]" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-voice-notes"
            className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#FAF4F7]"
          >
            {voiceNotes.length}
          </p>
          <p className="mt-0.5 truncate text-[10.5px] text-[#B9A3B3]">
            {voiceNotes.length > 0 ? 'Tap to listen' : 'Waiting for audio'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('ratings_notes')}
          className="cursor-pointer rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3.5 text-left transition-colors hover:border-[#F06A98]/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              2027 Capsule
            </span>
            <Mail className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
          </div>
          <p
            data-testid="kpi-capsules"
            className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#34D399]"
          >
            {capsules.length > 0 ? `${capsules.length} Sealed` : 'Open'}
          </p>
          <p className="mt-0.5 truncate text-[10.5px] text-[#B9A3B3]">
            Unlocks 03 Dec 2027
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('all_visits')}
          className="cursor-pointer rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3.5 text-left transition-colors hover:border-[#F06A98]/45"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Offline Cache
            </span>
            <HardDrive className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#FAF4F7]">
            {offlinePack.totalCount > 0
              ? `${offlinePack.cachedCount}/${offlinePack.totalCount}`
              : 'Ready'}
          </p>
          <p className="mt-0.5 truncate text-[10.5px] text-[#B9A3B3]">
            Local PWA assets
          </p>
        </button>
      </div>

      {/* Recent Activity Pulse (5 newest meaningful interactions) */}
      <section className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#F3C969]" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-[#FAF4F7]">
              Recent Activity Pulse
            </h2>
          </div>
          <span className="font-mono text-[10.5px] text-[#B9A3B3]">Top 5</span>
        </div>

        {pulseItems.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#B9A3B3]">
            No activity recorded yet. New visits, reviews, and milestones will appear here live.
          </p>
        ) : (
          <ul className="divide-y divide-[#F4B2CE]/10">
            {pulseItems.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectTab(item.targetTab)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2.5 py-2.5 text-left transition-colors hover:text-[#FFD5E6]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        item.isHerDevice ? 'bg-[#F06A98]' : 'bg-[#B9A3B3]/50'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#FAF4F7]">{item.title}</p>
                      <p className="truncate text-[10.5px] text-[#B9A3B3]">{item.meta}</p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[#B9A3B3]">
                    {formatRelativeTimeShort(item.timestampMs)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
