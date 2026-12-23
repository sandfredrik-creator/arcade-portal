import * as THREE from '../../../shared/vendor/three.module.min.js';
import { GHOST_CONFIGS } from './constants.js';

const SIZE = 256;

function makeCanvas(w = SIZE, h = SIZE) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// === PAC-MAN SPRITES ===
function drawPacmanFrame(dirName, mouthAmount) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  const cx = SIZE / 2;
  const cy = SIZE / 2 + 8;
  const r = 92;

  ctx.save();
  // Soft warm outer glow
  ctx.shadowColor = 'rgba(255, 220, 40, 0.55)';
  ctx.shadowBlur = 18;

  let angleOffset = 0;
  if (dirName === 'right') angleOffset = 0;
  else if (dirName === 'down') angleOffset = Math.PI * 0.5;
  else if (dirName === 'left') angleOffset = Math.PI;
  else if (dirName === 'up') angleOffset = -Math.PI * 0.5;

  const mouthRad = mouthAmount * 0.68;

  ctx.beginPath();
  if (mouthRad > 0.02) {
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, angleOffset + mouthRad, angleOffset + Math.PI * 2 - mouthRad);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }

  // Glossy 3D spherical yellow gradient
  const grad = ctx.createRadialGradient(cx - 28, cy - 34, 12, cx, cy, r);
  grad.addColorStop(0, '#fff7a8');
  grad.addColorStop(0.28, '#ffe629');
  grad.addColorStop(0.75, '#f5b800');
  grad.addColorStop(1, '#c97800');
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp arcade rim stroke
  ctx.shadowBlur = 0;
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffef70';
  ctx.stroke();

  // Subtle dark inner mouth cavity shading when open
  if (mouthRad > 0.06) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angleOffset + mouthRad) * (r - 2), cy + Math.sin(angleOffset + mouthRad) * (r - 2));
    ctx.lineTo(cx + Math.cos(angleOffset - mouthRad) * (r - 2), cy + Math.sin(angleOffset - mouthRad) * (r - 2));
    ctx.closePath();
    ctx.fillStyle = 'rgba(90, 22, 0, 0.16)';
    ctx.fill();
  }

  // Glossy specular shine on top-left dome
  ctx.save();
  ctx.beginPath();
  if (mouthRad > 0.02) {
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r - 6, angleOffset + mouthRad, angleOffset + Math.PI * 2 - mouthRad);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
  }
  ctx.clip();

  const shine = ctx.createRadialGradient(cx - 34, cy - 42, 4, cx - 28, cy - 36, 42);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  shine.addColorStop(0.5, 'rgba(255, 255, 255, 0.18)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.ellipse(cx - 32, cy - 38, 36, 22, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Expressive retro arcade eye
  let ex = cx;
  let ey = cy - 42;
  if (dirName === 'right') { ex = cx + 10; ey = cy - 44; }
  else if (dirName === 'left') { ex = cx - 10; ey = cy - 44; }
  else if (dirName === 'up') { ex = cx + 38; ey = cy - 12; }
  else if (dirName === 'down') { ex = cx + 38; ey = cy + 10; }

  ctx.beginPath();
  ctx.ellipse(ex, ey, 11, 14, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#181020';
  ctx.fill();
  // Eye sparkle
  ctx.beginPath();
  ctx.arc(ex - 3, ey - 4, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  ctx.restore();
  return canvas;
}

function drawPacmanDeathFrame(progress) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  const cx = SIZE / 2;
  const cy = SIZE / 2 + 8;
  const r = 90;

  if (progress >= 0.88) {
    // Classic final star pop!
    const t = (progress - 0.88) / 0.12;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 238, 90, ${1 - t})`;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    const rays = 8;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2;
      const r0 = 18 + t * 28;
      const r1 = 44 + t * 56;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.restore();
    return canvas;
  }

  // Classic upward peeling open wedge
  const p = progress / 0.88;
  const gap = Math.min(Math.PI - 0.04, p * Math.PI);
  const scale = 1 - p * 0.25;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.shadowColor = 'rgba(255, 215, 40, 0.5)';
  ctx.shadowBlur = 16;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, -Math.PI * 0.5 + gap, Math.PI * 1.5 - gap);
  ctx.closePath();

  const grad = ctx.createRadialGradient(-24, -24, 10, 0, 0, r);
  grad.addColorStop(0, '#fff5a0');
  grad.addColorStop(0.5, '#ffda22');
  grad.addColorStop(1, '#d47c00');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffef70';
  ctx.stroke();
  ctx.restore();

  return canvas;
}

// === GHOST SPRITES ===
function drawGhostBodyPath(ctx, cx, cy, w, h, frame) {
  const left = cx - w / 2;
  const right = cx + w / 2;
  const top = cy - h / 2;
  const bottom = cy + h / 2;
  const radius = w / 2;

  ctx.beginPath();
  ctx.arc(cx, top + radius, radius, Math.PI, 0, false);
  ctx.lineTo(right, bottom - 18);

  // Scalloped wavy bottom skirt (alternates between 3 and 4 wave peaks for authentic animation)
  const waves = frame === 0 ? 3 : 4;
  const segW = w / waves;
  for (let i = 0; i < waves; i++) {
    const x1 = right - i * segW;
    const xMid = x1 - segW * 0.5;
    const x2 = x1 - segW;
    ctx.quadraticCurveTo(x1 - segW * 0.2, bottom + 6, xMid, bottom - 2);
    ctx.quadraticCurveTo(x1 - segW * 0.8, bottom - 22, x2, bottom - 14);
  }

  ctx.lineTo(left, top + radius);
  ctx.closePath();
}

function shadeHex(hex, factor) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function drawGhostEyes(ctx, cx, cy, dirName) {
  let ox = 0;
  let oy = 0;
  if (dirName === 'left') ox = -11;
  else if (dirName === 'right') ox = 11;
  else if (dirName === 'up') oy = -13;
  else if (dirName === 'down') oy = 13;

  const eyeOffsets = [-28, 28];
  for (const exOff of eyeOffsets) {
    const ex = cx + exOff + ox * 0.52;
    const ey = cy - 18 + oy * 0.52;

    // White sclera with subtle depth shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 21, 26, 0, 0, Math.PI * 2);
    const eGrad = ctx.createRadialGradient(ex - 5, ey - 7, 3, ex, ey, 26);
    eGrad.addColorStop(0, '#ffffff');
    eGrad.addColorStop(0.8, '#eaf2ff');
    eGrad.addColorStop(1, '#c5d6f5');
    ctx.fillStyle = eGrad;
    ctx.fill();
    ctx.restore();

    // Vivid cobalt pupil firmly looking in movement direction
    const px = ex + ox * 0.92;
    const py = ey + oy * 0.92;
    ctx.beginPath();
    ctx.ellipse(px, py, 10.5, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0c29b8';
    ctx.fill();

    // Inner deep pupil
    ctx.beginPath();
    ctx.arc(px + ox * 0.12, py + oy * 0.12, 5.8, 0, Math.PI * 2);
    ctx.fillStyle = '#040d42';
    ctx.fill();

    // Catchlight glint
    ctx.beginPath();
    ctx.arc(px - 3.2, py - 4.2, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

function drawNormalGhostFrame(hexColor, dirName, frame) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  const cx = SIZE / 2;
  const cy = SIZE / 2 + 6;
  const w = 172;
  const h = 186;

  ctx.save();
  ctx.shadowColor = hexColor;
  ctx.shadowBlur = 20;

  drawGhostBodyPath(ctx, cx, cy, w, h, frame);

  const grad = ctx.createRadialGradient(cx - 32, cy - 52, 14, cx, cy, 128);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.16, shadeHex(hexColor, 1.25));
  grad.addColorStop(0.55, hexColor);
  grad.addColorStop(1, shadeHex(hexColor, 0.55));
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.lineWidth = 4;
  ctx.strokeStyle = shadeHex(hexColor, 1.35);
  ctx.stroke();

  // Top dome glossy highlight
  ctx.save();
  drawGhostBodyPath(ctx, cx, cy, w - 8, h - 8, frame);
  ctx.clip();
  const sheen = ctx.createRadialGradient(cx - 34, cy - 58, 4, cx - 26, cy - 48, 56);
  sheen.addColorStop(0, 'rgba(255,255,255,0.65)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.ellipse(cx - 28, cy - 52, 46, 26, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawGhostEyes(ctx, cx, cy, dirName);
  ctx.restore();
  return canvas;
}

function drawFrightenedGhostFrame(flashing, frame) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  const cx = SIZE / 2;
  const cy = SIZE / 2 + 6;
  const w = 170;
  const h = 184;

  const baseColor = flashing ? '#f4f7ff' : '#1b35f0';
  const rimColor = flashing ? '#ff4a68' : '#6ca0ff';
  const faceColor = flashing ? '#e61c3d' : '#ffcf9e';

  ctx.save();
  ctx.shadowColor = flashing ? 'rgba(255,255,255,0.75)' : 'rgba(55, 110, 255, 0.8)';
  ctx.shadowBlur = 22;

  drawGhostBodyPath(ctx, cx, cy, w, h, frame);

  const grad = ctx.createRadialGradient(cx - 26, cy - 50, 12, cx, cy, 124);
  if (flashing) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.65, '#e8eeff');
    grad.addColorStop(1, '#bcc7e6');
  } else {
    grad.addColorStop(0, '#6c8cff');
    grad.addColorStop(0.45, baseColor);
    grad.addColorStop(1, '#09146e');
  }
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.lineWidth = 4;
  ctx.strokeStyle = rimColor;
  ctx.stroke();

  // Frightened square-rounded little eyes
  ctx.fillStyle = faceColor;
  ctx.beginPath();
  ctx.roundRect(cx - 38, cy - 30, 18, 22, 6);
  ctx.roundRect(cx + 20, cy - 30, 18, 22, 6);
  ctx.fill();

  // Classic zig-zag frightened mouth
  ctx.strokeStyle = faceColor;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const startX = cx - 50;
  const my = cy + 24;
  ctx.moveTo(startX, my);
  const steps = 6;
  const stepW = 100 / steps;
  for (let i = 1; i <= steps; i++) {
    ctx.lineTo(startX + i * stepW, my + (i % 2 === 1 ? -11 : 10));
  }
  ctx.stroke();

  ctx.restore();
  return canvas;
}

function drawEyesOnlyFrame(dirName) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  const cx = SIZE / 2;
  const cy = SIZE / 2 + 8;

  // Subtle translucent energy trail behind floating eyes
  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy - 12, 10, cx, cy - 12, 78);
  halo.addColorStop(0, 'rgba(130, 220, 255, 0.32)');
  halo.addColorStop(1, 'rgba(130, 220, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy - 12, 78, 0, Math.PI * 2);
  ctx.fill();

  drawGhostEyes(ctx, cx, cy + 8, dirName);
  ctx.restore();
  return canvas;
}

// === BONUS FRUIT SPRITES ===
function drawFruitCanvas(id) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  const cx = SIZE / 2;
  const cy = SIZE / 2 + 8;

  ctx.save();
  ctx.shadowColor = 'rgba(255, 255, 255, 0.35)';
  ctx.shadowBlur = 16;

  if (id === 'cherry') {
    // Stems
    ctx.strokeStyle = '#6fe66a';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy + 20);
    ctx.quadraticCurveTo(cx - 12, cy - 58, cx + 28, cy - 72);
    ctx.moveTo(cx + 34, cy + 32);
    ctx.quadraticCurveTo(cx + 14, cy - 32, cx + 28, cy - 72);
    ctx.stroke();

    // Leaf
    ctx.fillStyle = '#40d65c';
    ctx.beginPath();
    ctx.ellipse(cx + 46, cy - 64, 24, 11, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Two glossy cherries
    for (const [bx, by] of [[cx - 36, cy + 28], [cx + 32, cy + 40]]) {
      const g = ctx.createRadialGradient(bx - 12, by - 14, 4, bx, by, 38);
      g.addColorStop(0, '#ff9aa8');
      g.addColorStop(0.35, '#ff1b3d');
      g.addColorStop(1, '#8c001a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(bx - 13, by - 14, 10, 6, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'strawberry') {
    const g = ctx.createRadialGradient(cx - 20, cy - 22, 8, cx, cy + 10, 78);
    g.addColorStop(0, '#ff8aa0');
    g.addColorStop(0.4, '#ff2244');
    g.addColorStop(1, '#990622');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 74);
    ctx.bezierCurveTo(cx - 72, cy + 40, cx - 70, cy - 42, cx, cy - 46);
    ctx.bezierCurveTo(cx + 70, cy - 42, cx + 72, cy + 40, cx, cy + 74);
    ctx.fill();

    // Seeds
    ctx.fillStyle = '#ffe994';
    const seeds = [[-26, -12], [0, -16], [26, -12], [-32, 14], [-10, 14], [12, 14], [32, 14], [-16, 40], [16, 40], [0, 56]];
    for (const [sx, sy] of seeds) {
      ctx.beginPath();
      ctx.ellipse(cx + sx, cy + sy, 4, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crown leaves
    ctx.fillStyle = '#3de058';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + i * 18, cy - 48, 22, 11, i * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'orange') {
    const g = ctx.createRadialGradient(cx - 24, cy - 26, 8, cx, cy + 8, 72);
    g.addColorStop(0, '#ffe082');
    g.addColorStop(0.4, '#ff981a');
    g.addColorStop(1, '#b84b00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy + 10, 68, 0, Math.PI * 2);
    ctx.fill();

    // Stem + leaf
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 56);
    ctx.lineTo(cx + 4, cy - 78);
    ctx.stroke();
    ctx.fillStyle = '#42df5d';
    ctx.beginPath();
    ctx.ellipse(cx + 28, cy - 66, 28, 12, -0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'apple') {
    const g = ctx.createRadialGradient(cx - 24, cy - 22, 8, cx, cy + 12, 74);
    g.addColorStop(0, '#ff9494');
    g.addColorStop(0.4, '#eb1e2c');
    g.addColorStop(1, '#7a0411');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 44);
    ctx.bezierCurveTo(cx - 58, cy - 72, cx - 86, cy + 10, cx - 32, cy + 68);
    ctx.quadraticCurveTo(cx, cy + 56, cx + 32, cy + 68);
    ctx.bezierCurveTo(cx + 86, cy + 10, cx + 58, cy - 72, cx, cy - 44);
    ctx.fill();
    ctx.strokeStyle = '#784821';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 42);
    ctx.quadraticCurveTo(cx + 6, cy - 68, cx + 18, cy - 78);
    ctx.stroke();
    ctx.fillStyle = '#4be364';
    ctx.beginPath();
    ctx.ellipse(cx - 24, cy - 64, 24, 11, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'melon') {
    const g = ctx.createRadialGradient(cx - 24, cy - 24, 8, cx, cy + 8, 72);
    g.addColorStop(0, '#baffb8');
    g.addColorStop(0.45, '#3fd65e');
    g.addColorStop(1, '#126e2c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy + 8, 68, 0, Math.PI * 2);
    ctx.fill();

    // Stripes
    ctx.strokeStyle = 'rgba(10, 75, 28, 0.55)';
    ctx.lineWidth = 8;
    for (const rx of [-36, 0, 36]) {
      ctx.beginPath();
      ctx.moveTo(cx + rx * 0.4, cy - 58);
      ctx.quadraticCurveTo(cx + rx * 1.4, cy + 8, cx + rx * 0.4, cy + 72);
      ctx.stroke();
    }
    ctx.strokeStyle = '#a3ff8f';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 58);
    ctx.lineTo(cx, cy - 82);
    ctx.moveTo(cx - 24, cy - 82);
    ctx.lineTo(cx + 24, cy - 82);
    ctx.stroke();
  } else if (id === 'galaxian') {
    // Classic Namco Galaxian flagship!
    ctx.fillStyle = '#ffdf29';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 74);
    ctx.lineTo(cx + 68, cy + 28);
    ctx.lineTo(cx + 22, cy + 14);
    ctx.lineTo(cx, cy + 68);
    ctx.lineTo(cx - 22, cy + 14);
    ctx.lineTo(cx - 68, cy + 28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#297bff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 42);
    ctx.lineTo(cx + 42, cy + 16);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx - 42, cy + 16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ff2a40';
    ctx.fillRect(cx - 10, cy - 54, 20, 34);
  } else if (id === 'bell') {
    const g = ctx.createRadialGradient(cx - 20, cy - 28, 8, cx, cy, 78);
    g.addColorStop(0, '#fff7a8');
    g.addColorStop(0.45, '#ffd424');
    g.addColorStop(1, '#b57b00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - 64, cy + 44);
    ctx.quadraticCurveTo(cx - 56, cy - 58, cx, cy - 64);
    ctx.quadraticCurveTo(cx + 56, cy - 58, cx + 64, cy + 44);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#38d2ff';
    ctx.fillRect(cx - 58, cy + 42, 116, 16);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy + 62, 16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic arcade Key
    ctx.fillStyle = '#3ee4ff';
    ctx.beginPath();
    ctx.roundRect(cx - 42, cy - 74, 84, 52, 22);
    ctx.fill();
    ctx.fillStyle = '#07142b';
    ctx.beginPath();
    ctx.roundRect(cx - 18, cy - 60, 36, 20, 8);
    ctx.fill();

    const shaft = ctx.createLinearGradient(cx - 14, cy - 24, cx + 14, cy + 72);
    shaft.addColorStop(0, '#ffffff');
    shaft.addColorStop(1, '#a9c8e8');
    ctx.fillStyle = shaft;
    ctx.fillRect(cx - 11, cy - 24, 22, 96);
    ctx.fillRect(cx + 11, cy + 20, 26, 16);
    ctx.fillRect(cx + 11, cy + 46, 22, 16);
  }

  ctx.restore();
  return canvas;
}

// === FLOATING SCORE POPUP SPRITES ===
export function createPopupTexture(text, color = '#4bf6ff') {
  const canvas = makeCanvas(256, 128);
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.font = '900 68px ui-monospace, "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#060c24';
  ctx.strokeText(text, 128, 66);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 66);
  ctx.restore();
  return toTexture(canvas);
}

// === BUILD COMPLETE SPRITE ATLAS ===
export function createSpriteLibrary() {
  const dirs = ['up', 'down', 'left', 'right'];
  const mouthSteps = [0.02, 0.35, 0.72, 1.0];

  const pacman = {};
  for (const d of dirs) {
    pacman[d] = mouthSteps.map((m) => toTexture(drawPacmanFrame(d, m)));
  }

  const pacmanDeath = [];
  for (let i = 0; i < 10; i++) {
    pacmanDeath.push(toTexture(drawPacmanDeathFrame(i / 9)));
  }

  // Mini HUD icon for lives
  const lifeIconDataUrl = drawPacmanFrame('right', 0.75).toDataURL('image/png');

  const ghosts = {};
  for (const cfg of GHOST_CONFIGS) {
    ghosts[cfg.id] = {};
    for (const d of dirs) {
      ghosts[cfg.id][d] = [
        toTexture(drawNormalGhostFrame(cfg.color, d, 0)),
        toTexture(drawNormalGhostFrame(cfg.color, d, 1)),
      ];
    }
  }

  const frightenedBlue = [
    toTexture(drawFrightenedGhostFrame(false, 0)),
    toTexture(drawFrightenedGhostFrame(false, 1)),
  ];
  const frightenedFlash = [
    toTexture(drawFrightenedGhostFrame(true, 0)),
    toTexture(drawFrightenedGhostFrame(true, 1)),
  ];

  const eyes = {};
  for (const d of dirs) {
    eyes[d] = toTexture(drawEyesOnlyFrame(d));
  }

  const fruitIds = ['cherry', 'strawberry', 'orange', 'apple', 'melon', 'galaxian', 'bell', 'key'];
  const fruits = {};
  const fruitIcons = {};
  for (const id of fruitIds) {
    const c = drawFruitCanvas(id);
    fruits[id] = toTexture(c);
    fruitIcons[id] = c.toDataURL('image/png');
  }

  // Soft circular contact shadow / floor glow texture
  const glowCanvas = makeCanvas(128, 128);
  const gctx = glowCanvas.getContext('2d');
  const rad = gctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  rad.addColorStop(0, 'rgba(255,255,255,0.95)');
  rad.addColorStop(0.42, 'rgba(255,255,255,0.42)');
  rad.addColorStop(1, 'rgba(255,255,255,0)');
  gctx.fillStyle = rad;
  gctx.fillRect(0, 0, 128, 128);
  const radialGlow = toTexture(glowCanvas);

  // Turn arrow floor texture
  const arrowCanvas = makeCanvas(128, 128);
  const actx = arrowCanvas.getContext('2d');
  actx.save();
  actx.translate(64, 64);
  actx.shadowColor = '#ffee38';
  actx.shadowBlur = 14;
  actx.fillStyle = '#fff066';
  actx.beginPath();
  actx.moveTo(0, -42);
  actx.lineTo(36, 12);
  actx.lineTo(14, 12);
  actx.lineTo(14, 38);
  actx.lineTo(-14, 38);
  actx.lineTo(-14, 12);
  actx.lineTo(-36, 12);
  actx.closePath();
  actx.fill();
  actx.restore();
  const arrowTexture = toTexture(arrowCanvas);

  return {
    pacman,
    pacmanDeath,
    lifeIconDataUrl,
    ghosts,
    frightenedBlue,
    frightenedFlash,
    eyes,
    fruits,
    fruitIcons,
    radialGlow,
    arrowTexture,
  };
}
