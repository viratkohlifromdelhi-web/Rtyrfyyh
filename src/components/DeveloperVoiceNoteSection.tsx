import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import { trackEvent } from '../utils/analytics';
import { haptics } from '../utils/haptics';
import { emitModinoEvent } from '../utils/modinoBus';
import {
  pauseBgmForVoiceActivity,
  resumeBgmAfterVoiceActivity,
} from '../utils/musicSynth';
import { enqueueOfflineVoiceNote, listPendingOfflineWrites } from '../utils/offlineQueue';
import { setPwaUpdateBusy } from '../utils/offlinePrecache';
import { isNetworkOrOfflineError } from '../utils/offlineSyncCore';
import { playUiSfx } from '../utils/uiSoundEngine';
import {
  VOICE_NOTE_AUDIO_BITRATE,
  VOICE_NOTE_LOCAL_RECEIPTS_KEY,
  VOICE_NOTE_MAX_TITLE_LEN,
  VOICE_NOTE_STUDIO_AUDIO_CONSTRAINTS,
  appendLocalSentVoiceNote,
  createVoiceNoteId,
  detectVoiceNoteDeviceType,
  formatAudioFileSize,
  formatVoiceDuration,
  formatVoiceNoteISTTimestamp,
  pickBestSupportedAudioMimeType,
  readLocalSentVoiceNotes,
  reconcileLocalSentVoiceNotes,
  sanitizeVoiceNoteTitle,
  subscribeToVoiceNoteSync,
  uploadVoiceNoteToFirestore,
  writeLocalSentVoiceNotes,
  type LocalSentVoiceNoteReceipt,
} from '../utils/voiceNoteService';

type RecorderPhase = 'idle' | 'recording' | 'paused' | 'preview' | 'uploading' | 'delivered';

const WAVEFORM_BAR_COUNT = 24;
const IDLE_BARS = Array.from({ length: WAVEFORM_BAR_COUNT }, (_, i) => {
  const wave = Math.sin((i / (WAVEFORM_BAR_COUNT - 1)) * Math.PI);
  return Math.round(14 + wave * 18);
});

function detectAudioBlobDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const probe = document.createElement('audio');
    probe.preload = 'metadata';
    const done = (secs: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(secs) && secs > 0 ? Math.round(secs) : 1);
    };
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        done(probe.duration);
      } else {
        done(1);
      }
    };
    probe.onerror = () => done(1);
    probe.src = url;
  });
}

