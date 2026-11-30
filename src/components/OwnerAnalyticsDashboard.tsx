import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  Activity,
  Delete,
  EyeOff,
  HardDrive,
  LayoutDashboard,
  ListFilter,
  Lock,
  LogOut,
  MessageSquareHeart,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tablet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  auth,
  buildFirestoreErrorInfo,
  checkFirestoreConnection,
  db,
  firebaseDatabaseId,
  firebaseProjectId,
  googleProvider,
  OperationType,
} from '../firebase';
import {
  parseFirestoreErrorSummary,
  type FirestoreDiagnosticStatus,
} from '../utils/firestoreDiagnostics';
import {
  isOwnerDeviceIgnoredFlag,
  setOwnerAnalyticsIgnored,
} from '../utils/analytics';
import {
  DEVELOPER_REVIEW_COLLECTION,
  formatReviewISTTimestamp,
  stripVisibleDashes,
  type DeveloperReviewDashboardRecord,
} from '../utils/developerReviewCore';
import {
  DEFAULT_TIME_CAPSULE_CATEGORY,
  TIME_CAPSULE_COLLECTION,
  formatCapsuleISTTimestamp,
  isValidTimeCapsuleCategory,
  type SealedTimeCapsuleRecord,
} from '../utils/timeCapsuleCore';
import {
  evaluateOwnerPin,
  formatISTDateTime,
  formatISTTime,
  isAuthorizedOwnerEmail,
  type SiteVisitRecord,
  type VisitEventRecord,
} from '../utils/analyticsCore';
import {
  clearActiveLiveBroadcast,
  computeLiveBroadcastRemainingSec,
  sanitizeLiveBroadcastMessage,
  sendLiveBroadcast,
  subscribeToLiveBroadcast,
  type LiveBroadcastMood,
  type LiveBroadcastRecord,
} from '../utils/liveBroadcastService';
import {
  VOICE_NOTES_COLLECTION,
  deleteOwnerVoiceNote,
  loadOwnerVoiceNoteAudioBlob,
  subscribeToOwnerVoiceNotes,
  wipeAllOwnerVoiceNotes,
  type VoiceNoteMetaRecord,
} from '../utils/voiceNoteService';
import {
  TAPLI_COUNTER_COLLECTION,
  TAPLI_COUNTER_DOC_ID,
  writeLocalTapliBackup,
} from '../utils/tapliCounterService';
import {
  buildAdminSnapshotExport,
  buildTapliSetSteps,
  computeHerTapliBreakdown,
  isHerRedmiPad2Pro,
  type AdminOfflinePackStatus,
  type AdminTabId,
  type CleanSlateSelection,
} from '../utils/adminHelpers';
import {
  evaluateVaultTimerState,
  formatCustomTimerDurationLabel,
  ownerInstantUnlockVaultClaimTimer,
  ownerResetVaultClaimTimer,
  ownerSetCustomVaultClaimTimer,
  subscribeToVaultClaimTimer,
  type VaultClaimTimerRecord,
} from '../utils/vaultClaimTimer';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminHerTabletTab } from './admin/AdminHerTabletTab';
import { AdminRatingsNotesTab } from './admin/AdminRatingsNotesTab';
import { AdminTapliControlsTab } from './admin/AdminTapliControlsTab';
import { AdminAllVisitsTab } from './admin/AdminAllVisitsTab';
import { AdminToolsTab } from './admin/AdminToolsTab';

import type { PreMidnightStartSec } from '../utils/preMidnightShow';

interface OwnerAnalyticsDashboardProps {
  onClose: () => void;
  onPreviewMidnightShow?: (startSec: PreMidnightStartSec) => void;
}

const PIN_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLEAR', '0', 'BACK'] as const;

async function inspectOfflineCachePack(): Promise<AdminOfflinePackStatus> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { cachedCount: 0, totalCount: 0, ready: false };
  }
  try {
    let manifestUrls: string[] = [];
    try {
      const res = await fetch('/precache-manifest.json', { cache: 'no-store' });
      if (res.ok) {
        const parsed = (await res.json()) as {
          coreAssets?: string[];
          mediaAssets?: string[];
          assets?: string[];
        };
        const merged = [
          ...(Array.isArray(parsed.coreAssets) ? parsed.coreAssets : []),
          ...(Array.isArray(parsed.mediaAssets) ? parsed.mediaAssets : []),
          ...(Array.isArray(parsed.assets) ? parsed.assets : []),
        ];
        manifestUrls = Array.from(new Set(merged));
      }
    } catch {
      // Fallback to raw cache entry count
    }

    const cacheNames = await window.caches.keys();
    const cachedPaths = new Set<string>();
    for (const name of cacheNames) {
      const cache = await window.caches.open(name);
      const keys = await cache.keys();
      for (const req of keys) {
        try {
          const u = new URL(req.url);
          cachedPaths.add(u.pathname);
        } catch {
          cachedPaths.add(req.url);
        }
      }
    }

    if (manifestUrls.length > 0) {
      let hit = 0;
      for (const item of manifestUrls) {
        try {
          const path = new URL(item, window.location.origin).pathname;
          if (cachedPaths.has(path)) hit += 1;
        } catch {
          if (cachedPaths.has(item)) hit += 1;
        }
      }
      return {
        cachedCount: hit,
        totalCount: manifestUrls.length,
        ready: hit >= manifestUrls.length,
      };
    }

    return {
      cachedCount: cachedPaths.size,
      totalCount: cachedPaths.size,
      ready: cachedPaths.size > 0,
    };
  } catch {
    return { cachedCount: 0, totalCount: 0, ready: false };
  }
}

