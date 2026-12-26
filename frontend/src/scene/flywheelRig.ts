import * as THREE from 'three';
import {
  ALLOWED_MASSES,
  AXLE_HEIGHT_CM,
  INITIAL_SLACK_OFFSET_CM,
  MASS_HANGER_HEIGHT_CM,
  type AllowedMass,
  type SimulationSample,
} from '../physics/flywheelPhysics';
import type { LabTextures } from './textures';

/** World scale: 1 cm = 0.06 scene units. Floor is at Y = 0, wall front face at Z = 0. */
export const CM = 0.06;

export const RIG_CONSTANTS = {
  flywheelX: -2.1,
  axleY: AXLE_HEIGHT_CM * CM, // 7.32
  flywheelZ: 1.55,
  frontBearingZ: 2.18,
  rearBearingZ: 0.92,
  windingAxleStartZ: 2.38,
  windingAxleEndZ: 3.12,
  pinZ: 2.98,
  axleRadiusVis: 0.175,
  stringCoilRadius: 0.192,
  rimOuterRadius: 1.72,
  rimInnerRadius: 1.38,
  rimDepth: 0.44,
  whiteboardX: 2.85,
  whiteboardY: 6.1,
  whiteboardW: 5.0,
  whiteboardH: 3.75,
  rubberPadTopY: 0.18,
  // Pointer is placed cleanly at 10 o'clock (upper-left of rim, opposite string drop side)
  pointerAngleRad: (Math.PI * 5) / 6, // 150° from +X
};

export interface FlywheelRig {
  root: THREE.Group;
  rotatingGroup: THREE.Group;
  caliperGroup: THREE.Group;
  caliperSlidingJaw: THREE.Group;
  /** Update visuals for selected turns (n1) and slotted mass (m) while idle or animating. */
  updateVisualState: (
    sample: SimulationSample,
    selectedN1: number,
    selectedMass: AllowedMass,
  ) => void;
  /** Smoothly position 3D Vernier caliper between bench rack (0) and clamped on axle (1). */
  setCaliperInspectProgress: (progress: number, jawOpeningCm: number) => void;
  /** Flash the reference pointer briefly when chalk mark crosses. */
  setPointerFlash: (intensity: number) => void;
  dispose: () => void;
}

/** Build a realistic stepped cast-iron flywheel with 6 tapered beveled spokes + chalk mark. */
function buildFlywheelAssembly(
  castIronMat: THREE.MeshStandardMaterial,
  machinedRimMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  chalkMat: THREE.MeshStandardMaterial,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const wheel = new THREE.Group();

  // 1. Stepped heavy rim via LatheGeometry (axis along Y, rotated onto Z)
  const rOut = RIG_CONSTANTS.rimOuterRadius;
  const rIn = RIG_CONSTANTS.rimInnerRadius;
  const hd = RIG_CONSTANTS.rimDepth / 2;
  const profile = [
    new THREE.Vector2(rIn, -hd * 0.72),
    new THREE.Vector2(rIn + 0.05, -hd),
    new THREE.Vector2(rOut - 0.05, -hd),
    new THREE.Vector2(rOut, -hd + 0.05),
    new THREE.Vector2(rOut, hd - 0.05),
    new THREE.Vector2(rOut - 0.05, hd),
    new THREE.Vector2(rIn + 0.05, hd),
    new THREE.Vector2(rIn, hd * 0.72),
    new THREE.Vector2(rIn, -hd * 0.72),
  ];
  const rimGeo = new THREE.LatheGeometry(profile, 64);
  rimGeo.rotateX(Math.PI / 2);
  geometries.push(rimGeo);
  const rimMesh = new THREE.Mesh(rimGeo, castIronMat);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  wheel.add(rimMesh);

  // 2. Machined outer band accent ring (higher metalness/lower roughness contrast)
  const bandGeo = new THREE.CylinderGeometry(rOut + 0.008, rOut + 0.008, hd * 1.15, 64, 1, true);
  bandGeo.rotateX(Math.PI / 2);
  geometries.push(bandGeo);
  const bandMesh = new THREE.Mesh(bandGeo, machinedRimMat);
  wheel.add(bandMesh);

  // Front & back subtle chamfered machined trim rings
  const ringGeo = new THREE.TorusGeometry((rIn + rOut) * 0.5, 0.025, 10, 64);
  geometries.push(ringGeo);
  const frontRing = new THREE.Mesh(ringGeo, machinedRimMat);
  frontRing.position.z = hd + 0.004;
  wheel.add(frontRing);
  const backRing = new THREE.Mesh(ringGeo, machinedRimMat);
  backRing.position.z = -hd - 0.004;
  wheel.add(backRing);

  // 3. Central cast-iron hub boss
  const hubGeo = new THREE.CylinderGeometry(0.42, 0.44, 0.62, 32);
  hubGeo.rotateX(Math.PI / 2);
  geometries.push(hubGeo);
  const hubMesh = new THREE.Mesh(hubGeo, castIronMat);
  hubMesh.castShadow = true;
  hubMesh.receiveShadow = true;
  wheel.add(hubMesh);

  // Brass collar ring around hub face
  const hubCollarGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.68, 28);
  hubCollarGeo.rotateX(Math.PI / 2);
  geometries.push(hubCollarGeo);
  const hubCollar = new THREE.Mesh(hubCollarGeo, brassMat);
  wheel.add(hubCollar);

  // 4. Six tapered beveled spokes via ExtrudeGeometry
  const spokeShape = new THREE.Shape();
  spokeShape.moveTo(0.32, -0.13);
  spokeShape.lineTo(rIn + 0.06, -0.075);
  spokeShape.lineTo(rIn + 0.06, 0.075);
  spokeShape.lineTo(0.32, 0.13);
  spokeShape.closePath();

  const spokeGeo = new THREE.ExtrudeGeometry(spokeShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  spokeGeo.translate(0, 0, -0.07);
  geometries.push(spokeGeo);

  const boltGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.06, 6);
  boltGeo.rotateX(Math.PI / 2);
  geometries.push(boltGeo);

  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const spoke = new THREE.Mesh(spokeGeo, castIronMat);
    spoke.rotation.z = angle;
    spoke.castShadow = true;
    spoke.receiveShadow = true;
    wheel.add(spoke);

    // Subtle hub hex bolt between spokes
    const bolt = new THREE.Mesh(boltGeo, steelMat);
    bolt.position.set(
      Math.cos(angle + Math.PI / 6) * 0.34,
      Math.sin(angle + Math.PI / 6) * 0.34,
      0.32,
    );
    wheel.add(bolt);
  }

  // 5. Crisp white chalk reference mark painted at pointerAngleRad so at angleRad=0 it aligns with needle!
  const pA = RIG_CONSTANTS.pointerAngleRad;
  const chalkGroup = new THREE.Group();
  chalkGroup.rotation.z = pA;

  // Front face chalk stripe
  const chalkFrontGeo = new THREE.BoxGeometry(0.34, 0.095, 0.03);
  geometries.push(chalkFrontGeo);
  const chalkFront = new THREE.Mesh(chalkFrontGeo, chalkMat);
  chalkFront.position.set((rIn + rOut) * 0.5, 0, hd + 0.012);
  chalkGroup.add(chalkFront);

  // Outer rim edge chalk mark (highly visible from side angles too)
  const chalkEdgeGeo = new THREE.BoxGeometry(0.032, 0.11, RIG_CONSTANTS.rimDepth * 0.94);
  geometries.push(chalkEdgeGeo);
  const chalkEdge = new THREE.Mesh(chalkEdgeGeo, chalkMat);
  chalkEdge.position.set(rOut + 0.014, 0, 0);
  chalkGroup.add(chalkEdge);

  // Secondary chalk indicator dot on adjacent spoke so rotation reads unmistakably
  const chalkDotGeo = new THREE.BoxGeometry(0.18, 0.06, 0.025);
  geometries.push(chalkDotGeo);
  const chalkDot = new THREE.Mesh(chalkDotGeo, chalkMat);
  chalkDot.position.set(rIn - 0.18, 0, 0.095);
  chalkGroup.add(chalkDot);

  wheel.add(chalkGroup);

  return wheel;
}

