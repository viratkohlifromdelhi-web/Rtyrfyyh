import {
  Battery,
  BatteryCharging,
  CheckCircle2,
  Circle,
  Cpu,
  Globe,
  MapPin,
  Monitor,
  Sparkles,
  Tablet,
  Wifi,
} from 'lucide-react';
import type { SiteVisitRecord, VisitEventRecord } from '../../utils/analyticsCore';
import type { DeveloperReviewDashboardRecord } from '../../utils/developerReviewCore';
import type { SealedTimeCapsuleRecord } from '../../utils/timeCapsuleCore';
import type { VoiceNoteMetaRecord } from '../../utils/voiceNoteService';
import {
  computeHerMilestones,
  formatRelativeTimeShort,
  isHerRedmiPad2Pro,
} from '../../utils/adminHelpers';
import { AdminVisitRow } from './AdminVisitRow';

interface AdminHerTabletTabProps {
  herVisits: readonly SiteVisitRecord[];
  herEvents: readonly VisitEventRecord[];
  reviews: readonly DeveloperReviewDashboardRecord[];
  voiceNotes: readonly VoiceNoteMetaRecord[];
  capsules: readonly SealedTimeCapsuleRecord[];
  expandedSessionId: string | null;
  deletingSessionId: string | null;
  onToggleExpand: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}

