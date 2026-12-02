import { useState } from 'react';
import {
  Database,
  Download,
  EyeOff,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Vibrate,
} from 'lucide-react';
import {
  DEFAULT_CLEAN_SLATE_SELECTION,
  type CleanSlateSelection,
} from '../../utils/adminHelpers';

interface AdminToolsTabProps {
  ownerEmail: string | null;
  visitsCount: number;
  protectedVisitsCount?: number;
  testVisitsCount?: number;
  globalTaplis: number;
  reviewsCount: number;
  voiceNotesCount: number;
  capsulesCount: number;
  runningCleanSlate: boolean;
  cleanSlateToast: string | null;
  cleanSlateError: string | null;
  onRunSelectiveCleanSlate: (selection: CleanSlateSelection) => void;
  onResetVaultClaim?: () => void;
  onDownloadSnapshotJson: () => void;
  ignoreMyDevice: boolean;
  onToggleIgnoreDevice: () => void;
  dbStatusLabel: string;
  dbStatusKind: 'connected' | 'checking' | 'error';
  dbStatusDetail: string;
  onRetestDb: () => void;
  hapticVibrateSupported: boolean;
  hapticInIframe: boolean;
  hapticTestResult: 'idle' | 'accepted' | 'blocked' | 'unsupported';
  onTestHapticBuzz: () => void;
  onSignOut: () => void;
}