/** Build a realistic steel Vernier caliper group for the bench/axle inspection animation. */
function buildVernierCaliper(
  steelMat: THREE.MeshStandardMaterial,
  darkSteelMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  caliperScaleMat: THREE.MeshStandardMaterial,
  geometries: THREE.BufferGeometry[],
): { group: THREE.Group; slidingJaw: THREE.Group } {
  const group = new THREE.Group();

  // Main graduated beam
  const beamGeo = new THREE.BoxGeometry(1.9, 0.24, 0.045);
  geometries.push(beamGeo);
  const beam = new THREE.Mesh(beamGeo, steelMat);
  beam.castShadow = true;
  group.add(beam);

  // Engraved scale face on beam front
  const scaleGeo = new THREE.PlaneGeometry(1.82, 0.2);
  geometries.push(scaleGeo);
  const scaleFace = new THREE.Mesh(scaleGeo, caliperScaleMat);
  scaleFace.position.z = 0.025;
  group.add(scaleFace);

  // Fixed jaw (left side, hanging downward)
  const jawShape = new THREE.Shape();
  jawShape.moveTo(0, 0);
  jawShape.lineTo(0.16, 0);
  jawShape.lineTo(0.16, -0.58);
  jawShape.lineTo(0.03, -0.78);
  jawShape.lineTo(0, -0.78);
  jawShape.closePath();

  const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 1,
  });
  jawGeo.translate(0, 0, -0.0225);
  geometries.push(jawGeo);

  const fixedJaw = new THREE.Mesh(jawGeo, steelMat);
  fixedJaw.position.set(-0.78, -0.12, 0);
  fixedJaw.scale.x = -1; // Flat measuring edge faces +X toward axle
  fixedJaw.position.x = -0.62;
  fixedJaw.castShadow = true;
  group.add(fixedJaw);

  // Upper inside-measurement nib (fixed)
  const nibGeo = new THREE.BoxGeometry(0.1, 0.28, 0.04);
  geometries.push(nibGeo);
  const fixedNib = new THREE.Mesh(nibGeo, darkSteelMat);
  fixedNib.position.set(-0.67, 0.26, 0);
  group.add(fixedNib);

  // Sliding Vernier jaw assembly
  const slidingJaw = new THREE.Group();
  const carriageGeo = new THREE.BoxGeometry(0.52, 0.34, 0.072);
  geometries.push(carriageGeo);
  const carriage = new THREE.Mesh(carriageGeo, darkSteelMat);
  carriage.position.set(0.26, 0, 0.005);
  slidingJaw.add(carriage);

  const moveJaw = new THREE.Mesh(jawGeo, steelMat);
  moveJaw.position.set(0, -0.12, 0);
  moveJaw.castShadow = true;
  slidingJaw.add(moveJaw);

  const moveNib = new THREE.Mesh(nibGeo, darkSteelMat);
  moveNib.position.set(0.05, 0.26, 0);
  slidingJaw.add(moveNib);

  // Brass locking thumb screw on top
  const screwGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.14, 16);
  geometries.push(screwGeo);
  const lockScrew = new THREE.Mesh(screwGeo, brassMat);
  lockScrew.position.set(0.26, 0.23, 0);
  slidingJaw.add(lockScrew);

  // Knurled thumb roller
  const rollerGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.05, 16);
  rollerGeo.rotateX(Math.PI / 2);
  geometries.push(rollerGeo);
  const roller = new THREE.Mesh(rollerGeo, brassMat);
  roller.position.set(0.42, -0.18, 0.01);
  slidingJaw.add(roller);

  slidingJaw.position.x = -0.26;
  group.add(slidingJaw);

  return { group, slidingJaw };
}

