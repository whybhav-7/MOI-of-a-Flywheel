import * as THREE from 'three';

function makeSeededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  // Leave data/bump/roughness maps in linear color space
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface LabTextures {
  castIronColor: THREE.CanvasTexture;
  castIronBump: THREE.CanvasTexture;
  brushedSteelColor: THREE.CanvasTexture;
  brushedSteelBump: THREE.CanvasTexture;
  brassColor: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  floorColor: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  oakColor: THREE.CanvasTexture;
  whiteboardColor: THREE.CanvasTexture;
  meterScaleColor: THREE.CanvasTexture;
  caliperScaleColor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

/** Generate crisp cast-iron mottled texture + bump map. */
function buildCastIronMaps(anisotropy: number): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = '#2d333b';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = makeSeededRandom(101);
  for (let i = 0; i < 6000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 2.1;
    const shade = 34 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bump = 95 + Math.floor(rand() * 75);
    bCtx.fillStyle = `rgb(${bump},${bump},${bump})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  return {
    color: finalizeColorTexture(cCanvas, anisotropy, 2, 2),
    bump: finalizeDataTexture(bCanvas, anisotropy, 2, 2),
  };
}

/** Generate lathe-brushed steel texture + bump map. */
function buildBrushedSteelMaps(anisotropy: number): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = '#c8cfd6';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = makeSeededRandom(202);
  for (let y = 0; y < size; y++) {
    const v = 186 + Math.floor((rand() - 0.5) * 32);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 6},0.45)`;
    ctx.fillRect(0, y, size, 1);

    const b = 110 + Math.floor(rand() * 38);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(0, y, size, 1);
  }

  return {
    color: finalizeColorTexture(cCanvas, anisotropy, 1, 1),
    bump: finalizeDataTexture(bCanvas, anisotropy, 1, 1),
  };
}

/** Generate brushed brass texture for masses, collars, and brackets. */
function buildBrassMap(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#caa14b';
  ctx.fillRect(0, 0, size, size);

  const rand = makeSeededRandom(303);
  for (let y = 0; y < size; y++) {
    const d = Math.floor((rand() - 0.5) * 26);
    ctx.fillStyle = `rgba(${204 + d},${162 + d},${76 + Math.floor(d * 0.6)},0.5)`;
    ctx.fillRect(0, y, size, 1);
  }

  return finalizeColorTexture(canvas, anisotropy, 1, 1);
}

/** Generate bright matte plaster lab wall texture + fine grain bump map. */
function buildWallMaps(anisotropy: number): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  // Warm institutional school-lab wall: soft ivory plaster above classic olive-sage wainscot
  // Wall spans Y = 0..15; wooden dado rail sits at Y = 3.65 (gradient stop 1 - 3.65/15 = 0.7567)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#eee6d6');
  grad.addColorStop(0.754, '#e3d9c6');
  grad.addColorStop(0.759, '#7a8874');
  grad.addColorStop(1, '#687562');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = makeSeededRandom(404);
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3;
    const alpha = 0.015 + rand() * 0.02;
    ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(148,163,184,${alpha})`;
    ctx.fillRect(x, y, r, r);

    const b = 118 + Math.floor(rand() * 20);
    bCtx.fillStyle = `rgb(${b},${b},${b})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  return {
    color: finalizeColorTexture(cCanvas, anisotropy, 2, 1),
    bump: finalizeDataTexture(bCanvas, anisotropy, 2, 1),
  };
}

/** Generate tiled terrazzo physics lab floor texture + subtle grout bump. */
function buildFloorMaps(anisotropy: number): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  // Classic warm school hardwood plank floor
  ctx.fillStyle = '#9c7348';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const plankCount = 8;
  const plankH = size / plankCount;
  const rand = makeSeededRandom(505);

  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const baseR = 148 + Math.floor((rand() - 0.5) * 28);
    const baseG = 109 + Math.floor((rand() - 0.5) * 22);
    const baseB = 71 + Math.floor((rand() - 0.5) * 16);
    ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    ctx.fillRect(0, y0 + 1, size, plankH - 2);

    // Subtle wood grain streaks along each plank
    for (let g = 0; g < 18; g++) {
      const gy = y0 + rand() * (plankH - 2);
      const tone = rand() > 0.5 ? 16 : -18;
      ctx.fillStyle = `rgba(${Math.max(0, baseR + tone)},${Math.max(0, baseG + tone)},${Math.max(0, baseB + tone)},0.28)`;
      ctx.fillRect(0, gy, size, 1.5);
    }

    // Staggered vertical plank joint
    const jointX = ((p * 173 + 90) % (size - 60)) + 30;
    ctx.fillStyle = '#5e4126';
    ctx.fillRect(jointX, y0, 2.5, plankH);
    bCtx.fillStyle = '#404040';
    bCtx.fillRect(jointX, y0, 3, plankH);

    // Horizontal seam groove
    ctx.fillStyle = '#5a3e24';
    ctx.fillRect(0, y0, size, 2.5);
    bCtx.fillStyle = '#3a3a3a';
    bCtx.fillRect(0, y0, size, 3);

    bCtx.fillStyle = '#9b9b9b';
    bCtx.fillRect(0, y0 + 2, size, plankH - 4);
  }

  return {
    color: finalizeColorTexture(cCanvas, anisotropy, 6, 4),
    bump: finalizeDataTexture(bCanvas, anisotropy, 6, 4),
  };
}

