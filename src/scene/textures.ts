import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/** Deterministic fast hash PRNG (Mulberry32) */
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2d(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise2d(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy, seed);
  const b = hash2d(ix + 1, iy, seed);
  const c = hash2d(ix, iy + 1, seed);
  const d = hash2d(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2d(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * smoothNoise2d(x * freq, y * freq, seed + i * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws the iconic 1977–1998 Apple rainbow bitten apple vector shape via SVG-equivalent
 * cubic Bezier curves clipped into 6 horizontal stripes (green, yellow, orange, red, purple, blue),
 * with subtle 1994 screen-print wear.
 */
export function drawClassicRainbowApple(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  wearSeed = 17
) {
  ctx.save();
  // Normalized coordinate system: [-50..50] x [-58..55]
  const scale = size / 110;
  ctx.translate(centerX, centerY);
  ctx.scale(scale, scale);

  // Build vector path for the apple body + detached leaf
  const path = new Path2D();
  // Leaf (top-right leaning)
  path.moveTo(2, -32);
  path.bezierCurveTo(2, -45, 13, -55, 25, -56);
  path.bezierCurveTo(26, -43, 15, -32, 2, -32);
  path.closePath();

  // Apple body (clockwise starting at top center cleft)
  path.moveTo(0, -24);
  // Top-right lobe
  path.bezierCurveTo(9, -29, 25, -29, 36, -18);
  // Outer right curve down to bite top
  path.bezierCurveTo(39, -15, 41, -12, 42, -9);
  // The iconic circular bite on the right side
  path.bezierCurveTo(26, -7, 25, 14, 43, 19);
  // Lower right lobe down to bottom right
  path.bezierCurveTo(40, 31, 31, 46, 20, 48);
  path.bezierCurveTo(13, 49, 8, 44, 0, 44);
  // Bottom-left lobe
  path.bezierCurveTo(-8, 44, -13, 49, -20, 48);
  path.bezierCurveTo(-32, 46, -44, 24, -44, 2);
  // Left curve up to top-left lobe
  path.bezierCurveTo(-44, -18, -30, -29, -16, -29);
  path.bezierCurveTo(-8, -29, -4, -24, 0, -24);
  path.closePath();

  // Clip to Apple silhouette & paint the 6 rainbow bands
  ctx.save();
  ctx.clip(path);
  const stripes: Array<{ y0: number; y1: number; color: string }> = [
    { y0: -58, y1: -11, color: '#61bb46' }, // Green (leaf + top lobes)
    { y0: -11, y1: 1, color: '#fdb827' }, // Yellow
    { y0: 1, y1: 13, color: '#f5821f' }, // Orange
    { y0: 13, y1: 25, color: '#e03a3e' }, // Red
    { y0: 25, y1: 37, color: '#963d97' }, // Purple
    { y0: 37, y1: 52, color: '#009ddc' }, // Blue
  ];
  for (const s of stripes) {
    ctx.fillStyle = s.color;
    ctx.fillRect(-52, s.y0, 104, s.y1 - s.y0 + 0.6);
  }

  // Subtle ink wear / matte print texture inside the apple
  const rng = createRng(wearSeed);
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(210,203,188,0.16)' : 'rgba(25,22,18,0.08)';
    ctx.fillRect(-46 + rng() * 92, -56 + rng() * 108, 1.8, 1.8);
  }
  ctx.restore();

  // Crisp subtle ink edge
  ctx.strokeStyle = 'rgba(42,39,34,0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke(path);
  ctx.restore();
}

export interface PlasticTextureOptions {
  width?: number;
  height?: number;
  seed: number;
  /** Subtle warm yellowing gradient near top (0..1) */
  topYellowing?: number;
  /** Grime/dust darkening along outer perimeter seams (0..1) */
  edgeGrime?: number;
  /** Finger smudge zones [{x, y, r, strength}] in normalized [0..1] UV coords */
  smudges?: Array<{ x: number; y: number; r: number; strength: number }>;
  /** Custom foreground graphic overlay (logos, labels, icons) */
  overlay?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  baseHex?: [number, number, number];
}

/**
 * Generates realistic 1994 Apple platinum-beige ABS plastic PBR texture maps:
 * - orange-peel molding grain
 * - micro scratches & scuffs
 * - uneven aging/yellowing & seam dirt
 * - finger smudges (darker albedo + lower roughness sheen)
 */
export function createPlatinumPlasticMaps(
  maxAnisotropy: number,
  opts: PlasticTextureOptions
): PbrTextureSet {
  const w = opts.width ?? 512;
  const h = opts.height ?? 512;
  const baseRgb = opts.baseHex ?? [207, 200, 184]; // Warm mid-90s Apple platinum beige
  const topYellow = opts.topYellowing ?? 0.25;
  const edgeGrime = opts.edgeGrime ?? 0.35;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);

  const smudges = opts.smudges ?? [];

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const edgeV = Math.min(v, 1 - v);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const edgeU = Math.min(u, 1 - u);
      const minEdge = Math.min(edgeU, edgeV);

      // Large-scale plastic aging & uneven yellowing
      const macro = fbm2d(u * 4.5, v * 4.5, opts.seed, 3);
      // Medium-scale subtle mottled color variation
      const mottle = fbm2d(u * 14, v * 14, opts.seed + 331, 3);
      // Fine injection-molded ABS orange-peel grain
      const peel = smoothNoise2d(u * 115, v * 115, opts.seed + 719);
      const microGrain = hash2d(x, y, opts.seed + 997);

      // Yellowing factor (warmer & slightly darker amber shift)
      const yellowAmt =
        topYellow * Math.pow(1 - v, 1.35) * (0.65 + 0.5 * macro) +
        0.08 * (macro - 0.5);

      // Subtle warm dusty grime inside perimeter bevels (thin & soft, never a dark stripe)
      const grimeMask =
        edgeGrime *
        Math.exp(-minEdge * 74) *
        (0.5 + 0.8 * smoothNoise2d(u * 34, v * 34, opts.seed + 503));

      // Smudge masks (slightly oilier/shinier + darker)
      let smudgeVal = 0;
      for (let s = 0; s < smudges.length; s++) {
        const sm = smudges[s];
        const dx = (u - sm.x) / sm.r;
        const dy = (v - sm.y) / sm.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.8) {
          smudgeVal += sm.strength * Math.exp(-d2 * 2.2) * (0.7 + 0.3 * mottle);
        }
      }

      const grainDelta = (peel - 0.5) * 6 + (microGrain - 0.5) * 4 + (mottle - 0.5) * 7;

      let r = baseRgb[0] + grainDelta + yellowAmt * 11 - grimeMask * 18 - smudgeVal * 18;
      let g = baseRgb[1] + grainDelta + yellowAmt * 3 - grimeMask * 20 - smudgeVal * 19;
      let b = baseRgb[2] + grainDelta - yellowAmt * 18 - grimeMask * 23 - smudgeVal * 21;

      r = Math.max(0, Math.min(255, r));
      g = Math.max(0, Math.min(255, g));
      b = Math.max(0, Math.min(255, b));

      const idx = (y * w + x) * 4;
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      // Roughness: base ~0.44 (112/255), slightly rougher in grime/dust, smoother on oily smudges
      let rough =
        112 +
        (peel - 0.5) * 26 +
        (macro - 0.5) * 18 +
        grimeMask * 85 -
        smudgeVal * 52;
      rough = Math.max(45, Math.min(240, rough));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      // Bump: orange peel + tiny grain
      let bump = 128 + (peel - 0.5) * 55 + (microGrain - 0.5) * 24 - grimeMask * 16;
      bump = Math.max(0, Math.min(255, bump));
      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Micro-scratches & faint scuffs across color, roughness, and bump
  const rng = createRng(opts.seed + 4242);
  const scratchCount = Math.round((w * h) / 4800);
  for (let i = 0; i < scratchCount; i++) {
    const sx = rng() * w;
    const sy = rng() * h;
    const len = 6 + rng() * 34;
    const ang = rng() * Math.PI * 2;
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len;
    const dark = rng() > 0.4;

    cCtx.strokeStyle = dark ? 'rgba(65, 60, 52, 0.08)' : 'rgba(242, 238, 228, 0.09)';
    cCtx.lineWidth = 0.6 + rng() * 0.9;
    cCtx.beginPath();
    cCtx.moveTo(sx, sy);
    cCtx.lineTo(ex, ey);
    cCtx.stroke();

    rCtx.strokeStyle = dark ? 'rgba(180, 180, 180, 0.25)' : 'rgba(75, 75, 75, 0.25)';
    rCtx.lineWidth = cCtx.lineWidth;
    rCtx.beginPath();
    rCtx.moveTo(sx, sy);
    rCtx.lineTo(ex, ey);
    rCtx.stroke();

    bCtx.strokeStyle = 'rgba(70, 70, 70, 0.35)';
    bCtx.lineWidth = cCtx.lineWidth;
    bCtx.beginPath();
    bCtx.moveTo(sx, sy);
    bCtx.lineTo(ex, ey);
    bCtx.stroke();
  }

  // Soft scuff clouds
  for (let i = 0; i < 8; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    const rad = 12 + rng() * 26;
    const grad = cCtx.createRadialGradient(cx, cy, 1, cx, cy, rad);
    grad.addColorStop(0, 'rgba(92, 86, 75, 0.065)');
    grad.addColorStop(1, 'rgba(92, 86, 75, 0)');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    cCtx.fill();
  }

  if (opts.overlay) {
    opts.overlay(cCtx, w, h);
  }

  return {
    map: finalizeTexture(colorCanvas, true, maxAnisotropy),
    roughnessMap: finalizeTexture(roughCanvas, false, maxAnisotropy),
    bumpMap: finalizeTexture(bumpCanvas, false, maxAnisotropy),
  };
}

/**
 * Front Lower Door texture featuring:
 * - "PowerPC" bold italic sans badge near upper center
 * - 6-stripe SVG bitten Apple logo near bottom center
 * - "Power Macintosh" / "8100/80AV" in two lines of horizontally condensed Cormorant Garamond
 */
export function createFrontDoorMaps(maxAnisotropy: number): PbrTextureSet {
  return createPlatinumPlasticMaps(maxAnisotropy, {
    width: 1024,
    height: 1024,
    seed: 1994,
    topYellowing: 0.12,
    edgeGrime: 0.42,
    smudges: [
      { x: 0.5, y: 0.12, r: 0.14, strength: 0.35 },
      { x: 0.85, y: 0.55, r: 0.15, strength: 0.42 },
      { x: 0.48, y: 0.82, r: 0.16, strength: 0.28 },
    ],
    overlay: (ctx, w, h) => {
      // 1. "PowerPC" bold italic sans badge (~20% from top of lower door)
      ctx.save();
      ctx.translate(w * 0.5, h * 0.195);
      ctx.transform(1, 0, -0.22, 1, 0, 0); // Authentic italic slant
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#3f3d39';
      ctx.font = '700 44px "Plus Jakarta Sans", "Arial", sans-serif';
      ctx.fillText('PowerPC', 0, 0);
      // Slight subtle screen-printed highlight shadow
      ctx.fillStyle = 'rgba(255,252,245,0.12)';
      ctx.fillText('PowerPC', 1, 1);
      ctx.restore();

      // 2. Rainbow Apple logo near bottom center (~75% down)
      drawClassicRainbowApple(ctx, w * 0.5, h * 0.755, 68, 8100);

      // 3. Two-line condensed Garamond: "Power Macintosh" / "8100/80AV"
      ctx.save();
      ctx.translate(w * 0.5, h * 0.845);
      ctx.scale(0.75, 1.0); // Horizontally squeezed to match ITC Garamond Light Condensed
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#47433d';
      ctx.font = '500 50px "Cormorant Garamond", "EB Garamond", Georgia, serif';
      ctx.fillText('Power Macintosh', 0, 0);
      ctx.font = '500 42px "Cormorant Garamond", "EB Garamond", Georgia, serif';
      ctx.fillText('8100/80AV', 0, 44);
      ctx.restore();
    },
  });
}

/**
 * Rear Regulatory Label Sticker (aged off-white adhesive label with Apple mark,
 * model/voltage ratings, FCC/UL/CSA/GS/CE compliance emblems)
 */
export function createRearRegulatoryStickerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Aged paper/vinyl label background
  ctx.fillStyle = '#ddd7c9';
  ctx.fillRect(0, 0, w, h);

  const rng = createRng(5512);
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(130,120,100,0.06)' : 'rgba(255,252,245,0.08)';
    ctx.fillRect(rng() * w, rng() * h, 2 + rng() * 4, 2 + rng() * 4);
  }

  // Slight edge adhesive yellowing
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, h);
  edgeGrad.addColorStop(0, 'rgba(148,132,102,0.18)');
  edgeGrad.addColorStop(0.08, 'rgba(148,132,102,0)');
  edgeGrad.addColorStop(0.92, 'rgba(148,132,102,0)');
  edgeGrad.addColorStop(1, 'rgba(148,132,102,0.22)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle monochrome Apple logo top-left
  ctx.save();
  ctx.translate(64, 58);
  ctx.scale(0.32, 0.32);
  ctx.fillStyle = '#4f4c46';
  ctx.beginPath();
  ctx.moveTo(2, -32);
  ctx.bezierCurveTo(2, -45, 13, -55, 25, -56);
  ctx.bezierCurveTo(26, -43, 15, -32, 2, -32);
  ctx.moveTo(0, -24);
  ctx.bezierCurveTo(9, -29, 25, -29, 36, -18);
  ctx.bezierCurveTo(39, -15, 41, -12, 42, -9);
  pathForAppleBody(ctx);
  ctx.fill();
  ctx.restore();

  // Model & rating text blocks
  ctx.fillStyle = '#403d38';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Apple Computer, Inc.', 48, 108);
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.fillText('Power Macintosh 8100/80AV', 48, 134);
  ctx.fillText('Model Number: M1596', 48, 158);
  ctx.fillText('100-240V~  50-60Hz  4.0-2.0A', 48, 190);
  ctx.fillText('Assembled in Ireland / USA', 48, 214);

  // Center FCC & regulatory text block
  ctx.font = '400 13px "Plus Jakarta Sans", sans-serif';
  const lines = [
    'This device complies with Part 15 of the FCC Rules.',
    'Operation is subject to the following two conditions:',
    '(1) This device may not cause harmful interference, and',
    '(2) this device must accept any interference received,',
    'including interference that may cause undesired operation.',
    'Tested To Comply With FCC Standards — Class B',
    'CAN ICES-3 (B)/NMB-3(B)  ·  EN 55022  ·  UL 1950',
  ];
  lines.forEach((line, idx) => {
    ctx.fillText(line, 330, 128 + idx * 21);
  });

  // Right-side certification badges (UL, CSA, VDE/GS, CE)
  ctx.strokeStyle = '#403d38';
  ctx.lineWidth = 2.5;
  const badges = [
    { x: 745, y: 125, label: 'UL' },
    { x: 808, y: 125, label: 'SA' },
    { x: 872, y: 125, label: 'VDE' },
    { x: 938, y: 125, label: 'FC' },
  ];
  for (const b of badges) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x, b.y);
  }
  ctx.textAlign = 'left';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('GS', 808, 185);
  ctx.fillText('CE', 886, 185);

  // Subtle hairline border
  ctx.strokeStyle = 'rgba(70,64,55,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  return finalizeTexture(canvas, true, maxAnisotropy);
}

