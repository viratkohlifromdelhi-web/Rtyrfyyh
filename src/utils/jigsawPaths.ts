/**
 * Pure deterministic geometry, interlocking cubic-Bézier SVG path generator,
 * responsive layout math, and magnetic pull-in physics for the Stage 4
 * Magnetic Soft-Snap Landscape Jigsaw Puzzle.
 *
 * Zero DOM dependencies so every math invariant is unit-tested under node:test.
 */

export type JigsawDifficulty = 'chill' | 'classic';
export type EdgeSign = -1 | 0 | 1;

export interface JigsawGridConfig {
  difficulty: JigsawDifficulty;
  cols: number;
  rows: number;
  total: number;
  seed: number;
}

export interface JigsawPieceSpec {
  id: number;
  row: number;
  col: number;
  /** +1 outward tab, -1 inward blank, 0 flat outer border */
  top: EdgeSign;
  right: EdgeSign;
  bottom: EdgeSign;
  left: EdgeSign;
}

export interface JigsawLayoutMetrics {
  cols: number;
  rows: number;
  boardWidth: number;
  boardHeight: number;
  cellW: number;
  cellH: number;
  tabDepth: number;
  tabPad: number;
  pieceBoxW: number;
  pieceBoxH: number;
  snapRadius: number;
  magneticPullRadius: number;
}

export interface MagneticDragInput {
  rawX: number;
  rawY: number;
  targetX: number;
  targetY: number;
  snapRadius: number;
  vx: number;
  prevTiltDeg: number;
}

export interface MagneticDragResult {
  displayX: number;
  displayY: number;
  tiltDeg: number;
  distance: number;
  isWithinMagneticZone: boolean;
  isWithinSnapZone: boolean;
  pullStrength: number;
}

export const JIGSAW_PHOTO_URL = '/IMG_20261126_132204_471.jpg';
export const JIGSAW_SOLVED_STORAGE_KEY = 'morgan_jigsaw_solved';
export const DEFAULT_LANDSCAPE_ASPECT = 16 / 9;
export const TOUCH_DRAG_LIFT_PX = -28;
export const MAX_DRAG_TILT_DEG = 8;

export interface UprightPhotoInfo {
  width: number;
  height: number;
  aspectRatio: number;
  rotateCCW90: boolean;
}

/**
 * Ensures landscape photos stored sideways with portrait raw dimensions (e.g. 899x1599)
 * normalize cleanly to upright landscape dimensions (1599x899) via -90deg CCW rotation.
 */
export function resolveUprightPhotoDimensions(
  naturalWidth: number,
  naturalHeight: number,
): UprightPhotoInfo {
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return {
      width: 1600,
      height: 900,
      aspectRatio: DEFAULT_LANDSCAPE_ASPECT,
      rotateCCW90: false,
    };
  }
  if (naturalHeight > naturalWidth) {
    return {
      width: naturalHeight,
      height: naturalWidth,
      aspectRatio: naturalHeight / naturalWidth,
      rotateCCW90: true,
    };
  }
  return {
    width: naturalWidth,
    height: naturalHeight,
    aspectRatio: naturalWidth / naturalHeight,
    rotateCCW90: false,
  };
}

/**
 * All user-facing UI strings for PhotoJigsawSection.
 * Strictly ZERO visible dashes (—, –, -) anywhere in rendered copy.
 */
export const JIGSAW_UI_COPY = {
  eyebrow: 'MEMORY PUZZLE · SNAP IT TOGETHER ✨',
  title: 'Piece the Moment Together 🧩',
  subtitle: 'Drag each piece onto the warm frame until the whole photo clicks into place.',
  difficultyChillLabel: 'Chill (6)',
  difficultyClassicLabel: 'Classic (12)',
  peekButtonLabel: 'Hold to Peek 👁️',
  shuffleButtonLabel: 'Shuffle',
  trayHeader: 'Puzzle Tray · Pick Up & Drag',
  trayEmptyComplete: 'Every piece clicked right home ✨',
  flipHintLabel: 'Tap the photo to flip it ✨',
  playAgainLabel: 'Play Again ✨',
  polaroidCaption: '03 Dec 2026 · Piece by Piece ✨',
  polaroidBackEyebrow: 'SECRET BACK NOTE ✨',
  polaroidBackNote:
    'Some moments are worth putting together piece by piece! Happy 17th Birthday, Morgan ✨',
  polaroidBackHint: 'Tap again to flip back',
  solvedBadgeLabel: 'Memory Complete ✨',
  modinoSolvedText: 'You solved it! Best memory ever! 🧩✨',
} as const;

export function formatJigsawProgress(snappedCount: number, totalCount: number): string {
  return `${snappedCount} / ${totalCount} Snapped ✨`;
}

