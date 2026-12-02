import { useEffect, useState } from 'react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  Battery,
  BatteryCharging,
  ChevronDown,
  ChevronUp,
  Cpu,
  MapPin,
  Monitor,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
} from 'lucide-react';
import { buildFirestoreErrorInfo, db, OperationType } from '../../firebase';
import {
  formatDuration,
  formatElapsedOffset,
  formatISTTime,
  type SiteVisitRecord,
  type VisitEventRecord,
} from '../../utils/analyticsCore';
import {
  classifyVisitArchiveStatus,
  formatCompactIST,
  getCompactSourceLabel,
  isHerRedmiPad2Pro,
} from '../../utils/adminHelpers';

interface AdminVisitRowProps {
  visit: SiteVisitRecord;
  expanded: boolean;
  deleting: boolean;
  onToggleExpand: () => void;
  onDeleteSession: (sessionId: string) => void;
}

function CompactSessionTimeline({ sessionId }: { sessionId: string }) {
  const [events, setEvents] = useState<VisitEventRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!db) {
      setLoading(false);
      setErrorMsg('Firestore unavailable');
      return;
    }

    const eventsPath = `site_visits/${sessionId}/events`;
    let unsub: Unsubscribe | null = null;
    try {
      const q = query(
        collection(db, 'site_visits', sessionId, 'events'),
        orderBy('eventTimeMs', 'asc'),
      );
      unsub = onSnapshot(
        q,
        (snapshot) => {
          const next: VisitEventRecord[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            const eventTimeMs = typeof d.eventTimeMs === 'number' ? d.eventTimeMs : Date.now();
            return {
              id: docSnap.id,
              eventTimeMs,
              eventTimeIST:
                typeof d.eventTimeIST === 'string' && d.eventTimeIST
                  ? d.eventTimeIST
                  : formatISTTime(eventTimeMs),
              elapsedSeconds: typeof d.elapsedSeconds === 'number' ? d.elapsedSeconds : 0,
              eventType: typeof d.eventType === 'string' ? d.eventType : 'event',
              elementName: typeof d.elementName === 'string' ? d.elementName : 'Interaction',
              details:
                d.details && typeof d.details === 'object' && !Array.isArray(d.details)
                  ? (d.details as Record<string, unknown>)
                  : {},
            };
          });
          setEvents(next);
          setLoading(false);
          setErrorMsg(null);
        },
        (error) => {
          const info = buildFirestoreErrorInfo(error, OperationType.LIST, eventsPath);
          setErrorMsg(info.error);
          setLoading(false);
        },
      );
    } catch (error) {
      const info = buildFirestoreErrorInfo(error, OperationType.LIST, eventsPath);
      setErrorMsg(info.error);
      setLoading(false);
    }

    return () => {
      if (unsub) unsub();
    };
  }, [sessionId]);

  if (loading) {
    return (
      <div className="rounded-xl border border-[#F4B2CE]/10 bg-[#110B14] px-3 py-2.5 text-[11.5px] text-[#B9A3B3]">
        Loading interaction timeline...
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11.5px] text-rose-200">
        Events error: {errorMsg}
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="rounded-xl border border-[#F4B2CE]/10 bg-[#110B14] px-3 py-2.5 text-[11.5px] text-[#B9A3B3]">
        No interactions logged in this session.
      </div>
    );
  }

  return (
    <div
      data-testid={`session-timeline-${sessionId}`}
      className="rounded-xl border border-[#F4B2CE]/12 bg-[#110B14] p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#F3C969]">
        <span>Event Timeline ({events.length})</span>
        <span className="font-mono text-[#B9A3B3]">IST</span>
      </div>
      <ol className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {events.map((ev) => {
          const detailEntries = Object.entries(ev.details);
          return (
            <li
              key={ev.id}
              className="rounded-lg border border-white/[0.06] bg-[#1B1220]/70 px-2.5 py-1.5 text-[11.5px]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate font-medium text-[#FAF4F7]">{ev.elementName}</span>
                  <span className="shrink-0 rounded bg-[#F06A98]/15 px-1.5 py-0.5 font-mono text-[9.5px] text-[#F79FC0]">
                    {ev.eventType}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#B9A3B3]">
                  <span className="text-[#34D399]">{formatElapsedOffset(ev.elapsedSeconds)}</span>
                  {' · '}
                  {ev.eventTimeIST}
                </span>
              </div>
              {detailEntries.length > 0 && (
                <p className="mt-1 truncate font-mono text-[10px] text-[#B9A3B3]">
                  {detailEntries.map(([k, v]) => `${k}=${String(v)}`).join(' · ')}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function AdminVisitRow({
  visit,
  expanded,
  deleting,
  onToggleExpand,
  onDeleteSession,
}: AdminVisitRowProps) {
  const [showRawIp, setShowRawIp] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const match = isHerRedmiPad2Pro(visit);
  const archiveStatus = classifyVisitArchiveStatus(visit);
  const isProtectedArchive = archiveStatus.isHerTablet || archiveStatus.permanentArchive;
  const sourceLabel = getCompactSourceLabel(visit, match);
  const compactTime = formatCompactIST(visit.openedAtMs);

  const batteryText =
    visit.batteryLevel !== null
      ? `${visit.batteryLevel}%${visit.batteryCharging === true ? ' ⚡' : ''}`
      : 'N/A';

  const netSpeed = [
    visit.connectionType || visit.effectiveType?.toUpperCase(),
    visit.downlinkMbps !== null ? `${visit.downlinkMbps} Mbps` : null,
    visit.rttMs !== null ? `${visit.rttMs}ms` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const locationText =
    [visit.city, visit.region, visit.country].filter(Boolean).join(', ') || 'Unavailable';

  return (
    <article
      data-testid={`visit-card-${visit.sessionId}`}
      data-her-tablet={match.isHers ? 'true' : 'false'}
      className={`overflow-hidden rounded-2xl border transition-colors ${
        match.isHers
          ? 'border-[#F06A98]/35 bg-[#1B1220]'
          : 'border-[#F4B2CE]/14 bg-[#1B1220]'
      }`}
    >
      {/* Ultra-compact ~58px collapsed header row */}
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        className="w-full cursor-pointer px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#F06A98]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 rounded-md bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[#F3C969]">
              #{visit.visitNumber}
            </span>
            {match.isHers ? (
              <span className="inline-flex min-w-0 items-center gap-1 truncate rounded-full border border-[#F06A98]/45 bg-gradient-to-r from-[#F06A98]/22 to-[#F3C969]/18 px-2 py-0.5 text-[10.5px] font-bold text-[#FFD5E6]">
                <Sparkles className="h-2.5 w-2.5 shrink-0 text-[#F3C969]" aria-hidden="true" />
                <span className="truncate">Her Tablet</span>
              </span>
            ) : (
              <span className="truncate text-[12.5px] font-semibold text-[#FAF4F7]">
                {visit.deviceName}
              </span>
            )}
            <span
              className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                sourceLabel === 'IG'
                  ? 'border-[#F06A98]/35 bg-[#F06A98]/15 text-[#F8B4CE]'
                  : sourceLabel === 'PWA'
                    ? 'border-[#34D399]/40 bg-[#34D399]/14 text-[#34D399]'
                    : sourceLabel === 'Chrome Desktop'
                      ? 'border-[#F3C969]/35 bg-[#F3C969]/12 text-[#F3C969]'
                      : 'border-white/10 bg-white/[0.05] text-[#B9A3B3]'
              }`}
            >
              {sourceLabel}
            </span>
          </div>

          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#B9A3B3]">
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </div>

        {/* Line 2: compact IST timestamp · Duration · Scroll · Events */}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] tabular-nums text-[#B9A3B3]">
          <span className="truncate font-mono text-[10.5px]">{compactTime}</span>
          <div className="flex shrink-0 items-center gap-2 font-mono text-[10.5px]">
            <span className="text-[#FAF4F7]">{formatDuration(visit.durationSeconds)}</span>
            <span className="text-[#F3C969]">{visit.maxScrollPct}%</span>
            <span className="text-[#34D399]">{visit.totalInteractions} ev</span>
          </div>
        </div>
      </button>

      {/* Expanded 2×2 Bento Grid + Timeline */}
      {expanded && (
        <div className="space-y-2.5 border-t border-[#F4B2CE]/12 bg-[#140D18] p-3">
          {/* Device recognition banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {match.isHers ? (
                <span className="rounded-full border border-[#F06A98]/40 bg-[#F06A98]/14 px-2 py-0.5 font-semibold text-[#FFD5E6]">
                  {match.deviceTag}
                </span>
              ) : (
                <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 font-medium text-[#B9A3B3]">
                  {match.deviceTag}
                </span>
              )}
              {isProtectedArchive && (
                <span
                  data-testid={`visit-archive-badge-${visit.sessionId}`}
                  className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/40 bg-[#34D399]/14 px-2 py-0.5 text-[10px] font-semibold text-[#34D399]"
                >
                  <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Permanent Archive</span>
                </span>
              )}
              {archiveStatus.isPreviewTest && !isProtectedArchive && (
                <span className="rounded-full border border-[#F3C969]/35 bg-[#F3C969]/12 px-2 py-0.5 text-[10px] font-semibold text-[#F3C969]">
                  Preview Test
                </span>
              )}
              <span className="text-[#B9A3B3]">{match.matchReason}</span>
            </div>
            <span className="font-mono text-[10px] text-[#B9A3B3]">
              {visit.osName} {visit.osVersion} · {visit.browserName}
            </span>
          </div>

          {/* 2×2 Compact Bento Grid */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* Box 1: Display */}
            <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#1B1220] p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B9A3B3]">
                <Monitor className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
                <span>Display</span>
              </div>
              <p className="mt-1 font-mono text-[11.5px] font-semibold tabular-nums text-[#FAF4F7]">
                {visit.screenResolution} <span className="text-[#B9A3B3]">· View</span> {visit.viewportSize}
              </p>
              <p className="mt-0.5 text-[10.5px] text-[#B9A3B3]">
                {visit.pixelRatio}x DPR · {visit.orientation} · {visit.colorScheme}
              </p>
            </div>

            {/* Box 2: Hardware */}
            <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#1B1220] p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B9A3B3]">
                <Cpu className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
                <span>Hardware</span>
              </div>
              <p className="mt-1 font-mono text-[11.5px] font-semibold tabular-nums text-[#FAF4F7]">
                {visit.ramGb !== null ? `${visit.ramGb} GB RAM` : 'RAM N/A'} ·{' '}
                {visit.cpuCores !== null ? `${visit.cpuCores} Cores` : 'CPU N/A'}
              </p>
              <p
                className="mt-0.5 truncate text-[10.5px] text-[#B9A3B3]"
                title={visit.gpuRenderer ?? ''}
              >
                {visit.gpuRenderer || 'GPU Unavailable'}
              </p>
            </div>

            {/* Box 3: Connection & Battery */}
            <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#1B1220] p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B9A3B3]">
                <Wifi className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
                <span>Network &amp; Battery</span>
              </div>
              <p className="mt-1 truncate text-[11.5px] font-semibold text-[#FAF4F7]">
                {netSpeed || 'Network N/A'}
              </p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] text-[#B9A3B3]">
                {visit.batteryCharging ? (
                  <BatteryCharging className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
                ) : (
                  <Battery className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
                )}
                <span className="tabular-nums">Battery {batteryText}</span>
              </p>
            </div>

            {/* Box 4: Location & ISP (collapsible IP/Coords so long IPv6 never overflows) */}
            <div className="min-w-0 rounded-xl border border-[#F4B2CE]/12 bg-[#1B1220] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B9A3B3]">
                  <MapPin className="h-3 w-3 text-[#F06A98]" aria-hidden="true" />
                  <span>Location &amp; ISP</span>
                </div>
                {(visit.ipAddress || visit.approxCoords) && (
                  <button
                    type="button"
                    onClick={() => setShowRawIp((prev) => !prev)}
                    className="cursor-pointer rounded-full border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[9.5px] font-semibold text-[#F3C969] hover:bg-white/10"
                  >
                    {showRawIp ? 'Hide IP' : 'IP & Coords'}
                  </button>
                )}
              </div>
              <p className="mt-1 truncate text-[11.5px] font-semibold text-[#FAF4F7]">
                {locationText}
                {visit.postal ? ` (${visit.postal})` : ''}
              </p>
              <p className="mt-0.5 truncate text-[10.5px] text-[#B9A3B3]">
                {visit.isp || visit.timezone}
              </p>
              {showRawIp && (
                <div className="mt-1.5 space-y-0.5 rounded-lg bg-[#110B14] px-2 py-1.5 font-mono text-[10px] break-all text-[#B9A3B3]">
                  {visit.ipAddress && <p>IP: {visit.ipAddress}</p>}
                  {visit.approxCoords && <p>Coords: {visit.approxCoords}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Live Subcollection Event Timeline */}
          <CompactSessionTimeline sessionId={visit.sessionId} />

          {/* Hard Delete Protection Row */}
          <div className="flex items-center justify-end gap-2 pt-0.5">
            {isProtectedArchive ? (
              <span
                data-testid={`visit-protected-pill-${visit.sessionId}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/35 bg-[#34D399]/10 px-3 py-1 text-[11px] font-semibold text-[#34D399]"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Protected Archive 🛡️</span>
              </span>
            ) : confirmDelete ? (
              <>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => onDeleteSession(visit.sessionId)}
                  className="cursor-pointer rounded-full border border-rose-400/50 bg-rose-500/20 px-3 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                >
                  {deleting ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="cursor-pointer rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-[#B9A3B3] hover:bg-white/10"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#B9A3B3] transition-colors hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>Delete Test Session</span>
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
