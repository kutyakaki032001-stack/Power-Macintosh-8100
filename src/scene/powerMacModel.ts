import * as THREE from 'three';
import {
  TOWER_DIMS,
  computeFrontBowZ,
  computeSideBulgeOffset,
} from './dimensions';
import {
  createBarcodeStickerTexture,
  createBrushedMetalMaps,
  createFrontDoorMaps,
  createPlatinumPlasticMaps,
  createRearRegulatoryStickerTexture,
} from './textures';

export interface PowerMacBuildResult {
  group: THREE.Group;
  adbPortWorldLocal: THREE.Vector3;
  powerInletWorldLocal: THREE.Vector3;
  monitorPowerWorldLocal: THREE.Vector3;
  avVideoPortWorldLocal: THREE.Vector3;
  powerLedMaterial: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Builds a convexly bowed front panel with soft rounded corners and genuine 3D
 * perimeter edge bevels so thin panel seams catch subtle lamp highlights and
 * warm AO shadows instead of harsh rectangular edges.
 * Material group 0 = front face + front bevel; group 1 = side return skirt.
 */
function createBeveledCurvedPanelGeometry(
  width: number,
  height: number,
  depth: number,
  uStart: number,
  uEnd: number,
  opts?: {
    segX?: number;
    segY?: number;
    bevelXY?: number;
    bevelZ?: number;
    cornerRadius?: number;
    topCrown?: number;
  }
): THREE.BufferGeometry {
  const segX = opts?.segX ?? 24;
  const segY = opts?.segY ?? 12;
  const bevelXY = opts?.bevelXY ?? 0.015;
  const bevelZ = opts?.bevelZ ?? 0.022;
  const cornerR = opts?.cornerRadius ?? 0.014;
  const topCrown = opts?.topCrown ?? 0;

  // Non-uniform parameter distribution clustering 3 fine bevel rings around outer 2%
  const makeAxisParams = (interiorSegs: number, bevelFrac: number): number[] => {
    const arr: number[] = [0, bevelFrac * 0.28, bevelFrac * 0.65, bevelFrac];
    for (let i = 1; i < interiorSegs; i++) {
      arr.push(bevelFrac + (i / interiorSegs) * (1 - 2 * bevelFrac));
    }
    arr.push(1 - bevelFrac, 1 - bevelFrac * 0.65, 1 - bevelFrac * 0.28, 1);
    return arr;
  };

  const uList = makeAxisParams(segX, Math.min(0.06, bevelXY / width));
  const vList = makeAxisParams(segY, Math.min(0.08, bevelXY / height));
  const nx = uList.length;
  const ny = vList.length;

  const hw = width / 2;
  const hh = height / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const frontIndices: number[] = [];
  const sideIndices: number[] = [];

  const gridIdx: number[][] = Array.from({ length: ny }, () => new Array(nx));

  for (let iy = 0; iy < ny; iy++) {
    const v = vList[iy];
    for (let ix = 0; ix < nx; ix++) {
      const u = uList[ix];
      let x = (u - 0.5) * width;
      let y = (v - 0.5) * height;

      // Subtle top crown on upper bay covers so edges read softly curved
      if (topCrown > 0) {
        const crownProfile = Math.sin(u * Math.PI) * topCrown;
        const topWeight = Math.max(0, (v - 0.5) * 2);
        y += crownProfile * topWeight;
      }

      // Clamp into rounded-rectangle silhouette for soft corners
      const innerX = hw - cornerR;
      const innerY = hh - cornerR;
      const absX = Math.abs(x);
      const absY = Math.abs(y);
      let dEdge = Math.min(hw - absX, hh - absY);
      if (absX > innerX && absY > innerY) {
        const dx = absX - innerX;
        const dy = absY - innerY;
        const dist = Math.hypot(dx, dy);
        if (dist > cornerR) {
          const scale = cornerR / dist;
          x = Math.sign(x) * (innerX + dx * scale);
          y = Math.sign(y) * (innerY + dy * scale);
          dEdge = 0;
        } else {
          dEdge = Math.min(dEdge, cornerR - dist);
        }
      }

      const globalU = uStart + u * (uEnd - uStart);
      const bow = computeFrontBowZ(globalU);

      // Smooth quarter-circle Z rollback along perimeter bevel
      let zRollback = 0;
      if (dEdge < bevelXY) {
        const t = 1 - Math.max(0, dEdge) / bevelXY;
        zRollback = bevelZ * (1 - Math.sqrt(Math.max(0, 1 - t * t)));
      }
      const z = depth / 2 + bow - zRollback;

      gridIdx[iy][ix] = positions.length / 3;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < ny - 1; iy++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = gridIdx[iy][ix];
      const b = gridIdx[iy][ix + 1];
      const c = gridIdx[iy + 1][ix + 1];
      const d = gridIdx[iy + 1][ix];
      frontIndices.push(a, b, c, a, c, d);
    }
  }

  // Perimeter return skirt extending back to -depth/2
  const perimPts: number[] = [];
  for (let ix = 0; ix < nx - 1; ix++) perimPts.push(gridIdx[0][ix]);
  for (let iy = 0; iy < ny - 1; iy++) perimPts.push(gridIdx[iy][nx - 1]);
  for (let ix = nx - 1; ix > 0; ix--) perimPts.push(gridIdx[ny - 1][ix]);
  for (let iy = ny - 1; iy > 0; iy--) perimPts.push(gridIdx[iy][0]);

  const backPts: number[] = [];
  const frontCopyPts: number[] = [];
  for (const pIdx of perimPts) {
    const px = positions[pIdx * 3];
    const py = positions[pIdx * 3 + 1];
    const pz = positions[pIdx * 3 + 2];
    const pu = uvs[pIdx * 2];
    const pv = uvs[pIdx * 2 + 1];
    frontCopyPts.push(positions.length / 3);
    positions.push(px, py, pz);
    uvs.push(pu, pv);
    backPts.push(positions.length / 3);
    positions.push(px, py, -depth / 2);
    uvs.push(pu, pv);
  }

  const pCount = perimPts.length;
  for (let i = 0; i < pCount; i++) {
    const j = (i + 1) % pCount;
    const a = backPts[i];
    const b = backPts[j];
    const c = frontCopyPts[j];
    const d = frontCopyPts[i];
    sideIndices.push(a, b, c, a, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([...frontIndices, ...sideIndices]);
  geo.addGroup(0, frontIndices.length, 0);
  geo.addGroup(frontIndices.length, sideIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

interface PocketBaySpec {
  width: number;
  height: number;
  depth: number;
  uStart: number;
  uEnd: number;
  cornerRadius?: number;
  topCrown?: number;
  bevelZ?: number;
  pocketLeftX: number;
  pocketRightX: number;
  pocketDepth: number;
  inwardTaperX: number;
  pocketTopY: (t: number) => number;
  pocketBotY: (t: number) => number;
  slotTopY: (t: number) => number;
  slotBotY: (t: number) => number;
}

/**
 * Builds a single seamless curved front drive bay bezel (CD-ROM or Floppy)
 * with rounded outer edge bevels and a continuous 3D sculpted pocket cutout
 * (no separate jamb seams or blocky overlaps).
 */
function createPocketBayGeometry(spec: PocketBaySpec): THREE.BufferGeometry {
  const {
    width,
    height,
    depth,
    uStart,
    uEnd,
    pocketLeftX,
    pocketRightX,
    pocketDepth,
    inwardTaperX,
    pocketTopY,
    pocketBotY,
    slotTopY,
    slotBotY,
  } = spec;
  const hw = width / 2;
  const hh = height / 2;
  const cornerR = spec.cornerRadius ?? 0.014;
  const topCrown = spec.topCrown ?? 0.003;
  const bevelZ = spec.bevelZ ?? 0.022;

  const nHoriz = 44;
  const nVert = 20;

  interface LoopSample {
    ox: number;
    oy: number;
    ix: number;
    iy: number;
    sx: number;
    sy: number;
  }
  const samples: LoopSample[] = [];

  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const roundOuterCorner = (x: number, y: number): [number, number] => {
    const innerX = hw - cornerR;
    const innerY = hh - cornerR;
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    if (ax > innerX && ay > innerY) {
      const dx = ax - innerX;
      const dy = ay - innerY;
      const dist = Math.hypot(dx, dy);
      if (dist > cornerR) {
        const s = cornerR / dist;
        return [Math.sign(x) * (innerX + dx * s), Math.sign(y) * (innerY + dy * s)];
      }
    }
    return [x, y];
  };

  // Side 0: Bottom (left -> right, t: 0..1)
  for (let i = 0; i < nHoriz; i++) {
    const t = i / nHoriz;
    const [ox, oy] = roundOuterCorner(lerp(-hw, hw, t), -hh);
    const ix = lerp(pocketLeftX, pocketRightX, t);
    const iy = pocketBotY(t);
    const sx = lerp(pocketLeftX + inwardTaperX, pocketRightX - inwardTaperX, t);
    const sy = slotBotY(t);
    samples.push({ ox, oy, ix, iy, sx, sy });
  }
  // Side 1: Right (bottom -> top, s: 0..1)
  for (let i = 0; i < nVert; i++) {
    const s = i / nVert;
    const [ox, oy] = roundOuterCorner(hw, lerp(-hh, hh, s));
    const ix = pocketRightX;
    const iy = lerp(pocketBotY(1), pocketTopY(1), s);
    const sx = pocketRightX - inwardTaperX;
    const sy = lerp(slotBotY(1), slotTopY(1), s);
    samples.push({ ox, oy, ix, iy, sx, sy });
  }
  // Side 2: Top (right -> left, t: 1..0)
  for (let i = 0; i < nHoriz; i++) {
    const t = 1 - i / nHoriz;
    const crown = Math.sin(t * Math.PI) * topCrown;
    const [ox, oy] = roundOuterCorner(lerp(-hw, hw, t), hh + crown);
    const ix = lerp(pocketLeftX, pocketRightX, t);
    const iy = pocketTopY(t);
    const sx = lerp(pocketLeftX + inwardTaperX, pocketRightX - inwardTaperX, t);
    const sy = slotTopY(t);
    samples.push({ ox, oy, ix, iy, sx, sy });
  }
  // Side 3: Left (top -> bottom, s: 1..0)
  for (let i = 0; i < nVert; i++) {
    const s = 1 - i / nVert;
    const [ox, oy] = roundOuterCorner(-hw, lerp(-hh, hh, s));
    const ix = pocketLeftX;
    const iy = lerp(pocketBotY(0), pocketTopY(0), s);
    const sx = pocketLeftX + inwardTaperX;
    const sy = lerp(slotBotY(0), slotTopY(0), s);
    samples.push({ ox, oy, ix, iy, sx, sy });
  }

  const N = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const bowAtX = (x: number) => {
    const localU = Math.max(0, Math.min(1, (x + hw) / width));
    return computeFrontBowZ(uStart + localU * (uEnd - uStart));
  };

  const pushRing = (pts: Array<{ x: number; y: number; z: number }>) => {
    const ringIdx: number[] = [];
    for (const p of pts) {
      ringIdx.push(positions.length / 3);
      positions.push(p.x, p.y, p.z);
      uvs.push((p.x + hw) / width, (p.y + hh) / height);
    }
    return ringIdx;
  };

  const connectRings = (rOuter: number[], rInner: number[]) => {
    for (let k = 0; k < N; k++) {
      const kNext = (k + 1) % N;
      const a = rOuter[k];
      const b = rOuter[kNext];
      const c = rInner[kNext];
      const d = rInner[k];
      indices.push(a, b, c, a, c, d);
    }
  };

  // Outer return skirt -> rounded outer bevel -> front face -> rounded pocket lip -> deep angled pocket walls
  const rBackEdge = pushRing(
    samples.map((p) => ({ x: p.ox, y: p.oy, z: -depth / 2 }))
  );
  const rOuterLip = pushRing(
    samples.map((p) => ({ x: p.ox, y: p.oy, z: depth / 2 + bowAtX(p.ox) - bevelZ }))
  );
  const rOuterBevelMid = pushRing(
    samples.map((p) => {
      const x = lerp(p.ox, p.ix, 0.015);
      const y = lerp(p.oy, p.iy, 0.015);
      return { x, y, z: depth / 2 + bowAtX(x) - bevelZ * 0.28 };
    })
  );
  const rOuterFaceStart = pushRing(
    samples.map((p) => {
      const x = lerp(p.ox, p.ix, 0.042);
      const y = lerp(p.oy, p.iy, 0.042);
      return { x, y, z: depth / 2 + bowAtX(x) };
    })
  );
  const rMidFace = pushRing(
    samples.map((p) => {
      const x = lerp(p.ox, p.ix, 0.52);
      const y = lerp(p.oy, p.iy, 0.52);
      return { x, y, z: depth / 2 + bowAtX(x) };
    })
  );
  const rLipOuter = pushRing(
    samples.map((p) => {
      const x = lerp(p.ox, p.ix, 0.94);
      const y = lerp(p.oy, p.iy, 0.94);
      return { x, y, z: depth / 2 + bowAtX(x) };
    })
  );
  const rLipCrest = pushRing(
    samples.map((p) => ({
      x: p.ix,
      y: p.iy,
      z: depth / 2 + bowAtX(p.ix) - 0.006,
    }))
  );
  // Coincident normal-split ring at pocket entrance so bevel walls read crisply
  const rPocketWallStart = pushRing(
    samples.map((p) => ({
      x: p.ix,
      y: p.iy,
      z: depth / 2 + bowAtX(p.ix) - 0.006,
    }))
  );
  const rPocketWallBack = pushRing(
    samples.map((p) => ({
      x: p.sx,
      y: p.sy,
      z: depth / 2 + bowAtX(p.sx) - pocketDepth,
    }))
  );

  connectRings(rBackEdge, rOuterLip);
  connectRings(rOuterLip, rOuterBevelMid);
  connectRings(rOuterBevelMid, rOuterFaceStart);
  connectRings(rOuterFaceStart, rMidFace);
  connectRings(rMidFace, rLipOuter);
  connectRings(rLipOuter, rLipCrest);
  connectRings(rPocketWallStart, rPocketWallBack);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the 1994 Power Macintosh 8100/80AV floppy drive bezel from scratch
 * using exact normalized fractions (origin top-left, x right [0..1], y down [0..1]):
 * - Shallow sculpted concave scoop spanning x = 0.155 .. 0.790
 * - Fine crisp upper edge at y ≈ 0.36 with a very slight concave downward curve
 * - Smooth sweeping lower S-curve: (0.155, 0.58) -> (0.46, 0.80) -> (0.79, 0.64)
 * - Both edges fade smoothly to zero depth at x = 0.155 and x = 0.790 (no hard corners)
 * - Recessed dark diskette slot (x = 0.205 .. 0.695, y = 0.405 .. 0.568) inside the scoop
 * Material group 0 = beige plastic face & scoop; group 1 = dark inner slot jambs.
 */
function createSculptedFloppyBayGeometry(
  width: number,
  height: number,
  depth: number,
  uStart: number,
  uEnd: number
): THREE.BufferGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const bevelXY = 0.015;
  const bevelZ = 0.02;
  const cornerR = 0.014;
  const topCrown = 0.0025;

  const scoopX0 = 0.155;
  const scoopX1 = 0.79;
  const slotX0 = 0.205;
  const slotX1 = 0.695;

  const smoothstep = (e0: number, e1: number, x: number) => {
    const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return k * k * (3 - 2 * k);
  };

  // Build ordered horizontal sample X coordinates (0..1) ensuring exact breakpoints
  const xSamples: number[] = [];
  const pushSpan = (a: number, b: number, steps: number, includeEnd = false) => {
    for (let i = 0; i < steps; i++) {
      xSamples.push(a + (b - a) * (i / steps));
    }
    if (includeEnd) xSamples.push(b);
  };
  const bFrac = Math.min(0.05, bevelXY / width);
  pushSpan(0, bFrac * 0.35, 1);
  pushSpan(bFrac * 0.35, bFrac, 2);
  pushSpan(bFrac, scoopX0, 12);
  pushSpan(scoopX0, slotX0, 10);
  pushSpan(slotX0, slotX1, 56);
  pushSpan(slotX1, scoopX1, 12);
  pushSpan(scoopX1, 1 - bFrac, 14);
  pushSpan(1 - bFrac, 1 - bFrac * 0.35, 2);
  pushSpan(1 - bFrac * 0.35, 1, 1, true);

  const nx = xSamples.length;
  const iSlotL = xSamples.findIndex((x) => Math.abs(x - slotX0) < 1e-6);
  const iSlotR = xSamples.findIndex((x) => Math.abs(x - slotX1) < 1e-6);

  // Analytic curve functions in top-down normalized Y [0..1]
  const evalCurves = (u: number) => {
    const s = Math.max(0, Math.min(1, (u - scoopX0) / (scoopX1 - scoopX0)));
    // Upper edge: fine line around y = 0.36 with very slight concave curve
    const yTop = 0.355 + 0.012 * Math.sin(s * Math.PI);
    // Lower edge: sweeping S-curve (0.155, 0.58) -> (0.46, 0.80) -> (0.79, 0.64)
    const peakS = (0.46 - scoopX0) / (scoopX1 - scoopX0); // 0.4803
    let yBot: number;
    if (s <= peakS) {
      const t = s / peakS;
      yBot = 0.58 + (0.80 - 0.58) * (0.5 - 0.5 * Math.cos(t * Math.PI));
    } else {
      const t = (s - peakS) / (1 - peakS);
      yBot = 0.80 + (0.64 - 0.80) * (0.5 - 0.5 * Math.cos(t * Math.PI));
    }
    const ySlotTop = 0.405 + 0.008 * Math.sin(s * Math.PI);
    const ySlotBot = 0.562;
    return { s, yTop, ySlotTop, ySlotBot, yBot };
  };

  // Row parameter layout per column (29 rows total):
  // 0..3: outer top bevel
  // 3..7: upper bezel to yTop
  // 7..9: crisp upper scoop step (yTop -> yTop+0.016 -> ySlotTop)
  // 9..13: slot band (ySlotTop -> ySlotBot)
  // 13..22: concave lower scoop dish (ySlotBot -> yBot)
  // 22..26: lower bezel to bottom bevel
  // 26..29: outer bottom bevel
  const rowSlotTop = 9;
  const rowSlotBot = 13;
  const ny = 29;

  const positions: number[] = [];
  const uvs: number[] = [];
  const frontIndices: number[] = [];
  const darkIndices: number[] = [];
  const gridIdx: number[][] = Array.from({ length: ny }, () => new Array(nx));

  const maxScoopDepth = 0.036;
  const bYFrac = Math.min(0.08, bevelXY / height);
  const sSlotL = (slotX0 - scoopX0) / (scoopX1 - scoopX0); // ~0.0787
  const sSlotR = (slotX1 - scoopX0) / (scoopX1 - scoopX0); // ~0.8504

  for (let ix = 0; ix < nx; ix++) {
    const u = xSamples[ix];
    const { s, yTop, ySlotTop, ySlotBot, yBot } = evalCurves(u);

    // Smooth feather fade-out across the exact wing spans [scoopX0..slotX0] and [slotX1..scoopX1]
    // so there is zero boxy step outside the slot and both curves taper cleanly to points.
    const inScoop = u > scoopX0 && u < scoopX1;
    const endFade = inScoop
      ? Math.pow(smoothstep(0.0, sSlotL, s), 0.78) * Math.pow(smoothstep(1.0, sSlotR, s), 0.78)
      : 0;

    // Build exact top-down Y coordinates for all 30 rows in this column
    const yCol: number[] = [];
    // 0..3 top bevel
    yCol.push(0, bYFrac * 0.28, bYFrac * 0.65, bYFrac);
    // 4..7 upper plain bezel -> yTop (row 7)
    for (let k = 1; k <= 4; k++) yCol.push(bYFrac + (yTop - bYFrac) * (k / 4));
    // 8..9 crisp fine upper crease -> ySlotTop (row 9)
    yCol.push(yTop + 0.015, ySlotTop);
    // 10..13 slot opening -> ySlotBot (row 13)
    for (let k = 1; k <= 4; k++) yCol.push(ySlotTop + (ySlotBot - ySlotTop) * (k / 4));
    // 14..22 smooth concave lower scoop dish -> yBot (row 22)
    for (let k = 1; k <= 9; k++) yCol.push(ySlotBot + (yBot - ySlotBot) * (k / 9));
    // 23..26 lower plain bezel -> 1 - bYFrac (row 26)
    for (let k = 1; k <= 4; k++) yCol.push(yBot + (1 - bYFrac - yBot) * (k / 4));
    // 27..29 bottom bevel
    yCol.push(1 - bYFrac * 0.65, 1 - bYFrac * 0.28, 1);

    for (let iy = 0; iy < yCol.length; iy++) {
      if (!gridIdx[iy]) gridIdx[iy] = new Array(nx);
      const yDown = yCol[iy];
      const vUp = 1 - yDown;

      let px = (u - 0.5) * width;
      let py = (vUp - 0.5) * height;

      if (topCrown > 0) {
        const topWeight = Math.max(0, (vUp - 0.5) * 2);
        py += Math.sin(u * Math.PI) * topCrown * topWeight;
      }

      // Clamp rounded outer corners & compute perimeter bevel Z rollback
      const innerX = hw - cornerR;
      const innerY = hh - cornerR;
      const absX = Math.abs(px);
      const absY = Math.abs(py);
      let dEdge = Math.min(hw - absX, hh - absY);
      if (absX > innerX && absY > innerY) {
        const dx = absX - innerX;
        const dy = absY - innerY;
        const dist = Math.hypot(dx, dy);
        if (dist > cornerR) {
          const sc = cornerR / dist;
          px = Math.sign(px) * (innerX + dx * sc);
          py = Math.sign(py) * (innerY + dy * sc);
          dEdge = 0;
        } else {
          dEdge = Math.min(dEdge, cornerR - dist);
        }
      }

      let outerBevelZ = 0;
      if (dEdge < bevelXY) {
        const bt = 1 - Math.max(0, dEdge) / bevelXY;
        outerBevelZ = bevelZ * (1 - Math.sqrt(Math.max(0, 1 - bt * bt)));
      }

      // Shallow molded scoop profile with fine upper crease & smooth lower S-curve dish
      let scoopDepth = 0;
      if (endFade > 0 && iy > 7 && iy < 22) {
        if (iy === 8) {
          scoopDepth = maxScoopDepth * 0.68; // fine crisp upper crease line
        } else if (iy >= 9 && iy <= 13) {
          scoopDepth = maxScoopDepth; // slot rim & wing midline depth
        } else if (iy > 13 && iy < 22) {
          const vScoop = (yDown - ySlotBot) / Math.max(1e-4, yBot - ySlotBot);
          // Smooth concave bowl rising cleanly up to a subtle crisp rim at yBot
          scoopDepth = maxScoopDepth * Math.pow(Math.cos(Math.min(1, vScoop) * Math.PI * 0.5), 0.72);
        }
        scoopDepth *= endFade;
      }

      const globalU = uStart + u * (uEnd - uStart);
      const pz = depth / 2 + computeFrontBowZ(globalU) - outerBevelZ - scoopDepth;

      gridIdx[iy][ix] = positions.length / 3;
      positions.push(px, py, pz);
      uvs.push(u, vUp);
    }
  }

  const totalRows = 30;
  for (let iy = 0; iy < totalRows - 1; iy++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      // Punch out the recessed rectangular diskette slot opening inside the scoop
      const inSlotX = ix >= iSlotL && ix < iSlotR;
      const inSlotY = iy >= rowSlotTop && iy < rowSlotBot;
      if (inSlotX && inSlotY) continue;

      const a = gridIdx[iy][ix];
      const b = gridIdx[iy + 1][ix];
      const c = gridIdx[iy + 1][ix + 1];
      const d = gridIdx[iy][ix + 1];
      frontIndices.push(a, b, c, a, c, d);
    }
  }

  // Outer perimeter return skirt extending back to -depth/2
  const perimPts: number[] = [];
  for (let ix = 0; ix < nx - 1; ix++) perimPts.push(gridIdx[totalRows - 1][ix]); // bottom L->R
  for (let iy = totalRows - 1; iy > 0; iy--) perimPts.push(gridIdx[iy][nx - 1]); // right B->T
  for (let ix = nx - 1; ix > 0; ix--) perimPts.push(gridIdx[0][ix]); // top R->L
  for (let iy = 0; iy < totalRows - 1; iy++) perimPts.push(gridIdx[iy][0]); // left T->B

  const frontCopyPts: number[] = [];
  const backPts: number[] = [];
  for (const pIdx of perimPts) {
    const px = positions[pIdx * 3];
    const py = positions[pIdx * 3 + 1];
    const pz = positions[pIdx * 3 + 2];
    const pu = uvs[pIdx * 2];
    const pv = uvs[pIdx * 2 + 1];
    frontCopyPts.push(positions.length / 3);
    positions.push(px, py, pz);
    uvs.push(pu, pv);
    backPts.push(positions.length / 3);
    positions.push(px, py, -depth / 2);
    uvs.push(pu, pv);
  }
  const pCount = perimPts.length;
  for (let i = 0; i < pCount; i++) {
    const j = (i + 1) % pCount;
    const a = backPts[i];
    const b = backPts[j];
    const c = frontCopyPts[j];
    const d = frontCopyPts[i];
    frontIndices.push(a, b, c, a, c, d);
  }

  // Dark inner slot jamb tunnel walls (extruded -0.075 deep into darkCavityMat group 1)
  const slotDepth = 0.075;
  const extrudeSlotStrip = (srcIndices: number[], reverse: boolean) => {
    const fIdx: number[] = [];
    const bIdx: number[] = [];
    for (const s of srcIndices) {
      const px = positions[s * 3];
      const py = positions[s * 3 + 1];
      const pz = positions[s * 3 + 2];
      fIdx.push(positions.length / 3);
      positions.push(px, py, pz);
      uvs.push(0.5, 0.5);
      bIdx.push(positions.length / 3);
      positions.push(px, py, pz - slotDepth);
      uvs.push(0.5, 0.5);
    }
    for (let k = 0; k < srcIndices.length - 1; k++) {
      const f0 = fIdx[k];
      const f1 = fIdx[k + 1];
      const b0 = bIdx[k];
      const b1 = bIdx[k + 1];
      if (!reverse) {
        darkIndices.push(f0, f1, b1, f0, b1, b0);
      } else {
        darkIndices.push(f0, b1, f1, f0, b0, b1);
      }
    }
  };

  const topEdgeSrc: number[] = [];
  const botEdgeSrc: number[] = [];
  for (let ix = iSlotL; ix <= iSlotR; ix++) {
    topEdgeSrc.push(gridIdx[rowSlotTop][ix]);
    botEdgeSrc.push(gridIdx[rowSlotBot][ix]);
  }
  const leftEdgeSrc: number[] = [];
  const rightEdgeSrc: number[] = [];
  for (let iy = rowSlotTop; iy <= rowSlotBot; iy++) {
    leftEdgeSrc.push(gridIdx[iy][iSlotL]);
    rightEdgeSrc.push(gridIdx[iy][iSlotR]);
  }

  extrudeSlotStrip(topEdgeSrc, true); // top wall faces -Y
  extrudeSlotStrip(botEdgeSrc, false); // bottom wall faces +Y
  extrudeSlotStrip(leftEdgeSrc, false); // left wall faces +X
  extrudeSlotStrip(rightEdgeSrc, true); // right wall faces -X

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex([...frontIndices, ...darkIndices]);
  geo.addGroup(0, frontIndices.length, 0);
  geo.addGroup(frontIndices.length, darkIndices.length, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one sculpted side wall (sideSign = -1 for left, +1 for right) with:
 * - TWO integrated rounded leg bulges (part of the mesh, not separate blobs)
 * - Wavy lower contour dipping at the two legs and rising between them
 * - 6 horizontal rows x 30 columns of REAL 3D perforated ventilation slots
 *   with bevelled inner tunnel walls revealing the dark interior cavity behind them.
 */
function createSculptedSideWallGeometry(sideSign: -1 | 1): THREE.BufferGeometry {
  const { width, height, depth, ventRows, ventBottomY, ventRowPitch, ventSlotHeight } = TOWER_DIMS;
  const halfW = width / 2;
  const halfD = depth / 2;

  // Build ordered Z breakpoints across [-halfD .. +halfD]
  const zBreaks: number[] = [-halfD + 0.04, -1.86, -1.72];
  const ventCols = 30;
  const ventZMin = -1.56;
  const ventZMax = 1.56;
  const colPitch = (ventZMax - ventZMin) / ventCols;
  const slotWidth = colPitch * 0.64;

  const slotColMask: boolean[] = [];
  // Left margins (not vent slots)
  slotColMask.push(false, false);
  for (let c = 0; c < ventCols; c++) {
    const cStart = ventZMin + c * colPitch;
    const gap = (colPitch - slotWidth) * 0.5;
    zBreaks.push(cStart);
    slotColMask.push(false);
    zBreaks.push(cStart + gap);
    slotColMask.push(true);
    zBreaks.push(cStart + gap + slotWidth);
    slotColMask.push(false);
  }
  zBreaks.push(ventZMax);
  slotColMask.push(false);
  zBreaks.push(1.72, 1.86, halfD - 0.04);
  slotColMask.push(false, false);

  // Build ordered Y breakpoints across [bottomWave .. height - 0.08]
  const yBreaks: number[] = [0]; // index 0 will follow wavy lower edge
  const slotRowMask: boolean[] = [false];
  for (let r = 0; r < ventRows; r++) {
    const y0 = ventBottomY + r * ventRowPitch;
    yBreaks.push(y0);
    slotRowMask.push(true);
    yBreaks.push(y0 + ventSlotHeight);
    slotRowMask.push(false);
  }
  // Upper sculpted dome transition rows for smooth bulge curvature
  yBreaks.push(0.96, 1.12, 1.28, 1.44, 1.62, 2.2, 2.85, height - 0.08);
  slotRowMask.push(false, false, false, false, false, false, false);

  // Wavy lower edge height as a function of Z (dips low at front & rear leg bulges)
  const lowerEdgeY = (z: number) => {
    const bulgeLift = computeSideBulgeOffset(0.3, z) / TOWER_DIMS.bulgeProtrusionX;
    return 0.175 - bulgeLift * 0.085;
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushVert = (x: number, y: number, z: number, u: number, v: number) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };

  const pushQuad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (!flip) {
      indices.push(a, b, c, a, c, d);
    } else {
      indices.push(a, c, b, a, d, c);
    }
  };

  const nz = zBreaks.length;
  const ny = yBreaks.length;
  const gridIdx: number[][] = Array.from({ length: ny }, () => new Array(nz));

  for (let iy = 0; iy < ny; iy++) {
    for (let iz = 0; iz < nz; iz++) {
      const z = zBreaks[iz];
      const y = iy === 0 ? lowerEdgeY(z) : yBreaks[iy];
      const bulge = computeSideBulgeOffset(y, z);
      const x = sideSign * (halfW + bulge);
      const u = (z + halfD) / depth;
      const v = y / height;
      gridIdx[iy][iz] = pushVert(x, y, z, u, v);
    }
  }

  const wallThick = 0.048;
  const flipOuter = sideSign === 1;

  for (let iy = 0; iy < ny - 1; iy++) {
    const isSlotRow = slotRowMask[iy];
    for (let iz = 0; iz < nz - 1; iz++) {
      const isSlotCol = slotColMask[iz];
      const a = gridIdx[iy][iz];
      const b = gridIdx[iy][iz + 1];
      const c = gridIdx[iy + 1][iz + 1];
      const d = gridIdx[iy + 1][iz];

      if (isSlotRow && isSlotCol) {
        // Real 3D perforated vent slot tunnel (4 inner bevel walls)
        const z0 = zBreaks[iz];
        const z1 = zBreaks[iz + 1];
        const y0 = yBreaks[iy];
        const y1 = yBreaks[iy + 1];

        const xA = positions[a * 3] - sideSign * wallThick;
        const xB = positions[b * 3] - sideSign * wallThick;
        const xC = positions[c * 3] - sideSign * wallThick;
        const xD = positions[d * 3] - sideSign * wallThick;

        const ia = pushVert(xA, y0, z0, 0.5, 0.5);
        const ib = pushVert(xB, y0, z1, 0.5, 0.5);
        const ic = pushVert(xC, y1, z1, 0.5, 0.5);
        const id = pushVert(xD, y1, z0, 0.5, 0.5);

        // Tunnel walls facing inward into the hole
        pushQuad(a, b, ib, ia, flipOuter); // bottom sill
        pushQuad(d, id, ic, c, flipOuter); // top sill
        pushQuad(a, ia, id, d, flipOuter); // rear jamb
        pushQuad(b, c, ic, ib, flipOuter); // front jamb
      } else {
        pushQuad(a, b, c, d, flipOuter);
      }
    }
  }

  // Bottom thickness return lip along the wavy lower edge
  for (let iz = 0; iz < nz - 1; iz++) {
    const a = gridIdx[0][iz];
    const b = gridIdx[0][iz + 1];
    const yA = positions[a * 3 + 1];
    const yB = positions[b * 3 + 1];
    const xA = positions[a * 3] - sideSign * 0.08;
    const xB = positions[b * 3] - sideSign * 0.08;
    const ia = pushVert(xA, yA, zBreaks[iz], 0.1, 0.02);
    const ib = pushVert(xB, yB, zBreaks[iz + 1], 0.1, 0.02);
    pushQuad(a, ia, ib, b, flipOuter);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a recessed circular mini-DIN / audio port on the rear I/O column.
 */
function createRoundRearPort(
  outerRadius: number,
  pinCount: number,
  metalMat: THREE.Material,
  darkMat: THREE.Material,
  plasticMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(outerRadius + 0.015, outerRadius + 0.015, 0.022, 20),
    plasticMat
  );
  bezel.rotation.x = Math.PI / 2;
  g.add(bezel);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(outerRadius, outerRadius, 0.028, 20),
    metalMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -0.005;
  g.add(collar);

  const cavity = new THREE.Mesh(
    new THREE.CylinderGeometry(outerRadius * 0.78, outerRadius * 0.78, 0.032, 18),
    darkMat
  );
  cavity.rotation.x = Math.PI / 2;
  cavity.position.z = -0.007;
  g.add(cavity);

  if (pinCount > 1) {
    for (let i = 0; i < pinCount; i++) {
      const ang = (i / pinCount) * Math.PI * 2;
      const r = outerRadius * 0.42;
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0055, 0.0055, 0.034, 6),
        metalMat
      );
      pin.rotation.x = Math.PI / 2;
      pin.position.set(Math.cos(ang) * r, Math.sin(ang) * r, -0.007);
      g.add(pin);
    }
  }
  return g;
}

/**
 * Helper to create a D-sub connector (DB-25 SCSI, DB-15 Video, or AV card DB-15).
 */
function createDSubConnector(
  length: number,
  width: number,
  vertical: boolean,
  pinRows: number,
  pinsPerRow: number,
  shellMat: THREE.Material,
  darkMat: THREE.Material,
  pinMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  const plate = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, length + 0.09, 0.02), shellMat);
  g.add(plate);

  const shroud = new THREE.Mesh(new THREE.BoxGeometry(width, length, 0.038), shellMat);
  shroud.position.z = -0.012;
  g.add(shroud);

  const inner = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.74, length * 0.86, 0.042),
    darkMat
  );
  inner.position.z = -0.014;
  g.add(inner);

