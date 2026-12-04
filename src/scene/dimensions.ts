/**
 * Physical dimensions and layout coordinates in decimeters (1 unit = 10 cm).
 * Based on the real 1994 Apple Power Macintosh 8100/80AV (Quadra 800 chassis):
 *   Width:  19.6 cm (1.96 units)
 *   Height: 35.6 cm (3.56 units)
 *   Depth:  40.0 cm (4.00 units)
 */

export const TOWER_DIMS = {
  width: 1.96,
  height: 3.56,
  depth: 4.0,
  footHeight: 0.08,
  /** Front panels occupy left ~82.5% of front width; right strip is ~17.5% */
  frontLeftRatio: 0.825,
  /** Maximum forward convex bow at center of curved front face */
  frontCurveBow: 0.092,
  /** Sculpted leg bulge parameters (2 per side, 4 total) */
  bulgeFrontZ: 1.18,
  bulgeRearZ: -1.18,
  bulgeRadiusZ: 0.34,
  bulgeProtrusionX: 0.095,
  bulgeTopY: 1.48,
  /** Side ventilation grille: 6 horizontal rows spanning across both bulges */
  ventRows: 6,
  ventBottomY: 0.24,
  ventRowPitch: 0.115,
  ventSlotHeight: 0.058,
} as const;

export const DESK_DIMS = {
  width: 15.2,
  depth: 7.8,
  topY: 0,
  thickness: 0.34,
  floorY: -7.4,
} as const;

/**
 * Physical dimensions of the 1993 Apple Macintosh Color Display M1212 (14" Sony Trinitron CRT)
 * in decimeters (1 unit = 10 cm), measured 1:1 from reference photos:
 *   Front bezel width W = 3.48 (34.8 cm)
 *   Front bezel height = 0.82 W (28.54 cm)
 *   Total depth = 1.10 W (38.28 cm)
 */
export const M1212_W = 3.48;

export const M1212_DIMS = {
  width: M1212_W,
  bezelHeight: 0.82 * M1212_W, // 2.8536
  totalDepth: 1.1 * M1212_W, // 3.828
  /** Rectangular CRT screen opening inside front bezel (origin top-left of bezel face) */
  screenLeft: 0.11 * M1212_W,
  screenWidth: 0.78 * M1212_W,
  screenTop: 0.13 * M1212_W,
  screenHeight: 0.595 * M1212_W,
  /** Bottom bezel margin below screen opening ≈ 0.095 W */
  logoCenterX: 0.12 * M1212_W,
  logoWidth: 0.03 * M1212_W,
  ledCenterX: 0.875 * M1212_W,
  ledWidth: 0.027 * M1212_W,
  ledHeight: 0.01 * M1212_W,
  /** Control strip below bezel */
  stripLeft: 0.05 * M1212_W,
  stripRight: 0.93 * M1212_W,
  stripHeight: 0.05 * M1212_W,
  knobDiameter: 0.055 * M1212_W,
  contrastKnobX: 0.2 * M1212_W,
  brightnessKnobX: 0.3 * M1212_W,
  powerBtnWidth: 0.06 * M1212_W,
  powerBtnHeight: 0.025 * M1212_W,
  powerBtnCenterX: 0.8475 * M1212_W,
  /** Tilt/swivel base plate */
  baseLeft: 0.05 * M1212_W,
  baseRight: 0.915 * M1212_W,
  baseThickness: 0.1 * M1212_W,
  /** Rear boxy enclosure dimensions */
  rearWidthRatio: 0.63,
  rearHeightRatio: 0.72,
  /** Gentle upward ergonomic tilt (~3.5 degrees) */
  tiltRadians: (3.5 * Math.PI) / 180,
} as const;

/**
 * Placement of hero assets on the desk surface (Y = 0 is the tabletop).
 * Tower sits on the left-center of the desk; M1212 monitor sits in the reserved
 * space to its right, centered cleanly behind the Apple Extended Keyboard II.
 */
export const SCENE_LAYOUT = {
  towerPos: { x: -1.55, y: 0, z: -0.35 },
  towerRotY: 0.08,
  /** Reserved clear footprint for the Apple Macintosh Color Display M1212 */
  reservedMonitorZone: {
    centerX: 1.62,
    centerZ: -0.68,
    width: 3.48,
    depth: 3.83,
  },
  monitorPos: { x: 1.62, y: 0, z: -0.68 },
  monitorRotY: -0.04,
  keyboardPos: { x: 1.35, y: 0, z: 2.15 },
  keyboardRotY: -0.04,
  mousePos: { x: 4.35, y: 0, z: 2.18 },
  mouseRotY: -0.14,
  lampPos: { x: -5.25, y: 0, z: -2.45 },
} as const;