function pathForAppleBody(ctx: CanvasRenderingContext2D) {
  ctx.bezierCurveTo(26, -7, 25, 14, 43, 19);
  ctx.bezierCurveTo(40, 31, 31, 46, 20, 48);
  ctx.bezierCurveTo(13, 49, 8, 44, 0, 44);
  ctx.bezierCurveTo(-8, 44, -13, 49, -20, 48);
  ctx.bezierCurveTo(-32, 46, -44, 24, -44, 2);
  ctx.bezierCurveTo(-44, -18, -30, -29, -16, -29);
  ctx.bezierCurveTo(-8, -29, -4, -24, 0, -24);
}

/**
 * Rear vertical serial barcode sticker (bottom-right of rear panel)
 */
export function createBarcodeStickerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ded8ca';
  ctx.fillRect(0, 0, w, h);

  const rng = createRng(8842);
  // Subtle paper wear
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = 'rgba(100,92,76,0.07)';
    ctx.fillRect(rng() * w, rng() * h, 2, 2);
  }

  // Draw vertical barcode bars (bars run horizontally across Y)
  ctx.fillStyle = '#24221f';
  let y = 76;
  while (y < h - 84) {
    const barH = 2 + Math.floor(rng() * 7);
    const gap = 2 + Math.floor(rng() * 6);
    ctx.fillRect(72, y, 128, barH);
    y += barH + gap;
  }

  // Rotated serial string beside the barcode
  ctx.save();
  ctx.translate(46, h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#33302c';
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.fillText('S/N XB42811G34M  ·  M1596', 0, 0);
  ctx.restore();

  ctx.strokeStyle = 'rgba(80,74,64,0.3)';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  return finalizeTexture(canvas, true, maxAnisotropy);
}

