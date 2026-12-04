import * as THREE from 'three';
import {
  M1212_DIMS,
  M1212_W,
  computeTrinitronBulgeZ,
} from './dimensions';
import {
  createBrushedMetalMaps,
  createM1212ControlStripMaps,
  createM1212FrontBezelMaps,
  createM1212GlassMaps,
  createM1212KnobMaps,
  createM1212PowerBtnMaps,
  createM1212RearLabelTexture,
  createM1212RearPanelGraphicMaps,
  createMacDesktopScreenTexture,
  createPlatinumPlasticMaps,
} from './textures';

export interface M1212BuildResult {
  group: THREE.Group;
  powerButtonHitTarget: THREE.Mesh;
  videoCableExitLocal: THREE.Vector3;
  powerInletLocal: THREE.Vector3;
  setPowerState: (on: boolean, immediate?: boolean) => void;
  update: (dt: number, elapsed: number) => boolean; // returns true while animating warm-up/cooldown
  isPowerOn: () => boolean;
  dispose: () => void;
}

/**
 * Builds a single-mesh front bezel + inward-sloping chamfered screen opening
 * + curved-dome top wedge housing for the Apple M1212.
 * Local origin: X centered [-W/2..+W/2], Y from [0..bezelHeight], front bezel plane at z = 0.
 */
function createM1212FrontHousingGeometry(wedgeDepth: number): THREE.BufferGeometry {
  const W = M1212_DIMS.width;
  const H = M1212_DIMS.bezelHeight;
  const hw = W / 2;

  // Screen window coordinates in local X [-hw..+hw], Y [0..H]
  const sL = -hw + M1212_DIMS.screenLeft;
  const sR = sL + M1212_DIMS.screenWidth;
  const sT = H - M1212_DIMS.screenTop;
  const sB = sT - M1212_DIMS.screenHeight;

  // Inner chamfered bevel wall around screen opening (slopes inward to glass pocket)
  const chamInset = 0.032 * W;
  const chamDepth = 0.052 * W;
  const iL = sL + chamInset;
  const iR = sR - chamInset;
  const iT = sT - chamInset * 0.92;
  const iB = sB + chamInset * 0.92;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const addVert = (x: number, y: number, z: number, u: number, v: number) => {
    positions.push(x, y, z);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };
  const addQuad = (a: number, b: number, c: number, d: number) => {
    indices.push(a, b, c, a, c, d);
  };
  const uvX = (x: number) => (x + hw) / W;
  const uvY = (y: number) => y / H;

  // 1. Flat front bezel face (8 outer-to-inner quads with soft outer edge bevel)
  const bev = 0.014 * W;
  const bevZ = 0.012 * W;

  const xGrid = [-hw, -hw + bev, sL, sR, hw - bev, hw];
  const yGrid = [0, bev, sB, sT, H - bev, H];
  const grid: number[][] = Array.from({ length: 6 }, () => new Array(6));

  for (let iy = 0; iy < 6; iy++) {
    for (let ix = 0; ix < 6; ix++) {
      let x = xGrid[ix];
      let y = yGrid[iy];
      let z = 0;
      const edgeX = ix === 0 || ix === 5;
      const edgeY = iy === 0 || iy === 5;
      if (edgeX || edgeY) {
        z = -bevZ;
        if (edgeX && edgeY) z = -bevZ * 1.45;
      }
      // Round outer vertical corners slightly
      if (edgeX && edgeY) {
        x = Math.sign(x) * (Math.abs(x) - bev * 0.35);
        y = y < H / 2 ? bev * 0.35 : H - bev * 0.35;
      }
      grid[iy][ix] = addVert(x, y, z, uvX(x), uvY(y));
    }
  }

  for (let iy = 0; iy < 5; iy++) {
    for (let ix = 0; ix < 5; ix++) {
      // Skip central CRT opening (ix === 2, iy === 2)
      if (ix === 2 && iy === 2) continue;
      addQuad(grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]);
    }
  }

  // 2. Crisp split-normal inner chamfer walls around CRT screen opening
  const makeChamferStrip = (
    p0: [number, number, number],
    p1: [number, number, number],
    q1: [number, number, number],
    q0: [number, number, number]
  ) => {
    const a = addVert(p0[0], p0[1], p0[2], uvX(p0[0]), uvY(p0[1]));
    const b = addVert(p1[0], p1[1], p1[2], uvX(p1[0]), uvY(p1[1]));
    const c = addVert(q1[0], q1[1], q1[2], uvX(q1[0]), uvY(q1[1]));
    const d = addVert(q0[0], q0[1], q0[2], uvX(q0[0]), uvY(q0[1]));
    addQuad(a, b, c, d);
  };

  // Left inner chamfer (faces +X, +Z)
  makeChamferStrip([sL, sT, 0], [sL, sB, 0], [iL, iB, -chamDepth], [iL, iT, -chamDepth]);
  // Right inner chamfer (faces -X, +Z)
  makeChamferStrip([sR, sB, 0], [sR, sT, 0], [iR, iT, -chamDepth], [iR, iB, -chamDepth]);
  // Top inner chamfer (faces -Y, +Z)
  makeChamferStrip([sR, sT, 0], [sL, sT, 0], [iL, iT, -chamDepth], [iR, iT, -chamDepth]);
  // Bottom inner chamfer (faces +Y, +Z)
  makeChamferStrip([sL, sB, 0], [sR, sB, 0], [iR, iB, -chamDepth], [iL, iB, -chamDepth]);

  // 3. Curved-dome wedge body sweeping backward from front bezel perimeter to rear junction
  //    Top slopes down smoothly from H to 0.78*H in a curved dome; sides taper very slightly.
  const zSegs = 12;
  const xTopSegs = 12;

  const rearTopY = H * 0.762;
  const rearBotY = H * 0.05;
  const rearTaperX = 0.968;

  const topAtT = (t: number) => {
    // Smooth convex dome curving down toward the rear housing
    const curve = Math.pow(t, 1.35);
    return H - (H - rearTopY) * curve;
  };
  const botAtT = (t: number) => rearBotY * Math.pow(t, 0.9);
  const halfWAtT = (t: number) => hw * (1 - (1 - rearTaperX) * t);

  // Build top dome grid (split normals along side edges)
  const topGrid: number[][] = Array.from({ length: zSegs + 1 }, () => new Array(xTopSegs + 1));
  for (let iz = 0; iz <= zSegs; iz++) {
    const t = iz / zSegs;
    const z = -bevZ - t * (wedgeDepth - bevZ);
    const wCur = halfWAtT(t) - bev * (1 - t * 0.2);
    const yBase = topAtT(t);
    for (let ix = 0; ix <= xTopSegs; ix++) {
      const u = ix / xTopSegs;
      const x = (u - 0.5) * 2 * wCur;
      // Gentle convex crown across X + rounded shoulder drop at edges
      const crown = Math.sin(u * Math.PI) * 0.018 * W * Math.sin(t * Math.PI * 0.85);
      const shoulder = (ix === 0 || ix === xTopSegs) ? -0.015 * W : 0;
      topGrid[iz][ix] = addVert(x, yBase + crown + shoulder, z, u, 0.1 + t * 0.75);
    }
  }
  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xTopSegs; ix++) {
      // Faces +Y (upward)
      addQuad(topGrid[iz][ix], topGrid[iz][ix + 1], topGrid[iz + 1][ix + 1], topGrid[iz + 1][ix]);
    }
  }

  // Left and Right wedge side walls
  for (const side of [-1, 1] as const) {
    const sGrid: number[][] = Array.from({ length: zSegs + 1 }, () => new Array(3));
    for (let iz = 0; iz <= zSegs; iz++) {
      const t = iz / zSegs;
      const z = -bevZ - t * (wedgeDepth - bevZ);
      const xOuter = side * halfWAtT(t);
      const yTop = topAtT(t) - 0.015 * W;
      const yBot = botAtT(t) + bev * 0.4;
      sGrid[iz][0] = addVert(xOuter, yBot, z, t, 0.12);
      sGrid[iz][1] = addVert(xOuter, (yBot + yTop) * 0.5, z, t, 0.5);
      sGrid[iz][2] = addVert(xOuter, yTop, z, t, 0.88);
    }
    for (let iz = 0; iz < zSegs; iz++) {
      for (let iy = 0; iy < 2; iy++) {
        if (side === 1) {
          addQuad(sGrid[iz][iy], sGrid[iz + 1][iy], sGrid[iz + 1][iy + 1], sGrid[iz][iy + 1]);
        } else {
          addQuad(sGrid[iz][iy], sGrid[iz][iy + 1], sGrid[iz + 1][iy + 1], sGrid[iz + 1][iy]);
        }
      }
    }
  }

  // Bottom underside plate & rear cap closing the wedge
  const b0 = addVert(-hw + bev, bev * 0.3, -bevZ, 0.1, 0.1);
  const b1 = addVert(hw - bev, bev * 0.3, -bevZ, 0.9, 0.1);
  const b2 = addVert(halfWAtT(1) - bev, rearBotY + bev * 0.4, -wedgeDepth, 0.9, 0.9);
  const b3 = addVert(-halfWAtT(1) + bev, rearBotY + bev * 0.4, -wedgeDepth, 0.1, 0.9);
  addQuad(b0, b3, b2, b1);

  const rBL = addVert(-halfWAtT(1), rearBotY, -wedgeDepth, 0.1, 0.1);
  const rBR = addVert(halfWAtT(1), rearBotY, -wedgeDepth, 0.9, 0.1);
  const rTR = addVert(halfWAtT(1), rearTopY, -wedgeDepth, 0.9, 0.9);
  const rTL = addVert(-halfWAtT(1), rearTopY, -wedgeDepth, 0.1, 0.9);
  addQuad(rBR, rBL, rTL, rTR);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the boxy rear CRT neck housing (63% width, 72% front height, tapered sides,
 * softly rounded top-rear corners, plus real perforated upper/side vent openings).
 * Local origin: z = 0 at front overlap inside wedge, z = -rearLen at rear face.
 */
