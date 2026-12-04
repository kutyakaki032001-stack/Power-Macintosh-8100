import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SCENE_LAYOUT } from './dimensions';
import { createPlatinumPlasticMaps, drawClassicRainbowApple } from './textures';

interface KeySpec {
  x: number; // local X relative to keyboard center
  z: number; // local Z relative to keyboard center
  w: number; // width in U (1U = 0.19)
  h?: number; // depth in U
  label: string;
  sub?: string;
  mod?: boolean;
  wear?: number;
}

/**
 * Generates the full 105-key Apple Extended Keyboard II layout + texture atlas.
 */
function buildKeyboardAtlasAndSpecs(maxAnisotropy: number): {
  specs: KeySpec[];
  atlasMap: THREE.CanvasTexture;
  atlasRough: THREE.CanvasTexture;
  atlasBump: THREE.CanvasTexture;
  cols: number;
  rows: number;
} {
  const U = 0.192;
  const specs: KeySpec[] = [];
  const addRow = (
    rowZ: number,
    startX: number,
    keys: Array<{ w?: number; label: string; sub?: string; mod?: boolean; wear?: number; gap?: number }>
  ) => {
    let cursorX = startX;
    for (const k of keys) {
      if (k.gap) cursorX += k.gap * U;
      const kw = k.w ?? 1;
      specs.push({
        x: cursorX + (kw * U) / 2,
        z: rowZ,
        w: kw,
        h: 1,
        label: k.label,
        sub: k.sub,
        mod: k.mod,
        wear: k.wear ?? 0.25,
      });
      cursorX += kw * U;
    }
  };

  const leftEdge = -2.28;
  // Function Row (Esc + F1..F15)
  addRow(-0.68, leftEdge, [
    { label: 'esc', mod: true },
    { gap: 0.5, label: 'F1', mod: true },
    { label: 'F2', mod: true },
    { label: 'F3', mod: true },
    { label: 'F4', mod: true },
    { gap: 0.4, label: 'F5', mod: true },
    { label: 'F6', mod: true },
    { label: 'F7', mod: true },
    { label: 'F8', mod: true },
    { gap: 0.4, label: 'F9', mod: true },
    { label: 'F10', mod: true },
    { label: 'F11', mod: true },
    { label: 'F12', mod: true },
    { gap: 0.35, label: 'F13', mod: true },
    { label: 'F14', mod: true },
    { label: 'F15', mod: true },
  ]);

  // Number Row
  addRow(-0.42, leftEdge, [
    { label: '`', sub: '~' },
    { label: '1', sub: '!' },
    { label: '2', sub: '@' },
    { label: '3', sub: '#' },
    { label: '4', sub: '$' },
    { label: '5', sub: '%' },
    { label: '6', sub: '^' },
    { label: '7', sub: '&' },
    { label: '8', sub: '*' },
    { label: '9', sub: '(' },
    { label: '0', sub: ')' },
    { label: '-', sub: '_' },
    { label: '=', sub: '+' },
    { w: 2, label: 'delete', mod: true, wear: 0.55 },
    { gap: 0.35, label: 'help', mod: true },
    { label: 'home', mod: true },
    { label: 'pg up', mod: true },
    { gap: 0.35, label: 'clear', mod: true },
    { label: '=', mod: true },
    { label: '/', mod: true },
    { label: '*', mod: true },
  ]);

  // QWERTY Row
  addRow(-0.22, leftEdge, [
    { w: 1.5, label: 'tab', mod: true },
    { label: 'Q', wear: 0.35 },
    { label: 'W', wear: 0.55 },
    { label: 'E', wear: 0.72 },
    { label: 'R', wear: 0.5 },
    { label: 'T', wear: 0.65 },
    { label: 'Y', wear: 0.3 },
    { label: 'U', wear: 0.35 },
    { label: 'I', wear: 0.45 },
    { label: 'O', wear: 0.5 },
    { label: 'P', wear: 0.35 },
    { label: '[', sub: '{' },
    { label: ']', sub: '}' },
    { w: 1.5, label: '\\', sub: '|' },
    { gap: 0.35, label: 'del', mod: true },
    { label: 'end', mod: true },
    { label: 'pg dn', mod: true },
    { gap: 0.35, label: '7' },
    { label: '8' },
    { label: '9' },
    { label: '-', mod: true },
  ]);

  // Home Row
  addRow(-0.02, leftEdge, [
    { w: 1.75, label: 'caps lock', mod: true },
    { label: 'A', wear: 0.65 },
    { label: 'S', wear: 0.62 },
    { label: 'D', wear: 0.55 },
    { label: 'F', wear: 0.45 },
    { label: 'G', wear: 0.3 },
    { label: 'H', wear: 0.4 },
    { label: 'J', wear: 0.4 },
    { label: 'K', wear: 0.3 },
    { label: 'L', wear: 0.48 },
    { label: ';', sub: ':' },
    { label: "'", sub: '"' },
    { w: 2.25, label: 'return', mod: true, wear: 0.7 },
    { gap: 3.7, label: '4' },
    { label: '5' },
    { label: '6' },
    { label: '+', mod: true },
  ]);

  // Z Row
  addRow(0.18, leftEdge, [
    { w: 2.25, label: 'shift', mod: true, wear: 0.5 },
    { label: 'Z', wear: 0.35 },
    { label: 'X', wear: 0.38 },
    { label: 'C', wear: 0.52 },
    { label: 'V', wear: 0.42 },
    { label: 'B', wear: 0.35 },
    { label: 'N', wear: 0.55 },
    { label: 'M', wear: 0.48 },
    { label: ',', sub: '<' },
    { label: '.', sub: '>' },
    { label: '/', sub: '?' },
    { w: 2.75, label: 'shift', mod: true },
    { gap: 1.35, label: '▲', mod: true },
    { gap: 1.35, label: '1' },
    { label: '2' },
    { label: '3' },
  ]);

  // Bottom Modifier + Spacebar Row
  addRow(0.38, leftEdge, [
    { w: 1.25, label: 'control', mod: true },
    { w: 1.25, label: 'option', mod: true },
    { w: 1.5, label: '⌘', mod: true, wear: 0.65 },
    { w: 6.25, label: '', wear: 0.92 }, // Spacebar
    { w: 1.5, label: '⌘', mod: true },
    { w: 1.25, label: 'option', mod: true },
    { w: 1.25, label: 'control', mod: true },
    { gap: 0.35, label: '◀', mod: true },
    { label: '▼', mod: true },
    { label: '▶', mod: true },
    { gap: 0.35, w: 2, label: '0' },
    { label: '.' },
  ]);

  // Tall 2U numpad enter key
  specs.push({
    x: leftEdge + 22.15 * U,
    z: 0.28,
    w: 1,
    h: 2,
    label: 'enter',
    mod: true,
    wear: 0.4,
  });

  // Build 12x9 texture atlas (108 cells, cellSize = 128px)
  const cols = 12;
  const rows = 9;
  const cell = 128;
  const aw = cols * cell;
  const ah = rows * cell;

  const cCan = document.createElement('canvas');
  cCan.width = aw;
  cCan.height = ah;
  const cCtx = cCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = aw;
  rCan.height = ah;
  const rCtx = rCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = aw;
  bCan.height = ah;
  const bCtx = bCan.getContext('2d')!;

  rCtx.fillStyle = 'rgb(138,138,138)';
  rCtx.fillRect(0, 0, aw, ah);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, aw, ah);

  specs.forEach((k, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = col * cell;
    const oy = row * cell;
    const wear = k.wear ?? 0.2;

    // Slight key-to-key aging variation (1994 ABS spacebar yellowing!)
    const isSpace = k.w > 4;
    const baseR = k.mod ? 186 : isSpace ? 216 : 213;
    const baseG = k.mod ? 180 : isSpace ? 204 : 206;
    const baseB = k.mod ? 165 : isSpace ? 174 : 190;

    cCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    cCtx.fillRect(ox, oy, cell, cell);

    // Subtle dished shading & edge grime
    const dishGrad = cCtx.createRadialGradient(
      ox + cell * 0.5,
      oy + cell * 0.52,
      8,
      ox + cell * 0.5,
      oy + cell * 0.52,
      cell * 0.55
    );
    dishGrad.addColorStop(0, `rgba(170, 152, 118, ${0.22 * wear})`);
    dishGrad.addColorStop(0.75, 'rgba(170, 152, 118, 0.04)');
    dishGrad.addColorStop(1, 'rgba(85, 78, 66, 0.22)');
    cCtx.fillStyle = dishGrad;
    cCtx.fillRect(ox, oy, cell, cell);

    // Worn finger shine in roughness map (darker = smoother/glossier)
    const rGrad = rCtx.createRadialGradient(
      ox + cell * 0.5,
      oy + cell * 0.52,
      6,
      ox + cell * 0.5,
      oy + cell * 0.52,
      cell * 0.45
    );
    const shineVal = Math.round(138 - wear * 72);
    rGrad.addColorStop(0, `rgb(${shineVal},${shineVal},${shineVal})`);
    rGrad.addColorStop(1, 'rgb(142,142,142)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(ox, oy, cell, cell);

    // Print crisp Apple Extended Keyboard II italic sans legend
    if (k.label) {
      cCtx.fillStyle = '#33302b';
      cCtx.textAlign = 'left';
      cCtx.textBaseline = 'top';
      if (k.sub) {
        cCtx.font = '600 26px "Plus Jakarta Sans", sans-serif';
        cCtx.fillText(k.sub, ox + 22, oy + 16);
        cCtx.font = '600 28px "Plus Jakarta Sans", sans-serif';
        cCtx.fillText(k.label, ox + 22, oy + 58);
      } else if (k.label.length <= 2) {
        cCtx.font = 'italic 600 34px "Plus Jakarta Sans", sans-serif';
        cCtx.fillText(k.label, ox + 22, oy + 20);
      } else {
        cCtx.font = 'italic 600 20px "Plus Jakarta Sans", sans-serif';
        cCtx.fillText(k.label, ox + 16, oy + 26);
      }
    }
  });

  const atlasMap = new THREE.CanvasTexture(cCan);
  atlasMap.colorSpace = THREE.SRGBColorSpace;
  atlasMap.anisotropy = Math.min(8, maxAnisotropy);
  atlasMap.needsUpdate = true;

  const atlasRough = new THREE.CanvasTexture(rCan);
  atlasRough.anisotropy = Math.min(8, maxAnisotropy);
  atlasRough.needsUpdate = true;

  const atlasBump = new THREE.CanvasTexture(bCan);
  atlasBump.anisotropy = Math.min(8, maxAnisotropy);
  atlasBump.needsUpdate = true;

  return { specs, atlasMap, atlasRough, atlasBump, cols, rows };
}