/**
 * Brushed/galvanized metal texture set for rear I/O shields, screws, expansion covers, and brass.
 */
export function createBrushedMetalMaps(
  maxAnisotropy: number,
  baseRgb: [number, number, number] = [165, 166, 164],
  seed = 301
): PbrTextureSet {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = size;
  bCan.height = size;
  const bCtx = bCan.getContext('2d')!;

  const rng = createRng(seed);
  cCtx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(96,96,96)';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, size, size);

  // Fine directional brushing
  for (let i = 0; i < 650; i++) {
    const y = rng() * size;
    const x = rng() * size;
    const len = 25 + rng() * 110;
    const bright = rng() > 0.5;
    cCtx.strokeStyle = bright ? 'rgba(255,255,255,0.08)' : 'rgba(20,22,24,0.09)';
    cCtx.lineWidth = 0.7 + rng() * 0.8;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + len, y + (rng() - 0.5) * 1.5);
    cCtx.stroke();

    rCtx.strokeStyle = bright ? 'rgba(65,65,65,0.2)' : 'rgba(140,140,140,0.2)';
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + len, y);
    rCtx.stroke();

    bCtx.strokeStyle = bright ? 'rgba(155,155,155,0.25)' : 'rgba(100,100,100,0.25)';
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + len, y);
    bCtx.stroke();
  }

  // Tiny scratches
  for (let i = 0; i < 35; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const a = rng() * Math.PI * 2;
    const l = 6 + rng() * 18;
    cCtx.strokeStyle = 'rgba(40,42,45,0.16)';
    cCtx.lineWidth = 0.8;
    cCtx.beginPath();
    cCtx.moveTo(sx, sy);
    cCtx.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l);
    cCtx.stroke();
  }

  return {
    map: finalizeTexture(cCan, true, maxAnisotropy, 1, 1),
    roughnessMap: finalizeTexture(rCan, false, maxAnisotropy, 1, 1),
    bumpMap: finalizeTexture(bCan, false, maxAnisotropy, 1, 1),
  };
}

/**
 * Generates an individual keycap top texture with Apple Extended Keyboard II
 * italic/sans legend, subtle yellowing, and finger-shine wear.
 */
export function createKeycapTopTexture(
  legend: string,
  subLegend: string | undefined,
  isModifier: boolean,
  wearLevel: number,
  maxAnisotropy: number,
  seed: number
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const rng = createRng(seed);
  const baseR = isModifier ? 185 : 211;
  const baseG = isModifier ? 178 : 204;
  const baseB = isModifier ? 162 : 186;

  // Subtle yellowing & finger polish in center
  ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
  ctx.fillRect(0, 0, size, size);

  if (wearLevel > 0) {
    const g = ctx.createRadialGradient(size * 0.5, size * 0.54, 6, size * 0.5, size * 0.54, size * 0.48);
    g.addColorStop(0, `rgba(168, 152, 120, ${0.22 * wearLevel})`);
    g.addColorStop(1, 'rgba(168, 152, 120, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Fine PBT keycap texture speckles
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.035)';
    ctx.fillRect(rng() * size, rng() * size, 1.5, 1.5);
  }

  // Edge grime
  ctx.strokeStyle = 'rgba(95,88,74,0.18)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, size - 6, size - 6);

  if (legend) {
    ctx.fillStyle = '#383530';
    ctx.textBaseline = 'top';
    if (subLegend) {
      ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(subLegend, 18, 16);
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(legend, 18, 56);
    } else if (legend.length <= 2) {
      ctx.font = 'italic 600 34px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(legend, 18, 18);
    } else {
      ctx.font = 'italic 600 21px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(legend, 14, 22);
    }
  }

  return finalizeTexture(canvas, true, maxAnisotropy);
}

