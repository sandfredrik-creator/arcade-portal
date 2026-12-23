import * as THREE from '../vendor/three.module.min.js';

// Shared floating 3D score / status popup sprite texture (used by Pac-Man, Bomberman, Asteroids)
export function createPopupTexture(text, color = '#4bf6ff') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