function createM1212RearHousingGeometry(
  width: number,
  height: number,
  rearLen: number
): THREE.BufferGeometry {
  // Use a subdivided box deformed with side taper, softly rounded rear-top corners,
  // and a real injection-molded recessed lower connector bay cavity on the rear face.
  const geo = new THREE.BoxGeometry(width, height, rearLen, 14, 14, 8);
  geo.translate(0, height / 2, -rearLen / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const tBack = Math.max(0, Math.min(1, -z / rearLen)); // 0 at front, 1 at back
    // Slight inward taper toward rear
    const taperX = 1 - 0.045 * tBack;
    const taperY = 1 - 0.03 * tBack;
    x *= taperX;

    // Softly round top-left, top-right, and top-rear edge corners
    const halfWCur = (width * 0.5) * taperX;
    const topYCur = height * taperY;
    const cornerR = 0.12;
    const absX = Math.abs(x);
    if (y > topYCur - cornerR && absX > halfWCur - cornerR) {
      const dx = absX - (halfWCur - cornerR);
      const dy = y - (topYCur - cornerR);
      const d = Math.hypot(dx, dy);
      if (d > cornerR) {
        const s = cornerR / d;
        x = Math.sign(x) * (halfWCur - cornerR + dx * s);
        y = topYCur - cornerR + dy * s;
      }
    }
    if (y > topYCur - cornerR && z < -rearLen + cornerR) {
      const dz = (-rearLen + cornerR) - z;
      const dy = y - (topYCur - cornerR);
      const d = Math.hypot(dz, dy);
      if (d > cornerR) {
        const s = cornerR / d;
        y = topYCur - cornerR + dy * s;
        z = -rearLen + cornerR - dz * s;
      }
    }

    // Carve molded recessed lower connector bay cavity on the rear face
    if (z < -rearLen + 0.01 && absX < width * 0.39 && y > height * 0.055 && y < height * 0.275) {
      z = -rearLen + 0.072;
    }

    pos.setX(i, x);
    pos.setY(i, Math.min(y, topYCur));
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a low-profile fluted thumbwheel knob with 30 fine radial ribs around its rim.
 */
function createFlutedKnobGeometry(radius: number, thickness: number, ribs = 30): THREE.BufferGeometry {
  const segs = ribs * 2;
  const geo = new THREE.CylinderGeometry(radius, radius * 0.96, thickness, segs, 1, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > radius * 0.72) {
      const ang = Math.atan2(z, x);
      // 30 crisp vertical ribs around the outer wheel edge
      const flute = Math.cos(ang * ribs) * 0.0045;
      const scale = (r + flute) / r;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a curved Sony Trinitron CRT screen surface matching computeTrinitronBulgeZ(u, v).
 */
function createTrinitronScreenGeometry(width: number, height: number): THREE.BufferGeometry {
  const segX = 28;
  const segY = 20;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    pos.setZ(i, computeTrinitronBulgeZ(u, v));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the gently curved-front beveled base pedestal plate via ExtrudeGeometry.
 */
function createCurvedBasePlateGeometry(
  width: number,
  depth: number,
  thickness: number,
  frontCurve: number
): THREE.BufferGeometry {
  const hw = width / 2;
  const hd = depth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd - frontCurve);
  shape.quadraticCurveTo(0, hd + frontCurve, -hw, hd - frontCurve);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 3,
    curveSegments: 24,
  });
  // Extrude is in XY (+Z extrusion); rotate to lie flat in XZ with bottom at y = 0
  geo.rotateX(Math.PI / 2);
  geo.translate(0, thickness + 0.022, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the complete hyper-realistic 1:1 1993 Apple Macintosh Color Display M1212.
 * Origin at bottom-center on desk (y = 0).
 */
export function buildM1212Monitor(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): M1212BuildResult {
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
  const trackDisp = <T extends { dispose: () => void }>(d: T) => {
    disposables.push(d);
    return d;
  };

  const W = M1212_W;
  const H = M1212_DIMS.bezelHeight;
  const totalDepth = M1212_DIMS.totalDepth;

  const group = new THREE.Group();
  group.name = 'AppleMacintoshColorDisplayM1212';

  // --- Shared Platinum-Beige ABS Materials (matching 8100/80AV) ---
  const bezelMaps = trackTex(createM1212FrontBezelMaps(maxAnisotropy));
  const bezelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: bezelMaps.map,
      roughnessMap: bezelMaps.roughnessMap,
      bumpMap: bezelMaps.bumpMap,
      bumpScale: 0.005,
      roughness: 0.49,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.4,
      sheen: 0.2,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0xf1e8d6),
    })
  );

  const housingMaps = trackTex(
    createPlatinumPlasticMaps(maxAnisotropy, {
      seed: 1204,
      topYellowing: 0.34,
      edgeGrime: 0.38,
      smudges: [
        { x: 0.5, y: 0.18, r: 0.28, strength: 0.22 },
        { x: 0.25, y: 0.85, r: 0.2, strength: 0.24 },
      ],
    })
  );
  const housingMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: housingMaps.map,
      roughnessMap: housingMaps.roughnessMap,
      bumpMap: housingMaps.bumpMap,
      bumpScale: 0.0055,
      roughness: 0.51,
      metalness: 0.02,
      clearcoat: 0.14,
      clearcoatRoughness: 0.44,
      sheen: 0.22,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xefe6d5),
    })
  );

  const stripMaps = trackTex(createM1212ControlStripMaps(maxAnisotropy));
  const stripMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: stripMaps.map,
      roughnessMap: stripMaps.roughnessMap,
      bumpMap: stripMaps.bumpMap,
      bumpScale: 0.0045,
      roughness: 0.48,
      clearcoat: 0.16,
      clearcoatRoughness: 0.4,
    })
  );

  const rearPanelTex = trackDisp(createM1212RearPanelGraphicMaps(maxAnisotropy));
  const rearPanelMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: rearPanelTex,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const baseMaps = trackTex(
    createPlatinumPlasticMaps(maxAnisotropy, {
      seed: 1208,
      topYellowing: 0.2,
      edgeGrime: 0.44,
      smudges: [{ x: 0.5, y: 0.9, r: 0.3, strength: 0.26 }],
    })
  );
  const baseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: baseMaps.map,
      roughnessMap: baseMaps.roughnessMap,
      bumpMap: baseMaps.bumpMap,
      bumpScale: 0.0055,
      roughness: 0.5,
      clearcoat: 0.16,
      clearcoatRoughness: 0.42,
    })
  );

  const darkSlotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181614,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  const seamGrooveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c5549,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const softShadowGrooveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8d8576,
      roughness: 0.82,
      metalness: 0.02,
    })
  );

  const metalMaps = trackTex(createBrushedMetalMaps(maxAnisotropy, [162, 164, 160], 1244));
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: metalMaps.map,
      roughnessMap: metalMaps.roughnessMap,
      bumpMap: metalMaps.bumpMap,
      roughness: 0.36,
      metalness: 0.78,
    })
  );
  const brassPinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc9a862,
      roughness: 0.3,
      metalness: 0.88,
    })
  );

  // Local Z anchors so front face sits cleanly in monitor local frame
  const frontZ = 1.4;
  const wedgeDepth = 0.42 * W; // ~1.462

  // ============================================================================
  // 1. STEPPED TILT/SWIVEL BASE PEDESTAL (y = 0 .. ~0.10 W)
  //    Spans x = 0.05 W .. 0.915 W with diagonal molded ribs & front notch
  // ============================================================================
  const baseW = M1212_DIMS.baseRight - M1212_DIMS.baseLeft; // 0.865 W
  const baseCenterX = (M1212_DIMS.baseLeft + M1212_DIMS.baseRight) / 2 - 0.5 * W; // -0.0175 W
  const baseDepth = 0.74 * W;
  const baseCenterZ = frontZ - baseDepth * 0.54;

  const baseGroup = new THREE.Group();
  baseGroup.position.set(baseCenterX, 0, baseCenterZ);
  group.add(baseGroup);

  // Lower flat base plate (curved front edge, beveled perimeter, sits flush at y = 0)
  const lowerPlateH = 0.044 * W;
  const lowerPlate = new THREE.Mesh(
    trackGeo(createCurvedBasePlateGeometry(baseW, baseDepth, lowerPlateH, 0.055 * W)),
    baseMat
  );
  lowerPlate.castShadow = true;
  lowerPlate.receiveShadow = true;
  baseGroup.add(lowerPlate);

  // Subtle thin swivel seam disc between lower plate and upper stepped tilt plate
  const swivelSeam = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(baseW * 0.42, baseW * 0.42, 0.025, 32)),
    seamGrooveMat
  );
  swivelSeam.position.set(0, lowerPlateH + 0.028, -0.05);
  baseGroup.add(swivelSeam);

  // Upper stepped wedge tilt pedestal (slightly narrower, overlapping, with front deck)
  const upperPlateH = 0.038 * W;
  const upperW = baseW * 0.91;
  const upperD = baseDepth * 0.84;
  const upperPlate = new THREE.Mesh(
    trackGeo(createCurvedBasePlateGeometry(upperW, upperD, upperPlateH, 0.042 * W)),
    baseMat
  );
  upperPlate.position.set(0, lowerPlateH + 0.03, -0.06);
  upperPlate.castShadow = true;
  upperPlate.receiveShadow = true;
  baseGroup.add(upperPlate);

  // Molded diagonal ridges/grooves on the upper base front deck + small rectangular notch
  const deckY = lowerPlateH + 0.03 + upperPlateH + 0.024;
  const deckFrontZ = upperD * 0.45 - 0.06;
  const ribGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.016, 0.24));
  const ribCount = 18;
  const ribInst = new THREE.InstancedMesh(ribGeo, baseMat, ribCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ribCount; i++) {
    const frac = i / (ribCount - 1) - 0.5;
    const rx = frac * (upperW * 0.78);
    // Leave small central gap for the rectangular notch
    if (Math.abs(rx) < 0.14) {
      dummy.scale.set(0, 0, 0);
    } else {
      dummy.scale.set(1, 1, 1);
      dummy.position.set(rx, deckY, deckFrontZ - 0.11);
      dummy.rotation.set(0, rx < 0 ? 0.45 : -0.45, 0);
    }
    dummy.updateMatrix();
    ribInst.setMatrixAt(i, dummy.matrix);
  }
  ribInst.instanceMatrix.needsUpdate = true;
  ribInst.computeBoundingSphere();
  baseGroup.add(ribInst);

  // Small rectangular notch centered on the front deck of the pedestal
  const baseNotch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.022, 0.11)),
    seamGrooveMat
  );
  baseNotch.position.set(0, deckY - 0.004, deckFrontZ - 0.06);
  baseGroup.add(baseNotch);

  // Curved tilt neck cradle rising slightly under the monitor body
  const tiltCradle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(baseW * 0.34, baseW * 0.38, 0.045 * W, 28)),
    baseMat
  );
  tiltCradle.position.set(0, deckY + 0.04, -0.18);
  baseGroup.add(tiltCradle);

  // ============================================================================
  // 2. TILTED MONITOR BODY GROUP (3.5° gentle upward tilt)
  // ============================================================================
  const tiltPivotY = 0.095 * W;
  const tiltGroup = new THREE.Group();
  tiltGroup.position.set(0, tiltPivotY, 0.25);
  tiltGroup.rotation.x = -M1212_DIMS.tiltRadians; // tilts front upward ~3.5 deg
  group.add(tiltGroup);

  const localFrontZ = frontZ - 0.25; // +1.15 relative to tilt pivot
  const stripH = M1212_DIMS.stripHeight; // 0.05 W (0.174)
  const bezelBottomY = stripH + 0.014; // thin seam between control strip & bezel bottom

  // --- 2A. Control Strip (below bezel, x = 0.05 W .. 0.93 W, recessed slightly) ---
  const stripW = M1212_DIMS.stripRight - M1212_DIMS.stripLeft; // 0.88 W
  const stripCenterX = (M1212_DIMS.stripLeft + M1212_DIMS.stripRight) / 2 - 0.5 * W; // -0.01 W
  const stripDepth = 0.38 * W;
  const stripZ = localFrontZ - 0.042 * W - stripDepth / 2;

  const stripBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(stripW, stripH, stripDepth)),
    stripMat
  );
  stripBox.position.set(stripCenterX, stripH / 2, stripZ);
  stripBox.castShadow = true;
  stripBox.receiveShadow = true;
  tiltGroup.add(stripBox);

  // Subtle thin seam liner between strip top and front bezel underside
  const stripSeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(stripW - 0.02, 0.02, stripDepth * 0.9)),
    seamGrooveMat
  );
  stripSeam.position.set(stripCenterX, stripH + 0.006, stripZ + 0.02);
  tiltGroup.add(stripSeam);

  // Two fluted low-profile thumbwheel knobs (Contrast at x = 0.20 W, Brightness at x = 0.30 W)
  const knobR = M1212_DIMS.knobDiameter / 2; // 0.0275 W (0.0957)
  const knobThick = 0.017 * W;
  const knobGeo = trackGeo(createFlutedKnobGeometry(knobR, knobThick, 30));
  const knobEntries = [
    { x: M1212_DIMS.contrastKnobX - 0.5 * W, seed: 1261 },
    { x: M1212_DIMS.brightnessKnobX - 0.5 * W, seed: 1262 },
  ];
  for (const kb of knobEntries) {
    const kMaps = trackTex(createM1212KnobMaps(maxAnisotropy, kb.seed));
    const kMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: kMaps.map,
        roughnessMap: kMaps.roughnessMap,
        bumpMap: kMaps.bumpMap,
        bumpScale: 0.005,
        roughness: 0.52,
        clearcoat: 0.12,
      })
    );
    const knob = new THREE.Mesh(knobGeo, kMat);
    // Poke partly out of the front of the control strip
    knob.position.set(kb.x, stripH * 0.48, localFrontZ - 0.042 * W - knobR * 0.38);
    knob.castShadow = true;
    tiltGroup.add(knob);
  }

  // Clickable Rectangular Power Button (x = 0.82..0.875 W, 0.06 W wide, 0.025 W high)
  const pBtnW = M1212_DIMS.powerBtnWidth;
  const pBtnH = M1212_DIMS.powerBtnHeight;
  const pBtnX = M1212_DIMS.powerBtnCenterX - 0.5 * W;
  const pBtnFrontZ = localFrontZ - 0.042 * W;

  const pBtnSurround = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(pBtnW + 0.018, pBtnH + 0.016, 0.02)),
    seamGrooveMat
  );
  pBtnSurround.position.set(pBtnX, stripH * 0.5, pBtnFrontZ - 0.008);
  tiltGroup.add(pBtnSurround);

  const pBtnMaps = trackTex(createM1212PowerBtnMaps(maxAnisotropy));
  const pBtnMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: pBtnMaps.map,
      roughnessMap: pBtnMaps.roughnessMap,
      bumpMap: pBtnMaps.bumpMap,
      bumpScale: 0.004,
      roughness: 0.48,
      clearcoat: 0.16,
    })
  );
  const powerButtonMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(pBtnW, pBtnH, 0.032)),
    pBtnMat
  );
  powerButtonMesh.name = 'm1212_power_button';
  powerButtonMesh.position.set(pBtnX, stripH * 0.5, pBtnFrontZ + 0.004);
  powerButtonMesh.castShadow = true;
  tiltGroup.add(powerButtonMesh);

  // Invisible generous raycast target around the power button for reliable user clicks
  // Note: Three.js Mesh.raycast skips materials with visible: false, so use transparent opacity: 0.
  const powerButtonHitTarget = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(pBtnW * 1.9, pBtnH * 2.5, 0.08)),
    trackMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  );
  powerButtonHitTarget.name = 'm1212_power_button_hit';
  powerButtonHitTarget.position.copy(powerButtonMesh.position);
  tiltGroup.add(powerButtonHitTarget);

  // --- 2B. Front Bezel & Wedge Housing ---
  const frontHousingMesh = new THREE.Mesh(
    trackGeo(createM1212FrontHousingGeometry(wedgeDepth)),
    bezelMat
  );
  frontHousingMesh.position.set(0, bezelBottomY, localFrontZ);
  frontHousingMesh.castShadow = true;
  frontHousingMesh.receiveShadow = true;
  tiltGroup.add(frontHousingMesh);

  // Side cable-management clip on right side of front housing near front lower-mid edge (subtle beige recessed pocket + 3 beige prongs)
  const clipPocketGroup = new THREE.Group();
  clipPocketGroup.position.set(W / 2 - 0.004, bezelBottomY + H * 0.3, localFrontZ - 0.16 * W);
  const clipPocketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa69d8e,
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const clipBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.026, 0.125 * W, 0.05 * W)),
    clipPocketMat
  );
  clipBacking.position.x = -0.01;
  clipPocketGroup.add(clipBacking);
  for (const pz of [-0.015 * W, 0, 0.015 * W]) {
    const prong = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.024, 0.105 * W, 0.009 * W)),
      housingMat
    );
    prong.position.set(0.0, 0, pz);
    clipPocketGroup.add(prong);
  }
  tiltGroup.add(clipPocketGroup);

  // Power LED slot at bottom-right of bezel (x = 0.875 W, width = 0.027 W, height = 0.01 W)
  const ledX = M1212_DIMS.ledCenterX - 0.5 * W;
  const ledY = bezelBottomY + H * (1 - 0.94); // level with bottom-left Rainbow Apple logo
  const ledFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(M1212_DIMS.ledWidth + 0.01, M1212_DIMS.ledHeight + 0.009, 0.012)),
    darkSlotMat
  );
  ledFrame.position.set(ledX, ledY, localFrontZ - 0.003);
  tiltGroup.add(ledFrame);

  const ledLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c281e,
      emissive: 0x3bf562,
      emissiveIntensity: 0,
      roughness: 0.3,
    })
  );
  const ledLens = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(M1212_DIMS.ledWidth, M1212_DIMS.ledHeight, 0.014)),
    ledLensMat
  );
  ledLens.position.set(ledX, ledY, localFrontZ - 0.001);
  tiltGroup.add(ledLens);

  // --- 2C. Sony Trinitron CRT Phosphor Screen + Outer Physical Glass + Desk Spill Light ---
  const screenCenterX = -W / 2 + M1212_DIMS.screenLeft + M1212_DIMS.screenWidth / 2;
  const screenCenterY =
    bezelBottomY + H - (M1212_DIMS.screenTop + M1212_DIMS.screenHeight / 2);
  const screenZ = localFrontZ - 0.054 * W;

  const screenGeo = trackGeo(
    createTrinitronScreenGeometry(M1212_DIMS.screenWidth * 0.96, M1212_DIMS.screenHeight * 0.96)
  );
  const desktopTex = trackDisp(createMacDesktopScreenTexture(maxAnisotropy));

  const crtShaderMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uDesktopMap: { value: desktopTex },
        uTime: { value: 0 },
        uWarmup: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uDesktopMap;
        uniform float uTime;
        uniform float uWarmup;
        varying vec2 vUv;

        void main() {
          // Unpowered Trinitron phosphor color (dark grey-green) with edge vignette
          vec2 centered = vUv - 0.5;
          float r2 = dot(centered, centered);
          float cornerVig = smoothstep(0.54, 0.14, r2);
          vec3 offPhosphor = vec3(0.055, 0.072, 0.064) * mix(0.45, 1.0, cornerVig);

          if (uWarmup <= 0.001) {
            gl_FragColor = vec4(offPhosphor, 1.0);
            return;
          }

          // Subtle CRT barrel warp
          vec2 warpUv = centered * (1.0 + 0.045 * r2) + 0.5;

          // CRT warm-up sequence:
          // 0.00..0.38: bright horizontal beam widens
          // 0.38..0.75: vertical raster expands from center line
          // 0.75..1.00: phosphor stabilizes to full System 7.5 desktop
          float horizSpan = smoothstep(0.0, 0.36, uWarmup);
          float vertSpan = mix(0.018, 1.0, smoothstep(0.32, 0.76, uWarmup));
          float inBeam = step(abs(centered.x), horizSpan * 0.52) * step(abs(centered.y), vertSpan * 0.52);

          // Bright white beam flash during early tube warm-up
          float beamFlash = (1.0 - smoothstep(0.55, 0.92, uWarmup)) *
            exp(-abs(centered.y) / max(0.006, vertSpan * 0.12)) * horizSpan;

          // Subtle RGB chromatic subpixel fringe near screen edges
          float fringe = 0.0018 * (0.3 + r2 * 2.2);
          float rCh = texture2D(uDesktopMap, clamp(warpUv + vec2(fringe, 0.0), 0.0, 1.0)).r;
          float gCh = texture2D(uDesktopMap, clamp(warpUv, 0.0, 1.0)).g;
          float bCh = texture2D(uDesktopMap, clamp(warpUv - vec2(fringe, 0.0), 0.0, 1.0)).b;
          vec3 desktopCol = vec3(rCh, gCh, bCh);

          // Sony Trinitron aperture grille vertical stripes + faint scanlines
          float grille = 0.94 + 0.06 * sin(vUv.x * 640.0 * 3.14159);
          float scanline = 0.93 + 0.07 * sin(vUv.y * 480.0 * 3.14159);
          float flicker = 0.985 + 0.015 * sin(uTime * 38.0);

          float desktopGain = smoothstep(0.4, 0.96, uWarmup);
          vec3 litScreen = desktopCol * 1.18 * grille * scanline * flicker * mix(0.72, 1.08, cornerVig) * desktopGain;
          litScreen += vec3(0.78, 0.88, 1.0) * beamFlash * 0.9;

          // Subtle soft bloom boost on bright pixels
          float lum = dot(litScreen, vec3(0.299, 0.587, 0.114));
          litScreen += litScreen * smoothstep(0.55, 1.0, lum) * 0.2;

          vec3 finalCol = mix(offPhosphor, max(offPhosphor, litScreen), inBeam);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    })
  );
  const phosphorMesh = new THREE.Mesh(screenGeo, crtShaderMat);
  phosphorMesh.position.set(screenCenterX, screenCenterY, screenZ);
  tiltGroup.add(phosphorMesh);

  // Outer glossy curved Trinitron glass (catches lamp reflection + subtle dust/smudges)
  const glassMaps = createM1212GlassMaps(maxAnisotropy);
  disposables.push(glassMaps.roughnessMap, glassMaps.dustMap);
  const outerGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbe3dc,
      map: glassMaps.dustMap,
      roughnessMap: glassMaps.roughnessMap,
      roughness: 0.06,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.52,
      reflectivity: 0.95,
      envMapIntensity: 1.15,
      transparent: true,
      opacity: isSoftwareGl ? 0.18 : 0.2,
      depthWrite: false,
    })
  );
  const outerGlassMesh = new THREE.Mesh(screenGeo, outerGlassMat);
  outerGlassMesh.position.set(screenCenterX, screenCenterY, screenZ + 0.008);
  outerGlassMesh.renderOrder = 3;
  tiltGroup.add(outerGlassMesh);

  // Subtle CRT phosphor spill light illuminating keyboard & desk when monitor turns ON
  const crtSpillLight = new THREE.PointLight(0xd4e5ff, 0, 8.5, 1.55);
  crtSpillLight.position.set(screenCenterX, screenCenterY - 0.15, localFrontZ + 0.65);
  tiltGroup.add(crtSpillLight);

  // ============================================================================
  // 3. REAR BOXY HOUSING (63% W, 72% bezel H, total depth 1.1 W)
  // ============================================================================
  const rearW = W * M1212_DIMS.rearWidthRatio; // 2.1924
  const rearH = H * M1212_DIMS.rearHeightRatio; // 2.0546
  const rearStartZ = localFrontZ - wedgeDepth + 0.12;
  const rearEndZ = localFrontZ - totalDepth;
  const rearLen = rearStartZ - rearEndZ; // ~2.49

  const rearGroup = new THREE.Group();
  rearGroup.position.set(0, bezelBottomY + H * 0.04, rearStartZ);
  tiltGroup.add(rearGroup);

  // Thin warm-grey seam collar where wedge meets rear enclosure
  const collarSeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(rearW + 0.025, rearH + 0.02, 0.06)),
    seamGrooveMat
  );
  collarSeam.position.set(0, rearH / 2, -0.025);
  rearGroup.add(collarSeam);

  const rearBodyMesh = new THREE.Mesh(
    trackGeo(createM1212RearHousingGeometry(rearW, rearH, rearLen)),
    housingMat
  );
  rearBodyMesh.castShadow = true;
  rearBodyMesh.receiveShadow = true;
  rearGroup.add(rearBodyMesh);

  // --- 3A. Side Louvered Vent Slats (19 rows per side: top 5 dark slots + 14 shallow ridges) ---
  const louverRows = 19;
  const louverTopY = rearH * 0.87;
  const louverPitch = 0.036 * rearH;
  const louverLen = rearLen * 0.78;
  const topSlotGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.017, louverLen));
  const lowerRidgeGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.018, louverLen));
  const lowerShadowGeo = trackGeo(new THREE.BoxGeometry(0.015, 0.0085, louverLen));

  const topSlotsInst = new THREE.InstancedMesh(topSlotGeo, darkSlotMat, 10);
  const ridgeInst = new THREE.InstancedMesh(lowerRidgeGeo, housingMat, 28);
  const ridgeShadowInst = new THREE.InstancedMesh(lowerShadowGeo, softShadowGrooveMat, 28);
  let tIdx = 0;
  let rIdx = 0;

  for (const side of [-1, 1] as const) {
    for (let r = 0; r < louverRows; r++) {
      const ly = louverTopY - r * louverPitch;
      const midZ = -rearLen * 0.49;
      // Follow slight side taper at midZ
      const lx = side * (rearW * 0.5 * (1 - 0.045 * 0.49));
      if (r < 5) {
        dummy.position.set(lx, ly, midZ);
        dummy.rotation.set(0, side * -0.018, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        topSlotsInst.setMatrixAt(tIdx++, dummy.matrix);
      } else {
        dummy.position.set(lx + side * 0.004, ly, midZ);
        dummy.rotation.set(0, side * -0.018, side * 0.14);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ridgeInst.setMatrixAt(rIdx, dummy.matrix);

        dummy.position.set(lx, ly - 0.016, midZ);
        dummy.rotation.set(0, side * -0.018, 0);
        dummy.updateMatrix();
        ridgeShadowInst.setMatrixAt(rIdx, dummy.matrix);
        rIdx++;
      }
    }
  }
  topSlotsInst.instanceMatrix.needsUpdate = true;
  topSlotsInst.computeBoundingSphere();
  ridgeInst.instanceMatrix.needsUpdate = true;
  ridgeInst.computeBoundingSphere();
  ridgeShadowInst.instanceMatrix.needsUpdate = true;
  ridgeShadowInst.computeBoundingSphere();
  rearGroup.add(topSlotsInst, ridgeInst, ridgeShadowInst);

  // --- 3B. Top Parallel Vent Slits across Rear Housing Top ---
  const topVentCols = 14;
  const topVentRows = 3;
  const topSlitGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.024, 0.34));
  const topVentInst = new THREE.InstancedMesh(topSlitGeo, darkSlotMat, topVentCols * topVentRows);
  let tvIdx = 0;
  for (let row = 0; row < topVentRows; row++) {
    const vz = -rearLen * (0.28 + row * 0.22);
    const vy = rearH * (1 - 0.03 * (-vz / rearLen)) - 0.005;
    for (let col = 0; col < topVentCols; col++) {
      const vx = ((col / (topVentCols - 1)) - 0.5) * (rearW * 0.72);
      dummy.position.set(vx, vy, vz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      topVentInst.setMatrixAt(tvIdx++, dummy.matrix);
    }
  }
  topVentInst.instanceMatrix.needsUpdate = true;
  topVentInst.computeBoundingSphere();
  rearGroup.add(topVentInst);

  // --- 3C. Rear Face: 4 Interrupted Upper Vent Rows, Label, Lower Connector Bay ---
  const backZ = -rearLen;
  const backW = rearW * 0.955;
  const backH = rearH * 0.97;

  // Transparent silkscreen markings strip directly above recessed lower bay
  const bayW = backW * 0.78;
  const bayH = backH * 0.21;
  const bayY = backH * 0.165;

  const backOverlay = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(bayW * 1.04, 0.14)),
    rearPanelMat
  );
  backOverlay.rotation.y = Math.PI;
  backOverlay.position.set(0, bayY + bayH * 0.5 + 0.095, backZ - 0.005);
  rearGroup.add(backOverlay);

  // 1) Upper rear: 4 horizontal vent rows interrupted in the middle (solid center spine)
  const rearVentSlotGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.036, 0.03));
  const rearVentInst = new THREE.InstancedMesh(rearVentSlotGeo, darkSlotMat, 8);
  let rvIdx = 0;
  for (let row = 0; row < 4; row++) {
    const rvy = backH * (0.87 - row * 0.044);
    for (const sx of [-1, 1]) {
      dummy.position.set(sx * (backW * 0.27), rvy, backZ - 0.004);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rearVentInst.setMatrixAt(rvIdx++, dummy.matrix);
    }
  }
  rearVentInst.instanceMatrix.needsUpdate = true;
  rearVentInst.computeBoundingSphere();
  rearGroup.add(rearVentInst);

  // 2) Big Rounded-Corner Adhesive Regulatory Label (slightly glossy & aged)
  const labelTex = trackDisp(createM1212RearLabelTexture(maxAnisotropy));
  const labelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: labelTex,
      transparent: true,
      roughness: 0.34,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const labelMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(backW * 0.78, backH * 0.29)),
    labelMat
  );
  labelMesh.rotation.y = Math.PI;
  labelMesh.position.set(0, backH * 0.52, backZ - 0.01);
  rearGroup.add(labelMesh);

  // 3) Lower Recessed Connector Area (cavity floor at backZ + 0.072)
  const cavityFloorZ = backZ + 0.072;

  const bayFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bayW * 0.96, bayH * 0.94, 0.018)),
    seamGrooveMat
  );
  bayFrame.position.set(0, bayY, cavityFloorZ - 0.008);
  rearGroup.add(bayFrame);

  const bayBackPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(bayW * 0.91, bayH * 0.88, 0.018)),
    housingMat
  );
  bayBackPlate.position.set(0, bayY, cavityFloorZ - 0.018);
  rearGroup.add(bayBackPlate);

  // Left: 3-pin IEC C14 Power Inlet (rear-facing left = +X in local space!)
  const iecX = bayW * 0.31;
  const iecPocket = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.2, 0.028)),
    darkSlotMat
  );
  iecPocket.position.set(iecX, bayY - 0.01, cavityFloorZ - 0.024);
  rearGroup.add(iecPocket);
  for (const [px, py] of [
    [-0.065, -0.025],
    [0.065, -0.025],
    [0, 0.04],
  ]) {
    const pin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.042, 0.045)), brassPinMat);
    pin.position.set(iecX + px, bayY - 0.01 + py, cavityFloorZ - 0.036);
    rearGroup.add(pin);
  }

  // Center: slightly raised blank rectangular cover panel (same platinum beige)
  const centerCover = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.36, 0.23, 0.026)),
    housingMat
  );
  centerCover.position.set(0, bayY - 0.01, cavityFloorZ - 0.028);
  rearGroup.add(centerCover);

  // Right (rear-facing right = -X in local space): recessed video cable exit + strain relief + 3 tiny dots
  const cableX = -bayW * 0.31;
  const cableRecess = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.028, 16)),
    darkSlotMat
  );
  cableRecess.rotation.x = Math.PI / 2;
  cableRecess.position.set(cableX + 0.04, bayY - 0.01, cavityFloorZ - 0.025);
  rearGroup.add(cableRecess);

  // Molded light-grey strain-relief boot protruding smoothly backward past rear face
  const strainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2bbb0,
      roughness: 0.62,
      metalness: 0.02,
    })
  );
  const strainBoot = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.042, 0.064, 0.14, 16)),
    strainMat
  );
  strainBoot.rotation.x = Math.PI / 2;
  strainBoot.position.set(cableX + 0.04, bayY - 0.01, cavityFloorZ - 0.095);
  rearGroup.add(strainBoot);

  // Three tiny round switch/service dots beside the cable entry
  for (let d = 0; d < 3; d++) {
    const dot = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10)),
      darkSlotMat
    );
    dot.rotation.x = Math.PI / 2;
    dot.position.set(cableX - 0.11, bayY + 0.045 - d * 0.055, cavityFloorZ - 0.028);
    rearGroup.add(dot);
  }

  // Compute local cable anchor coordinates inside monitor root group
  group.updateMatrixWorld(true);
  const toMonitorLocal = (obj: THREE.Object3D, offset: THREE.Vector3) => {
    const worldPt = offset.clone().applyMatrix4(obj.matrixWorld);
    return group.worldToLocal(worldPt);
  };
  const videoCableExitLocal = toMonitorLocal(
    rearGroup,
    new THREE.Vector3(cableX + 0.04, bayY - 0.01, cavityFloorZ - 0.16)
  );
  const powerInletLocal = toMonitorLocal(
    rearGroup,
    new THREE.Vector3(iecX, bayY - 0.01, cavityFloorZ - 0.05)
  );

  // Unused metalMat tracked cleanly in case rear clip details need it; keep brass/metal clean
  void metalMat;

  // ============================================================================
  // 4. INTERACTIVE POWER TOGGLE & CRT WARM-UP STATE MACHINE
  // ============================================================================
  let powerOn = false;
  let warmupProgress = 0;
  let buttonPressOffset = 0;

  const setPowerState = (on: boolean, immediate = false) => {
    powerOn = on;
    buttonPressOffset = on ? -0.012 : 0;
    powerButtonMesh.position.z = pBtnFrontZ + 0.004 + buttonPressOffset;
    if (immediate) {
      warmupProgress = on ? 1 : 0;
      ledLensMat.emissiveIntensity = on ? 2.4 : 0;
      crtShaderMat.uniforms.uWarmup.value = warmupProgress;
      crtSpillLight.intensity = on ? 2.6 : 0;
    }
  };

  const update = (dt: number, elapsed: number): boolean => {
    crtShaderMat.uniforms.uTime.value = elapsed;
    const target = powerOn ? 1 : 0;
    let animating = false;
    if (Math.abs(warmupProgress - target) > 0.001) {
      const rate = powerOn ? (isSoftwareGl ? 2.5 : 0.72) : (isSoftwareGl ? 4.5 : 2.8);
      if (powerOn) {
        warmupProgress = Math.min(1, warmupProgress + dt * rate);
      } else {
        warmupProgress = Math.max(0, warmupProgress - dt * rate);
      }
      animating = true;
    } else {
      warmupProgress = target;
    }

    crtShaderMat.uniforms.uWarmup.value = warmupProgress;
    ledLensMat.emissiveIntensity = powerOn ? 2.4 : 0;
    crtSpillLight.intensity = powerOn ? 2.6 * Math.pow(warmupProgress, 1.4) : 0;
    return animating;
  };

  return {
    group,
    powerButtonHitTarget,
    videoCableExitLocal,
    powerInletLocal,
    setPowerState,
    update,
    isPowerOn: () => powerOn,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
