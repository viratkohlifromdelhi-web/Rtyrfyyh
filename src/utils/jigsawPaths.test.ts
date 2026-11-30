import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JIGSAW_GRIDS,
  JIGSAW_UI_COPY,
  MAX_DRAG_TILT_DEG,
  buildJigsawPiecePath,
  computeJigsawLayout,
  computeMagneticDragState,
  formatJigsawProgress,
  generateJigsawPieces,
  resolveUprightPhotoDimensions,
  shufflePieceIds,
} from './jigsawPaths';

test('resolveUprightPhotoDimensions normalizes sideways portrait-stored photo to upright landscape', () => {
  const rotated = resolveUprightPhotoDimensions(899, 1599);
  assert.equal(rotated.rotateCCW90, true);
  assert.equal(rotated.width, 1599);
  assert.equal(rotated.height, 899);
  assert.ok(rotated.aspectRatio > 1.7 && rotated.aspectRatio < 1.8);

  const alreadyLandscape = resolveUprightPhotoDimensions(1600, 900);
  assert.equal(alreadyLandscape.rotateCCW90, false);
  assert.equal(alreadyLandscape.width, 1600);
  assert.equal(alreadyLandscape.height, 900);
});

test('generateJigsawPieces builds exact counts, flat outer borders, and complementary internal seams', () => {
  for (const difficulty of ['chill', 'classic'] as const) {
    const { cols, rows, total } = JIGSAW_GRIDS[difficulty];
    const pieces = generateJigsawPieces(difficulty);
    assert.equal(pieces.length, total);

    const byPos = new Map(pieces.map((p) => [`${p.row},${p.col}`, p]));

    for (const p of pieces) {
      if (p.row === 0) assert.equal(p.top, 0, 'top border must be flat');
      if (p.row === rows - 1) assert.equal(p.bottom, 0, 'bottom border must be flat');
      if (p.col === 0) assert.equal(p.left, 0, 'left border must be flat');
      if (p.col === cols - 1) assert.equal(p.right, 0, 'right border must be flat');

      if (p.col < cols - 1) {
        const rightNeighbor = byPos.get(`${p.row},${p.col + 1}`)!;
        assert.notEqual(p.right, 0, 'internal vertical seam must interlock');
        assert.equal(p.right, -rightNeighbor.left, 'adjacent left/right seams must be exact opposites');
      }

      if (p.row < rows - 1) {
        const bottomNeighbor = byPos.get(`${p.row + 1},${p.col}`)!;
        assert.notEqual(p.bottom, 0, 'internal horizontal seam must interlock');
        assert.equal(p.bottom, -bottomNeighbor.top, 'adjacent top/bottom seams must be exact opposites');
      }
    }
  }
});

test('buildJigsawPiecePath emits valid closed cubic-Bézier SVG paths for corners and interior pieces', () => {
  const pieces = generateJigsawPieces('classic');
  const corner = pieces[0];
  const interior = pieces[5];

  const cornerPath = buildJigsawPiecePath(corner, 120, 90, 20, 26, 26);
  assert.ok(cornerPath.startsWith('M 26 26'));
  assert.ok(cornerPath.endsWith('Z'));
  assert.ok(cornerPath.includes(' L '), 'corner piece has flat outer edges');
  assert.ok(cornerPath.includes(' C '), 'corner piece has curved inner edges');

  const interiorPath = buildJigsawPiecePath(interior, 120, 90, 20, 26, 26);
  assert.ok(interiorPath.startsWith('M 26 26'));
  assert.ok(interiorPath.endsWith('Z'));
  assert.ok(!interiorPath.includes(' L '), 'interior piece has interlocking curves on all 4 sides');
});

test('computeJigsawLayout enforces adaptive snapRadius = max(24, cellW * 0.28) across devices', () => {
  // Compact smartphone board width
  const phone = computeJigsawLayout(320, 16 / 10, 'classic');
  assert.equal(phone.cellW, 80);
  assert.equal(phone.snapRadius, 24); // 80 * 0.28 = 22.4 -> clamped to 24
  assert.ok(Math.abs(phone.magneticPullRadius - 24 * 1.15) < 0.001);

  // Redmi Pad 2 Pro portrait / desktop board width
  const tablet = computeJigsawLayout(680, 4 / 3, 'classic');
  assert.equal(tablet.cellW, 170);
  assert.ok(Math.abs(tablet.snapRadius - 170 * 0.28) < 0.001);
  assert.equal(tablet.boardHeight, Math.round(680 / (4 / 3)));
  assert.ok(tablet.tabPad > tablet.tabDepth, 'tabPad must safely contain full tab overhang');
});

test('computeMagneticDragState clamps velocity tilt and pulls smoothly inside magnetic zone', () => {
  // Far away with huge positive velocity
  const far = computeMagneticDragState({
    rawX: 0,
    rawY: 0,
    targetX: 250,
    targetY: 250,
    snapRadius: 40,
    vx: 120,
    prevTiltDeg: 0,
  });
  assert.equal(far.isWithinMagneticZone, false);
  assert.equal(far.isWithinSnapZone, false);
  assert.equal(far.pullStrength, 0);
  assert.equal(far.displayX, 0);
  assert.ok(far.tiltDeg > 0 && far.tiltDeg <= MAX_DRAG_TILT_DEG);

  // Inside magnetic zone (within snapRadius * 1.15 = 46, outside snapRadius = 40)
  const magnetic = computeMagneticDragState({
    rawX: 100,
    rawY: 100,
    targetX: 143,
    targetY: 100,
    snapRadius: 40,
    vx: -90,
    prevTiltDeg: -8,
  });
  assert.equal(magnetic.isWithinMagneticZone, true);
  assert.equal(magnetic.isWithinSnapZone, false);
  assert.ok(magnetic.pullStrength > 0);
  assert.ok(magnetic.displayX > 100 && magnetic.displayX < 143);
  assert.ok(magnetic.tiltDeg >= -MAX_DRAG_TILT_DEG && magnetic.tiltDeg <= MAX_DRAG_TILT_DEG);

  // Inside snap zone
  const snapping = computeMagneticDragState({
    rawX: 132,
    rawY: 105,
    targetX: 140,
    targetY: 100,
    snapRadius: 40,
    vx: 0,
    prevTiltDeg: 4,
  });
  assert.equal(snapping.isWithinMagneticZone, true);
  assert.equal(snapping.isWithinSnapZone, true);
  assert.ok(snapping.pullStrength > magnetic.pullStrength);
});

test('shufflePieceIds preserves all piece IDs and changes order', () => {
  const original = [0, 1, 2, 3, 4, 5];
  const shuffled = shufflePieceIds(original, () => 0.42);
  assert.equal(shuffled.length, original.length);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), original);
  assert.notDeepEqual(shuffled, original);
});

test('all rendered jigsaw UI strings contain strictly zero visible dashes', () => {
  const dashPattern = /[-–—]/;
  for (const [key, value] of Object.entries(JIGSAW_UI_COPY)) {
    assert.equal(dashPattern.test(value), false, `JIGSAW_UI_COPY.${key} must not contain dashes: ${value}`);
  }
  assert.equal(dashPattern.test(formatJigsawProgress(0, 12)), false);
  assert.equal(dashPattern.test(formatJigsawProgress(6, 6)), false);
});
