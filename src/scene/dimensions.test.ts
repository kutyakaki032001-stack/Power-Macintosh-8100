import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOWER_DIMS,
  M1212_DIMS,
  M1212_W,
  CAMERA_PRESETS,
  computeSideBulgeOffset,
  computeFrontBowZ,
  computeTrinitronBulgeZ,
  isReservedMonitorSpaceClear,
} from './dimensions';

test('Power Macintosh 8100/80AV proportions match 1994 real chassis (19.6 x 35.6 x 40.0 cm)', () => {
  assert.ok(Math.abs(TOWER_DIMS.width - 1.96) < 0.05);
  assert.ok(Math.abs(TOWER_DIMS.height - 3.56) < 0.05);
  assert.ok(Math.abs(TOWER_DIMS.depth - 4.0) < 0.05);
});

test('Apple M1212 monitor proportions match 1993 14" Trinitron reference fractions', () => {
  assert.ok(Math.abs(M1212_DIMS.bezelHeight / M1212_W - 0.82) < 1e-6);
  assert.ok(Math.abs(M1212_DIMS.totalDepth / M1212_W - 1.1) < 1e-6);
  assert.ok(Math.abs(M1212_DIMS.screenWidth / M1212_W - 0.78) < 1e-6);
  assert.ok(Math.abs(M1212_DIMS.screenHeight / M1212_W - 0.595) < 1e-6);
  assert.ok(Math.abs(M1212_DIMS.screenLeft / M1212_W - 0.11) < 1e-6);
  assert.ok(Math.abs(M1212_DIMS.screenTop / M1212_W - 0.13) < 1e-6);
});

test('Side bulge contour produces peak protrusion at front and rear legs and 0 in middle', () => {
  const frontPeak = computeSideBulgeOffset(0.4, TOWER_DIMS.bulgeFrontZ);
  const rearPeak = computeSideBulgeOffset(0.4, TOWER_DIMS.bulgeRearZ);
  const middle = computeSideBulgeOffset(0.4, 0);
  const aboveDome = computeSideBulgeOffset(TOWER_DIMS.bulgeTopY + 0.1, TOWER_DIMS.bulgeFrontZ);

  assert.ok(Math.abs(frontPeak - TOWER_DIMS.bulgeProtrusionX) < 1e-6);
  assert.ok(Math.abs(rearPeak - TOWER_DIMS.bulgeProtrusionX) < 1e-6);
  assert.equal(middle, 0);
  assert.equal(aboveDome, 0);
});

test('Front face convex bow peaks at u=0.5 and tapers to 0 at edges', () => {
  assert.equal(computeFrontBowZ(0), 0);
  assert.ok(Math.abs(computeFrontBowZ(1)) < 1e-9);
  assert.ok(Math.abs(computeFrontBowZ(0.5) - TOWER_DIMS.frontCurveBow) < 1e-6);
});

test('Sony Trinitron CRT glass convex bulge peaks at center and vanishes at left/right bezel edges', () => {
  const center = computeTrinitronBulgeZ(0.5, 0.5);
  const edgeMid = computeTrinitronBulgeZ(0, 0.5);
  const edgeTop = computeTrinitronBulgeZ(0.5, 0);
  assert.ok(center > 0.08);
  assert.equal(edgeMid, 0);
  assert.ok(edgeTop > 0.07); // Cylindrical Trinitron curvature preserves horizontal bow at top/bottom edge
});

test('Monitor desk footprint is clear of Power Mac tower, keyboard, mouse, and lamp', () => {
  assert.equal(isReservedMonitorSpaceClear(), true);
});

test('All 10 inspection camera presets cover Power Mac, M1212 Monitor, peripherals, and room', () => {
  const ids = new Set(CAMERA_PRESETS.map((p) => p.id));
  for (const required of [
    'hero',
    'front',
    'leftSide',
    'rearIO',
    'topVents',
    'monitorFront',
    'monitorSide',
    'monitorRear',
    'peripherals',
    'bedroom',
  ] as const) {
    assert.ok(ids.has(required), `Missing camera preset: ${required}`);
  }
});