/**
 * Wooden Desk PBR Texture Set (warm 90s oak/walnut veneer with grain planks,
 * fine surface scratches, worn edge near keyboard, and faint coffee mug ring stain).
 */
export function createWoodDeskMaps(maxAnisotropy: number): PbrTextureSet {
  const w = 1024;
  const h = 1024;
  const cCan = document.createElement('canvas');
  cCan.width = w;
  cCan.height = h;
  const cCtx = cCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = w;
  rCan.height = h;
  const rCtx = rCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = w;
  bCan.height = h;
  const bCtx = bCan.getContext('2d')!;

  const cImg = cCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    // 6 horizontal laminated wood strips across desk depth
    const plankIdx = Math.floor(v * 6);
    const plankEdge = Math.abs((v * 6) % 1 - 0.5) * 2;
    const plankShift = hash2d(plankIdx, 11, 77) * 14 - 7;
    const seamDark = plankEdge > 0.982 ? 0.25 : 0;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const warp = fbm2d(u * 2.5 + plankIdx * 1.7, v * 12, 412, 3);
      const grain = Math.sin((v * 70 + warp * 8.5 + plankIdx * 3.1) * Math.PI);
      const fineFiber = smoothNoise2d(u * 140, v * 16, 911);

      const val = grain * 10 + (fineFiber - 0.5) * 14 + plankShift - seamDark * 48;
      // Rich warm medium oak/walnut
      const r = Math.max(0, Math.min(255, 112 + val));
      const g = Math.max(0, Math.min(255, 76 + val * 0.78));
      const b = Math.max(0, Math.min(255, 48 + val * 0.55));

      const idx = (y * w + x) * 4;
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      // Satin-matte worn varnish roughness
      const rough = Math.max(60, Math.min(220, 138 + (fineFiber - 0.5) * 35 - grain * 14 + seamDark * 70));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      const bump = Math.max(0, Math.min(255, 128 + grain * 26 + (fineFiber - 0.5) * 22 - seamDark * 90));
      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // Faint coffee mug ring stain near front-right
  cCtx.save();
  cCtx.strokeStyle = 'rgba(42, 24, 14, 0.24)';
  cCtx.lineWidth = 4.5;
  cCtx.beginPath();
  cCtx.arc(w * 0.84, h * 0.72, 34, 0, Math.PI * 1.85);
  cCtx.stroke();
  cCtx.strokeStyle = 'rgba(42, 24, 14, 0.12)';
  cCtx.lineWidth = 9;
  cCtx.beginPath();
  cCtx.arc(w * 0.84, h * 0.72, 33, 0, Math.PI * 2);
  cCtx.stroke();
  cCtx.restore();

  // Worn lighter area where wrists rest in front of keyboard
  const wearGrad = cCtx.createRadialGradient(w * 0.58, h * 0.86, 15, w * 0.58, h * 0.86, 150);
  wearGrad.addColorStop(0, 'rgba(165, 124, 84, 0.14)');
  wearGrad.addColorStop(1, 'rgba(165, 124, 84, 0)');
  cCtx.fillStyle = wearGrad;
  cCtx.fillRect(0, 0, w, h);

  // Scratches
  const rng = createRng(6219);
  for (let i = 0; i < 95; i++) {
    const sx = rng() * w;
    const sy = rng() * h;
    const len = 10 + rng() * 55;
    const a = (rng() - 0.5) * 0.8;
    cCtx.strokeStyle = rng() > 0.35 ? 'rgba(45,28,16,0.16)' : 'rgba(180,145,105,0.14)';
    cCtx.lineWidth = 0.8 + rng() * 1.1;
    cCtx.beginPath();
    cCtx.moveTo(sx, sy);
    cCtx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
    cCtx.stroke();
  }

  return {
    map: finalizeTexture(cCan, true, maxAnisotropy),
    roughnessMap: finalizeTexture(rCan, false, maxAnisotropy),
    bumpMap: finalizeTexture(bCan, false, maxAnisotropy),
  };
}

/**
 * 90s Teen Bedroom Wallpaper PBR Maps: muted warm-sage/taupe subtle vertical texture
 * with corner AO darkening, minor scuffs, and plaster bumps.
 */
export function createBedroomWallMaps(maxAnisotropy: number): PbrTextureSet {
  const w = 512;
  const h = 512;
  const cCan = document.createElement('canvas');
  cCan.width = w;
  cCan.height = h;
  const cCtx = cCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = w;
  rCan.height = h;
  const rCtx = rCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = w;
  bCan.height = h;
  const bCtx = bCan.getContext('2d')!;

  const cImg = cCtx.createImageData(w, h);
  const rImg = rCtx.createImageData(w, h);
  const bImg = bCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    // Ambient occlusion darkening toward floor and ceiling
    const aoVert = 1 - 0.32 * Math.pow(Math.abs(v - 0.5) * 2, 2.5);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const aoHoriz = 1 - 0.24 * Math.pow(Math.abs(u - 0.5) * 2, 2.8);
      const stripe = Math.sin(u * Math.PI * 2 * 18) * 3.5;
      const plaster = fbm2d(u * 18, v * 18, 222, 4);
      const fine = hash2d(x, y, 108) - 0.5;

      const ao = aoVert * aoHoriz;
      const r = Math.max(0, Math.min(255, (108 + stripe + (plaster - 0.5) * 20 + fine * 8) * ao));
      const g = Math.max(0, Math.min(255, (104 + stripe + (plaster - 0.5) * 18 + fine * 8) * ao));
      const b = Math.max(0, Math.min(255, (94 + stripe * 0.8 + (plaster - 0.5) * 16 + fine * 7) * ao));

      const idx = (y * w + x) * 4;
      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = b;
      cImg.data[idx + 3] = 255;

      const rough = Math.max(150, Math.min(250, 210 + (plaster - 0.5) * 40));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      const bump = Math.max(0, Math.min(255, 128 + (plaster - 0.5) * 55 + stripe * 3));
      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: finalizeTexture(cCan, true, maxAnisotropy),
    roughnessMap: finalizeTexture(rCan, false, maxAnisotropy),
    bumpMap: finalizeTexture(bCan, false, maxAnisotropy),
  };
}

/**
 * Woven 90s bedroom carpet texture
 */
export function createCarpetMaps(maxAnisotropy: number): PbrTextureSet {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = size;
  bCan.height = size;
  const bCtx = bCan.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tuft = ((x % 4 < 2) !== (y % 4 < 2)) ? 1 : -1;
      const n = hash2d(x, y, 701) - 0.5;
      const m = fbm2d((x / size) * 8, (y / size) * 8, 703, 3) - 0.5;
      const idx = (y * size + x) * 4;
      const delta = tuft * 7 + n * 16 + m * 14;
      cImg.data[idx] = Math.max(0, Math.min(255, 52 + delta));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, 50 + delta));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, 54 + delta));
      cImg.data[idx + 3] = 255;

      rImg.data[idx] = 238;
      rImg.data[idx + 1] = 238;
      rImg.data[idx + 2] = 238;
      rImg.data[idx + 3] = 255;

      const b = Math.max(0, Math.min(255, 128 + tuft * 38 + n * 40));
      bImg.data[idx] = b;
      bImg.data[idx + 1] = b;
      bImg.data[idx + 2] = b;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: finalizeTexture(cCan, true, maxAnisotropy, 6, 6),
    roughnessMap: finalizeTexture(rCan, false, maxAnisotropy, 6, 6),
    bumpMap: finalizeTexture(bCan, false, maxAnisotropy, 6, 6),
  };
}

