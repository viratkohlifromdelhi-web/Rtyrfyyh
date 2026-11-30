import { useRef, useState } from 'react';
import {
  Clapperboard,
  Flame,
  Hourglass,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Snowflake,
  Trophy,
  Unlock,
  X,
  Zap,
} from 'lucide-react';
import {
  LIVE_BROADCAST_MAX_CHARS,
  LIVE_BROADCAST_MOODS,
  LIVE_BROADCAST_PRESETS,
  sanitizeLiveBroadcastMessage,
  type LiveBroadcastMood,
  type LiveBroadcastRecord,
} from '../../utils/liveBroadcastService';
import { getTapliStage } from '../../utils/tapliArenaCore';
import {
  formatCompactIST,
  type HerTapliBreakdown,
} from '../../utils/adminHelpers';
import {
  VAULT_CLAIM_DURATION_MS,
  parseCustomTimerDurationMs,
} from '../../utils/vaultClaimTimer';

const VAULT_TIMER_PRESETS = [
  { id: '1m', label: '+1 min', ms: 60 * 1000 },
  { id: '1h', label: '1 hr', ms: 60 * 60 * 1000 },
  { id: '24h', label: '24 hrs', ms: 24 * 60 * 60 * 1000 },
  { id: '100h', label: '100 hrs', ms: VAULT_CLAIM_DURATION_MS },
] as const;

interface AdminTapliControlsTabProps {
  globalTaplis: number;
  tapliSyncedAtMs: number | null;
  recheckingTapli: boolean;
  mutatingTapli: boolean;
  tapliFeedback: string | null;
  tapliError: string | null;
  herTapliBreakdown: HerTapliBreakdown;
  onRecheckTapli: () => void;
  onSetExactTapli: (targetCount: number) => void;
  onResetTapliToZero: () => void;
  // Vault 100h Gift Timer Admin Control
  vaultTimerState: 'ready' | 'counting' | 'unlocked';
  vaultTimerStatusLabel: string;
  vaultTimerUnlockISTLabel: string;
  mutatingVaultTimer: boolean;
  vaultTimerFeedback: string | null;
  vaultTimerError: string | null;
  onResetVaultTimer: () => void;
  onInstantUnlockVaultTimer: () => void;
  onSetCustomVaultTimer: (remainingMs: number) => void;
  // Pre Midnight Show Preview Launcher (supports 11:55:42 Phase 0 start at 258s)
  onPreviewMidnightShow?: (startSec: 258 | 240 | 180 | 120 | 30) => void;
  // Remote Modino Live Broadcast props
  broadcastMessage: string;
  broadcastMood: LiveBroadcastMood;
  broadcastConfetti: boolean;
  sendingBroadcast: boolean;
  clearingBroadcast: boolean;
  broadcastToast: string | null;
  broadcastError: string | null;
  activeBroadcast: LiveBroadcastRecord | null;
  lastBeamedBroadcast: LiveBroadcastRecord | null;
  activeBroadcastRemainingSec: number;
  onBroadcastMessageChange: (val: string) => void;
  onBroadcastMoodChange: (mood: LiveBroadcastMood) => void;
  onToggleBroadcastConfetti: () => void;
  onBeamLiveBroadcast: () => void;
  onClearLiveBroadcast: () => void;
}