export type CameraPresetId =
  | 'hero'
  | 'front'
  | 'leftSide'
  | 'rearIO'
  | 'topVents'
  | 'monitorFront'
  | 'monitorSide'
  | 'monitorRear'
  | 'peripherals'
  | 'bedroom';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'hero',
    label: '3/4 Hero',
    position: [-5.8, 3.65, 7.6],
    target: [0.25, 1.55, -0.05],
  },
  {
    id: 'front',
    label: 'Tower Front',
    position: [-1.42, 2.05, 7.75],
    target: [-1.52, 1.55, -0.35],
  },
  {
    id: 'leftSide',
    label: 'Side & Legs',
    position: [-8.3, 1.95, 0.45],
    target: [-1.55, 1.58, -0.35],
  },
  {
    id: 'rearIO',
    label: 'Rear I/O',
    position: [-1.62, 1.98, -7.85],
    target: [-1.55, 1.66, -2.15],
  },
  {
    id: 'topVents',
    label: 'Top Vents',
    position: [-4.4, 5.6, -2.1],
    target: [-1.55, 2.8, -0.6],
  },
  {
    id: 'monitorFront',
    label: 'Monitor Front',
    position: [1.45, 1.88, 6.45],
    target: [1.62, 1.5, -0.15],
  },
  {
    id: 'monitorSide',
    label: 'Monitor Side',
    position: [8.65, 2.02, 0.92],
    target: [1.62, 1.48, -0.82],
  },
  {
    id: 'monitorRear',
    label: 'Monitor Rear',
    position: [1.55, 2.05, -8.35],
    target: [1.35, 1.5, -1.95],
  },
  {
    id: 'peripherals',
    label: 'Keyboard & Mouse',
    position: [2.3, 2.75, 6.25],
    target: [2.2, 0.35, 2.0],
  },
  {
    id: 'bedroom',
    label: 'Room Night',
    position: [6.4, 5.0, 10.2],
    target: [0.1, 1.4, 0.0],
  },
];

/**
 * Pure surface contour helper: computes the outward X displacement of the
 * sculpted lower leg bulge on the side wall at a given (y, z) in tower-local space.
 */
export function computeSideBulgeOffset(y: number, z: number): number {
  const { bulgeFrontZ, bulgeRearZ, bulgeRadiusZ, bulgeProtrusionX, bulgeTopY } = TOWER_DIMS;
  const distFront = Math.abs(z - bulgeFrontZ);
  const distRear = Math.abs(z - bulgeRearZ);

  const contrib = (dz: number) => {
    if (dz >= bulgeRadiusZ || y >= bulgeTopY) return 0;
    const nz = dz / bulgeRadiusZ; // 0 at center, 1 at edge
    // Smooth cosine/cylindrical profile horizontally
    const horiz = Math.cos(nz * Math.PI * 0.5);
    const horizShape = Math.pow(Math.max(0, horiz), 0.72);
    // Vertical taper near the top dome (from y = 0.96 to bulgeTopY)
    const domeStart = 0.96;
    let vert = 1.0;
    if (y > domeStart) {
      const ny = (y - domeStart) / (bulgeTopY - domeStart);
      vert = Math.cos(Math.min(1, ny) * Math.PI * 0.5);
      vert = Math.pow(Math.max(0, vert), 0.68);
    }
    return bulgeProtrusionX * horizShape * vert;
  };

  return Math.max(contrib(distFront), contrib(distRear));
}

/**
 * Pure contour helper: computes the forward Z bow at normalized X in [0, 1]
 * across the front face left panel column.
 */
export function computeFrontBowZ(u: number): number {
  const clamped = Math.max(0, Math.min(1, u));
  return Math.sin(clamped * Math.PI) * TOWER_DIMS.frontCurveBow;
}

/**
 * Pure Sony Trinitron CRT glass convex bulge along normalized screen coordinates (u, v in [0, 1]).
 * Trinitron tubes are primarily curved horizontally (cylindrical) with a very subtle vertical crown.
 */
export function computeTrinitronBulgeZ(u: number, v: number): number {
  const nx = Math.max(-1, Math.min(1, (u - 0.5) * 2));
  const ny = Math.max(-1, Math.min(1, (v - 0.5) * 2));
  const horiz = 1 - nx * nx;
  const vert = 1 - ny * ny;
  return 0.088 * horiz + 0.012 * horiz * vert;
}

/**
 * Pure check verifying the M1212 monitor zone does not collide with the tower,
 * keyboard, mouse, or crystal desk lamp footprints.
 */
export function isReservedMonitorSpaceClear(): boolean {
  const { towerPos, reservedMonitorZone, keyboardPos, mousePos, lampPos } = SCENE_LAYOUT;
  const minX = reservedMonitorZone.centerX - reservedMonitorZone.width / 2;
  const maxX = reservedMonitorZone.centerX + reservedMonitorZone.width / 2;
  const minZ = reservedMonitorZone.centerZ - reservedMonitorZone.depth / 2;
  const maxZ = reservedMonitorZone.centerZ + reservedMonitorZone.depth / 2;

  const towerRightEdge = towerPos.x + TOWER_DIMS.width / 2 + 0.15;
  if (towerRightEdge > minX) return false;

  const pointsToAvoid = [
    { x: keyboardPos.x, z: keyboardPos.z - 0.85 }, // keyboard back edge
    { x: mousePos.x - 0.35, z: mousePos.z - 0.5 },
    { x: lampPos.x + 0.9, z: lampPos.z },
  ];

  for (const pt of pointsToAvoid) {
    if (pt.x >= minX && pt.x <= maxX && pt.z >= minZ && pt.z <= maxZ) {
      return false;
    }
  }
  return true;
}