export function AdminHerTabletTab({
  herVisits,
  herEvents,
  reviews,
  voiceNotes,
  capsules,
  expandedSessionId,
  deletingSessionId,
  onToggleExpand,
  onDeleteSession,
}: AdminHerTabletTabProps) {
  const latest = herVisits[0] ?? null;
  const latestMatch = latest ? isHerRedmiPad2Pro(latest) : null;

  const milestones = computeHerMilestones({
    herVisits,
    herEvents,
    reviews,
    voiceNotes,
    capsules,
  });
  const completedCount = milestones.filter((m) => m.completed).length;

  const batteryText =
    latest && latest.batteryLevel !== null
      ? `${latest.batteryLevel}%${latest.batteryCharging ? ' Charging' : ''}`
      : 'Waiting';

  const networkText = latest
    ? [
        latest.connectionType || latest.effectiveType?.toUpperCase(),
        latest.downlinkMbps !== null ? `${latest.downlinkMbps} Mbps` : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'Unavailable'
    : 'Waiting';

  const locationText = latest
    ? [latest.city, latest.region].filter(Boolean).join(', ') || 'Unavailable'
    : 'Waiting';

  return (
    <div data-testid="admin-tab-her-tablet" className="space-y-4">
      {/* Pinned Redmi Pad 2 Pro Profile Card (Compact 2×3 Spec Grid) */}
      <section className="rounded-2xl border border-[#F06A98]/35 bg-gradient-to-br from-[#211326] via-[#1B1220] to-[#1D1221] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F06A98]/45 bg-[#F06A98]/18 text-[#FFD5E6]">
              <Tablet className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="text-sm font-bold text-[#FAF4F7]">Redmi Pad 2 Pro Profile</h2>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F06A98]/45 bg-[#F06A98]/18 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#FFD5E6]">
                  <Sparkles className="h-2.5 w-2.5 text-[#F3C969]" aria-hidden="true" />
                  2509BRP2DI
                </span>
              </div>
              <p className="truncate text-[11px] text-[#B9A3B3]">
                {latest && latestMatch
                  ? `${latestMatch.matchReason} · Active ${formatRelativeTimeShort(latest.lastActiveAtMs || latest.openedAtMs)}`
                  : 'Tracks 2509BRP2DI, 800×1280, & PWA 800×1234 (Adreno 810)'}
              </p>
            </div>
          </div>

          {latestMatch && (
            <span className="shrink-0 rounded-full border border-[#F3C969]/40 bg-[#F3C969]/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#F3C969]">
              {latestMatch.browserMode}
            </span>
          )}
        </div>

        {/* 2×3 Spec Grid */}
        <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              <Tablet className="h-3 w-3 text-[#F06A98]" aria-hidden="true" />
              Device
            </p>
            <p className="mt-1 truncate text-xs font-semibold text-[#FAF4F7]">
              Redmi Pad 2 Pro
            </p>
            <p className="truncate font-mono text-[10px] text-[#B9A3B3]">
              {latest ? latest.deviceName : '2509BRP2DI'}
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              <Globe className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
              OS / Browser
            </p>
            <p className="mt-1 truncate text-xs font-semibold text-[#FAF4F7]">
              {latest ? `${latest.osName} ${latest.osVersion}`.trim() : 'Android / HyperOS'}
            </p>
            <p className="truncate text-[10px] text-[#B9A3B3]">
              {latestMatch ? latestMatch.browserMode : 'Chrome / Instagram'}
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              <Monitor className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
              Screen / View
            </p>
            <p className="mt-1 truncate font-mono text-xs font-semibold tabular-nums text-[#FAF4F7]">
              {latest ? latest.screenResolution : '800×1280'}
            </p>
            <p className="truncate font-mono text-[10px] tabular-nums text-[#B9A3B3]">
              {latest ? `View ${latest.viewportSize} · ${latest.pixelRatio}x` : '2x DPR'}
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              <Cpu className="h-3 w-3 text-[#F06A98]" aria-hidden="true" />
              Hardware
            </p>
            <p className="mt-1 truncate font-mono text-xs font-semibold tabular-nums text-[#FAF4F7]">
              {latest
                ? `${latest.ramGb ?? 8}GB · ${latest.cpuCores ?? 8} Cores`
                : '8GB · 8 Cores'}
            </p>
            <p className="truncate text-[10px] text-[#B9A3B3]">
              {latest?.gpuRenderer || 'Adreno 810'}
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              <Wifi className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
              Net &amp; Battery
            </p>
            <p className="mt-1 truncate text-xs font-semibold text-[#FAF4F7]">{networkText}</p>
            <p className="inline-flex items-center gap-1 truncate text-[10px] tabular-nums text-[#B9A3B3]">
              {latest?.batteryCharging ? (
                <BatteryCharging className="h-2.5 w-2.5 text-[#34D399]" aria-hidden="true" />
              ) : (
                <Battery className="h-2.5 w-2.5 text-[#F3C969]" aria-hidden="true" />
              )}
              <span>{batteryText}</span>
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              <MapPin className="h-3 w-3 text-[#F06A98]" aria-hidden="true" />
              Location &amp; ISP
            </p>
            <p className="mt-1 truncate text-xs font-semibold text-[#FAF4F7]">{locationText}</p>
            <p className="truncate text-[10px] text-[#B9A3B3]">
              {latest?.isp || 'Pending ISP'}
            </p>
          </div>
        </div>
      </section>

      {/* Her Milestone Checklist Strip */}
      <section className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#FAF4F7]">
            Her Milestone Checklist
          </h3>
          <span className="rounded-full border border-[#34D399]/35 bg-[#34D399]/12 px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[#34D399]">
            {completedCount}/{milestones.length} Done
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {milestones.map((item) => (
            <div
              key={item.id}
              data-testid={`milestone-${item.id}`}
              data-completed={item.completed ? 'true' : 'false'}
              className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 ${
                item.completed
                  ? 'border-[#34D399]/35 bg-[#34D399]/10'
                  : 'border-[#F4B2CE]/10 bg-[#110B14]/60'
              }`}
            >
              {item.completed ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#34D399]" aria-hidden="true" />
              ) : (
                <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B9A3B3]/45" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p
                  className={`truncate text-[11px] font-semibold ${
                    item.completed ? 'text-[#FAF4F7]' : 'text-[#B9A3B3]'
                  }`}
                >
                  {item.label}
                </p>
                <p className="truncate text-[10px] text-[#B9A3B3]">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Her Filtered Visit Timeline */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#FAF4F7]">
            Her Visit Timeline ({herVisits.length})
          </h3>
          <span className="text-[11px] text-[#B9A3B3]">Newest first</span>
        </div>

        {herVisits.length === 0 ? (
          <div className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] px-4 py-8 text-center">
            <p className="text-sm font-semibold text-[#FAF4F7]">
              No Redmi Pad 2 Pro sessions yet
            </p>
            <p className="mt-1 text-xs text-[#B9A3B3]">
              The moment she opens the site in Chrome, Instagram, or Desktop Mode, her sessions will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {herVisits.map((visit) => (
              <AdminVisitRow
                key={visit.sessionId}
                visit={visit}
                expanded={expandedSessionId === visit.sessionId}
                deleting={deletingSessionId === visit.sessionId}
                onToggleExpand={() => onToggleExpand(visit.sessionId)}
                onDeleteSession={onDeleteSession}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