export function AdminTapliControlsTab({
  globalTaplis,
  tapliSyncedAtMs,
  recheckingTapli,
  mutatingTapli,
  tapliFeedback,
  tapliError,
  herTapliBreakdown,
  onRecheckTapli,
  onSetExactTapli,
  onResetTapliToZero,
  vaultTimerState,
  vaultTimerStatusLabel,
  vaultTimerUnlockISTLabel,
  mutatingVaultTimer,
  vaultTimerFeedback,
  vaultTimerError,
  onResetVaultTimer,
  onInstantUnlockVaultTimer,
  onSetCustomVaultTimer,
  onPreviewMidnightShow,
  broadcastMessage,
  broadcastMood,
  broadcastConfetti,
  sendingBroadcast,
  clearingBroadcast,
  broadcastToast,
  broadcastError,
  activeBroadcast,
  lastBeamedBroadcast,
  activeBroadcastRemainingSec,
  onBroadcastMessageChange,
  onBroadcastMoodChange,
  onToggleBroadcastConfetti,
  onBeamLiveBroadcast,
  onClearLiveBroadcast,
}: AdminTapliControlsTabProps) {
  const [exactInput, setExactInput] = useState('');
  const [confirmResetTapli, setConfirmResetTapli] = useState(false);
  const [customHoursInput, setCustomHoursInput] = useState('1');
  const [customMinutesInput, setCustomMinutesInput] = useState('0');
  const broadcastTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const parsedCustomTimerMs = parseCustomTimerDurationMs(customHoursInput, customMinutesInput);
  const canApplyCustomTimer = !mutatingVaultTimer && parsedCustomTimerMs !== null;

  const stage = getTapliStage(globalTaplis);
  const sanitizedPreview = sanitizeLiveBroadcastMessage(broadcastMessage);
  const parsedExact = Number.parseInt(exactInput, 10);
  const canSetExact =
    !mutatingTapli &&
    exactInput.trim() !== '' &&
    Number.isFinite(parsedExact) &&
    parsedExact >= 0 &&
    parsedExact <= 100000;

  return (
    <div data-testid="admin-tab-tapli-controls" className="space-y-4">
      {/* SECTION 1: Live Tapli Counter & Rechecker */}
      <section
        data-testid="admin-tapli-rechecker-card"
        className="space-y-3.5 rounded-2xl border border-[#F3C969]/30 bg-[#1B1220] p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F3C969]/40 bg-[#F3C969]/15 text-[#F3C969]">
              <Zap className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#FAF4F7]">Tapli Counter &amp; Rechecker</h2>
              <p className="text-[11px] text-[#B9A3B3]">
                Live Firestore <code className="font-mono text-[#F3C969]">site_config/tapli_counter</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="tapli-recheck-btn"
            disabled={recheckingTapli}
            onClick={onRecheckTapli}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#F3C969]/40 bg-[#F3C969]/12 px-3 py-1.5 text-[11px] font-semibold text-[#F3C969] transition-colors hover:bg-[#F3C969]/22 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${recheckingTapli ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{recheckingTapli ? 'Syncing...' : 'Recheck / Sync Now ↻'}</span>
          </button>
        </div>

        {/* Big Live Count + Stage Readout */}
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[#F4B2CE]/12 bg-[#110B14] px-4 py-3.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B9A3B3]">
              Global Total Taplis
            </p>
            <p
              data-testid="admin-global-tapli-value"
              className="mt-1 font-mono text-4xl font-bold tabular-nums text-[#F3C969]"
            >
              {globalTaplis.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="text-right">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F06A98]/40 bg-[#F06A98]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFD5E6]">
              Stage {stage.id} · {stage.moodLabel}
            </span>
            <p className="mt-1 font-mono text-[10px] text-[#B9A3B3]">
              {tapliSyncedAtMs
                ? `Synced ${formatCompactIST(tapliSyncedAtMs)} IST`
                : 'Listening live'}
            </p>
          </div>
        </div>

        {/* Set Exact Count + Reset to 0 */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-2">
            <input
              type="number"
              min={0}
              max={100000}
              inputMode="numeric"
              data-testid="tapli-exact-input"
              value={exactInput}
              onChange={(e) => setExactInput(e.target.value)}
              placeholder="Exact count (e.g. 50)"
              className="min-w-0 flex-1 rounded-xl border border-[#F4B2CE]/18 bg-[#110B14] px-3 py-2 font-mono text-xs tabular-nums text-[#FAF4F7] placeholder:text-[#B9A3B3]/60 focus:border-[#F3C969]/65 focus:outline-none"
            />
            <button
              type="button"
              data-testid="tapli-set-exact-btn"
              disabled={!canSetExact}
              onClick={() => {
                if (!canSetExact) return;
                onSetExactTapli(parsedExact);
                setExactInput('');
              }}
              className="shrink-0 cursor-pointer rounded-xl border border-[#F3C969]/45 bg-[#F3C969]/18 px-3.5 py-2 text-xs font-bold text-[#FAF4F7] transition-colors hover:bg-[#F3C969]/28 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {mutatingTapli ? 'Saving...' : 'Set Exact'}
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {confirmResetTapli ? (
              <>
                <button
                  type="button"
                  data-testid="tapli-reset-confirm-btn"
                  disabled={mutatingTapli}
                  onClick={() => {
                    onResetTapliToZero();
                    setConfirmResetTapli(false);
                  }}
                  className="cursor-pointer rounded-xl border border-rose-400/55 bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                >
                  Confirm 0?
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetTapli(false)}
                  className="cursor-pointer rounded-xl border border-white/12 bg-white/[0.05] px-2.5 py-2 text-xs text-[#B9A3B3]"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="tapli-reset-btn"
                disabled={mutatingTapli}
                onClick={() => setConfirmResetTapli(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-[#B9A3B3] transition-colors hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset to 0</span>
              </button>
            )}
          </div>
        </div>

        {tapliFeedback && (
          <p
            role="status"
            className="rounded-xl border border-[#34D399]/35 bg-[#34D399]/12 px-3 py-2 text-[11.5px] font-semibold text-[#34D399]"
          >
            {tapliFeedback}
          </p>
        )}
        {tapliError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/40 bg-rose-500/12 px-3 py-2 text-[11.5px] text-rose-200"
          >
            {tapliError}
          </p>
        )}

        {/* Compact Her Tapli Breakdown */}
        <div className="grid grid-cols-3 gap-2 border-t border-[#F4B2CE]/12 pt-3">
          <div className="rounded-xl border border-white/[0.06] bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#B9A3B3]">
              <Trophy className="h-3 w-3 text-[#F3C969]" aria-hidden="true" />
              Her Peak
            </p>
            <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#FAF4F7]">
              {herTapliBreakdown.sessionPeak}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#B9A3B3]">
              <Flame className="h-3 w-3 text-[#F06A98]" aria-hidden="true" />
              Overdrive
            </p>
            <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#FAF4F7]">
              {herTapliBreakdown.overdriveTriggers}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-[#110B14]/70 p-2.5">
            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#B9A3B3]">
              <Snowflake className="h-3 w-3 text-sky-300" aria-hidden="true" />
              Ice Packs
            </p>
            <p className="mt-1 font-mono text-base font-bold tabular-nums text-[#FAF4F7]">
              {herTapliBreakdown.icePackCooldowns}
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 2: Remote Modino Live Broadcast Studio */}
      <section
        data-testid="owner-live-broadcast-studio"
        className="space-y-3.5 rounded-2xl border border-[#F06A98]/30 bg-gradient-to-br from-[#211326] via-[#1B1220] to-[#231424] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F06A98]/45 bg-[#F06A98]/18 text-[#FFD5E6]">
              <Radio className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#FAF4F7]">Remote Modino Live Broadcast ✨</h2>
              <p className="text-[11px] text-[#B9A3B3]">
                Beam a live speech bubble straight to Modino on her tablet
              </p>
            </div>
          </div>

          <span
            data-testid="live-broadcast-status-pill"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10.5px] font-semibold tabular-nums ${
              activeBroadcastRemainingSec > 0
                ? 'border-[#34D399]/45 bg-[#34D399]/15 text-[#34D399]'
                : 'border-white/12 bg-white/[0.05] text-[#B9A3B3]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                activeBroadcastRemainingSec > 0 ? 'animate-pulse bg-[#34D399]' : 'bg-[#B9A3B3]'
              }`}
            />
            {activeBroadcastRemainingSec > 0
              ? `Live · ${activeBroadcastRemainingSec}s left`
              : 'Standby'}
          </span>
        </div>

        {/* Message Composer */}
        <div className="space-y-1.5">
          <textarea
            ref={broadcastTextareaRef}
            data-testid="live-broadcast-textarea"
            rows={3}
            maxLength={LIVE_BROADCAST_MAX_CHARS}
            value={broadcastMessage}
            onChange={(e) => onBroadcastMessageChange(e.target.value)}
            placeholder="Type a live message for Modino to say on her screen right now..."
            className="w-full resize-none rounded-xl border border-[#F4B2CE]/18 bg-[#110B14] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#FAF4F7] placeholder:text-[#B9A3B3]/55 focus:border-[#F06A98]/65 focus:outline-none"
          />
          <div className="flex items-center justify-between text-[11px] text-[#B9A3B3]">
            <span>Auto-wakes Modino even if sleeping or tucked</span>
            <span
              data-testid="live-broadcast-char-count"
              className={`font-mono tabular-nums ${
                broadcastMessage.length >= LIVE_BROADCAST_MAX_CHARS - 20
                  ? 'text-[#F3C969]'
                  : 'text-[#B9A3B3]'
              }`}
            >
              {broadcastMessage.length}/{LIVE_BROADCAST_MAX_CHARS}
            </span>
          </div>
        </div>

        {/* Mood Selector + Confetti Switch */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="radiogroup" aria-label="Broadcast mood" className="flex flex-wrap gap-1.5">
            {LIVE_BROADCAST_MOODS.map((option) => {
              const selected = broadcastMood === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  data-testid={`live-mood-${option.id}`}
                  onClick={() => onBroadcastMoodChange(option.id)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    selected
                      ? 'border-[#F06A98] bg-[#F06A98]/24 text-[#FFD5E6]'
                      : 'border-white/12 bg-white/[0.04] text-[#B9A3B3] hover:bg-white/[0.08]'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-[#FAF4F7]">
            <span>Confetti 🎊</span>
            <button
              type="button"
              role="switch"
              aria-checked={broadcastConfetti}
              data-testid="live-broadcast-confetti-toggle"
              onClick={onToggleBroadcastConfetti}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                broadcastConfetti ? 'bg-[#F06A98]' : 'bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  broadcastConfetti ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
          </label>
        </div>

        {/* Quick 1-Tap Presets */}
        <div className="space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#B9A3B3]">
            Quick Presets
          </p>
          <div className="flex flex-wrap gap-1.5">
            {LIVE_BROADCAST_PRESETS.map((preset, idx) => (
              <button
                key={preset}
                type="button"
                data-testid={`live-preset-${idx + 1}`}
                onClick={() => {
                  onBroadcastMessageChange(preset);
                  window.requestAnimationFrame(() => broadcastTextareaRef.current?.focus());
                }}
                className="cursor-pointer rounded-xl border border-[#F4B2CE]/16 bg-[#110B14]/70 px-2.5 py-1.5 text-left text-[11px] text-[#FAF4F7] transition-colors hover:border-[#F06A98]/45 hover:bg-[#F06A98]/12"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Beam + Clear */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="beam-live-broadcast-btn"
            disabled={sendingBroadcast || !sanitizedPreview}
            onClick={onBeamLiveBroadcast}
            className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#F06A98] to-[#D94B7D] px-5 py-2 text-xs font-bold text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sendingBroadcast ? 'Beaming...' : 'Broadcast Live ✨'}</span>
          </button>

          <button
            type="button"
            data-testid="clear-live-broadcast-btn"
            disabled={clearingBroadcast || (!activeBroadcast && !lastBeamedBroadcast)}
            onClick={onClearLiveBroadcast}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/14 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-[#B9A3B3] hover:border-rose-400/45 hover:bg-rose-500/12 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{clearingBroadcast ? 'Clearing...' : 'Clear Broadcast'}</span>
          </button>
        </div>

        {broadcastToast && (
          <div
            data-testid="live-broadcast-toast"
            role="status"
            className="rounded-xl border border-[#34D399]/35 bg-[#34D399]/12 px-3 py-2 text-[11.5px] font-semibold text-[#34D399]"
          >
            {broadcastToast}
          </div>
        )}
        {broadcastError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-400/40 bg-rose-500/12 px-3 py-2 text-[11.5px] text-rose-200"
          >
            {broadcastError}
          </div>
        )}

        {(activeBroadcast ?? lastBeamedBroadcast) && (
          <div
            data-testid="live-broadcast-last-preview"
            className="rounded-xl border border-[#F3C969]/25 bg-[#110B14]/80 px-3.5 py-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold text-[#F3C969]">
              <span>Last Beamed · {(activeBroadcast ?? lastBeamedBroadcast)?.mood.toUpperCase()}</span>
              <span className="font-mono tabular-nums text-[#B9A3B3]">
                {activeBroadcastRemainingSec > 0
                  ? `${activeBroadcastRemainingSec}s left`
                  : 'Expired'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#FAF4F7]">
              {(activeBroadcast ?? lastBeamedBroadcast)?.message}
            </p>
          </div>
        )}
      </section>

      {/* SECTION 3: Compact Vault 100h Gift Timer Control */}
      <section
        data-testid="admin-vault-100h-timer-card"
        className="space-y-3 rounded-2xl border border-[#C6A3FF]/30 bg-[#1B1220] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#C6A3FF]/40 bg-[#C6A3FF]/15 text-[#DEC8FF]">
              <Hourglass className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#FAF4F7]">Vault 100h Gift Timer</h2>
              <p className="text-[11px] text-[#B9A3B3]">
                Live Firestore <code className="font-mono text-[#DEC8FF]">site_config/vault_claim_timer</code>
              </p>
            </div>
          </div>

          <span
            data-testid="admin-vault-timer-status-pill"
            className={`inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums ${
              vaultTimerState === 'unlocked'
                ? 'border-[#34D399]/45 bg-[#34D399]/15 text-[#34D399]'
                : vaultTimerState === 'counting'
                  ? 'border-[#F3C969]/45 bg-[#F3C969]/15 text-[#F3C969]'
                  : 'border-white/14 bg-white/[0.05] text-[#B9A3B3]'
            }`}
          >
            {vaultTimerStatusLabel}
          </span>
        </div>

        {vaultTimerUnlockISTLabel && vaultTimerState !== 'ready' && (
          <p className="rounded-xl border border-white/[0.07] bg-[#110B14]/75 px-3 py-2 text-[11.5px] text-[#DFCEDB]">
            {vaultTimerUnlockISTLabel}
          </p>
        )}

        {/* Custom Timer Adjustment + 1-Tap Quick Presets */}
        <div
          data-testid="admin-vault-custom-timer-box"
          className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#110B14]/75 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] font-semibold text-[#DEC8FF]">
              Custom Remaining Time (0 to 100 hrs)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {VAULT_TIMER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`admin-vault-preset-${preset.id}`}
                  disabled={mutatingVaultTimer}
                  onClick={() => onSetCustomVaultTimer(preset.ms)}
                  className="cursor-pointer rounded-full border border-[#C6A3FF]/30 bg-[#C6A3FF]/10 px-2.5 py-1 text-[10.5px] font-semibold text-[#E8DBFF] transition-colors hover:border-[#F3C969]/55 hover:bg-[#F3C969]/18 hover:text-[#FDE68A] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-[82px] flex-1 flex-col gap-1 sm:max-w-[110px]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#B9A3B3]">
                Hours
              </span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="any"
                data-testid="admin-vault-custom-hours-input"
                value={customHoursInput}
                onChange={(e) => setCustomHoursInput(e.target.value)}
                placeholder="0 to 100"
                className="min-h-[36px] w-full rounded-xl border border-white/12 bg-[#1B1220] px-2.5 py-1.5 font-mono text-xs text-[#FAF4F7] outline-none transition-colors focus:border-[#C6A3FF]/65"
              />
            </label>

            <label className="flex min-w-[82px] flex-1 flex-col gap-1 sm:max-w-[110px]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#B9A3B3]">
                Minutes
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                step="1"
                data-testid="admin-vault-custom-minutes-input"
                value={customMinutesInput}
                onChange={(e) => setCustomMinutesInput(e.target.value)}
                placeholder="0 to 59"
                className="min-h-[36px] w-full rounded-xl border border-white/12 bg-[#1B1220] px-2.5 py-1.5 font-mono text-xs text-[#FAF4F7] outline-none transition-colors focus:border-[#C6A3FF]/65"
              />
            </label>

            <button
              type="button"
              data-testid="admin-vault-apply-custom-btn"
              disabled={!canApplyCustomTimer}
              onClick={() => {
                if (parsedCustomTimerMs !== null) {
                  onSetCustomVaultTimer(parsedCustomTimerMs);
                }
              }}
              className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#C6A3FF]/45 bg-[#C6A3FF]/18 px-3.5 py-1.5 text-xs font-bold text-[#F4ECFF] transition-colors hover:bg-[#C6A3FF]/28 disabled:cursor-not-allowed disabled:opacity-40 sm:flex-none"
            >
              <span>{mutatingVaultTimer ? 'Syncing...' : 'Apply Custom Time ⏱️'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="admin-vault-timer-unlock-btn"
            disabled={mutatingVaultTimer || vaultTimerState === 'unlocked'}
            onClick={onInstantUnlockVaultTimer}
            className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#E6B85C] to-[#D49435] px-4 py-2 text-xs font-bold text-[#1A0D18] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
          >
            <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{mutatingVaultTimer ? 'Updating...' : 'Instant Unlock Now'}</span>
          </button>

          <button
            type="button"
            data-testid="admin-vault-timer-reset-btn"
            disabled={mutatingVaultTimer || vaultTimerState === 'ready'}
            onClick={onResetVaultTimer}
            className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/14 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-[#FAF4F7] transition-colors hover:border-rose-400/45 hover:bg-rose-500/15 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Timer</span>
          </button>
        </div>

        {vaultTimerFeedback && (
          <p
            role="status"
            className="rounded-xl border border-[#34D399]/35 bg-[#34D399]/12 px-3 py-2 text-[11.5px] font-semibold text-[#34D399]"
          >
            {vaultTimerFeedback}
          </p>
        )}
        {vaultTimerError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/40 bg-rose-500/12 px-3 py-2 text-[11.5px] text-rose-200"
          >
            {vaultTimerError}
          </p>
        )}
      </section>

      {/* SECTION 4: 4-Minute Pre-Midnight Theatrical Show Preview Launcher */}
      {onPreviewMidnightShow && (
        <section
          data-testid="admin-premidnight-preview-card"
          className="space-y-3 rounded-2xl border border-[#E6B85C]/35 bg-gradient-to-br from-[#231524] via-[#1B1220] to-[#26181F] p-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E6B85C]/45 bg-[#E6B85C]/15 text-[#F6D587]">
              <Clapperboard className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#FAF4F7]">Pre Midnight 4 Min Show Preview 🎬</h2>
              <p className="text-[11px] text-[#B9A3B3]">
                Simulate the 11:56 PM to 12:00 AM IST experience right now without altering the real unlock date
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-testid="admin-preview-full-4min-btn"
              onClick={() => onPreviewMidnightShow(258)}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#F06A98] to-[#D94B7D] px-4 py-2 text-xs font-bold text-white transition-all hover:brightness-110"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview Full 4 Min Show ✨</span>
            </button>

            <button
              type="button"
              data-testid="admin-preview-modino-btn"
              onClick={() => onPreviewMidnightShow(180)}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#F59EBD]/50 bg-[#F59EBD]/15 px-4 py-2 text-xs font-bold text-[#FFD5E5] transition-all hover:bg-[#F59EBD]/25"
            >
              <span>Preview Modino Debut (11:57) 🐰</span>
            </button>

            <button
              type="button"
              data-testid="admin-preview-morgan-btn"
              onClick={() => onPreviewMidnightShow(120)}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#C7B6F5]/45 bg-[#C7B6F5]/15 px-4 py-2 text-xs font-bold text-[#E6DCFF] transition-all hover:bg-[#C7B6F5]/25"
            >
              <span>Preview Morgan Story (11:58) 🎀</span>
            </button>

            <button
              type="button"
              data-testid="admin-preview-30s-btn"
              onClick={() => onPreviewMidnightShow(30)}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#F3C969]/50 bg-[#F3C969]/15 px-4 py-2 text-xs font-bold text-[#F7DDA0] transition-all hover:bg-[#F3C969]/25"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview Final 30s Countdown 🔥</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
