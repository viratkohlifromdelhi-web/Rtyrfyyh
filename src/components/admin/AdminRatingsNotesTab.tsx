import { useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  MessageSquareHeart,
  Mic,
  Play,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import type { SiteVisitRecord } from '../../utils/analyticsCore';
import {
  computeDeveloperReviewSummary,
  type DeveloperReviewDashboardRecord,
} from '../../utils/developerReviewCore';
import type { SealedTimeCapsuleRecord } from '../../utils/timeCapsuleCore';
import {
  buildVoiceNoteDownloadFilename,
  formatAudioFileSize,
  formatVoiceDuration,
  formatVoiceNoteISTTimestamp,
  type VoiceNoteMetaRecord,
} from '../../utils/voiceNoteService';
import { countWords, isHerRedmiPad2Pro } from '../../utils/adminHelpers';

type RatingsSubTab = 'reviews' | 'voice_notes' | 'capsules';

interface AdminRatingsNotesTabProps {
  visits: readonly SiteVisitRecord[];
  reviews: readonly DeveloperReviewDashboardRecord[];
  loadingReviews: boolean;
  reviewsError: string | null;
  deletingReviewId: string | null;
  onDeleteReview: (reviewId: string) => void;
  voiceNotes: readonly VoiceNoteMetaRecord[];
  loadingVoiceNotes: boolean;
  voiceNotesError: string | null;
  loadedVoiceAudioUrls: Record<string, string>;
  loadingVoiceAudioId: string | null;
  deletingVoiceId: string | null;
  onLoadAndPlayVoiceNote: (note: VoiceNoteMetaRecord) => void;
  onDeleteVoiceNote: (noteId: string) => void;
  capsules: readonly SealedTimeCapsuleRecord[];
  loadingCapsules: boolean;
  capsulesError: string | null;
  deletingCapsuleId: string | null;
  onDeleteCapsule: (capsuleId: string) => void;
}

export function AdminRatingsNotesTab({
  visits,
  reviews,
  loadingReviews,
  reviewsError,
  deletingReviewId,
  onDeleteReview,
  voiceNotes,
  loadingVoiceNotes,
  voiceNotesError,
  loadedVoiceAudioUrls,
  loadingVoiceAudioId,
  deletingVoiceId,
  onLoadAndPlayVoiceNote,
  onDeleteVoiceNote,
  capsules,
  loadingCapsules,
  capsulesError,
  deletingCapsuleId,
  onDeleteCapsule,
}: AdminRatingsNotesTabProps) {
  const [subTab, setSubTab] = useState<RatingsSubTab>('reviews');
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);
  const [confirmDeleteVoiceId, setConfirmDeleteVoiceId] = useState<string | null>(null);
  const [confirmDeleteCapsuleId, setConfirmDeleteCapsuleId] = useState<string | null>(null);
  const [revealedCapsuleIds, setRevealedCapsuleIds] = useState<Record<string, boolean>>({});

  const herSessionIds = new Set(
    visits.filter((v) => isHerRedmiPad2Pro(v).isHers).map((v) => v.sessionId),
  );
  const reviewSummary = computeDeveloperReviewSummary(reviews);
  const hasGoldBonus = reviews.some((r) => r.isBonusRating || r.rating === 10);

  return (
    <div data-testid="admin-tab-ratings-notes" className="space-y-4">
      {/* 3-Way Sub-Pill Switcher */}
      <div
        role="tablist"
        aria-label="Ratings and notes sections"
        className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-1.5"
      >
        {(
          [
            { id: 'reviews', label: 'Reviews', count: reviews.length, icon: MessageSquareHeart },
            { id: 'voice_notes', label: 'Voice Notes', count: voiceNotes.length, icon: Mic },
            { id: 'capsules', label: 'Time Capsule', count: capsules.length, icon: Mail },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`ratings-subtab-${tab.id}`}
              onClick={() => setSubTab(tab.id)}
              className={`flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11.5px] font-semibold transition-colors ${
                active
                  ? 'bg-[#F06A98]/22 text-[#FFD5E6] ring-1 ring-[#F06A98]/45'
                  : 'text-[#B9A3B3] hover:bg-white/[0.04] hover:text-[#FAF4F7]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
              <span className="shrink-0 rounded-full bg-black/30 px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: REVIEWS */}
      {subTab === 'reviews' && (
        <section data-testid="dashboard-developer-reviews-panel" className="space-y-3">
          {/* Summary Header */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
                Total
              </p>
              <p
                data-testid="reviews-stat-total"
                className="mt-1 font-mono text-xl font-bold tabular-nums text-[#FAF4F7]"
              >
                {reviewSummary.totalNotes}
              </p>
            </div>
            <div
              className={`rounded-2xl border p-3 ${
                hasGoldBonus
                  ? 'border-[#F3C969]/45 bg-[#231B14]'
                  : 'border-[#F4B2CE]/14 bg-[#1B1220]'
              }`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
                Avg Rating
              </p>
              <p
                data-testid="reviews-stat-avg"
                className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F3C969]"
              >
                {reviewSummary.averageRatingLabel}
              </p>
              {hasGoldBonus && (
                <p className="mt-0.5 text-[10px] font-semibold text-[#F3C969]">10/5 Gold Egg ✨</p>
              )}
            </div>
            <div className="min-w-0 rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#B9A3B3]">
                Top Pick
              </p>
              <p
                data-testid="reviews-stat-top-fav"
                className="mt-1.5 truncate text-xs font-semibold text-[#F79FC0]"
              >
                {reviewSummary.topFavorite}
              </p>
            </div>
          </div>

          {reviewsError && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200">
              Reviews error: {reviewsError}
            </div>
          )}

          {loadingReviews ? (
            <div className="h-24 animate-pulse rounded-2xl border border-[#F4B2CE]/12 bg-[#1B1220]" />
          ) : reviews.length === 0 ? (
            <div className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[#FAF4F7]">No reviews received yet</p>
              <p className="mt-1 text-xs text-[#B9A3B3]">
                Ratings and birthday notes sent from the main page will stream here live.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {reviews.map((rev) => {
                const isHer = herSessionIds.has(rev.sessionId) || rev.deviceType === 'Tablet';
                const isConfirming = confirmDeleteReviewId === rev.reviewId;
                const isDeleting = deletingReviewId === rev.reviewId;
                return (
                  <article
                    key={rev.reviewId}
                    data-testid={`dashboard-review-card-${rev.reviewId}`}
                    className={`rounded-2xl border p-3.5 ${
                      rev.isBonusRating
                        ? 'border-[#F3C969]/45 bg-[#1D161E]'
                        : 'border-[#F4B2CE]/14 bg-[#1B1220]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                            rev.isBonusRating
                              ? 'border-[#F3C969]/65 bg-[#F3C969]/20 text-[#FCE39E]'
                              : 'border-[#F3C969]/35 bg-[#F3C969]/12 text-[#F3C969]'
                          }`}
                        >
                          <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>
                            {rev.rating}/5{rev.isBonusRating ? ' GOLD ✨' : ''}
                          </span>
                        </span>
                        {isHer ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#F06A98]/45 bg-[#F06A98]/18 px-2 py-0.5 text-[10px] font-bold text-[#FFD5E6]">
                            <Sparkles className="h-2.5 w-2.5 text-[#F3C969]" aria-hidden="true" />
                            Her Tablet
                          </span>
                        ) : (
                          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#B9A3B3]">
                            {rev.deviceType}
                          </span>
                        )}
                        <span className="font-mono text-[10.5px] text-[#B9A3B3]">
                          #{rev.noteNumber} · {rev.submittedAtIST}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => {
                                onDeleteReview(rev.reviewId);
                                setConfirmDeleteReviewId(null);
                              }}
                              className="cursor-pointer rounded-full border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteReviewId(null)}
                              className="cursor-pointer rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[10.5px] text-[#B9A3B3]"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReviewId(rev.reviewId)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10.5px] text-[#B9A3B3] hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {rev.bestThings.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {rev.bestThings.map((fav) => (
                          <span
                            key={fav}
                            className="rounded-full border border-[#F06A98]/30 bg-[#F06A98]/12 px-2.5 py-0.5 text-[10.5px] font-medium text-[#FFD5E6]"
                          >
                            {fav}
                          </span>
                        ))}
                        {rev.sessionTaplis > 0 && (
                          <span className="rounded-full border border-[#F3C969]/30 bg-[#F3C969]/10 px-2.5 py-0.5 font-mono text-[10.5px] tabular-nums text-[#F3C969]">
                            {rev.sessionTaplis} taplis
                          </span>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 rounded-xl border border-white/[0.07] bg-[#110B14]/75 px-3 py-2.5 text-xs leading-relaxed text-[#FAF4F7]">
                      {rev.message ? (
                        <p className="whitespace-pre-wrap break-words">{rev.message}</p>
                      ) : (
                        <p className="italic text-[#B9A3B3]">No written message included</p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 2: VOICE NOTES */}
      {subTab === 'voice_notes' && (
        <section data-testid="dashboard-voice-notes-panel" className="space-y-3">
          {voiceNotesError && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200">
              Voice notes error: {voiceNotesError}
            </div>
          )}

          {loadingVoiceNotes ? (
            <div className="h-24 animate-pulse rounded-2xl border border-[#F4B2CE]/12 bg-[#1B1220]" />
          ) : voiceNotes.length === 0 ? (
            <div className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[#FAF4F7]">No voice notes received yet</p>
              <p className="mt-1 text-xs text-[#B9A3B3]">
                Voice messages from the floating bubble will appear here with instant stitching and download.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {voiceNotes.map((note) => {
                const loadedUrl = loadedVoiceAudioUrls[note.noteId] ?? null;
                const isLoadingAudio = loadingVoiceAudioId === note.noteId;
                const isConfirming = confirmDeleteVoiceId === note.noteId;
                const isDeleting = deletingVoiceId === note.noteId;
                const isHer = note.deviceType === 'Tablet';
                const downloadName = buildVoiceNoteDownloadFilename(
                  note.title,
                  note.noteId,
                  note.mimeType,
                );

                return (
                  <article
                    key={note.noteId}
                    data-testid={`dashboard-voice-card-${note.noteId}`}
                    className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[#FAF4F7]">
                            {note.title || 'Untitled Voice Note'}
                          </span>
                          <span className="rounded-full border border-[#F06A98]/35 bg-[#F06A98]/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-[#FFD5E6]">
                            {formatVoiceDuration(note.durationSec)}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[#B9A3B3]">
                            {formatAudioFileSize(note.sizeBytes)}
                          </span>
                          {isHer ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#F06A98]/45 bg-[#F06A98]/18 px-2 py-0.5 text-[10px] font-bold text-[#FFD5E6]">
                              <Sparkles className="h-2.5 w-2.5 text-[#F3C969]" aria-hidden="true" />
                              Her Tablet
                            </span>
                          ) : (
                            <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] text-[#B9A3B3]">
                              {note.deviceType}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 font-mono text-[10.5px] text-[#B9A3B3]">
                          {formatVoiceNoteISTTimestamp(note.createdAtMs)} · {note.chunkCount}{' '}
                          {note.chunkCount === 1 ? 'chunk' : 'chunks'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!loadedUrl && (
                          <button
                            type="button"
                            data-testid={`dashboard-voice-load-${note.noteId}`}
                            disabled={isLoadingAudio}
                            onClick={() => onLoadAndPlayVoiceNote(note)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#F06A98]/50 bg-[#F06A98]/22 px-3 py-1 text-[11px] font-bold text-[#FFD5E6] transition-colors hover:bg-[#F06A98]/32 disabled:opacity-50"
                          >
                            {isLoadingAudio ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                            )}
                            <span>{isLoadingAudio ? 'Stitching...' : 'Load & Play ▶'}</span>
                          </button>
                        )}

                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => {
                                onDeleteVoiceNote(note.noteId);
                                setConfirmDeleteVoiceId(null);
                              }}
                              className="cursor-pointer rounded-full border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-rose-200 disabled:opacity-50"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteVoiceId(null)}
                              className="cursor-pointer rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[10.5px] text-[#B9A3B3]"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteVoiceId(note.noteId)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10.5px] text-[#B9A3B3] hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {loadedUrl && (
                      <div className="mt-3 flex flex-col gap-2 rounded-xl border border-[#F06A98]/25 bg-[#110B14] p-2.5 sm:flex-row sm:items-center">
                        <audio controls autoPlay src={loadedUrl} className="h-10 w-full flex-1" />
                        <a
                          href={loadedUrl}
                          download={downloadName}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#F3C969]/45 bg-[#F3C969]/15 px-3.5 py-1.5 text-[11px] font-semibold text-[#F3C969] hover:bg-[#F3C969]/25"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Download ⬇</span>
                        </a>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 3: TIME CAPSULE */}
      {subTab === 'capsules' && (
        <section data-testid="dashboard-time-capsules-panel" className="space-y-3">
          {/* Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#34D399]/25 bg-[#1B1220] px-4 py-3">
            <div>
              <p className="text-xs font-bold text-[#FAF4F7]">18th Birthday Time Capsule</p>
              <p className="text-[11px] text-[#B9A3B3]">
                Scheduled unlock: <span className="font-mono text-[#F3C969]">03 Dec 2027</span> · Blurred by default
              </p>
            </div>
            <span className="rounded-full border border-[#34D399]/35 bg-[#34D399]/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#34D399]">
              {capsules.length} Sealed
            </span>
          </div>

          {capsulesError && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200">
              Time capsules error: {capsulesError}
            </div>
          )}

          {loadingCapsules ? (
            <div className="h-24 animate-pulse rounded-2xl border border-[#F4B2CE]/12 bg-[#1B1220]" />
          ) : capsules.length === 0 ? (
            <div className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] px-4 py-8 text-center">
              <p className="text-sm font-semibold text-[#FAF4F7]">No time capsules sealed yet</p>
              <p className="mt-1 text-xs text-[#B9A3B3]">
                Wax-sealed letters written for 03 Dec 2027 will stream here live.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {capsules.map((cap) => {
                const isRevealed = Boolean(revealedCapsuleIds[cap.capsuleId]);
                const isConfirming = confirmDeleteCapsuleId === cap.capsuleId;
                const isDeleting = deletingCapsuleId === cap.capsuleId;
                const isHer = herSessionIds.has(cap.sessionId) || cap.deviceType === 'Tablet';
                const words = countWords(cap.letter);

                return (
                  <article
                    key={cap.capsuleId}
                    data-testid={`dashboard-capsule-card-${cap.capsuleId}`}
                    className="rounded-2xl border border-[#F4B2CE]/14 bg-[#1B1220] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[#F06A98]/35 bg-[#F06A98]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#FFD5E6]">
                          {cap.category}
                        </span>
                        {isHer && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#F06A98]/45 bg-[#F06A98]/18 px-2 py-0.5 text-[10px] font-bold text-[#FFD5E6]">
                            <Sparkles className="h-2.5 w-2.5 text-[#F3C969]" aria-hidden="true" />
                            Her Tablet
                          </span>
                        )}
                        <span className="font-mono text-[10.5px] tabular-nums text-[#B9A3B3]">
                          #{cap.capsuleNumber} · {words} words · {cap.sealedAtIST}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`dashboard-capsule-reveal-${cap.capsuleId}`}
                          onClick={() =>
                            setRevealedCapsuleIds((prev) => ({
                              ...prev,
                              [cap.capsuleId]: !prev[cap.capsuleId],
                            }))
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#F3C969]/40 bg-[#F3C969]/12 px-2.5 py-1 text-[10.5px] font-semibold text-[#F3C969] hover:bg-[#F3C969]/22"
                        >
                          {isRevealed ? (
                            <>
                              <EyeOff className="h-3 w-3" aria-hidden="true" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              <span>Preview</span>
                            </>
                          )}
                        </button>

                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => {
                                onDeleteCapsule(cap.capsuleId);
                                setConfirmDeleteCapsuleId(null);
                              }}
                              className="cursor-pointer rounded-full border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-rose-200 disabled:opacity-50"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteCapsuleId(null)}
                              className="cursor-pointer rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[10.5px] text-[#B9A3B3]"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCapsuleId(cap.capsuleId)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10.5px] text-[#B9A3B3] hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 rounded-xl border border-white/[0.07] bg-[#110B14]/75 px-3 py-2.5 text-xs leading-relaxed text-[#FAF4F7]">
                      <p
                        className={`whitespace-pre-wrap break-words transition-[filter] duration-200 ${
                          isRevealed ? 'blur-0' : 'select-none blur-[5px]'
                        }`}
                      >
                        {cap.letter}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
