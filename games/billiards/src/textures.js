// ISO BILLIARDS 3D — Procedural High-Resolution PBR Textures (CanvasTexture + PMREM)

import * as THREE from '../../../shared/vendor/three.module.min.js';
import { FOOT_SPOT_X, HALF_L, HEAD_STRING_X } from './constants.js';

// Deterministic PRNG for clean, repeatable organic grain & weave textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tournament worsted emerald baize cloth (color + subtle weave + rail overhang AO + head string & spots)
export function createBaizeTextures() {
  const w = 1024;
  const h = 512;
  const rand = mulberry32(88421);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d');

  // Rich deep tournament emerald gradient (warm overhead billiard lamp falloff)
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.62);
  bg.addColorStop(0.0, '#1d6b47');
  bg.addColorStop(0.55, '#175a3c');
  bg.addColorStop(1.0, '#11452e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine worsted wool directional weave & subtle felt fiber micro-noise
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const rowWave = Math.sin(y * 1.15) * 1.6;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const weave = ((x + y) & 1) ? 1.4 : -1.4;
      const fine = (rand() - 0.5) * 7.5;
      const delta = weave + rowWave * 0.35 + fine;
      d[idx]     = Math.max(0, Math.min(255, d[idx] + delta * 0.55));
      d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + delta));
      d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + delta * 0.75));
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle organic chalk dust & break-zone patina (very restrained, realistic)
  const headX = ((HEAD_STRING_X + HALF_L) / (2 * HALF_L)) * w;
  const footX = ((FOOT_SPOT_X + HALF_L) / (2 * HALF_L)) * w;

  const breakWear = ctx.createRadialGradient(headX, h * 0.5, 6, headX, h * 0.5, 90);
  breakWear.addColorStop(0, 'rgba(215, 232, 224, 0.045)');
  breakWear.addColorStop(1, 'rgba(215, 232, 224, 0)');
  ctx.fillStyle = breakWear;
  ctx.fillRect(headX - 100, h * 0.5 - 100, 200, 200);

  // Crisp subtle baulk / head-string line (tailor's chalk)
  ctx.strokeStyle = 'rgba(232, 240, 230, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(headX, 14);
  ctx.lineTo(headX, h - 14);
  ctx.stroke();

  // Head spot, center spot, and foot spot (subtle authentic cloth markers)
  const drawSpot = (sx, sy, isFoot) => {
    ctx.beginPath();
    ctx.arc(sx, sy, isFoot ? 5.2 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = isFoot ? 'rgba(18, 22, 20, 0.72)' : 'rgba(235, 242, 232, 0.28)';
    ctx.fill();
    if (isFoot) {
      ctx.beginPath();
      ctx.arc(sx, sy, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(235, 242, 232, 0.62)';
      ctx.fill();
    }
  };
  drawSpot(headX, h * 0.5, false);
  drawSpot(w * 0.5, h * 0.5, false);
  drawSpot(footX, h * 0.5, true);

  // Natural cushion-overhang ambient occlusion along the 4 edges of the playing bed
  const edgeShadow = 26;
  const topGrad = ctx.createLinearGradient(0, 0, 0, edgeShadow);
  topGrad.addColorStop(0, 'rgba(0, 10, 5, 0.42)');
  topGrad.addColorStop(1, 'rgba(0, 10, 5, 0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, edgeShadow);

  const botGrad = ctx.createLinearGradient(0, h, 0, h - edgeShadow);
  botGrad.addColorStop(0, 'rgba(0, 10, 5, 0.42)');
  botGrad.addColorStop(1, 'rgba(0, 10, 5, 0)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h - edgeShadow, w, edgeShadow);

  const leftGrad = ctx.createLinearGradient(0, 0, edgeShadow, 0);
  leftGrad.addColorStop(0, 'rgba(0, 10, 5, 0.42)');
  leftGrad.addColorStop(1, 'rgba(0, 10, 5, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, edgeShadow, h);

  const rightGrad = ctx.createLinearGradient(w, 0, w - edgeShadow, 0);
  rightGrad.addColorStop(0, 'rgba(0, 10, 5, 0.42)');
  rightGrad.addColorStop(1, 'rgba(0, 10, 5, 0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(w - edgeShadow, 0, edgeShadow, h);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  // Paired fine wool bump texture
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d');
  const bImg = bCtx.createImageData(256, 256);
  const bd = bImg.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const v = 128 + (((x * 3 + y * 2) & 3) - 1.5) * 14 + (rand() - 0.5) * 28;
      bd[i] = bd[i + 1] = bd[i + 2] = Math.max(0, Math.min(255, v));
      bd[i + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(14, 7);

  return { map, bumpMap };
}

// Hand-rubbed dark mahogany wood grain for table rails and cabinet
export function createMahoganyTextures() {
  const size = 512;
  const rand = mulberry32(19407);

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Deep warm mahogany base
  ctx.fillStyle = '#3b1c12';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Layered sinuous wood-grain rings stretched along X
      const warp = Math.sin(u * Math.PI * 2 + Math.sin(v * Math.PI * 4) * 0.45) * 0.16;
      const ring = Math.sin((v * 18 + warp * 9) * Math.PI);
      const streak = Math.sin((v * 54 + Math.sin(u * Math.PI * 6) * 0.6) * Math.PI) * 0.35;
      const pore = (rand() - 0.5) * 0.14;
      const g = ring * 0.55 + streak * 0.3 + pore;

      const idx = (y * size + x) * 4;
      d[idx]     = Math.max(0, Math.min(255, 68 + g * 26));
      d[idx + 1] = Math.max(0, Math.min(255, 31 + g * 14));
      d[idx + 2] = Math.max(0, Math.min(255, 19 + g * 9));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Fine dark wood pores along grain
  ctx.fillStyle = 'rgba(20, 8, 4, 0.24)';
  for (let i = 0; i < 650; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const len = 6 + rand() * 24;
    ctx.fillRect(px, py, len, 1);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Dark vintage oak parlor floorboards surrounding the pool table
export function createParlorFloorTexture() {
  const size = 512;
  const rand = mulberry32(41092);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#18120e';
  ctx.fillRect(0, 0, size, size);

  const plankCount = 8;
  const plankH = size / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    const shade = 0.85 + rand() * 0.30;
    const r = Math.round(31 * shade);
    const g = Math.round(23 * shade);
    const b = Math.round(17 * shade);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y0 + 1, size, plankH - 2);

    // Subtle longitudinal grain
    for (let s = 0; s < 14; s++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,210,165,0.025)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(0, y0 + 2 + rand() * (plankH - 4), size, 1 + rand() * 2);
    }

    // Staggered plank end seam
    const seamX = ((p * 173 + 64) % size);
    ctx.fillStyle = 'rgba(8, 5, 3, 0.72)';
    ctx.fillRect(seamX, y0, 2, plankH);
    // Horizontal plank bevel seam
    ctx.fillRect(0, y0, size, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Authentic Aramith phenolic resin ball equirectangular texture (0 = pro-cup measles cue ball, 1-15 numbered)
export function createBallTexture(spec) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  const ivory = '#f4efe1';

  if (spec.id === 0) {
    // Aramith Pro-Cup Cue Ball with 6 subtle crimson measles dots at the 6 orthogonal poles
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, w, h);

    // Subtle warm phenolic gradient
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(220, 210, 190, 0.22)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    g.addColorStop(1, 'rgba(210, 198, 178, 0.24)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#b92622';
    // 4 equatorial dots (u = 0, 0.25, 0.5, 0.75 at v = 0.5)
    const dotR = 11.5;
    for (const u of [0, 0.25, 0.5, 0.75, 1.0]) {
      ctx.beginPath();
      ctx.arc(u * w, h * 0.5, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    // 2 polar dots (top & bottom bands)
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 14, w, 14);
  } else if (spec.stripe) {
    // Striped balls (9-15): warm ivory poles + crisp center colored band
    ctx.fillStyle = ivory;
    ctx.fillRect(0, 0, w, h);

    const bandTop = h * 0.24;
    const bandH = h * 0.52;
    ctx.fillStyle = spec.color;
    ctx.fillRect(0, bandTop, w, bandH);

    // Subtle crisp edge lines on stripe transition
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(0, bandTop, w, 1.5);
    ctx.fillRect(0, bandTop + bandH - 1.5, w, 1.5);
  } else {
    // Solid balls (1-7 and 8-ball)
    ctx.fillStyle = spec.color;
    ctx.fillRect(0, 0, w, h);
  }

  // Draw crisp classic billiard number medallions on both opposite sides of the equator
  if (spec.id > 0) {
    const numStr = String(spec.id);
    for (const cx of [w * 0.25, w * 0.75]) {
      const cy = h * 0.5;
      const rad = 36;

      // Subtle hairline ring
      ctx.beginPath();
      ctx.arc(cx, cy, rad + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = spec.id === 8 ? 'rgba(255, 255, 255, 0.18)' : 'rgba(0, 0, 0, 0.18)';
      ctx.fill();

      // Ivory number circle
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = ivory;
      ctx.fill();

      // Inner dark hairline ring (classic Aramith detail)
      ctx.beginPath();
      ctx.arc(cx, cy, rad - 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(20, 18, 16, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Bold vintage billiard numeral
      ctx.fillStyle = '#151517';
      ctx.font = numStr.length > 1
        ? '800 36px "Georgia", "Times New Roman", serif'
        : '800 42px "Georgia", "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(numStr, cx, cy + 1);

      // Authentic underline beneath 6 and 9
      if (spec.id === 6 || spec.id === 9) {
        ctx.fillRect(cx - 10, cy + 21, 20, 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Soft radial shadow disc placed directly on the felt under every ball (grounds balls realistically)
export function createContactShadowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(0, 10, 5, 0.68)');
  g.addColorStop(0.42, 'rgba(0, 10, 5, 0.42)');
  g.addColorStop(0.75, 'rgba(0, 10, 5, 0.14)');
  g.addColorStop(1.0, 'rgba(0, 10, 5, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

// Warm 3-shade overhead pool hall studio environment map (gives realistic lamp specular reflections on glossy resin balls & brass!)
export function createPoolHallEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16120e);

  // Dark warm timber walls & low emerald felt bounce below
  const feltBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10),
    new THREE.MeshBasicMaterial({ color: 0x1a563a, side: THREE.DoubleSide })
  );
  feltBounce.rotation.x = -Math.PI / 2;
  feltBounce.position.y = -3.2;
  envScene.add(feltBounce);

  // Three warm overhead billiard Tiffany lamp bright panels (creates crisp iconic pool-ball reflections!)
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3d8 });
  for (const lx of [-2.4, 0, 2.4]) {
    const shade = new THREE.Mesh(new THREE.CircleGeometry(0.92, 24), lampMat);
    shade.rotation.x = Math.PI / 2;
    shade.position.set(lx, 4.2, 0);
    envScene.add(shade);
  }

  // Subtle warm side wall sconce accents for natural brass highlights
  const sconceMat = new THREE.MeshBasicMaterial({ color: 0xd9a86c });
  for (const sx of [-5.5, 5.5]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.2), sconceMat);
    s.position.set(sx, 1.4, -4.5);
    envScene.add(s);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}
