import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  DEFAULT_LANDSCAPE_ASPECT,
  JIGSAW_GRIDS,
  JIGSAW_PHOTO_URL,
  JIGSAW_UI_COPY,
  TOUCH_DRAG_LIFT_PX,
  buildJigsawPiecePath,
  computeJigsawLayout,
  computeMagneticDragState,
  formatJigsawProgress,
  generateJigsawPieces,
  readJigsawSolved,
  resolveUprightPhotoDimensions,
  shufflePieceIds,
  writeJigsawSolved,
  type JigsawDifficulty,
  type JigsawPieceSpec,
} from '../utils/jigsawPaths';
import { jigsawAudio } from '../utils/jigsawAudio';
import { haptics } from '../utils/haptics';
import { emitModinoEvent } from '../utils/modinoBus';
import { trackEvent } from '../utils/analytics';

interface PhotoJigsawSectionProps {
  onCompleteConfetti?: () => void;
}

interface FloatingDragSession {
  pieceId: number;
  pointerId: number;
  pointerType: string;
  liftY: number;
  width: number;
  height: number;
  trayRect: DOMRect;
  boardRect: DOMRect;
  targetCenterX: number;
  targetCenterY: number;
  latestClientX: number;
  latestClientY: number;
  lastClientX: number;
  lastTime: number;
  vx: number;
  tiltDeg: number;
  displayX: number;
  displayY: number;
  isWithinMagneticZone: boolean;
  isWithinSnapZone: boolean;
}

interface SettlingPieceAnim {
  pieceId: number;
  mode: 'snap' | 'return';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  width: number;
  height: number;
  fromScale: number;
  toScale: number;
  fromRotate: number;
}

interface SnapSparkleBurst {
  id: number;
  x: number;
  y: number;
}

const SPARKLE_OFFSETS = [
  { dx: -26, dy: -22, delay: 0, size: 11 },
  { dx: 24, dy: -26, delay: 25, size: 9 },
  { dx: -22, dy: 20, delay: 45, size: 8 },
  { dx: 28, dy: 18, delay: 15, size: 10 },
  { dx: 2, dy: -32, delay: 35, size: 12 },
] as const;