  // Hex standoff posts at ends
  for (const s of [-1, 1]) {
    const nut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.045, 6),
      shellMat
    );
    nut.rotation.x = Math.PI / 2;
    nut.position.set(0, s * (length * 0.5 + 0.025), -0.015);
    g.add(nut);
  }

  // Pin holes / pins
  const totalSpanY = length * 0.72;
  const totalSpanX = width * 0.44;
  for (let r = 0; r < pinRows; r++) {
    const rx = pinRows === 1 ? 0 : ((r / (pinRows - 1)) - 0.5) * totalSpanX;
    for (let p = 0; p < pinsPerRow; p++) {
      const py = ((p / Math.max(1, pinsPerRow - 1)) - 0.5) * totalSpanY;
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.045, 6), pinMat);
      dot.rotation.x = Math.PI / 2;
      dot.position.set(rx, py, -0.015);
      g.add(dot);
    }
  }

  if (!vertical) {
    g.rotation.z = Math.PI / 2;
  }
  return g;
}

/**
 * Builds the complete hyper-realistic 1:1 1994 Apple Power Macintosh 8100/80AV tower.
 * Origin at bottom-center (y = 0 sits flush on desk).
 */
export function buildPowerMac8100(maxAnisotropy: number): PowerMacBuildResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackTex = <T extends { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }>(
    set: T
  ) => {
    disposables.push(set.map, set.roughnessMap, set.bumpMap);
    return set;
  };
  const trackMat = <T extends THREE.Material>(m: T) => {
    disposables.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T) => {
    disposables.push(g);
    return g;
  };

  // --- Procedural PBR Materials ---
  const chassisMaps = trackTex(
    createPlatinumPlasticMaps(maxAnisotropy, {
      seed: 101,
      topYellowing: 0.34,
      edgeGrime: 0.42,
      smudges: [
        { x: 0.5, y: 0.2, r: 0.18, strength: 0.2 },
        { x: 0.25, y: 0.85, r: 0.16, strength: 0.24 },
      ],
    })
  );
  const chassisMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: chassisMaps.map,
      roughnessMap: chassisMaps.roughnessMap,
      bumpMap: chassisMaps.bumpMap,
      bumpScale: 0.006,
      roughness: 0.52,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.42,
      sheen: 0.22,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xefe6d5),
    })
  );

  const bezelMaps = trackTex(
    createPlatinumPlasticMaps(maxAnisotropy, {
      seed: 204,
      topYellowing: 0.22,
      edgeGrime: 0.48,
      smudges: [
        { x: 0.82, y: 0.78, r: 0.18, strength: 0.45 },
        { x: 0.5, y: 0.55, r: 0.22, strength: 0.3 },
      ],
    })
  );
  const bezelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: bezelMaps.map,
      roughnessMap: bezelMaps.roughnessMap,
      bumpMap: bezelMaps.bumpMap,
      bumpScale: 0.005,
      roughness: 0.48,
      metalness: 0.02,
      clearcoat: 0.18,
      clearcoatRoughness: 0.38,
      sheen: 0.2,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xf2ead9),
    })
  );

  const frontDoorMaps = trackTex(createFrontDoorMaps(maxAnisotropy));
  const frontDoorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: frontDoorMaps.map,
      roughnessMap: frontDoorMaps.roughnessMap,
      bumpMap: frontDoorMaps.bumpMap,
      bumpScale: 0.0045,
      roughness: 0.46,
      metalness: 0.02,
      clearcoat: 0.22,
      clearcoatRoughness: 0.35,
      sheen: 0.22,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xf4ede0),
    })
  );

  const trimMaps = trackTex(
    createPlatinumPlasticMaps(maxAnisotropy, {
      seed: 318,
      topYellowing: 0.26,
      edgeGrime: 0.4,
      smudges: [{ x: 0.5, y: 0.88, r: 0.35, strength: 0.48 }],
    })
  );
  const trimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: trimMaps.map,
      roughnessMap: trimMaps.roughnessMap,
      bumpMap: trimMaps.bumpMap,
      bumpScale: 0.005,
      roughness: 0.48,
      clearcoat: 0.16,
      clearcoatRoughness: 0.4,
    })
  );

  const darkCavityMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x131210,
      roughness: 0.88,
      metalness: 0.08,
    })
  );

  const slotInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x080807,
      roughness: 0.98,
      metalness: 0.0,
    })
  );

  const rubberFootMaps = trackTex(
    createPlatinumPlasticMaps(maxAnisotropy, {
      seed: 441,
      baseHex: [176, 169, 152],
      topYellowing: 0.15,
      edgeGrime: 0.5,
    })
  );
  const rubberFootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rubberFootMaps.map,
      roughnessMap: rubberFootMaps.roughnessMap,
      bumpMap: rubberFootMaps.bumpMap,
      bumpScale: 0.008,
      roughness: 0.82,
      metalness: 0.0,
    })
  );

  const metalMaps = trackTex(createBrushedMetalMaps(maxAnisotropy, [164, 166, 162], 512));
  const metalShellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      bumpMap: metalMaps.bumpMap,
      bumpScale: 0.004,
      roughness: 0.36,
      metalness: 0.78,
    })
  );

  const darkMetalMaps = trackTex(createBrushedMetalMaps(maxAnisotropy, [86, 88, 92], 619));
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: darkMetalMaps.map,
      roughnessMap: darkMetalMaps.roughnessMap,
      bumpMap: darkMetalMaps.bumpMap,
      bumpScale: 0.003,
      roughness: 0.42,
      metalness: 0.72,
    })
  );

  const goldPinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a863,
      roughness: 0.28,
      metalness: 0.88,
    })
  );

  const group = new THREE.Group();
  group.name = 'PowerMacintosh8100_80AV';

  const { width: W, height: H, depth: D, frontLeftRatio } = TOWER_DIMS;
  const halfW = W / 2;
  const halfD = D / 2;

  // ============================================================================
  // 1. INNER CHASSIS CORE + DARK VENT CAVITY + BASE PLINTH + 4 ROUNDED FEET
  // ============================================================================
  const innerCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W - 0.14, H - 0.24, D - 0.14)),
    darkCavityMat
  );
  innerCore.position.set(0, H / 2 + 0.04, 0);
  innerCore.castShadow = true;
  innerCore.receiveShadow = true;
  group.add(innerCore);

  // Lower recessed base plinth / chassis pan visible beneath the wavy side skirt
  const basePan = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W - 0.12, 0.1, D - 0.12)),
    rubberFootMat
  );
  basePan.position.set(0, 0.11, 0);
  basePan.castShadow = true;
  basePan.receiveShadow = true;
  group.add(basePan);

  // 4 rounded sculpted foot pads directly beneath the 4 leg bulges
  const footGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.255, 0.095, 24));
  for (const sx of [-1, 1]) {
    for (const sz of [TOWER_DIMS.bulgeFrontZ, TOWER_DIMS.bulgeRearZ]) {
      const foot = new THREE.Mesh(footGeo, rubberFootMat);
      foot.scale.set(0.85, 1, 1.25);
      foot.position.set(sx * (halfW - 0.1), 0.0475, sz);
      foot.castShadow = true;
      foot.receiveShadow = true;
      group.add(foot);
    }
  }

  // ============================================================================
  // 2. SCULPTED LEFT & RIGHT SIDE WALLS (INTEGRATED BULGES + 3D SLOTTED VENTS)
  // ============================================================================
  for (const side of [-1, 1] as const) {
    const sideGeo = trackGeo(createSculptedSideWallGeometry(side));
    const sideMesh = new THREE.Mesh(sideGeo, chassisMat);
    sideMesh.castShadow = true;
    sideMesh.receiveShadow = true;
    group.add(sideMesh);
  }

  // Side corner vertical edge trim strips (flush rear/front corner chamfers)
  const cornerPillarGeo = trackGeo(new THREE.BoxGeometry(0.032, H - 0.21, 0.055));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pillar = new THREE.Mesh(cornerPillarGeo, chassisMat);
      pillar.position.set(sx * (halfW - 0.02), H / 2 + 0.025, sz * (halfD - 0.045));
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);
    }
  }

  // ============================================================================
  // 3. TOP SHELL PANEL WITH SEAM + ROUND REAR VENT PATTERN
  // ============================================================================
  const topShell = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W - 0.02, 0.1, D - 0.04)),
    chassisMat
  );
  topShell.position.set(0, H - 0.05, 0);
  topShell.castShadow = true;
  topShell.receiveShadow = true;
  group.add(topShell);

  // Subtle top bevel trim rails along left & right top edges
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.05, 0.04, D - 0.02)),
      chassisMat
    );
    rail.position.set(sx * (halfW - 0.025), H - 0.045, 0);
    rail.rotation.z = sx * -0.18;
    group.add(rail);
  }

  // Oval/circular array of small round vent holes near back-center of top panel
  const ventPositions: Array<[number, number]> = [];
  for (let row = -5; row <= 5; row++) {
    const zPos = -1.25 + row * 0.088;
    const rowNorm = row / 5.4;
    const maxCols = Math.round(6 * Math.sqrt(Math.max(0, 1 - rowNorm * rowNorm)));
    for (let col = -maxCols; col <= maxCols; col++) {
      const stagger = (row & 1) !== 0 ? 0.04 : 0;
      const xPos = col * 0.082 + stagger;
      if (Math.abs(xPos) < 0.56) {
        ventPositions.push([xPos, zPos]);
      }
    }
  }
  const topHoleGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10));
  const topVentInst = new THREE.InstancedMesh(topHoleGeo, darkCavityMat, ventPositions.length);
  const _dummy = new THREE.Object3D();
  ventPositions.forEach(([vx, vz], idx) => {
    _dummy.position.set(vx, H - 0.008, vz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    topVentInst.setMatrixAt(idx, _dummy.matrix);
  });
  topVentInst.instanceMatrix.needsUpdate = true;
  topVentInst.computeBoundingSphere();
  group.add(topVentInst);

  // ============================================================================
  // 4. FRONT FACE: 4 CURVED STACKED PANELS + RIGHT VERTICAL TRIM STRIP
  //    Thin 0.012 (~1.2mm) shadowed seams with warm grey-brown AO backing
  // ============================================================================
  const frontZ = halfD;
  const seamGap = 0.012;
  const leftW = 1.601;
  const leftCenterX = -halfW + 0.008 + leftW / 2; // -0.1715 (right edge +0.629)
  const rightW = 0.331;
  const rightCenterX = halfW - 0.008 - rightW / 2; // +0.8065 (left edge +0.641, gap = 0.012)

  // Soft warm grey-brown backing behind thin seams (kept deep enough not to peek inside drive slots)
  const frontBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W - 0.045, H - 0.14, 0.04)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x4d473d,
        roughness: 0.9,
        metalness: 0.02,
      })
    )
  );
  frontBacking.position.set(0, H / 2 + 0.02, frontZ - 0.046);
  group.add(frontBacking);

  // --- 4A. CD-ROM Drive Bay (y: 2.955..3.515, h=0.560) ---
  const cdH = 0.56;
  const cdBotY = 2.955;
  const cdGroup = new THREE.Group();
  cdGroup.position.set(leftCenterX, cdBotY + cdH / 2, frontZ - 0.012);

  const cdBezelGeo = trackGeo(
    createPocketBayGeometry({
      width: leftW,
      height: cdH,
      depth: 0.06,
      uStart: 0,
      uEnd: 1,
      topCrown: 0.004,
      cornerRadius: 0.014,
      bevelZ: 0.02,
      pocketLeftX: -leftW * 0.425,
      pocketRightX: leftW * 0.425,
      pocketDepth: 0.068,
      inwardTaperX: 0.026,
      // Soft slightly arched top rim & subtle shallow downward finger scoop below tray
      pocketTopY: (t) => 0.170 + Math.sin(t * Math.PI) * 0.007,
      pocketBotY: (t) => -0.036 - Math.sin(t * Math.PI) * 0.022,
      slotTopY: () => 0.152,
      slotBotY: () => -0.022,
    })
  );
  const cdBezelMesh = new THREE.Mesh(cdBezelGeo, bezelMat);
  cdBezelMesh.castShadow = true;
  cdBezelMesh.receiveShadow = true;
  cdGroup.add(cdBezelMesh);

  // Dark recess backing behind the CD tray opening
  const cdPocketBack = new THREE.Mesh(
    trackGeo(
      createBeveledCurvedPanelGeometry(leftW * 0.82, 0.21, 0.02, 0.09, 0.91, {
        segX: 16,
        segY: 4,
        bevelXY: 0.004,
        bevelZ: 0.003,
      })
    ),
    darkCavityMat
  );
  cdPocketBack.position.set(0, 0.065, -0.032);
  cdGroup.add(cdPocketBack);

  // Curved CD-ROM Tray Door recessed cleanly inside the 3D pocket
  const cdTray = new THREE.Mesh(
    trackGeo(
      createBeveledCurvedPanelGeometry(leftW * 0.785, 0.16, 0.026, 0.105, 0.895, {
        segX: 20,
        segY: 6,
        bevelXY: 0.01,
        bevelZ: 0.01,
        cornerRadius: 0.008,
      })
    ),
    bezelMat
  );
  cdTray.position.set(0, 0.065, -0.006);
  cdTray.castShadow = true;
  cdTray.receiveShadow = true;
  cdGroup.add(cdTray);

  // Tiny activity LED on right of CD-ROM lower bezel
  const cdLedU = 0.74;
  const cdLedZ = 0.03 + computeFrontBowZ(cdLedU);
  const cdLed = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2a3326, roughness: 0.42 }))
  );
  cdLed.rotation.x = Math.PI / 2;
  cdLed.position.set((cdLedU - 0.5) * leftW, -0.155, cdLedZ);
  cdGroup.add(cdLed);

  // Small pill-shaped Eject Button on right
  const ejectU = 0.825;
  const ejectZ = 0.03 + computeFrontBowZ(ejectU) + 0.004;
  const ejectBtn = new THREE.Mesh(
    trackGeo(
      createBeveledCurvedPanelGeometry(0.084, 0.032, 0.02, ejectU - 0.026, ejectU + 0.026, {
        segX: 6,
        segY: 4,
        bevelXY: 0.008,
        bevelZ: 0.008,
        cornerRadius: 0.012,
      })
    ),
    bezelMat
  );
  ejectBtn.position.set((ejectU - 0.5) * leftW, -0.155, ejectZ - 0.004);
  cdGroup.add(ejectBtn);

  // Tiny dark-grey screen-printed eject symbol (triangle + underline) right of eject button
  const iconU = 0.895;
  const iconZ = 0.03 + computeFrontBowZ(iconU) + 0.001;
  const iconMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x454139, roughness: 0.7 }));
  const iconTri = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.003, 3)),
    iconMat
  );
  iconTri.rotation.x = Math.PI / 2;
  iconTri.position.set((iconU - 0.5) * leftW, -0.148, iconZ);
  cdGroup.add(iconTri);
  const iconBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.004, 0.003)), iconMat);
  iconBar.position.set((iconU - 0.5) * leftW, -0.164, iconZ);
  cdGroup.add(iconBar);
  group.add(cdGroup);

  // --- 4B. Floppy Drive Bay (y: 2.483..2.943, h=0.460 -> W/H = 3.48) — rebuilt from scratch ---
  const flH = 0.46;
  const flBotY = cdBotY - seamGap - flH; // 2.483
  const floppyGroup = new THREE.Group();
  floppyGroup.position.set(leftCenterX, flBotY + flH / 2, frontZ - 0.012);

  const floppyMesh = new THREE.Mesh(
    trackGeo(createSculptedFloppyBayGeometry(leftW, flH, 0.06, 0, 1)),
    [bezelMat, slotInteriorMat]
  );
  floppyMesh.castShadow = true;
  floppyMesh.receiveShadow = true;
  floppyGroup.add(floppyMesh);

  // Deep dark cavity & recessed shutter plate behind the slot opening (x=0.205..0.695)
  const floppyPocketBack = new THREE.Mesh(
    trackGeo(
      createBeveledCurvedPanelGeometry(leftW * 0.56, flH * 0.28, 0.018, 0.17, 0.73, {
        segX: 14,
        segY: 4,
        bevelXY: 0.003,
        bevelZ: 0.002,
      })
    ),
    slotInteriorMat
  );
  floppyPocketBack.position.set((0.45 - 0.5) * leftW, (0.5 - 0.485) * flH, -0.055);
  floppyGroup.add(floppyPocketBack);

  const floppyShutter = new THREE.Mesh(
    trackGeo(
      createBeveledCurvedPanelGeometry(leftW * 0.46, flH * 0.05, 0.008, 0.22, 0.68, {
        segX: 12,
        segY: 2,
        bevelXY: 0.002,
        bevelZ: 0.002,
      })
    ),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e1d1b,
        roughness: 0.55,
        metalness: 0.45,
      })
    )
  );
  floppyShutter.position.set((0.45 - 0.5) * leftW, (0.5 - 0.505) * flH, -0.042);
  floppyGroup.add(floppyShutter);

  // Small round dark LED pinhole right beneath the rising right S-curve slope (x=0.580, y=0.785)
  const flLedU = 0.58;
  const flLedZ = 0.03 + computeFrontBowZ(flLedU) - 0.004;
  const floppyLed = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 12)),
    slotInteriorMat
  );
  floppyLed.rotation.x = Math.PI / 2;
  floppyLed.position.set((flLedU - 0.5) * leftW, (0.5 - 0.785) * flH, flLedZ);
  floppyGroup.add(floppyLed);
  group.add(floppyGroup);

  // --- 4C. Blank Bay Cover (y: 2.051..2.471, h=0.420) ---
  const blankH = 0.42;
  const blankBotY = flBotY - seamGap - blankH; // 2.051
  const blankBay = new THREE.Mesh(
    trackGeo(
      createBeveledCurvedPanelGeometry(leftW, blankH, 0.06, 0, 1, {
        segX: 24,
        segY: 10,
        bevelXY: 0.015,
        bevelZ: 0.02,
        cornerRadius: 0.014,
        topCrown: 0.002,
      })
    ),
    bezelMat
  );
  blankBay.position.set(leftCenterX, blankBotY + blankH / 2, frontZ - 0.012);
  blankBay.castShadow = true;
  blankBay.receiveShadow = true;
  group.add(blankBay);

  // --- 4D. Lower Curved Front Door (y: 0.135..2.039, h=1.904) ---
  const doorBotY = 0.135;
  const doorH = blankBotY - seamGap - doorBotY; // 1.904
  const lowerDoorGeo = trackGeo(
    createBeveledCurvedPanelGeometry(leftW, doorH, 0.06, 0, 1, {
      segX: 28,
      segY: 18,
      bevelXY: 0.015,
      bevelZ: 0.02,
      cornerRadius: 0.014,
    })
  );
  // Group 0 = front face + bevels (frontDoorMat with badges), Group 1 = return skirt (bezelMat)
  const lowerDoor = new THREE.Mesh(lowerDoorGeo, [frontDoorMat, bezelMat]);
  lowerDoor.position.set(leftCenterX, doorBotY + doorH / 2, frontZ - 0.012);
  lowerDoor.castShadow = true;
  lowerDoor.receiveShadow = true;
  group.add(lowerDoor);

  // --- 4E. Right Vertical Trim Strip (Power LED at top, 2 recessed round buttons at bottom) ---
  const rightStripH = cdBotY + cdH - doorBotY; // 3.380
  const rightStrip = new THREE.Mesh(
    trackGeo(
      createBeveledCurvedPanelGeometry(rightW, rightStripH, 0.06, 0.835, 0.995, {
        segX: 10,
        segY: 24,
        bevelXY: 0.014,
        bevelZ: 0.018,
        cornerRadius: 0.012,
      })
    ),
    trimMat
  );
  rightStrip.position.set(rightCenterX, doorBotY + rightStripH / 2, frontZ - 0.012);
  rightStrip.castShadow = true;
  rightStrip.receiveShadow = true;
  group.add(rightStrip);

  const rightStripSurfaceZ = frontZ - 0.012 + 0.03 + computeFrontBowZ(0.915);

  // Top Green Power LED (pinhole surround + glowing green LED aligned with Floppy bay center)
  const powerLedBezel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.012, 14)),
    darkCavityMat
  );
  powerLedBezel.rotation.x = Math.PI / 2;
  powerLedBezel.position.set(rightCenterX, 2.71, rightStripSurfaceZ - 0.002);
  group.add(powerLedBezel);

  const powerLedMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3cff70,
      emissive: 0x35ff65,
      emissiveIntensity: 2.2,
      roughness: 0.25,
    })
  );
  const powerLed = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.016, 12, 12)),
    powerLedMaterial
  );
  powerLed.position.set(rightCenterX, 2.71, rightStripSurfaceZ + 0.001);
  group.add(powerLed);

  // Two small round recessed buttons at bottom of vertical strip (Interrupt & Reset)
  for (const btnY of [0.56, 0.34]) {
    const outerRing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 18)),
      darkCavityMat
    );
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.set(rightCenterX, btnY, rightStripSurfaceZ - 0.002);
    group.add(outerRing);

    const innerBtn = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.018, 16)),
      trimMat
    );
    innerBtn.rotation.x = Math.PI / 2;
    innerBtn.position.set(rightCenterX, btnY, rightStripSurfaceZ + 0.001);
    group.add(innerBtn);
  }

  // ============================================================================
  // 5. REAR PANEL (EXACT 1:1 MATCH TO IMAGES 5 & 6 — VIEWED FROM -Z FACING +Z)
  // Note: Viewed from -Z looking toward +Z, screen-LEFT is +X and screen-RIGHT is -X!
  // ============================================================================
  const rearGroup = new THREE.Group();
  const rearZ = -halfD + 0.03;
  rearGroup.position.set(0, 0, rearZ);
  group.add(rearGroup);

  const slotCoverMaps = trackTex(createBrushedMetalMaps(maxAnisotropy, [196, 191, 180], 544));
  const slotCoverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: slotCoverMaps.map,
      roughnessMap: slotCoverMaps.roughnessMap,
      bumpMap: slotCoverMaps.bumpMap,
      bumpScale: 0.003,
      roughness: 0.44,
      metalness: 0.55,
    })
  );

  // Recessed rear plate built in 4 sections around the open Fan Exhaust Bay
  // Top rear plate (above fan bay: y 2.42 .. 3.50)
  const rearTopPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W - 0.14, 1.08, 0.04)),
    chassisMat
  );
  rearTopPlate.position.set(0, 2.96, 0.01);
  rearTopPlate.receiveShadow = true;
  rearGroup.add(rearTopPlate);

  // Left I/O column backplate (x: +0.44 .. +0.91, y: 0.14 .. 2.42) -> screen-LEFT
  const rearIoPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.47, 2.28, 0.04)),
    chassisMat
  );
  rearIoPlate.position.set(0.675, 1.28, 0.01);
  rearIoPlate.receiveShadow = true;
  rearGroup.add(rearIoPlate);

  // Thin strip to the right of fan bay (x: -0.91 .. -0.82, y: 1.44 .. 2.42)
  const rearRightMargin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.11, 1.0, 0.04)),
    chassisMat
  );
  rearRightMargin.position.set(-0.855, 1.93, 0.01);
  rearGroup.add(rearRightMargin);

  // Lower rear plate (expansion slots + barcode area: x -0.91 .. +0.44, y 0.14 .. 1.46)
  const rearBotPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.36, 1.32, 0.04)),
    chassisMat
  );
  rearBotPlate.position.set(-0.23, 0.8, 0.01);
  rearBotPlate.receiveShadow = true;
  rearGroup.add(rearBotPlate);

  // Outer rear perimeter bezel frame (top, bottom, left, right)
  const frameDepth = 0.065;
  const topFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W, 0.11, frameDepth)),
    chassisMat
  );
  topFrame.position.set(0, H - 0.055, -0.01);
  rearGroup.add(topFrame);

  const botFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W, 0.12, frameDepth)),
    chassisMat
  );
  botFrame.position.set(0, 0.13, -0.01);
  rearGroup.add(botFrame);

  for (const sx of [-1, 1]) {
    const sideFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, H - 0.16, frameDepth)),
      chassisMat
    );
    sideFrame.position.set(sx * (halfW - 0.055), H / 2 + 0.02, -0.01);
    rearGroup.add(sideFrame);
  }

  // Vertical divider rib separating Left I/O Column (+0.49) from Main Right Bay
  const ioDivider = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.035, H - 0.34, 0.035)),
    chassisMat
  );
  ioDivider.position.set(0.49, H / 2 + 0.02, -0.005);
  rearGroup.add(ioDivider);

  // --- 5A. 4 Corner Phillips Thumbscrews ---
  const screwPositions: Array<[number, number]> = [
    [-halfW + 0.075, H - 0.16],
    [halfW - 0.075, H - 0.16],
    [-halfW + 0.075, 0.28],
    [halfW - 0.075, 0.28],
  ];
  for (const [sx, sy] of screwPositions) {
    const screwGrp = new THREE.Group();
    screwGrp.position.set(sx, sy, -0.032);
    const washer = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.022, 16)),
      chassisMat
    );
    washer.rotation.x = Math.PI / 2;
    screwGrp.add(washer);

    const head = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 16)),
      metalShellMat
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.016;
    screwGrp.add(head);

    const slotA = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.042, 0.009, 0.012)),
      darkCavityMat
    );
    slotA.position.z = -0.031;
    screwGrp.add(slotA);
    const slotB = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.009, 0.042, 0.012)),
      darkCavityMat
    );
    slotB.position.z = -0.031;
    screwGrp.add(slotB);

    rearGroup.add(screwGrp);
  }

  // --- 5B. Top Regulatory Sticker ---
  const regTex = createRearRegulatoryStickerTexture(maxAnisotropy);
  disposables.push(regTex);
  const regMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: regTex,
      roughness: 0.72,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const regSticker = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.06, 0.42)),
    regMat
  );
  regSticker.rotation.y = Math.PI;
  regSticker.position.set(-0.14, 3.16, -0.014);
  rearGroup.add(regSticker);

  // --- 5C. Two Power Connectors (Monitor AC Outlet left-center, Main AC Input right) ---
  // Left-center: Monitor AC Power Outlet (IEC C13 Female)
  const monOutletGrp = new THREE.Group();
  monOutletGrp.position.set(-0.15, 2.74, -0.01);
  const monHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.19, 0.24, 0.03)),
    darkCavityMat
  );
  monOutletGrp.add(monHousing);
  const monPlugFace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.18, 0.02)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x3a3834, roughness: 0.65 }))
  );
  monPlugFace.position.z = -0.005;
  monOutletGrp.add(monPlugFace);
  for (const [px, py] of [
    [-0.038, -0.025],
    [0.038, -0.025],
    [0, 0.038],
  ]) {
    const hole = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.018, 0.038, 0.026)),
      darkCavityMat
    );
    hole.position.set(px, py, -0.01);
    monOutletGrp.add(hole);
  }
  rearGroup.add(monOutletGrp);

  // Right: Main AC Power Input (IEC C14 Male)
  const acInletGrp = new THREE.Group();
  acInletGrp.position.set(-0.49, 2.74, -0.01);
  const acBezel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.26, 0.03)),
    darkCavityMat
  );
  acInletGrp.add(acBezel);
  const acInner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.20, 0.018)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.7 }))
  );
  acInner.position.z = 0.004;
  acInletGrp.add(acInner);
  for (const [px, py] of [
    [-0.048, -0.03],
    [0.048, -0.03],
    [0, 0.042],
  ]) {
    const prong = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.018, 0.04, 0.032)),
      metalShellMat
    );
    prong.position.set(px, py, -0.008);
    acInletGrp.add(prong);
  }
  rearGroup.add(acInletGrp);

  // --- 5D. Middle Big Fan Exhaust Grille (OPEN depth behind 12 horizontal slats + vertical ribs) ---
  const fanBayCenterX = -0.2;
  const fanBayCenterY = 1.94;
  const fanBayW = 1.24;
  const fanBayH = 0.96;

  // Deep dark fan chamber recessed behind the open fan bay (z = +0.16 inside)
  const fanCavity = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(fanBayW, fanBayH, 0.04)),
    darkCavityMat
  );
  fanCavity.position.set(fanBayCenterX, fanBayCenterY, 0.14);
  rearGroup.add(fanCavity);

  // 3D Cooling Fan Shroud, Hub & 7 Blades recessed cleanly at z = +0.06 inside the cavity
  const fanShroud = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.39, 0.035, 10, 28)),
    darkMetalMat
  );
  fanShroud.position.set(fanBayCenterX + 0.02, fanBayCenterY, 0.065);
  rearGroup.add(fanShroud);

  const fanHub = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 18)),
    darkMetalMat
  );
  fanHub.rotation.x = Math.PI / 2;
  fanHub.position.set(fanBayCenterX + 0.02, fanBayCenterY, 0.065);
  rearGroup.add(fanHub);

  const bladeGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.095, 0.014));
  for (let b = 0; b < 7; b++) {
    const ang = (b / 7) * Math.PI * 2;
    const blade = new THREE.Mesh(bladeGeo, darkMetalMat);
    blade.position.set(
      fanBayCenterX + 0.02 + Math.cos(ang) * 0.22,
      fanBayCenterY + Math.sin(ang) * 0.22,
      0.065
    );
    blade.rotation.z = ang + 0.35;
    blade.rotation.x = 0.45;
    rearGroup.add(blade);
  }

  // 12 horizontal slats + 6 vertical ribs in front of the open dark fan bay
  const slatGeo = trackGeo(new THREE.BoxGeometry(fanBayW + 0.02, 0.025, 0.042));
  for (let i = 0; i <= 12; i++) {
    const sy = fanBayCenterY - fanBayH / 2 + (i / 12) * fanBayH;
    const slat = new THREE.Mesh(slatGeo, chassisMat);
    slat.position.set(fanBayCenterX, sy, -0.008);
    slat.castShadow = true;
    rearGroup.add(slat);
  }
  const ribGeo = trackGeo(new THREE.BoxGeometry(0.025, fanBayH + 0.02, 0.036));
  for (let j = 0; j <= 5; j++) {
    const rx = fanBayCenterX - fanBayW / 2 + (j / 5) * fanBayW;
    const rib = new THREE.Mesh(ribGeo, chassisMat);
    rib.position.set(rx, fanBayCenterY, -0.006);
    rearGroup.add(rib);
  }

  // --- 5E. Left I/O Column (x = +0.68 -> screen-LEFT, exact order top-to-bottom from Images 5 & 6) ---
  const ioX = 0.68;

  // 1. Tiny round alignment hole at very top
  const topPinHole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.025, 12)),
    darkCavityMat
  );
  topPinHole.rotation.x = Math.PI / 2;
  topPinHole.position.set(ioX, 2.86, -0.012);
  rearGroup.add(topPinHole);

  // 2. Large Vertical DB-25 SCSI port
  const scsiPort = createDSubConnector(0.41, 0.1, true, 2, 13, metalShellMat, darkCavityMat, goldPinMat);
  scsiPort.position.set(ioX, 2.48, -0.004);
  rearGroup.add(scsiPort);

  // 3. AAUI-15 Ethernet / Stacked metallic connector port
  const aauiGroup = new THREE.Group();
  aauiGroup.position.set(ioX, 2.04, -0.008);
  const aauiOuter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.145, 0.21, 0.036)),
    metalShellMat
  );
  aauiGroup.add(aauiOuter);
  const aauiInnerTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.088, 0.068, 0.04)),
    darkCavityMat
  );
  aauiInnerTop.position.set(0, 0.044, -0.004);
  aauiGroup.add(aauiInnerTop);
  const aauiInnerBot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.088, 0.068, 0.04)),
    darkCavityMat
  );
  aauiInnerBot.position.set(0, -0.044, -0.004);
  aauiGroup.add(aauiInnerBot);
  rearGroup.add(aauiGroup);

  // 4. Vertical DB-15 / HDI-45 Video Connector (dark D-shell)
  const videoPort = createDSubConnector(0.28, 0.095, true, 2, 8, darkMetalMat, darkCavityMat, goldPinMat);
  videoPort.position.set(ioX, 1.56, -0.004);
  rearGroup.add(videoPort);

  // 5-7. Stacked Mini-DIN ports: Modem, Printer, ADB
  const modemPort = createRoundRearPort(0.048, 8, metalShellMat, darkCavityMat, chassisMat);
  modemPort.position.set(ioX, 1.15, -0.01);
  rearGroup.add(modemPort);

  const printerPort = createRoundRearPort(0.048, 8, metalShellMat, darkCavityMat, chassisMat);
  printerPort.position.set(ioX, 0.91, -0.01);
  rearGroup.add(printerPort);

  const adbPort = createRoundRearPort(0.048, 4, metalShellMat, darkCavityMat, chassisMat);
  adbPort.position.set(ioX, 0.67, -0.01);
  rearGroup.add(adbPort);

  // 8-9. 3.5mm Audio Out & Audio In jacks
  const audioOutPort = createRoundRearPort(0.036, 1, darkMetalMat, darkCavityMat, chassisMat);
  audioOutPort.position.set(ioX, 0.45, -0.01);
  rearGroup.add(audioOutPort);

  const audioInPort = createRoundRearPort(0.036, 1, darkMetalMat, darkCavityMat, chassisMat);
  audioInPort.position.set(ioX, 0.27, -0.01);
  rearGroup.add(audioInPort);

  // --- 5F. Bottom Expansion Slots: AV Card (top) + 3 Blank Metal Slot Covers ---
  const slotCenterX = 0.08;
  const slotW = 0.72;
  const slotH = 0.16;

  // Slot 1 (top, y = 1.16): 8100/80AV Video Card
  const avSlotY = 1.16;
  const avBayRecess = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(slotW + 0.04, slotH + 0.04, 0.025)),
    darkCavityMat
  );
  avBayRecess.position.set(slotCenterX, avSlotY, -0.004);
  rearGroup.add(avBayRecess);

  const avBracket = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(slotW, slotH, 0.024)),
    metalShellMat
  );
  avBracket.position.set(slotCenterX, avSlotY, -0.012);
  rearGroup.add(avBracket);

  // AV Card Connectors: S-Video left, horizontal DB-15 center, S-Video/RCA right
  const avSvideoL = createRoundRearPort(0.044, 4, darkMetalMat, darkCavityMat, metalShellMat);
  avSvideoL.position.set(slotCenterX + 0.22, avSlotY, -0.02);
  rearGroup.add(avSvideoL);

  const avDb15 = createDSubConnector(0.24, 0.085, false, 2, 8, darkMetalMat, darkCavityMat, goldPinMat);
  avDb15.position.set(slotCenterX, avSlotY, -0.018);
  rearGroup.add(avDb15);

  const avSvideoR = createRoundRearPort(0.044, 4, darkMetalMat, darkCavityMat, metalShellMat);
  avSvideoR.position.set(slotCenterX - 0.22, avSlotY, -0.02);
  rearGroup.add(avSvideoR);

  // Slots 2, 3, 4: Three blank metallic-grey slot covers (distinct brushed silver-beige matching Image 5)
  for (const sy of [0.90, 0.64, 0.38]) {
    const recess = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(slotW + 0.04, slotH + 0.04, 0.022)),
      darkCavityMat
    );
    recess.position.set(slotCenterX, sy, -0.004);
    rearGroup.add(recess);

    const cover = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(slotW - 0.015, slotH - 0.015, 0.026)),
      slotCoverMat
    );
    cover.position.set(slotCenterX, sy, -0.014);
    rearGroup.add(cover);
  }

  // --- 5G. Bottom-Right Vertical Barcode Sticker & Kensington Lock Slot (x = -0.55 / -0.75) ---
  const barcodeTex = createBarcodeStickerTexture(maxAnisotropy);
  disposables.push(barcodeTex);
  const barcodeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: barcodeTex,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const barcodeSticker = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.22, 0.56)),
    barcodeMat
  );
  barcodeSticker.rotation.y = Math.PI;
  barcodeSticker.position.set(-0.55, 0.58, -0.014);
  rearGroup.add(barcodeSticker);

  // Kensington security slot + upper latch slot
  const kensSlot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.045, 0.14, 0.03)),
    darkCavityMat
  );
  kensSlot.position.set(-0.75, 0.38, -0.008);
  rearGroup.add(kensSlot);

  const upperLatchSlot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.05, 0.045, 0.03)),
    darkCavityMat
  );
  upperLatchSlot.position.set(-0.75, 0.68, -0.008);
  rearGroup.add(upperLatchSlot);

  return {
    group,
    adbPortWorldLocal: new THREE.Vector3(ioX, 0.67, rearZ - 0.025),
    powerInletWorldLocal: new THREE.Vector3(-0.49, 2.74, rearZ - 0.025),
    monitorPowerWorldLocal: new THREE.Vector3(-0.15, 2.74, rearZ - 0.025),
    avVideoPortWorldLocal: new THREE.Vector3(slotCenterX, avSlotY, rearZ - 0.035),
    powerLedMaterial,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