/**
 * Woven linen fabric texture for the crystal desk lamp shade
 */
export function createLinenShadeMaps(maxAnisotropy: number): PbrTextureSet {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = size;
  bCan.height = size;
  const bCtx = bCan.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin((x / size) * Math.PI * 2 * 48);
      const weft = Math.sin((y / size) * Math.PI * 2 * 48);
      const pleat = Math.sin((x / size) * Math.PI * 2 * 16) * 8;
      const weave = (warp + weft) * 6;
      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.max(0, Math.min(255, 232 + weave + pleat));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, 212 + weave + pleat * 0.9));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, 176 + weave + pleat * 0.7));
      cImg.data[idx + 3] = 255;

      rImg.data[idx] = 215;
      rImg.data[idx + 1] = 215;
      rImg.data[idx + 2] = 215;
      rImg.data[idx + 3] = 255;

      const b = Math.max(0, Math.min(255, 128 + weave * 3 + pleat * 3));
      bImg.data[idx] = b;
      bImg.data[idx + 1] = b;
      bImg.data[idx + 2] = b;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: finalizeTexture(cCan, true, maxAnisotropy, 3, 1),
    roughnessMap: finalizeTexture(rCan, false, maxAnisotropy, 3, 1),
    bumpMap: finalizeTexture(bCan, false, maxAnisotropy, 3, 1),
  };
}

/** Soft radial caustic light ring projected onto the desk around the crystal lamp base */
export function createCausticPoolTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.49);
  baseGrad.addColorStop(0, 'rgba(255, 200, 115, 0)');
  baseGrad.addColorStop(0.28, 'rgba(255, 215, 145, 0.34)');
  baseGrad.addColorStop(0.55, 'rgba(255, 185, 95, 0.18)');
  baseGrad.addColorStop(1, 'rgba(255, 175, 85, 0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Fluted refraction caustic petals
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    const petal = ctx.createRadialGradient(0, size * 0.27, 1, 0, size * 0.27, size * 0.1);
    petal.addColorStop(0, 'rgba(255, 236, 188, 0.32)');
    petal.addColorStop(1, 'rgba(255, 210, 140, 0)');
    ctx.fillStyle = petal;
    ctx.beginPath();
    ctx.ellipse(0, size * 0.27, 11, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return finalizeTexture(canvas, true, maxAnisotropy);
}

/** 90s Teen Bedroom Wall Poster (procedural retro band / sci-fi art) */
export function createPosterTexture(variant: 'rock' | 'scifi', maxAnisotropy: number): THREE.CanvasTexture {
  const w = 384;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'rock') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1d2233');
    grad.addColorStop(0.55, '#4c2635');
    grad.addColorStop(1, '#121016');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sunburst geometric circle
    ctx.fillStyle = '#d9843b';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.43, 108, 0, Math.PI * 2);
    ctx.fill();

    // Horizon bars
    ctx.fillStyle = '#18141c';
    for (let i = 0; i < 7; i++) {
      ctx.fillRect(40, h * 0.44 + i * 16, w - 80, 3 + i * 1.4);
    }
    ctx.fillStyle = '#e5dccb';
    ctx.textAlign = 'center';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ANALOG', w / 2, 74);
    ctx.font = '500 18px "IBM Plex Mono", monospace';
    ctx.fillText('SUMMER TOUR 1994', w / 2, h - 54);
  } else {
    ctx.fillStyle = '#14191e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3f6e78';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.48, 30 + i * 10, 12 + i * 5, 0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#c8c1b0';
    ctx.textAlign = 'center';
    ctx.font = '600 28px "Cormorant Garamond", serif';
    ctx.fillText('ORBITAL MECHANICS', w / 2, 68);
    ctx.font = '400 14px "IBM Plex Mono", monospace';
    ctx.fillText('SECTOR 09 · DEEP SPACE', w / 2, h - 46);
  }

  // Aged paper border & tape marks
  ctx.strokeStyle = '#d8d0be';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  return finalizeTexture(canvas, true, maxAnisotropy);
}

