import { CloudCheck, RefreshCw, WifiOff } from 'lucide-react';
import { useOfflineEngineStatus } from '../utils/offlinePrecache';
import { formatOfflineBannerViewModel } from '../utils/offlineSyncCore';

/**
 * Ultra-clean, warm pastel connectivity pill that stays 100% hidden during normal online use.
 * Renders ONLY when:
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
  const vm = formatOfflineBannerViewModel({
    isOnline: status.isOnline,
    pendingCount: status.pendingCount,
    isSyncing: status.isSyncing,
    justSyncedCount: status.justSyncedCount,
    offlineReady: status.offlineReady,
  });

  if (!vm.visible) return null;

  const toneClasses =
    vm.tone === 'offline'
      ? 'border-[#E9C4D6] bg-[#FFF7FB]/95 text-[#5E234E] shadow-[0_10px_28px_-14px_rgba(176,62,106,0.34)]'
      : vm.tone === 'syncing'
        ? 'border-[#E6C995] bg-[#FFFBF0]/95 text-[#6B4416] shadow-[0_10px_28px_-14px_rgba(166,118,52,0.30)]'
        : 'border-[#C8DFCE] bg-[#F5FBF6]/95 text-[#275A3C] shadow-[0_10px_28px_-14px_rgba(45,122,76,0.28)]';

  const isStickyBelowHeader = placement === 'sticky-below-header';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-status-pill"
      data-tone={vm.tone}
      className={
        isStickyBelowHeader
          ? 'pointer-events-none sticky z-[35] flex w-full justify-center px-3 pt-2.5 pb-1'
          : 'pointer-events-none fixed left-1/2 z-[10050] -translate-x-1/2 px-3'
      }
      style={{
        top: isStickyBelowHeader
          ? 'calc(var(--header-h, 58px) + var(--safe-top, 0px))'
          : 'calc(14px + var(--safe-top, 0px))',
      }}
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
