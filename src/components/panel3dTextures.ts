import * as THREE from 'three';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PowderCoatMaps {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

/**
 * Generates realistic industrial RAL 7035 light-gray powder-coated steel textures
 * with subtle orange-peel micro-grain and edge wear variation.
 */
export function createPowderCoatMaps(maxAniso: number, baseHex = '#9CA3AC'): PowderCoatMaps {
  const size = 512;
  const rng = mulberry32(4021);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#8C8C8C';
  rCtx.fillRect(0, 0, size, size);

  // Subtle tonal mottling (real sprayed powder coat isn't uniform)
  for (let i = 0; i < 60; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 28 + rng() * 68;
    const dark = rng() > 0.5;
    const g = aCtx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, dark ? 'rgba(40,46,54,0.035)' : 'rgba(255,255,255,0.038)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = g;
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const rg = rCtx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, dark ? 'rgba(210,210,210,0.08)' : 'rgba(90,90,90,0.08)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Fine orange-peel grain via pixel buffer
  const bImg = bCtx.getImageData(0, 0, size, size);
  const aImg = aCtx.getImageData(0, 0, size, size);
  const rImg = rCtx.getImageData(0, 0, size, size);
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    const n = (rng() - 0.5) * 34;
    const fine = Math.sin(i * 0.017) * 4;
    const bv = Math.max(0, Math.min(255, 128 + n + fine));
    bImg.data[idx] = bv;
    bImg.data[idx + 1] = bv;
    bImg.data[idx + 2] = bv;

    const an = (rng() - 0.5) * 8;
    aImg.data[idx] = Math.max(0, Math.min(255, aImg.data[idx] + an));
    aImg.data[idx + 1] = Math.max(0, Math.min(255, aImg.data[idx + 1] + an));
    aImg.data[idx + 2] = Math.max(0, Math.min(255, aImg.data[idx + 2] + an));

    const rv = Math.max(0, Math.min(255, 138 + n * 0.9));
    rImg.data[idx] = rv;
    rImg.data[idx + 1] = rv;
    rImg.data[idx + 2] = rv;
  }
  bCtx.putImageData(bImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = maxAniso;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    albedo: configure(albedoCanvas, true),
    bump: configure(bumpCanvas, false),
    roughness: configure(roughCanvas, false),
  };
}

/**
 * Generates directional brushed stainless steel maps for hinges, latches & bezels.
 */
export function createBrushedSteelMaps(maxAniso: number): { albedo: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const w = 256;
  const h = 256;
  const rng = mulberry32(911);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = w;
  aCanvas.height = h;
  const aCtx = aCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext('2d')!;

  aCtx.fillStyle = '#CFD5DC';
  aCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#555555';
  rCtx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const v = 192 + Math.floor((rng() - 0.5) * 44);
    aCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    aCtx.fillRect(0, y, w, 1);

    const rv = 68 + Math.floor(rng() * 52);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, w, 1);
  }

  const albedo = new THREE.CanvasTexture(aCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAniso;

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.anisotropy = maxAniso;

  return { albedo, roughness };
}

/**
 * Generates industrial sealed concrete floor albedo + roughness maps with subtle trowel variation & joints.
 */
export function createConcreteFloorMaps(maxAniso: number): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 1024;
  const rng = mulberry32(7731);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  aCtx.fillStyle = '#333941';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#B8B8B8';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Broad trowel / mineral patches
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 40 + rng() * 140;
    const light = rng() > 0.48;
    const ag = aCtx.createRadialGradient(x, y, 0, x, y, rad);
    ag.addColorStop(0, light ? 'rgba(90,98,108,0.09)' : 'rgba(22,26,31,0.12)');
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = ag;
    aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

    const rg = rCtx.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, light ? 'rgba(130,130,130,0.22)' : 'rgba(230,230,230,0.18)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Fine aggregate speckle
  for (let i = 0; i < 12000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const s = 1 + rng() * 2;
    const bright = rng() > 0.5;
    aCtx.fillStyle = bright ? 'rgba(140,148,158,0.10)' : 'rgba(15,18,22,0.15)';
    aCtx.fillRect(x, y, s, s);
    bCtx.fillStyle = bright ? 'rgba(180,180,180,0.28)' : 'rgba(90,90,90,0.28)';
    bCtx.fillRect(x, y, s, s);
  }

  // Concrete control joints (realistic subtle seams, not neon grid!)
  aCtx.strokeStyle = 'rgba(18, 22, 27, 0.55)';
  aCtx.lineWidth = 4;
  bCtx.strokeStyle = 'rgba(40, 40, 40, 0.85)';
  bCtx.lineWidth = 5;
  for (const pos of [0, 512]) {
    aCtx.beginPath();
    aCtx.moveTo(pos, 0);
    aCtx.lineTo(pos, size);
    aCtx.stroke();
    aCtx.beginPath();
    aCtx.moveTo(0, pos);
    aCtx.lineTo(size, pos);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(pos, 0);
    bCtx.lineTo(pos, size);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, pos);
    bCtx.lineTo(size, pos);
    bCtx.stroke();
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.anisotropy = maxAniso;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    albedo: setup(aCanvas, true),
    roughness: setup(rCanvas, false),
    bump: setup(bCanvas, false),
  };
}

