import { useMemo, useState } from 'react';
import { Filter, Sparkles } from 'lucide-react';
import type { SiteVisitRecord } from '../../utils/analyticsCore';
import {
  filterAdminVisits,
  isHerRedmiPad2Pro,
  type AdminVisitFilter,
} from '../../utils/adminHelpers';
import { AdminVisitRow } from './AdminVisitRow';

interface AdminAllVisitsTabProps {
  visits: readonly SiteVisitRecord[];
  loading: boolean;
  feedError: string | null;
  expandedSessionId: string | null;
  deletingSessionId: string | null;
  onToggleExpand: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}

const FILTER_OPTIONS: readonly { id: AdminVisitFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'her_tablet', label: 'Her Tablet ✨' },
  { id: 'other', label: 'Other Devices' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'chrome', label: 'Chrome' },
];

export function AdminAllVisitsTab({
  visits,
  loading,
  feedError,
  expandedSessionId,
  deletingSessionId,
  onToggleExpand,
  onDeleteSession,
}: AdminAllVisitsTabProps) {
  const [activeFilter, setActiveFilter] = useState<AdminVisitFilter>('all');
  const [hideShort, setHideShort] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);

  const herCount = useMemo(
    () => visits.filter((v) => isHerRedmiPad2Pro(v).isHers).length,
    [visits],
  );

  const filteredVisits = useMemo(
    () => filterAdminVisits(visits, activeFilter, hideShort),
    [visits, activeFilter, hideShort],
  );

  const visibleVisits = filteredVisits.slice(0, visibleCount);
  const hasMore = filteredVisits.length > visibleCount;

  return (
    <div data-testid="admin-tab-all-visits" className="space-y-3.5">
      {/* Sticky Filter Bar */}
      <div className="sticky top-0 z-10 -mx-1 rounded-2xl border border-[#F4B2CE]/14 bg-[#160E1B]/95 px-3 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = activeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`visits-filter-${opt.id}`}
                  onClick={() => {
                    setActiveFilter(opt.id);
                    setVisibleCount(20);
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? opt.id === 'her_tablet'
                        ? 'border-[#F06A98] bg-[#F06A98]/22 text-[#FFD5E6]'
                        : 'border-[#F3C969]/60 bg-[#F3C969]/18 text-[#FAF4F7]'
                      : 'border-white/10 bg-white/[0.04] text-[#B9A3B3] hover:bg-white/[0.08]'
                  }`}
                >
                  {opt.id === 'her_tablet' && (
                    <Sparkles className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
                  )}
                  <span>{opt.label}</span>
                  {opt.id === 'her_tablet' && (
                    <span className="font-mono text-[10px] tabular-nums opacity-80">
                      ({herCount})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#B9A3B3]">
            <input
              type="checkbox"
              data-testid="visits-hide-short-toggle"
              checked={hideShort}
              onChange={(e) => setHideShort(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#F06A98]"
            />
            <span>Hide &lt;3s</span>
          </label>
        </div>

        <div className="mt-2 flex items-center justify-between text-[10.5px] text-[#B9A3B3]">
          <span className="inline-flex items-center gap-1">
            <Filter className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
            Showing <strong className="font-mono tabular-nums text-[#FAF4F7]">{visibleVisits.length}</strong> of{' '}
            <strong className="font-mono tabular-nums text-[#FAF4F7]">{filteredVisits.length}</strong> sessions
          </span>
          <span className="font-mono">Tap row to inspect</span>
        </div>
      </div>

      {feedError && (
        <div className="rounded-2xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
          Firestore feed error: {feedError}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-[60px] animate-pulse rounded-2xl border border-[#F4B2CE]/10 bg-[#1B1220]"
            />
          ))}
        </div>
      ) : filteredVisits.length === 0 ? (
        <div className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] px-5 py-10 text-center">
          <p className="text-sm font-semibold text-[#FAF4F7]">No matching sessions</p>
          <p className="mt-1 text-xs text-[#B9A3B3]">
            Try switching filters or disabling Hide &lt;3s Visits.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {visibleVisits.map((visit) => (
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

          {hasMore && (
            <div className="pt-1 text-center">
              <button
                type="button"
                data-testid="visits-load-more-btn"
                onClick={() => setVisibleCount((prev) => prev + 20)}
                className="inline-flex cursor-pointer items-center justify-center rounded-full border border-[#F4B2CE]/25 bg-[#1B1220] px-5 py-2 text-xs font-semibold text-[#FAF4F7] transition-colors hover:border-[#F06A98]/50 hover:bg-[#24162B]"
              >
                Load 20 More ({filteredVisits.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
