// Player-Tilted Isometric Perspective Projection Engine
// Maps logical playfield (x in [0..W], y in [0..H], z >= 0) to crisp canvas pixels.
// Supports two arcade camera modes:
//   'tilt' : Tilted away from the player (0 deg yaw, dramatic isometric-3D pitch)
//   'iso'  : Angled isometric camera (+14 deg yaw + pitch)

import { PLAYFIELD_W, PLAYFIELD_H, VAUS_Y, VAUS_Z } from './constants.js';

export class IsoProjection {
  constructor() {
    this.mode = 'tilt'; // 'tilt' | 'iso'
    this.width = 900;
    this.height = 700;
    this.cx = 450;
    this.cy = 350;
    this.focal = 900;
    this.scale = 50;

    // Camera parameters in world coordinates centered around (W/2, H/2)
    this.pitch = 0.62; // radians (~35.5 deg tilt from vertical)
    this.yaw = 0.0; // radians
    this.targetYaw = 0.0;
    this.camDist = 25.5;
    this.centerX = PLAYFIELD_W * 0.5;
    this.centerY = PLAYFIELD_H * 0.52;
    this.padTop = 92;
    this.padBottom = 42;
    this.padSide = 18;
  }

  setMode(mode) {
    this.mode = mode === 'iso' ? 'iso' : 'tilt';
    this.targetYaw = this.mode === 'iso' ? -0.24 : 0.0; // Subtle, playable 13.7 deg isometric yaw
  }

  toggleMode() {
    this.setMode(this.mode === 'tilt' ? 'iso' : 'tilt');
    return this.mode;
  }

  update(dt) {
    // Smoothly interpolate yaw when toggling camera angle
    const diff = this.targetYaw - this.yaw;
    if (Math.abs(diff) > 0.0005) {
      this.yaw += diff * Math.min(1, dt * 10);
    } else {
      this.yaw = this.targetYaw;
    }
    this.fit(this.width, this.height, this.padTop, this.padBottom, this.padSide);
  }

  // Project raw unscaled camera-space coordinates (before viewport fitting)
  _rawProject(x, y, z) {
    const dx = x - this.centerX;
    const dy = y - this.centerY; // negative = far (top wall), positive = near (Vaus)
    const dz = z;

    // Rotate around Z axis by yaw
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    const rx = dx * cy - dy * sy;
    const ry = dx * sy + dy * cy;

    // Tilt forward from the player (pitch around X axis)
    // Camera is at positive ry (behind player) and positive rz (above board) looking toward origin
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);

    // Depth along camera view ray (larger = further away)
    // Top of board (ry < 0) is further away; bottom of board (ry > 0) is closer!
    const viewY = ry * cp - dz * sp; // screen vertical axis (+down)
    const viewDepth = this.camDist - (ry * sp + dz * cp); // distance from camera

    const inv = this.camDist / Math.max(4.0, viewDepth);
    return {
      u: rx * inv,
      v: viewY * inv,
      scale: inv,
      depth: viewDepth,
    };
  }

  // Fit the entire 3D arena (including chrome pipe walls & vertical height) cleanly into viewport
  fit(canvasW, canvasH, padTop = this.padTop, padBottom = this.padBottom, padSide = this.padSide) {
    this.width = canvasW;
    this.height = canvasH;
    this.padTop = padTop;
    this.padBottom = padBottom;
    this.padSide = padSide;

    // Sample all 8 bounding corners of the arena with wall margins
    const wallMargin = 0.62;
    const xs = [-wallMargin, PLAYFIELD_W + wallMargin];
    const ys = [-wallMargin, PLAYFIELD_H + 0.55];
    const zs = [0, 0.85];

    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;

    for (const x of xs) {
      for (const y of ys) {
        for (const z of zs) {
          const p = this._rawProject(x, y, z);
          if (p.u < minU) minU = p.u;
          if (p.u > maxU) maxU = p.u;
          if (p.v < minV) minV = p.v;
          if (p.v > maxV) maxV = p.v;
        }
      }
    }

    const spanU = maxU - minU;
    const spanV = maxV - minV;
    const availW = Math.max(100, canvasW - padSide * 2);
    const availH = Math.max(100, canvasH - padTop - padBottom);

    this.scale = Math.min(availW / spanU, availH / spanV);
    this.cx = padSide + availW * 0.5 - ((minU + maxU) * 0.5) * this.scale;
    this.cy = padTop + availH * 0.5 - ((minV + maxV) * 0.5) * this.scale;
  }

  // Project world (x, y, z) -> screen { x, y, s, depth }
  project(x, y, z = 0) {
    const p = this._rawProject(x, y, z);
    return {
      x: this.cx + p.u * this.scale,
      y: this.cy + p.v * this.scale,
      s: p.scale * this.scale,
      depth: p.depth,
    };
  }

  // Exact world camera X center for determining which side face of a 3D brick is visible
  getCameraWorldX() {
    // When yaw != 0, camera sits offset in world X
    return this.centerX - Math.sin(this.yaw) * this.camDist * 0.45;
  }

  // Map a pointer screen X coordinate cleanly onto the Vaus rail (y = VAUS_Y, z = VAUS_Z * 0.5)
  screenXToPaddleX(screenX) {
    // Use exact linear projection along the paddle line (x = 0 and x = PLAYFIELD_W)
    const left = this.project(0, VAUS_Y, VAUS_Z * 0.5);
    const right = this.project(PLAYFIELD_W, VAUS_Y, VAUS_Z * 0.5);
    const dx = right.x - left.x;
    if (Math.abs(dx) < 1) return PLAYFIELD_W * 0.5;
    const t = (screenX - left.x) / dx;
    return t * PLAYFIELD_W;
  }

  // Get screen span of the Vaus rail (helpful for relative touch dragging)
  getPaddleRailPixelWidth() {
    const left = this.project(0, VAUS_Y, VAUS_Z * 0.5);
    const right = this.project(PLAYFIELD_W, VAUS_Y, VAUS_Z * 0.5);
    return Math.hypot(right.x - left.x, right.y - left.y);
  }
}