/** Procedural 3.5" floppy label / CD cover / ruled notebook textures */
export function createClutterLabelTexture(
  kind: 'floppy1' | 'floppy2' | 'cd1' | 'cd2' | 'notebook' | 'cassette',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'floppy1' || kind === 'floppy2') {
    ctx.fillStyle = '#e4decb';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = kind === 'floppy1' ? '#2c4f7c' : '#8d362d';
    ctx.fillRect(0, 0, w, 46);
    ctx.strokeStyle = 'rgba(70,95,140,0.35)';
    ctx.lineWidth = 2;
    for (let y = 78; y < 230; y += 34) {
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(w - 16, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#232838';
    ctx.font = 'italic 600 22px "Cormorant Garamond", serif';
    ctx.fillText(kind === 'floppy1' ? 'System 7.5 Boot' : 'MacPaint & Docs', 18, 102);
    ctx.fillText(kind === 'floppy1' ? 'Disk Tools' : 'Backup 10/94', 18, 136);
  } else if (kind === 'cd1' || kind === 'cd2') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    if (kind === 'cd1') {
      g.addColorStop(0, '#2a3748');
      g.addColorStop(1, '#7a402c');
    } else {
      g.addColorStop(0, '#263829');
      g.addColorStop(1, '#5d6644');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(240,235,220,0.85)';
    ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(kind === 'cd1' ? 'SOUNDWAVE' : 'MIDNIGHT', 22, 54);
    ctx.font = '500 15px "IBM Plex Mono", monospace';
    ctx.fillText(kind === 'cd1' ? '1994 STEREO LP' : 'ACOUSTIC SESSIONS', 22, 82);
  } else if (kind === 'notebook') {
    ctx.fillStyle = '#e8e2d2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(180,75,75,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(38, 0);
    ctx.lineTo(38, h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(85,115,165,0.35)';
    ctx.lineWidth = 1.5;
    for (let y = 32; y < h; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#252f46';
    ctx.font = 'italic 500 18px "Cormorant Garamond", serif';
    ctx.fillText('PowerPC 601 notes:', 48, 50);
    ctx.fillText('- NuBus slot 1: AV card', 48, 74);
    ctx.fillText('- SCSI ID 0 = 500MB HD', 48, 96);
    ctx.fillText('- Check M1212 cable', 48, 118);
  } else {
    ctx.fillStyle = '#dfd8c7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c4522e';
    ctx.fillRect(0, 0, w, 58);
    ctx.fillStyle = '#2a2621';
    ctx.font = '600 22px "IBM Plex Mono", monospace';
    ctx.fillText('MIX TAPE 94', 24, 38);
  }

  return finalizeTexture(canvas, true, maxAnisotropy);
}

/**
 * Front bezel texture for the Apple Macintosh Color Display M1212:
 * - Same 1994 platinum-beige ABS grain, scuffs, and warm aging as the Power Mac
 * - Subtle finger smudges near lower corners
 * - Vector 6-stripe Rainbow Apple logo at bottom-left (x = 0.12 W, width = 0.03 W)
 */
export function createM1212FrontBezelMaps(maxAnisotropy: number): PbrTextureSet {
  return createPlatinumPlasticMaps(maxAnisotropy, {
    width: 1024,
    height: 1024,
    seed: 1212,
    topYellowing: 0.24,
    edgeGrime: 0.36,
    smudges: [
      { x: 0.14, y: 0.88, r: 0.12, strength: 0.28 },
      { x: 0.85, y: 0.88, r: 0.12, strength: 0.32 },
      { x: 0.5, y: 0.94, r: 0.18, strength: 0.2 },
    ],
    overlay: (ctx, w, h) => {
      // Bottom bezel center Y in UV top-down coords:
      // Screen opening ends at y = 0.13 + 0.595 = 0.725 W; bezel bottom is 0.82 W.
      // Normalized Y along bezel height (0..0.82 W): screen bottom = 0.725 / 0.82 = 0.8841
      // Center of lower bezel margin = (0.8841 + 1.0) / 2 = 0.942
      drawClassicRainbowApple(ctx, w * 0.12, h * 0.94, w * 0.03, 1212);
    },
  });
}

/**
 * Control strip texture (spans x = 0.05 W .. 0.93 W -> normalized u in [0..1]):
 * - Contrast half-filled circle icon left of x = 0.20 W (u = (0.20 - 0.05)/0.88 = 0.170)
 * - Brightness sun icon left of x = 0.30 W (u = (0.30 - 0.05)/0.88 = 0.284)
 */
export function createM1212ControlStripMaps(maxAnisotropy: number): PbrTextureSet {
  return createPlatinumPlasticMaps(maxAnisotropy, {
    width: 1024,
    height: 128,
    seed: 1215,
    topYellowing: 0.14,
    edgeGrime: 0.34,
    smudges: [
      { x: 0.17, y: 0.55, r: 0.1, strength: 0.42 },
      { x: 0.285, y: 0.55, r: 0.1, strength: 0.42 },
      { x: 0.905, y: 0.5, r: 0.08, strength: 0.48 },
    ],
    overlay: (ctx, w, h) => {
      const iconColor = '#46423a';
      ctx.strokeStyle = iconColor;
      ctx.fillStyle = iconColor;

      // Contrast icon (half-filled circle) to the left of the contrast wheel (u ≈ 0.126)
      const cx1 = w * 0.126;
      const cy = h * 0.54;
      const r1 = h * 0.18;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx1, cy, r1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx1, cy, r1 - 0.8, Math.PI * 0.5, Math.PI * 1.5);
      ctx.closePath();
      ctx.fill();

      // Brightness icon (sun circle + 8 short rays) to the left of brightness wheel (u ≈ 0.240)
      const cx2 = w * 0.24;
      const r2 = h * 0.11;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx2, cy, r2, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx2 + Math.cos(a) * (r2 + 4), cy + Math.sin(a) * (r2 + 4));
        ctx.lineTo(cx2 + Math.cos(a) * (r2 + 10), cy + Math.sin(a) * (r2 + 10));
        ctx.stroke();
      }
    },
  });
}

/**
 * Dirt-and-wear texture for the 30-rib fluted Contrast/Brightness thumbwheels.
 */
export function createM1212KnobMaps(maxAnisotropy: number, seed: number): PbrTextureSet {
  return createPlatinumPlasticMaps(maxAnisotropy, {
    width: 256,
    height: 128,
    seed,
    topYellowing: 0.18,
    edgeGrime: 0.52,
    smudges: [{ x: 0.5, y: 0.5, r: 0.45, strength: 0.35 }],
    overlay: (ctx, w, h) => {
      // Subtle rib-groove grime bands along UV X (wraps around circumference)
      for (let i = 0; i < 30; i++) {
        const x = ((i + 0.5) / 30) * w;
        ctx.fillStyle = 'rgba(72, 65, 52, 0.22)';
        ctx.fillRect(x - 1.4, 0, 2.8, h);
      }
    },
  });
}

/**
 * Rectangular Power Button face texture with crisp IEC power symbol.
 */
export function createM1212PowerBtnMaps(maxAnisotropy: number): PbrTextureSet {
  return createPlatinumPlasticMaps(maxAnisotropy, {
    width: 256,
    height: 128,
    seed: 1221,
    topYellowing: 0.1,
    edgeGrime: 0.45,
    smudges: [{ x: 0.5, y: 0.5, r: 0.35, strength: 0.4 }],
    overlay: (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.52;
      const r = h * 0.22;
      ctx.strokeStyle = '#3f3b34';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI * 0.26, Math.PI * 1.26);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - r - 3);
      ctx.lineTo(cx, cy + 2);
      ctx.stroke();
    },
  });
}

/**
 * High-resolution 1993 Apple Macintosh Color Display M1212 Rear Adhesive Label (1536 x 512):
 * - Left: black Apple logo, condensed Garamond "Macintosh Color Display", Cupertino / Japan / 100-240V ratings, UL/CSA/GS/CE badges
 * - Center: boxed FCC ID: BCGM1212, Family Number: M1212, Factory ID: SDN, lightning WARNING / ADVERTENCIA triangle
 * - Right: tiny crisp FCC compliance paragraphs & copyright line
 */