/**
 * Creates a single sculpted, tapered, subtly concave-dished keycap BufferGeometry
 * with its top face mapped to its atlas cell (col, row).
 */
function createSculptedKeycapGeometry(
  width: number,
  depth: number,
  height: number,
  col: number,
  row: number,
  cols: number,
  rows: number
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, 2, 1, 2);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;

  const u0 = (col + 0.06) / cols;
  const u1 = (col + 0.94) / cols;
  const v1 = 1 - (row + 0.06) / rows;
  const v0 = 1 - (row + 0.94) / rows;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ny = norm.getY(i);

    if (y > 0) {
      // Taper top face inward like real Cherry/Alps keycaps
      x *= 0.78;
      z *= 0.76;
      // Subtle cylindrical dish scoop across X
      if (Math.abs(x) < width * 0.15) {
        y -= 0.011;
      }
      pos.setXYZ(i, x, y, z);
    }

    if (ny > 0.7) {
      // Map top face UVs directly to its cell in the keycap atlas
      const localU = uv.getX(i);
      const localV = uv.getY(i);
      uv.setXY(i, u0 + localU * (u1 - u0), v0 + localV * (v1 - v0));
    } else {
      // Map sides to solid outer rim of cell (no legend bleed)
      uv.setXY(i, u0 + 0.02 / cols, v0 + 0.02 / rows);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds the Apple Extended Keyboard II badge strip texture */
function createKeyboardBadgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfc8b8';
  ctx.fillRect(0, 0, w, h);

  drawClassicRainbowApple(ctx, 34, 32, 34, 3501);

  ctx.fillStyle = '#47433c';
  ctx.font = 'italic 600 22px "Cormorant Garamond", Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Apple Extended Keyboard II', 66, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export interface PeripheralsBuildResult {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds the Apple Extended Keyboard II, Apple Desktop Bus Mouse II,
 * and gravity-draped ADB, AC Power, and M1212 Display video & power cables.
 */
export function buildPeripheralsAndCables(
  maxAnisotropy: number,
  towerGroup: THREE.Group,
  adbPortLocal: THREE.Vector3,
  powerInletLocal: THREE.Vector3,
  monitorPowerLocal: THREE.Vector3,
  avVideoPortLocal: THREE.Vector3,
  monitorGroup: THREE.Group,
  monitorVideoExitLocal: THREE.Vector3,
  monitorPowerInletLocal: THREE.Vector3
): PeripheralsBuildResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T) => {
    disposables.push(d);
    return d;
  };

  const group = new THREE.Group();
  group.name = 'ApplePeripheralsAndCables';

  const bodyMaps = createPlatinumPlasticMaps(maxAnisotropy, {
    seed: 901,
    topYellowing: 0.25,
    edgeGrime: 0.35,
    smudges: [{ x: 0.5, y: 0.85, r: 0.25, strength: 0.28 }],
  });
  track(bodyMaps.map);
  track(bodyMaps.roughnessMap);
  track(bodyMaps.bumpMap);

  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: bodyMaps.map,
      roughnessMap: bodyMaps.roughnessMap,
      bumpMap: bodyMaps.bumpMap,
      bumpScale: 0.004,
      roughness: 0.5,
      clearcoat: 0.14,
      clearcoatRoughness: 0.42,
    })
  );

  const darkWellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262421,
      roughness: 0.85,
    })
  );

  const cableBeigeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbcb5a5,
      roughness: 0.62,
      metalness: 0.02,
    })
  );

  const cableBlackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1918,
      roughness: 0.65,
      metalness: 0.05,
    })
  );

  // ============================================================================
  // 1. APPLE EXTENDED KEYBOARD II (M3501)
  // ============================================================================
  const kbGroup = new THREE.Group();
  kbGroup.position.set(
    SCENE_LAYOUT.keyboardPos.x,
    SCENE_LAYOUT.keyboardPos.y,
    SCENE_LAYOUT.keyboardPos.z
  );
  kbGroup.rotation.y = SCENE_LAYOUT.keyboardRotY;
  group.add(kbGroup);

  const kbTilt = new THREE.Group();
  kbTilt.position.set(0, 0.13, 0);
  kbTilt.rotation.x = 0.115; // Natural typing slope from rear flip-out feet
  kbGroup.add(kbTilt);

  // Main stepped chassis base
  const kbBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(4.82, 0.17, 1.92)),
    bodyMat
  );
  kbBase.castShadow = true;
  kbBase.receiveShadow = true;
  kbTilt.add(kbBase);

  // Upper rear deck overhang (above function keys)
  const kbTopDeck = new THREE.Mesh(
    track(new THREE.BoxGeometry(4.82, 0.08, 0.36)),
    bodyMat
  );
  kbTopDeck.position.set(0, 0.08, -0.78);
  kbTopDeck.castShadow = true;
  kbTilt.add(kbTopDeck);

  // Recessed dark key well
  const kbWell = new THREE.Mesh(
    track(new THREE.BoxGeometry(4.56, 0.04, 1.38)),
    darkWellMat
  );
  kbWell.position.set(0, 0.075, -0.05);
  kbTilt.add(kbWell);

  // Flip-out rear tilt feet (visible in Image 1!)
  for (const fx of [-1.85, 1.85]) {
    const leg = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.14, 0.22, 0.08)),
      bodyMat
    );
    leg.position.set(fx, 0.11, -0.78);
    leg.rotation.x = -0.15;
    leg.castShadow = true;
    kbGroup.add(leg);
  }

  // Top-left Apple Extended Keyboard II badge
  const kbBadgeTex = track(createKeyboardBadgeTexture(maxAnisotropy));
  const kbBadge = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1.12, 0.14)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: kbBadgeTex,
        roughness: 0.48,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    )
  );
  kbBadge.rotation.x = -Math.PI / 2;
  kbBadge.position.set(-1.68, 0.122, -0.82);
  kbTilt.add(kbBadge);

  // 3 Lock LEDs at top-right (Num, Caps, Scroll)
  for (let i = 0; i < 3; i++) {
    const led = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.045, 0.015, 0.024)),
      track(
        new THREE.MeshStandardMaterial({
          color: i === 0 ? 0x45df68 : 0x263228,
          emissive: i === 0 ? 0x28c848 : 0x000000,
          emissiveIntensity: i === 0 ? 1.2 : 0,
        })
      )
    );
    led.position.set(1.85 + i * 0.16, 0.122, -0.82);
    kbTilt.add(led);
  }

  // Merge all 105 sculpted keycaps with individual atlas UVs into one fast mesh
  const { specs, atlasMap, atlasRough, atlasBump, cols, rows } = buildKeyboardAtlasAndSpecs(maxAnisotropy);
  track(atlasMap);
  track(atlasRough);
  track(atlasBump);

  const keyGeos: THREE.BufferGeometry[] = [];
  const U = 0.192;
  specs.forEach((k, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const kw = k.w * U - 0.022;
    const kd = (k.h ?? 1) * U - 0.024;
    const g = createSculptedKeycapGeometry(kw, kd, 0.095, col, row, cols, rows);
    g.translate(k.x, 0.125, k.z);
    keyGeos.push(g);
  });

  const mergedKeysGeo = track(mergeGeometries(keyGeos, false));
  keyGeos.forEach((g) => g.dispose());

  const keyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: atlasMap,
      roughnessMap: atlasRough,
      bumpMap: atlasBump,
      bumpScale: 0.002,
      roughness: 0.56,
      clearcoat: 0.12,
      clearcoatRoughness: 0.35,
    })
  );
  const keysMesh = new THREE.Mesh(mergedKeysGeo, keyMat);
  keysMesh.castShadow = true;
  keysMesh.receiveShadow = true;
  kbTilt.add(keysMesh);

  // ============================================================================
  // 2. APPLE DESKTOP BUS MOUSE II (TEARDROP SINGLE-BUTTON BEIGE MOUSE)
  // ============================================================================
  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(
    SCENE_LAYOUT.mousePos.x,
    SCENE_LAYOUT.mousePos.y,
    SCENE_LAYOUT.mousePos.z
  );
  mouseGroup.rotation.y = SCENE_LAYOUT.mouseRotY;
  group.add(mouseGroup);

  const mouseBodyGeo = track(new THREE.SphereGeometry(0.32, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55));
  const mPos = mouseBodyGeo.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const x = mPos.getX(i);
    const y = mPos.getY(i);
    const z = mPos.getZ(i);
    // Elongate along Z and taper front slightly for authentic ADB Mouse II teardrop silhouette
    const zScaled = z * 1.52;
    const taper = zScaled < 0 ? 1 - Math.abs(zScaled) * 0.18 : 1 - zScaled * 0.06;
    mPos.setXYZ(i, x * 0.94 * taper, y * 0.85, zScaled);
  }
  mouseBodyGeo.computeVertexNormals();

  const mouseBody = new THREE.Mesh(mouseBodyGeo, bodyMat);
  mouseBody.position.y = 0.015;
  mouseBody.castShadow = true;
  mouseBody.receiveShadow = true;
  mouseGroup.add(mouseBody);

  // Single-button seam groove across front third
  const btnSeam = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.24, 0.006, 6, 22, Math.PI * 0.9)),
    darkWellMat
  );
  btnSeam.rotation.x = Math.PI / 2 - 0.16;
  btnSeam.rotation.z = Math.PI * 0.05;
  btnSeam.position.set(0, 0.23, -0.09);
  mouseGroup.add(btnSeam);

  // Small mouse Apple logo decal on palm rest
  const mLogoCan = document.createElement('canvas');
  mLogoCan.width = 128;
  mLogoCan.height = 128;
  const mCtx = mLogoCan.getContext('2d')!;
  mCtx.fillStyle = '#cfc8b8';
  mCtx.fillRect(0, 0, 128, 128);
  drawClassicRainbowApple(mCtx, 64, 64, 72, 2706);
  const mLogoTex = track(new THREE.CanvasTexture(mLogoCan));
  mLogoTex.colorSpace = THREE.SRGBColorSpace;
  const mLogo = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.068, 20)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mLogoTex,
        roughness: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    )
  );
  mLogo.rotation.x = -Math.PI / 2;
  mLogo.position.set(0, 0.235, 0.21);
  mouseGroup.add(mLogo);

  // ============================================================================
  // 3. GRAVITY-DRAPED REALISTIC CABLES
  // ============================================================================
  towerGroup.updateMatrixWorld(true);
  monitorGroup.updateMatrixWorld(true);
  const toWorld = (localPt: THREE.Vector3) => localPt.clone().applyMatrix4(towerGroup.matrixWorld);
  const toMonWorld = (localPt: THREE.Vector3) => localPt.clone().applyMatrix4(monitorGroup.matrixWorld);

  const adbWorld = toWorld(adbPortLocal);
  const acWorld = toWorld(powerInletLocal);
  const monAcWorld = toWorld(monitorPowerLocal);
  const avVidWorld = toWorld(avVideoPortLocal);
  const monVidExitWorld = toMonWorld(monitorVideoExitLocal);
  const monPowerInletWorld = toMonWorld(monitorPowerInletLocal);

  const addCable = (
    points: THREE.Vector3[],
    radius: number,
    mat: THREE.Material,
    tubularSegments = 48
  ) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = track(new THREE.TubeGeometry(curve, tubularSegments, radius, 10, false));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // A. Mouse -> Keyboard right-side ADB port
  const mouseExit = new THREE.Vector3(
    SCENE_LAYOUT.mousePos.x - 0.07,
    0.045,
    SCENE_LAYOUT.mousePos.z - 0.48
  );
  const kbRightPort = new THREE.Vector3(
    SCENE_LAYOUT.keyboardPos.x + 2.42,
    0.18,
    SCENE_LAYOUT.keyboardPos.z - 0.52
  );
  addCable(
    [
      mouseExit,
      new THREE.Vector3(mouseExit.x + 0.12, 0.026, mouseExit.z - 0.45),
      new THREE.Vector3(mouseExit.x - 0.25, 0.026, kbRightPort.z - 0.35),
      new THREE.Vector3(kbRightPort.x + 0.32, 0.032, kbRightPort.z - 0.14),
      kbRightPort,
    ],
    0.024,
    cableBeigeMat
  );

  // B. Keyboard left-side ADB port -> Power Mac Rear Mini-DIN 4 ADB port
  const kbLeftPort = new THREE.Vector3(
    SCENE_LAYOUT.keyboardPos.x - 2.42,
    0.18,
    SCENE_LAYOUT.keyboardPos.z - 0.52
  );
  addCable(
    [
      kbLeftPort,
      new THREE.Vector3(kbLeftPort.x - 0.35, 0.04, kbLeftPort.z - 0.15),
      new THREE.Vector3(-1.85, 0.026, 0.95),
      new THREE.Vector3(-2.72, 0.026, -0.55),
      new THREE.Vector3(-2.65, 0.03, -2.55),
      new THREE.Vector3(adbWorld.x - 0.35, 0.22, adbWorld.z - 0.55),
      new THREE.Vector3(adbWorld.x - 0.04, adbWorld.y - 0.08, adbWorld.z - 0.28),
      adbWorld,
    ],
    0.025,
    cableBeigeMat,
    64
  );

  // C. Main AC Power Cord (Rear IEC C14 inlet -> arcs down behind desk to floor)
  addCable(
    [
      acWorld,
      new THREE.Vector3(acWorld.x + 0.03, acWorld.y - 0.06, acWorld.z - 0.26),
      new THREE.Vector3(acWorld.x + 0.12, 1.35, acWorld.z - 0.62),
      new THREE.Vector3(acWorld.x + 0.18, 0.28, -3.45),
      new THREE.Vector3(acWorld.x + 0.22, -0.22, -4.02),
      new THREE.Vector3(acWorld.x + 0.24, -2.2, -4.15),
    ],
    0.036,
    cableBlackMat,
    48
  );

  // D. M1212 Monitor AC Power Cord (Power Mac monitor pass-through outlet -> M1212 IEC C14 inlet)
  const towerMonAcPlugGroup = new THREE.Group();
  towerMonAcPlugGroup.position.copy(monAcWorld);
  towerMonAcPlugGroup.rotation.y = SCENE_LAYOUT.towerRotY;
  const towerIecPlugBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.2, 0.14, 0.24)),
    cableBlackMat
  );
  towerIecPlugBody.position.set(0, 0, -0.08);
  towerIecPlugBody.castShadow = true;
  towerMonAcPlugGroup.add(towerIecPlugBody);
  group.add(towerMonAcPlugGroup);
  towerMonAcPlugGroup.updateMatrixWorld(true);
  const towerMonAcTail = new THREE.Vector3(0, 0, -0.2).applyMatrix4(towerMonAcPlugGroup.matrixWorld);

  const monAcPlugGroup = new THREE.Group();
  monAcPlugGroup.position.copy(monPowerInletWorld);
  monAcPlugGroup.rotation.y = SCENE_LAYOUT.monitorRotY;
  const monIecPlugBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.21, 0.145, 0.26)),
    cableBlackMat
  );
  monIecPlugBody.position.set(0, 0, -0.09);
  monIecPlugBody.castShadow = true;
  monAcPlugGroup.add(monIecPlugBody);
  group.add(monAcPlugGroup);
  monAcPlugGroup.updateMatrixWorld(true);
  const monAcPlugTail = new THREE.Vector3(0, -0.01, -0.2).applyMatrix4(monAcPlugGroup.matrixWorld);

  addCable(
    [
      towerMonAcTail,
      new THREE.Vector3(towerMonAcTail.x - 0.02, towerMonAcTail.y - 0.08, towerMonAcTail.z - 0.24),
      new THREE.Vector3(-0.35, 0.85, -3.12),
      new THREE.Vector3(0.45, 0.038, -3.18),
      new THREE.Vector3(monAcPlugTail.x - 0.25, 0.042, monAcPlugTail.z - 0.42),
      new THREE.Vector3(monAcPlugTail.x, monAcPlugTail.y - 0.08, monAcPlugTail.z - 0.16),
      monAcPlugTail,
    ],
    0.032,
    cableBlackMat,
    56
  );

  // E. M1212 Captive Light-Grey Video Cable -> Grey DB-15 Connector w/ 2 Thumbscrews at Power Mac AV Port
  const db15Group = new THREE.Group();
  db15Group.position.copy(avVidWorld);
  db15Group.rotation.y = SCENE_LAYOUT.towerRotY;
  const db15Mat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2bbb0,
      roughness: 0.52,
      metalness: 0.04,
    })
  );
  const thumbscrewMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa8a196,
      roughness: 0.42,
      metalness: 0.35,
    })
  );

  // Note: Power Mac rear video port is oriented vertically along Y on the left I/O column
  const db15Hood = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.11, 0.24, 0.18)),
    db15Mat
  );
  db15Hood.position.set(0, 0, -0.08);
  db15Hood.castShadow = true;
  db15Group.add(db15Hood);

  const db15Boot = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.036, 0.048, 0.1, 12)),
    db15Mat
  );
  db15Boot.rotation.x = Math.PI / 2;
  db15Boot.position.set(0, 0, -0.2);
  db15Group.add(db15Boot);

  // Two knurled thumbscrews flanking the DB-15 connector hood
  for (const sy of [-0.145, 0.145]) {
    const shaft = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 10)),
      thumbscrewMat
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, sy, -0.09);
    db15Group.add(shaft);

    const knob = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.03, 0.03, 0.065, 14)),
      thumbscrewMat
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0, sy, -0.175);
    db15Group.add(knob);
  }
  group.add(db15Group);
  db15Group.updateMatrixWorld(true);
  const db15ExitWorld = new THREE.Vector3(0, 0, -0.24).applyMatrix4(db15Group.matrixWorld);

  addCable(
    [
      monVidExitWorld,
      new THREE.Vector3(monVidExitWorld.x, monVidExitWorld.y - 0.1, monVidExitWorld.z - 0.22),
      new THREE.Vector3(monVidExitWorld.x + 0.15, 0.042, monVidExitWorld.z - 0.55),
      new THREE.Vector3(0.45, 0.038, -2.92),
      new THREE.Vector3(db15ExitWorld.x + 0.45, 0.18, db15ExitWorld.z - 0.55),
      new THREE.Vector3(db15ExitWorld.x + 0.06, db15ExitWorld.y - 0.05, db15ExitWorld.z - 0.18),
      db15ExitWorld,
    ],
    0.034,
    db15Mat,
    60
  );

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
