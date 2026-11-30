import { CloudCheck, RefreshCw, Sparkles, WifiOff } from 'lucide-react';
import {
  applyPendingPwaUpdate,
  useOfflineEngineStatus,
  usePwaUpdateAvailable,
} from '../utils/offlinePrecache';
import { formatOfflineBannerViewModel } from '../utils/offlineSyncCore';
import { PWA_UPDATE_PILL_LABEL } from '../utils/pwaUpdateCore';

/**
 * Ultra-clean, warm pastel connectivity & deferred PWA update pill that stays 100% hidden during normal online use.
 * Renders ONLY when:
 *   - A new PWA version activated while the user was watching video/story or recording (`Fresh Update Ready · Tap to Refresh ✨`), OR
 *   - Device is offline / Airplane Mode (`Offline Mode · All memories ready ✨`), OR
 *   - Queued offline memories are actively syncing (`Syncing N saved memories...`), OR
 *   - Briefly (3.4s) right after queued offline memories finish syncing (`N saved memories synced ✨`).
 * Strictly zero visible dashes and safe-area aware for Redmi Pad 2 Pro & standalone PWAs.
 */
interface OfflineStatusPillProps {
  placement?: 'fixed-top' | 'sticky-below-header';
}

export function OfflineStatusPill({ placement = 'fixed-top' }: OfflineStatusPillProps) {
  const status = useOfflineEngineStatus();
  const updateAvailable = usePwaUpdateAvailable();
  const vm = formatOfflineBannerViewModel({
    isOnline: status.isOnline,
    pendingCount: status.pendingCount,
    isSyncing: status.isSyncing,
    justSyncedCount: status.justSyncedCount,
    offlineReady: status.offlineReady,
  });

  if (!vm.visible && !updateAvailable) return null;

  const isStickyBelowHeader = placement === 'sticky-below-header';
  const positionClass = isStickyBelowHeader
    ? 'pointer-events-none sticky z-[35] flex w-full justify-center px-3 pt-2.5 pb-1'
    : 'pointer-events-none fixed left-1/2 z-[10050] -translate-x-1/2 px-3';
  const topStyle = {
    top: isStickyBelowHeader
      ? 'calc(var(--header-h, 58px) + var(--safe-top, 0px))'
      : 'calc(14px + var(--safe-top, 0px))',
  };

  if (updateAvailable && status.isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="pwa-update-ready-pill"
        className={positionClass}
        style={topStyle}
      >
        <button
          type="button"
          onClick={applyPendingPwaUpdate}
          className="pointer-events-auto inline-flex max-w-[92vw] cursor-pointer items-center gap-2 rounded-full border border-[#E6B85C]/70 bg-[#FFFDF7]/96 px-3.5 py-1.5 text-[12px] font-semibold tracking-[0.01em] text-[#5E234E] shadow-[0_12px_28px_-12px_rgba(217,156,64,0.42)] backdrop-blur-md transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D94B7D]" aria-hidden="true" />
          <span className="truncate">{PWA_UPDATE_PILL_LABEL}</span>
        </button>
      </div>
    );
  }

  if (!vm.visible) return null;

  const toneClasses =
    vm.tone === 'offline'
      ? 'border-[#E9C4D6] bg-[#FFF7FB]/95 text-[#5E234E] shadow-[0_10px_28px_-14px_rgba(176,62,106,0.34)]'
      : vm.tone === 'syncing'
        ? 'border-[#E6C995] bg-[#FFFBF0]/95 text-[#6B4416] shadow-[0_10px_28px_-14px_rgba(166,118,52,0.30)]'
        : 'border-[#C8DFCE] bg-[#F5FBF6]/95 text-[#275A3C] shadow-[0_10px_28px_-14px_rgba(45,122,76,0.28)]';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-status-pill"
      data-tone={vm.tone}
      className={positionClass}
      style={topStyle}
    >
      <div
        className={`inline-flex max-w-[92vw] items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold tracking-[0.01em] backdrop-blur-md transition-all duration-300 ${toneClasses}`}
      >
        {vm.tone === 'offline' && <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#C83D71]" aria-hidden="true" />}
        {vm.tone === 'syncing' && (
          <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-[#B87D28]" aria-hidden="true" />
        )}
        {vm.tone === 'synced' && <CloudCheck className="h-3.5 w-3.5 shrink-0 text-[#2E7D4B]" aria-hidden="true" />}
        <span className="truncate">{vm.label}</span>
      </div>
    </div>
  );
}
