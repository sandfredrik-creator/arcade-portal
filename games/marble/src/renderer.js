// MARBLE MADNESS — Three.js True Isometric 3D Escher Renderer

import * as THREE from '../../../shared/vendor/three.module.min.js';
import { MARBLE_RADIUS, TILE_TYPES } from './constants.js';
import { getTileCornersAtTime, getVanishState } from './courses.js';
import { sampleSurface } from './physics.js';

const {
  NORMAL, START, GOAL, ICE, ACID, WAVE,
  CATAPULT, VACUUM, VANISH,
  ARROW_X, ARROW_Z, ARROW_NX, ARROW_NZ, BUMPER,
} = TILE_TYPES;

const CAMERA_MODES = [
  { name: 'CLASSIC', zoom: 1.0 },
  { name: 'CLOSE', zoom: 1.28 },
  { name: 'WIDE', zoom: 0.76 },
];

// Procedural glossy marble swirl texture so quaternion rolling is crisp and visible
function createMarbleTexture(baseHex, swirlHex, coreHex) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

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
  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = 0; x <= 256; x += 8) {
    const y = 64 + Math.cos((x / 256) * Math.PI * 2) * 18;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(0, 0, 128, 6);
    ctx.fillRect(0, 0, 6, 128);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 122, 128, 6);
    ctx.fillRect(122, 0, 6, 128);
    // Inner architectural square groove
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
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
    g.addColorStop(0, '#dffaff');
    g.addColorStop(0.5, '#9beeff');
    g.addColorStop(1, '#c5f5ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(18, 98); ctx.lineTo(98, 18);
    ctx.moveTo(48, 114); ctx.lineTo(114, 48);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,210,255,0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
  } else if (kind === 'acid') {
    const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 72);
    g.addColorStop(0, '#b5ff47');
    g.addColorStop(0.6, '#39e629');
    g.addColorStop(1, '#126e1a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(230,255,150,0.65)';
    for (const [bx, by, r] of [[34, 38, 12], [86, 54, 16], [52, 92, 10], [92, 96, 8]]) {
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#d4ff66';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 124, 124);
  } else if (kind === 'wave') {
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, '#5ef0ff');
    g.addColorStop(0.5, '#3b9eff');
    g.addColorStop(1, '#686eff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 120, 120);
  } else if (kind === 'catapult') {
    ctx.fillStyle = '#242938';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffb829';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#ff6a29';
    ctx.beginPath(); ctx.arc(64, 64, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff08a';
    ctx.beginPath(); ctx.arc(64, 64, 16, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'vacuum') {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
    g.addColorStop(0, '#04050c');
    g.addColorStop(0.45, '#2b105c');
    g.addColorStop(0.85, '#6b32d9');
    g.addColorStop(1, '#a985ff');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  } else if (kind === 'vanish') {
    ctx.fillStyle = '#6cf7e6';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.strokeStyle = 'rgba(0,40,60,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(16, 16); ctx.lineTo(112, 112);
    ctx.moveTo(112, 16); ctx.lineTo(16, 112);
    ctx.stroke();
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
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < 128; y += 32) {
      ctx.fillRect(0, y, 128, 3);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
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
  g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  g.addColorStop(0.65, 'rgba(0, 0, 0, 0.34)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

// Helper to append a quad (2 triangles) into position/normal/uv/color arrays
function pushQuad(pos, norm, uv, col, a, b, c, d, color) {
  // Triangle 1: a, c, b (CCW looking from outside) — we compute exact face normal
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
  // a=(x,z), b=(x+1,z), c=(x,z+1), d=(x+1,z+1)
  // Upper-right: a -> d -> b (normal +Y!)
  // Lower-left:  a -> c -> d (normal +Y!)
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

export class MarbleRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071a2b);

    // True Isometric Orthographic Camera
    this.cameraModeIdx = 0;
    this.frustumSize = 14.5;
    this.camera = new THREE.OrthographicCamera(-10, 10, 7, -7, -60, 140);
    this.camTarget = new THREE.Vector3(5, 12, 5);
    this.shakeTimer = 0;
    this.shakeIntensity = 0;

    // Lights
    this.ambientLight = new THREE.AmbientLight(0x9ce8f0, 0.95);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x162440, 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff8e8, 1.35);
    this.sunLight.position.set(14, 28, 6);
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x5ec8ff, 0.55);
    this.rimLight.position.set(-16, 12, -14);
    this.scene.add(this.rimLight);

    // Course root group (rebuilt on each course load)
    this.courseGroup = new THREE.Group();
    this.scene.add(this.courseGroup);

    // Dynamic groups
    this.entityGroup = new THREE.Group();
    this.scene.add(this.entityGroup);

    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);

    // Shared textures
    this.shadowTex = createShadowTexture();
    this.p1Tex = createMarbleTexture('#1976ff', '#8be3ff', '#093496');
    this.rivalTex = createMarbleTexture('#ff2e4c', '#ffd066', '#8a0c20');
    this.steelieTex = createMarbleTexture('#2a3140', '#8fa4c4', '#0e121a');

    this.courseTextures = [];
    this.waveEntries = [];
    this.vanishEntries = [];
    this.vacuumMeshes = [];
    this.goalBeacons = [];
    this.bumperMeshes = [];
    this.marbleViews = new Map();
    this.enemyViews = new Map();
    this.particles = [];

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

  resize() {
    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    const zoom = CAMERA_MODES[this.cameraModeIdx].zoom;
    // Adapt frustum slightly on narrow portrait phones so the course remains generously readable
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
    this.vacuumMeshes = [];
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

    // Bucket static top tiles by texture kind for ultra-fast batched draw calls!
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

    for (let z = 0; z < course.depth; z++) {
      for (let x = 0; x < course.width; x++) {
        const tile = getTile(x, z);
        if (!tile) continue;

        if (tile.type === VANISH) {
          // Individual mesh so each vanishing tile can blink & phase independently
          const geo = new THREE.BoxGeometry(0.98, 0.28, 0.98);
          const mat = new THREE.MeshStandardMaterial({
            map: texMap.vanish,
            transparent: true,
            opacity: 1,
            roughness: 0.25,
            metalness: 0.2,
            emissive: new THREE.Color(0x124a52),
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(x + 0.5, tile.h00 - 0.14, z + 0.5);
          this.courseGroup.add(mesh);
          this.vanishEntries.push({ tile, mesh, mat });
          continue;
        }

        if (tile.type === WAVE) {
          // Individual dynamic mesh updated smoothly every frame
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
        }

        // Escher Architectural Side Skirts on exposed edges (huge visual depth!)
        const minC = Math.min(tile.h00, tile.h10, tile.h01, tile.h11);
        const botY = minC - wallDepth;

        // +Z face (front-left facing camera — sunlit wallLeft)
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
        // +X face (front-right facing camera — shadowed wallRight)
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
        // -Z & -X back skirts for clean edges on step-ups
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
        roughness: isIce ? 0.12 : (isAcid ? 0.25 : 0.42),
        metalness: isIce ? 0.42 : 0.12,
        emissive: isAcid ? new THREE.Color(0x1f6b12) : (isGoal ? new THREE.Color(0x3a2e08) : new THREE.Color(0x000000)),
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

    // Add glowing Goal beacons at the 4 corners of the Goal pad!
    const gr = course.goalRect;
    const gSurf = sampleSurface(course, (gr.x0 + gr.x1) * 0.5, (gr.z0 + gr.z1) * 0.5, 0);
    const goalY = gSurf ? gSurf.h : course.minH;
    const corners = [[gr.x0, gr.z0], [gr.x1, gr.z0], [gr.x0, gr.z1], [gr.x1, gr.z1]];
    for (const [cx, cz] of corners) {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.14, 1.35, 10),
        new THREE.MeshStandardMaterial({ color: 0xffe229, emissive: 0x7a5600, roughness: 0.25, metalness: 0.6 })
      );
      pillar.position.set(cx, goalY + 0.68, cz);
      this.courseGroup.add(pillar);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff59d })
      );
      orb.position.set(cx, goalY + 1.48, cz);
      this.courseGroup.add(orb);
      this.goalBeacons.push(orb);
    }

    // Goal vertical translucent light beam
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry((gr.x1 - gr.x0) * 0.42, (gr.x1 - gr.x0) * 0.48, 4.5, 20, 1, true),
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

    // Add swirling Vacuum vortex rings
    for (const vac of course.vacuums) {
      const vSurf = sampleSurface(course, vac.x, vac.z, 0);
      const vy = vSurf ? vSurf.h + 0.06 : course.minH;
      const group = new THREE.Group();
      group.position.set(vac.x, vy, vac.z);
      for (let r = 0; r < 3; r++) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.35 + r * 0.65, 0.48 + r * 0.65, 28),
          new THREE.MeshBasicMaterial({
            color: r === 0 ? 0xff6bff : 0x7c5cff,
            transparent: true,
            opacity: 0.68 - r * 0.16,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = r * 0.04;
        group.add(ring);
      }
      // Tall translucent funnel tube
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.25, 2.2, 18, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x9b6bff,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      tube.position.y = 1.1;
      group.add(tube);
      this.courseGroup.add(group);
      this.vacuumMeshes.push(group);
    }

    // Add 3D Pinball Bumpers
    for (const bmp of course.bumpers) {
      const bSurf = sampleSurface(course, bmp.x, bmp.z, 0);
      const by = bSurf ? bSurf.h : course.minH;
      const g = new THREE.Group();
      g.position.set(bmp.x, by, bmp.z);
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(bmp.radius * 0.9, bmp.radius, 0.56, 8),
        new THREE.MeshStandardMaterial({ color: 0xff4791, emissive: 0x6b0b38, roughness: 0.25, metalness: 0.5 })
      );
      body.position.y = 0.28;
      g.add(body);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(bmp.radius * 0.72, bmp.radius * 0.9, 0.14, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe229 })
      );
      cap.position.y = 0.62;
      g.add(cap);
      this.courseGroup.add(g);
      this.bumperMeshes.push({ bmp, group: g, flash: 0 });
    }

    // Snap camera immediately to Start
    const sSurf = sampleSurface(course, course.startPos.x, course.startPos.z, 0);
    this.camTarget.set(course.startPos.x, sSurf ? sSurf.h : course.maxH, course.startPos.z);
  }

  _ensureMarbleView(marble) {
    if (this.marbleViews.has(marble.id)) return this.marbleViews.get(marble.id);

    const group = new THREE.Group();
    const tex = marble.id === 'p1' ? this.p1Tex : (marble.id === 'rival' ? this.rivalTex : this.steelieTex);
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(MARBLE_RADIUS, 32, 24),
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: marble.id === 'steelie' ? 0.24 : 0.12,
        metalness: marble.id === 'steelie' ? 0.72 : 0.28,
        emissive: marble.id === 'p1' ? new THREE.Color(0x062052) : (marble.id === 'rival' ? new THREE.Color(0x4a0612) : new THREE.Color(0x080c14)),
      })
    );
    group.add(sphere);

    // Subtle crisp bright specular glint dot (stays camera-facing on top-left like 1984 glossy marble sprite!)
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(MARBLE_RADIUS * 0.22, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 })
    );
    glint.position.set(MARBLE_RADIUS * 0.35, MARBLE_RADIUS * 0.56, MARBLE_RADIUS * 0.35);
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

    // Projected contact shadow (independent mesh in entityGroup)
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(MARBLE_RADIUS * 2.4, MARBLE_RADIUS * 2.4),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.75, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;

    this.entityGroup.add(group);
    this.entityGroup.add(shadow);
    const view = { group, sphere, dizzyGroup, shadow };
    this.marbleViews.set(marble.id, view);
    return view;
  }

  _ensureEnemyView(en) {
    if (this.enemyViews.has(en.id)) return this.enemyViews.get(en.id);
    const g = new THREE.Group();

    if (en.type === 'steelie') {
      const view = this._ensureMarbleView({ id: en.id });
      view.sphere.material.map = this.steelieTex;
      view.sphere.material.roughness = 0.22;
      view.sphere.material.metalness = 0.78;
      view.sphere.material.emissive.setHex(0x121622);
      this.enemyViews.set(en.id, { type: 'steelie', marbleView: view });
      return this.enemyViews.get(en.id);
    }

    if (en.type === 'muncher') {
      const matBody = new THREE.MeshStandardMaterial({ color: 0x26d96a, emissive: 0x0a4a1e, roughness: 0.3, metalness: 0.2 });
      const jawMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.2 });
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.76), matBody);
      lower.position.y = 0.18;
      g.add(lower);

      const upperGroup = new THREE.Group();
      upperGroup.position.set(0, 0.34, -0.35);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 0.76), matBody);
      upper.position.set(0, 0.18, 0.35);
      upperGroup.add(upper);

      // Zigzag white chomping teeth
      for (let i = -1; i <= 1; i++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 4), jawMat);
        tooth.rotation.x = Math.PI;
        tooth.position.set(i * 0.22, -0.04, 0.68);
        upperGroup.add(tooth);
      }
      // Glowing arcade eyes
      for (const ex of [-0.18, 0.18]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe229 }));
        eye.position.set(ex, 0.38, 0.56);
        upperGroup.add(eye);
      }
      g.add(upperGroup);
      this.entityGroup.add(g);
      const entry = { type: 'muncher', group: g, upperGroup };
      this.enemyViews.set(en.id, entry);
      return entry;
    }

    if (en.type === 'slinky') {
      const coils = [];
      const coilMat = new THREE.MeshStandardMaterial({ color: 0xff62d8, emissive: 0x5c0f4d, roughness: 0.2, metalness: 0.65 });
      for (let i = 0; i < 7; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 20), coilMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.08 + i * 0.1;
        g.add(ring);
        coils.push(ring);
      }
      this.entityGroup.add(g);
      const entry = { type: 'slinky', group: g, coils };
      this.enemyViews.set(en.id, entry);
      return entry;
    }

    if (en.type === 'hammer') {
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.72, 16),
        new THREE.MeshStandardMaterial({ color: 0xdbe6f5, emissive: 0x1e2b40, roughness: 0.24, metalness: 0.78 })
      );
      head.position.y = 0.42;
      g.add(head);
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.44, 0.44, 0.16, 16),
        new THREE.MeshBasicMaterial({ color: 0xff4455 })
      );
      band.position.y = 0.42;
      g.add(band);
      this.entityGroup.add(g);
      const entry = { type: 'hammer', group: g };
      this.enemyViews.set(en.id, entry);
      return entry;
    }

    return null;
  }

  spawnParticles(kind, x, y, z) {
    const count = kind === 'shatter' ? 22 : (kind === 'goal' ? 32 : (kind === 'acid' ? 18 : 12));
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
      // Tri 1: a(x,z), d(x+1,z+1), b(x+1,z)
      arr[0] = x;     arr[1] = c.h00; arr[2] = z;
      arr[3] = x + 1; arr[4] = c.h11; arr[5] = z + 1;
      arr[6] = x + 1; arr[7] = c.h10; arr[8] = z;
      // Tri 2: a(x,z), c(x,z+1), d(x+1,z+1)
      arr[9] = x;      arr[10] = c.h00; arr[11] = z;
      arr[12] = x;     arr[13] = c.h01; arr[14] = z + 1;
      arr[15] = x + 1; arr[16] = c.h11; arr[17] = z + 1;
      we.geo.attributes.position.needsUpdate = true;
      we.geo.computeVertexNormals();
    }

    // 2. Update Vanishing Bridge tiles
    for (const ve of this.vanishEntries) {
      const vs = getVanishState(ve.tile, time);
      ve.mat.opacity = vs.opacity;
      ve.mat.emissive.setHex(vs.warning ? 0x995200 : (vs.solid ? 0x124a52 : 0x051520));
      ve.mesh.scale.y = vs.solid ? 1.0 : 0.22;
    }

    // 3. Animate Goal Beacons, Vacuums & Bumpers
    for (let i = 0; i < this.goalBeacons.length; i++) {
      this.goalBeacons[i].scale.setScalar(0.88 + Math.sin(time * 5.5 + i) * 0.22);
    }
    for (const vg of this.vacuumMeshes) {
      vg.rotation.y = -time * 3.8;
    }
    for (const b of this.bumperMeshes) {
      if (b.flash > 0) {
        b.flash = Math.max(0, b.flash - dt);
        const s = 1 + b.flash * 1.4;
        b.group.scale.set(s, 1 + b.flash * 0.6, s);
      } else {
        b.group.scale.set(1, 1, 1);
      }
    }

    // 4. Update Marbles (P1 & Rival)
    for (const m of marbles) {
      const view = this._ensureMarbleView(m);
      const visible = m.state !== 'respawning';
      view.group.visible = visible;
      if (visible) {
        view.group.position.set(m.x, m.y, m.z);
        view.sphere.quaternion.set(m.rollQuat[0], m.rollQuat[1], m.rollQuat[2], m.rollQuat[3]);
        // Brief invulnerability shimmer on respawn
        view.sphere.material.opacity = m.invulnTimer > 0 ? (Math.sin(time * 28) > 0 ? 1 : 0.45) : 1;
        view.sphere.material.transparent = m.invulnTimer > 0;
        view.dizzyGroup.visible = m.dizzyTimer > 0;
        if (m.dizzyTimer > 0) view.dizzyGroup.rotation.y = time * 8.5;

        // Projected contact shadow
        const surf = sampleSurface(course, m.x, m.z, time);
        if (surf && m.y >= surf.h - 0.1) {
          const hAbove = Math.max(0, m.y - MARBLE_RADIUS - surf.h);
          view.shadow.visible = true;
          view.shadow.position.set(m.x, surf.h + 0.03, m.z);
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

    // 5. Update Enemies
    for (const en of enemies) {
      const ev = this._ensureEnemyView(en);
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
          if (surf) mv.shadow.position.set(m.x, surf.h + 0.03, m.z);
        } else {
          mv.shadow.visible = false;
        }
      } else if (ev.type === 'muncher') {
        ev.group.position.set(en.x, en.y, en.z);
        ev.group.rotation.y = Math.atan2(en.vx, en.vz);
        ev.upperGroup.rotation.x = -Math.abs(Math.sin(en.chompPhase)) * 0.65;
      } else if (ev.type === 'slinky') {
        ev.group.position.set(en.x, en.y, en.z);
        const stretch = 0.65 + Math.abs(Math.sin(en.hopPhase * Math.PI)) * 0.85;
        for (let i = 0; i < ev.coils.length; i++) {
          ev.coils[i].position.y = 0.06 + i * 0.095 * stretch;
        }
      } else if (ev.type === 'hammer') {
        ev.group.position.set(en.x, en.y, en.z);
      }
    }

    // 6. Update 3D Particles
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

    // 7. Smooth Isometric Camera Follow with subtle velocity lookahead & shake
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