/** Build the helical wound string coil geometry around the axle for `turns` revolutions. */
function buildHelixCoilGeometry(turns: number, radius: number, lengthZ: number): THREE.TubeGeometry {
  const safeTurns = Math.max(0.05, turns);
  const points: THREE.Vector3[] = [];
  const segsPerTurn = 18;
  const totalSegs = Math.max(12, Math.ceil(safeTurns * segsPerTurn));
  const pitch = lengthZ / 8; // Fixed coil pitch matching max 8 turns
  const zStart = RIG_CONSTANTS.pinZ - safeTurns * pitch;

  for (let i = 0; i <= totalSegs; i++) {
    const u = i / totalSegs;
    const angle = u * safeTurns * Math.PI * 2;
    const z = zStart + u * safeTurns * pitch;
    // End at angle = 0 (+X tangent) where the vertical string drops off smoothly
    points.push(new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, z));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, Math.max(24, totalSegs), 0.015, 6, false);
}

export function createFlywheelRig(textures: LabTextures): FlywheelRig {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // --- Calibrated PBR Material Palette ---
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.wallColor,
      bumpMap: textures.wallBump,
      bumpScale: 0.015,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const dadoMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c3c22,
      roughness: 0.68,
      metalness: 0.0,
    }),
  );

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.floorColor,
      bumpMap: textures.floorBump,
      bumpScale: 0.025,
      roughness: 0.54,
      metalness: 0.02,
    }),
  );

  const castIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.castIronColor,
      bumpMap: textures.castIronBump,
      bumpScale: 0.028,
      roughness: 0.56,
      metalness: 0.62,
    }),
  );

  const machinedRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brushedSteelColor,
      bumpMap: textures.brushedSteelBump,
      bumpScale: 0.008,
      roughness: 0.24,
      metalness: 0.9,
    }),
  );

  const steelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.brushedSteelColor,
      bumpMap: textures.brushedSteelBump,
      bumpScale: 0.01,
      roughness: 0.2,
      metalness: 0.92,
      anisotropy: 0.65,
    }),
  );

  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.35,
      metalness: 0.82,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brassColor,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );

  const chalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.95,
      metalness: 0.0,
      emissive: 0x334155,
      emissiveIntensity: 0.14,
    }),
  );

  const pointerTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.35,
      metalness: 0.15,
      emissive: 0x991b1b,
      emissiveIntensity: 0.0,
    }),
  );

  const stringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6dcc8,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e242b,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );

  const oakMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.oakColor,
      roughness: 0.58,
      metalness: 0.0,
    }),
  );

  const whiteboardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.whiteboardColor,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }),
  );

  const aluminumFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6b4423,
      roughness: 0.6,
      metalness: 0.02,
    }),
  );

  const meterScaleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.meterScaleColor,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.14,
    }),
  );

  const caliperScaleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.caliperScaleColor,
      roughness: 0.38,
      metalness: 0.4,
    }),
  );

  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );

  // =========================================================
  // 1. ARCHITECTURAL PHYSICS LAB ROOM (Bright Daylight)
  // =========================================================
  const floorGeo = trackGeo(new THREE.PlaneGeometry(34, 24));
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  root.add(floor);

  const wallGeo = trackGeo(new THREE.BoxGeometry(34, 15, 0.4));
  const backWall = new THREE.Mesh(wallGeo, wallMat);
  backWall.position.set(0, 7.5, -0.2);
  backWall.receiveShadow = true;
  root.add(backWall);

  // Subtle dark slate dado rail & lower baseboard trim
  const baseboardGeo = trackGeo(new THREE.BoxGeometry(34, 0.36, 0.08));
  const baseboard = new THREE.Mesh(baseboardGeo, dadoMat);
  baseboard.position.set(0, 0.18, 0.04);
  baseboard.receiveShadow = true;
  root.add(baseboard);

  const dadoRailGeo = trackGeo(new THREE.BoxGeometry(34, 0.14, 0.11));
  const dadoRail = new THREE.Mesh(dadoRailGeo, dadoMat);
  dadoRail.position.set(0, 3.65, 0.05);
  dadoRail.receiveShadow = true;
  root.add(dadoRail);

  // Side lab oak bench table (right edge beneath whiteboard, grounded flush at Y = 0)
  const benchGroup = new THREE.Group();
  const benchTopGeo = trackGeo(new THREE.BoxGeometry(5.6, 0.18, 1.8));
  const benchTop = new THREE.Mesh(benchTopGeo, oakMat);
  benchTop.position.set(0, 2.76, 0.9);
  benchTop.castShadow = true;
  benchTop.receiveShadow = true;
  benchGroup.add(benchTop);

  const legGeo = trackGeo(new THREE.BoxGeometry(0.16, 2.67, 0.16));
  [
    [-2.55, 1.335, 0.2],
    [2.55, 1.335, 0.2],
    [-2.55, 1.335, 1.6],
    [2.55, 1.335, 1.6],
  ].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, darkSteelMat);
    leg.position.set(lx, ly, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    benchGroup.add(leg);
  });
  benchGroup.position.set(RIG_CONSTANTS.whiteboardX, 0, 0.06);
  root.add(benchGroup);

  // Soft contact shadow disc under lab bench
  const benchShadowGeo = trackGeo(new THREE.PlaneGeometry(6.8, 2.6));
  benchShadowGeo.rotateX(-Math.PI / 2);
  const benchShadow = new THREE.Mesh(benchShadowGeo, contactShadowMat);
  benchShadow.position.set(RIG_CONSTANTS.whiteboardX, 0.015, 0.96);
  root.add(benchShadow);

  // =========================================================
  // 2. LAB REFERENCE WHITEBOARD (Mounted Right Beside Flywheel)
  // =========================================================
  const boardGroup = new THREE.Group();
  const boardBackingGeo = trackGeo(
    new THREE.BoxGeometry(RIG_CONSTANTS.whiteboardW, RIG_CONSTANTS.whiteboardH, 0.07),
  );
  const boardBacking = new THREE.Mesh(boardBackingGeo, whiteboardMat);
  boardBacking.castShadow = true;
  boardBacking.receiveShadow = true;
  boardGroup.add(boardBacking);

  // Aluminum perimeter frame
  const fThick = 0.09;
  const fDepth = 0.11;
  const topFrameGeo = trackGeo(
    new THREE.BoxGeometry(RIG_CONSTANTS.whiteboardW + fThick * 2, fThick, fDepth),
  );
  const sideFrameGeo = trackGeo(
    new THREE.BoxGeometry(fThick, RIG_CONSTANTS.whiteboardH, fDepth),
  );
  const topFrame = new THREE.Mesh(topFrameGeo, aluminumFrameMat);
  topFrame.position.y = RIG_CONSTANTS.whiteboardH / 2 + fThick / 2;
  boardGroup.add(topFrame);

  const botFrame = new THREE.Mesh(topFrameGeo, aluminumFrameMat);
  botFrame.position.y = -RIG_CONSTANTS.whiteboardH / 2 - fThick / 2;
  boardGroup.add(botFrame);

  const leftFrame = new THREE.Mesh(sideFrameGeo, aluminumFrameMat);
  leftFrame.position.x = -RIG_CONSTANTS.whiteboardW / 2 - fThick / 2;
  boardGroup.add(leftFrame);

  const rightFrame = new THREE.Mesh(sideFrameGeo, aluminumFrameMat);
  rightFrame.position.x = RIG_CONSTANTS.whiteboardW / 2 + fThick / 2;
  boardGroup.add(rightFrame);

  // Wooden chalk tray with chalk sticks (white, yellow, coral) + felt eraser
  const trayGeo = trackGeo(new THREE.BoxGeometry(RIG_CONSTANTS.whiteboardW + fThick * 2, 0.075, 0.28));
  const tray = new THREE.Mesh(trayGeo, aluminumFrameMat);
  tray.position.set(0, -RIG_CONSTANTS.whiteboardH / 2 - fThick, 0.14);
  tray.castShadow = true;
  boardGroup.add(tray);

  const chalkStickGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 10));
  chalkStickGeo.rotateZ(Math.PI / 2);
  const whiteChalkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.95 }));
  const yellowChalkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.95 }));
  const pinkChalkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.95 }));
  const whiteChalk = new THREE.Mesh(chalkStickGeo, whiteChalkMat);
  whiteChalk.position.set(-1.35, -RIG_CONSTANTS.whiteboardH / 2 - fThick + 0.065, 0.16);
  boardGroup.add(whiteChalk);
  const yellowChalk = new THREE.Mesh(chalkStickGeo, yellowChalkMat);
  yellowChalk.position.set(-0.85, -RIG_CONSTANTS.whiteboardH / 2 - fThick + 0.065, 0.19);
  yellowChalk.rotation.y = 0.09;
  boardGroup.add(yellowChalk);
  const pinkChalk = new THREE.Mesh(chalkStickGeo, pinkChalkMat);
  pinkChalk.position.set(-0.35, -RIG_CONSTANTS.whiteboardH / 2 - fThick + 0.065, 0.15);
  pinkChalk.rotation.y = -0.06;
  boardGroup.add(pinkChalk);

  // Classic wooden-backed felt chalkboard eraser
  const eraserWoodGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.1, 0.2));
  const eraserFeltGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.08, 0.2));
  const eraserFeltMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.98 }));
  const eraserWood = new THREE.Mesh(eraserWoodGeo, oakMat);
  eraserWood.position.set(1.2, -RIG_CONSTANTS.whiteboardH / 2 - fThick + 0.125, 0.16);
  boardGroup.add(eraserWood);
  const eraserFelt = new THREE.Mesh(eraserFeltGeo, eraserFeltMat);
  eraserFelt.position.set(1.2, -RIG_CONSTANTS.whiteboardH / 2 - fThick + 0.045, 0.16);
  boardGroup.add(eraserFelt);

  boardGroup.position.set(RIG_CONSTANTS.whiteboardX, RIG_CONSTANTS.whiteboardY, 0.05);
  root.add(boardGroup);

  // Classic round analog school wall clock above the chalkboard
  const clockGroup = new THREE.Group();
  const clockRimGeo = trackGeo(new THREE.TorusGeometry(0.56, 0.065, 14, 40));
  const clockRim = new THREE.Mesh(clockRimGeo, aluminumFrameMat);
  clockGroup.add(clockRim);
  const clockFaceGeo = trackGeo(new THREE.CylinderGeometry(0.53, 0.53, 0.06, 36));
  clockFaceGeo.rotateX(Math.PI / 2);
  const clockFaceMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfbf6ea, roughness: 0.85 }));
  const clockFace = new THREE.Mesh(clockFaceGeo, clockFaceMat);
  clockFace.position.z = -0.02;
  clockGroup.add(clockFace);
  // Subtle hour ticks
  const tickGeo = trackGeo(new THREE.BoxGeometry(0.025, 0.09, 0.015));
  const tickMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }));
  for (let h = 0; h < 12; h++) {
    const a = (h * Math.PI) / 6;
    const tick = new THREE.Mesh(tickGeo, tickMat);
    tick.position.set(Math.sin(a) * 0.43, Math.cos(a) * 0.43, 0.02);
    tick.rotation.z = -a;
    clockGroup.add(tick);
  }
  // Hour & minute hands (set to 10:10 classic display angle)
  const hrGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.28, 0.015));
  hrGeo.translate(0, 0.11, 0);
  const hrHand = new THREE.Mesh(hrGeo, tickMat);
  hrHand.position.z = 0.032;
  hrHand.rotation.z = 0.92;
  clockGroup.add(hrHand);
  const minGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.39, 0.015));
  minGeo.translate(0, 0.16, 0);
  const minHand = new THREE.Mesh(minGeo, tickMat);
  minHand.position.z = 0.04;
  minHand.rotation.z = -0.98;
  clockGroup.add(minHand);
  const capGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12));
  capGeo.rotateX(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, brassMat);
  cap.position.z = 0.046;
  clockGroup.add(cap);
  clockGroup.position.set(RIG_CONSTANTS.whiteboardX, RIG_CONSTANTS.whiteboardY + 2.82, 0.09);
  root.add(clockGroup);

  // =========================================================
  // 3. WALL-MOUNTED CAST-IRON BRACKET & BEARINGS
  // =========================================================
  const mountGroup = new THREE.Group();
  mountGroup.position.set(RIG_CONSTANTS.flywheelX, 0, 0);

  // Heavy wall anchor backing plate (mounted flush at Z = 0)
  const plateGeo = trackGeo(new THREE.BoxGeometry(2.1, 3.8, 0.18));
  const wallPlate = new THREE.Mesh(plateGeo, castIronMat);
  wallPlate.position.set(0, RIG_CONSTANTS.axleY - 0.55, 0.09);
  wallPlate.castShadow = true;
  wallPlate.receiveShadow = true;
  mountGroup.add(wallPlate);

  // 4 hex wall anchor bolts + washers
  const anchorGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 6));
  anchorGeo.rotateX(Math.PI / 2);
  [
    [-0.78, RIG_CONSTANTS.axleY + 0.95],
    [0.78, RIG_CONSTANTS.axleY + 0.95],
    [-0.78, RIG_CONSTANTS.axleY - 2.05],
    [0.78, RIG_CONSTANTS.axleY - 2.05],
  ].forEach(([bx, by]) => {
    const bolt = new THREE.Mesh(anchorGeo, steelMat);
    bolt.position.set(bx, by, 0.21);
    mountGroup.add(bolt);
  });

  // Heavy vertical twin-arm cantilever bracket framing the flywheel
  const armShape = new THREE.Shape();
  armShape.moveTo(0, -1.9);
  armShape.lineTo(0.22, -1.9);
  armShape.lineTo(2.45, -0.32);
  armShape.lineTo(2.45, 0.28);
  armShape.lineTo(0, 0.72);
  armShape.closePath();

  const armGeo = trackGeo(
    new THREE.ExtrudeGeometry(armShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    }),
  );
  armGeo.rotateY(-Math.PI / 2); // Extrusion along -X, shape X maps to +Z!

  const rearArm = new THREE.Mesh(armGeo, castIronMat);
  rearArm.position.set(0.11, RIG_CONSTANTS.axleY - 0.18, 0.16);
  rearArm.castShadow = true;
  rearArm.receiveShadow = true;
  mountGroup.add(rearArm);

  // Overhead horizontal bearing beam connecting wall plate directly to front bearing saddle
  const bridgeTopGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.24, 2.52));
  const bridgeTop = new THREE.Mesh(bridgeTopGeo, castIronMat);
  bridgeTop.position.set(0, RIG_CONSTANTS.axleY + 2.04, 1.26);
  bridgeTop.castShadow = true;
  mountGroup.add(bridgeTop);

  // Front vertical fork post dropping cleanly from overhead beam to front pillow-block bearing
  const frontPostGeo = trackGeo(new THREE.BoxGeometry(0.32, 2.26, 0.24));
  const frontPost = new THREE.Mesh(frontPostGeo, castIronMat);
  frontPost.position.set(0, RIG_CONSTANTS.axleY + 0.98, RIG_CONSTANTS.frontBearingZ + 0.02);
  frontPost.castShadow = true;
  mountGroup.add(frontPost);

  // Rear vertical strut anchoring upper beam to wall plate
  const rearStrutGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.85, 0.24));
  const rearStrut = new THREE.Mesh(rearStrutGeo, castIronMat);
  rearStrut.position.set(0, RIG_CONSTANTS.axleY + 1.56, 0.28);
  rearStrut.castShadow = true;
  mountGroup.add(rearStrut);

  // Twin low-friction brass/steel pillow-block bearing housings
  const buildBearing = (zPos: number) => {
    const bg = new THREE.Group();
    const housingGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 28));
    housingGeo.rotateX(Math.PI / 2);
    const housing = new THREE.Mesh(housingGeo, darkSteelMat);
    housing.castShadow = true;
    bg.add(housing);

    const bushingGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 28));
    bushingGeo.rotateX(Math.PI / 2);
    const bushing = new THREE.Mesh(bushingGeo, brassMat);
    bg.add(bushing);

    // Oil cup cap on top of bearing
    const oilCupGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.04, 0.14, 12));
    const oilCup = new THREE.Mesh(oilCupGeo, brassMat);
    oilCup.position.set(0, 0.36, 0);
    bg.add(oilCup);

    bg.position.set(0, RIG_CONSTANTS.axleY, zPos);
    return bg;
  };

  mountGroup.add(buildBearing(RIG_CONSTANTS.rearBearingZ));
  mountGroup.add(buildBearing(RIG_CONSTANTS.frontBearingZ));

  // Rigid brass reference pointer needle mounted at pointerAngleRad (10 o'clock)
  const pA = RIG_CONSTANTS.pointerAngleRad;
  const pointerBracket = new THREE.Group();
  const stemGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.045, 0.65, 12));
  stemGeo.rotateX(Math.PI / 2);
  const pStem = new THREE.Mesh(stemGeo, brassMat);
  pStem.position.set(
    Math.cos(pA) * (RIG_CONSTANTS.rimOuterRadius + 0.18),
    RIG_CONSTANTS.axleY + Math.sin(pA) * (RIG_CONSTANTS.rimOuterRadius + 0.18),
    RIG_CONSTANTS.flywheelZ + 0.35,
  );
  pointerBracket.add(pStem);

  const armPointerGeo = trackGeo(new THREE.BoxGeometry(0.07, 0.07, 0.5));
  const armPointer = new THREE.Mesh(armPointerGeo, darkSteelMat);
  armPointer.position.set(
    Math.cos(pA) * (RIG_CONSTANTS.rimOuterRadius + 0.18),
    RIG_CONSTANTS.axleY + Math.sin(pA) * (RIG_CONSTANTS.rimOuterRadius + 0.18) + 0.15,
    RIG_CONSTANTS.flywheelZ - 0.15,
  );
  pointerBracket.add(armPointer);

  // Horizontal strut from overhead beam to pointer clamp
  const pStrutGeo = trackGeo(new THREE.BoxGeometry(1.72, 0.07, 0.08));
  const pStrut = new THREE.Mesh(pStrutGeo, darkSteelMat);
  pStrut.position.set(-0.82, RIG_CONSTANTS.axleY + 2.04, RIG_CONSTANTS.flywheelZ + 0.34);
  pointerBracket.add(pStrut);

  const pDropGeo = trackGeo(new THREE.BoxGeometry(0.07, 1.12, 0.08));
  const pDrop = new THREE.Mesh(pDropGeo, darkSteelMat);
  pDrop.position.set(-1.65, RIG_CONSTANTS.axleY + 1.5, RIG_CONSTANTS.flywheelZ + 0.34);
  pointerBracket.add(pDrop);

  // Crisp red needle pointing straight radially inward at chalk mark
  const needleGeo = trackGeo(new THREE.ConeGeometry(0.06, 0.3, 12));
  needleGeo.rotateZ(pA + Math.PI / 2);
  const needle = new THREE.Mesh(needleGeo, pointerTipMat);
  needle.position.set(
    Math.cos(pA) * (RIG_CONSTANTS.rimOuterRadius + 0.14),
    RIG_CONSTANTS.axleY + Math.sin(pA) * (RIG_CONSTANTS.rimOuterRadius + 0.14),
    RIG_CONSTANTS.flywheelZ + 0.24,
  );
  pointerBracket.add(needle);
  mountGroup.add(pointerBracket);

  // Vertical varnished wooden meter scale mounted beside the falling mass path on the wall
  const scaleBackGeo = trackGeo(new THREE.BoxGeometry(0.56, 6.32, 0.04));
  const scaleBack = new THREE.Mesh(scaleBackGeo, dadoMat);
  scaleBack.position.set(1.18, 4.3, 0.025);
  mountGroup.add(scaleBack);

  const scaleBoardGeo = trackGeo(new THREE.BoxGeometry(0.46, 6.2, 0.06));
  const scaleBoard = new THREE.Mesh(scaleBoardGeo, meterScaleMat);
  scaleBoard.position.set(1.18, 4.3, 0.06);
  scaleBoard.receiveShadow = true;
  mountGroup.add(scaleBoard);

  // Thick rubber landing pad on floor directly beneath falling mass
  const padGeo = trackGeo(
    new THREE.BoxGeometry(1.15, RIG_CONSTANTS.rubberPadTopY, 1.15),
  );
  const rubberPad = new THREE.Mesh(padGeo, rubberMat);
  rubberPad.position.set(
    RIG_CONSTANTS.axleRadiusVis,
    RIG_CONSTANTS.rubberPadTopY / 2,
    RIG_CONSTANTS.pinZ - 0.15,
  );
  rubberPad.receiveShadow = true;
  rubberPad.castShadow = true;
  mountGroup.add(rubberPad);

  // Soft floor contact shadow directly under flywheel & wall mount
  const fwShadowGeo = trackGeo(new THREE.PlaneGeometry(4.4, 3.6));
  fwShadowGeo.rotateX(-Math.PI / 2);
  const fwShadow = new THREE.Mesh(fwShadowGeo, contactShadowMat);
  fwShadow.position.set(0, 0.015, 1.85);
  mountGroup.add(fwShadow);

  root.add(mountGroup);

  // =========================================================
  // 4. ROTATING FLYWHEEL, STEEL AXLE & WINDING PIN
  // =========================================================
  const rotatingGroup = new THREE.Group();
  rotatingGroup.position.set(
    RIG_CONSTANTS.flywheelX,
    RIG_CONSTANTS.axleY,
    0,
  );

  // Continuous horizontal precision steel axle extending past front bearing
  const axleLen = 2.75;
  const axleGeo = trackGeo(
    new THREE.CylinderGeometry(
      RIG_CONSTANTS.axleRadiusVis,
      RIG_CONSTANTS.axleRadiusVis,
      axleLen,
      32,
    ),
  );
  axleGeo.rotateX(Math.PI / 2);
  const axleMesh = new THREE.Mesh(axleGeo, steelMat);
  axleMesh.position.z = RIG_CONSTANTS.rearBearingZ + axleLen / 2 - 0.25;
  axleMesh.castShadow = true;
  rotatingGroup.add(axleMesh);

  // Small brass winding peg/pin protruding radially on the axle (at +X, angle 0)
  const pinGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.032, 0.26, 12));
  pinGeo.rotateZ(-Math.PI / 2);
  const axlePin = new THREE.Mesh(pinGeo, brassMat);
  axlePin.position.set(RIG_CONSTANTS.axleRadiusVis + 0.07, 0, RIG_CONSTANTS.pinZ);
  rotatingGroup.add(axlePin);

  // Heavy cast-iron spoked flywheel centered at flywheelZ
  const wheelAssembly = buildFlywheelAssembly(
    castIronMat,
    machinedRimMat,
    steelMat,
    brassMat,
    chalkMat,
    geometries,
  );
  wheelAssembly.position.z = RIG_CONSTANTS.flywheelZ;
  rotatingGroup.add(wheelAssembly);

  root.add(rotatingGroup);

  // =========================================================
  // 5. DYNAMIC WOUND STRING, DETACHABLE LOOP & SLOTTED MASSES
  // =========================================================
  const stringGroup = new THREE.Group();
  stringGroup.position.set(RIG_CONSTANTS.flywheelX, 0, 0);
  root.add(stringGroup);

  // Dynamic wound coil mesh (rebuilt only when remaining turns change appreciably)
  let currentCoilTurns = -1;
  let coilGeo = buildHelixCoilGeometry(6, RIG_CONSTANTS.stringCoilRadius, 0.52);
  const coilMesh = new THREE.Mesh(coilGeo, stringMat);
  coilMesh.position.y = RIG_CONSTANTS.axleY;
  coilMesh.castShadow = true;
  stringGroup.add(coilMesh);

  // Hanging vertical taut string from axle tangent to mass hanger hook
  const verticalStringGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 1, 8));
  const verticalString = new THREE.Mesh(verticalStringGeo, stringMat);
  verticalString.castShadow = true;
  stringGroup.add(verticalString);

  // Detached loop ring at top end of falling string (becomes visible as it slips off pin!)
  const loopGeo = trackGeo(new THREE.TorusGeometry(0.045, 0.011, 8, 16));
  const detachLoop = new THREE.Mesh(loopGeo, brassMat);
  detachLoop.visible = false;
  stringGroup.add(detachLoop);

  // Slotted Mass Hanger Assembly (brass base disc + central stem + hook + up to 5 stacked discs)
  const hangerGroup = new THREE.Group();
  const baseDiscGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.34, 0.075, 28));
  const baseDisc = new THREE.Mesh(baseDiscGeo, brassMat);
  baseDisc.position.y = 0.0375;
  baseDisc.castShadow = true;
  baseDisc.receiveShadow = true;
  hangerGroup.add(baseDisc);

  const stemHangerGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, MASS_HANGER_HEIGHT_CM * CM - 0.14, 12));
  const stemHanger = new THREE.Mesh(stemHangerGeo, steelMat);
  stemHanger.position.y = (MASS_HANGER_HEIGHT_CM * CM - 0.14) / 2 + 0.07;
  stemHanger.castShadow = true;
  hangerGroup.add(stemHanger);

  const hookGeo = trackGeo(new THREE.TorusGeometry(0.08, 0.02, 8, 18, Math.PI * 1.4));
  const hook = new THREE.Mesh(hookGeo, steelMat);
  hook.position.y = MASS_HANGER_HEIGHT_CM * CM - 0.02;
  hook.rotation.z = Math.PI * 0.2;
  hangerGroup.add(hook);

  // Stackable 50g brass slotted mass discs (100g = base + 1 disc, 150g = +2, ..., 300g = +5)
  const discGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.11, 28));
  const slotMarkGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.114, 0.26));
  const massDiscs: THREE.Group[] = [];
  for (let i = 0; i < ALLOWED_MASSES.length; i++) {
    const dg = new THREE.Group();
    const dMesh = new THREE.Mesh(discGeo, i % 2 === 0 ? brassMat : darkSteelMat);
    dMesh.castShadow = true;
    dMesh.receiveShadow = true;
    dg.add(dMesh);

    const slotCut = new THREE.Mesh(slotMarkGeo, rubberMat);
    slotCut.position.z = 0.09;
    dg.add(slotCut);

    dg.position.y = 0.13 + i * 0.115;
    hangerGroup.add(dg);
    massDiscs.push(dg);
  }
  stringGroup.add(hangerGroup);

  // Dynamic contact shadow disc directly on rubber pad beneath mass hanger
  const massShadowGeo = trackGeo(new THREE.PlaneGeometry(0.95, 0.95));
  massShadowGeo.rotateX(-Math.PI / 2);
  const massShadow = new THREE.Mesh(massShadowGeo, contactShadowMat);
  massShadow.position.set(
    RIG_CONSTANTS.axleRadiusVis,
    RIG_CONSTANTS.rubberPadTopY + 0.008,
    RIG_CONSTANTS.pinZ - 0.15,
  );
  stringGroup.add(massShadow);

  // =========================================================
  // 6. 3D VERNIER CALIPER (Rests on Bench; Animates onto Axle)
  // =========================================================
  const { group: caliperGroup, slidingJaw: caliperSlidingJaw } = buildVernierCaliper(
    steelMat,
    darkSteelMat,
    brassMat,
    caliperScaleMat,
    geometries,
  );
  const benchCaliperPos = new THREE.Vector3(RIG_CONSTANTS.whiteboardX - 1.25, 2.885, 1.35);
  const benchCaliperRot = new THREE.Euler(-Math.PI / 2, 0, 0.12);
  const axleCaliperPos = new THREE.Vector3(
    RIG_CONSTANTS.flywheelX - 0.56,
    RIG_CONSTANTS.axleY + 0.445,
    RIG_CONSTANTS.windingAxleEndZ - 0.18,
  );
  const axleCaliperRot = new THREE.Euler(0, 0, Math.PI / 2); // Jaws wrap squarely around steel axle
  caliperGroup.position.copy(benchCaliperPos);
  caliperGroup.rotation.copy(benchCaliperRot);
  root.add(caliperGroup);

  // --- Update Methods ---
  const _tempPos = new THREE.Vector3();
  const _tempQuatA = new THREE.Quaternion().setFromEuler(benchCaliperRot);
  const _tempQuatB = new THREE.Quaternion().setFromEuler(axleCaliperRot);

  function updateVisualState(
    sample: SimulationSample,
    selectedN1: number,
    selectedMass: AllowedMass,
  ): void {
    // Keep parameter referenced for clarity
    void selectedN1;
    // 1. Rotate flywheel + axle + pin clockwise (+angleRad around -Z)
    rotatingGroup.rotation.z = -sample.angleRad;

    // 2. Update slotted discs matching selected mass (100g => 1 disc .. 300g => 5 discs)
    const numDiscs = Math.max(1, Math.min(5, Math.round((selectedMass - 50) / 50)));
    for (let i = 0; i < massDiscs.length; i++) {
      massDiscs[i].visible = i < numDiscs;
    }

    // 3. Update wound helical coil turns around axle during Stage 1
    if (sample.stringDetached || sample.remainingTurns <= 0.04) {
      coilMesh.visible = false;
    } else {
      coilMesh.visible = true;
      const quantized = Math.round(sample.remainingTurns * 12) / 12;
      if (Math.abs(quantized - currentCoilTurns) > 0.01) {
        currentCoilTurns = quantized;
        coilGeo.dispose();
        coilGeo = buildHelixCoilGeometry(
          quantized,
          RIG_CONSTANTS.stringCoilRadius,
          0.52,
        );
        coilMesh.geometry = coilGeo;
      }
    }

    // 4. Position vertical string and slotted mass hanger cleanly above rubber pad
    const tangentX = RIG_CONSTANTS.stringCoilRadius;
    const tangentZ = RIG_CONSTANTS.pinZ - 0.14;
    const hangerHeight = MASS_HANGER_HEIGHT_CM * CM;
    const baseTopY = RIG_CONSTANTS.axleY - INITIAL_SLACK_OFFSET_CM * CM;

    if (!sample.stringDetached) {
      const dropY = sample.heightFallenCm * CM;
      const hangerTopY = Math.max(
        RIG_CONSTANTS.rubberPadTopY + hangerHeight,
        baseTopY - dropY,
      );
      const hangerBottomY = hangerTopY - hangerHeight;
      const stringLen = Math.max(0.1, RIG_CONSTANTS.axleY - hangerTopY);

      verticalString.visible = true;
      verticalString.scale.set(1, stringLen, 1);
      verticalString.position.set(
        tangentX,
        hangerTopY + stringLen / 2,
        tangentZ,
      );

      detachLoop.visible = false;
      hangerGroup.position.set(tangentX, hangerBottomY, tangentZ);
      hangerGroup.rotation.z = 0;
    } else {
      // Stage 2: Loop slips cleanly off pin & drops gently onto rubber pad attached to string
      const stage1Drop = sample.heightFallenCm * CM;
      const detachTopY = baseTopY - stage1Drop;
      const postDrop = sample.postDetachDropCm * CM;
      const hangerTopY = Math.max(
        RIG_CONSTANTS.rubberPadTopY + hangerHeight,
        detachTopY - postDrop,
      );
      const hangerBottomY = hangerTopY - hangerHeight;
      const landed = hangerBottomY <= RIG_CONSTANTS.rubberPadTopY + 0.03;

      if (landed) {
        // String and brass loop rest gently coiled right onto the pad beside the hanger hook
        verticalString.visible = false;
        detachLoop.visible = true;
        detachLoop.position.set(tangentX + 0.34, RIG_CONSTANTS.rubberPadTopY + 0.03, tangentZ + 0.22);
        detachLoop.rotation.x = Math.PI / 2;
      } else {
        const fallenStringLen = Math.max(0.45, Math.min(1.5, RIG_CONSTANTS.axleY - hangerTopY - 0.08));
        const stringTopY = hangerTopY + fallenStringLen;
        verticalString.visible = true;
        verticalString.scale.set(1, fallenStringLen, 1);
        verticalString.position.set(tangentX + 0.09, hangerTopY + fallenStringLen / 2, tangentZ + 0.06);

        detachLoop.visible = true;
        detachLoop.position.set(tangentX + 0.09, stringTopY + 0.025, tangentZ + 0.06);
        detachLoop.rotation.x = 0;
      }

      hangerGroup.position.set(tangentX + 0.09, hangerBottomY, tangentZ + 0.06);
      // Slight tilt once resting on rubber mat feels physically grounded
      hangerGroup.rotation.z = landed ? 0.06 : 0;
    }

    // Scale shadow smoothly with height above rubber pad
    const heightAbovePad = Math.max(0, hangerGroup.position.y - RIG_CONSTANTS.rubberPadTopY);
    const s = 1 + Math.min(0.65, heightAbovePad * 0.14);
    massShadow.scale.set(s, s, 1);
    (massShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.16,
      0.56 - heightAbovePad * 0.08,
    );
  }

  function setCaliperInspectProgress(progress: number, jawOpeningCm: number): void {
    const t = THREE.MathUtils.clamp(progress, 0, 1);
    _tempPos.lerpVectors(benchCaliperPos, axleCaliperPos, t);
    caliperGroup.position.copy(_tempPos);
    caliperGroup.quaternion.slerpQuaternions(_tempQuatA, _tempQuatB, t);
    // Move sliding jaw according to cm opening (visual axle diameter ~0.35 units)
    const openUnits = THREE.MathUtils.clamp(jawOpeningCm * 0.14, 0.02, 0.9);
    caliperSlidingJaw.position.x = -0.62 + openUnits;
  }

  function setPointerFlash(intensity: number): void {
    pointerTipMat.emissiveIntensity = THREE.MathUtils.clamp(intensity, 0, 1.4);
  }

  // Initial pose
  updateVisualState(
    {
      phase: 'idle',
      simTimeSec: 0,
      angleRad: 0,
      angularVelocity: 0,
      unwoundTurns: 0,
      remainingTurns: 6,
      heightFallenCm: 0,
      stringDetached: false,
      postDetachDropCm: 0,
      freeRotations: 0,
      chalkCrossings: 0,
      coastElapsedSec: 0,
    },
    6,
    200,
  );

  return {
    root,
    rotatingGroup,
    caliperGroup,
    caliperSlidingJaw,
    updateVisualState,
    setCaliperInspectProgress,
    setPointerFlash,
    dispose: () => {
      coilGeo.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