export const JIGSAW_GRIDS: Record<JigsawDifficulty, JigsawGridConfig> = {
  chill: {
    difficulty: 'chill',
    cols: 3,
    rows: 2,
    total: 6,
    seed: 17032009,
  },
  classic: {
    difficulty: 'classic',
    cols: 4,
    rows: 3,
    total: 12,
    seed: 20261203,
  },
};

/**
 * Mulberry32 deterministic PRNG so piece shapes stay reproducible & balanced.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates deterministic interlocking piece specs for a landscape grid.
 * - Outer borders are strictly flat (`0`).
 * - Every shared internal seam is strictly complementary (`a.right === -b.left`, `a.bottom === -c.top`).
 */
export function generateJigsawPieces(difficulty: JigsawDifficulty): JigsawPieceSpec[] {
  const { cols, rows, seed } = JIGSAW_GRIDS[difficulty];
  const rand = mulberry32(seed);

  // horizontalSeams[r][c]: seam along top edge of row r, col c (r in 0..rows)
  // Value +1 means bump protrudes upward (outward for row r's top, inward for row r-1's bottom)
  const horizontalSeams: EdgeSign[][] = [];
  for (let r = 0; r <= rows; r++) {
    const rowArr: EdgeSign[] = [];
    for (let c = 0; c < cols; c++) {
      if (r === 0 || r === rows) {
        rowArr.push(0);
      } else {
        rowArr.push(rand() >= 0.5 ? 1 : -1);
      }
    }
    horizontalSeams.push(rowArr);
  }

  // verticalSeams[r][c]: seam along left edge of row r, col c (c in 0..cols)
  // Value +1 means bump protrudes leftward (outward for col c's left, inward for col c-1's right)
  const verticalSeams: EdgeSign[][] = [];
  for (let r = 0; r < rows; r++) {
    const rowArr: EdgeSign[] = [];
    for (let c = 0; c <= cols; c++) {
      if (c === 0 || c === cols) {
        rowArr.push(0);
      } else {
        rowArr.push(rand() >= 0.5 ? 1 : -1);
      }
    }
    verticalSeams.push(rowArr);
  }

  const pieces: JigsawPieceSpec[] = [];
  let id = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const top: EdgeSign = horizontalSeams[row][col];
      const bottom: EdgeSign = (horizontalSeams[row + 1][col] === 0
        ? 0
        : -horizontalSeams[row + 1][col]) as EdgeSign;
      const left: EdgeSign = verticalSeams[row][col];
      const right: EdgeSign = (verticalSeams[row][col + 1] === 0
        ? 0
        : -verticalSeams[row][col + 1]) as EdgeSign;

      pieces.push({ id, row, col, top, right, bottom, left });
      id += 1;
    }
  }

  return pieces;
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

/**
 * Appends a single clockwise jigsaw edge from (x0, y0) to (x1, y1).
 * Uses a strictly symmetric 4-cubic-Bézier classic mushroom tab/blank profile
 * so reversed adjacent edges trace the exact same pixel curve with zero gaps.
 */
function buildEdgeCurve(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  sign: EdgeSign,
  tabDepth: number,
): string {
  if (sign === 0) {
    return `L ${fmt(x1)} ${fmt(y1)}`;
  }

  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  // Unit outward normal for clockwise edges in screen space (+x right, +y down)
  const nx = (dy / len) * sign * tabDepth;
  const ny = (-dx / len) * sign * tabDepth;

  const pt = (u: number, v: number): string => {
    const px = x0 + dx * u + nx * v;
    const py = y0 + dy * u + ny * v;
    return `${fmt(px)} ${fmt(py)}`;
  };

  // Strictly mirror-symmetric around u = 0.5 with G1 smooth neck & rounded crown
  return [
    `C ${pt(0.18, 0)} ${pt(0.43, -0.18)} ${pt(0.36, 0.04)}`,
    `C ${pt(0.26, 0.36)} ${pt(0.32, 1.0)} ${pt(0.5, 1.0)}`,
    `C ${pt(0.68, 1.0)} ${pt(0.74, 0.36)} ${pt(0.64, 0.04)}`,
    `C ${pt(0.57, -0.18)} ${pt(0.82, 0)} ${pt(1.0, 0)}`,
  ].join(' ');
}

/**
 * Builds the closed SVG / Path2D path string for a single interlocking piece.
 * `(originX, originY)` is the top-left corner of the piece's core rectangle `[cellW x cellH]`.
 */
export function buildJigsawPiecePath(
  piece: JigsawPieceSpec,
  cellW: number,
  cellH: number,
  tabDepth: number,
  originX = 0,
  originY = 0,
): string {
  const x0 = originX;
  const y0 = originY;
  const x1 = originX + cellW;
  const y1 = originY + cellH;

  return [
    `M ${fmt(x0)} ${fmt(y0)}`,
    buildEdgeCurve(x0, y0, x1, y0, piece.top, tabDepth),
    buildEdgeCurve(x1, y0, x1, y1, piece.right, tabDepth),
    buildEdgeCurve(x1, y1, x0, y1, piece.bottom, tabDepth),
    buildEdgeCurve(x0, y1, x0, y0, piece.left, tabDepth),
    'Z',
  ].join(' ');
}

