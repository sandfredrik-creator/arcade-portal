// MARBLE MADNESS — High-Detail Three.js True Isometric 3D Escher Renderer

import * as THREE from '../../../shared/vendor/three.module.min.js';
import { MARBLE_RADIUS, TILE_TYPES } from './constants.js';
import { getTileCornersAtTime, getVanishState } from './courses.js';
import { sampleSurface } from './physics.js';

const {
  NORMAL, START, GOAL, ICE, ACID, WAVE,
  CATAPULT, VACUUM, VANISH,
  ARROW_X, ARROW_Z, ARROW_NX, ARROW_NZ,
} = TILE_TYPES;

const CAMERA_MODES = [
  { name: 'CLASSIC', zoom: 1.0 },
  { name: 'CLOSE', zoom: 1.28 },
  { name: 'WIDE', zoom: 0.76 },
];

// Procedural glossy marble swirl texture so quaternion rolling is crisp and visible
function createMarbleTexture(baseHex, swirlHex, coreHex, { isSteelie = false } = {}) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  if (isSteelie) {
    // Forged brushed gunmetal steel with riveted equatorial weld band & glowing crimson core slits
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#0d111a');
    g.addColorStop(0.28, '#2b3446');
    g.addColorStop(0.5, '#46536b');
    g.addColorStop(0.72, '#242c3c');
    g.addColorStop(1, '#0b0e16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);

    // Fine brushed steel grain
    ctx.strokeStyle = 'rgba(210, 230, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 4; y < 128; y += 4) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }

    // Equatorial heavy steel collar band
    ctx.fillStyle = '#121722';
    ctx.fillRect(0, 54, 256, 20);
    ctx.fillStyle = '#ff2a48';
    ctx.fillRect(0, 62, 256, 4);

    // Machined rivets along collar
    for (let x = 12; x < 256; x += 24) {
      ctx.fillStyle = '#9db2d4';
      ctx.beginPath(); ctx.arc(x, 58, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, 70, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, coreHex);
    grad.addColorStop(0.5, baseHex);
    grad.addColorStop(1, coreHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    // Iconic glass marble ribbon swirls
    ctx.strokeStyle = swirlHex;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      for (let x = 0; x <= 256; x += 8) {
        const y = 64 + Math.sin((x / 256) * Math.PI * 2 + i * 2.1) * 34;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Crisp bright equatorial specular streak
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const y = 64 + Math.cos((x / 256) * Math.PI * 2) * 18;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Procedural armored carapace texture for Marble Munchers
function createMuncherTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0, '#30e87a');
  g.addColorStop(0.5, '#17a852');
  g.addColorStop(1, '#0d6e35');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Armored reptile-arcade hexagonal plates & glowing neon-lime seams
  ctx.strokeStyle = 'rgba(180, 255, 160, 0.42)';
  ctx.lineWidth = 3;
  for (let y = 16; y < 128; y += 32) {
    for (let x = 16; x < 128; x += 32) {
      ctx.strokeRect(x - 12, y - 12, 24, 24);
    }
  }
  ctx.strokeStyle = 'rgba(0, 35, 15, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Industrial hazard chevron texture for Piston Hammers
function createHazardTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffcb2b';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#181e2c';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 48, 128);
    ctx.lineTo(i - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Brushed metallic highlight edge
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(0, 0, 128, 10);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 116, 128, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Procedural tile texture atlas for crisp Escher bevels, checkerboards, arrows, acid, ice, goal
function createTileTexture(kind, palette) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  if (kind === 'normalA' || kind === 'normalB') {
    const fill = kind === 'normalA' ? palette.tileA : palette.tileB;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 128, 128);
    // Crisp Escher top-left sunlit bevel & bottom-right shadow bevel
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.fillRect(0, 0, 128, 6);
    ctx.fillRect(0, 0, 6, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(0, 122, 128, 6);
    ctx.fillRect(122, 0, 6, 128);
    // Inner architectural square groove
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, 104, 104);
  } else if (kind === 'start') {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#eef7ff' : '#1b479e';
        ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
  } else if (kind === 'goal') {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#fff9d6' : '#121828';
        ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }
    ctx.strokeStyle = '#ffe229';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 122);
  } else if (kind === 'ice') {
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, '#e3fbff');
    g.addColorStop(0.5, '#9beeff');
    g.addColorStop(1, '#c8f6ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(18, 98); ctx.lineTo(98, 18);
    ctx.moveTo(48, 114); ctx.lineTo(114, 48);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,210,255,0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
  } else if (kind === 'acid') {
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 74);
    g.addColorStop(0, '#c8ff52');
    g.addColorStop(0.55, '#3ee629');
    g.addColorStop(1, '#0e5c14');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(230,255,150,0.55)';
    for (const [bx, by, r] of [[34, 38, 10], [86, 54, 14], [52, 92, 9], [92, 96, 7]]) {
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#a8ff4d';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
  } else if (kind === 'wave') {
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, '#62f2ff');
    g.addColorStop(0.5, '#3a9eff');
    g.addColorStop(1, '#686eff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 120, 120);
  } else if (kind === 'catapult') {
    ctx.fillStyle = '#1e2536';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffad29';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#313d54';
    ctx.fillRect(18, 18, 92, 92);
  } else if (kind === 'vacuum') {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
    g.addColorStop(0, '#04050c');
    g.addColorStop(0.45, '#2b105c');
    g.addColorStop(0.85, '#6b32d9');
    g.addColorStop(1, '#a985ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  } else if (kind === 'vanish') {
    // Solid mechanical retracting Escher bridge plate with bolts & recessed glowing power core
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, '#78f5e8');
    g.addColorStop(0.5, '#46c7c2');
    g.addColorStop(1, '#2a8f96');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(0, 0, 128, 7);
    ctx.fillRect(0, 0, 7, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, 121, 128, 7);
    ctx.fillRect(121, 0, 7, 128);
    ctx.strokeStyle = 'rgba(10, 48, 64, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 96, 96);
    // Center mechanical lock diamond
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.moveTo(64, 34); ctx.lineTo(94, 64); ctx.lineTo(64, 94); ctx.lineTo(34, 64);
    ctx.closePath();
    ctx.fill();
    // Corner rivets
    ctx.fillStyle = '#0e3545';
    for (const [rx, ry] of [[24, 24], [104, 24], [24, 104], [104, 104]]) {
      ctx.beginPath(); ctx.arc(rx, ry, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind.startsWith('arrow_')) {
    ctx.fillStyle = palette.tileA;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
    ctx.save();
    ctx.translate(64, 64);
    const rotMap = { arrow_x: 0, arrow_z: -Math.PI / 2, arrow_nx: Math.PI, arrow_nz: Math.PI / 2 };
    ctx.rotate(rotMap[kind] || 0);
    ctx.fillStyle = palette.accent || '#ffe84d';
    ctx.beginPath();
    ctx.moveTo(42, 0);
    ctx.lineTo(-8, -36);
    ctx.lineTo(-8, -14);
    ctx.lineTo(-40, -14);
    ctx.lineTo(-40, 14);
    ctx.lineTo(-8, 14);
    ctx.lineTo(-8, 36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#08101c';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  } else if (kind === 'side') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    // Subtle architectural Escher masonry bands
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let y = 0; y < 128; y += 32) {
      ctx.fillRect(0, y, 128, 3);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, 0, 128, 6);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.76)');
  g.addColorStop(0.65, 'rgba(0, 0, 0, 0.34)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// Helper to append a quad (2 triangles) into position/normal/uv/color arrays
function pushQuad(pos, norm, uv, col, a, b, c, d, color) {
  const addTri = (p0, p1, p2, uv0, uv1, uv2) => {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
    col.push(color.r, color.g, color.b, color.r, color.g, color.b, color.r, color.g, color.b);
  };
  // Split along (0,0)-(1,1) = a-d matching physics.js!
  addTri(a, d, b, [0, 0], [1, 1], [1, 0]);
  addTri(a, c, d, [0, 0], [0, 1], [1, 1]);
}

function pushSideFace(pos, norm, uv, col, tl, tr, br, bl, color) {
  const ux = tr[0] - tl[0], uy = tr[1] - tl[1], uz = tr[2] - tl[2];
  const vx = bl[0] - tl[0], vy = bl[1] - tl[1], vz = bl[2] - tl[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;

  const pushV = (p, u, v) => {
    pos.push(p[0], p[1], p[2]);
    norm.push(nx, ny, nz);
    uv.push(u, v);
    col.push(color.r, color.g, color.b);
  };
  pushV(tl, 0, 0); pushV(bl, 0, 1); pushV(br, 1, 1);
  pushV(tl, 0, 0); pushV(br, 1, 1); pushV(tr, 1, 0);
}

function makeContactShadow(shadowTex, radius = 0.82) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius, radius),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export class MarbleRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071a2b);

    // True Isometric Orthographic Camera
    this.cameraModeIdx = 0;
    this.frustumSize = 14.5;
    this.camera = new THREE.OrthographicCamera(-10, 10, 7, -7, -60, 140);
    this.camTarget = new THREE.Vector3(5, 12, 5);
    this.shakeTimer = 0;
    this.shakeIntensity = 0;

    // Rich 3-point arcade lighting
    this.ambientLight = new THREE.AmbientLight(0x9ce8f0, 0.92);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x14223d, 0.68);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff8e8, 1.42);
    this.sunLight.position.set(14, 28, 6);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x64d0ff, 0.62);
    this.rimLight.position.set(-16, 12, -14);
    this.scene.add(this.rimLight);

    this.courseGroup = new THREE.Group();
    this.scene.add(this.courseGroup);

    this.entityGroup = new THREE.Group();
    this.scene.add(this.entityGroup);

    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);

    // Shared procedural textures
    this.shadowTex = createShadowTexture();
    this.p1Tex = createMarbleTexture('#1976ff', '#8be3ff', '#093496');
    this.rivalTex = createMarbleTexture('#ff2e4c', '#ffd066', '#8a0c20');
    this.steelieTex = createMarbleTexture('#2a3140', '#8fa4c4', '#0e121a', { isSteelie: true });
    this.muncherTex = createMuncherTexture();
    this.hazardTex = createHazardTexture();

    this.courseTextures = [];
    this.waveEntries = [];
    this.vanishEntries = [];
    this.acidBubbles = [];
    this.catapultEntries = [];
    this.vacuumEntries = [];
    this.goalBeacons = [];
    this.bumperMeshes = [];
    this.marbleViews = new Map();
    this.enemyViews = new Map();
    this.particles = [];

    this._tmpColorA = new THREE.Color();
    this._tmpColorB = new THREE.Color();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpUp = new THREE.Vector3(0, 1, 0);

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  get cameraModeName() {
    return CAMERA_MODES[this.cameraModeIdx].name;
  }

  cycleCameraMode() {
    this.cameraModeIdx = (this.cameraModeIdx + 1) % CAMERA_MODES.length;
    this.resize();
    return this.cameraModeName;
  }

  triggerShake(intensity = 0.25, duration = 0.28) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  triggerCatapult(x, z) {
    for (const c of this.catapultEntries) {
      if (Math.hypot(c.x - x, c.z - z) < 1.2) {
        c.popTimer = 0.42;
      }
    }
  }

  resize() {
    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    const zoom = CAMERA_MODES[this.cameraModeIdx].zoom;
    const portraitBoost = aspect < 0.9 ? 1.25 : 1.0;
    const halfH = (this.frustumSize * 0.5 * portraitBoost) / zoom;
    const halfW = halfH * aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  _clearGroup(grp) {
    while (grp.children.length > 0) {
      const obj = grp.children.pop();
      obj.traverse?.((node) => {
        node.geometry?.dispose?.();
        if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose?.());
        else node.material?.dispose?.();
      });
    }
  }

  loadCourse(course) {
    this._clearGroup(this.courseGroup);
    this._clearGroup(this.entityGroup);
    this._clearGroup(this.particleGroup);
    for (const tex of this.courseTextures) tex.dispose?.();
    this.courseTextures = [];
    this.waveEntries = [];
    this.vanishEntries = [];
    this.acidBubbles = [];
    this.catapultEntries = [];
    this.vacuumEntries = [];
    this.goalBeacons = [];
    this.bumperMeshes = [];
    this.marbleViews.clear();
    this.enemyViews.clear();
    this.particles = [];

    const pal = course.palette;
    this.scene.background = new THREE.Color(pal.skyColor);
    this.ambientLight.color.setHex(pal.ambient);
    this.sunLight.color.setHex(pal.sunColor);

    // Subtle deep floating Escher grid far below the course
    const gridHelper = new THREE.GridHelper(90, 45, new THREE.Color(pal.accent), new THREE.Color(pal.wallRight));
    gridHelper.position.set(course.width * 0.5, course.minH - 7.5, course.depth * 0.5);
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.22;
    this.courseGroup.add(gridHelper);

    // Generate crisp per-course textures
    const texMap = {
      normalA: createTileTexture('normalA', pal),
      normalB: createTileTexture('normalB', pal),
      start: createTileTexture('start', pal),
      goal: createTileTexture('goal', pal),
      ice: createTileTexture('ice', pal),
      acid: createTileTexture('acid', pal),
      wave: createTileTexture('wave', pal),
      catapult: createTileTexture('catapult', pal),
      vacuum: createTileTexture('vacuum', pal),
      vanish: createTileTexture('vanish', pal),
      arrow_x: createTileTexture('arrow_x', pal),
      arrow_z: createTileTexture('arrow_z', pal),
      arrow_nx: createTileTexture('arrow_nx', pal),
      arrow_nz: createTileTexture('arrow_nz', pal),
      side: createTileTexture('side', pal),
    };
    this.courseTextures = Object.values(texMap);

    const buckets = new Map();
    const getBucket = (key) => {
      if (!buckets.has(key)) buckets.set(key, { pos: [], norm: [], uv: [], col: [] });
      return buckets.get(key);
    };
    const sideBucket = { pos: [], norm: [], uv: [], col: [] };

    const colWhite = new THREE.Color(0xffffff);
    const colWallL = new THREE.Color(pal.wallLeft);
    const colWallR = new THREE.Color(pal.wallRight);
    const colWallBack = new THREE.Color(pal.wallRight).multiplyScalar(0.68);
    const wallDepth = 4.2;

    const getTile = (x, z) => {
      if (x < 0 || x >= course.width || z < 0 || z >= course.depth) return null;
      return course.tiles[z * course.width + x];
    };

    const socketMat = new THREE.MeshStandardMaterial({
      color: 0x16293d,
      emissive: 0x071826,
      roughness: 0.45,
      metalness: 0.65,
    });

    for (let z = 0; z < course.depth; z++) {
      for (let x = 0; x < course.width; x++) {
        const tile = getTile(x, z);
        if (!tile) continue;

        if (tile.type === VANISH) {
          // ZERO-FLICKER MECHANICAL RETRACTING BRIDGE TILE:
          // 1. Fixed opaque dark-steel perimeter socket frame (always visible so bridge gap is clear)
          const frame = new THREE.Group();
          frame.position.set(x + 0.5, tile.h00 - 0.04, z + 0.5);
          const railW = 0.07;
          const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, railW), socketMat);
          r1.position.z = -0.46;
          const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, railW), socketMat);
          r2.position.z = 0.46;
          const r3 = new THREE.Mesh(new THREE.BoxGeometry(railW, 0.08, 0.92), socketMat);
          r3.position.x = -0.46;
          const r4 = new THREE.Mesh(new THREE.BoxGeometry(railW, 0.08, 0.92), socketMat);
          r4.position.x = 0.46;
          frame.add(r1, r2, r3, r4);
          this.courseGroup.add(frame);

          // 2. Solid OPAQUE retracting slab (transparent: false -> 100% immune to alpha-sort flicker!)
          const slabGeo = new THREE.BoxGeometry(0.88, 0.34, 0.88);
          const slabMat = new THREE.MeshStandardMaterial({
            map: texMap.vanish,
            roughness: 0.28,
            metalness: 0.25,
            emissive: new THREE.Color(0x0c3e4a),
          });
          const slabMesh = new THREE.Mesh(slabGeo, slabMat);
          slabMesh.position.set(x + 0.5, tile.h00 - 0.17, z + 0.5);
          this.courseGroup.add(slabMesh);
          this.vanishEntries.push({ tile, mesh: slabMesh, mat: slabMat, baseY: tile.h00 });
          continue;
        }

        if (tile.type === WAVE) {
          const geo = new THREE.BufferGeometry();
          const positions = new Float32Array(18);
          const uvs = new Float32Array([0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1]);
          geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
          const mat = new THREE.MeshStandardMaterial({
            map: texMap.wave,
            roughness: 0.22,
            metalness: 0.3,
            emissive: new THREE.Color(0x0b2a4a),
          });
          const mesh = new THREE.Mesh(geo, mat);
          this.courseGroup.add(mesh);
          this.waveEntries.push({ tile, geo });
        } else {
          let key = (x + z) % 2 === 0 ? 'normalA' : 'normalB';
          if (tile.type === START) key = 'start';
          else if (tile.type === GOAL) key = 'goal';
          else if (tile.type === ICE) key = 'ice';
          else if (tile.type === ACID) key = 'acid';
          else if (tile.type === CATAPULT) key = 'catapult';
          else if (tile.type === VACUUM) key = 'vacuum';
          else if (tile.type === ARROW_X) key = 'arrow_x';
          else if (tile.type === ARROW_Z) key = 'arrow_z';
          else if (tile.type === ARROW_NX) key = 'arrow_nx';
          else if (tile.type === ARROW_NZ) key = 'arrow_nz';

          const b = getBucket(key);
          pushQuad(
            b.pos, b.norm, b.uv, b.col,
            [x, tile.h00, z],
            [x + 1, tile.h10, z],
            [x, tile.h01, z + 1],
            [x + 1, tile.h11, z + 1],
            colWhite
          );

          // Live 3D bubbling acid orbs on every Acid Pool tile!
          if (tile.type === ACID) {
            const avgH = (tile.h00 + tile.h10 + tile.h01 + tile.h11) * 0.25;
            for (let bi = 0; bi < 3; bi++) {
              const bx = x + 0.2 + ((bi * 0.31 + x * 0.17) % 0.6);
              const bz = z + 0.2 + ((bi * 0.43 + z * 0.23) % 0.6);
              const bMesh = new THREE.Mesh(
                new THREE.SphereGeometry(0.11, 10, 8),
                new THREE.MeshStandardMaterial({
                  color: 0xc2ff52,
                  emissive: 0x45c414,
                  roughness: 0.1,
                  metalness: 0.1,
                })
              );
              bMesh.position.set(bx, avgH + 0.04, bz);
              this.courseGroup.add(bMesh);
              this.acidBubbles.push({
                mesh: bMesh,
                baseX: bx,
                baseY: avgH + 0.02,
                baseZ: bz,
                phase: (x * 1.7 + z * 2.3 + bi * 2.1) % 6.28,
                speed: 1.4 + (bi % 3) * 0.38,
              });
            }
          }
        }

        // Escher Architectural Side Skirts on exposed edges
        const minC = Math.min(tile.h00, tile.h10, tile.h01, tile.h11);
        const botY = minC - wallDepth;

        const nZ = getTile(x, z + 1);
        if (!nZ || nZ.type === VANISH || Math.min(nZ.h00, nZ.h10) < Math.max(tile.h01, tile.h11) - 0.02) {
          const dropY = nZ && nZ.type !== VANISH ? Math.min(nZ.h00, nZ.h10) - 0.2 : botY;
          pushSideFace(
            sideBucket.pos, sideBucket.norm, sideBucket.uv, sideBucket.col,
            [x, tile.h01, z + 1], [x + 1, tile.h11, z + 1],
            [x + 1, dropY, z + 1], [x, dropY, z + 1],
            colWallL
          );
        }
        const nX = getTile(x + 1, z);
        if (!nX || nX.type === VANISH || Math.min(nX.h00, nX.h01) < Math.max(tile.h10, tile.h11) - 0.02) {
          const dropY = nX && nX.type !== VANISH ? Math.min(nX.h00, nX.h01) - 0.2 : botY;
          pushSideFace(
            sideBucket.pos, sideBucket.norm, sideBucket.uv, sideBucket.col,
            [x + 1, tile.h11, z + 1], [x + 1, tile.h10, z],
            [x + 1, dropY, z], [x + 1, dropY, z + 1],
            colWallR
          );
        }
        const pZ = getTile(x, z - 1);
        if (pZ && Math.max(pZ.h01, pZ.h11) < Math.max(tile.h00, tile.h10) - 0.05) {
          const dropY = Math.min(pZ.h01, pZ.h11) - 0.1;
          pushSideFace(
            sideBucket.pos, sideBucket.norm, sideBucket.uv, sideBucket.col,
            [x + 1, tile.h10, z], [x, tile.h00, z],
            [x, dropY, z], [x + 1, dropY, z],
            colWallBack
          );
        }
        const pX = getTile(x - 1, z);
        if (pX && Math.max(pX.h10, pX.h11) < Math.max(tile.h00, tile.h01) - 0.05) {
          const dropY = Math.min(pX.h10, pX.h11) - 0.1;
          pushSideFace(
            sideBucket.pos, sideBucket.norm, sideBucket.uv, sideBucket.col,
            [x, tile.h00, z], [x, tile.h01, z + 1],
            [x, dropY, z + 1], [x, dropY, z],
            colWallBack
          );
        }
      }
    }

    // Build batched static top meshes
    for (const [key, data] of buckets.entries()) {
      if (!data.pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(data.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(data.col, 3));

      const isIce = key === 'ice';
      const isAcid = key === 'acid';
      const isGoal = key === 'goal';
      const mat = new THREE.MeshStandardMaterial({
        map: texMap[key],
        vertexColors: true,
        roughness: isIce ? 0.11 : (isAcid ? 0.22 : 0.42),
        metalness: isIce ? 0.44 : 0.12,
        emissive: isAcid ? new THREE.Color(0x217012) : (isGoal ? new THREE.Color(0x3a2e08) : new THREE.Color(0x000000)),
      });
      this.courseGroup.add(new THREE.Mesh(geo, mat));
    }

    // Build batched architectural side walls
    if (sideBucket.pos.length) {
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute(sideBucket.pos, 3));
      sGeo.setAttribute('normal', new THREE.Float32BufferAttribute(sideBucket.norm, 3));
      sGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sideBucket.uv, 2));
      sGeo.setAttribute('color', new THREE.Float32BufferAttribute(sideBucket.col, 3));
      const sMat = new THREE.MeshStandardMaterial({
        map: texMap.side,
        vertexColors: true,
        roughness: 0.65,
        metalness: 0.14,
      });
      this.courseGroup.add(new THREE.Mesh(sGeo, sMat));
    }

    // 3D Mechanical Spring-Loaded Catapult Pads!
    for (const cat of course.catapults) {
      const cSurf = sampleSurface(course, cat.x, cat.z, 0);
      const cy = cSurf ? cSurf.h : course.minH;
      const grp = new THREE.Group();
      grp.position.set(cat.x, cy, cat.z);

      // Visible 3D coiled brass compression spring underneath launch plate
      const spring = new THREE.Group();
      const coilMat = new THREE.MeshStandardMaterial({ color: 0xffc83b, emissive: 0x5c3600, roughness: 0.22, metalness: 0.85 });
      for (let i = 0; i < 4; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.036, 8, 18), coilMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.04 + i * 0.045;
        spring.add(ring);
      }
      grp.add(spring);

      // Elevated hazard launch plate
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.08, 0.76),
        new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.3, metalness: 0.45 })
      );
      plate.position.y = 0.21;
      grp.add(plate);

      // Glowing launch target ring
      const glow = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.24, 20),
        new THREE.MeshBasicMaterial({ color: 0xffe229, side: THREE.DoubleSide })
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.26;
      grp.add(glow);

      this.courseGroup.add(grp);
      this.catapultEntries.push({ x: cat.x, z: cat.z, plate, spring, glow, popTimer: 0 });
    }

    // High-detail Goal Beacons + Vertical Light Column
    const gr = course.goalRect;
    const gSurf = sampleSurface(course, (gr.x0 + gr.x1) * 0.5, (gr.z0 + gr.z1) * 0.5, 0);
    const goalY = gSurf ? gSurf.h : course.minH;
    const corners = [[gr.x0, gr.z0], [gr.x1, gr.z0], [gr.x0, gr.z1], [gr.x1, gr.z1]];
    for (const [cx, cz] of corners) {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.20, 0.24, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b4863, roughness: 0.35, metalness: 0.7 })
      );
      base.position.set(cx, goalY + 0.08, cz);
      this.courseGroup.add(base);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.13, 1.38, 12),
        new THREE.MeshStandardMaterial({ color: 0xffe229, emissive: 0x7a5600, roughness: 0.22, metalness: 0.68 })
      );
      pillar.position.set(cx, goalY + 0.76, cz);
      this.courseGroup.add(pillar);

      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.20, 1),
        new THREE.MeshBasicMaterial({ color: 0xfff59d })
      );
      orb.position.set(cx, goalY + 1.56, cz);
      this.courseGroup.add(orb);
      this.goalBeacons.push(orb);
    }

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry((gr.x1 - gr.x0) * 0.42, (gr.x1 - gr.x0) * 0.48, 4.5, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffe229,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    beam.position.set((gr.x0 + gr.x1) * 0.5, goalY + 2.25, (gr.z0 + gr.z1) * 0.5);
    this.courseGroup.add(beam);

    // Sculpted 3D Turbine Vacuum Funnels!
    for (const vac of course.vacuums) {
      const vSurf = sampleSurface(course, vac.x, vac.z, 0);
      const vy = vSurf ? vSurf.h + 0.04 : course.minH;
      const group = new THREE.Group();
      group.position.set(vac.x, vy, vac.z);

      // Heavy chrome intake collar
      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.09, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x7d8ea8, roughness: 0.22, metalness: 0.82 })
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.05;
      group.add(collar);

      // Spinning 6-blade industrial turbine rotor inside throat
      const rotor = new THREE.Group();
      rotor.position.y = 0.06;
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x9b6bff, emissive: 0x3b1280, roughness: 0.25, metalness: 0.7 });
      for (let b = 0; b < 6; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.11), bladeMat);
        const a = (b / 6) * Math.PI * 2;
        blade.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
        blade.rotation.y = -a;
        blade.rotation.x = 0.35;
        rotor.add(blade);
      }
      group.add(rotor);

      // Swirling translucent funnel rings & orbiting dust motes
      const rings = new THREE.Group();
      for (let r = 0; r < 3; r++) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.36 + r * 0.65, 0.45 + r * 0.65, 28),
          new THREE.MeshBasicMaterial({
            color: r === 0 ? 0xff70ff : 0x7c5cff,
            transparent: true,
            opacity: 0.58 - r * 0.15,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04 + r * 0.03;
        rings.add(ring);
      }
      group.add(rings);

      // Orbiting suction motes spiraling inward
      const motes = [];
      const moteMat = new THREE.MeshBasicMaterial({ color: 0xd9a8ff });
      for (let mi = 0; mi < 10; mi++) {
        const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), moteMat);
        group.add(mote);
        motes.push({ mesh: mote, offset: mi / 10 });
      }

      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.74, 0.34, 2.2, 20, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x9b6bff,
          transparent: true,
          opacity: 0.20,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      tube.position.y = 1.1;
      group.add(tube);

      this.courseGroup.add(group);
      this.vacuumEntries.push({ rotor, rings, motes, radius: vac.radius });
    }

    // Illuminated Multi-Tier Arcade Pinball Bumpers!
    for (const bmp of course.bumpers) {
      const bSurf = sampleSurface(course, bmp.x, bmp.z, 0);
      const by = bSurf ? bSurf.h : course.minH;
      const g = new THREE.Group();
      g.position.set(bmp.x, by, bmp.z);

      const baseRing = new THREE.Mesh(
        new THREE.CylinderGeometry(bmp.radius * 1.04, bmp.radius * 1.12, 0.12, 16),
        new THREE.MeshStandardMaterial({ color: 0xc8d8f0, roughness: 0.2, metalness: 0.85 })
      );
      baseRing.position.y = 0.06;
      g.add(baseRing);

      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(bmp.radius * 0.86, bmp.radius * 0.96, 0.44, 16),
        new THREE.MeshStandardMaterial({ color: 0xff2f82, emissive: 0x700a38, roughness: 0.22, metalness: 0.4 })
      );
      body.position.y = 0.32;
      g.add(body);

      const neonBand = new THREE.Mesh(
        new THREE.TorusGeometry(bmp.radius * 0.92, 0.045, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0x66f5ff })
      );
      neonBand.rotation.x = Math.PI / 2;
      neonBand.position.y = 0.34;
      g.add(neonBand);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(bmp.radius * 0.94, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0xffe229, emissive: 0x7a5500, roughness: 0.16, metalness: 0.35 })
      );
      cap.position.y = 0.50;
      cap.scale.y = 0.52;
      g.add(cap);

      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      star.position.y = 0.72;
      g.add(star);

      this.courseGroup.add(g);
      this.bumperMeshes.push({ bmp, group: g, star, flash: 0 });
    }

    // Snap camera immediately to Start
    const sSurf = sampleSurface(course, course.startPos.x, course.startPos.z, 0);
    this.camTarget.set(course.startPos.x, sSurf ? sSurf.h : course.maxH, course.startPos.z);
  }

  _ensureMarbleView(marble) {
    if (this.marbleViews.has(marble.id)) return this.marbleViews.get(marble.id);

    const group = new THREE.Group();
    const isSteelie = marble.id.startsWith('enemy_') || marble.id === 'steelie';
    const tex = marble.id === 'p1' ? this.p1Tex : (marble.id === 'rival' ? this.rivalTex : this.steelieTex);

    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(MARBLE_RADIUS, 32, 24),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: isSteelie ? 0.22 : 0.10,
        metalness: isSteelie ? 0.82 : 0.32,
        emissive: marble.id === 'p1' ? new THREE.Color(0x06245c) : (marble.id === 'rival' ? new THREE.Color(0x520614) : new THREE.Color(0x140812)),
      })
    );
    group.add(sphere);

    // Crisp specular glass glint dot (camera-facing)
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(MARBLE_RADIUS * 0.20, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: isSteelie ? 0.55 : 0.82 })
    );
    glint.position.set(MARBLE_RADIUS * 0.36, MARBLE_RADIUS * 0.56, MARBLE_RADIUS * 0.36);
    group.add(glint);

    // Dizzy orbiting stars
    const dizzyGroup = new THREE.Group();
    dizzyGroup.visible = false;
    for (let i = 0; i < 3; i++) {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: 0xffe84d })
      );
      const a = (i / 3) * Math.PI * 2;
      star.position.set(Math.cos(a) * 0.44, MARBLE_RADIUS + 0.35, Math.sin(a) * 0.44);
      dizzyGroup.add(star);
    }
    group.add(dizzyGroup);

    // Steelie crimson danger aura ring (lights up on aggro!)
    let aggroRing = null;
    if (isSteelie) {
      aggroRing = new THREE.Mesh(
        new THREE.RingGeometry(MARBLE_RADIUS * 1.15, MARBLE_RADIUS * 1.55, 24),
        new THREE.MeshBasicMaterial({
          color: 0xff2a48,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      aggroRing.rotation.x = -Math.PI / 2;
      this.entityGroup.add(aggroRing);
    }

    const shadow = makeContactShadow(this.shadowTex, MARBLE_RADIUS * 2.45);
    this.entityGroup.add(group);
    this.entityGroup.add(shadow);

    const view = { group, sphere, dizzyGroup, shadow, aggroRing };
    this.marbleViews.set(marble.id, view);
    return view;
  }

  _ensureEnemyView(en, course) {
    if (this.enemyViews.has(en.id)) return this.enemyViews.get(en.id);
    const g = new THREE.Group();

    // === 1. FORGED STEELIE (BLACK MARBLE) ===
    if (en.type === 'steelie') {
      const view = this._ensureMarbleView({ id: en.id });
      this.enemyViews.set(en.id, { type: 'steelie', marbleView: view });
      return this.enemyViews.get(en.id);
    }

    // === 2. HIGH-DETAIL SCULPTED MARBLE MUNCHER ===
    if (en.type === 'muncher') {
      const shellMat = new THREE.MeshStandardMaterial({
        map: this.muncherTex,
        roughness: 0.28,
        metalness: 0.22,
        emissive: new THREE.Color(0x093818),
      });
      const darkRimMat = new THREE.MeshStandardMaterial({ color: 0x0b361a, roughness: 0.45, metalness: 0.3 });
      const throatMat = new THREE.MeshStandardMaterial({ color: 0x6e0820, emissive: 0x3b0410, roughness: 0.35 });
      const tongueMat = new THREE.MeshStandardMaterial({ color: 0xff4f8b, emissive: 0x6b0b2e, roughness: 0.25 });
      const fangMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.14, metalness: 0.1 });
      const spineMat = new THREE.MeshStandardMaterial({ color: 0x8dff54, emissive: 0x267510, roughness: 0.25 });

      // 4 animated armored scuttling feet
      const feet = [];
      for (const [fx, fz] of [[-0.28, 0.24], [0.28, 0.24], [-0.28, -0.24], [0.28, -0.24]]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), darkRimMat);
        foot.position.set(fx, 0.07, fz);
        g.add(foot);
        feet.push(foot);
      }

      // Armored lower jaw chassis + inner crimson mouth & tongue
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.28, 0.82), shellMat);
      lower.position.y = 0.24;
      g.add(lower);

      const throat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.66), throatMat);
      throat.position.set(0, 0.34, 0.04);
      g.add(throat);

      const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.20, 12, 8), tongueMat);
      tongue.scale.set(1.0, 0.4, 1.35);
      tongue.position.set(0, 0.37, 0.18);
      g.add(tongue);

      // 5 interlocking lower fangs
      for (let i = -2; i <= 2; i++) {
        const lf = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 5), fangMat);
        lf.position.set(i * 0.15, 0.42, 0.37);
        g.add(lf);
      }

      // Hinged upper armored skull & chomping jaw!
      const upperGroup = new THREE.Group();
      upperGroup.position.set(0, 0.38, -0.38);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 0.84), shellMat);
      upper.position.set(0, 0.18, 0.38);
      upperGroup.add(upper);

      // Recessed brow ridge & dorsal armor ridge plates
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.10, 0.26), darkRimMat);
      brow.position.set(0, 0.36, 0.72);
      upperGroup.add(brow);

      for (let s = 0; s < 3; s++) {
        const spine = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.20, 4), spineMat);
        spine.position.set(0, 0.42, 0.16 + s * 0.22);
        spine.rotation.x = -0.35;
        upperGroup.add(spine);
      }

      // 6 razor-sharp upper fangs (staggered with lower fangs!)
      for (let i = 0; i < 6; i++) {
        const uf = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.17, 5), fangMat);
        uf.rotation.x = Math.PI;
        uf.position.set(-0.325 + i * 0.13, -0.05, 0.75);
        upperGroup.add(uf);
      }

      // Expressive glowing hooded eyes with tracking dark slit pupils
      const pupils = [];
      for (const ex of [-0.21, 0.21]) {
        const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffe44a, emissive: 0xb37400, roughness: 0.15 }));
        eyeSocket.position.set(ex, 0.27, 0.75);
        upperGroup.add(eyeSocket);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), new THREE.MeshBasicMaterial({ color: 0x090b12 }));
        pupil.scale.set(0.65, 1.15, 0.65);
        pupil.position.set(ex, 0.27, 0.85);
        upperGroup.add(pupil);
        pupils.push({ mesh: pupil, baseX: ex });
      }

      g.add(upperGroup);
      const shadow = makeContactShadow(this.shadowTex, 1.05);
      this.entityGroup.add(g);
      this.entityGroup.add(shadow);

      const entry = { type: 'muncher', group: g, upperGroup, feet, pupils, tongue, shadow };
      this.enemyViews.set(en.id, entry);
      return entry;
    }

    // === 3. TRUE BÉZIER-ARCHING IRIDESCENT METALLIC SLINKY ===
    if (en.type === 'slinky') {
      const coils = [];
      const count = 12;
      for (let i = 0; i < count; i++) {
        const frac = i / (count - 1);
        // Chromatic metallic magenta -> violet -> warm gold spring gradient!
        const col = new THREE.Color().setHSL(0.84 - frac * 0.18, 0.88, 0.56);
        const em = new THREE.Color().setHSL(0.84 - frac * 0.18, 0.85, 0.18);
        const coilMat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: em,
          roughness: 0.14,
          metalness: 0.86,
        });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.044, 10, 26), coilMat);
        ring.scale.set(1, 1, 0.65); // flat steel ribbon spring profile!
        g.add(ring);
        coils.push(ring);
      }

      // Expressive arcade Slinky eyes mounted on top coil!
      const eyeGroup = new THREE.Group();
      for (const ex of [-0.11, 0.11]) {
        const white = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        white.position.set(ex, 0.08, 0.24);
        eyeGroup.add(white);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), new THREE.MeshBasicMaterial({ color: 0x050810 }));
        dot.position.set(ex, 0.08, 0.30);
        eyeGroup.add(dot);
      }
      g.add(eyeGroup);

      const shadow = makeContactShadow(this.shadowTex, 0.92);
      this.entityGroup.add(g);
      this.entityGroup.add(shadow);

      const entry = { type: 'slinky', group: g, coils, eyeGroup, shadow };
      this.enemyViews.set(en.id, entry);
      return entry;
    }

    // === 4. ANIMATED GLOSSY TOXIC ACID SLUG ===
    if (en.type === 'slug') {
      const segments = [];
      const segCount = 7;
      for (let i = 0; i < segCount; i++) {
        const t = i / (segCount - 1);
        const r = i === 0 ? 0.24 : (0.22 - t * 0.09);
        const mat = new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0x8cff38 : 0x4be01b,
          emissive: new THREE.Color(0x1f6e08),
          roughness: 0.08,
          metalness: 0.14,
        });
        const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
        seg.scale.set(1.0, 0.78, 1.12);
        g.add(seg);
        segments.push({ mesh: seg, baseR: r });
      }

      // Twin expressive glowing antenna eyestalks on head segment!
      const headAnt = new THREE.Group();
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0x6ef029, roughness: 0.15 });
      const tipMat = new THREE.MeshBasicMaterial({ color: 0xfff566 });
      for (const sx of [-0.11, 0.11]) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.24, 6), stalkMat);
        stalk.position.set(sx, 0.22, 0.14);
        stalk.rotation.z = sx > 0 ? -0.35 : 0.35;
        stalk.rotation.x = 0.28;
        headAnt.add(stalk);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), tipMat);
        tip.position.set(sx * 1.45, 0.33, 0.20);
        headAnt.add(tip);
      }
      segments[0].mesh.add(headAnt);

      // Toxic glowing slime shadow under slug
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.15, 0.52),
        new THREE.MeshBasicMaterial({
          color: 0x62ff2e,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      shadow.rotation.x = -Math.PI / 2;

      this.entityGroup.add(g);
      this.entityGroup.add(shadow);

      const entry = { type: 'slug', group: g, segments, shadow };
      this.enemyViews.set(en.id, entry);
      return entry;
    }

    // === 5. INDUSTRIAL HYDRAULIC PISTON HAMMER + GUIDE RAIL + ANCHOR ===
    if (en.type === 'hammer') {
      const range = en.spec.range || 2.2;
      const isX = en.spec.axis === 'x';

      // Stationary track rail + bolted hydraulic anchor housing
      const baseSurf = sampleSurface(course, en.homeX, en.homeZ, 0);
      const railY = (baseSurf ? baseSurf.h : en.y) + 0.03;

      const staticGroup = new THREE.Group();
      const railLen = range + 0.8;
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(isX ? railLen : 0.28, 0.06, isX ? 0.28 : railLen),
        new THREE.MeshStandardMaterial({ color: 0x1a2233, roughness: 0.5, metalness: 0.7 })
      );
      rail.position.set(en.homeX, railY, en.homeZ);
      staticGroup.add(rail);

      // Anchor block at negative end of sweep
      const anchorX = en.homeX - (isX ? range * 0.5 + 0.42 : 0);
      const anchorZ = en.homeZ - (isX ? 0 : range * 0.5 + 0.42);
      const anchorSurf = sampleSurface(course, anchorX, anchorZ, 0);
      const anchorY = anchorSurf ? anchorSurf.h : railY;
      const anchor = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.68, 0.46),
        new THREE.MeshStandardMaterial({ color: 0x36445e, roughness: 0.35, metalness: 0.78 })
      );
      anchor.position.set(anchorX, anchorY + 0.34, anchorZ);
      staticGroup.add(anchor);

      // Telescoping chrome piston rod connecting anchor -> hammer head
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 1.0, 12),
        new THREE.MeshStandardMaterial({ color: 0xd8e5f5, roughness: 0.16, metalness: 0.92 })
      );
      if (isX) rod.rotation.z = Math.PI / 2;
      else rod.rotation.x = Math.PI / 2;
      this.entityGroup.add(staticGroup);
      this.entityGroup.add(rod);

      // Heavy industrial bumper head with hazard chevron band & glowing crimson LED rim
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.45, 0.72, 8),
        new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.26, metalness: 0.52 })
      );
      head.position.y = 0.40;
      g.add(head);

      const topCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.42, 0.12, 8),
        new THREE.MeshStandardMaterial({ color: 0xb8cae0, roughness: 0.2, metalness: 0.86 })
      );
      topCap.position.y = 0.80;
      g.add(topCap);

      const ledRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.045, 8, 16),
        new THREE.MeshBasicMaterial({ color: 0xff3b54 })
      );
      ledRing.rotation.x = Math.PI / 2;
      ledRing.position.y = 0.40;
      g.add(ledRing);

      const shadow = makeContactShadow(this.shadowTex, 1.05);
      this.entityGroup.add(g);
      this.entityGroup.add(shadow);

      const entry = { type: 'hammer', group: g, rod, anchorX, anchorY: anchorY + 0.40, anchorZ, isX, shadow };
      this.enemyViews.set(en.id, entry);
      return entry;
    }

    return null;
  }

  spawnParticles(kind, x, y, z) {
    const count = kind === 'shatter' ? 24 : (kind === 'goal' ? 34 : (kind === 'acid' ? 20 : 12));
    for (let i = 0; i < count; i++) {
      let color = 0x5ec8ff;
      let size = 0.12;
      let speed = 5.5;
      let upBias = 5.0;
      let life = 0.85;

      if (kind === 'shatter') {
        color = i % 2 === 0 ? 0x389bff : 0xd6f4ff;
        size = 0.13 + Math.random() * 0.08;
        speed = 4.5 + Math.random() * 5.0;
        upBias = 4.0 + Math.random() * 4.5;
        life = 1.05;
      } else if (kind === 'acid') {
        color = i % 2 === 0 ? 0x7eff42 : 0xd8ff7a;
        size = 0.11 + Math.random() * 0.09;
        speed = 2.0 + Math.random() * 2.2;
        upBias = 4.2 + Math.random() * 3.5;
        life = 0.9;
      } else if (kind === 'clack' || kind === 'bumper') {
        color = kind === 'bumper' ? 0xffe229 : 0xffffff;
        size = 0.09;
        speed = 4.0 + Math.random() * 4.0;
        upBias = 2.5 + Math.random() * 2.5;
        life = 0.42;
      } else if (kind === 'goal') {
        const cols = [0xffe229, 0x3ee8ff, 0xff52a8, 0x4eff88, 0xffffff];
        color = cols[i % cols.length];
        size = 0.14;
        speed = 4.0 + Math.random() * 6.0;
        upBias = 7.0 + Math.random() * 6.0;
        life = 1.4;
      } else if (kind === 'respawn') {
        color = 0x6ef0ff;
        size = 0.1;
        speed = 2.8;
        upBias = 3.5;
        life = 0.55;
      }

      const geo = kind === 'acid'
        ? new THREE.SphereGeometry(size * 0.7, 8, 6)
        : new THREE.OctahedronGeometry(size, 0);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.6);
      this.particleGroup.add(mesh);
      this.particles.push({
        mesh, mat,
        vx: Math.cos(ang) * spd,
        vy: upBias,
        vz: Math.sin(ang) * spd,
        life,
        maxLife: life,
        gravity: kind === 'acid' ? -2.0 : 18.0,
      });
    }
  }

  flashBumper(x, z) {
    for (const b of this.bumperMeshes) {
      if (Math.hypot(b.bmp.x - x, b.bmp.z - z) < 0.8) {
        b.flash = 0.25;
      }
    }
  }

  render(course, marbles, enemies, time, dt) {
    // 1. Update live undulating Floor Wave vertices
    for (const we of this.waveEntries) {
      const c = getTileCornersAtTime(we.tile, time);
      const { x, z } = we.tile;
      const arr = we.geo.attributes.position.array;
      arr[0] = x;     arr[1] = c.h00; arr[2] = z;
      arr[3] = x + 1; arr[4] = c.h11; arr[5] = z + 1;
      arr[6] = x + 1; arr[7] = c.h10; arr[8] = z;
      arr[9] = x;      arr[10] = c.h00; arr[11] = z;
      arr[12] = x;     arr[13] = c.h01; arr[14] = z + 1;
      arr[15] = x + 1; arr[16] = c.h11; arr[17] = z + 1;
      we.geo.attributes.position.needsUpdate = true;
      we.geo.computeVertexNormals();
    }

    // 2. Smooth, Zero-Flicker Mechanical Retracting Bridge Slabs!
    this._tmpColorA.setHex(0x0c3e4a);
    this._tmpColorB.setHex(0xa85800);
    for (const ve of this.vanishEntries) {
      const vs = getVanishState(ve.tile, time);
      const ext = vs.extend;
      ve.mesh.visible = ext > 0.03;
      if (ve.mesh.visible) {
        const horiz = 0.32 + 0.68 * ext;
        ve.mesh.scale.set(horiz, Math.max(0.05, ext), horiz);
        ve.mesh.position.y = ve.baseY - 0.17 - (1 - ext) * 0.42;
        ve.mat.emissive.copy(this._tmpColorA).lerp(this._tmpColorB, vs.warnGlow);
      }
    }

    // 3. Animate bubbling 3D Acid Pools
    for (const ab of this.acidBubbles) {
      const cyc = ((time * ab.speed + ab.phase) % 2.4) / 2.4; // 0..1
      const swell = Math.sin(cyc * Math.PI);
      ab.mesh.position.y = ab.baseY + cyc * 0.26;
      ab.mesh.scale.setScalar(0.35 + swell * 0.95);
    }

    // 4. Animate 3D Spring-Loaded Catapults
    for (const cat of this.catapultEntries) {
      if (cat.popTimer > 0) {
        cat.popTimer = Math.max(0, cat.popTimer - dt);
        const p = Math.sin((cat.popTimer / 0.42) * Math.PI);
        cat.plate.position.y = 0.21 + p * 0.42;
        cat.glow.position.y = 0.26 + p * 0.42;
        cat.spring.scale.y = 1.0 + p * 1.9;
      } else {
        const idle = Math.sin(time * 3.8) * 0.015;
        cat.plate.position.y = 0.21 + idle;
        cat.glow.position.y = 0.26 + idle;
        cat.spring.scale.y = 1.0 + idle * 4;
      }
    }

    // 5. Animate Goal Beacons, Turbine Vacuums & Pinball Bumpers
    for (let i = 0; i < this.goalBeacons.length; i++) {
      this.goalBeacons[i].rotation.y = time * 2.2 + i;
      this.goalBeacons[i].scale.setScalar(0.9 + Math.sin(time * 5.5 + i) * 0.18);
    }
    for (const vac of this.vacuumEntries) {
      vac.rotor.rotation.y = -time * 11.5;
      vac.rings.rotation.y = -time * 3.4;
      for (const m of vac.motes) {
        const t = (time * 0.65 + m.offset) % 1;
        const r = (1 - t) * vac.radius * 0.88 + 0.15;
        const ang = t * Math.PI * 5 + m.offset * Math.PI * 2;
        m.mesh.position.set(Math.cos(ang) * r, 0.18 + (1 - t) * 0.55, Math.sin(ang) * r);
        m.mesh.scale.setScalar(0.5 + (1 - t) * 0.7);
      }
    }
    for (const b of this.bumperMeshes) {
      b.star.rotation.y = time * 3.5;
      if (b.flash > 0) {
        b.flash = Math.max(0, b.flash - dt);
        const s = 1 + b.flash * 1.5;
        b.group.scale.set(s, 1 + b.flash * 0.55, s);
      } else {
        b.group.scale.set(1, 1, 1);
      }
    }

    // 6. Update Marbles (P1 & Rival)
    for (const m of marbles) {
      const view = this._ensureMarbleView(m);
      const visible = m.state !== 'respawning';
      view.group.visible = visible;
      if (visible) {
        view.group.position.set(m.x, m.y, m.z);
        view.sphere.quaternion.set(m.rollQuat[0], m.rollQuat[1], m.rollQuat[2], m.rollQuat[3]);
        view.sphere.material.opacity = m.invulnTimer > 0 ? (Math.sin(time * 28) > 0 ? 1 : 0.45) : 1;
        view.sphere.material.transparent = m.invulnTimer > 0;
        view.dizzyGroup.visible = m.dizzyTimer > 0;
        if (m.dizzyTimer > 0) view.dizzyGroup.rotation.y = time * 8.5;

        const surf = sampleSurface(course, m.x, m.z, time);
        if (surf && m.y >= surf.h - 0.1) {
          const hAbove = Math.max(0, m.y - MARBLE_RADIUS - surf.h);
          view.shadow.visible = true;
          view.shadow.position.set(m.x, surf.h + 0.04, m.z);
          const sc = Math.max(0.35, 1.0 - hAbove * 0.14);
          view.shadow.scale.setScalar(sc);
          view.shadow.material.opacity = Math.max(0.15, 0.78 - hAbove * 0.15);
        } else {
          view.shadow.visible = false;
        }
      } else {
        view.shadow.visible = false;
      }
    }

    // 7. Update High-Detail Enemies
    for (const en of enemies) {
      const ev = this._ensureEnemyView(en, course);
      if (!ev) continue;

      if (ev.type === 'steelie' && en.marble) {
        const m = en.marble;
        const mv = ev.marbleView;
        const vis = m.state !== 'respawning';
        mv.group.visible = vis;
        if (vis) {
          mv.group.position.set(m.x, m.y, m.z);
          mv.sphere.quaternion.set(m.rollQuat[0], m.rollQuat[1], m.rollQuat[2], m.rollQuat[3]);
          const surf = sampleSurface(course, m.x, m.z, time);
          mv.shadow.visible = Boolean(surf);
          if (surf) mv.shadow.position.set(m.x, surf.h + 0.04, m.z);
          if (mv.aggroRing) {
            mv.aggroRing.visible = Boolean(surf && en.aggro);
            if (mv.aggroRing.visible) {
              mv.aggroRing.position.set(m.x, surf.h + 0.06, m.z);
              mv.aggroRing.material.opacity = 0.45 + Math.sin(time * 12) * 0.28;
              mv.aggroRing.scale.setScalar(0.95 + Math.sin(time * 12) * 0.14);
            }
          }
        } else {
          mv.shadow.visible = false;
          if (mv.aggroRing) mv.aggroRing.visible = false;
        }
      } else if (ev.type === 'muncher') {
        const bounce = Math.abs(Math.sin(en.walkPhase)) * 0.06;
        ev.group.position.set(en.x, en.y + bounce, en.z);
        const bodyYaw = Math.atan2(en.vx, en.vz);
        ev.group.rotation.y = bodyYaw;

        // Expressive jaw chomp & tongue lunge
        const chomp = Math.pow(Math.abs(Math.sin(en.chompPhase)), 0.75);
        ev.upperGroup.rotation.x = -0.08 - chomp * 0.74;
        ev.tongue.scale.z = 1.15 + chomp * 0.45;

        // Scuttling armored feet
        for (let fi = 0; fi < ev.feet.length; fi++) {
          const sign = (fi === 0 || fi === 3) ? 1 : -1;
          ev.feet[fi].position.z = (fi < 2 ? 0.24 : -0.24) + Math.sin(en.walkPhase * 1.4) * 0.08 * sign;
        }

        // Hooded eye pupils track Player 1!
        const lookYaw = Math.atan2(en.lookX, en.lookZ) - bodyYaw;
        const clampedLook = Math.max(-0.55, Math.min(0.55, Math.sin(lookYaw)));
        for (const p of ev.pupils) {
          p.mesh.position.x = p.baseX + clampedLook * 0.055;
        }

        ev.shadow.position.set(en.x, en.y + 0.04, en.z);
      } else if (ev.type === 'slinky') {
        // TRUE QUADRATIC BÉZIER ARCH SOMERSAULT!
        // Trail foot anchors at stepFrom while lead foot arcs gracefully to stepTo!
        const frac = en.stepFrac || 0;
        const p0x = en.stepFromX, p0y = en.stepFromY + 0.06, p0z = en.stepFromZ;
        const p2x = en.stepToX, p2y = en.stepToY + 0.06, p2z = en.stepToZ;
        const midX = (p0x + p2x) * 0.5;
        const midZ = (p0z + p2z) * 0.5;
        const peakY = Math.max(p0y, p2y) + 1.18;

        // As frac advances 0 -> 1, the active coil ribbon flows along the arch!
        const uStart = Math.max(0, (frac - 0.5) * 1.85);
        const uEnd = Math.min(1, frac * 1.85);
        const spanU = Math.max(0.18, uEnd - uStart);
        const n = ev.coils.length;

        const evalBezier = (u, out) => {
          const inv = 1 - u;
          out.set(
            inv * inv * p0x + 2 * inv * u * midX + u * u * p2x,
            inv * inv * p0y + 2 * inv * u * peakY + u * u * p2y,
            inv * inv * p0z + 2 * inv * u * midZ + u * u * p2z
          );
        };

        for (let i = 0; i < n; i++) {
          const s = i / (n - 1);
          const u = uStart + s * spanU;
          evalBezier(u, this._tmpVecA);
          evalBezier(Math.min(1, u + 0.03), this._tmpVecB);
          const coil = ev.coils[i];
          coil.position.copy(this._tmpVecA);
          // Stack height offset when bunched at start/end
          const bunchLift = (1 - spanU) * s * 0.45;
          coil.position.y += bunchLift;
          // Orient coil normal smoothly along arch tangent
          this._tmpVecB.sub(this._tmpVecA);
          if (this._tmpVecB.lengthSq() > 0.0001) {
            this._tmpVecB.normalize();
            coil.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this._tmpVecB);
          } else {
            coil.rotation.set(Math.PI / 2, 0, 0);
          }
        }

        // Mount expressive eyes on the leading/topmost coil!
        const topCoil = ev.coils[n - 1];
        ev.eyeGroup.position.copy(topCoil.position);
        ev.eyeGroup.position.y += 0.14;
        ev.eyeGroup.rotation.y = Math.atan2(p2x - p0x, p2z - p0z);

        // Projected landing shadow on terrain below center
        const surf = sampleSurface(course, en.x, en.z, time);
        ev.shadow.visible = Boolean(surf);
        if (surf) {
          ev.shadow.position.set(en.x, surf.h + 0.04, en.z);
          const hAbove = Math.max(0, en.y - surf.h);
          ev.shadow.scale.setScalar(Math.max(0.45, 1.0 - hAbove * 0.28));
        }
      } else if (ev.type === 'slug') {
        const yaw = Math.atan2(en.vx, en.vz);
        ev.group.position.set(en.x, en.y, en.z);
        ev.group.rotation.y = yaw;

        // Traveling inchworm vertical & lateral undulation across all 7 glossy segments!
        for (let i = 0; i < ev.segments.length; i++) {
          const seg = ev.segments[i];
          const wave = en.walkPhase - i * 0.72;
          const arch = Math.max(0, Math.sin(wave)) * 0.14;
          const wiggleX = Math.sin(wave * 0.7) * 0.055;
          seg.mesh.position.set(wiggleX, seg.baseR * 0.78 + arch, -i * 0.17 + 0.34);
        }
        ev.shadow.position.set(en.x, en.y + 0.035, en.z);
        ev.shadow.rotation.z = -yaw;
      } else if (ev.type === 'hammer') {
        ev.group.position.set(en.x, en.y, en.z);
        ev.shadow.position.set(en.x, en.y + 0.04, en.z);

        // Stretch chrome hydraulic piston shaft seamlessly from anchor to bumper head!
        const dx = en.x - ev.anchorX;
        const dy = (en.y + 0.40) - ev.anchorY;
        const dz = en.z - ev.anchorZ;
        const len = Math.max(0.12, Math.hypot(dx, dy, dz));
        ev.rod.position.set((en.x + ev.anchorX) * 0.5, (en.y + 0.40 + ev.anchorY) * 0.5, (en.z + ev.anchorZ) * 0.5);
        ev.rod.scale.set(1, len, 1);
      }
    }

    // 8. Update 3D Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particleGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 9;
      p.mesh.rotation.y += dt * 7;
      p.mat.opacity = Math.max(0, p.life / p.maxLife);
    }

    // 9. Smooth Isometric Camera Follow with velocity lookahead & shake
    const lead = marbles[0];
    if (lead) {
      const lookX = lead.state === 'active' ? Math.max(-1.6, Math.min(1.6, lead.vx * 0.24)) : 0;
      const lookZ = lead.state === 'active' ? Math.max(-1.6, Math.min(1.6, lead.vz * 0.24)) : 0;
      const ty = lead.state === 'respawning' ? this.camTarget.y : Math.max(course.minH - 1.5, lead.y);
      const lerpAmt = Math.min(1, dt * 5.2);
      this.camTarget.x = THREE.MathUtils.lerp(this.camTarget.x, lead.x + lookX, lerpAmt);
      this.camTarget.y = THREE.MathUtils.lerp(this.camTarget.y, ty, lerpAmt);
      this.camTarget.z = THREE.MathUtils.lerp(this.camTarget.z, lead.z + lookZ, lerpAmt);
    }

    let sx = 0, sy = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const mag = this.shakeIntensity * (this.shakeTimer / 0.28);
      sx = (Math.random() - 0.5) * mag;
      sy = (Math.random() - 0.5) * mag;
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    const camDist = 28;
    this.camera.position.set(
      this.camTarget.x + camDist + sx,
      this.camTarget.y + camDist * 1.12 + sy,
      this.camTarget.z + camDist
    );
    this.camera.lookAt(this.camTarget.x + sx * 0.5, this.camTarget.y + sy * 0.5, this.camTarget.z);

    this.renderer.render(this.scene, this.camera);
  }
}