export function OwnerAnalyticsDashboard({
  onClose,
  onPreviewMidnightShow,
}: OwnerAnalyticsDashboardProps) {
  const [pinDigits, setPinDigits] = useState('');
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);

  const [authUser, setAuthUser] = useState<User | null>(() => auth?.currentUser ?? null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [offlinePack, setOfflinePack] = useState<AdminOfflinePackStatus>({
    cachedCount: 0,
    totalCount: 0,
    ready: false,
  });

  const [ignoreMyDevice, setIgnoreMyDevice] = useState<boolean>(() =>
    isOwnerDeviceIgnoredFlag(),
  );

  // Visits & Her Events
  const [visits, setVisits] = useState<SiteVisitRecord[]>([]);
  const [loadingVisits, setLoadingVisits] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [herEvents, setHerEvents] = useState<VisitEventRecord[]>([]);

  // Reviews
  const [reviews, setReviews] = useState<DeveloperReviewDashboardRecord[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  // Time Capsules
  const [capsules, setCapsules] = useState<SealedTimeCapsuleRecord[]>([]);
  const [loadingCapsules, setLoadingCapsules] = useState(false);
  const [capsulesError, setCapsulesError] = useState<string | null>(null);
  const [deletingCapsuleId, setDeletingCapsuleId] = useState<string | null>(null);

  // Voice Notes
  const [voiceNotes, setVoiceNotes] = useState<VoiceNoteMetaRecord[]>([]);
  const [loadingVoiceNotes, setLoadingVoiceNotes] = useState(false);
  const [voiceNotesError, setVoiceNotesError] = useState<string | null>(null);
  const [loadedVoiceAudioUrls, setLoadedVoiceAudioUrls] = useState<Record<string, string>>({});
  const [loadingVoiceAudioId, setLoadingVoiceAudioId] = useState<string | null>(null);
  const [deletingVoiceId, setDeletingVoiceId] = useState<string | null>(null);
  const loadedVoiceUrlsRef = useRef<Record<string, string>>({});

  // Tapli Counter & Rechecker
  const [globalTaplis, setGlobalTaplis] = useState(0);
  const [tapliSyncedAtMs, setTapliSyncedAtMs] = useState<number | null>(null);
  const [recheckingTapli, setRecheckingTapli] = useState(false);
  const [mutatingTapli, setMutatingTapli] = useState(false);
  const [tapliFeedback, setTapliFeedback] = useState<string | null>(null);
  const [tapliError, setTapliError] = useState<string | null>(null);
  const tapliFeedbackTimerRef = useRef<number | null>(null);

  // Vault 100h Gift Timer Admin Control
  const [vaultTimerRecord, setVaultTimerRecord] = useState<VaultClaimTimerRecord | null>(null);
  const [vaultTimerNowMs, setVaultTimerNowMs] = useState<number>(() => Date.now());
  const [mutatingVaultTimer, setMutatingVaultTimer] = useState(false);
  const [vaultTimerFeedback, setVaultTimerFeedback] = useState<string | null>(null);
  const [vaultTimerError, setVaultTimerError] = useState<string | null>(null);
  const vaultTimerToastRef = useRef<number | null>(null);

  // Clean Slate
  const [runningCleanSlate, setRunningCleanSlate] = useState(false);
  const [cleanSlateToast, setCleanSlateToast] = useState<string | null>(null);
  const [cleanSlateError, setCleanSlateError] = useState<string | null>(null);
  const cleanToastTimerRef = useRef<number | null>(null);

  // Live Broadcast Studio
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastMood, setBroadcastMood] = useState<LiveBroadcastMood>('cheer');
  const [broadcastConfetti, setBroadcastConfetti] = useState(true);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [clearingBroadcast, setClearingBroadcast] = useState(false);
  const [broadcastToast, setBroadcastToast] = useState<string | null>(null);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);
  const [activeBroadcast, setActiveBroadcast] = useState<LiveBroadcastRecord | null>(null);
  const [lastBeamedBroadcast, setLastBeamedBroadcast] = useState<LiveBroadcastRecord | null>(null);
  const [broadcastNowMs, setBroadcastNowMs] = useState(() => Date.now());
  const broadcastToastTimerRef = useRef<number | null>(null);

  // Diagnostics
  const [dbDiagnostic, setDbDiagnostic] = useState<FirestoreDiagnosticStatus>(() => ({
    status: 'checking',
    code: null,
    label: 'Checking...',
    detail: `Probing ${firebaseProjectId} (${firebaseDatabaseId})`,
    projectId: firebaseProjectId,
    databaseId: firebaseDatabaseId,
    checkedAtMs: Date.now(),
  }));
  const [hapticTestResult, setHapticTestResult] = useState<
    'idle' | 'accepted' | 'blocked' | 'unsupported'
  >('idle');

  const resetPinTimerRef = useRef<number | null>(null);
  const copiedDomainTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const hapticDiagnostics = useMemo(() => {
    const vibrateSupported =
      typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    let inIframe = false;
    try {
      inIframe = typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      inIframe = true;
    }
    return { vibrateSupported, inIframe };
  }, []);

  const handleTestHapticBuzz = useCallback(() => {
    try {
      if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
        setHapticTestResult('unsupported');
        return;
      }
      const accepted = Boolean(navigator.vibrate([35, 50, 50]));
      setHapticTestResult(accepted ? 'accepted' : 'blocked');
    } catch {
      setHapticTestResult('blocked');
    }
  }, []);

  const runDbDiagnostic = useCallback(async () => {
    setDbDiagnostic((prev) => ({
      ...prev,
      status: 'checking',
      label: 'Checking...',
    }));
    const result = await checkFirestoreConnection();
    setDbDiagnostic(result);
  }, []);

  const refreshOfflinePack = useCallback(async () => {
    const status = await inspectOfflineCachePack();
    setOfflinePack(status);
  }, []);

  useEffect(() => {
    void runDbDiagnostic();
    void refreshOfflinePack();
  }, [runDbDiagnostic, refreshOfflinePack]);

  // Lock background scroll & bind Escape key while admin overlay is open
  useEffect(() => {
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
      if (resetPinTimerRef.current !== null) window.clearTimeout(resetPinTimerRef.current);
      if (copiedDomainTimerRef.current !== null) window.clearTimeout(copiedDomainTimerRef.current);
      if (cleanToastTimerRef.current !== null) window.clearTimeout(cleanToastTimerRef.current);
      if (broadcastToastTimerRef.current !== null) window.clearTimeout(broadcastToastTimerRef.current);
      if (tapliFeedbackTimerRef.current !== null) window.clearTimeout(tapliFeedbackTimerRef.current);
      if (vaultTimerToastRef.current !== null) window.clearTimeout(vaultTimerToastRef.current);
      Object.values(loadedVoiceUrlsRef.current).forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      loadedVoiceUrlsRef.current = {};
    };
  }, [onClose]);

  // Track Firebase Auth state
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isVerifiedOwner = Boolean(
    authUser && isAuthorizedOwnerEmail(authUser.email) && authUser.emailVerified,
  );

  // Derived Her Tablet visits
  const herVisits = useMemo(
    () => visits.filter((v) => isHerRedmiPad2Pro(v).isHers),
    [visits],
  );

  const herSessionIdsKey = useMemo(
    () =>
      herVisits
        .slice(0, 5)
        .map((v) => `${v.sessionId}:${v.totalInteractions}`)
        .join('|'),
    [herVisits],
  );

  // Fetch events for her newest 5 sessions so milestones, latest action, and Tapli breakdown stay accurate
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !db) return;
    const topHerIds = herVisits.slice(0, 5).map((v) => v.sessionId);
    if (topHerIds.length === 0) {
      setHerEvents([]);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const all: VisitEventRecord[] = [];
        for (const sid of topHerIds) {
          const snap = await getDocs(
            query(
              collection(db, 'site_visits', sid, 'events'),
              orderBy('eventTimeMs', 'desc'),
              limit(40),
            ),
          );
          for (const docSnap of snap.docs) {
            const d = docSnap.data();
            const eventTimeMs = typeof d.eventTimeMs === 'number' ? d.eventTimeMs : Date.now();
            all.push({
              id: `${sid}_${docSnap.id}`,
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
            });
          }
        }
        all.sort((a, b) => b.eventTimeMs - a.eventTimeMs);
        if (!cancelled) {
          setHerEvents(all);
        }
      } catch {
        // Non-blocking enrichment
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [herSessionIdsKey, herVisits, isVerifiedOwner, pinUnlocked]);

  // Subscribe to /site_config/tapli_counter
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !db) return;
    const ref = doc(db, TAPLI_COUNTER_COLLECTION, TAPLI_COUNTER_DOC_ID);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data()?.totalTaplis;
          setGlobalTaplis(typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0);
        } else {
          setGlobalTaplis(0);
        }
        setTapliSyncedAtMs(Date.now());
      },
      (err) => {
        const parsed = parseFirestoreErrorSummary(err);
        setTapliError(parsed.detail || parsed.label);
      },
    );
    return () => unsub();
  }, [isVerifiedOwner, pinUnlocked]);

  // Subscribe to /site_config/live_broadcast
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !db) return;
    const unsub = subscribeToLiveBroadcast(
      (record) => {
        setActiveBroadcast(record);
        if (record) {
          setLastBeamedBroadcast((prev) =>
            prev && prev.sentAtMs > record.sentAtMs ? prev : record,
          );
        }
      },
      () => {
        // Silent
      },
    );
    return () => unsub();
  }, [isVerifiedOwner, pinUnlocked]);

  // Subscribe to /site_config/vault_claim_timer
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !db) return;
    const unsub = subscribeToVaultClaimTimer(
      (rec) => {
        setVaultTimerRecord(rec);
        setVaultTimerNowMs(Date.now());
      },
      (err) => {
        const parsed = parseFirestoreErrorSummary(err);
        setVaultTimerError(parsed.detail || parsed.label);
      },
    );
    return () => unsub();
  }, [isVerifiedOwner, pinUnlocked]);

  // Keep admin vault timer display ticking every 30s when counting down
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !vaultTimerRecord) return;
    const id = window.setInterval(() => setVaultTimerNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [isVerifiedOwner, pinUnlocked, vaultTimerRecord]);

  // 1s ticker for broadcast TTL countdown
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner) return;
    const target = activeBroadcast ?? lastBeamedBroadcast;
    if (!target) return;
    if (computeLiveBroadcastRemainingSec(target.expiresAtMs, Date.now()) <= 0) return;

    setBroadcastNowMs(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setBroadcastNowMs(now);
      if (computeLiveBroadcastRemainingSec(target.expiresAtMs, now) <= 0) {
        window.clearInterval(id);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeBroadcast, isVerifiedOwner, lastBeamedBroadcast, pinUnlocked]);

  const activeBroadcastRemainingSec = useMemo(() => {
    const target = activeBroadcast ?? lastBeamedBroadcast;
    if (!target) return 0;
    return computeLiveBroadcastRemainingSec(target.expiresAtMs, broadcastNowMs);
  }, [activeBroadcast, broadcastNowMs, lastBeamedBroadcast]);

  // Subscribe to site_visits (limit 100)
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !db) return;
    setLoadingVisits(true);
    setFeedError(null);
    let unsub: Unsubscribe | null = null;
    try {
      const q = query(collection(db, 'site_visits'), orderBy('openedAtMs', 'desc'), limit(100));
      unsub = onSnapshot(
        q,
        (snapshot) => {
          const rows: SiteVisitRecord[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            const openedAtMs = typeof d.openedAtMs === 'number' ? d.openedAtMs : Date.now();
            return {
              sessionId: typeof d.sessionId === 'string' ? d.sessionId : docSnap.id,
              visitorId: typeof d.visitorId === 'string' ? d.visitorId : 'unknown',
              visitNumber: typeof d.visitNumber === 'number' ? d.visitNumber : 1,
              openedAtMs,
              openedAtIST:
                typeof d.openedAtIST === 'string' && d.openedAtIST
                  ? d.openedAtIST
                  : formatISTDateTime(openedAtMs),
              lastActiveAtMs: typeof d.lastActiveAtMs === 'number' ? d.lastActiveAtMs : openedAtMs,
              durationSeconds: typeof d.durationSeconds === 'number' ? d.durationSeconds : 0,
              maxScrollPct: typeof d.maxScrollPct === 'number' ? d.maxScrollPct : 0,
              totalInteractions: typeof d.totalInteractions === 'number' ? d.totalInteractions : 0,
              deviceName: typeof d.deviceName === 'string' ? d.deviceName : 'Unknown Device',
              deviceType:
                d.deviceType === 'Mobile' || d.deviceType === 'Tablet' || d.deviceType === 'Desktop'
                  ? d.deviceType
                  : 'Desktop',
              osName: typeof d.osName === 'string' ? d.osName : 'Unknown OS',
              osVersion: typeof d.osVersion === 'string' ? d.osVersion : '',
              browserName: typeof d.browserName === 'string' ? d.browserName : 'Browser',
              inAppBrowser: typeof d.inAppBrowser === 'string' ? d.inAppBrowser : 'Browser',
              screenResolution:
                typeof d.screenResolution === 'string' ? d.screenResolution : '0x0',
              viewportSize: typeof d.viewportSize === 'string' ? d.viewportSize : '0x0',
              pixelRatio: typeof d.pixelRatio === 'number' ? d.pixelRatio : 1,
              colorDepth: typeof d.colorDepth === 'number' ? d.colorDepth : 24,
              cpuCores: typeof d.cpuCores === 'number' ? d.cpuCores : null,
              ramGb: typeof d.ramGb === 'number' ? d.ramGb : null,
              gpuRenderer: typeof d.gpuRenderer === 'string' ? d.gpuRenderer : null,
              touchPoints: typeof d.touchPoints === 'number' ? d.touchPoints : 0,
              orientation: d.orientation === 'landscape' ? 'landscape' : 'portrait',
              colorScheme: d.colorScheme === 'dark' ? 'dark' : 'light',
              reducedMotion: Boolean(d.reducedMotion),
              language: typeof d.language === 'string' ? d.language : 'en',
              timezone: typeof d.timezone === 'string' ? d.timezone : 'UTC',
              referrer: typeof d.referrer === 'string' ? d.referrer : 'direct',
              entryUrl: typeof d.entryUrl === 'string' ? d.entryUrl : '/',
              userAgent: typeof d.userAgent === 'string' ? d.userAgent : '',
              batteryLevel: typeof d.batteryLevel === 'number' ? d.batteryLevel : null,
              batteryCharging:
                typeof d.batteryCharging === 'boolean' ? d.batteryCharging : null,
              batteryChargingTime:
                typeof d.batteryChargingTime === 'number' ? d.batteryChargingTime : null,
              batteryDischargingTime:
                typeof d.batteryDischargingTime === 'number' ? d.batteryDischargingTime : null,
              connectionType: typeof d.connectionType === 'string' ? d.connectionType : null,
              effectiveType: typeof d.effectiveType === 'string' ? d.effectiveType : null,
              downlinkMbps: typeof d.downlinkMbps === 'number' ? d.downlinkMbps : null,
              rttMs: typeof d.rttMs === 'number' ? d.rttMs : null,
              saveData: typeof d.saveData === 'boolean' ? d.saveData : null,
              ipAddress: typeof d.ipAddress === 'string' ? d.ipAddress : null,
              city: typeof d.city === 'string' ? d.city : null,
              region: typeof d.region === 'string' ? d.region : null,
              postal: typeof d.postal === 'string' ? d.postal : null,
              country: typeof d.country === 'string' ? d.country : null,
              approxCoords: typeof d.approxCoords === 'string' ? d.approxCoords : null,
              isp: typeof d.isp === 'string' ? d.isp : null,
            };
          });
          setVisits(rows);
          setLoadingVisits(false);
          setFeedError(null);
        },
        (error) => {
          const info = buildFirestoreErrorInfo(error, OperationType.LIST, 'site_visits');
          setFeedError(info.error);
          setLoadingVisits(false);
        },
      );
    } catch (error) {
      const info = buildFirestoreErrorInfo(error, OperationType.LIST, 'site_visits');
      setFeedError(info.error);
      setLoadingVisits(false);
    }
    return () => {
      if (unsub) unsub();
    };
  }, [pinUnlocked, isVerifiedOwner]);

  // Subscribe to developer_reviews
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !db) return;
    setLoadingReviews(true);
    setReviewsError(null);
    let unsub: Unsubscribe | null = null;
    try {
      const q = query(
        collection(db, DEVELOPER_REVIEW_COLLECTION),
        orderBy('submittedAtMs', 'desc'),
        limit(50),
      );
      unsub = onSnapshot(
        q,
        (snapshot) => {
          const rows: DeveloperReviewDashboardRecord[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            const submittedAtMs =
              typeof d.submittedAtMs === 'number' ? d.submittedAtMs : Date.now();
            const rating = typeof d.rating === 'number' ? d.rating : 5;
            const deviceType =
              d.deviceType === 'Mobile' || d.deviceType === 'Tablet' || d.deviceType === 'Desktop'
                ? d.deviceType
                : 'Mobile';
            const bestThings = Array.isArray(d.bestThings)
              ? d.bestThings.filter((item): item is string => typeof item === 'string')
              : [];
            return {
              reviewId: typeof d.reviewId === 'string' ? d.reviewId : docSnap.id,
              rating,
              isBonusRating: Boolean(d.isBonusRating) || rating === 10,
              bestThings,
              message: typeof d.message === 'string' ? d.message : '',
              noteNumber: typeof d.noteNumber === 'number' ? d.noteNumber : 1,
              submittedAtMs,
              submittedAtIST:
                typeof d.submittedAtIST === 'string' && d.submittedAtIST.trim()
                  ? stripVisibleDashes(d.submittedAtIST)
                  : formatReviewISTTimestamp(submittedAtMs),
              sessionId: typeof d.sessionId === 'string' ? d.sessionId : 'direct_session',
              deviceType,
              sessionTaplis: typeof d.sessionTaplis === 'number' ? d.sessionTaplis : 0,
            };
          });
          setReviews(rows);
          setLoadingReviews(false);
          setReviewsError(null);
        },
        (error) => {
          const info = buildFirestoreErrorInfo(
            error,
            OperationType.LIST,
            DEVELOPER_REVIEW_COLLECTION,
          );
          setReviewsError(info.error);
          setLoadingReviews(false);
        },
      );
    } catch (error) {
      const info = buildFirestoreErrorInfo(
        error,
        OperationType.LIST,
        DEVELOPER_REVIEW_COLLECTION,
      );
      setReviewsError(info.error);
      setLoadingReviews(false);
    }
    return () => {
      if (unsub) unsub();
    };
  }, [pinUnlocked, isVerifiedOwner]);

  // Subscribe to time_capsules
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !db) return;
    setLoadingCapsules(true);
    setCapsulesError(null);
    let unsub: Unsubscribe | null = null;
    try {
      const q = query(
        collection(db, TIME_CAPSULE_COLLECTION),
        orderBy('sealedAtMs', 'desc'),
        limit(100),
      );
      unsub = onSnapshot(
        q,
        (snapshot) => {
          const rows: SealedTimeCapsuleRecord[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            const sealedAtMs = typeof d.sealedAtMs === 'number' ? d.sealedAtMs : Date.now();
            const deviceType =
              d.deviceType === 'Mobile' || d.deviceType === 'Tablet' || d.deviceType === 'Desktop'
                ? d.deviceType
                : 'Mobile';
            return {
              capsuleId: typeof d.capsuleId === 'string' ? d.capsuleId : docSnap.id,
              category: isValidTimeCapsuleCategory(d.category)
                ? d.category
                : DEFAULT_TIME_CAPSULE_CATEGORY,
              letter: typeof d.letter === 'string' ? d.letter : '',
              capsuleNumber: typeof d.capsuleNumber === 'number' ? d.capsuleNumber : 1,
              unlockDate: '03 Dec 2027',
              sealedAtMs,
              sealedAtIST:
                typeof d.sealedAtIST === 'string' && d.sealedAtIST.trim()
                  ? stripVisibleDashes(d.sealedAtIST)
                  : formatCapsuleISTTimestamp(sealedAtMs),
              sessionId: typeof d.sessionId === 'string' ? d.sessionId : 'direct_session',
              deviceType,
            };
          });
          setCapsules(rows);
          setLoadingCapsules(false);
          setCapsulesError(null);
        },
        (error) => {
          const info = buildFirestoreErrorInfo(error, OperationType.LIST, TIME_CAPSULE_COLLECTION);
          setCapsulesError(info.error);
          setLoadingCapsules(false);
        },
      );
    } catch (error) {
      const info = buildFirestoreErrorInfo(error, OperationType.LIST, TIME_CAPSULE_COLLECTION);
      setCapsulesError(info.error);
      setLoadingCapsules(false);
    }
    return () => {
      if (unsub) unsub();
    };
  }, [pinUnlocked, isVerifiedOwner]);

  // Subscribe to developer_voice_notes
  useEffect(() => {
    if (!pinUnlocked || !isVerifiedOwner || !db) return;
    setLoadingVoiceNotes(true);
    setVoiceNotesError(null);
    const unsub = subscribeToOwnerVoiceNotes(
      (rows) => {
        setVoiceNotes(rows);
        setLoadingVoiceNotes(false);
        setVoiceNotesError(null);
      },
      (error) => {
        const info = buildFirestoreErrorInfo(error, OperationType.LIST, VOICE_NOTES_COLLECTION);
        setVoiceNotesError(info.error);
        setLoadingVoiceNotes(false);
      },
    );
    return () => unsub();
  }, [pinUnlocked, isVerifiedOwner]);

  // Toast helpers
  const showTapliFeedback = useCallback((text: string) => {
    setTapliFeedback(text);
    if (tapliFeedbackTimerRef.current !== null) window.clearTimeout(tapliFeedbackTimerRef.current);
    tapliFeedbackTimerRef.current = window.setTimeout(() => {
      setTapliFeedback(null);
      tapliFeedbackTimerRef.current = null;
    }, 3200);
  }, []);

  const showBroadcastToast = useCallback((text: string) => {
    setBroadcastToast(text);
    if (broadcastToastTimerRef.current !== null) window.clearTimeout(broadcastToastTimerRef.current);
    broadcastToastTimerRef.current = window.setTimeout(() => {
      setBroadcastToast(null);
      broadcastToastTimerRef.current = null;
    }, 3400);
  }, []);

  const showCleanToast = useCallback((text: string) => {
    setCleanSlateToast(text);
    if (cleanToastTimerRef.current !== null) window.clearTimeout(cleanToastTimerRef.current);
    cleanToastTimerRef.current = window.setTimeout(() => {
      setCleanSlateToast(null);
      cleanToastTimerRef.current = null;
    }, 3600);
  }, []);

  const showVaultTimerToast = useCallback((text: string) => {
    setVaultTimerFeedback(text);
    if (vaultTimerToastRef.current !== null) window.clearTimeout(vaultTimerToastRef.current);
    vaultTimerToastRef.current = window.setTimeout(() => {
      setVaultTimerFeedback(null);
      vaultTimerToastRef.current = null;
    }, 3400);
  }, []);

  const handleResetVaultClaimTimer = useCallback(async () => {
    if (mutatingVaultTimer) return;
    setMutatingVaultTimer(true);
    setVaultTimerError(null);
    try {
      await ownerResetVaultClaimTimer();
      setVaultTimerRecord(null);
      setVaultTimerNowMs(Date.now());
      showVaultTimerToast('Vault 100h timer reset to Not Claimed');
    } catch (err) {
      const parsed = parseFirestoreErrorSummary(err);
      setVaultTimerError(parsed.detail || parsed.label || 'Could not reset vault timer.');
    } finally {
      setMutatingVaultTimer(false);
    }
  }, [mutatingVaultTimer, showVaultTimerToast]);

  const handleInstantUnlockVaultClaimTimer = useCallback(async () => {
    if (mutatingVaultTimer) return;
    setMutatingVaultTimer(true);
    setVaultTimerError(null);
    try {
      const updated = await ownerInstantUnlockVaultClaimTimer(vaultTimerRecord);
      setVaultTimerRecord(updated);
      setVaultTimerNowMs(Date.now());
      showVaultTimerToast('Gift card code unlocked immediately ✨');
    } catch (err) {
      const parsed = parseFirestoreErrorSummary(err);
      setVaultTimerError(parsed.detail || parsed.label || 'Could not instant unlock vault timer.');
    } finally {
      setMutatingVaultTimer(false);
    }
  }, [mutatingVaultTimer, showVaultTimerToast, vaultTimerRecord]);

  const handleSetCustomVaultClaimTimer = useCallback(
    async (remainingMs: number) => {
      if (mutatingVaultTimer) return;
      setMutatingVaultTimer(true);
      setVaultTimerError(null);
      try {
        const updated = await ownerSetCustomVaultClaimTimer(remainingMs);
        setVaultTimerRecord(updated);
        setVaultTimerNowMs(Date.now());
        const durationLabel = formatCustomTimerDurationLabel(remainingMs);
        showVaultTimerToast(`Vault timer updated to ${durationLabel} · live synced ✨`);
      } catch (err) {
        const parsed = parseFirestoreErrorSummary(err);
        setVaultTimerError(parsed.detail || parsed.label || 'Could not update custom vault timer.');
      } finally {
        setMutatingVaultTimer(false);
      }
    },
    [mutatingVaultTimer, showVaultTimerToast],
  );

  const vaultTimerEval = useMemo(
    () => evaluateVaultTimerState(vaultTimerRecord, vaultTimerNowMs),
    [vaultTimerNowMs, vaultTimerRecord],
  );

  // Handlers
  const handleSelectTab = useCallback((tab: AdminTabId) => {
    setActiveTab(tab);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleRecheckTapli = useCallback(async () => {
    if (!db || recheckingTapli) return;
    setRecheckingTapli(true);
    setTapliError(null);
    try {
      const snap = await getDoc(doc(db, TAPLI_COUNTER_COLLECTION, TAPLI_COUNTER_DOC_ID));
      const raw = snap.exists() ? snap.data()?.totalTaplis : 0;
      const val = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
      setGlobalTaplis(val);
      setTapliSyncedAtMs(Date.now());
      showTapliFeedback(`Synced live: ${val.toLocaleString('en-IN')} taplis`);
    } catch (err) {
      const summary = parseFirestoreErrorSummary(err);
      setTapliError(summary.detail || summary.label || 'Could not recheck Tapli counter.');
    } finally {
      setRecheckingTapli(false);
    }
  }, [recheckingTapli, showTapliFeedback]);

  const handleSetExactTapli = useCallback(
    async (targetCount: number) => {
      if (!db || mutatingTapli) return;
      setMutatingTapli(true);
      setTapliError(null);
      try {
        const ref = doc(db, TAPLI_COUNTER_COLLECTION, TAPLI_COUNTER_DOC_ID);
        const snap = await getDoc(ref);
        const rawCurr = snap.exists() ? snap.data()?.totalTaplis : 0;
        const curr =
          typeof rawCurr === 'number' && Number.isFinite(rawCurr)
            ? Math.max(0, Math.floor(rawCurr))
            : 0;
        const steps = buildTapliSetSteps(curr, targetCount);
        for (const stepVal of steps) {
          await setDoc(ref, {
            totalTaplis: stepVal,
            updatedAt: serverTimestamp(),
            updatedAtMs: Date.now(),
          });
        }
        setGlobalTaplis(targetCount);
        writeLocalTapliBackup(targetCount);
        setTapliSyncedAtMs(Date.now());
        showTapliFeedback(`Tapli counter set to ${targetCount.toLocaleString('en-IN')}`);
      } catch (err) {
        const summary = parseFirestoreErrorSummary(err);
        setTapliError(summary.detail || summary.label || 'Could not update Tapli counter.');
      } finally {
        setMutatingTapli(false);
      }
    },
    [mutatingTapli, showTapliFeedback],
  );

  const handleResetTapliToZero = useCallback(async () => {
    if (!db || mutatingTapli) return;
    setMutatingTapli(true);
    setTapliError(null);
    try {
      await setDoc(doc(db, TAPLI_COUNTER_COLLECTION, TAPLI_COUNTER_DOC_ID), {
        totalTaplis: 0,
        updatedAt: serverTimestamp(),
        updatedAtMs: Date.now(),
      });
      setGlobalTaplis(0);
      writeLocalTapliBackup(0);
      setTapliSyncedAtMs(Date.now());
      showTapliFeedback('Global Tapli counter reset to 0');
    } catch (err) {
      const summary = parseFirestoreErrorSummary(err);
      setTapliError(summary.detail || summary.label || 'Could not reset Tapli counter.');
    } finally {
      setMutatingTapli(false);
    }
  }, [mutatingTapli, showTapliFeedback]);

  const handleQuickRefresh = useCallback(async () => {
    if (refreshingAll) return;
    setRefreshingAll(true);
    try {
      await Promise.all([
        runDbDiagnostic(),
        refreshOfflinePack(),
        isVerifiedOwner && pinUnlocked ? handleRecheckTapli() : Promise.resolve(),
      ]);
    } finally {
      setRefreshingAll(false);
    }
  }, [handleRecheckTapli, isVerifiedOwner, pinUnlocked, refreshOfflinePack, refreshingAll, runDbDiagnostic]);

  const handleBeamLiveBroadcast = useCallback(async () => {
    const sanitized = sanitizeLiveBroadcastMessage(broadcastMessage);
    if (sendingBroadcast || !sanitized) return;
    setSendingBroadcast(true);
    setBroadcastError(null);
    try {
      const sent = await sendLiveBroadcast({
        message: sanitized,
        mood: broadcastMood,
        confetti: broadcastConfetti,
      });
      setActiveBroadcast(sent);
      setLastBeamedBroadcast(sent);
      setBroadcastNowMs(Date.now());
      setBroadcastMessage('');
      showBroadcastToast('Beamed live to Modino! ✨');
    } catch (err) {
      const summary = parseFirestoreErrorSummary(err);
      setBroadcastError(summary.detail || summary.label || 'Could not send live broadcast.');
    } finally {
      setSendingBroadcast(false);
    }
  }, [broadcastConfetti, broadcastMessage, broadcastMood, sendingBroadcast, showBroadcastToast]);

  const handleClearLiveBroadcast = useCallback(async () => {
    if (clearingBroadcast) return;
    setClearingBroadcast(true);
    setBroadcastError(null);
    try {
      await clearActiveLiveBroadcast();
      setActiveBroadcast(null);
      setLastBeamedBroadcast(null);
      showBroadcastToast('Active live broadcast cleared.');
    } catch (err) {
      const summary = parseFirestoreErrorSummary(err);
      setBroadcastError(summary.detail || summary.label || 'Could not clear live broadcast.');
    } finally {
      setClearingBroadcast(false);
    }
  }, [clearingBroadcast, showBroadcastToast]);

  const handleLoadAndPlayVoiceNote = useCallback(
    async (note: VoiceNoteMetaRecord) => {
      if (loadingVoiceAudioId === note.noteId || loadedVoiceUrlsRef.current[note.noteId]) return;
      setLoadingVoiceAudioId(note.noteId);
      setVoiceNotesError(null);
      try {
        const blob = await loadOwnerVoiceNoteAudioBlob(note);
        const objectUrl = URL.createObjectURL(blob);
        loadedVoiceUrlsRef.current[note.noteId] = objectUrl;
        setLoadedVoiceAudioUrls((prev) => ({ ...prev, [note.noteId]: objectUrl }));
      } catch (error) {
        const summary = parseFirestoreErrorSummary(error);
        setVoiceNotesError(summary.detail || summary.label || 'Could not load voice note audio.');
      } finally {
        setLoadingVoiceAudioId(null);
      }
    },
    [loadingVoiceAudioId],
  );

  const handleDeleteVoiceNote = useCallback(
    async (noteId: string) => {
      if (!db || deletingVoiceId) return;
      setDeletingVoiceId(noteId);
      setVoiceNotesError(null);
      try {
        await deleteOwnerVoiceNote(noteId);
        setVoiceNotes((prev) => prev.filter((item) => item.noteId !== noteId));
        const existingUrl = loadedVoiceUrlsRef.current[noteId];
        if (existingUrl) {
          URL.revokeObjectURL(existingUrl);
          delete loadedVoiceUrlsRef.current[noteId];
          setLoadedVoiceAudioUrls((prev) => {
            const next = { ...prev };
            delete next[noteId];
            return next;
          });
        }
      } catch (error) {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.DELETE,
          `${VOICE_NOTES_COLLECTION}/${noteId}`,
        );
        setVoiceNotesError(info.error);
      } finally {
        setDeletingVoiceId(null);
      }
    },
    [deletingVoiceId],
  );

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      if (!db || deletingSessionId) return;
      setDeletingSessionId(sessionId);
      setFeedError(null);
      try {
        const eventsSnap = await getDocs(collection(db, 'site_visits', sessionId, 'events'));
        if (!eventsSnap.empty) {
          const docs = eventsSnap.docs;
          for (let i = 0; i < docs.length; i += 400) {
            const batch = writeBatch(db);
            for (const d of docs.slice(i, i + 400)) batch.delete(d.ref);
            await batch.commit();
          }
        }
        await deleteDoc(doc(db, 'site_visits', sessionId));
        setExpandedSessionId((curr) => (curr === sessionId ? null : curr));
      } catch (error) {
        const info = buildFirestoreErrorInfo(error, OperationType.DELETE, `site_visits/${sessionId}`);
        setFeedError(info.error);
      } finally {
        setDeletingSessionId(null);
      }
    },
    [deletingSessionId],
  );

  const handleDeleteReview = useCallback(
    async (reviewId: string) => {
      if (!db || deletingReviewId) return;
      setDeletingReviewId(reviewId);
      setReviewsError(null);
      try {
        await deleteDoc(doc(db, DEVELOPER_REVIEW_COLLECTION, reviewId));
      } catch (error) {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.DELETE,
          `${DEVELOPER_REVIEW_COLLECTION}/${reviewId}`,
        );
        setReviewsError(info.error);
      } finally {
        setDeletingReviewId(null);
      }
    },
    [deletingReviewId],
  );

  const handleDeleteCapsule = useCallback(
    async (capsuleId: string) => {
      if (!db || deletingCapsuleId) return;
      setDeletingCapsuleId(capsuleId);
      setCapsulesError(null);
      try {
        await deleteDoc(doc(db, TIME_CAPSULE_COLLECTION, capsuleId));
      } catch (error) {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.DELETE,
          `${TIME_CAPSULE_COLLECTION}/${capsuleId}`,
        );
        setCapsulesError(info.error);
      } finally {
        setDeletingCapsuleId(null);
      }
    },
    [deletingCapsuleId],
  );

  const handleRunSelectiveCleanSlate = useCallback(
    async (selection: CleanSlateSelection) => {
      if (!db || runningCleanSlate) return;
      setRunningCleanSlate(true);
      setCleanSlateError(null);
      const completed: string[] = [];

      try {
        if (selection.visits) {
          const visitsSnap = await getDocs(collection(db, 'site_visits'));
          for (const visitDoc of visitsSnap.docs) {
            const eventsSnap = await getDocs(
              collection(db, 'site_visits', visitDoc.id, 'events'),
            );
            const eventDocs = eventsSnap.docs;
            for (let i = 0; i < eventDocs.length; i += 400) {
              const batch = writeBatch(db);
              for (const evDoc of eventDocs.slice(i, i + 400)) batch.delete(evDoc.ref);
              await batch.commit();
            }
            await deleteDoc(visitDoc.ref);
          }
          setExpandedSessionId(null);
          completed.push(`${visitsSnap.docs.length} visits`);
        }

        if (selection.tapli) {
          await setDoc(doc(db, TAPLI_COUNTER_COLLECTION, TAPLI_COUNTER_DOC_ID), {
            totalTaplis: 0,
            updatedAt: serverTimestamp(),
            updatedAtMs: Date.now(),
          });
          setGlobalTaplis(0);
          writeLocalTapliBackup(0);
          completed.push('Taplis→0');
        }

        if (selection.reviews) {
          const snap = await getDocs(collection(db, DEVELOPER_REVIEW_COLLECTION));
          const docs = snap.docs;
          for (let i = 0; i < docs.length; i += 400) {
            const batch = writeBatch(db);
            for (const d of docs.slice(i, i + 400)) batch.delete(d.ref);
            await batch.commit();
          }
          completed.push(`${docs.length} reviews`);
        }

        if (selection.voiceNotes) {
          const count = await wipeAllOwnerVoiceNotes();
          Object.values(loadedVoiceUrlsRef.current).forEach((url) => {
            try {
              URL.revokeObjectURL(url);
            } catch {
              // ignore
            }
          });
          loadedVoiceUrlsRef.current = {};
          setLoadedVoiceAudioUrls({});
          completed.push(`${count} voice notes`);
        }

        if (selection.capsules) {
          const snap = await getDocs(collection(db, TIME_CAPSULE_COLLECTION));
          const docs = snap.docs;
          for (let i = 0; i < docs.length; i += 400) {
            const batch = writeBatch(db);
            for (const d of docs.slice(i, i + 400)) batch.delete(d.ref);
            await batch.commit();
          }
          completed.push(`${docs.length} capsules`);
        }

        showCleanToast(
          completed.length > 0 ? `Cleared: ${completed.join(', ')}` : 'Nothing selected',
        );
      } catch (error) {
        const parsed = parseFirestoreErrorSummary(error);
        setCleanSlateError(parsed.detail || parsed.label || 'Clean slate operation failed.');
      } finally {
        setRunningCleanSlate(false);
      }
    },
    [runningCleanSlate, showCleanToast],
  );

  const handleDownloadSnapshotJson = useCallback(() => {
    const payload = buildAdminSnapshotExport({
      exportedAtMs: Date.now(),
      globalTaplis,
      visits,
      reviews,
      voiceNotes,
      capsules,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `morgan-admin-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showCleanToast('Snapshot JSON downloaded');
  }, [capsules, globalTaplis, reviews, showCleanToast, visits, voiceNotes]);

  // PIN + Auth handlers
  const submitPin = useCallback((fourDigits: string) => {
    if (evaluateOwnerPin(fourDigits)) {
      setPinError(null);
      setPinUnlocked(true);
      return;
    }
    setPinError('Incorrect owner PIN');
    setShakeCount((n) => n + 1);
    if (resetPinTimerRef.current !== null) window.clearTimeout(resetPinTimerRef.current);
    resetPinTimerRef.current = window.setTimeout(() => {
      setPinDigits('');
      resetPinTimerRef.current = null;
    }, 320);
  }, []);

  const handleDigitChange = useCallback(
    (raw: string) => {
      const cleaned = raw.replace(/\D/g, '').slice(0, 4);
      setPinError(null);
      setPinDigits(cleaned);
      if (cleaned.length === 4) submitPin(cleaned);
    },
    [submitPin],
  );

  const handlePadTap = useCallback(
    (key: (typeof PIN_KEYS)[number]) => {
      if (key === 'CLEAR') {
        setPinDigits('');
        setPinError(null);
        return;
      }
      if (key === 'BACK') {
        setPinDigits((prev) => prev.slice(0, -1));
        setPinError(null);
        return;
      }
      setPinError(null);
      setPinDigits((prev) => {
        if (prev.length >= 4) return prev;
        const next = (prev + key).replace(/\D/g, '').slice(0, 4);
        if (next.length === 4) {
          window.queueMicrotask(() => submitPin(next));
        }
        return next;
      });
    },
    [submitPin],
  );

  const handleGoogleSignIn = useCallback(async () => {
    if (!auth) {
      setAuthError('Firebase Auth is not initialized.');
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    setUnauthorizedHost(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in cancelled or failed.';
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedHost(host || 'current domain');
      }
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const handleCopyUnauthorizedHost = useCallback(() => {
    if (!unauthorizedHost || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(unauthorizedHost).then(() => {
      setCopiedDomain(true);
      if (copiedDomainTimerRef.current !== null) window.clearTimeout(copiedDomainTimerRef.current);
      copiedDomainTimerRef.current = window.setTimeout(() => {
        setCopiedDomain(false);
        copiedDomainTimerRef.current = null;
      }, 2000);
    });
  }, [unauthorizedHost]);

  const handleSwitchAccount = useCallback(async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      setAuthError(null);
    } catch {
      // ignore
    }
  }, []);

  const handleToggleIgnoreDevice = useCallback(() => {
    setIgnoreMyDevice((prev) => {
      const next = !prev;
      setOwnerAnalyticsIgnored(next);
      return next;
    });
  }, []);

  const herReviews = useMemo(() => {
    const herIds = new Set(herVisits.map((v) => v.sessionId));
    return reviews.filter((r) => herIds.has(r.sessionId) || r.deviceType === 'Tablet');
  }, [herVisits, reviews]);

  const herTapliBreakdown = useMemo(
    () => computeHerTapliBreakdown(herEvents, herReviews),
    [herEvents, herReviews],
  );

  const diagnosticBadge = useMemo(() => {
    if (feedError) {
      const parsed = parseFirestoreErrorSummary(feedError);
      return {
        status: 'error' as const,
        label: parsed.label,
        detail: `${parsed.detail} · ${firebaseProjectId} (${firebaseDatabaseId})`,
      };
    }
    return {
      status: dbDiagnostic.status,
      label: dbDiagnostic.status === 'connected' ? 'Connected' : dbDiagnostic.label,
      detail: `${dbDiagnostic.detail} · ${dbDiagnostic.projectId} (${dbDiagnostic.databaseId})`,
    };
  }, [dbDiagnostic, feedError]);

  const ratingsNotesTotal = reviews.length + voiceNotes.length + capsules.length;

  const TABS: readonly {
    id: AdminTabId;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    highlight?: boolean;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'her_tablet',
      label: 'Her Tablet ✨',
      icon: Tablet,
      badge: herVisits.length,
      highlight: true,
    },
    {
      id: 'ratings_notes',
      label: 'Ratings & Notes',
      icon: MessageSquareHeart,
      badge: ratingsNotesTotal,
    },
    { id: 'tapli_controls', label: 'Tapli & Controls', icon: Zap },
    { id: 'all_visits', label: 'All Visits', icon: ListFilter, badge: visits.length },
    { id: 'admin_tools', label: 'Admin Tools', icon: Wrench },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Morgan Admin Command Center"
      data-testid="owner-analytics-dashboard"
      className="owner-admin-portal fixed inset-0 z-[20000] flex h-[100dvh] flex-col overflow-hidden bg-[#110B14] text-[#FAF4F7]"
    >
      {/* Pinned 56px Slim Top Header */}
      <header className="flex h-[56px] shrink-0 items-center justify-between gap-2 border-b border-[#F4B2CE]/14 bg-[#160E1B] px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#F06A98]/40 bg-[#F06A98]/15 text-[#F06A98] sm:flex">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <h1 className="whitespace-nowrap text-[14px] font-bold tracking-tight text-[#FAF4F7] sm:text-base">
              Morgan Admin
            </h1>
            {pinUnlocked && isVerifiedOwner && (
              <span
                data-testid="dashboard-live-badge"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#34D399]/35 bg-[#34D399]/12 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[#34D399]"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#34D399]" />
                LIVE
              </span>
            )}
          </div>
          <button
            type="button"
            data-testid="admin-quick-refresh-btn"
            onClick={() => void handleQuickRefresh()}
            title="Refresh live diagnostics & counters"
            aria-label="Refresh dashboard"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-[#B9A3B3] transition-colors hover:border-[#F3C969]/45 hover:text-[#FAF4F7]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshingAll ? 'animate-spin text-[#F3C969]' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Compact Offline Pack Diagnostic Pill */}
          <span
            data-testid="admin-offline-pack-pill"
            title="Cached PWA offline assets on this browser"
            className="inline-flex items-center gap-1 rounded-full border border-[#F4B2CE]/18 bg-[#1B1220] px-2 py-1 font-mono text-[10px] font-semibold tabular-nums text-[#B9A3B3] sm:px-2.5 sm:text-[10.5px]"
          >
            <HardDrive
              className={`h-3 w-3 shrink-0 ${offlinePack.ready ? 'text-[#34D399]' : 'text-[#F3C969]'}`}
              aria-hidden="true"
            />
            <span>
              Offline:{' '}
              <strong className="text-[#FAF4F7]">
                {offlinePack.totalCount > 0
                  ? `${offlinePack.cachedCount}/${offlinePack.totalCount}`
                  : 'OK'}
              </strong>
            </span>
          </span>

          <button
            type="button"
            data-testid="close-dashboard-btn"
            aria-label="Close Admin Dashboard"
            onClick={onClose}
            className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[#F4B2CE]/25 bg-white/[0.05] px-2.5 text-xs font-semibold text-[#FAF4F7] transition-colors hover:border-[#F06A98]/50 hover:bg-white/[0.1] sm:px-3"
          >
            <span className="hidden sm:inline">Close</span>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Sticky Horizontal Scrollable Pill Tab Bar (Verified Owner Only) */}
      {pinUnlocked && authReady && isVerifiedOwner && (
        <nav
          aria-label="Admin command center tabs"
          data-testid="admin-tab-bar"
          className="shrink-0 border-b border-[#F4B2CE]/14 bg-[#140C18] px-3 py-2 sm:px-5"
        >
          <div className="mx-auto flex max-w-[960px] items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`admin-nav-${tab.id}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-all ${
                    isActive
                      ? tab.highlight
                        ? 'border-[#F06A98] bg-gradient-to-r from-[#F06A98]/28 to-[#F3C969]/22 text-[#FAF4F7]'
                        : 'border-[#F06A98]/70 bg-[#F06A98]/20 text-[#FAF4F7]'
                      : 'border-[#F4B2CE]/12 bg-[#1B1220] text-[#B9A3B3] hover:border-[#F4B2CE]/30 hover:text-[#FAF4F7]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isActive
                        ? tab.highlight
                          ? 'text-[#F3C969]'
                          : 'text-[#F06A98]'
                        : 'text-[#B9A3B3]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                  {typeof tab.badge === 'number' && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        isActive
                          ? 'bg-black/30 text-[#FAF4F7]'
                          : 'bg-white/[0.06] text-[#B9A3B3]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Single Scrollable Viewport */}
      <div
        ref={scrollContainerRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-5 sm:py-5"
        style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))' }}
      >
        {!pinUnlocked ? (
          /* Step 1: 4-Digit Owner PIN Gate (9876) */
          <div
            data-testid="dashboard-pin-gate"
            className="mx-auto mt-4 flex w-full max-w-[min(92vw,420px)] flex-col items-center rounded-3xl border border-[#F4B2CE]/20 bg-[#1B1220] p-6 text-center sm:mt-8 sm:p-7"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F06A98]/35 bg-[#F06A98]/15 text-[#F06A98]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3.5 text-xl font-bold text-[#FAF4F7]">Owner Verification</h2>
            <p className="mt-1 text-xs text-[#B9A3B3]">
              Enter your 4 digit owner PIN to unlock the Command Center.
            </p>

            {/* Hidden numeric input + 4 PIN dots */}
            <div className="relative mt-5 mb-2 w-full">
              <input
                type="text"
                inputMode="none"
                pattern="[0-9]*"
                maxLength={4}
                autoFocus
                aria-label="4-digit owner PIN"
                data-testid="dashboard-pin-input"
                value={pinDigits}
                onChange={(e) => handleDigitChange(e.target.value)}
                className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
              />
              <div
                key={shakeCount}
                className={`flex items-center justify-center gap-3 ${
                  shakeCount > 0 && pinError ? 'animate-midnight-shake' : ''
                }`}
              >
                {[0, 1, 2, 3].map((slot) => {
                  const filled = Boolean(pinDigits[slot]);
                  return (
                    <div
                      key={slot}
                      className={`flex h-11 w-11 items-center justify-center rounded-full border text-lg font-bold transition-all ${
                        pinError
                          ? 'border-rose-400/70 bg-rose-500/15 text-rose-300'
                          : filled
                            ? 'border-[#F06A98] bg-[#F06A98]/22 text-[#FAF4F7]'
                            : 'border-[#F4B2CE]/20 bg-[#110B14] text-[#B9A3B3]'
                      }`}
                    >
                      {filled ? '•' : ''}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mb-3 min-h-[18px]">
              {pinError && (
                <p
                  role="alert"
                  data-testid="dashboard-pin-error"
                  className="text-xs font-semibold text-rose-300"
                >
                  {pinError}
                </p>
              )}
            </div>

            {/* 3×4 Keypad */}
            <div className="grid w-full max-w-[270px] grid-cols-3 gap-2.5">
              {PIN_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  data-testid={`dashboard-pin-key-${key.toLowerCase()}`}
                  onClick={() => handlePadTap(key)}
                  aria-label={
                    key === 'BACK'
                      ? 'Backspace'
                      : key === 'CLEAR'
                        ? 'Clear PIN'
                        : `Owner PIN digit ${key}`
                  }
                  className={`flex h-13 w-full cursor-pointer items-center justify-center rounded-full border text-base font-semibold transition-colors active:scale-95 ${
                    key === 'CLEAR' || key === 'BACK'
                      ? 'border-transparent bg-transparent text-xs font-semibold text-[#F3C969] hover:bg-white/[0.05]'
                      : 'border-[#F4B2CE]/18 bg-[#110B14] text-[#FAF4F7] hover:border-[#F06A98]/55 hover:bg-[#F06A98]/12'
                  }`}
                >
                  {key === 'BACK' ? (
                    <Delete className="h-4 w-4" aria-hidden="true" />
                  ) : key === 'CLEAR' ? (
                    'Clear'
                  ) : (
                    key
                  )}
                </button>
              ))}
            </div>
          </div>
        ) : !authReady ? (
          <div className="mx-auto mt-16 max-w-md text-center text-sm text-[#B9A3B3]">
            Checking owner session...
          </div>
        ) : !isVerifiedOwner ? (
          /* Step 2: Verified Owner Google Sign-In Gate */
          <div
            data-testid="dashboard-auth-gate"
            className="mx-auto mt-6 flex w-full max-w-md flex-col items-center rounded-3xl border border-[#F4B2CE]/20 bg-[#1B1220] p-6 text-center sm:mt-10 sm:p-7"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#34D399]/35 bg-[#34D399]/12 text-[#34D399]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#FAF4F7]">
              PIN Accepted · Sign In as Owner
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#B9A3B3]">
              Visitor telemetry, voice notes, reviews, and live broadcast controls are locked by Firestore Security Rules to your verified Google owner account.
            </p>

            {authUser && !isVerifiedOwner && (
              <div className="mt-4 w-full rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                Signed in as <strong>{authUser.email ?? 'Unknown account'}</strong>. Please switch to an authorized owner email.
              </div>
            )}

            {authError && (
              <div className="mt-3 w-full space-y-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs text-rose-200">
                <p className="font-medium">{authError}</p>
                {unauthorizedHost && (
                  <div className="space-y-2 border-t border-rose-300/20 pt-2 text-[11px] text-[#FAF4F7]">
                    <p>
                      Add{' '}
                      <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[#F3C969]">
                        {unauthorizedHost}
                      </code>{' '}
                      to Authorized Domains for{' '}
                      <code className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[#F3C969]">
                        {firebaseProjectId}
                      </code>
                      .
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleCopyUnauthorizedHost}
                        className="cursor-pointer rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#FAF4F7]"
                      >
                        {copiedDomain ? 'Copied Domain' : 'Copy Domain'}
                      </button>
                      <a
                        href={`https://console.firebase.google.com/project/${firebaseProjectId}/authentication/settings`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full border border-[#F3C969]/40 bg-[#F3C969]/15 px-3 py-1 text-[11px] font-semibold text-[#F3C969]"
                      >
                        Open Authorized Domains →
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                data-testid="dashboard-google-signin-btn"
                disabled={signingIn}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#F06A98] to-[#D94B7D] px-5 py-2.5 text-xs font-bold text-white transition-all hover:brightness-110 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>

              {authUser && (
                <button
                  type="button"
                  onClick={() => void handleSwitchAccount()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-[#FAF4F7]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>

            <div className="mt-6 flex w-full items-center justify-between gap-3 rounded-2xl border border-[#F4B2CE]/14 bg-[#110B14] px-4 py-3 text-left">
              <div className="flex items-center gap-2.5">
                <EyeOff className="h-4 w-4 shrink-0 text-[#F3C969]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-[#FAF4F7]">Ignore My Own Device</p>
                  <p className="text-[11px] text-[#B9A3B3]">
                    Stop this browser from logging test visits
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={ignoreMyDevice}
                data-testid="ignore-owner-toggle"
                onClick={handleToggleIgnoreDevice}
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
          </div>
        ) : (
          /* Step 3: Active Tab Content Viewport */
          <div className="mx-auto max-w-[960px]">
            {activeTab === 'overview' && (
              <AdminOverviewTab
                visits={visits}
                herVisits={herVisits}
                herEvents={herEvents}
                reviews={reviews}
                voiceNotes={voiceNotes}
                capsules={capsules}
                globalTaplis={globalTaplis}
                offlinePack={offlinePack}
                onSelectTab={handleSelectTab}
              />
            )}

            {activeTab === 'her_tablet' && (
              <AdminHerTabletTab
                herVisits={herVisits}
                herEvents={herEvents}
                reviews={reviews}
                voiceNotes={voiceNotes}
                capsules={capsules}
                expandedSessionId={expandedSessionId}
                deletingSessionId={deletingSessionId}
                onToggleExpand={(sid) =>
                  setExpandedSessionId((curr) => (curr === sid ? null : sid))
                }
                onDeleteSession={(sid) => void handleDeleteSession(sid)}
              />
            )}

            {activeTab === 'ratings_notes' && (
              <AdminRatingsNotesTab
                visits={visits}
                reviews={reviews}
                loadingReviews={loadingReviews}
                reviewsError={reviewsError}
                deletingReviewId={deletingReviewId}
                onDeleteReview={(id) => void handleDeleteReview(id)}
                voiceNotes={voiceNotes}
                loadingVoiceNotes={loadingVoiceNotes}
                voiceNotesError={voiceNotesError}
                loadedVoiceAudioUrls={loadedVoiceAudioUrls}
                loadingVoiceAudioId={loadingVoiceAudioId}
                deletingVoiceId={deletingVoiceId}
                onLoadAndPlayVoiceNote={(note) => void handleLoadAndPlayVoiceNote(note)}
                onDeleteVoiceNote={(id) => void handleDeleteVoiceNote(id)}
                capsules={capsules}
                loadingCapsules={loadingCapsules}
                capsulesError={capsulesError}
                deletingCapsuleId={deletingCapsuleId}
                onDeleteCapsule={(id) => void handleDeleteCapsule(id)}
              />
            )}

            {activeTab === 'tapli_controls' && (
              <AdminTapliControlsTab
                globalTaplis={globalTaplis}
                tapliSyncedAtMs={tapliSyncedAtMs}
                recheckingTapli={recheckingTapli}
                mutatingTapli={mutatingTapli}
                tapliFeedback={tapliFeedback}
                tapliError={tapliError}
                herTapliBreakdown={herTapliBreakdown}
                onRecheckTapli={() => void handleRecheckTapli()}
                onSetExactTapli={(count) => void handleSetExactTapli(count)}
                onResetTapliToZero={() => void handleResetTapliToZero()}
                vaultTimerState={vaultTimerEval.state}
                vaultTimerStatusLabel={vaultTimerEval.compactAdminStatus}
                vaultTimerUnlockISTLabel={vaultTimerEval.unlockISTLabel}
                mutatingVaultTimer={mutatingVaultTimer}
                vaultTimerFeedback={vaultTimerFeedback}
                vaultTimerError={vaultTimerError}
                onResetVaultTimer={() => void handleResetVaultClaimTimer()}
                onInstantUnlockVaultTimer={() => void handleInstantUnlockVaultClaimTimer()}
                onSetCustomVaultTimer={(remainingMs) => void handleSetCustomVaultClaimTimer(remainingMs)}
                onPreviewMidnightShow={onPreviewMidnightShow}
                broadcastMessage={broadcastMessage}
                broadcastMood={broadcastMood}
                broadcastConfetti={broadcastConfetti}
                sendingBroadcast={sendingBroadcast}
                clearingBroadcast={clearingBroadcast}
                broadcastToast={broadcastToast}
                broadcastError={broadcastError}
                activeBroadcast={activeBroadcast}
                lastBeamedBroadcast={lastBeamedBroadcast}
                activeBroadcastRemainingSec={activeBroadcastRemainingSec}
                onBroadcastMessageChange={(val) => {
                  setBroadcastMessage(val);
                  if (broadcastError) setBroadcastError(null);
                }}
                onBroadcastMoodChange={setBroadcastMood}
                onToggleBroadcastConfetti={() => setBroadcastConfetti((prev) => !prev)}
                onBeamLiveBroadcast={() => void handleBeamLiveBroadcast()}
                onClearLiveBroadcast={() => void handleClearLiveBroadcast()}
              />
            )}

            {activeTab === 'all_visits' && (
              <AdminAllVisitsTab
                visits={visits}
                loading={loadingVisits}
                feedError={feedError}
                expandedSessionId={expandedSessionId}
                deletingSessionId={deletingSessionId}
                onToggleExpand={(sid) =>
                  setExpandedSessionId((curr) => (curr === sid ? null : sid))
                }
                onDeleteSession={(sid) => void handleDeleteSession(sid)}
              />
            )}

            {activeTab === 'admin_tools' && (
              <AdminToolsTab
                ownerEmail={authUser?.email ?? null}
                visitsCount={visits.length}
                globalTaplis={globalTaplis}
                reviewsCount={reviews.length}
                voiceNotesCount={voiceNotes.length}
                capsulesCount={capsules.length}
                runningCleanSlate={runningCleanSlate}
                cleanSlateToast={cleanSlateToast}
                cleanSlateError={cleanSlateError}
                onRunSelectiveCleanSlate={(sel) => void handleRunSelectiveCleanSlate(sel)}
                onDownloadSnapshotJson={handleDownloadSnapshotJson}
                ignoreMyDevice={ignoreMyDevice}
                onToggleIgnoreDevice={handleToggleIgnoreDevice}
                dbStatusLabel={diagnosticBadge.label}
                dbStatusKind={diagnosticBadge.status}
                dbStatusDetail={diagnosticBadge.detail}
                onRetestDb={() => void runDbDiagnostic()}
                hapticVibrateSupported={hapticDiagnostics.vibrateSupported}
                hapticInIframe={hapticDiagnostics.inIframe}
                hapticTestResult={hapticTestResult}
                onTestHapticBuzz={handleTestHapticBuzz}
                onSignOut={() => void handleSwitchAccount()}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