/** Generate warm light-oak wood grain for lab bench & trim. */
function buildOakMap(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich warm walnut / varnished teak school desk wood
  ctx.fillStyle = '#8b5e34';
  ctx.fillRect(0, 0, size, size);

  const rand = makeSeededRandom(606);
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin(y * 0.08) * 9;
    const tone = Math.floor((rand() - 0.5) * 20 + wave);
    ctx.fillStyle = `rgba(${132 + tone},${89 + Math.floor(tone * 0.7)},${48 + Math.floor(tone * 0.45)},0.62)`;
    ctx.fillRect(0, y, size, 2);
  }
  return finalizeColorTexture(canvas, anisotropy, 2, 1);
}

/** Generate crisp high-resolution Lab Reference Whiteboard texture beside the mount. */
function buildWhiteboardMap(anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Classic dark forest-green slate school chalkboard surface
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 60, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0, '#234a39');
  bg.addColorStop(0.65, '#1b3b2d');
  bg.addColorStop(1, '#142d22');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Authentic erased chalk dust smudges & faint diagonal swipe marks
  const rand = makeSeededRandom(707);
  for (let i = 0; i < 42; i++) {
    const sx = rand() * w;
    const sy = rand() * h;
    const rw = 80 + rand() * 190;
    const rh = 24 + rand() * 58;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((rand() - 0.5) * 0.25);
    ctx.fillStyle = `rgba(241, 245, 249, ${0.015 + rand() * 0.026})`;
    ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
    ctx.restore();
  }

  // Fine slate grain
  for (let i = 0; i < 3200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle chalk border margin line
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Title in bright warm chalk
  ctx.fillStyle = '#fef9c3';
  ctx.font = 'bold 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('MOMENT OF INERTIA OF A FLYWHEEL', 48, 76);

  // Hand-drawn style double chalk underline
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(48, 92);
  ctx.lineTo(w - 58, 90);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(52, 99);
  ctx.lineTo(w - 72, 98);
  ctx.stroke();

  // AIM section
  ctx.fillStyle = '#fda4af';
  ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('AIM', 48, 142);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '500 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('To determine the moment of inertia (I) of a flywheel', 48, 178);
  ctx.fillText('about its own horizontal axis of rotation.', 48, 212);

  // FORMULAE section
  ctx.fillStyle = '#bae6fd';
  ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('FORMULAE  (CGS Units)', 48, 268);

  // Dashed chalk formula box
  ctx.fillStyle = 'rgba(15, 34, 26, 0.55)';
  ctx.fillRect(48, 286, w - 96, 134);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(48, 286, w - 96, 134);
  ctx.setLineDash([]);

  ctx.fillStyle = '#fef08a';
  ctx.font = '600 32px "IBM Plex Mono", monospace';
  ctx.fillText('I = [ n₂ · m (2gh − r²ω²) ] / [ ω² (n₁ + n₂) ]', 74, 344);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '500 23px "IBM Plex Mono", monospace';
  ctx.fillText('h = 2π r n₁     ω = 4π n₂ / t₂     g = 980 cm/s²', 82, 392);

  // Parameters
  ctx.fillStyle = '#86efac';
  ctx.font = 'bold 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('PARAMETERS', 48, 468);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '500 21px "Plus Jakarta Sans", system-ui, sans-serif';
  const lines = [
    'm   : Slotted mass (100 – 300 g)',
    'n₁  : Wound string turns (4, 6, or 8)',
    'n₂  : Free rotations after detachment',
    't₂  : Time for n₂ rotations (stopwatch)',
    'r   : Mean axle radius = d / 2 (L.C. = 0.01 cm)',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, 48, 506 + i * 34);
  });

  // Graphical Slope Relations on right side
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 23px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('GRAPHICAL RELATIONS', 580, 468);

  // Chalk sketch graph 1
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(590, 588);
  ctx.lineTo(590, 492);
  ctx.moveTo(590, 588);
  ctx.lineTo(750, 588);
  ctx.stroke();

  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(595, 582);
  ctx.lineTo(740, 502);
  ctx.stroke();

  ctx.fillStyle = '#e0f2fe';
  ctx.font = '500 17px "IBM Plex Mono", monospace';
  ctx.fillText('m vs (1+n₂/n₁)', 592, 616);

  // Chalk sketch graph 2
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(800, 588);
  ctx.lineTo(800, 492);
  ctx.moveTo(800, 588);
  ctx.lineTo(960, 588);
  ctx.stroke();

  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(804, 584);
  ctx.lineTo(950, 504);
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.font = '500 17px "IBM Plex Mono", monospace';
  ctx.fillText('n₂ vs t₂²', 832, 616);

  // Footer note
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.font = '500 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Slope (n₂ / t₂²) = τ_f / (4πI) → constant friction', 560, 662);

  // Settled chalk dust band near tray
  ctx.fillStyle = 'rgba(248, 250, 252, 0.08)';
  ctx.fillRect(0, h - 24, w, 24);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillText('Axle Diameter d ≈ 2.540 cm  |  Measure via Vernier Caliper', 48, 720);

  return finalizeColorTexture(canvas, anisotropy);
}