export function AdminToolsTab({
  ownerEmail,
  visitsCount,
  protectedVisitsCount = 0,
  testVisitsCount = 0,
  globalTaplis,
  reviewsCount,
  voiceNotesCount,
  capsulesCount,
  runningCleanSlate,
  cleanSlateToast,
  cleanSlateError,
  onRunSelectiveCleanSlate,
  onResetVaultClaim,
  onDownloadSnapshotJson,
  ignoreMyDevice,
  onToggleIgnoreDevice,
  dbStatusLabel,
  dbStatusKind,
  dbStatusDetail,
  onRetestDb,
  hapticVibrateSupported,
  hapticInIframe,
  hapticTestResult,
  onTestHapticBuzz,
  onSignOut,
}: AdminToolsTabProps) {
  const [selection, setSelection] = useState<CleanSlateSelection>(DEFAULT_CLEAN_SLATE_SELECTION);
  const [armedConfirm, setArmedConfirm] = useState(false);

  const selectedCount = Object.values(selection).filter(Boolean).length;

  const toggleOption = (key: keyof CleanSlateSelection) => {
    setArmedConfirm(false);
    setSelection((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div data-testid="admin-tab-tools" className="space-y-4">
      {/* Selective Clean Slate Reset Card */}
      <section
        data-testid="owner-clean-slate-card"
        className="space-y-3 rounded-2xl border border-[#F06A98]/25 bg-[#1B1220] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F06A98]/40 bg-[#F06A98]/15 text-[#FFD5E6]">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#FAF4F7]">Clear Test Data (Hard Protected)</h2>
              <p className="text-[11px] text-[#B9A3B3]">
                Her Tablet &amp; Permanent Archive sessions ({protectedVisitsCount}) are always skipped automatically
              </p>
            </div>
          </div>
          {cleanSlateToast && (
            <span
              role="status"
              data-testid="clean-slate-toast"
              className="rounded-full border border-[#34D399]/40 bg-[#34D399]/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#34D399]"
            >
              {cleanSlateToast}
            </span>
          )}
        </div>

        {/* 5 Checkboxes (Reviews, Voice Notes, Time Capsule UNCHECKED by default) */}
        <div className="space-y-1.5">
          {(
            [
              {
                key: 'visits',
                label: 'Preview & Admin Test Visits Only',
                meta: `${testVisitsCount} test · ${visitsCount} total`,
                safeHint: 'Strictly skips Her Tablet & Permanent Archive 🛡️',
              },
              {
                key: 'tapli',
                label: 'Global Tapli Counter',
                meta: `${globalTaplis} taplis → 0`,
                safeHint: 'Default checked',
              },
              {
                key: 'reviews',
                label: 'Developer Reviews',
                meta: `${reviewsCount} notes`,
                safeHint: 'Protected by default',
              },
              {
                key: 'voiceNotes',
                label: 'Voice Notes',
                meta: `${voiceNotesCount} audio files`,
                safeHint: 'Protected by default',
              },
              {
                key: 'capsules',
                label: '2027 Time Capsule',
                meta: `${capsulesCount} sealed`,
                safeHint: 'Protected by default',
              },
            ] as const
          ).map((item) => {
            const checked = selection[item.key];
            return (
              <label
                key={item.key}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                  checked
                    ? 'border-[#F06A98]/40 bg-[#F06A98]/10'
                    : 'border-white/[0.08] bg-[#110B14]/70 hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    data-testid={`clean-slate-checkbox-${item.key}`}
                    checked={checked}
                    onChange={() => toggleOption(item.key)}
                    className="h-4 w-4 shrink-0 accent-[#F06A98]"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#FAF4F7]">{item.label}</p>
                    <p className="text-[10.5px] text-[#B9A3B3]">{item.safeHint}</p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[#F3C969]">
                  {item.meta}
                </span>
              </label>
            );
          })}
        </div>

        {cleanSlateError && (
          <div className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
            Reset error: {cleanSlateError}
          </div>
        )}

        {/* Double-Tap Confirmation Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {armedConfirm ? (
            <>
              <button
                type="button"
                data-testid="clean-slate-confirm-run-btn"
                disabled={runningCleanSlate || selectedCount === 0}
                onClick={() => {
                  onRunSelectiveCleanSlate(selection);
                  setArmedConfirm(false);
                }}
                className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-rose-400/65 bg-rose-500/25 px-4 py-2 text-xs font-bold text-rose-100 hover:bg-rose-500/35 disabled:opacity-50"
              >
                {runningCleanSlate
                  ? 'Wiping Selected...'
                  : `Tap again to confirm wiping ${selectedCount} item${selectedCount === 1 ? '' : 's'}`}
              </button>
              <button
                type="button"
                disabled={runningCleanSlate}
                onClick={() => setArmedConfirm(false)}
                className="min-h-[40px] cursor-pointer rounded-full border border-white/14 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-[#B9A3B3]"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              data-testid="clean-slate-arm-btn"
              disabled={runningCleanSlate || selectedCount === 0}
              onClick={() => setArmedConfirm(true)}
              className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/14 px-4 py-2 text-xs font-bold text-rose-200 transition-colors hover:bg-rose-500/22 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Wipe Selected ({selectedCount})
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Quick Export + Ignore Device + Diagnostics */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* Quick JSON Backup Export */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-4">
          <div>
            <p className="text-xs font-bold text-[#FAF4F7]">Quick Snapshot Export</p>
            <p className="mt-0.5 text-[11px] text-[#B9A3B3]">
              Download visits, Her Tablet sessions, Taplis, reviews, voice note metadata, and capsules as JSON.
            </p>
          </div>
          <button
            type="button"
            data-testid="download-snapshot-json-btn"
            onClick={onDownloadSnapshotJson}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#F3C969]/45 bg-[#F3C969]/15 px-4 py-2 text-xs font-bold text-[#F3C969] transition-colors hover:bg-[#F3C969]/25"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download Snapshot JSON ⬇</span>
          </button>
        </div>

        {/* Ignore My Own Device */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#F3C969]" aria-hidden="true" />
              <div>
                <p className="text-xs font-bold text-[#FAF4F7]">Ignore My Own Device</p>
                <p className="mt-0.5 text-[11px] text-[#B9A3B3]">
                  {ignoreMyDevice
                    ? 'Active · test visits from this browser are skipped'
                    : 'Off · regular visits from this browser are logged'}
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={ignoreMyDevice}
              data-testid="ignore-owner-toggle"
              onClick={onToggleIgnoreDevice}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                ignoreMyDevice ? 'bg-[#34D399]' : 'bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  ignoreMyDevice ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {onResetVaultClaim && (
            <div className="flex items-center justify-between gap-2 border-t border-[#F4B2CE]/10 pt-2.5">
              <div className="min-w-0">
                <p className="text-[11.5px] font-semibold text-[#FAF4F7]">Pre Launch Vault Test</p>
                <p className="text-[10.5px] text-[#B9A3B3]">
                  Clear saved gift card claim on this device only
                </p>
              </div>
              <button
                type="button"
                data-testid="admin-reset-vault-claim-btn"
                onClick={onResetVaultClaim}
                className="shrink-0 cursor-pointer rounded-full border border-[#F3C969]/45 bg-[#F3C969]/12 px-3 py-1 text-[10.5px] font-semibold text-[#F3C969] transition-colors hover:bg-[#F3C969]/22"
              >
                Reset Vault Claim
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Diagnostics Strip (Firestore + Haptics) */}
      <div className="space-y-2.5 rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Database className="h-4 w-4 shrink-0 text-[#F3C969]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#FAF4F7]">
                Firestore:{' '}
                <span
                  className={
                    dbStatusKind === 'connected'
                      ? 'text-[#34D399]'
                      : dbStatusKind === 'checking'
                        ? 'text-[#F3C969]'
                        : 'text-rose-300'
                  }
                >
                  {dbStatusLabel}
                </span>
              </p>
              <p className="truncate font-mono text-[10px] text-[#B9A3B3]">{dbStatusDetail}</p>
            </div>
          </div>
          <button
            type="button"
            data-testid="firestore-diagnostic-badge"
            data-status={dbStatusKind}
            onClick={onRetestDb}
            className="cursor-pointer rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[11px] font-semibold text-[#FAF4F7] hover:bg-white/10"
          >
            Retest DB
          </button>
        </div>

        <div
          data-testid="owner-haptics-diagnostic"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F4B2CE]/10 pt-2.5"
        >
          <div className="flex items-center gap-2 text-[11px] text-[#B9A3B3]">
            <Vibrate className="h-3.5 w-3.5 shrink-0 text-[#F06A98]" aria-hidden="true" />
            <span>
              Vibrate:{' '}
              <strong className={hapticVibrateSupported ? 'text-[#34D399]' : 'text-rose-300'}>
                {hapticVibrateSupported ? 'Supported' : 'Unsupported'}
              </strong>
              {' · '}
              {hapticInIframe ? 'Iframe' : 'Top Window'}
              {hapticTestResult !== 'idle' ? ` · ${hapticTestResult}` : ''}
            </span>
          </div>
          <button
            type="button"
            data-testid="test-haptic-buzz-btn"
            onClick={onTestHapticBuzz}
            className="cursor-pointer rounded-full border border-[#F3C969]/40 bg-[#F3C969]/12 px-3 py-1 text-[11px] font-semibold text-[#F3C969] hover:bg-[#F3C969]/22"
          >
            Test Buzz
          </button>
        </div>
      </div>

      {/* Signed-in Owner Email Badge + Sign Out */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
              Verified Owner Session
            </p>
            <p className="truncate font-mono text-xs font-semibold text-[#FAF4F7]">
              {ownerEmail || 'Owner Account'}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="admin-sign-out-btn"
          onClick={onSignOut}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.05] px-3.5 py-1.5 text-xs font-semibold text-[#FAF4F7] hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
