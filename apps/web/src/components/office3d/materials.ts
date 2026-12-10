import * as THREE from 'three';
import type { HumanFacialHair, HumanPresentation, RoomType } from '@vo/shared';

export type MonitorVariant = 'developer' | 'designer' | 'marketing' | 'executive' | 'conference';

interface MaterialBank {
  oakFloor: THREE.MeshStandardMaterial;
  studioFloor: THREE.MeshStandardMaterial;
  carpetFloor: THREE.MeshStandardMaterial;
  terrazzoFloor: THREE.MeshStandardMaterial;
  terraceDeck: THREE.MeshStandardMaterial;
  walnutWood: THREE.MeshStandardMaterial;
  lightOakWood: THREE.MeshStandardMaterial;
  slatWall: THREE.MeshStandardMaterial;
  plasterWall: THREE.MeshStandardMaterial;
  warmAccentWall: THREE.MeshStandardMaterial;
  ceilingPlaster: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  brushedChrome: THREE.MeshStandardMaterial;
  brassAccent: THREE.MeshStandardMaterial;
  glassPartition: THREE.MeshStandardMaterial;
  frostedGlass: THREE.MeshStandardMaterial;
  leatherDark: THREE.MeshStandardMaterial;
  leatherCognac: THREE.MeshStandardMaterial;
  chairMeshFabric: THREE.MeshStandardMaterial;
  sofaFabric: THREE.MeshStandardMaterial;
  ceramicWhite: THREE.MeshStandardMaterial;
  foliageDark: THREE.MeshStandardMaterial;
  foliageLight: THREE.MeshStandardMaterial;
  contactShadowTexture: THREE.CanvasTexture;
  monitorMaterials: Record<MonitorVariant, THREE.MeshStandardMaterial>;
  fabricCache: Map<string, THREE.MeshStandardMaterial>;
  faceTextureCache: Map<string, THREE.CanvasTexture>;
  hairMaterialCache: Map<string, THREE.MeshStandardMaterial>;
}

let cachedBank: MaterialBank | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createWoodPlankTexture(
  baseColors: string[],
  seamColor: string,
  planksX: number,
  planksY: number,
  seed: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRandom(seed);
  const plankW = 512 / planksX;
  const plankH = 512 / planksY;

  ctx.fillStyle = baseColors[0]!;
  ctx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < planksY; row += 1) {
    const offset = (row % 2) * (plankW * 0.5);
    for (let col = -1; col <= planksX; col += 1) {
      const x = col * plankW + offset;
      const y = row * plankH;
      const color = baseColors[Math.floor(rand() * baseColors.length)]!;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, plankW, plankH);

      // Subtle wood grain fibers
      ctx.strokeStyle = 'rgba(72, 46, 22, 0.075)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 9; g += 1) {
        const gy = y + rand() * plankH;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(
          x + plankW * 0.33,
          gy + (rand() - 0.5) * 3,
          x + plankW * 0.66,
          gy + (rand() - 0.5) * 3,
          x + plankW,
          gy,
        );
        ctx.stroke();
      }

      // Plank seams
      ctx.strokeStyle = seamColor;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);
    }
  }

  return finalizeTexture(canvas, 3, 3, true);
}

function createCarpetTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = seededRandom(991);
  ctx.fillStyle = '#D9D5CC';
  ctx.fillRect(0, 0, 256, 256);

  // Fine acoustic weave
  for (let y = 0; y < 256; y += 3) {
    for (let x = 0; x < 256; x += 3) {
      const v = Math.floor((rand() - 0.5) * 16);
      ctx.fillStyle = `rgb(${214 + v}, ${210 + v}, ${201 + v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Subtle tile grid seams
  ctx.strokeStyle = 'rgba(92, 87, 78, 0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 127, 127);
  ctx.strokeRect(128.5, 0.5, 127, 127);
  ctx.strokeRect(0.5, 128.5, 127, 127);
  ctx.strokeRect(128.5, 128.5, 127, 127);

  return finalizeTexture(canvas, 4, 4, true);
}

function createTerrazzoTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = seededRandom(421);
  ctx.fillStyle = '#EAE4D8';
  ctx.fillRect(0, 0, 512, 512);

  // Mineral terrazzo aggregate chips
  const chips = ['#C6BCAE', '#B4A28E', '#8F8478', '#F6F3EC', '#A89174', '#6E6963'];
  for (let i = 0; i < 420; i += 1) {
    ctx.fillStyle = chips[Math.floor(rand() * chips.length)]!;
    ctx.globalAlpha = 0.25 + rand() * 0.4;
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1.5 + rand() * 5.5;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Large honed stone tile joints
  ctx.strokeStyle = 'rgba(110, 100, 88, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.5, 0.5, 255, 255);
  ctx.strokeRect(256.5, 0.5, 255, 255);
  ctx.strokeRect(0.5, 256.5, 255, 255);
  ctx.strokeRect(256.5, 256.5, 255, 255);

  return finalizeTexture(canvas, 3, 3, true);
}

function createSlatWallTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2B2723';
  ctx.fillRect(0, 0, 256, 256);

  const slatCount = 12;
  const stride = 256 / slatCount;
  for (let i = 0; i < slatCount; i += 1) {
    const x = i * stride + 3;
    const grad = ctx.createLinearGradient(x, 0, x + stride - 6, 0);
    grad.addColorStop(0, '#A67C52');
    grad.addColorStop(0.5, '#C49A6C');
    grad.addColorStop(1, '#8D6740');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, stride - 6, 256);
  }
  return finalizeTexture(canvas, 3, 1, true);
}

function createFabricWeaveTexture(hexColor: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let y = 0; y < 128; y += 4) {
    ctx.fillRect(0, y, 128, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.055)';
  for (let x = 0; x < 128; x += 4) {
    ctx.fillRect(x, 0, 1, 128);
  }
  return finalizeTexture(canvas, 4, 4, true);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(20, 17, 14, 0.34)');
  grad.addColorStop(0.55, 'rgba(20, 17, 14, 0.14)');
  grad.addColorStop(1, 'rgba(20, 17, 14, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createMonitorScreenTexture(variant: MonitorVariant): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 320);

  if (variant === 'developer') {
    // Sleek dark IDE with sidebar, syntax-highlighted code, and bottom terminal
    ctx.fillStyle = '#151922';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#1C2230';
    ctx.fillRect(0, 0, 92, 320);
    ctx.fillStyle = '#1F2636';
    ctx.fillRect(92, 0, 420, 26);

    // Sidebar file lines
    for (let i = 0; i < 11; i += 1) {
      ctx.fillStyle = i === 3 ? '#2F4668' : '#323C52';
      ctx.fillRect(14, 38 + i * 20, 46 + ((i * 19) % 28), 7);
    }

    // Code lines with syntax colors
    const palette = ['#7DD3FC', '#C4B5FD', '#86EFAC', '#FCD34D', '#E2E8F0', '#FDA4AF'];
    for (let line = 0; line < 13; line += 1) {
      let cx = 114 + ((line % 4) * 14);
      const y = 44 + line * 16;
      for (let tok = 0; tok < 4; tok += 1) {
        const w = 24 + ((line * 13 + tok * 31) % 62);
        ctx.fillStyle = palette[(line + tok) % palette.length]!;
        ctx.fillRect(cx, y, w, 6);
        cx += w + 10;
        if (cx > 470) break;
      }
    }

    // Bottom terminal
    ctx.fillStyle = '#0F131A';
    ctx.fillRect(92, 254, 420, 66);
    ctx.fillStyle = '#4ADE80';
    ctx.fillRect(108, 272, 120, 6);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(108, 288, 210, 5);
  } else if (variant === 'designer') {
    // Clean UI design canvas with artboards & palette swatches
    ctx.fillStyle = '#F3F2EE';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 512, 28);
    ctx.fillRect(0, 28, 84, 292);
    ctx.fillRect(422, 28, 90, 292);

    // Artboard 1
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(108, 54, 132, 214);
    ctx.fillStyle = '#2B5B84';
    ctx.fillRect(120, 68, 108, 54);
    ctx.fillStyle = '#E5E0D5';
    ctx.fillRect(120, 134, 86, 12);
    ctx.fillRect(120, 154, 108, 40);
    ctx.fillStyle = '#D97757';
    ctx.fillRect(120, 206, 52, 18);

    // Artboard 2
    ctx.fillStyle = '#1E242E';
    ctx.fillRect(262, 54, 136, 214);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(330, 122, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillRect(280, 172, 100, 14);
    ctx.fillRect(280, 196, 76, 14);

    // Swatches
    const swatches = ['#2B5B84', '#6D547E', '#2F6F4E', '#C47D3E', '#1A1917'];
    swatches.forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.fillRect(438, 52 + idx * 34, 58, 22);
    });
  } else if (variant === 'marketing' || variant === 'executive') {
    // Warm modern executive/analytics dashboard
    ctx.fillStyle = '#FAF8F4';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#1F242C';
    ctx.fillRect(0, 0, 512, 34);
    ctx.fillStyle = '#E5E0D5';
    ctx.fillRect(20, 13, 120, 8);

    // KPI Cards
    const kpiColors = ['#2F6F4E', '#2B5B84', '#8C6239'];
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(20 + i * 160, 52, 148, 72);
      ctx.fillStyle = kpiColors[i]!;
      ctx.fillRect(32 + i * 160, 68, 54, 16);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(32 + i * 160, 96, 110, 8);
    }

    // Growth chart
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(20, 140, 472, 158);
    ctx.strokeStyle = '#2F6F4E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(42, 266);
    ctx.lineTo(120, 240);
    ctx.lineTo(198, 248);
    ctx.lineTo(278, 206);
    ctx.lineTo(366, 190);
    ctx.lineTo(464, 164);
    ctx.stroke();

    // Subtle bar graph
    for (let b = 0; b < 8; b += 1) {
      ctx.fillStyle = 'rgba(43, 91, 132, 0.22)';
      const bh = 28 + b * 11;
      ctx.fillRect(54 + b * 52, 282 - bh, 26, bh);
    }
  } else {
    // Conference room presentation screen
    ctx.fillStyle = '#1C222B';
    ctx.fillRect(0, 0, 512, 320);
    const grad = ctx.createLinearGradient(0, 0, 512, 320);
    grad.addColorStop(0, '#222B38');
    grad.addColorStop(1, '#161B24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 320);

    ctx.fillStyle = '#58C48B';
    ctx.fillRect(36, 40, 64, 5);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 26px system-ui, -apple-system, sans-serif';
    ctx.fillText('Quarterly Roadmap & Live Sync', 36, 86);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 14px system-ui, -apple-system, sans-serif';
    ctx.fillText('Virtual Company HQ · Live Audio Connected', 36, 114);

    // Three clean roadmap cards
    const cards = [
      { title: 'Q2 Product', accent: '#38BDF8', pct: 0.82 },
      { title: 'Engineering', accent: '#58C48B', pct: 0.74 },
      { title: 'Design Craft', accent: '#F59E0B', pct: 0.91 },
    ];
    cards.forEach((c, idx) => {
      const cx = 36 + idx * 152;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(cx, 146, 138, 128);
      ctx.fillStyle = c.accent;
      ctx.fillRect(cx + 14, 162, 38, 4);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(c.title, cx + 14, 190);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(cx + 14, 214, 110, 8);
      ctx.fillStyle = c.accent;
      ctx.fillRect(cx + 14, 214, 110 * c.pct, 8);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 11px monospace';
      ctx.fillText(`${Math.round(c.pct * 100)}% ON TRACK`, cx + 14, 248);
    });
  }

  return finalizeTexture(canvas, 1, 1, true);
}

/**
 * Generates a natural painted 512x512 face texture mapped onto the sculpted anatomical head.
 * UV convention on Three.js SphereGeometry:
 *   u = 0.25 corresponds to +Z (front of face!) when sphere is unrotated? Wait:
 *   In Three.js SphereGeometry: x = -r*cos(u*2pi)*sin(v*pi), z = r*sin(u*2pi)*sin(v*pi).
 *   At u = 0.25: cos(pi/2)=0, sin(pi/2)=1 -> (0, y, +r), which is directly +Z (FRONT)!
 *   And u increases counter-clockwise around Y from -X (0) -> +Z (0.25) -> +X (0.5) -> -Z (0.75).
 *   So centering facial features around u = 0.25 (x = 128 on a 512px canvas) aligns PERFECTLY with +Z!
 */
export function getFaceTexture(params: {
  skinTone: string;
  hairColor: string;
  eyeColor: string;
  facialHair: HumanFacialHair;
  presentation: HumanPresentation;
}): THREE.CanvasTexture {
  const bank = getMaterialBank();
  const key = `${params.skinTone}|${params.hairColor}|${params.eyeColor}|${params.facialHair}|${params.presentation}`;
  const existing = bank.faceTextureCache.get(key);
  if (existing) return existing;

  const [canvas, ctx] = makeCanvas(512, 512);

  // Base warm skin fill
  ctx.fillStyle = params.skinTone;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle ambient face shading (warmer cheeks, gentle shadow under chin and temples)
  const cx = 128; // u = 0.25 => +Z front center
  const cy = 256; // equator (v = 0.5)

  // Soft cheek blush / subsurface warmth
  const drawWarmCheek = (x: number, y: number) => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, 26);
    g.addColorStop(0, 'rgba(206, 98, 86, 0.17)');
    g.addColorStop(1, 'rgba(206, 98, 86, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();
  };
  drawWarmCheek(cx - 28, cy + 20);
  drawWarmCheek(cx + 28, cy + 20);

  // Forehead soft highlight
  const fg = ctx.createRadialGradient(cx, cy - 36, 4, cx, cy - 36, 42);
  fg.addColorStop(0, 'rgba(255, 245, 232, 0.14)');
  fg.addColorStop(1, 'rgba(255, 245, 232, 0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(cx, cy - 36, 42, 0, Math.PI * 2);
  ctx.fill();

  // Gentle shadow under chin
  const chinGrad = ctx.createLinearGradient(0, cy + 54, 0, cy + 120);
  chinGrad.addColorStop(0, 'rgba(42, 22, 14, 0)');
  chinGrad.addColorStop(1, 'rgba(42, 22, 14, 0.22)');
  ctx.fillStyle = chinGrad;
  ctx.fillRect(0, cy + 54, 512, 90);

  // Subtle eye socket shading
  const drawSocket = (ex: number, ey: number) => {
    const sg = ctx.createRadialGradient(ex, ey, 3, ex, ey, 16);
    sg.addColorStop(0, 'rgba(65, 38, 25, 0.18)');
    sg.addColorStop(1, 'rgba(65, 38, 25, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 16, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const eyeY = cy - 6;
  const eyeSpacing = 22;
  drawSocket(cx - eyeSpacing, eyeY);
  drawSocket(cx + eyeSpacing, eyeY);

  // Natural arched eyebrows
  ctx.strokeStyle = params.hairColor;
  ctx.lineWidth = params.presentation === 'feminine' ? 3.2 : 4.6;
  ctx.lineCap = 'round';

  // Left brow
  ctx.beginPath();
  ctx.moveTo(cx - eyeSpacing - 12, eyeY - 12);
  ctx.quadraticCurveTo(cx - eyeSpacing, eyeY - 18, cx - eyeSpacing + 11, eyeY - 13);
  ctx.stroke();

  // Right brow
  ctx.beginPath();
  ctx.moveTo(cx + eyeSpacing - 11, eyeY - 13);
  ctx.quadraticCurveTo(cx + eyeSpacing, eyeY - 18, cx + eyeSpacing + 12, eyeY - 12);
  ctx.stroke();

  // Detailed realistic eyes (sclera, iris, pupil, upper lash line, specular catchlight)
  const drawEye = (ex: number) => {
    // Sclera (almond shape)
    ctx.fillStyle = '#F6F4F1';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 10.5, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    ctx.fillStyle = params.eyeColor;
    ctx.beginPath();
    ctx.arc(ex, eyeY, 4.9, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#12100E';
    ctx.beginPath();
    ctx.arc(ex, eyeY, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Specular catchlight (gives eyes life!)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex + 1.8, eyeY - 1.6, 1.35, 0, Math.PI * 2);
    ctx.fill();

    // Upper eyelid crease & lashes
    ctx.strokeStyle = '#231A15';
    ctx.lineWidth = params.presentation === 'feminine' ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY - 0.5, 11, 6.4, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    // Soft lower lid hint
    ctx.strokeStyle = 'rgba(72, 42, 30, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 0.8, 9.5, 5.5, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  };
  drawEye(cx - eyeSpacing);
  drawEye(cx + eyeSpacing);

  // Subtle nose bridge shadow & soft nostril accents (pairs with 3D sculpted nose)
  ctx.fillStyle = 'rgba(78, 44, 28, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx - 4.5, cy + 16, 2.8, 1.8, 0.3, 0, Math.PI * 2);
  ctx.ellipse(cx + 4.5, cy + 16, 2.8, 1.8, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Facial hair shading (stubble or beard blend around jaw/mustache)
  if (params.facialHair === 'stubble' || params.facialHair === 'beard') {
    const alpha = params.facialHair === 'beard' ? 0.55 : 0.24;
    ctx.fillStyle = params.hairColor;
    ctx.globalAlpha = alpha;
    // Chin & jawline
    ctx.beginPath();
    ctx.ellipse(cx, cy + 44, 34, 26, 0, 0.1, Math.PI - 0.1);
    ctx.fill();
    // Upper lip mustache
    ctx.beginPath();
    ctx.ellipse(cx, cy + 25, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Natural warm lips (soft friendly smile)
  const lipColor =
    params.presentation === 'feminine' ? 'rgba(176, 86, 82, 0.78)' : 'rgba(154, 84, 74, 0.56)';
  ctx.fillStyle = lipColor;
  // Upper lip bow
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy + 34);
  ctx.quadraticCurveTo(cx - 5, cy + 30.5, cx, cy + 32.5);
  ctx.quadraticCurveTo(cx + 5, cy + 30.5, cx + 12, cy + 34);
  ctx.quadraticCurveTo(cx, cy + 36.2, cx - 12, cy + 34);
  ctx.fill();
  // Lower lip
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 34.5);
  ctx.quadraticCurveTo(cx, cy + 41.2, cx + 11, cy + 34.5);
  ctx.quadraticCurveTo(cx, cy + 36, cx - 11, cy + 34.5);
  ctx.fill();
  // Subtle smile corner line
  ctx.strokeStyle = 'rgba(84, 36, 30, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy + 34);
  ctx.quadraticCurveTo(cx, cy + 36.5, cx + 12, cy + 34);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  bank.faceTextureCache.set(key, tex);
  return tex;
}

export function getFabricMaterial(hexColor: string): THREE.MeshStandardMaterial {
  const bank = getMaterialBank();
  const key = hexColor.toLowerCase();
  const existing = bank.fabricCache.get(key);
  if (existing) return existing;
  const mat = new THREE.MeshStandardMaterial({
    map: createFabricWeaveTexture(hexColor),
    roughness: 0.84,
    metalness: 0.04,
  });
  bank.fabricCache.set(key, mat);
  return mat;
}

export function getHairMaterial(hexColor: string): THREE.MeshStandardMaterial {
  const bank = getMaterialBank();
  const key = hexColor.toLowerCase();
  const existing = bank.hairMaterialCache.get(key);
  if (existing) return existing;

  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle vertical hair strand highlights
  for (let x = 0; x < 128; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, 0, 1.5, 128);
  }
  const tex = finalizeTexture(canvas, 3, 2, true);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.56,
    metalness: 0.08,
  });
  bank.hairMaterialCache.set(key, mat);
  return mat;
}

export function getMaterialBank(): MaterialBank {
  if (cachedBank) return cachedBank;

  const oakTex = createWoodPlankTexture(
    ['#C8A882', '#C29F77', '#CFAF89', '#BC976E'],
    'rgba(86, 58, 32, 0.28)',
    4,
    10,
    101,
  );
  const studioTex = createWoodPlankTexture(
    ['#DFD2BE', '#D8C9B3', '#E3D7C5', '#D2C2AA'],
    'rgba(116, 98, 76, 0.2)',
    4,
    10,
    202,
  );
  const terraceTex = createWoodPlankTexture(
    ['#B68E64', '#AD855A', '#BE976D', '#A47C52'],
    'rgba(48, 34, 20, 0.5)',
    2,
    14,
    303,
  );
  const walnutTex = createWoodPlankTexture(
    ['#5B402C', '#523825', '#644630', '#4D3422'],
    'rgba(32, 20, 12, 0.24)',
    2,
    6,
    404,
  );
  const lightOakTex = createWoodPlankTexture(
    ['#D5BC99', '#CCB28D', '#DBC3A2', '#C5AA84'],
    'rgba(104, 78, 48, 0.16)',
    2,
    6,
    505,
  );

  cachedBank = {
    oakFloor: new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.62, metalness: 0.04 }),
    studioFloor: new THREE.MeshStandardMaterial({
      map: studioTex,
      roughness: 0.68,
      metalness: 0.03,
    }),
    carpetFloor: new THREE.MeshStandardMaterial({
      map: createCarpetTexture(),
      roughness: 0.94,
      metalness: 0.0,
    }),
    terrazzoFloor: new THREE.MeshStandardMaterial({
      map: createTerrazzoTexture(),
      roughness: 0.44,
      metalness: 0.06,
    }),
    terraceDeck: new THREE.MeshStandardMaterial({
      map: terraceTex,
      roughness: 0.78,
      metalness: 0.02,
    }),
    walnutWood: new THREE.MeshStandardMaterial({
      map: walnutTex,
      roughness: 0.42,
      metalness: 0.06,
    }),
    lightOakWood: new THREE.MeshStandardMaterial({
      map: lightOakTex,
      roughness: 0.52,
      metalness: 0.04,
    }),
    slatWall: new THREE.MeshStandardMaterial({
      map: createSlatWallTexture(),
      roughness: 0.65,
      metalness: 0.05,
    }),
    plasterWall: new THREE.MeshStandardMaterial({
      color: '#F4F1EA',
      roughness: 0.9,
      metalness: 0.0,
    }),
    warmAccentWall: new THREE.MeshStandardMaterial({
      color: '#E6DFD3',
      roughness: 0.88,
      metalness: 0.0,
    }),
    ceilingPlaster: new THREE.MeshStandardMaterial({
      color: '#F8F7F4',
      roughness: 0.95,
      metalness: 0.0,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: '#2A2B2E',
      roughness: 0.36,
      metalness: 0.72,
    }),
    brushedChrome: new THREE.MeshStandardMaterial({
      color: '#D4D7DC',
      roughness: 0.22,
      metalness: 0.88,
    }),
    brassAccent: new THREE.MeshStandardMaterial({
      color: '#C79F59',
      roughness: 0.28,
      metalness: 0.82,
    }),
    glassPartition: new THREE.MeshStandardMaterial({
      color: '#DCEBF2',
      transparent: true,
      opacity: 0.26,
      roughness: 0.1,
      metalness: 0.12,
      depthWrite: false,
    }),
    frostedGlass: new THREE.MeshStandardMaterial({
      color: '#E7EEF2',
      transparent: true,
      opacity: 0.46,
      roughness: 0.42,
      metalness: 0.05,
      depthWrite: false,
    }),
    leatherDark: new THREE.MeshStandardMaterial({
      color: '#2B2522',
      roughness: 0.46,
      metalness: 0.08,
    }),
    leatherCognac: new THREE.MeshStandardMaterial({
      color: '#7A4A2E',
      roughness: 0.48,
      metalness: 0.06,
    }),
    chairMeshFabric: new THREE.MeshStandardMaterial({
      map: createFabricWeaveTexture('#343942'),
      roughness: 0.86,
      metalness: 0.04,
    }),
    sofaFabric: new THREE.MeshStandardMaterial({
      map: createFabricWeaveTexture('#726B62'),
      roughness: 0.92,
      metalness: 0.02,
    }),
    ceramicWhite: new THREE.MeshStandardMaterial({
      color: '#F4F1EC',
      roughness: 0.28,
      metalness: 0.04,
    }),
    foliageDark: new THREE.MeshStandardMaterial({
      color: '#2F5A3B',
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    foliageLight: new THREE.MeshStandardMaterial({
      color: '#497A4E',
      roughness: 0.58,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    contactShadowTexture: createContactShadowTexture(),
    monitorMaterials: {
      developer: new THREE.MeshStandardMaterial({
        map: createMonitorScreenTexture('developer'),
        emissive: new THREE.Color('#2A3A58'),
        emissiveMap: createMonitorScreenTexture('developer'),
        emissiveIntensity: 0.65,
        roughness: 0.18,
      }),
      designer: new THREE.MeshStandardMaterial({
        map: createMonitorScreenTexture('designer'),
        emissive: new THREE.Color('#FFFFFF'),
        emissiveMap: createMonitorScreenTexture('designer'),
        emissiveIntensity: 0.48,
        roughness: 0.18,
      }),
      marketing: new THREE.MeshStandardMaterial({
        map: createMonitorScreenTexture('marketing'),
        emissive: new THREE.Color('#FFFFFF'),
        emissiveMap: createMonitorScreenTexture('marketing'),
        emissiveIntensity: 0.45,
        roughness: 0.18,
      }),
      executive: new THREE.MeshStandardMaterial({
        map: createMonitorScreenTexture('executive'),
        emissive: new THREE.Color('#FFFFFF'),
        emissiveMap: createMonitorScreenTexture('executive'),
        emissiveIntensity: 0.45,
        roughness: 0.18,
      }),
      conference: new THREE.MeshStandardMaterial({
        map: createMonitorScreenTexture('conference'),
        emissive: new THREE.Color('#9EC5E8'),
        emissiveMap: createMonitorScreenTexture('conference'),
        emissiveIntensity: 0.55,
        roughness: 0.16,
      }),
    },
    fabricCache: new Map(),
    faceTextureCache: new Map(),
    hairMaterialCache: new Map(),
  };

  return cachedBank;
}

export function disposeMaterialBank(): void {
  if (!cachedBank) return;
  const bank = cachedBank;
  cachedBank = null;

  const disposeMat = (mat: THREE.Material) => {
    const std = mat as THREE.MeshStandardMaterial;
    std.map?.dispose();
    std.emissiveMap?.dispose();
    mat.dispose();
  };

  disposeMat(bank.oakFloor);
  disposeMat(bank.studioFloor);
  disposeMat(bank.carpetFloor);
  disposeMat(bank.terrazzoFloor);
  disposeMat(bank.terraceDeck);
  disposeMat(bank.walnutWood);
  disposeMat(bank.lightOakWood);
  disposeMat(bank.slatWall);
  disposeMat(bank.plasterWall);
  disposeMat(bank.warmAccentWall);
  disposeMat(bank.ceilingPlaster);
  disposeMat(bank.darkSteel);
  disposeMat(bank.brushedChrome);
  disposeMat(bank.brassAccent);
  disposeMat(bank.glassPartition);
  disposeMat(bank.frostedGlass);
  disposeMat(bank.leatherDark);
  disposeMat(bank.leatherCognac);
  disposeMat(bank.chairMeshFabric);
  disposeMat(bank.sofaFabric);
  disposeMat(bank.ceramicWhite);
  disposeMat(bank.foliageDark);
  disposeMat(bank.foliageLight);
  bank.contactShadowTexture.dispose();

  for (const m of Object.values(bank.monitorMaterials)) {
    disposeMat(m);
  }
  for (const m of bank.fabricCache.values()) {
    disposeMat(m);
  }
  for (const t of bank.faceTextureCache.values()) {
    t.dispose();
  }
  for (const m of bank.hairMaterialCache.values()) {
    disposeMat(m);
  }
}

export function getFloorMaterialForRoom(type: RoomType): THREE.MeshStandardMaterial {
  const bank = getMaterialBank();
  switch (type) {
    case 'CABIN':
      return bank.oakFloor;
    case 'WORK':
      return bank.studioFloor;
    case 'MEETING':
    case 'CONFERENCE':
      return bank.carpetFloor;
    case 'COMMON':
      return bank.oakFloor;
    case 'VERANDA':
      return bank.terraceDeck;
    case 'CANTEEN':
      return bank.terrazzoFloor;
  }
}