export function createM1212RearLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1536;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rounded-corner label background with aged glossy off-white paper tone
  const rad = 28;
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.moveTo(rad, 0);
  ctx.lineTo(w - rad, 0);
  ctx.quadraticCurveTo(w, 0, w, rad);
  ctx.lineTo(w, h - rad);
  ctx.quadraticCurveTo(w, h, w - rad, h);
  ctx.lineTo(rad, h);
  ctx.quadraticCurveTo(0, h, 0, h - rad);
  ctx.lineTo(0, rad);
  ctx.quadraticCurveTo(0, 0, rad, 0);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = '#ddd7c9';
  ctx.fillRect(0, 0, w, h);

  const rng = createRng(199312);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(135,124,102,0.045)' : 'rgba(255,252,245,0.06)';
    ctx.fillRect(rng() * w, rng() * h, 2 + rng() * 5, 2 + rng() * 4);
  }

  // Slight aged adhesive darkening at top/bottom edges
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, h);
  edgeGrad.addColorStop(0, 'rgba(145,130,98,0.16)');
  edgeGrad.addColorStop(0.08, 'rgba(145,130,98,0)');
  edgeGrad.addColorStop(0.92, 'rgba(145,130,98,0)');
  edgeGrad.addColorStop(1, 'rgba(145,130,98,0.2)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle dark border inset
  ctx.strokeStyle = 'rgba(55,50,42,0.32)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // --- LEFT COLUMN: Apple Logo + Macintosh Color Display + Ratings + Certifications ---
  ctx.save();
  ctx.translate(64, 68);
  ctx.scale(0.42, 0.42);
  ctx.fillStyle = '#252320';
  ctx.beginPath();
  ctx.moveTo(2, -32);
  ctx.bezierCurveTo(2, -45, 13, -55, 25, -56);
  ctx.bezierCurveTo(26, -43, 15, -32, 2, -32);
  ctx.moveTo(0, -24);
  ctx.bezierCurveTo(9, -29, 25, -29, 36, -18);
  ctx.bezierCurveTo(39, -15, 41, -12, 42, -9);
  pathForAppleBody(ctx);
  ctx.fill();
  ctx.restore();

  // Large condensed serif "Macintosh Color Display"
  ctx.save();
  ctx.translate(106, 72);
  ctx.scale(0.76, 1.0);
  ctx.fillStyle = '#24221e';
  ctx.textBaseline = 'middle';
  ctx.font = '600 46px "Cormorant Garamond", "EB Garamond", Georgia, serif';
  ctx.fillText('Macintosh Color Display', 0, 0);
  ctx.restore();

  ctx.fillStyle = '#2d2a25';
  ctx.textBaseline = 'top';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Apple Computer, Inc.', 46, 126);
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Cupertino, California', 46, 154);
  ctx.fillText('Assembled in Japan', 46, 182);
  ctx.font = '600 19px "IBM Plex Mono", monospace';
  ctx.fillText('100-240V~  50-60 Hz  1.3A Max', 46, 224);

  // Safety & certification marks (UL, CSA, TUV/GS, CE, VCCI)
  ctx.strokeStyle = '#272420';
  ctx.fillStyle = '#272420';
  ctx.lineWidth = 2.6;
  const certs = [
    { x: 74, y: 312, lbl: 'UL' },
    { x: 146, y: 312, lbl: 'CSA' },
    { x: 218, y: 312, lbl: 'GS' },
    { x: 290, y: 312, lbl: 'TÜV' },
  ];
  for (const c of certs) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.lbl, c.x, c.y);
  }
  ctx.textAlign = 'left';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CE', 346, 296);
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText('LISTED 88P4 I.T.E.  ·  DEMKO · SEMKO · NEMKO · SETI', 46, 366);
  ctx.fillText('DHHS RULES 21 CFR SUBCHAPTER J APPLICABLE AT DATE OF MANUFACTURE', 46, 396);
  ctx.fillText('S/N  CY34208KM12', 46, 434);

  // --- CENTER COLUMN: Boxed FCC ID / Family Number / Factory ID + Warning Triangle ---
  const cX = 568;
  ctx.strokeStyle = '#2a2722';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(cX, 46, 362, 134);

  ctx.fillStyle = '#25221e';
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillText('FCC ID: BCGM1212', cX + 18, 64);
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Family Number: M1212', cX + 18, 102);
  ctx.fillText('Factory ID: SDN', cX + 18, 136);

  // Warning triangle with lightning bolt
  const triCx = cX + 46;
  const triTopY = 212;
  ctx.beginPath();
  ctx.moveTo(triCx, triTopY);
  ctx.lineTo(triCx + 38, triTopY + 66);
  ctx.lineTo(triCx - 38, triTopY + 66);
  ctx.closePath();
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Lightning bolt inside triangle
  ctx.beginPath();
  ctx.moveTo(triCx + 3, triTopY + 18);
  ctx.lineTo(triCx - 8, triTopY + 38);
  ctx.lineTo(triCx + 1, triTopY + 38);
  ctx.lineTo(triCx - 5, triTopY + 57);
  ctx.lineTo(triCx + 10, triTopY + 34);
  ctx.lineTo(triCx + 1, triTopY + 34);
  ctx.closePath();
  ctx.fill();

  ctx.font = '700 19px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('WARNING / ADVERTENCIA', cX + 98, 214);
  ctx.font = '500 13.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TO PREVENT FIRE OR SHOCK HAZARD,', cX + 98, 242);
  ctx.fillText('DO NOT EXPOSE THIS UNIT TO RAIN', cX + 98, 260);
  ctx.fillText('OR MOISTURE. NO USER-SERVICEABLE', cX + 98, 278);
  ctx.fillText('PARTS INSIDE. REFER SERVICING TO', cX + 98, 296);
  ctx.fillText('QUALIFIED SERVICE PERSONNEL.', cX + 98, 314);
  ctx.fillText('PARA EVITAR RIESGO DE DESCARGA,', cX + 98, 342);
  ctx.fillText('NO ABRIR LA CUBIERTA POSTERIOR.', cX + 98, 360);

  // Vertical divider line
  ctx.strokeStyle = 'rgba(42,39,34,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(966, 40);
  ctx.lineTo(966, h - 40);
  ctx.stroke();

  // --- RIGHT COLUMN: Tiny FCC Compliance Paragraphs + Copyright ---
  const rX = 994;
  ctx.fillStyle = '#2d2a24';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('FCC COMPLIANCE STATEMENT', rX, 48);

  ctx.font = '400 13.5px "Plus Jakarta Sans", sans-serif';
  const fccLines = [
    'This device complies with Part 15 of the FCC Rules. Operation',
    'is subject to the following two conditions: (1) this device may',
    'not cause harmful interference, and (2) this device must accept',
    'any interference received, including interference that may',
    'cause undesired operation.',
    '',
    'Tested To Comply With FCC Standards — Class B computing',
    'device peripheral pursuant to Subpart B of Part 15 of FCC Rules.',
    'Shielded interface cable must be used to comply with emission',
    'limits. Modifications not expressly approved by Apple Computer,',
    'Inc. could void user authority to operate this equipment.',
    '',
    'This digital apparatus does not exceed the Class B limits for',
    'radio noise emissions from digital apparatus set out in the Radio',
    'Interference Regulations of the Canadian Department of',
    'Communications.  CAN ICES-3 (B) / NMB-3 (B).',
    '',
    'Manufactured under one or more Sony Trinitron patents.',
  ];
  fccLines.forEach((line, idx) => {
    if (line) ctx.fillText(line, rX, 78 + idx * 20);
  });

  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('© 1993 Apple Computer, Inc. All rights reserved.  825-1712-A', rX, 446);

  return finalizeTexture(canvas, true, maxAnisotropy);
}

/**
 * Rear connector bay markings texture (transparent silkscreen strip above bay):
 * "~" above left IEC inlet, monitor icon above right cable entry.
 */
export function createM1212RearPanelGraphicMaps(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#36322b';
  ctx.strokeStyle = '#36322b';
  // Left: AC "~" symbol above IEC power inlet (x ≈ 0.19)
  ctx.font = '700 48px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('~', w * 0.19, h * 0.54);

  // Right: tiny CRT monitor icon above captive video cable entry (x ≈ 0.81)
  const mx = w * 0.81;
  const my = h * 0.5;
  ctx.lineWidth = 4;
  ctx.strokeRect(mx - 22, my - 15, 44, 28);
  ctx.fillRect(mx - 9, my + 14, 18, 7);
  ctx.fillRect(mx - 16, my + 21, 32, 4);

  return finalizeTexture(canvas, true, maxAnisotropy);
}