export function DeveloperVoiceNoteSection() {
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(IDLE_BARS);

  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewDurationSec, setPreviewDurationSec] = useState(0);
  const [previewCurrentSec, setPreviewCurrentSec] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);

  const [title, setTitle] = useState('');
  const [uploadPct, setUploadPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showMicFallback, setShowMicFallback] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [deliveredReceipt, setDeliveredReceipt] = useState<LocalSentVoiceNoteReceipt | null>(null);
  const [deliveredQueuedOffline, setDeliveredQueuedOffline] = useState(false);
  const [sentHistory, setSentHistory] = useState<LocalSentVoiceNoteReceipt[]>(() =>
    readLocalSentVoiceNotes(),
  );
  const [historyOpen, setHistoryOpen] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const waveRafRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const elapsedSecRef = useRef(0);
  const isPausedRef = useRef(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const isUploadingRef = useRef(false);
  const recentProtectedNoteIdsRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    isUploadingRef.current = phase === 'uploading';
    const isBusy = phase === 'recording' || phase === 'paused' || phase === 'uploading';
    setPwaUpdateBusy('voice_note_recording', isBusy);
    return () => {
      setPwaUpdateBusy('voice_note_recording', false);
    };
  }, [phase]);

  // Real-time two-way sync: when Admin deletes a voice note in ?insights=9876,
  // immediately prune it from sentHistory & localStorage while protecting offline outbox
  // items and in-flight / just-submitted voice notes (8s clock-skew & write-settlement guard).
  useEffect(() => {
    let active = true;

    const applyReconciliation = async (
      deletedNoteIds: string[],
      clearedBeforeMs: number,
    ) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (isUploadingRef.current) return;

      const protectedIds = new Set<string>();
      const now = Date.now();
      for (const [noteId, expiresAt] of recentProtectedNoteIdsRef.current.entries()) {
        if (expiresAt > now) {
          protectedIds.add(noteId);
        } else {
          recentProtectedNoteIdsRef.current.delete(noteId);
        }
      }

      try {
        const queued = await listPendingOfflineWrites();
        for (const item of queued) {
          if (item.kind === 'voice_note' && item.payload?.noteId) {
            protectedIds.add(item.payload.noteId);
          }
        }
      } catch {
        // Proceed safely if IndexedDB is unavailable
      }
      if (!active) return;

      const currentReceipts = readLocalSentVoiceNotes();
      const { nextReceipts, removedNoteIds, changed } = reconcileLocalSentVoiceNotes(
        currentReceipts,
        { deletedNoteIds, clearedBeforeMs },
        protectedIds,
      );

      if (changed) {
        writeLocalSentVoiceNotes(nextReceipts);
        setSentHistory(nextReceipts);
        const removedSet = new Set(removedNoteIds);
        setDeliveredReceipt((curr) => {
          if (curr && removedSet.has(curr.noteId)) {
            setPhase((p) => (p === 'delivered' ? 'idle' : p));
            setDeliveredQueuedOffline(false);
            return null;
          }
          return curr;
        });
      }
    };

    const unsubSync = subscribeToVoiceNoteSync((syncState) => {
      if (!active || syncState.fromCache) return;
      void applyReconciliation(syncState.deletedNoteIds, syncState.clearedBeforeMs);
    });

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key !== VOICE_NOTE_LOCAL_RECEIPTS_KEY) return;
      const latest = readLocalSentVoiceNotes();
      setSentHistory(latest);
      const validIds = new Set(latest.map((item) => item.noteId));
      setDeliveredReceipt((curr) => {
        if (curr && !validIds.has(curr.noteId)) {
          setPhase((p) => (p === 'delivered' ? 'idle' : p));
          setDeliveredQueuedOffline(false);
          return null;
        }
        return curr;
      });
    };

    window.addEventListener('storage', handleStorageSync);
    return () => {
      active = false;
      window.removeEventListener('storage', handleStorageSync);
      unsubSync();
    };
  }, []);

  const stopWaveformLoop = useCallback(() => {
    if (waveRafRef.current !== null) {
      window.cancelAnimationFrame(waveRafRef.current);
      waveRafRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setWaveformBars(IDLE_BARS);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const releaseMicStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
  }, []);

  const revokePreviewUrl = useCallback(() => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  // Guaranteed cleanup on unmount
  useEffect(() => {
    return () => {
      stopTimer();
      stopWaveformLoop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      releaseMicStream();
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      resumeBgmAfterVoiceActivity('voice_note_record');
      resumeBgmAfterVoiceActivity('voice_note_preview');
    };
  }, [releaseMicStream, stopTimer, stopWaveformLoop]);

  // Revoke object URL whenever previewUrl changes or unmounts
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const startWaveformAnalyser = useCallback((stream: MediaStream) => {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);

      audioCtxRef.current = ctx;
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.frequencyBinCount);
      let lastPaint = 0;

      const tick = (now: number) => {
        if (!analyserRef.current) return;
        if (now - lastPaint >= 55) {
          lastPaint = now;
          if (isPausedRef.current) {
            setWaveformBars(IDLE_BARS);
          } else {
            analyserRef.current.getByteFrequencyData(data);
            const nextBars: number[] = [];
            for (let i = 0; i < WAVEFORM_BAR_COUNT; i += 1) {
              const binIdx = Math.min(data.length - 1, Math.floor((i / WAVEFORM_BAR_COUNT) * data.length));
              const normalized = data[binIdx] / 255;
              const arch = 0.55 + 0.45 * Math.sin((i / (WAVEFORM_BAR_COUNT - 1)) * Math.PI);
              nextBars.push(Math.max(12, Math.min(100, Math.round((14 + normalized * 86) * arch))));
            }
            setWaveformBars(nextBars);
          }
        }
        waveRafRef.current = window.requestAnimationFrame(tick);
      };

      waveRafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Fallback safely to gentle static bars
    }
  }, []);

  const enterPreviewState = useCallback(
    (blob: Blob, durationSec: number) => {
      revokePreviewUrl();
      const url = URL.createObjectURL(blob);
      setRecordedBlob(blob);
      setPreviewUrl(url);
      setPreviewDurationSec(Math.max(1, Math.round(durationSec)));
      setPreviewCurrentSec(0);
      setIsPreviewPlaying(false);
      setErrorMsg(null);
      setShowMicFallback(false);
      setPhase('preview');
    },
    [revokePreviewUrl],
  );

  const handleStartRecording = useCallback(async () => {
    setErrorMsg(null);
    setShowMicFallback(false);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setShowMicFallback(true);
      return;
    }

    haptics.tap();
    pauseBgmForVoiceActivity('voice_note_record');

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: VOICE_NOTE_STUDIO_AUDIO_CONSTRAINTS,
        });
      } catch (constraintErr) {
        const errName = constraintErr instanceof Error ? constraintErr.name : '';
        if (
          errName === 'NotAllowedError' ||
          errName === 'PermissionDeniedError' ||
          errName === 'NotFoundError'
        ) {
          throw constraintErr;
        }
        // Automatic graceful fallback for OverconstrainedError or strict mobile WebViews
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      mediaStreamRef.current = stream;

      const mimeType = pickBestSupportedAudioMimeType();
      const studioOptions: MediaRecorderOptions = {
        audioBitsPerSecond: VOICE_NOTE_AUDIO_BITRATE,
      };
      if (mimeType) {
        studioOptions.mimeType = mimeType;
      }

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, studioOptions);
      } catch {
        try {
          recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        } catch {
          recorder = new MediaRecorder(stream);
        }
      }

      chunksRef.current = [];
      elapsedSecRef.current = 0;
      isPausedRef.current = false;
      setElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopTimer();
        stopWaveformLoop();
        releaseMicStream();
        resumeBgmAfterVoiceActivity('voice_note_record');

        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const finalBlob = new Blob(chunksRef.current, { type: finalType });
        chunksRef.current = [];

        if (finalBlob.size > 0) {
          enterPreviewState(finalBlob, Math.max(1, elapsedSecRef.current));
        } else {
          setPhase('idle');
          setErrorMsg('No audio was captured. Tap Start Recording and try again.');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setPhase('recording');
      startWaveformAnalyser(stream);

      stopTimer();
      timerIntervalRef.current = window.setInterval(() => {
        if (!isPausedRef.current) {
          elapsedSecRef.current += 1;
          setElapsedSec(elapsedSecRef.current);
        }
      }, 1000);

      trackEvent('voice_note_recording_started', 'Developer Voice Note');
    } catch {
      releaseMicStream();
      resumeBgmAfterVoiceActivity('voice_note_record');
      setShowMicFallback(true);
    }
  }, [enterPreviewState, releaseMicStream, startWaveformAnalyser, stopTimer, stopWaveformLoop]);

  const handleTogglePauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    haptics.tap();
    if (recorder.state === 'recording') {
      try {
        recorder.pause();
        isPausedRef.current = true;
        setPhase('paused');
      } catch {
        // Some mobile WebViews do not support pause; ignore gracefully
      }
    } else if (recorder.state === 'paused') {
      try {
        recorder.resume();
        isPausedRef.current = false;
        setPhase('recording');
      } catch {
        // Ignore
      }
    }
  }, []);

  const handleFinishRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    haptics.tap();
    playUiSfx('tap');
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        stopTimer();
        stopWaveformLoop();
        releaseMicStream();
        resumeBgmAfterVoiceActivity('voice_note_record');
        setPhase('idle');
      }
    }
  }, [releaseMicStream, stopTimer, stopWaveformLoop]);

  const handleRecordAgain = useCallback(() => {
    haptics.tap();
    const audio = previewAudioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
    }
    resumeBgmAfterVoiceActivity('voice_note_preview');
    setIsPreviewPlaying(false);
    setRecordedBlob(null);
    revokePreviewUrl();
    setPreviewDurationSec(0);
    setPreviewCurrentSec(0);
    setElapsedSec(0);
    setTitle('');
    setUploadPct(0);
    setErrorMsg(null);
    setDeliveredReceipt(null);
    setPhase('idle');
  }, [revokePreviewUrl]);

  const handleTogglePreviewPlay = useCallback(() => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    haptics.tap();
    if (audio.paused) {
      pauseBgmForVoiceActivity('voice_note_preview');
      void audio
        .play()
        .then(() => {
          setIsPreviewPlaying(true);
        })
        .catch(() => {
          resumeBgmAfterVoiceActivity('voice_note_preview');
        });
    } else {
      audio.pause();
      setIsPreviewPlaying(false);
      resumeBgmAfterVoiceActivity('voice_note_preview');
    }
  }, []);

  const handleScrubPreview = useCallback((nextTime: number) => {
    const audio = previewAudioRef.current;
    setPreviewCurrentSec(nextTime);
    if (audio && Number.isFinite(nextTime)) {
      audio.currentTime = nextTime;
    }
  }, []);

  const handlePickAudioFile = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      haptics.tap();
      setErrorMsg(null);
      const duration = await detectAudioBlobDuration(file);
      enterPreviewState(file, duration);
      trackEvent('voice_note_file_selected', 'Developer Voice Note', {
        sizeBytes: file.size,
      });
    },
    [enterPreviewState],
  );

  const handleCopyLink = useCallback(() => {
    haptics.tap();
    const url = typeof window !== 'undefined' ? window.location.href : 'https://baunianamika.vercel.app/';
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(url).then(() => {
        setCopiedLink(true);
        if (copiedTimerRef.current !== null) {
          window.clearTimeout(copiedTimerRef.current);
        }
        copiedTimerRef.current = window.setTimeout(() => {
          setCopiedLink(false);
          copiedTimerRef.current = null;
        }, 2200);
      });
    }
  }, []);

  const handleSendVoiceNote = useCallback(async () => {
    if (!recordedBlob || phase === 'uploading') return;

    const audio = previewAudioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
      setIsPreviewPlaying(false);
    }
    resumeBgmAfterVoiceActivity('voice_note_preview');

    haptics.tap();
    setErrorMsg(null);
    setUploadPct(4);
    setPhase('uploading');

    const finalizeVoiceNoteSuccess = (
      receipt: LocalSentVoiceNoteReceipt,
      chunkCount: number,
      queuedOffline: boolean,
    ) => {
      // Protect freshly submitted voice note from stale deletion tombstones / slight clock skew
      recentProtectedNoteIdsRef.current.set(receipt.noteId, Date.now() + 8000);
      const updatedHistory = appendLocalSentVoiceNote(receipt);
      setSentHistory(updatedHistory);
      setDeliveredReceipt(receipt);
      setDeliveredQueuedOffline(queuedOffline);
      setRecordedBlob(null);
      revokePreviewUrl();
      setTitle('');
      setPhase('delivered');

      try {
        haptics.celebrate();
      } catch {
        // silent
      }
      playUiSfx('awww_chime');
      emitModinoEvent('cute', {
        force: true,
        source: 'voice-note-sent',
        customReaction: {
          mood: 'happy_smile',
          sfx: 'awww_chime',
          text: queuedOffline
            ? 'Voice note saved on your device · will send automatically once online 🎙️✨'
            : 'Voice note sealed and sent to adinomide! 💌✨',
        },
      });
      trackEvent('voice_note_sent', 'Developer Voice Note', {
        durationSec: receipt.durationSec,
        sizeBytes: receipt.sizeBytes,
        chunkCount,
        queuedOffline,
      });
    };

    const queueVoiceNoteOffline = async () => {
      const nowMs = Date.now();
      const noteId = createVoiceNoteId(nowMs);
      const cleanTitle = sanitizeVoiceNoteTitle(title);
      const durationSec = Math.max(1, Math.min(86400, Math.round(previewDurationSec || 1)));
      const sizeBytes = recordedBlob.size;

      await enqueueOfflineVoiceNote({
        noteId,
        title: cleanTitle,
        mimeType: (recordedBlob.type || 'audio/webm').slice(0, 80),
        durationSec,
        sizeBytes,
        deviceType: detectVoiceNoteDeviceType(),
        createdAtMs: nowMs,
        audioBlob: recordedBlob,
      });

      setUploadPct(100);
      const receipt: LocalSentVoiceNoteReceipt = {
        noteId,
        title: cleanTitle,
        durationSec,
        sizeBytes,
        createdAtMs: nowMs,
        sentAtIST: formatVoiceNoteISTTimestamp(nowMs),
      };
      finalizeVoiceNoteSuccess(receipt, 1, true);
    };

    try {
      const isCurrentlyOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isCurrentlyOffline) {
        await queueVoiceNoteOffline();
        return;
      }

      const uploaded = await uploadVoiceNoteToFirestore({
        blob: recordedBlob,
        durationSec: previewDurationSec || 1,
        title,
        onProgress: (pct) => setUploadPct(pct),
      });

      const receipt: LocalSentVoiceNoteReceipt = {
        noteId: uploaded.noteId,
        title: uploaded.title,
        durationSec: uploaded.durationSec,
        sizeBytes: uploaded.sizeBytes,
        createdAtMs: uploaded.createdAtMs,
        sentAtIST: formatVoiceNoteISTTimestamp(uploaded.createdAtMs),
      };

      finalizeVoiceNoteSuccess(receipt, uploaded.chunkCount, false);
    } catch (err) {
      const isOnlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
      const rawMsg = err instanceof Error ? err.message : '';
      const isValidationError =
        rawMsg.includes('larger than 72 MB') || rawMsg.includes('Recording is empty');
      if (!isValidationError && (isNetworkOrOfflineError(err, isOnlineNow) || !rawMsg.includes('permission'))) {
        try {
          await queueVoiceNoteOffline();
          return;
        } catch {
          // Fall through to gentle error notice if IDB storage fails
        }
      }
      setPhase('preview');
      const raw = err instanceof Error ? err.message : 'Could not send voice note right now.';
      setErrorMsg(
        raw.includes('permission') || raw.includes('PERMISSION')
          ? 'Could not upload right now. Please try again in a moment.'
          : raw.replace(/[—–-]/g, ' '),
      );
    }
  }, [phase, previewDurationSec, recordedBlob, revokePreviewUrl, title]);

  const effectivePreviewDuration = Math.max(1, previewDurationSec);

  return (
    <section
      id="developer-voice-note"
      data-testid="developer-voice-note-section"
      aria-labelledby="developer-voice-note-heading"
      className="mx-auto w-full max-w-[var(--card-max)] px-4 sm:px-6"
    >
      <div
        className="card-container relative z-[2] mx-auto w-full overflow-hidden rounded-[var(--card-radius)] border border-[#DFC7F2]"
        style={{
          margin: '18px auto 22px',
          padding: 'var(--card-pad-y) var(--card-pad-x)',
          background: 'linear-gradient(160deg, #FDF8FF 0%, #F6ECFF 52%, #FCEEF6 100%)',
          boxShadow: '0 14px 34px -16px rgba(136, 78, 176, 0.17)',
        }}
      >
        {/* Hidden universal audio file picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          data-testid="voice-note-file-input"
          onChange={(e) => void handlePickAudioFile(e)}
          className="hidden"
        />

        {/* Delicate top cassette ribbon accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5 opacity-80"
          style={{
            background:
              'repeating-linear-gradient(135deg, rgba(168, 114, 224, 0.45) 0 12px, rgba(255, 253, 249, 0.92) 12px 20px, rgba(217, 75, 125, 0.48) 20px 32px, rgba(255, 253, 249, 0.92) 32px 40px)',
          }}
        />

        {/* Section Header */}
        <header className="text-center">
          <p className="text-[length:var(--text-eyebrow)] font-bold uppercase tracking-[0.18em] text-[#9A3C7B]">
            VOICE MAILBOX · STRAIGHT TO ADINOMIDE
          </p>
          <h2
            id="developer-voice-note-heading"
            className="font-display mt-1.5 text-[length:var(--text-h2)] font-semibold leading-tight text-[#3A1233]"
          >
            Leave a Voice Note for the Developer 🎙️
          </h2>
          <p className="mx-auto mt-1.5 max-w-[46ch] text-[length:var(--text-sub)] leading-relaxed text-[#6E4573]">
            Say whatever you want in your own voice. Talk for 10 seconds or an entire hour with zero time limit.
          </p>
          <div className="mt-2.5 flex justify-center">
            <span
              data-testid="voice-note-hd-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E6C7F5] bg-white/85 px-3.5 py-1 text-[11.5px] font-bold text-[#7A3586] shadow-2xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#D94B7D]" aria-hidden="true" />
              <span>HD Audio · Crystal Clear 🎙️</span>
            </span>
          </div>
        </header>

        {/* Main Interactive Stage */}
        <div className="mt-5">
          {phase === 'idle' && (
            <div className="flex flex-col items-center text-center">
              <div
                className="flex w-full flex-col items-center rounded-[22px] border border-[#E7D3F7] px-4 py-6 sm:px-6 sm:py-7"
                style={{
                  background: 'linear-gradient(180deg, rgba(255, 253, 255, 0.94) 0%, rgba(252, 244, 255, 0.9) 100%)',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.95)',
                }}
              >
                <button
                  type="button"
                  data-testid="voice-note-start-btn"
                  onClick={() => void handleStartRecording()}
                  className="group relative inline-flex min-h-[54px] cursor-pointer items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#D94B7D] via-[#C63D77] to-[#9B47AE] px-7 py-3.5 text-[clamp(14px,1.9vw,16.5px)] font-bold text-[#FFFDFB] shadow-[0_14px_28px_-10px_rgba(182,58,125,0.58)] transition-all hover:brightness-105 active:scale-97"
                >
                  <Mic className="h-5 w-5 transition-transform group-hover:scale-110" aria-hidden="true" />
                  <span>Start Recording</span>
                </button>

                <p className="mt-3 text-[12px] font-medium text-[#805288]">
                  No time limit · Music pauses automatically while you speak
                </p>

                <button
                  type="button"
                  data-testid="voice-note-upload-trigger"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#DEC4F2] bg-white/80 px-4 py-2 text-[12px] font-semibold text-[#6F3B7C] transition-colors hover:bg-[#FAF2FF] active:scale-97"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Voice Recording 📎</span>
                </button>
              </div>
            </div>
          )}

          {(phase === 'recording' || phase === 'paused') && (
            <div
              data-testid="voice-note-recording-panel"
              className="rounded-[22px] border border-[#E7C2DD] bg-[#FFFDFB]/95 px-4 py-5 text-center shadow-[0_10px_24px_-16px_rgba(176,62,106,0.22)] sm:px-6 sm:py-6"
            >
              {/* Status & Live Unlimited Timer */}
              <div className="flex flex-col items-center gap-1.5">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#F2C6D8] bg-[#FFF2F7] px-3.5 py-1 text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#C4346B]">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-full bg-[#D94B7D] ${
                      phase === 'recording' ? 'animate-pulse' : 'opacity-45'
                    }`}
                  />
                  <span>{phase === 'recording' ? 'Recording Live' : 'Recording Paused'}</span>
                </span>
                <p
                  data-testid="voice-note-timer"
                  className="font-mono text-[clamp(28px,5vw,38px)] font-bold tracking-wider tabular-nums text-[#3A1233]"
                >
                  {formatVoiceDuration(elapsedSec)}
                </p>
              </div>

              {/* Real-time Pastel Waveform Bars */}
              <div
                aria-hidden="true"
                className="mx-auto mt-4 flex h-16 max-w-[360px] items-center justify-center gap-[4px] rounded-2xl border border-[#EFE0FA] bg-[#FCF7FF] px-3 py-2"
              >
                {waveformBars.map((heightPct, idx) => (
                  <span
                    key={idx}
                    className="w-[5px] rounded-full transition-[height] duration-75"
                    style={{
                      height: `${heightPct}%`,
                      background:
                        idx % 2 === 0
                          ? 'linear-gradient(180deg, #E25B8B 0%, #B468D4 100%)'
                          : 'linear-gradient(180deg, #E6B85C 0%, #D94B7D 100%)',
                    }}
                  />
                ))}
              </div>

              {/* Pause/Resume & Finish Controls */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  data-testid="voice-note-pause-btn"
                  onClick={handleTogglePauseRecording}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-[#DFC7F2] bg-white px-5 py-2 text-[13px] font-semibold text-[#4B1E47] transition-colors hover:bg-[#FAF2FF] active:scale-97"
                >
                  {phase === 'recording' ? (
                    <>
                      <Pause className="h-4 w-4 text-[#9B47AE]" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 text-[#D94B7D]" aria-hidden="true" />
                      <span>Resume</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="voice-note-finish-btn"
                  onClick={handleFinishRecording}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#D94B7D] to-[#A442A8] px-6 py-2 text-[13.5px] font-bold text-white shadow-[0_10px_20px_-8px_rgba(182,58,125,0.55)] transition-all hover:brightness-105 active:scale-97"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Finish Recording ✓</span>
                </button>
              </div>
            </div>
          )}

          {(phase === 'preview' || phase === 'uploading') && recordedBlob && (
            <div
              data-testid="voice-note-preview-panel"
              className="space-y-4 rounded-[22px] border border-[#E5CEF6] bg-[#FFFDFB]/95 px-4 py-5 shadow-[0_10px_24px_-16px_rgba(136,78,176,0.2)] sm:px-6 sm:py-6"
            >
              {/* Hidden native audio element for reliable cross-browser playback */}
              {previewUrl && (
                <audio
                  ref={previewAudioRef}
                  src={previewUrl}
                  preload="metadata"
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      setPreviewDurationSec(Math.round(dur));
                    }
                  }}
                  onTimeUpdate={(e) => {
                    setPreviewCurrentSec(e.currentTarget.currentTime);
                  }}
                  onEnded={() => {
                    setIsPreviewPlaying(false);
                    setPreviewCurrentSec(0);
                    resumeBgmAfterVoiceActivity('voice_note_preview');
                  }}
                />
              )}

              {/* Custom Pastel Scrubbable Preview Player */}
              <div className="flex items-center gap-3 rounded-2xl border border-[#EFE0FA] bg-[#FCF7FF] px-3.5 py-3">
                <button
                  type="button"
                  data-testid="voice-note-preview-play-btn"
                  disabled={phase === 'uploading'}
                  onClick={handleTogglePreviewPlay}
                  aria-label={isPreviewPlaying ? 'Pause voice preview' : 'Play voice preview'}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br from-[#D94B7D] to-[#9B47AE] text-white shadow-sm transition-transform hover:scale-105 active:scale-95 disabled:opacity-50"
                >
                  {isPreviewPlaying ? (
                    <Pause className="h-4.5 w-4.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="ml-0.5 h-4.5 w-4.5 fill-current" aria-hidden="true" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <input
                    type="range"
                    min={0}
                    max={effectivePreviewDuration}
                    step={0.1}
                    value={Math.min(previewCurrentSec, effectivePreviewDuration)}
                    disabled={phase === 'uploading'}
                    aria-label="Voice note playback progress"
                    onChange={(e) => handleScrubPreview(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-[#D94B7D]"
                  />
                  <div className="mt-1 flex items-center justify-between text-[11px] font-semibold tabular-nums text-[#7A4B80]">
                    <span>
                      {formatVoiceDuration(previewCurrentSec)} / {formatVoiceDuration(effectivePreviewDuration)}
                    </span>
                    <span>{formatAudioFileSize(recordedBlob.size)}</span>
                  </div>
                </div>
              </div>

              {/* Optional 1-line Title */}
              <div>
                <label
                  htmlFor="voice-note-title-input"
                  className="mb-1.5 block text-left text-[12px] font-semibold text-[#5E3263]"
                >
                  Optional Title
                </label>
                <input
                  id="voice-note-title-input"
                  data-testid="voice-note-title-input"
                  type="text"
                  maxLength={VOICE_NOTE_MAX_TITLE_LEN}
                  disabled={phase === 'uploading'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Optional title · e.g. Birthday voice rant 🎀"
                  className="w-full rounded-xl border border-[#E5CEF6] bg-white px-3.5 py-2.5 text-[14px] text-[#3A1233] placeholder:text-[#A483AC] focus:border-[#C63D77] focus:outline-none disabled:opacity-60"
                />
              </div>

              {/* Live Upload Progress Bar */}
              {phase === 'uploading' && (
                <div
                  data-testid="voice-note-upload-progress"
                  className="space-y-1.5 rounded-xl border border-[#F0D6A0] bg-[#FFFBF1] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between text-[12px] font-bold text-[#8A5620]">
                    <span>Uploading HD voice note · {uploadPct}% ✨</span>
                    <span className="tabular-nums">{uploadPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5E7C8]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#E6B85C] via-[#D94B7D] to-[#9B47AE] transition-all duration-200"
                      style={{ width: `${Math.max(6, uploadPct)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="voice-note-send-btn"
                  disabled={phase === 'uploading'}
                  onClick={() => void handleSendVoiceNote()}
                  className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#D94B7D] via-[#C63D77] to-[#9B47AE] px-6 py-2.5 text-[14px] font-bold text-white shadow-[0_12px_24px_-10px_rgba(182,58,125,0.55)] transition-all hover:brightness-105 active:scale-97 disabled:cursor-not-allowed disabled:opacity-55 sm:flex-none"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {phase === 'uploading'
                      ? `Sending · ${uploadPct}%`
                      : 'Send Voice Note to Developer 💌'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="voice-note-retry-btn"
                  disabled={phase === 'uploading'}
                  onClick={handleRecordAgain}
                  className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#DEC4F2] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#64336E] transition-colors hover:bg-[#FAF2FF] active:scale-97 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Record Again</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'delivered' && deliveredReceipt && (
            <div
              data-testid="voice-note-delivered-stamp"
              className="relative overflow-hidden rounded-[22px] border border-[#E7C684] px-5 py-6 text-center"
              style={{
                background: 'linear-gradient(180deg, #FFFDF8 0%, #FFF7E8 58%, #FDF2FA 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.95), 0 10px 24px -14px rgba(186, 134, 48, 0.25)',
              }}
            >
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6B85C]/65 bg-[#FFF9EB] px-4 py-1 text-[12px] font-bold text-[#8E5B1E] shadow-2xs">
                <Check className="h-3.5 w-3.5 text-[#D94B7D]" aria-hidden="true" />
                <span>
                  {deliveredQueuedOffline
                    ? 'Saved Safely on Your Device ✨'
                    : 'Delivered to Developer ✨'}
                </span>
              </span>

              <h3 className="font-display mt-3 text-[clamp(19px,2.8vw,24px)] font-semibold text-[#3A1233]">
                {deliveredReceipt.title || 'Voice Note Sealed Safely'}
              </h3>

              <p className="mt-1.5 text-[13px] font-medium text-[#7A4A63]">
                {formatVoiceDuration(deliveredReceipt.durationSec)} ·{' '}
                {formatAudioFileSize(deliveredReceipt.sizeBytes)} · {deliveredReceipt.sentAtIST}
              </p>

              <p
                data-testid="voice-note-delivered-message"
                className="mx-auto mt-2 max-w-[42ch] text-[12.5px] leading-relaxed text-[#7D4F78]"
              >
                {deliveredQueuedOffline
                  ? 'Saved safely on your device! It will send automatically as soon as you are back online ✨'
                  : 'Stored privately for adinomide to listen anytime. Thank you for leaving your voice here.'}
              </p>

              <button
                type="button"
                data-testid="voice-note-record-another-btn"
                onClick={handleRecordAgain}
                className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-[#DFC2F2] bg-white px-5 py-2 text-[13px] font-bold text-[#5C2566] shadow-2xs transition-colors hover:bg-[#FAF2FF] active:scale-97"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#D94B7D]" aria-hidden="true" />
                <span>Record Another Voice Note 🎙️</span>
              </button>
            </div>
          )}

          {/* Friendly Instagram / Mic-Blocked Fallback Notice */}
          {showMicFallback && (
            <div
              data-testid="voice-note-mic-fallback"
              className="mt-4 rounded-2xl border border-[#F0C8DC] bg-[#FFF6FA] px-4 py-4 text-center"
            >
              <p className="text-[13.5px] font-bold text-[#4A173B]">
                Microphone access is blocked in this browser
              </p>
              <p className="mx-auto mt-1 max-w-[44ch] text-[12.5px] leading-relaxed text-[#7A4A63]">
                Instagram and some in app browsers pause mic access. Open this link in Chrome to record directly, or upload a recording from your voice recorder app right now.
              </p>
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="voice-note-copy-link-btn"
                  onClick={handleCopyLink}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E5BED1] bg-white px-4 py-1.5 text-[12.5px] font-semibold text-[#4B1A3C] hover:bg-[#FFF0F6]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#D94B7D]" aria-hidden="true" />
                  <span>{copiedLink ? 'Link Copied ✨' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  data-testid="voice-note-fallback-upload-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#D94B7D] to-[#9B47AE] px-4 py-1.5 text-[12.5px] font-bold text-white shadow-xs hover:brightness-105"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Voice Recording 📎</span>
                </button>
              </div>
            </div>
          )}

          {/* Error Alert */}
          {errorMsg && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-rose-300/70 bg-rose-50 px-3.5 py-2.5 text-center text-[12.5px] font-medium text-[#9A234E]"
            >
              {errorMsg}
            </div>
          )}

          {/* Collapsible Local Sent Voice Notes Receipt List */}
          {sentHistory.length > 0 && (
            <div className="mt-4 border-t border-[#E8D5F7] pt-3.5">
              <button
                type="button"
                onClick={() => setHistoryOpen((prev) => !prev)}
                className="mx-auto inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-[#7A4B80] hover:text-[#3A1233]"
              >
                <span>
                  Sent Voice Notes ({sentHistory.length})
                </span>
                {historyOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              {historyOpen && (
                <ul className="mt-2.5 space-y-2 text-left">
                  {sentHistory.map((item) => (
                    <li
                      key={item.noteId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EAE0F6] bg-white/80 px-3.5 py-2.5 text-[12px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#3A1233]">
                          {item.title || 'Voice Note for Developer'}
                        </p>
                        <p className="text-[11px] text-[#805586]">{item.sentAtIST}</p>
                      </div>
                      <span className="shrink-0 rounded-full border border-[#E8D3F7] bg-[#FAF2FF] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#6F3B7C]">
                        {formatVoiceDuration(item.durationSec)} · {formatAudioFileSize(item.sizeBytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