/**
 * Computes responsive board dimensions, piece bounding boxes (with tab overhang padding),
 * and adaptive snap/magnetic radii for any screen width & natural photo aspect ratio.
 */
export function computeJigsawLayout(
  containerWidth: number,
  naturalAspectRatio: number,
  difficulty: JigsawDifficulty,
  maxBoardHeight?: number,
): JigsawLayoutMetrics {
  const { cols, rows } = JIGSAW_GRIDS[difficulty];
  const safeAspect =
    Number.isFinite(naturalAspectRatio) && naturalAspectRatio > 0.5 && naturalAspectRatio < 3.5
      ? naturalAspectRatio
      : DEFAULT_LANDSCAPE_ASPECT;
  let boardWidth = Math.max(240, Math.round(containerWidth));
  let boardHeight = Math.max(135, Math.round(boardWidth / safeAspect));
  if (maxBoardHeight && maxBoardHeight >= 150 && boardHeight > maxBoardHeight) {
    boardHeight = Math.round(maxBoardHeight);
    boardWidth = Math.max(240, Math.round(boardHeight * safeAspect));
  }
  const cellW = boardWidth / cols;
  const cellH = boardHeight / rows;
  const minCell = Math.min(cellW, cellH);
  const tabDepth = minCell * 0.23;
  const tabPad = Math.ceil(minCell * 0.29);
  const pieceBoxW = cellW + tabPad * 2;
  const pieceBoxH = cellH + tabPad * 2;
  const snapRadius = Math.max(24, cellW * 0.28);
  const magneticPullRadius = snapRadius * 1.15;

  return {
    cols,
    rows,
    boardWidth,
    boardHeight,
    cellW,
    cellH,
    tabDepth,
    tabPad,
    pieceBoxW,
    pieceBoxH,
    snapRadius,
    magneticPullRadius,
  };
}

/**
 * Computes live magnetic pull-in coordinates & velocity-smoothed tilt inertia
 * while dragging a piece.
 */
export function computeMagneticDragState(input: MagneticDragInput): MagneticDragResult {
  const { rawX, rawY, targetX, targetY, snapRadius, vx, prevTiltDeg } = input;
  const dx = targetX - rawX;
  const dy = targetY - rawY;
  const distance = Math.hypot(dx, dy);
  const magneticPullRadius = snapRadius * 1.15;
  const isWithinSnapZone = distance <= snapRadius;
  const isWithinMagneticZone = distance <= magneticPullRadius;

  let pullStrength = 0;
  if (isWithinMagneticZone && magneticPullRadius > 0) {
    const proximity = Math.max(0, Math.min(1, 1 - distance / magneticPullRadius));
    // Quadratic ease so magnet pulls noticeably stronger as piece nears slot center
    pullStrength = proximity * proximity * 0.58;
  }

  const displayX = rawX + dx * pullStrength;
  const displayY = rawY + dy * pullStrength;

  // Clamp velocity-derived tilt strictly to [-8deg, +8deg] and gently level out inside magnetic field
  const rawTilt = Math.max(-MAX_DRAG_TILT_DEG, Math.min(MAX_DRAG_TILT_DEG, vx * 0.35));
  const targetTilt = rawTilt * (1 - pullStrength * 0.85);
  const tiltDeg = prevTiltDeg + (targetTilt - prevTiltDeg) * 0.24;

  return {
    displayX,
    displayY,
    tiltDeg,
    distance,
    isWithinMagneticZone,
    isWithinSnapZone,
    pullStrength,
  };
}

/**
 * Fisher-Yates shuffle that avoids returning an already-sorted order for n > 1.
 */
export function shufflePieceIds(ids: readonly number[], randomFn: () => number = Math.random): number[] {
  const arr = [...ids];
  if (arr.length <= 1) return arr;

  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }

  // Guarantee at least one out-of-order position when possible
  const isIdentical = arr.every((v, idx) => v === ids[idx]);
  if (isIdentical && arr.length > 1) {
    const first = arr[0];
    arr[0] = arr[arr.length - 1];
    arr[arr.length - 1] = first;
  }

  return arr;
}

export function readJigsawSolved(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(JIGSAW_SOLVED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeJigsawSolved(solved: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (solved) {
      window.localStorage.setItem(JIGSAW_SOLVED_STORAGE_KEY, 'true');
    } else {
      window.localStorage.removeItem(JIGSAW_SOLVED_STORAGE_KEY);
    }
  } catch {
    // Ignore private-mode storage restrictions
  }
}