export function PhotoJigsawSection({ onCompleteConfetti }: PhotoJigsawSectionProps) {
  const [difficulty, setDifficulty] = useState<JigsawDifficulty>('classic');
  const [hasEverSolved, setHasEverSolved] = useState<boolean>(() => readJigsawSolved());
  const [isComplete, setIsComplete] = useState<boolean>(() => readJigsawSolved());
  const [showPolaroid, setShowPolaroid] = useState<boolean>(() => readJigsawSolved());
  const [isPolaroidFlipped, setIsPolaroidFlipped] = useState<boolean>(false);
  const [isPeeking, setIsPeeking] = useState<boolean>(false);

  const pieces = useMemo(() => generateJigsawPieces(difficulty), [difficulty]);
  const [snappedIds, setSnappedIds] = useState<Set<number>>(() => new Set());
  const [trayOrder, setTrayOrder] = useState<number[]>(() =>
    shufflePieceIds(generateJigsawPieces('classic').map((p) => p.id)),
  );

  // Dynamic upright landscape photo source (auto-rotates sideways JPEG -90deg CCW once)
  const [naturalAspect, setNaturalAspect] = useState<number>(DEFAULT_LANDSCAPE_ASPECT);
  const [uprightSource, setUprightSource] = useState<CanvasImageSource | null>(null);
  const [uprightPhotoUrl, setUprightPhotoUrl] = useState<string>(JIGSAW_PHOTO_URL);
  const [imageError, setImageError] = useState<boolean>(false);

  // Responsive board container width via ResizeObserver
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(560);
  const [maxBoardHeight, setMaxBoardHeight] = useState<number>(380);

  // Dragging & animation state (live drag coordinates live in refs for 120fps)
  const [draggingPieceId, setDraggingPieceId] = useState<number | null>(null);
  const [magneticGlowId, setMagneticGlowId] = useState<number | null>(null);
  const [settlingAnim, setSettlingAnim] = useState<SettlingPieceAnim | null>(null);
  const [settlingStarted, setSettlingStarted] = useState<boolean>(false);
  const [justSnappedId, setJustSnappedId] = useState<number | null>(null);
  const [sparkleBursts, setSparkleBursts] = useState<SnapSparkleBurst[]>([]);

  const dragSessionRef = useRef<FloatingDragSession | null>(null);
  const dragOverlayRef = useRef<HTMLDivElement | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const polaroidTimerRef = useRef<number | null>(null);
  const justSnappedTimerRef = useRef<number | null>(null);
  const sparkleCounterRef = useRef<number>(1);
  const trayButtonRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const completedRoundRef = useRef<boolean>(readJigsawSolved());

  const layout = useMemo(
    () => computeJigsawLayout(containerWidth, naturalAspect, difficulty, maxBoardHeight),
    [containerWidth, naturalAspect, difficulty, maxBoardHeight],
  );

  // Precompute deterministic SVG paths for the board slot guides
  const boardSlotPaths = useMemo(
    () =>
      pieces.map((piece) => ({
        piece,
        d: buildJigsawPiecePath(
          piece,
          layout.cellW,
          layout.cellH,
          layout.tabDepth,
          piece.col * layout.cellW,
          piece.row * layout.cellH,
        ),
      })),
    [pieces, layout.cellW, layout.cellH, layout.tabDepth],
  );

  // Load photo once, auto-orient sideways portrait JPEG (-90deg CCW) to upright landscape
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!active) return;
      const upright = resolveUprightPhotoDimensions(img.naturalWidth, img.naturalHeight);
      setNaturalAspect(upright.aspectRatio);

      if (upright.rotateCCW90 && typeof document !== 'undefined') {
        const maxW = 1400;
        const scale = Math.min(1, maxW / upright.width);
        const targetW = Math.max(1, Math.round(upright.width * scale));
        const targetH = Math.max(1, Math.round(upright.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.translate(0, targetH);
          ctx.rotate(-Math.PI / 2);
          ctx.drawImage(img, 0, 0, targetH, targetW);
          ctx.restore();
          setUprightSource(canvas);
          try {
            setUprightPhotoUrl(canvas.toDataURL('image/jpeg', 0.92));
          } catch {
            setUprightPhotoUrl(JIGSAW_PHOTO_URL);
          }
        } else {
          setUprightSource(img);
        }
      } else {
        setUprightSource(img);
        setUprightPhotoUrl(JIGSAW_PHOTO_URL);
      }
      setImageError(false);
    };
    img.onerror = () => {
      if (!active) return;
      setImageError(true);
    };
    img.src = JIGSAW_PHOTO_URL;
    return () => {
      active = false;
    };
  }, []);

  // Observe puzzle board wrapper width & keep board height ergonomic alongside tray
  useEffect(() => {
    const el = boardContainerRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 120) {
        setContainerWidth(Math.floor(rect.width));
      }
      if (typeof window !== 'undefined') {
        // Keep board <= 46% of viewport height (min 185px, max 390px) so board + tray share the screen
        const clampedMaxH = Math.max(185, Math.min(390, Math.round(window.innerHeight * 0.46)));
        setMaxBoardHeight(clampedMaxH);
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        if (w > 120) {
          setContainerWidth(w);
        }
      }
      if (typeof window !== 'undefined') {
        const clampedMaxH = Math.max(185, Math.min(390, Math.round(window.innerHeight * 0.46)));
        setMaxBoardHeight(clampedMaxH);
      }
    });
    observer.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [showPolaroid]);

  // Pre-slice interlocking pieces onto offscreen canvases (clipped via Path2D + 1.5px warm ivory bevel)
  const slicedPieceUrls = useMemo<Record<number, string>>(() => {
    if (!uprightSource || typeof document === 'undefined') return {};
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    const canvas = document.createElement('canvas');
    const pixelW = Math.max(1, Math.round(layout.pieceBoxW * dpr));
    const pixelH = Math.max(1, Math.round(layout.pieceBoxH * dpr));
    canvas.width = pixelW;
    canvas.height = pixelH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return {};

    const urls: Record<number, string> = {};

    for (const piece of pieces) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pixelW, pixelH);
      ctx.scale(dpr, dpr);

      const pathStr = buildJigsawPiecePath(
        piece,
        layout.cellW,
        layout.cellH,
        layout.tabDepth,
        layout.tabPad,
        layout.tabPad,
      );
      const path2d = new Path2D(pathStr);

      ctx.save();
      ctx.clip(path2d);
      ctx.drawImage(
        uprightSource,
        layout.tabPad - piece.col * layout.cellW,
        layout.tabPad - piece.row * layout.cellH,
        layout.boardWidth,
        layout.boardHeight,
      );
      ctx.restore();

      // Subtle warm-ivory bevel stroke + hairline edge definition for tactile cardboard look
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 250, 244, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.stroke(path2d);

      ctx.strokeStyle = 'rgba(138, 63, 98, 0.28)';
      ctx.lineWidth = 0.7;
      ctx.stroke(path2d);
      ctx.restore();

      try {
        urls[piece.id] = canvas.toDataURL('image/png');
      } catch {
        // Ignore security error if image cannot be exported
      }
    }

    return urls;
  }, [
    uprightSource,
    pieces,
    layout.pieceBoxW,
    layout.pieceBoxH,
    layout.cellW,
    layout.cellH,
    layout.tabDepth,
    layout.tabPad,
    layout.boardWidth,
    layout.boardHeight,
  ]);

  const clearPendingTimers = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (polaroidTimerRef.current !== null) {
      window.clearTimeout(polaroidTimerRef.current);
      polaroidTimerRef.current = null;
    }
    if (justSnappedTimerRef.current !== null) {
      window.clearTimeout(justSnappedTimerRef.current);
      justSnappedTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPendingTimers();
    };
  }, [clearPendingTimers]);

  const triggerSparkleBurst = useCallback((piece: JigsawPieceSpec) => {
    const cx = piece.col * layout.cellW + layout.cellW / 2;
    const cy = piece.row * layout.cellH + layout.cellH / 2;
    const id = sparkleCounterRef.current++;
    setSparkleBursts((prev) => [...prev.slice(-4), { id, x: cx, y: cy }]);
    window.setTimeout(() => {
      setSparkleBursts((prev) => prev.filter((b) => b.id !== id));
    }, 640);
  }, [layout.cellW, layout.cellH]);

  const handleRoundCompleted = useCallback(() => {
    if (completedRoundRef.current) return;
    completedRoundRef.current = true;
    setIsComplete(true);
    setHasEverSolved(true);
    setIsPeeking(false);
    setIsPolaroidFlipped(false);
    writeJigsawSolved(true);

    jigsawAudio.playPuzzleCompleteSound();
    haptics.success();
    onCompleteConfetti?.();

    emitModinoEvent('cute', {
      force: true,
      source: 'photo-jigsaw-solved',
      customReaction: {
        text: JIGSAW_UI_COPY.modinoSolvedText,
        mood: 'jump',
        sfx: 'confetti_burst',
      },
    });
    trackEvent('photo_jigsaw_completed', `Solved ${JIGSAW_GRIDS[difficulty].total} Piece Jigsaw`);

    // Allow 600ms seamless seam fade-out before presenting the Polaroid frame
    polaroidTimerRef.current = window.setTimeout(() => {
      setShowPolaroid(true);
    }, 620);
  }, [difficulty, onCompleteConfetti]);

  const commitPieceSnap = useCallback(
    (pieceId: number) => {
      const piece = pieces.find((p) => p.id === pieceId);
      if (!piece) return;

      setSnappedIds((prev) => {
        if (prev.has(pieceId)) return prev;
        const next = new Set(prev);
        next.add(pieceId);
        if (next.size >= pieces.length) {
          window.setTimeout(() => {
            handleRoundCompleted();
          }, 90);
        }
        return next;
      });

      setJustSnappedId(pieceId);
      if (justSnappedTimerRef.current !== null) {
        window.clearTimeout(justSnappedTimerRef.current);
      }
      justSnappedTimerRef.current = window.setTimeout(() => {
        setJustSnappedId((curr) => (curr === pieceId ? null : curr));
      }, 280);

      triggerSparkleBurst(piece);
    },
    [pieces, handleRoundCompleted, triggerSparkleBurst],
  );

  const resetPuzzle = useCallback(
    (nextDifficulty: JigsawDifficulty) => {
      clearPendingTimers();
      dragSessionRef.current = null;
      completedRoundRef.current = false;
      setDifficulty(nextDifficulty);
      setSnappedIds(new Set());
      setTrayOrder(shufflePieceIds(generateJigsawPieces(nextDifficulty).map((p) => p.id)));
      setDraggingPieceId(null);
      setMagneticGlowId(null);
      setSettlingAnim(null);
      setSettlingStarted(false);
      setJustSnappedId(null);
      setSparkleBursts([]);
      setIsComplete(false);
      setShowPolaroid(false);
      setIsPolaroidFlipped(false);
      setIsPeeking(false);
    },
    [clearPendingTimers],
  );

  const handleDifficultyChange = useCallback(
    (next: JigsawDifficulty) => {
      jigsawAudio.unlock();
      jigsawAudio.playPickupSound();
      haptics.tap();
      resetPuzzle(next);
      trackEvent('photo_jigsaw_difficulty', `Switched to ${next}`);
    },
    [resetPuzzle],
  );

  const handleShuffleClick = useCallback(() => {
    jigsawAudio.unlock();
    jigsawAudio.playPickupSound();
    haptics.tap();
    resetPuzzle(difficulty);
    trackEvent('photo_jigsaw_shuffle', `Shuffled ${difficulty}`);
  }, [difficulty, resetPuzzle]);

  const handlePlayAgain = useCallback(() => {
    jigsawAudio.unlock();
    jigsawAudio.playPickupSound();
    haptics.tap();
    resetPuzzle(difficulty);
    trackEvent('photo_jigsaw_play_again', `Play again ${difficulty}`);
  }, [difficulty, resetPuzzle]);

  // Trigger CSS transition on the next animation frame when settling starts
  useEffect(() => {
    if (!settlingAnim) {
      setSettlingStarted(false);
      return;
    }
    const id = window.requestAnimationFrame(() => {
      setSettlingStarted(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [settlingAnim]);

  // 120fps rAF loop for smooth velocity-tilt lerp & magnetic field pull during active drag
  const runDragFrame = useCallback(() => {
    const session = dragSessionRef.current;
    if (!session) {
      rafIdRef.current = null;
      return;
    }

    // Refresh board rect so scrolling or layout reflows stay pixel-accurate
    const boardEl = boardRef.current;
    const piece = pieces.find((p) => p.id === session.pieceId);
    if (boardEl && piece) {
      const rect = boardEl.getBoundingClientRect();
      session.boardRect = rect;
      session.targetCenterX = rect.left + piece.col * layout.cellW + layout.cellW / 2;
      session.targetCenterY = rect.top + piece.row * layout.cellH + layout.cellH / 2;
    }

    // Decay horizontal velocity smoothly when finger holds still
    session.vx *= 0.82;

    const rawCenterX = session.latestClientX;
    const rawCenterY = session.latestClientY + session.liftY;

    const result = computeMagneticDragState({
      rawX: rawCenterX,
      rawY: rawCenterY,
      targetX: session.targetCenterX,
      targetY: session.targetCenterY,
      snapRadius: layout.snapRadius,
      vx: session.vx,
      prevTiltDeg: session.tiltDeg,
    });

    session.tiltDeg = result.tiltDeg;
    session.displayX = result.displayX;
    session.displayY = result.displayY;
    session.isWithinSnapZone = result.isWithinSnapZone;

    if (result.isWithinMagneticZone !== session.isWithinMagneticZone) {
      session.isWithinMagneticZone = result.isWithinMagneticZone;
      setMagneticGlowId(result.isWithinMagneticZone ? session.pieceId : null);
    }

    const overlayEl = dragOverlayRef.current;
    if (overlayEl) {
      const left = result.displayX - session.width / 2;
      const top = result.displayY - session.height / 2;
      overlayEl.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) scale(1.06) rotate(${result.tiltDeg.toFixed(2)}deg)`;
    }

    rafIdRef.current = window.requestAnimationFrame(runDragFrame);
  }, [pieces, layout.cellW, layout.cellH, layout.snapRadius]);

  const handlePiecePointerDown = useCallback(
    (piece: JigsawPieceSpec, e: ReactPointerEvent<HTMLButtonElement>) => {
      if (isComplete || snappedIds.has(piece.id)) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      // Commit any in-flight snap immediately so rapid play feels instantaneous
      if (settlingAnim) {
        if (settleTimerRef.current !== null) {
          window.clearTimeout(settleTimerRef.current);
          settleTimerRef.current = null;
        }
        if (settlingAnim.mode === 'snap') {
          commitPieceSnap(settlingAnim.pieceId);
        }
        setSettlingAnim(null);
      }

      const boardEl = boardRef.current;
      if (!boardEl) return;

      e.preventDefault();
      if (typeof window !== 'undefined') {
        try {
          window.getSelection()?.removeAllRanges();
        } catch {
          // Ignore selection API errors
        }
      }
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable in synthetic test events
      }

      jigsawAudio.unlock();
      jigsawAudio.playPickupSound();
      haptics.tap();

      const trayRect = e.currentTarget.getBoundingClientRect();
      const boardRect = boardEl.getBoundingClientRect();
      const liftY = e.pointerType === 'touch' ? TOUCH_DRAG_LIFT_PX : 0;
      const targetCenterX = boardRect.left + piece.col * layout.cellW + layout.cellW / 2;
      const targetCenterY = boardRect.top + piece.row * layout.cellH + layout.cellH / 2;

      const session: FloatingDragSession = {
        pieceId: piece.id,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        liftY,
        width: layout.pieceBoxW,
        height: layout.pieceBoxH,
        trayRect,
        boardRect,
        targetCenterX,
        targetCenterY,
        latestClientX: e.clientX,
        latestClientY: e.clientY,
        lastClientX: e.clientX,
        lastTime: performance.now(),
        vx: 0,
        tiltDeg: 0,
        displayX: e.clientX,
        displayY: e.clientY + liftY,
        isWithinMagneticZone: false,
        isWithinSnapZone: false,
      };

      dragSessionRef.current = session;
      setDraggingPieceId(piece.id);
      setMagneticGlowId(null);

      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      rafIdRef.current = window.requestAnimationFrame(runDragFrame);
    },
    [
      isComplete,
      snappedIds,
      settlingAnim,
      commitPieceSnap,
      layout.cellW,
      layout.cellH,
      layout.pieceBoxW,
      layout.pieceBoxH,
      runDragFrame,
    ],
  );

  const handlePiecePointerMove = useCallback((e: ReactPointerEvent<HTMLButtonElement>) => {
    const session = dragSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    const now = performance.now();
    const dt = Math.max(8, now - session.lastTime);
    const dx = e.clientX - session.lastClientX;
    // Normalized velocity roughly in px per 16ms frame
    session.vx = (dx / dt) * 16;
    session.lastClientX = e.clientX;
    session.lastTime = now;
    session.latestClientX = e.clientX;
    session.latestClientY = e.clientY;
  }, []);

  const finishDragSession = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
      const session = dragSessionRef.current;
      if (!session || session.pointerId !== e.pointerId) return;

      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }

      // Compute final release coordinates accurately even if pointer moved right before up
      const piece = pieces.find((p) => p.id === session.pieceId);
      const boardEl = boardRef.current;
      let targetCenterX = session.targetCenterX;
      let targetCenterY = session.targetCenterY;
      if (boardEl && piece) {
        const rect = boardEl.getBoundingClientRect();
        targetCenterX = rect.left + piece.col * layout.cellW + layout.cellW / 2;
        targetCenterY = rect.top + piece.row * layout.cellH + layout.cellH / 2;
      }

      const releaseRawX = e.clientX;
      const releaseRawY = e.clientY + session.liftY;
      const finalCheck = computeMagneticDragState({
        rawX: releaseRawX,
        rawY: releaseRawY,
        targetX: targetCenterX,
        targetY: targetCenterY,
        snapRadius: layout.snapRadius,
        vx: session.vx,
        prevTiltDeg: session.tiltDeg,
      });

      const fromLeft = finalCheck.displayX - session.width / 2;
      const fromTop = finalCheck.displayY - session.height / 2;

      dragSessionRef.current = null;
      setDraggingPieceId(null);
      setMagneticGlowId(null);

      if (!cancelled && finalCheck.isWithinSnapZone && piece) {
        // Magnetic snap settle (210ms cubic-bezier spring)
        const toLeft = targetCenterX - session.width / 2;
        const toTop = targetCenterY - session.height / 2;

        jigsawAudio.playMagnetSnapSound();
        haptics.tap();

        setSettlingAnim({
          pieceId: piece.id,
          mode: 'snap',
          fromX: fromLeft,
          fromY: fromTop,
          toX: toLeft,
          toY: toTop,
          width: session.width,
          height: session.height,
          fromScale: 1.06,
          toScale: 1,
          fromRotate: finalCheck.tiltDeg,
        });

        settleTimerRef.current = window.setTimeout(() => {
          setSettlingAnim(null);
          commitPieceSnap(piece.id);
        }, 210);
      } else {
        // Smooth spring-glide back to its exact tray slot (320ms cubic-bezier)
        const trayEl = trayButtonRefs.current.get(session.pieceId);
        const targetRect = trayEl ? trayEl.getBoundingClientRect() : session.trayRect;
        const toLeft = targetRect.left + targetRect.width / 2 - session.width / 2;
        const toTop = targetRect.top + targetRect.height / 2 - session.height / 2;
        const trayScale = Math.min(
          0.85,
          Math.max(0.45, Math.min(targetRect.width / session.width, targetRect.height / session.height)),
        );

        setSettlingAnim({
          pieceId: session.pieceId,
          mode: 'return',
          fromX: fromLeft,
          fromY: fromTop,
          toX: toLeft,
          toY: toTop,
          width: session.width,
          height: session.height,
          fromScale: 1.06,
          toScale: trayScale,
          fromRotate: finalCheck.tiltDeg,
        });

        settleTimerRef.current = window.setTimeout(() => {
          setSettlingAnim(null);
        }, 320);
      }
    },
    [pieces, layout.cellW, layout.cellH, layout.snapRadius, commitPieceSnap],
  );

  // Keyboard accessibility fallback: pressing Enter/Space on a focused tray piece snaps it cleanly
  const handleTrayKeyDown = useCallback(
    (piece: JigsawPieceSpec, e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (isComplete || snappedIds.has(piece.id)) return;
      e.preventDefault();
      jigsawAudio.unlock();
      jigsawAudio.playMagnetSnapSound();
      haptics.tap();
      commitPieceSnap(piece.id);
    },
    [isComplete, snappedIds, commitPieceSnap],
  );

  const snappedCount = isComplete ? pieces.length : snappedIds.size;
  const unsnappedTrayPieces = useMemo(
    () =>
      trayOrder
        .filter((id) => !snappedIds.has(id))
        .map((id) => pieces.find((p) => p.id === id))
        .filter((p): p is JigsawPieceSpec => Boolean(p)),
    [trayOrder, snappedIds, pieces],
  );

  const activeDragPiece =
    draggingPieceId !== null ? pieces.find((p) => p.id === draggingPieceId) ?? null : null;
  const activeDragSession = dragSessionRef.current;

  return (
    <section
      id="photo-jigsaw"
      data-testid="photo-jigsaw-section"
      aria-labelledby="photo-jigsaw-heading"
      className="relative z-[2] mx-auto w-full max-w-[var(--card-max,880px)] px-4 py-12 select-none sm:px-6 sm:py-16"
    >
      <div className="relative overflow-hidden rounded-[28px] border border-[#F0D3DC] bg-gradient-to-b from-[#FFFDF9] via-[#FFF6F9] to-[#FDF1F5] p-5 shadow-[0_18px_46px_-22px_rgba(148,54,94,0.22)] sm:rounded-[32px] sm:p-8">
        {/* Soft warm stationery corner glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[#FFE2EC]/60 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-60 w-60 rounded-full bg-[#FBEBD2]/55 blur-3xl"
        />

        {/* Header & Eyebrow */}
        <div className="relative z-[1] text-center">
          <p className="text-[11px] font-bold tracking-[0.2em] text-[#C44475] uppercase sm:text-xs">
            {JIGSAW_UI_COPY.eyebrow}
          </p>
          <h2
            id="photo-jigsaw-heading"
            className="font-display mt-2 text-[26px] leading-tight font-bold text-[#3A1233] sm:text-[34px]"
          >
            {JIGSAW_UI_COPY.title}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-[13.5px] leading-relaxed text-[#6E3C66] sm:text-[14.5px]">
            {JIGSAW_UI_COPY.subtitle}
          </p>
        </div>

        {/* Controls Bar: Progress Pill + Difficulty Toggle + Hold to Peek + Shuffle */}
        <div className="relative z-[1] mt-5 flex flex-wrap items-center justify-center gap-2 sm:mt-6 sm:gap-2.5">
          {/* Progress Pill */}
          <div
            data-testid="jigsaw-progress-pill"
            aria-live="polite"
            className="inline-flex min-h-[38px] items-center rounded-full border border-[#EBC6D6] bg-white/90 px-3.5 py-1.5 text-[12.5px] font-bold text-[#9E2B5C] shadow-[0_4px_12px_-8px_rgba(176,62,106,0.3)]"
          >
            {formatJigsawProgress(snappedCount, pieces.length)}
          </div>

          {/* Difficulty Segmented Switch */}
          <div
            role="group"
            aria-label="Puzzle difficulty"
            className="inline-flex min-h-[38px] items-center rounded-full border border-[#EED3DD] bg-[#FFF8FA] p-1 shadow-inner"
          >
            <button
              type="button"
              data-testid="jigsaw-difficulty-chill"
              aria-pressed={difficulty === 'chill'}
              aria-label="Chill 6 pieces 3 by 2 grid"
              onClick={() => handleDifficultyChange('chill')}
              className={`cursor-pointer rounded-full px-3 py-1 text-[12px] font-bold transition-all ${
                difficulty === 'chill'
                  ? 'bg-gradient-to-b from-[#E45B8B] to-[#C83B6F] text-[#FFFDFB] shadow-[0_3px_10px_-4px_rgba(196,55,107,0.5)]'
                  : 'text-[#6B3B64] hover:text-[#3A1233]'
              }`}
            >
              {JIGSAW_UI_COPY.difficultyChillLabel}
            </button>
            <button
              type="button"
              data-testid="jigsaw-difficulty-classic"
              aria-pressed={difficulty === 'classic'}
              aria-label="Classic 12 pieces 4 by 3 grid"
              onClick={() => handleDifficultyChange('classic')}
              className={`cursor-pointer rounded-full px-3 py-1 text-[12px] font-bold transition-all ${
                difficulty === 'classic'
                  ? 'bg-gradient-to-b from-[#E45B8B] to-[#C83B6F] text-[#FFFDFB] shadow-[0_3px_10px_-4px_rgba(196,55,107,0.5)]'
                  : 'text-[#6B3B64] hover:text-[#3A1233]'
              }`}
            >
              {JIGSAW_UI_COPY.difficultyClassicLabel}
            </button>
          </div>

          {/* Hold to Peek Button (shown while actively solving) */}
          {!showPolaroid && (
            <button
              type="button"
              data-testid="jigsaw-peek-btn"
              aria-pressed={isPeeking}
              onPointerDown={(e) => {
                e.preventDefault();
                jigsawAudio.unlock();
                jigsawAudio.playPickupSound();
                setIsPeeking(true);
              }}
              onPointerUp={() => setIsPeeking(false)}
              onPointerLeave={() => setIsPeeking(false)}
              onPointerCancel={() => setIsPeeking(false)}
              onBlur={() => setIsPeeking(false)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  setIsPeeking(true);
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  setIsPeeking(false);
                }
              }}
              className={`inline-flex min-h-[38px] cursor-pointer select-none items-center rounded-full border px-3.5 py-1.5 text-[12px] font-bold transition-all active:scale-96 ${
                isPeeking
                  ? 'border-[#D94B7D] bg-[#FDE4EE] text-[#A9285A] shadow-[0_0_0_3px_rgba(217,75,125,0.16)]'
                  : 'border-[#E9D1AF] bg-[#FFFBF2] text-[#6B4229] hover:border-[#DFBD8D] hover:bg-[#FFF5E2]'
              }`}
            >
              {JIGSAW_UI_COPY.peekButtonLabel}
            </button>
          )}

          {/* Shuffle Button */}
          {!showPolaroid && (
            <button
              type="button"
              data-testid="jigsaw-shuffle-btn"
              onClick={handleShuffleClick}
              className="inline-flex min-h-[38px] cursor-pointer items-center rounded-full border border-[#EBC6D6] bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#5E234E] shadow-[0_3px_10px_-6px_rgba(94,35,78,0.22)] transition-all hover:border-[#D94B7D]/50 hover:bg-[#FFF8FB] active:scale-96"
            >
              {JIGSAW_UI_COPY.shuffleButtonLabel}
            </button>
          )}

          {/* Returning solved badge (subtle warm champagne tag) */}
          {hasEverSolved && !showPolaroid && (
            <span className="inline-flex min-h-[34px] items-center rounded-full border border-[#E9D1AF] bg-[#FFF8EB] px-3 py-1 text-[11.5px] font-bold text-[#8A5A2B]">
              {JIGSAW_UI_COPY.solvedBadgeLabel}
            </span>
          )}
        </div>

        {/* Main Stage: Active Jigsaw Board OR Completed Tap-to-Flip Polaroid */}
        <div className="relative z-[1] mt-6">
          {showPolaroid ? (
            <div
              data-testid="jigsaw-polaroid-view"
              className="animate-jigsaw-polaroid-in mx-auto flex max-w-[640px] flex-col items-center"
            >
              {/* 3D Flip Polaroid Card */}
              <button
                type="button"
                data-testid="jigsaw-polaroid-flip-btn"
                aria-pressed={isPolaroidFlipped}
                aria-label={
                  isPolaroidFlipped
                    ? 'Flip Polaroid photo back to front'
                    : 'Flip Polaroid photo to read hidden birthday note'
                }
                onClick={() => {
                  jigsawAudio.unlock();
                  jigsawAudio.playPickupSound();
                  haptics.tap();
                  setIsPolaroidFlipped((prev) => !prev);
                }}
                className="jigsaw-polaroid-scene group relative w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94B7D] focus-visible:ring-offset-4"
              >
                <div
                  className={`jigsaw-polaroid-card relative w-full transition-transform duration-650 ${
                    isPolaroidFlipped ? 'jigsaw-polaroid-flipped' : ''
                  }`}
                >
                  {/* FRONT FACE: Warm Pastel Polaroid Frame */}
                  <div className="jigsaw-polaroid-face relative rounded-[20px] border border-[#F0D9C0] bg-[#FFFDF9] p-3 pb-5 shadow-[0_22px_48px_-20px_rgba(122,48,80,0.34),0_2px_0_rgba(255,255,255,0.9)_inset] sm:p-4 sm:pb-6">
                    {/* Decorative soft pastel masking tape strip at top center */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-2.5 left-1/2 h-5 w-24 -translate-x-1/2 -rotate-1 rounded-[3px] border border-[#EFD6B4]/80 bg-[#FBEAD2]/85 shadow-sm"
                    />
                    <div
                      className="relative w-full overflow-hidden rounded-[12px] border border-[#F3DCE4] bg-[#FDF1F5]"
                      style={{ aspectRatio: String(naturalAspect) }}
                    >
                      <img
                        src={uprightPhotoUrl}
                        alt="Completed birthday memory landscape photo"
                        className="h-full w-full object-contain"
                        draggable={false}
                      />
                    </div>
                    <div className="mt-3.5 flex items-center justify-between px-1 sm:mt-4">
                      <p className="font-display text-[15px] italic font-semibold text-[#5E234E] sm:text-[18px]">
                        {JIGSAW_UI_COPY.polaroidCaption}
                      </p>
                      <span className="rounded-full border border-[#F1D5DF] bg-[#FFF4F8] px-2.5 py-0.5 text-[11px] font-bold text-[#B83868]">
                        {JIGSAW_UI_COPY.solvedBadgeLabel}
                      </span>
                    </div>
                  </div>

                  {/* BACK FACE: Handwritten Pastel Keepsake Note */}
                  <div className="jigsaw-polaroid-face jigsaw-polaroid-back absolute inset-0 flex flex-col items-center justify-center rounded-[20px] border border-[#EED2B5] bg-gradient-to-br from-[#FFFDF7] via-[#FFF4F8] to-[#FCEBE6] p-6 text-center shadow-[0_22px_48px_-20px_rgba(122,48,80,0.32)] sm:p-10">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-3 rounded-[14px] border border-dashed border-[#E6C3CF]/80"
                    />
                    <p className="relative z-[1] text-[11px] font-bold tracking-[0.22em] text-[#C44475] uppercase">
                      {JIGSAW_UI_COPY.polaroidBackEyebrow}
                    </p>
                    <p className="font-display relative z-[1] mt-4 max-w-md text-[20px] leading-relaxed italic font-semibold text-[#3A1233] sm:text-[26px]">
                      &ldquo;{JIGSAW_UI_COPY.polaroidBackNote}&rdquo;
                    </p>
                    <p className="relative z-[1] mt-5 text-[12px] font-semibold text-[#8A4C72]">
                      {JIGSAW_UI_COPY.polaroidBackHint}
                    </p>
                  </div>
                </div>
              </button>

              {/* Polaroid Footer Hint + Compact Play Again Button */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <span className="text-[12.5px] font-semibold text-[#7A3F68]">
                  {JIGSAW_UI_COPY.flipHintLabel}
                </span>
                <button
                  type="button"
                  data-testid="jigsaw-play-again-btn"
                  onClick={handlePlayAgain}
                  className="btn-rose-berry inline-flex min-h-[38px] cursor-pointer items-center rounded-full px-4 py-1.5 text-[12.5px] font-bold text-[#FFFDFB]"
                >
                  {JIGSAW_UI_COPY.playAgainLabel}
                </button>
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[660px]">
              {/* Responsive Board Wrapper measured by ResizeObserver */}
              <div
                ref={boardContainerRef}
                className="mx-auto w-full"
              >
                <div
                  ref={boardRef}
                  data-testid="jigsaw-board"
                  data-snapped-count={snappedCount}
                  data-total-pieces={pieces.length}
                  data-complete={isComplete ? 'true' : 'false'}
                  data-peeking={isPeeking ? 'true' : 'false'}
                  className="relative mx-auto overflow-hidden rounded-[18px] border-2 border-[#EED3BE] bg-[#FFF9F4] shadow-[inset_0_2px_12px_rgba(142,68,96,0.08),0_12px_28px_-18px_rgba(138,54,88,0.26)] select-none"
                  style={{
                    width: layout.boardWidth,
                    height: layout.boardHeight,
                  }}
                >
                  {/* Reference Photo Ghost Guide (14% default, 75% on Hold to Peek, 100% on Complete) */}
                  {!imageError ? (
                    <img
                      src={uprightPhotoUrl}
                      alt="Memory puzzle landscape guide"
                      draggable={false}
                      className="pointer-events-none absolute inset-0 h-full w-full object-fill transition-opacity duration-300"
                      style={{
                        opacity: isComplete ? 1 : isPeeking ? 0.75 : 0.14,
                      }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center p-4 text-center text-sm font-medium text-[#7A3F68]">
                      Loading birthday memory photo...
                    </div>
                  )}

                  {/* Engraved Interlocking Slot Guides + Magnetic Target Slot Gold Glow */}
                  <svg
                    aria-hidden="true"
                    viewBox={`0 0 ${layout.boardWidth} ${layout.boardHeight}`}
                    className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-600"
                    style={{ opacity: isComplete ? 0 : 1 }}
                  >
                    {boardSlotPaths.map(({ piece, d }) => {
                      const isSnapped = snappedIds.has(piece.id);
                      const isMagneticTarget = magneticGlowId === piece.id && !isSnapped;
                      return (
                        <path
                          key={piece.id}
                          d={d}
                          fill={
                            isMagneticTarget
                              ? 'rgba(245, 198, 114, 0.28)'
                              : 'transparent'
                          }
                          stroke={
                            isMagneticTarget
                              ? '#E2A43E'
                              : isSnapped
                                ? 'rgba(255, 250, 245, 0.25)'
                                : 'rgba(186, 108, 140, 0.26)'
                          }
                          strokeWidth={isMagneticTarget ? 2.6 : 1.05}
                          strokeLinejoin="round"
                          style={
                            isMagneticTarget
                              ? {
                                  filter: 'drop-shadow(0 0 8px rgba(235, 179, 82, 0.65))',
                                }
                              : undefined
                          }
                        />
                      );
                    })}
                  </svg>

                  {/* Locked / Snapped Interlocking Pieces (fade seamlessly on completion) */}
                  <div
                    className="pointer-events-none absolute inset-0 transition-opacity duration-600"
                    style={{ opacity: isComplete ? 0 : 1 }}
                  >
                    {pieces.map((piece) => {
                      if (!snappedIds.has(piece.id)) return null;
                      const url = slicedPieceUrls[piece.id];
                      if (!url) return null;
                      const left = piece.col * layout.cellW - layout.tabPad;
                      const top = piece.row * layout.cellH - layout.tabPad;
                      const isFreshlySnapped = justSnappedId === piece.id;

                      return (
                        <img
                          key={piece.id}
                          src={url}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className={`pointer-events-none absolute max-w-none select-none ${
                            isFreshlySnapped ? 'animate-jigsaw-snap-settle' : ''
                          }`}
                          style={{
                            left,
                            top,
                            width: layout.pieceBoxW,
                            height: layout.pieceBoxH,
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Golden Micro-Sparkle Bursts on Magnetic Snap */}
                  {sparkleBursts.map((burst) => (
                    <div
                      key={burst.id}
                      aria-hidden="true"
                      className="pointer-events-none absolute z-[12]"
                      style={{ left: burst.x, top: burst.y }}
                    >
                      {SPARKLE_OFFSETS.map((sp, idx) => (
                        <span
                          key={idx}
                          className="animate-jigsaw-sparkle absolute block rounded-full bg-gradient-to-br from-[#FFE89E] to-[#E6A33E] shadow-[0_0_6px_rgba(235,179,82,0.85)]"
                          style={
                            {
                              width: sp.size,
                              height: sp.size,
                              marginLeft: -sp.size / 2,
                              marginTop: -sp.size / 2,
                              '--jsp-x': `${sp.dx}px`,
                              '--jsp-y': `${sp.dy}px`,
                              '--jsp-delay': `${sp.delay}ms`,
                            } as React.CSSProperties
                          }
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              {/* Pastel Piece Tray (normal scroll outside pieces; touch-action: none strictly on draggable pieces) */}
              <div
                data-testid="jigsaw-tray"
                className="mt-5 rounded-[22px] border border-[#F0D3DC] bg-[#FFF9FB]/92 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] sm:mt-6 sm:p-4"
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold tracking-[0.14em] text-[#A2436B] uppercase">
                    {unsnappedTrayPieces.length > 0
                      ? JIGSAW_UI_COPY.trayHeader
                      : JIGSAW_UI_COPY.trayEmptyComplete}
                  </span>
                  <span className="text-[11.5px] font-semibold text-[#8A4C72]">
                    {unsnappedTrayPieces.length} left
                  </span>
                </div>

                {unsnappedTrayPieces.length > 0 && (
                  <div
                    className={`grid gap-2 sm:gap-2.5 ${
                      difficulty === 'chill'
                        ? 'grid-cols-3'
                        : 'grid-cols-3 sm:grid-cols-4'
                    }`}
                  >
                    {unsnappedTrayPieces.map((piece) => {
                      const url = slicedPieceUrls[piece.id];
                      const isBeingDragged =
                        draggingPieceId === piece.id ||
                        (settlingAnim !== null && settlingAnim.pieceId === piece.id);

                      return (
                        <button
                          key={piece.id}
                          ref={(node) => {
                            if (node) {
                              trayButtonRefs.current.set(piece.id, node);
                            } else {
                              trayButtonRefs.current.delete(piece.id);
                            }
                          }}
                          type="button"
                          data-testid={`jigsaw-tray-piece-${piece.id}`}
                          data-piece-id={piece.id}
                          data-row={piece.row}
                          data-col={piece.col}
                          aria-label={`Puzzle piece row ${piece.row + 1} column ${piece.col + 1}`}
                          onPointerDown={(e) => handlePiecePointerDown(piece, e)}
                          onPointerMove={handlePiecePointerMove}
                          onPointerUp={(e) => finishDragSession(e, false)}
                          onPointerCancel={(e) => finishDragSession(e, true)}
                          onKeyDown={(e) => handleTrayKeyDown(piece, e)}
                          className={`group relative flex aspect-[4/3] w-full cursor-grab items-center justify-center rounded-[14px] border border-[#F1D9E2] bg-white/85 p-1.5 shadow-[0_6px_14px_-10px_rgba(148,54,94,0.28)] transition-all hover:border-[#E29AB7] hover:bg-white active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D94B7D] ${
                            isBeingDragged ? 'opacity-20' : 'opacity-100'
                          }`}
                          style={{ touchAction: 'none' }}
                        >
                          {url ? (
                            <img
                              src={url}
                              alt=""
                              aria-hidden="true"
                              draggable={false}
                              className="pointer-events-none max-h-full max-w-full object-contain drop-shadow-[0_3px_6px_rgba(92,35,62,0.18)] transition-transform duration-150 group-hover:scale-105 select-none"
                            />
                          ) : (
                            <span className="h-8 w-10 rounded-md bg-[#FCE4EE]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Viewport-Level Floating Drag Layer (zero clipping between tray & board, 120fps direct DOM transform) */}
      {activeDragPiece && activeDragSession && slicedPieceUrls[activeDragPiece.id] && (
        <div
          ref={dragOverlayRef}
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-[60] will-change-transform"
          style={{
            width: activeDragSession.width,
            height: activeDragSession.height,
            transform: `translate3d(${(activeDragSession.displayX - activeDragSession.width / 2).toFixed(1)}px, ${(activeDragSession.displayY - activeDragSession.height / 2).toFixed(1)}px, 0) scale(1.06) rotate(0deg)`,
            filter: 'drop-shadow(0 16px 24px rgba(102, 34, 66, 0.28))',
          }}
        >
          <img
            src={slicedPieceUrls[activeDragPiece.id]}
            alt=""
            draggable={false}
            className="h-full w-full max-w-none select-none"
          />
        </div>
      )}

      {/* Smooth Spring Settle (Snap into Slot 210ms) OR Spring Glide Return (Back to Tray 320ms) */}
      {settlingAnim && slicedPieceUrls[settlingAnim.pieceId] && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-[60] will-change-transform"
          style={{
            width: settlingAnim.width,
            height: settlingAnim.height,
            transition:
              settlingAnim.mode === 'snap'
                ? 'transform 210ms cubic-bezier(0.34, 1.56, 0.64, 1)'
                : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
            transform: settlingStarted
              ? `translate3d(${settlingAnim.toX.toFixed(1)}px, ${settlingAnim.toY.toFixed(1)}px, 0) scale(${settlingAnim.toScale}) rotate(0deg)`
              : `translate3d(${settlingAnim.fromX.toFixed(1)}px, ${settlingAnim.fromY.toFixed(1)}px, 0) scale(${settlingAnim.fromScale}) rotate(${settlingAnim.fromRotate.toFixed(2)}deg)`,
            filter:
              settlingAnim.mode === 'snap'
                ? 'drop-shadow(0 4px 10px rgba(226, 164, 62, 0.32))'
                : 'drop-shadow(0 8px 16px rgba(102, 34, 66, 0.2))',
          }}
        >
          <img
            src={slicedPieceUrls[settlingAnim.pieceId]}
            alt=""
            draggable={false}
            className="h-full w-full max-w-none select-none"
          />
        </div>
      )}
    </section>
  );
}