/**
 * Subtle surface dust specks and faint corner smudges for the outer Sony Trinitron CRT glass.
 */
export function createM1212GlassMaps(maxAnisotropy: number): {
  roughnessMap: THREE.CanvasTexture;
  dustMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;

  const dCan = document.createElement('canvas');
  dCan.width = size;
  dCan.height = size;
  const dCtx = dCan.getContext('2d')!;

  // Smooth glass base roughness (~0.05) with dust/smudges raising roughness near corners
  rCtx.fillStyle = 'rgb(16, 16, 16)';
  rCtx.fillRect(0, 0, size, size);

  dCtx.fillStyle = 'rgb(20, 20, 20)';
  dCtx.fillRect(0, 0, size, size);

  const vig = rCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.24, size * 0.5, size * 0.5, size * 0.7);
  vig.addColorStop(0, 'rgba(85, 85, 85, 0)');
  vig.addColorStop(1, 'rgba(95, 95, 95, 0.52)');
  rCtx.fillStyle = vig;
  rCtx.fillRect(0, 0, size, size);

  const rng = createRng(1293);
  // Subtle smudge near bottom-right corner
  const sm = rCtx.createRadialGradient(size * 0.78, size * 0.78, 4, size * 0.78, size * 0.78, 72);
  sm.addColorStop(0, 'rgba(95, 95, 95, 0.45)');
  sm.addColorStop(1, 'rgba(95, 95, 95, 0)');
  rCtx.fillStyle = sm;
  rCtx.fillRect(0, 0, size, size);

  // Fine dust motes
  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const a = 0.08 + rng() * 0.22;
    rCtx.fillStyle = `rgba(170,170,170,${a})`;
    rCtx.fillRect(x, y, 1.5, 1.5);
    dCtx.fillStyle = `rgba(185,180,168,${a * 0.7})`;
    dCtx.fillRect(x, y, 1.5, 1.5);
  }

  return {
    roughnessMap: finalizeTexture(rCan, false, maxAnisotropy),
    dustMap: finalizeTexture(dCan, true, maxAnisotropy),
  };
}

/**
 * Simple authentic 1994 Mac System 7.5 gray desktop texture displayed when the M1212 is ON.
 */
export function createMacDesktopScreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 640;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark Trinitron CRT phosphor overscan margin around the active 4:3 raster
  ctx.fillStyle = '#111513';
  ctx.fillRect(0, 0, w, h);

  const padX = 16;
  const padY = 14;
  ctx.save();
  ctx.translate(padX, padY);
  ctx.scale((w - padX * 2) / w, (h - padY * 2) / h);

  // Classic System 7 stippled gray desktop
  ctx.fillStyle = '#aeb3ba';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#9aa0a8';
  for (let y = 26; y < h; y += 2) {
    for (let x = y % 4 === 0 ? 0 : 1; x < w; x += 2) {
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // White menu bar
  ctx.fillStyle = '#f2f2ef';
  ctx.fillRect(0, 0, w, 24);
  ctx.fillStyle = '#181818';
  ctx.fillRect(0, 24, w, 2);

  // Rainbow Apple logo in menu bar
  drawClassicRainbowApple(ctx, 20, 12, 16, 75);

  // Menu items
  ctx.fillStyle = '#111111';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('File    Edit    View    Label    Special', 44, 12);
  ctx.textAlign = 'right';
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillText('11:42 PM', w - 16, 12);
  ctx.textAlign = 'left';

  // Classic Macintosh HD window (System 7 pinstripe title bar)
  const winX = 56;
  const winY = 66;
  const winW = 330;
  const winH = 228;
  ctx.fillStyle = '#111111';
  ctx.fillRect(winX + 3, winY + 3, winW, winH);
  ctx.fillStyle = '#f4f4f1';
  ctx.fillRect(winX, winY, winW, winH);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2;
  ctx.strokeRect(winX, winY, winW, winH);

  // Title bar pinstripes
  for (let py = winY + 5; py < winY + 21; py += 2) {
    ctx.fillStyle = '#181818';
    ctx.fillRect(winX + 4, py, winW - 8, 1);
  }
  ctx.fillStyle = '#f4f4f1';
  ctx.fillRect(winX + 12, winY + 5, 14, 14);
  ctx.strokeRect(winX + 12, winY + 5, 14, 14);
  ctx.fillRect(winX + winW / 2 - 58, winY + 2, 116, 20);
  ctx.fillStyle = '#111111';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Macintosh HD', winX + winW / 2, winY + 13);
  ctx.textAlign = 'left';

  // Info strip under titlebar
  ctx.fillStyle = '#111111';
  ctx.fillRect(winX, winY + 23, winW, 1.5);
  ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('3 items    184.2 MB in disk    315.8 MB available', winX + 14, winY + 35);
  ctx.fillRect(winX, winY + 46, winW, 1.5);

  // Folder icons inside Finder window
  const drawFolder = (fx: number, fy: number, label: string) => {
    ctx.fillStyle = '#cfd4dc';
    ctx.fillRect(fx, fy + 6, 38, 26);
    ctx.fillRect(fx + 2, fy, 16, 7);
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(fx, fy + 6, 38, 26);
    ctx.fillStyle = '#111111';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, fx + 19, fy + 44);
    ctx.textAlign = 'left';
  };
  drawFolder(winX + 36, winY + 72, 'System Folder');
  drawFolder(winX + 138, winY + 72, 'Applications');
  drawFolder(winX + 240, winY + 72, 'Documents');

  // Desktop HD icon top-right
  const hdX = w - 76;
  const hdY = 48;
  ctx.fillStyle = '#e5e8ec';
  ctx.fillRect(hdX, hdY, 44, 34);
  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(hdX, hdY, 44, 34);
  ctx.fillStyle = '#181818';
  ctx.fillRect(hdX + 6, hdY + 24, 10, 3);
  ctx.fillStyle = '#f2f2ef';
  ctx.fillRect(hdX - 18, hdY + 38, 80, 14);
  ctx.fillStyle = '#111111';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Macintosh HD', hdX + 22, hdY + 45);

  // Classic Trash Can icon bottom-right
  const trX = w - 68;
  const trY = h - 72;
  ctx.fillStyle = '#dfe2e6';
  ctx.fillRect(trX + 4, trY + 8, 26, 30);
  ctx.strokeRect(trX + 4, trY + 8, 26, 30);
  ctx.fillRect(trX, trY + 4, 34, 5);
  ctx.strokeRect(trX, trY + 4, 34, 5);
  ctx.fillStyle = '#f2f2ef';
  ctx.fillRect(trX - 6, trY + 44, 46, 14);
  ctx.fillStyle = '#111111';
  ctx.fillText('Trash', trX + 17, trY + 51);
  ctx.textAlign = 'left';

  ctx.restore();

  return finalizeTexture(canvas, true, maxAnisotropy);
}
