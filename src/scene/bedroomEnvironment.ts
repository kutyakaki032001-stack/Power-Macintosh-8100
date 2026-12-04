import * as THREE from 'three';
import { DESK_DIMS, SCENE_LAYOUT } from './dimensions';
import {
  createBedroomWallMaps,
  createBrushedMetalMaps,
  createCarpetMaps,
  createCausticPoolTexture,
  createClutterLabelTexture,
  createLinenShadeMaps,
  createPosterTexture,
  createWoodDeskMaps,
} from './textures';

export interface LampLightRig {
  lampBulbLight: THREE.PointLight;
  lampConeLight: THREE.SpotLight;
  bounceLight: THREE.PointLight;
  bulbMaterial: THREE.MeshStandardMaterial;
  shadeMaterial: THREE.MeshStandardMaterial;
  causticMaterial: THREE.MeshBasicMaterial;
}

export interface BedroomBuildResult {
  group: THREE.Group;
  lampRig: LampLightRig;
  dispose: () => void;
}

export function buildBedroomAndDesk(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BedroomBuildResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T) => {
    disposables.push(d);
    return d;
  };
  const trackSet = <T extends { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture }>(
    s: T
  ) => {
    disposables.push(s.map, s.roughnessMap, s.bumpMap);
    return s;
  };

  const group = new THREE.Group();
  group.name = 'Bedroom90sNight';

  // ============================================================================
  // 1. BEDROOM ROOM SHELL (INWARD-FACING WALLS, BASEBOARDS, CARPET FLOOR)
  // ============================================================================
  const roomW = 36;
  const roomH = 26;
  const roomD = 32;
  const floorY = DESK_DIMS.floorY; // -7.4
  const backWallZ = -10.8; // Leaves ~6.5 units (65 cm) clearance behind the desk for Rear I/O inspection!
  const frontWallZ = backWallZ + roomD;

  const wallMaps = trackSet(createBedroomWallMaps(maxAnisotropy));
  const wallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wallMaps.map,
      roughnessMap: wallMaps.roughnessMap,
      bumpMap: wallMaps.bumpMap,
      bumpScale: 0.012,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.FrontSide, // Solid from inside; never blocks camera if orbited outside
    })
  );

  const wallCenterY = floorY + roomH / 2;
  const makeWall = (w: number, h: number, x: number, y: number, z: number, ry: number) => {
    const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), wallMat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.receiveShadow = true;
    group.add(m);
  };

  // Back wall (behind desk), Left wall, Right wall, Front wall, Ceiling
  makeWall(roomW, roomH, 0, wallCenterY, backWallZ, 0);
  makeWall(roomW, roomH, 0, wallCenterY, frontWallZ, Math.PI);
  makeWall(roomD, roomH, -roomW / 2, wallCenterY, backWallZ + roomD / 2, Math.PI / 2);
  makeWall(roomD, roomH, roomW / 2, wallCenterY, backWallZ + roomD / 2, -Math.PI / 2);

  const ceiling = new THREE.Mesh(track(new THREE.PlaneGeometry(roomW, roomD)), wallMat);
  ceiling.position.set(0, floorY + roomH, backWallZ + roomD / 2);
  ceiling.rotation.x = Math.PI / 2;
  group.add(ceiling);

  // Carpet Floor
  const carpetMaps = trackSet(createCarpetMaps(maxAnisotropy));
  const carpetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: carpetMaps.map,
      roughnessMap: carpetMaps.roughnessMap,
      bumpMap: carpetMaps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.96,
    })
  );
  const floorMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(roomW, roomD)), carpetMat);
  floorMesh.position.set(0, floorY, backWallZ + roomD / 2);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Painted Wood Baseboards along walls
  const baseboardMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b352d,
      roughness: 0.72,
    })
  );
  const bbBack = new THREE.Mesh(track(new THREE.BoxGeometry(roomW, 0.95, 0.14)), baseboardMat);
  bbBack.position.set(0, floorY + 0.475, backWallZ + 0.07);
  group.add(bbBack);
  const bbLeft = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.95, roomD)), baseboardMat);
  bbLeft.position.set(-roomW / 2 + 0.07, floorY + 0.475, backWallZ + roomD / 2);
  group.add(bbLeft);
  const bbRight = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.95, roomD)), baseboardMat);
  bbRight.position.set(roomW / 2 - 0.07, floorY + 0.475, backWallZ + roomD / 2);
  group.add(bbRight);

  // 90s Wall Posters (taped on back wall catching subtle warm falloff)
  const makePoster = (
    variant: 'rock' | 'scifi',
    x: number,
    y: number,
    z: number,
    ry: number,
    tiltZ: number
  ) => {
    const tex = track(createPosterTexture(variant, maxAnisotropy));
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    const poster = new THREE.Mesh(track(new THREE.PlaneGeometry(4.2, 5.6)), mat);
    poster.position.set(x, y, z);
    poster.rotation.y = ry;
    poster.rotation.z = tiltZ;
    poster.receiveShadow = true;
    group.add(poster);
  };
  makePoster('rock', -5.4, 5.8, backWallZ + 0.04, 0, 0.025);
  makePoster('scifi', 4.6, 5.5, backWallZ + 0.04, 0, -0.02);

  // Distant shadowy bedroom bookshelf (far left corner)
  const shelfMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b291d,
      roughness: 0.85,
    })
  );
  const shelf = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 13.5, 2.2)), shelfMat);
  shelf.position.set(-13.8, floorY + 6.75, backWallZ + 1.3);
  group.add(shelf);

  // ============================================================================
  // 2. WOODEN DESK (WITH SCRATCHES, GRAIN, MUG RING STAIN & CLEAR MONITOR SPOT)
  // ============================================================================
  const deskMaps = trackSet(createWoodDeskMaps(maxAnisotropy));
  const deskMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: deskMaps.map,
      roughnessMap: deskMaps.roughnessMap,
      bumpMap: deskMaps.bumpMap,
      bumpScale: 0.009,
      roughness: 0.56,
      metalness: 0.02,
      clearcoat: 0.14,
      clearcoatRoughness: 0.48,
    })
  );

  const deskGroup = new THREE.Group();
  deskGroup.position.set(0, 0, -0.45);
  group.add(deskGroup);

  const { width: dW, depth: dD, thickness: dT } = DESK_DIMS;
  const tabletop = new THREE.Mesh(track(new THREE.BoxGeometry(dW, dT, dD)), deskMat);
  tabletop.position.set(0, -dT / 2, 0);
  tabletop.receiveShadow = true;
  tabletop.castShadow = true;
  deskGroup.add(tabletop);

  const legH = Math.abs(floorY) - dT; // 7.06
  // Left drawer pedestal (3 drawers)
  const pedW = 3.6;
  const ped = new THREE.Mesh(
    track(new THREE.BoxGeometry(pedW, legH, dD - 0.7)),
    deskMat
  );
  ped.position.set(-dW / 2 + pedW / 2 + 0.35, -dT - legH / 2, -0.15);
  ped.castShadow = true;
  ped.receiveShadow = true;
  deskGroup.add(ped);

  const knobMaps = trackSet(createBrushedMetalMaps(maxAnisotropy, [155, 135, 92], 711));
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: knobMaps.map,
      roughnessMap: knobMaps.roughnessMap,
      roughness: 0.32,
      metalness: 0.85,
    })
  );
  for (let d = 0; d < 3; d++) {
    const dy = -1.45 - d * 1.9;
    const face = new THREE.Mesh(
      track(new THREE.BoxGeometry(pedW - 0.3, 1.55, 0.14)),
      deskMat
    );
    face.position.set(-dW / 2 + pedW / 2 + 0.35, dy, dD / 2 - 0.48);
    deskGroup.add(face);

    const knob = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 14)),
      brassMat
    );
    knob.rotation.x = Math.PI / 2;
    knob.position.set(-dW / 2 + pedW / 2 + 0.35, dy, dD / 2 - 0.35);
    deskGroup.add(knob);
  }

  // Right leg panel + rear modesty apron
  const rightLeg = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, legH, dD - 0.6)),
    deskMat
  );
  rightLeg.position.set(dW / 2 - 0.45, -dT - legH / 2, -0.1);
  rightLeg.castShadow = true;
  rightLeg.receiveShadow = true;
  deskGroup.add(rightLeg);

  const modesty = new THREE.Mesh(
    track(new THREE.BoxGeometry(dW - pedW - 1.0, 3.2, 0.22)),
    deskMat
  );
  modesty.position.set(1.8, -dT - 1.6, -dD / 2 + 0.65);
  modesty.receiveShadow = true;
  deskGroup.add(modesty);

  // ============================================================================
  // 3. CRYSTAL-BASE DESK LAMP (THE ONLY LIGHT SOURCE)
  // ============================================================================
  const lampGroup = new THREE.Group();
  lampGroup.position.set(SCENE_LAYOUT.lampPos.x, 0, SCENE_LAYOUT.lampPos.z);
  group.add(lampGroup);

  // Brass lower plinth
  const lampFoot = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.56, 0.64, 0.16, 28)),
    brassMat
  );
  lampFoot.position.y = 0.08;
  lampFoot.castShadow = true;
  lampFoot.receiveShadow = true;
  lampGroup.add(lampFoot);

  // Inner brass stem passing visibly through the crystal vase
  const innerStem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.065, 0.065, 2.2, 16)),
    brassMat
  );
  innerStem.position.y = 1.25;
  lampGroup.add(innerStem);

  // Sculpted fluted crystal / glass vase base
  const crystalProfile = [
    new THREE.Vector2(0.01, 0.16),
    new THREE.Vector2(0.46, 0.17),
    new THREE.Vector2(0.54, 0.35),
    new THREE.Vector2(0.62, 0.72),
    new THREE.Vector2(0.56, 1.15),
    new THREE.Vector2(0.36, 1.52),
    new THREE.Vector2(0.28, 1.72),
    new THREE.Vector2(0.01, 1.73),
  ];
  const crystalGeo = track(new THREE.LatheGeometry(crystalProfile, 16)); // 16 facets for cut-crystal look
  crystalGeo.computeVertexNormals();

  const crystalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfffcf5,
      metalness: 0.0,
      roughness: 0.06,
      ior: 1.54,
      thickness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      attenuationColor: new THREE.Color(0xffe7bf),
      attenuationDistance: 1.25,
      transmission: isSoftwareGl ? 0 : 0.92,
      transparent: isSoftwareGl,
      opacity: isSoftwareGl ? 0.36 : 1.0,
      depthWrite: !isSoftwareGl,
    })
  );
  const crystalBase = new THREE.Mesh(crystalGeo, crystalMat);
  crystalBase.renderOrder = 2;
  crystalBase.castShadow = !isSoftwareGl;
  lampGroup.add(crystalBase);

  // Upper brass collar & socket neck
  const upperCollar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.24, 0.3, 0.16, 20)),
    brassMat
  );
  upperCollar.position.y = 1.78;
  lampGroup.add(upperCollar);

  const socketNeck = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 16)),
    brassMat
  );
  socketNeck.position.y = 2.04;
  lampGroup.add(socketNeck);

  // Pull chain
  const pullChain = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 6)),
    brassMat
  );
  pullChain.position.set(0.19, 1.98, 0.12);
  lampGroup.add(pullChain);
  const pullBead = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.036, 10, 10)),
    brassMat
  );
  pullBead.position.set(0.19, 1.74, 0.12);
  lampGroup.add(pullBead);

  // Glowing incandescent bulb inside shade
  const bulbMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc66e,
      emissiveIntensity: 3.4,
      roughness: 0.2,
    })
  );
  const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 16, 14)), bulbMaterial);
  bulb.position.y = 2.46;
  lampGroup.add(bulb);

  // Pleated / woven cream linen conical lampshade
  const shadeMaps = trackSet(createLinenShadeMaps(maxAnisotropy));
  const shadeMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: shadeMaps.map,
      roughnessMap: shadeMaps.roughnessMap,
      bumpMap: shadeMaps.bumpMap,
      bumpScale: 0.008,
      emissive: 0xffa64a,
      emissiveIntensity: 0.46,
      roughness: 0.82,
      side: THREE.DoubleSide,
    })
  );
  const shadeGeo = track(new THREE.CylinderGeometry(0.72, 1.32, 1.28, 32, 1, true));
  const shade = new THREE.Mesh(shadeGeo, shadeMaterial);
  shade.position.y = 2.86;
  shade.castShadow = true;
  lampGroup.add(shade);

  // Brass finial at very top
  const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.065, 12, 12)), brassMat);
  finial.position.y = 3.55;
  lampGroup.add(finial);

  // Caustic refraction glow ring on desk around crystal base
  const causticTex = track(createCausticPoolTexture(maxAnisotropy));
  const causticMaterial = track(
    new THREE.MeshBasicMaterial({
      map: causticTex,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const causticDisc = new THREE.Mesh(track(new THREE.PlaneGeometry(3.4, 3.4)), causticMaterial);
  causticDisc.rotation.x = -Math.PI / 2;
  causticDisc.position.y = 0.012;
  lampGroup.add(causticDisc);

  // --- Lamp Lights (THE ONLY LIGHT SOURCE IN THE ROOM) ---
  // 1. Primary warm bulb PointLight with soft shadows
  const lampBulbLight = new THREE.PointLight(0xffbd73, 19, 34, 1.45);
  lampBulbLight.position.set(0, 2.55, 0);
  lampBulbLight.castShadow = !isSoftwareGl;
  lampBulbLight.shadow.mapSize.set(1024, 1024);
  lampBulbLight.shadow.camera.near = 0.4;
  lampBulbLight.shadow.camera.far = 26;
  lampBulbLight.shadow.bias = -0.002;
  lampBulbLight.shadow.normalBias = 0.03;
  lampBulbLight.shadow.radius = 4;
  lampGroup.add(lampBulbLight);

  // 2. Soft downward cone spill onto the desk, tower & keyboard
  const lampConeLight = new THREE.SpotLight(0xffca88, 16, 26, Math.PI * 0.44, 0.85, 1.35);
  lampConeLight.position.set(0, 2.5, 0);
  lampConeLight.target.position.set(4.5, -0.4, 2.2);
  lampGroup.add(lampConeLight);
  lampGroup.add(lampConeLight.target);

  // 3. Soft warm indirect bounce off the desk/wall onto the front & rear of the case
  const bounceLight = new THREE.PointLight(0xffae5c, 4.6, 19, 1.5);
  bounceLight.position.set(2.2, 2.1, -2.0);
  group.add(bounceLight);

  // Very dim night shadow floor so unlit corners aren't crushed pure #000000
  const nightFloor = new THREE.HemisphereLight(0x1f2233, 0x0b0907, 0.22);
  group.add(nightFloor);

  // ============================================================================
  // 4. 90s DESK CLUTTER (FLOPPIES, CDS, NOTEBOOK, CASSETTE, MUG — CLEAR OF MONITOR SPOT)
  // ============================================================================
  const makeFloppy = (x: number, y: number, z: number, ry: number, shellColor: number, kind: 'floppy1' | 'floppy2') => {
    const fGrp = new THREE.Group();
    fGrp.position.set(x, y, z);
    fGrp.rotation.y = ry;
    const shell = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.9, 0.034, 0.94)),
      track(new THREE.MeshStandardMaterial({ color: shellColor, roughness: 0.56 }))
    );
    shell.castShadow = true;
    shell.receiveShadow = true;
    fGrp.add(shell);

    const shutter = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.46, 0.038, 0.28)),
      track(new THREE.MeshStandardMaterial({ color: 0xb6b8ba, metalness: 0.78, roughness: 0.32 }))
    );
    shutter.position.set(0.06, 0, -0.32);
    fGrp.add(shutter);

    const lblTex = track(createClutterLabelTexture(kind, maxAnisotropy));
    const lbl = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.56, 0.44)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: lblTex,
          roughness: 0.8,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      )
    );
    lbl.rotation.x = -Math.PI / 2;
    lbl.position.set(0, 0.019, 0.14);
    fGrp.add(lbl);
    group.add(fGrp);
  };

  makeFloppy(-3.9, 0.017, 1.55, 0.24, 0x243448, 'floppy1');
  makeFloppy(-3.75, 0.051, 1.62, -0.18, 0x2c2c2e, 'floppy2');

  // CD Jewel Cases near back-left beside lamp
  const makeCdCase = (x: number, y: number, z: number, ry: number, kind: 'cd1' | 'cd2') => {
    const cGrp = new THREE.Group();
    cGrp.position.set(x, y, z);
    cGrp.rotation.y = ry;
    const caseTray = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.42, 0.095, 1.24)),
      track(new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.45 }))
    );
    caseTray.castShadow = true;
    caseTray.receiveShadow = true;
    cGrp.add(caseTray);

    const artTex = track(createClutterLabelTexture(kind, maxAnisotropy));
    const art = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.22, 1.18)),
      track(
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          map: artTex,
          roughness: 0.22,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      )
    );
    art.rotation.x = -Math.PI / 2;
    art.position.set(0.06, 0.05, 0);
    cGrp.add(art);
    group.add(cGrp);
  };
  makeCdCase(-4.8, 0.048, 0.35, 0.42, 'cd1');
  makeCdCase(-4.7, 0.144, 0.28, 0.15, 'cd2');

  // Spiral Notebook + Pen on far right desk corner
  const nbTex = track(createClutterLabelTexture('notebook', maxAnisotropy));
  const notebook = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.75, 0.09, 2.25)),
    track(new THREE.MeshStandardMaterial({ color: 0xffffff, map: nbTex, roughness: 0.82 }))
  );
  notebook.position.set(5.45, 0.045, 0.25);
  notebook.rotation.y = -0.22;
  notebook.castShadow = true;
  notebook.receiveShadow = true;
  group.add(notebook);

  const pen = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.032, 0.025, 1.35, 10)),
    track(new THREE.MeshStandardMaterial({ color: 0x214a8a, roughness: 0.35 }))
  );
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.36;
  pen.position.set(5.45, 0.115, 0.35);
  pen.castShadow = true;
  group.add(pen);

  // Cassette tape near notebook
  const cassTex = track(createClutterLabelTexture('cassette', maxAnisotropy));
  const cassette = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.02, 0.12, 0.64)),
    track(new THREE.MeshStandardMaterial({ color: 0xffffff, map: cassTex, roughness: 0.55 }))
  );
  cassette.position.set(5.35, 0.06, 2.1);
  cassette.rotation.y = 0.45;
  cassette.castShadow = true;
  group.add(cassette);

  // Ceramic Coffee Mug on desk near front-right
  const mugGrp = new THREE.Group();
  mugGrp.position.set(5.15, 0, -1.65);
  mugGrp.rotation.y = 2.45;
  const mugMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd6cfc2,
      roughness: 0.24,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
    })
  );
  const mugBody = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.38, 0.36, 0.88, 22)),
    mugMat
  );
  mugBody.position.y = 0.44;
  mugBody.castShadow = true;
  mugBody.receiveShadow = true;
  mugGrp.add(mugBody);

  const mugCoffee = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.33, 20)),
    track(new THREE.MeshStandardMaterial({ color: 0x1c110a, roughness: 0.18 }))
  );
  mugCoffee.rotation.x = -Math.PI / 2;
  mugCoffee.position.y = 0.86;
  mugGrp.add(mugCoffee);

  const mugHandle = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.21, 0.048, 10, 18, Math.PI)),
    mugMat
  );
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(0.36, 0.44, 0);
  mugGrp.add(mugHandle);
  group.add(mugGrp);

  return {
    group,
    lampRig: {
      lampBulbLight,
      lampConeLight,
      bounceLight,
      bulbMaterial,
      shadeMaterial,
      causticMaterial,
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