/** Generate vertical steel meter scale texture (0–100 cm drop gauge). */
function buildMeterScaleMap(anisotropy: number): THREE.CanvasTexture {
  const w = 128;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Classic school boxwood varnished meter stick
  ctx.fillStyle = '#dfbd74';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#2d1c0c';
  ctx.fillStyle = '#2d1c0c';
  ctx.font = 'bold 22px "IBM Plex Mono", monospace';

  const totalCm = 100;
  for (let cm = 0; cm <= totalCm; cm++) {
    const y = 24 + (cm / totalCm) * (h - 48);
    const isMajor = cm % 10 === 0;
    const isMid = cm % 5 === 0 && !isMajor;
    ctx.lineWidth = isMajor ? 2.5 : isMid ? 1.8 : 1;
    const len = isMajor ? 42 : isMid ? 28 : 14;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(len, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillText(String(cm), 50, y + 7);
    }
  }

  return finalizeColorTexture(canvas, anisotropy);
}

/** Generate engraved Vernier caliper scale texture for the 3D caliper beam. */
function buildCaliperScaleMap(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dce2e8';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#0f172a';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px "IBM Plex Mono", monospace';

  for (let mm = 0; mm <= 80; mm++) {
    const x = 24 + mm * 5.8;
    const isCm = mm % 10 === 0;
    const isHalf = mm % 5 === 0 && !isCm;
    ctx.lineWidth = isCm ? 2 : 1;
    const len = isCm ? 28 : isHalf ? 20 : 12;
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x, h - len);
    ctx.stroke();
    if (isCm) {
      ctx.fillText(String(mm / 10), x - 4, h - 34);
    }
  }
  return finalizeColorTexture(canvas, anisotropy);
}

/** Soft radial contact shadow disc texture. */
function buildContactShadowMap(anisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  return finalizeColorTexture(canvas, anisotropy);
}

export function createLabTextures(renderer: THREE.WebGLRenderer): LabTextures {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const castIron = buildCastIronMaps(anisotropy);
  const steel = buildBrushedSteelMaps(anisotropy);
  const wall = buildWallMaps(anisotropy);
  const floor = buildFloorMaps(anisotropy);
  const brass = buildBrassMap(anisotropy);
  const oak = buildOakMap(anisotropy);
  const whiteboard = buildWhiteboardMap(anisotropy);
  const meterScale = buildMeterScaleMap(anisotropy);
  const caliperScale = buildCaliperScaleMap(anisotropy);
  const contactShadow = buildContactShadowMap(anisotropy);

  const all: THREE.Texture[] = [
    castIron.color,
    castIron.bump,
    steel.color,
    steel.bump,
    wall.color,
    wall.bump,
    floor.color,
    floor.bump,
    brass,
    oak,
    whiteboard,
    meterScale,
    caliperScale,
    contactShadow,
  ];

  return {
    castIronColor: castIron.color,
    castIronBump: castIron.bump,
    brushedSteelColor: steel.color,
    brushedSteelBump: steel.bump,
    brassColor: brass,
    wallColor: wall.color,
    wallBump: wall.bump,
    floorColor: floor.color,
    floorBump: floor.bump,
    oakColor: oak,
    whiteboardColor: whiteboard,
    meterScaleColor: meterScale,
    caliperScaleColor: caliperScale,
    contactShadow,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