/**
 * Generates an industrial wall concrete texture for the mounted bay column behind the cabinet.
 */
export function createWallConcreteTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const rng = mulberry32(2026);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#B8BDC4';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 24 + rng() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rng() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(60,68,78,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(40,45,52,0.06)';
    ctx.fillRect(rng() * size, rng() * size, 2, 2);
  }
  // Architectural form-tie dimples on left/right column edges
  ctx.fillStyle = 'rgba(70,76,84,0.28)';
  for (const x of [36, size - 36]) {
    for (const y of [80, 256, 432]) {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates high-contrast safety exclusion zone floor marking (yellow/black hazard stripe).
 */
export function createFloorHazardTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Subtle translucent interior yellow wash
  ctx.fillStyle = 'rgba(217, 155, 16, 0.08)';
  ctx.fillRect(42, 42, w - 84, h - 84);

  // Clip border frame for hazard stripes
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.rect(44, 44, w - 88, h - 88);
  ctx.clip('evenodd');

  ctx.fillStyle = '#E09F0D';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#1D2126';
  const step = 64;
  for (let x = -h; x < w + h; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 30, 0);
    ctx.lineTo(x - h + 30, h);
    ctx.lineTo(x - h, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Inner thin safety line
  ctx.strokeStyle = 'rgba(224, 159, 13, 0.72)';
  ctx.lineWidth = 5;
  ctx.strokeRect(60, 60, w - 120, h - 120);

  // Crisp stenciled text on front edge
  ctx.fillStyle = 'rgba(224, 159, 13, 0.85)';
  ctx.font = 'bold 28px "Roboto Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('INSPECTION CLEARANCE BAY · DEMO ZONE FW-402A', w / 2, h - 78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates razor-sharp laser-etched stainless/anodized R01 identification nameplate.
 */
export function createNameplateTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark anodized brushed aluminum plate for crisp readability
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#E4E8EC');
  grad.addColorStop(0.5, '#CFD5DD');
  grad.addColorStop(1, '#BCC4CE');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Brushed horizontal grain
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  for (let y = 0; y < h; y += 2) {
    if ((y / 2) % 3 === 0) ctx.fillRect(0, y, w, 1);
  }

  // Deep etched outer border
  ctx.strokeStyle = '#14181D';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Top dark header band
  ctx.fillStyle = '#14181D';
  ctx.fillRect(28, 28, w - 56, 98);
  ctx.fillStyle = '#EA580C';
  ctx.fillRect(28, 122, w - 56, 8);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 46px Roboto, sans-serif';
  ctx.fillText('FIELDWISE DEMO UNIT', 58, 92);
  ctx.textAlign = 'right';
  ctx.font = 'bold 34px "Roboto Mono", monospace';
  ctx.fillStyle = '#FDBA74';
  ctx.fillText('R01 · ID PLATE', w - 58, 89);

  // Spec grid
  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(20,24,29,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(46, 224);
  ctx.lineTo(w - 280, 224);
  ctx.moveTo(46, 326);
  ctx.lineTo(w - 280, 326);
  ctx.moveTo(46, 412);
  ctx.lineTo(w - 280, 412);
  ctx.stroke();

  const drawRow = (label: string, val: string, y: number, accent = false) => {
    ctx.fillStyle = '#4B5563';
    ctx.font = 'bold 26px "Roboto Mono", monospace';
    ctx.fillText(label, 52, y - 34);
    ctx.fillStyle = accent ? '#C2410C' : '#0F1419';
    ctx.font = 'bold 46px "Roboto Mono", monospace';
    ctx.fillText(val, 52, y + 10);
  };

  drawRow('MODEL NUMBER', 'FW-402A', 194);
  drawRow('SERIAL NUMBER', 'IND-88412', 298);
  drawRow('RATED SUPPLY', '400V AC · 3-PHASE · 50Hz', 392, true);

  ctx.fillStyle = '#2F353D';
  ctx.font = 'bold 24px "Roboto Mono", monospace';
  ctx.fillText('ENCLOSURE: IP65 / DEMO PACK FW-INS-001 · MFG 2025', 52, 464);

  // Crisp procedural QR / DataMatrix block on right
  const qx = w - 242;
  const qy = 166;
  const cells = 11;
  const cellSize = 16;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qx - 10, qy - 10, cells * cellSize + 20, cells * cellSize + 20);
  ctx.strokeStyle = '#14181D';
  ctx.lineWidth = 4;
  ctx.strokeRect(qx - 10, qy - 10, cells * cellSize + 20, cells * cellSize + 20);

  const qRng = mulberry32(40212);
  ctx.fillStyle = '#14181D';
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const border = r === 0 || c === 0 || (r === cells - 1 && c % 2 === 0) || (c === cells - 1 && r % 2 === 0);
      if (border || qRng() > 0.48) {
        ctx.fillRect(qx + c * cellSize, qy + r * cellSize, cellSize - 1, cellSize - 1);
      }
    }
  }
  ctx.fillStyle = '#14181D';
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px "Roboto Mono", monospace';
  ctx.fillText('ASSET-402A', qx + (cells * cellSize) / 2, qy + cells * cellSize + 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates an industrial Caution / Demonstration label decal.
 */
export function createCautionLabelTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#14181D';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Orange header bar
  ctx.fillStyle = '#EA580C';
  ctx.fillRect(16, 16, w - 32, 74);

  // Triangle icon
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(64, 30);
  ctx.lineTo(94, 78);
  ctx.lineTo(34, 78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#EA580C';
  ctx.font = 'bold 34px Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('!', 64, 72);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px Roboto, sans-serif';
  ctx.fillText('CAUTION', 118, 69);

  ctx.fillStyle = '#14181D';
  ctx.font = 'bold 28px "Roboto Mono", monospace';
  ctx.fillText('DEMO EQUIPMENT PANEL', 34, 140);
  ctx.font = 'bold 23px Roboto, sans-serif';
  ctx.fillStyle = '#374151';
  ctx.fillText('VISUAL EVIDENCE CHECKLIST ONLY', 34, 180);
  ctx.fillText('NOT A SAFETY CERTIFICATION', 34, 214);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates engraved phenolic/lamacoid industrial legend plate texture.
 */
export function createLegendPlateTexture(text: string, maxAniso: number, subText?: string, accent = false): THREE.CanvasTexture {
  const w = 512;
  const h = subText ? 160 : 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = accent ? '#D94E07' : '#181C21';
  ctx.fillRect(0, 0, w, h);

  // Subtle top bevel highlight + etched white border
  ctx.strokeStyle = accent ? '#FFEDD5' : '#D5DCE4';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Mounting screw dots
  ctx.fillStyle = '#8B95A1';
  ctx.beginPath();
  ctx.arc(32, h / 2, 7, 0, Math.PI * 2);
  ctx.arc(w - 32, h / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (subText) {
    ctx.font = 'bold 44px "Roboto Mono", monospace';
    ctx.fillText(text, w / 2, h * 0.4);
    ctx.fillStyle = accent ? '#FED7AA' : '#94A3B8';
    ctx.font = 'bold 26px "Roboto Mono", monospace';
    ctx.fillText(subText, w / 2, h * 0.72);
  } else {
    ctx.font = 'bold 46px "Roboto Mono", monospace';
    ctx.fillText(text, w / 2, h / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates circular yellow collar legend for Emergency Stop mushroom switch.
 */
export function createEStopCollarTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F5B800';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#181C21';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#14181D';
  ctx.font = 'bold 40px Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMERGENCY', s / 2, 92);
  ctx.fillText('STOP', s / 2, s - 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates realistic analog ammeter gauge dial face.
 */
export function createAmmeterTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F4F6F8';
  ctx.fillRect(0, 0, s, s);

  // Subtle inner vignette
  const g = ctx.createRadialGradient(s / 2, s * 0.8, 20, s / 2, s / 2, s * 0.65);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(30,36,44,0.14)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  // Scale arc
  const cx = s / 2;
  const cy = s * 0.72;
  const r = 240;
  ctx.strokeStyle = '#14181D';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  // Overload red sector
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 14, Math.PI * 1.66, Math.PI * 1.82);
  ctx.stroke();

  // Tick marks
  const labels = ['0', '20', '40', '60', '80', '100'];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const ang = Math.PI * (1.18 + t * 0.64);
    const major = i % 4 === 0;
    const r0 = major ? r - 30 : r - 16;
    ctx.strokeStyle = i >= 15 ? '#DC2626' : '#14181D';
    ctx.lineWidth = major ? 6 : 3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
    ctx.stroke();

    if (major) {
      const idx = i / 4;
      ctx.fillStyle = '#14181D';
      ctx.font = 'bold 34px "Roboto Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[idx], cx + Math.cos(ang) * (r - 62), cy + Math.sin(ang) * (r - 62));
    }
  }

  // Unit lettering
  ctx.fillStyle = '#14181D';
  ctx.font = 'bold 78px Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('A', cx, s * 0.44);
  ctx.fillStyle = '#4B5563';
  ctx.font = 'bold 26px "Roboto Mono", monospace';
  ctx.fillText('AC LOAD · DEMO', cx, s * 0.86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates and updates an industrial backlit HMI display CanvasTexture.
 */
export function createHmiScreen(maxAniso: number): {
  texture: THREE.CanvasTexture;
  update: (elapsed: number) => void;
} {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const update = (elapsed: number) => {
    // Deep industrial dark blue-slate LCD background
    ctx.fillStyle = '#0D1722';
    ctx.fillRect(0, 0, w, h);

    // Top status bar
    ctx.fillStyle = '#162638';
    ctx.fillRect(0, 0, w, 46);
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(0, 44, w, 3);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 21px "Roboto Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('FW-402A · HMI MONITOR', 16, 30);
    ctx.fillStyle = '#38BDF8';
    ctx.textAlign = 'right';
    ctx.fillText('DEMO', w - 16, 30);

    // Three phase metric tiles
    const vBase = 400.4 + Math.sin(elapsed * 1.4) * 1.2;
    const hz = 50.0 + Math.sin(elapsed * 0.9) * 0.04;
    const amp = 42.6 + Math.sin(elapsed * 2.1) * 1.8;

    const tiles: Array<[string, string, string]> = [
      ['LINE V', `${vBase.toFixed(1)}V`, '#38BDF8'],
      ['FREQ', `${hz.toFixed(2)}Hz`, '#4ADE80'],
      ['LOAD', `${amp.toFixed(1)}A`, '#FBBF24'],
    ];

    tiles.forEach(([label, val, col], i) => {
      const tx = 16 + i * 164;
      const ty = 62;
      ctx.fillStyle = '#111F2E';
      ctx.fillRect(tx, ty, 152, 88);
      ctx.strokeStyle = '#26394E';
      ctx.lineWidth = 2;
      ctx.strokeRect(tx, ty, 152, 88);

      ctx.fillStyle = '#94A3B8';
      ctx.textAlign = 'left';
      ctx.font = 'bold 18px "Roboto Mono", monospace';
      ctx.fillText(label, tx + 12, ty + 28);
      ctx.fillStyle = col;
      ctx.font = 'bold 28px "Roboto Mono", monospace';
      ctx.fillText(val, tx + 12, ty + 66);
    });

    // Live 3-phase sine wave oscilloscope region
    const gx = 16;
    const gy = 168;
    const gw = w - 32;
    const gh = 92;
    ctx.fillStyle = '#09111A';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = '#1E3348';
    ctx.lineWidth = 1.5;
    for (let x = gx + 48; x < gx + gw; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x, gy + gh);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(gx, gy + gh / 2);
    ctx.lineTo(gx + gw, gy + gh / 2);
    ctx.stroke();

    const waveColors = ['#38BDF8', '#4ADE80', '#F59E0B'];
    waveColors.forEach((col, phaseIdx) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let px = 0; px <= gw; px += 4) {
        const ang = (px / gw) * Math.PI * 5 + elapsed * 2.8 + (phaseIdx * Math.PI * 2) / 3;
        const py = gy + gh / 2 + Math.sin(ang) * 30;
        if (px === 0) ctx.moveTo(gx + px, py);
        else ctx.lineTo(gx + px, py);
      }
      ctx.stroke();
    });

    // Bottom alert strip highlighting R02 check
    ctx.fillStyle = '#2A1D0B';
    ctx.fillRect(16, 274, w - 32, 32);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 274, w - 32, 32);
    ctx.fillStyle = '#FCD34D';
    ctx.font = 'bold 17px "Roboto Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('CHECK R02: POWER LAMP UNCONFIRMED', 28, 296);

    tex.needsUpdate = true;
  };

  update(0);
  return { texture: tex, update };
}

/**
 * Generates crisp soft radial contact shadow texture for grounding cabinet & junction box.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(s / 2, s / 2, 24, s / 2, s / 2, s * 0.48);
  grad.addColorStop(0, 'rgba(6, 9, 13, 0.72)');
  grad.addColorStop(0.5, 'rgba(6, 9, 13, 0.28)');
  grad.addColorStop(1, 'rgba(6, 9, 13, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Generates cable tag sticker texture (`120V AC`, `24V DC`, `DATA`).
 */
export function createTagTexture(text: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px "Roboto Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}
