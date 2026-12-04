import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOWER_DIMS,
  CAMERA_PRESETS,
  computeSideBulgeOffset,
  computeFrontBowZ,
  isReservedMonitorSpaceClear,
} from './dimensions';

test('Power Macintosh 8100/80AV proportions match 1994 real chassis (19.6 x 35.6 x 40.0 cm)', () => {
  assert.ok(Math.abs(TOWER_DIMS.width - 1.96) < 0.05);
  assert.ok(Math.abs(TOWER_DIMS.height - 3.56) < 0.05);
  assert.ok(Math.abs(TOWER_DIMS.depth - 4.0) < 0.05);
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

test('Reserved desk space for future 12-inch M1212 monitor is unobstructed', () => {
  assert.equal(isReservedMonitorSpaceClear(), true);
});

test('All 7 inspection camera presets cover front, sides, rear I/O, top, peripherals, and room', () => {
  const ids = new Set(CAMERA_PRESETS.map((p) => p.id));
  for (const required of ['hero', 'front', 'leftSide', 'rearIO', 'topVents', 'peripherals', 'bedroom'] as const) {
    assert.ok(ids.has(required), `Missing camera preset: ${required}`);
  }
});
