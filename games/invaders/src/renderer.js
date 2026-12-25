// SPACE INVADERS 3D — Hyper-Polished Three.js Player-Tilted Isometric Renderer (Matching Arkanoid's Angle)

import * as THREE from '../../../shared/vendor/three.module.min.js';
import {
  ARENA_D,
  ARENA_W,
  INVADER_TYPES,
  INVASION_LINE_Z,
  PLAYER_Z,
  SHIELD_BLUEPRINT,
  SHIELD_VOXEL_D,
  SHIELD_VOXEL_H,
  SHIELD_VOXEL_W,
  SHIELD_Z,
  UFO_Z,
} from './constants.js';

// Build a single merged 3D voxel BufferGeometry from a 1978 pixel-art bitmap frame
function buildVoxelSpriteGeometry(frameRows, vSize, depth = 0.24) {
  const rows = frameRows.length;
  const cols = frameRows[0].length;
  const halfW = (cols * vSize) * 0.5;
  const halfH = (rows * vSize) * 0.5;

  const positions = [];
  const normals = [];
  const box = new THREE.BoxGeometry(vSize * 0.94, vSize * 0.94, depth);
  const bPos = box.attributes.position.array;
  const bNorm = box.attributes.normal.array;
  const bIdx = box.index.array;

  for (let r = 0; r < rows; r++) {
    const rowStr = frameRows[r];
    for (let c = 0; c < cols; c++) {
      if (rowStr[c] !== '#') continue;
      const cx = c * vSize - halfW + vSize * 0.5;
      const cy = (rows - 1 - r) * vSize - halfH + vSize * 0.5;

      for (let i = 0; i < bIdx.length; i++) {
        const vi = bIdx[i] * 3;
        positions.push(bPos[vi] + cx, bPos[vi + 1] + cy, bPos[vi + 2]);
        normals.push(bNorm[vi], bNorm[vi + 1], bNorm[vi + 2]);
      }
    }
  }
  box.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

// High-detail procedural glowing space battle deck texture
function createDeckTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#070b1f');
  g.addColorStop(0.55, '#0a122e');
  g.addColorStop(1, '#071426');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Recessed armored deck panels
  const step = 64;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      ctx.fillStyle = ((x / step + y / step) % 2 === 0) ? 'rgba(32, 62, 130, 0.16)' : 'rgba(18, 34, 82, 0.14)';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  // Crisp glowing arcade tactical grid
  ctx.strokeStyle = 'rgba(62, 200, 255, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }

  // Subtle circuit node pips
  ctx.fillStyle = 'rgba(120, 240, 255, 0.48)';
  for (let y = 0; y <= 512; y += step) {
    for (let x = 0; x <= 512; x += step) {
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  return tex;
}

export class InvadersRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030612);
    this.scene.fog = new THREE.FogExp2(0x030612, 0.014);

    // Match Arkanoid's EXACT player-tilted isometric camera angle!
    // pitch = 0.62 rad (~35.5 deg tilt from vertical), TILT yaw = 0.0, ISO yaw = -0.24 rad (~13.7 deg)
    this.viewMode = 'tilt'; // 'tilt' | 'iso'
    this.pitch = 0.62;
    this.yaw = 0.0;
    this.targetYaw = 0.0;
    this.camDist = 23.2;
    this.centerX = ARENA_W * 0.5;
    this.centerZ = ARENA_D * 0.52;

    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 160);
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35);

    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.time = 0;

    // Rich Arcade Cabinet Lighting
    this.scene.add(new THREE.AmbientLight(0x6d8ee0, 0.85));
    this.scene.add(new THREE.HemisphereLight(0xb5dcff, 0x0b1024, 0.72));

    const keyLight = new THREE.DirectionalLight(0xeef6ff, 1.45);
    keyLight.position.set(8, 22, 16);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xff46b8, 0.65);
    rimLight.position.set(-14, 10, -8);
    this.scene.add(rimLight);

    // Dynamic traveling laser point light & UFO glow light!
    this.laserLight = new THREE.PointLight(0x4ef6ff, 0, 7.5);
    this.scene.add(this.laserLight);

    this.ufoLight = new THREE.PointLight(0xff2e54, 0, 8.5);
    this.scene.add(this.ufoLight);

    this.muzzleLight = new THREE.PointLight(0x5effb8, 0, 5.5);
    this.scene.add(this.muzzleLight);

    // Pre-build cached 3D voxel invader geometries (3 species x 2 animation frames!)
    this.invaderGeos = {};
    this.invaderMats = {};
    for (const [kind, spec] of Object.entries(INVADER_TYPES)) {
      this.invaderGeos[kind] = [
        buildVoxelSpriteGeometry(spec.frames[0], spec.voxelSize, 0.26),
        buildVoxelSpriteGeometry(spec.frames[1], spec.voxelSize, 0.26),
      ];
      this.invaderMats[kind] = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.emissive,
        emissiveIntensity: 0.75,
        roughness: 0.22,
        metalness: 0.45,
      });
    }

    this._buildEnvironment();
    this._buildPlayerCannon();
    this._buildUfo();
    this._buildShieldInstancedMesh();

    this.invaderGroup = new THREE.Group();
    this.scene.add(this.invaderGroup);
    this.invaderMeshes = new Map();

    this.bulletGroup = new THREE.Group();
    this.scene.add(this.bulletGroup);
    this.bulletMeshes = new Map();

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);
    this.particles = [];
    this.shockwaves = [];

    this._dummy = new THREE.Object3D();
    this._rayHit = new THREE.Vector3();

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
  }

  toggleViewMode() {
    this.viewMode = this.viewMode === 'tilt' ? 'iso' : 'tilt';
    this.targetYaw = this.viewMode === 'iso' ? -0.24 : 0.0;
    return this.viewMode;
  }

  triggerShake(intensity = 0.24, duration = 0.26) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  resize() {
    const w = this.canvas.parentElement?.clientWidth || window.innerWidth;
    const h = this.canvas.parentElement?.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    // Dynamically fit full 13.6 x 16.4 tilted battle deck across ultrawide, 16:9, iPad 4:3, and portrait phones!
    const fitBoost = aspect < 1.15 ? 1.15 / Math.max(aspect, 0.56) : 1.0;
    this.camDist = 23.2 * Math.min(1.85, fitBoost);
    this.camera.updateProjectionMatrix();
  }

  // Exact raycast projection from screen mouse/touch onto the player cannon rail (Y = 0.35)
  screenToArenaX(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    if (this.raycaster.ray.intersectPlane(this.groundPlane, this._rayHit)) {
      return this._rayHit.x;
    }
    return ARENA_W * 0.5;
  }

  // Project a 3D world point to screen CSS pixels for crisp floating arcade score popups!
  worldToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * rect.width,
      y: (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  _buildEnvironment() {
    // 1. Deep-Space Multi-Layer 3D Starfield
    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    const palette = [new THREE.Color(0xffffff), new THREE.Color(0x9be8ff), new THREE.Color(0xffb5f0), new THREE.Color(0xffe68a)];
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 68 + this.centerX;
      starPos[i * 3 + 1] = -14 + Math.random() * 24;
      starPos[i * 3 + 2] = -26 + Math.random() * 62;
      const col = palette[i % palette.length];
      starCols[i * 3] = col.r;
      starCols[i * 3 + 1] = col.g;
      starCols[i * 3 + 2] = col.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
    }));
    this.scene.add(this.stars);

    // Distant glowing horizon planet arc under far deck edge
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(14, 32, 24),
      new THREE.MeshStandardMaterial({
        color: 0x16245c,
        emissive: 0x1b1048,
        roughness: 0.75,
        metalness: 0.15,
      })
    );
    planet.position.set(this.centerX, -15.5, -6.5);
    this.scene.add(planet);

    // 2. Sculpted Tilted Orbital Battle Deck (matching Arkanoid's iconic framed 3D stage!)
    const deckTex = createDeckTexture();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_W + 0.4, 0.36, ARENA_D + 0.6),
      new THREE.MeshStandardMaterial({
        map: deckTex,
        roughness: 0.32,
        metalness: 0.52,
      })
    );
    deck.position.set(ARENA_W * 0.5, -0.18, ARENA_D * 0.5);
    this.scene.add(deck);

    // Sleek Brushed-Chrome Tubular Side Rails + Top Rail (Arkanoid signature look!)
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xd4e4f7,
      emissive: 0x112036,
      roughness: 0.18,
      metalness: 0.88,
    });
    const neonRailMat = new THREE.MeshBasicMaterial({ color: 0x3ee8ff });

    const leftRail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, ARENA_D + 0.6, 16), chromeMat);
    leftRail.rotation.x = Math.PI / 2;
    leftRail.position.set(-0.22, 0.18, ARENA_D * 0.5);
    this.scene.add(leftRail);

    const rightRail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, ARENA_D + 0.6, 16), chromeMat);
    rightRail.rotation.x = Math.PI / 2;
    rightRail.position.set(ARENA_W + 0.22, 0.18, ARENA_D * 0.5);
    this.scene.add(rightRail);

    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, ARENA_W + 0.8, 16), chromeMat);
    topRail.rotation.z = Math.PI / 2;
    topRail.position.set(ARENA_W * 0.5, 0.18, -0.25);
    this.scene.add(topRail);

    // Glowing inner neon trim strips along left & right rails
    for (const rx of [-0.04, ARENA_W + 0.04]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, ARENA_D), neonRailMat);
      strip.position.set(rx, 0.04, ARENA_D * 0.5);
      this.scene.add(strip);
    }

    // Armored corner caps with pulsing beacons
    this.railBeacons = [];
    for (const [cx, cz] of [[-0.22, -0.25], [ARENA_W + 0.22, -0.25], [-0.22, ARENA_D + 0.25], [ARENA_W + 0.22, ARENA_D + 0.25]]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 0.52), chromeMat);
      cap.position.set(cx, 0.18, cz);
      this.scene.add(cap);
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.08, 0.24),
        new THREE.MeshBasicMaterial({ color: cz < 2 ? 0xff46b8 : 0x4bff72 })
      );
      led.position.set(cx, 0.42, cz);
      this.scene.add(led);
      this.railBeacons.push(led);
    }

    // Glowing Defense Threshold Line (pulses crimson if invaders get close!)
    this.defenseLineMat = new THREE.MeshBasicMaterial({
      color: 0x3bff88,
      transparent: true,
      opacity: 0.65,
    });
    const defLine = new THREE.Mesh(new THREE.BoxGeometry(ARENA_W - 0.1, 0.03, 0.08), this.defenseLineMat);
    defLine.position.set(ARENA_W * 0.5, 0.02, INVASION_LINE_Z);
    this.scene.add(defLine);
  }

  _buildPlayerCannon() {
    const g = new THREE.Group();

    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x2df578,
      emissive: 0x0a5926,
      roughness: 0.22,
      metalness: 0.52,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdbe9ff,
      roughness: 0.18,
      metalness: 0.85,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x4ef6ff,
      emissive: 0x168099,
      roughness: 0.1,
      metalness: 0.25,
    });

    // Twin armored hover-tread sponsons
    for (const sx of [-0.46, 0.46]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.72), chromeMat);
      tread.position.set(sx, 0.14, 0.04);
      g.add(tread);
      const thruster = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.08, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x3ee8ff })
      );
      thruster.position.set(sx, 0.14, 0.41);
      g.add(thruster);
    }

    // Sloped main hull chassis
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, 0.64), armorMat);
    hull.position.set(0, 0.20, 0.02);
    g.add(hull);

    // Sculpted turret bridge + glowing cyan canopy
    const turret = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.42), armorMat);
    turret.position.set(0, 0.40, 0.02);
    g.add(turret);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), canopyMat);
    canopy.position.set(0, 0.52, 0.06);
    g.add(canopy);

    // Recoiling central plasma railgun barrel!
    const barrelGroup = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.56, 12), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.42, -0.36);
    barrelGroup.add(barrel);

    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.08, 12),
      new THREE.MeshBasicMaterial({ color: 0x7affff })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.42, -0.64);
    barrelGroup.add(tip);
    g.add(barrelGroup);

    // Volumetric muzzle flash sphere
    const muzzle = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 10),
      new THREE.MeshBasicMaterial({
        color: 0xa8ffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    muzzle.position.set(0, 0.42, -0.74);
    g.add(muzzle);

    // Respawn energy barrier dome
    const barrier = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 18, 12),
      new THREE.MeshBasicMaterial({
        color: 0x4ef6ff,
        transparent: true,
        opacity: 0,
        wireframe: true,
      })
    );
    barrier.position.y = 0.34;
    g.add(barrier);

    this.scene.add(g);
    this.playerGroup = g;
    this.playerBarrel = barrelGroup;
    this.playerMuzzle = muzzle;
    this.playerBarrier = barrier;
  }

  _buildUfo() {
    const g = new THREE.Group();
    g.visible = false;

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xff264c,
      emissive: 0x7a0820,
      roughness: 0.2,
      metalness: 0.72,
    });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.76, 0.20, 20), hullMat);
    saucer.position.y = 0.56;
    g.add(saucer);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.36, 0.14, 20), hullMat);
    lower.position.y = 0.40;
    g.add(lower);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({
        color: 0xffd275,
        emissive: 0x804200,
        roughness: 0.1,
        metalness: 0.25,
      })
    );
    dome.position.y = 0.64;
    g.add(dome);

    // Spinning ring of 8 golden saucer lights!
    const lightsRing = new THREE.Group();
    lightsRing.position.y = 0.50;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 8, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffe84d : 0xffffff })
      );
      bulb.position.set(Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72);
      lightsRing.add(bulb);
    }
    g.add(lightsRing);

    // Subtle tractor light cone under UFO
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 0.85, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff3b5c,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cone.position.y = 0.12;
    g.add(cone);

    this.scene.add(g);
    this.ufoGroup = g;
    this.ufoLightsRing = lightsRing;
  }

  _buildShieldInstancedMesh() {
    // 4 shields x 16 x 11 = 704 max voxels in ONE ultra-fast InstancedMesh draw call!
    const maxCount = 4 * SHIELD_BLUEPRINT.length * SHIELD_BLUEPRINT[0].length;
    const geo = new THREE.BoxGeometry(SHIELD_VOXEL_W * 0.96, SHIELD_VOXEL_H, SHIELD_VOXEL_D * 0.96);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2eff88,
      emissive: 0x0b6630,
      emissiveIntensity: 0.65,
      roughness: 0.26,
      metalness: 0.35,
    });
    this.shieldMesh = new THREE.InstancedMesh(geo, mat, maxCount);
    this.shieldMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.shieldMesh);
  }

  syncShields(shields) {
    let idx = 0;
    for (const sh of shields) {
      const rows = sh.rows;
      const cols = sh.cols;
      const halfW = (cols * SHIELD_VOXEL_W) * 0.5;
      const halfD = (rows * SHIELD_VOXEL_D) * 0.5;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!sh.cells[r * cols + c]) continue;
          const vx = sh.x + c * SHIELD_VOXEL_W - halfW + SHIELD_VOXEL_W * 0.5;
          const vz = sh.z + r * SHIELD_VOXEL_D - halfD + SHIELD_VOXEL_D * 0.5;
          this._dummy.position.set(vx, SHIELD_VOXEL_H * 0.5, vz);
          this._dummy.rotation.set(0, 0, 0);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          this.shieldMesh.setMatrixAt(idx++, this._dummy.matrix);
        }
      }
    }
    this.shieldMesh.count = idx;
    this.shieldMesh.instanceMatrix.needsUpdate = true;
  }

  syncInvaders(invaders, animFrame, stepBounce) {
    const aliveIds = new Set();
    for (const inv of invaders) {
      if (!inv.alive) continue;
      aliveIds.add(inv.id);

      let entry = this.invaderMeshes.get(inv.id);
      if (!entry) {
        const mesh = new THREE.Mesh(this.invaderGeos[inv.kind][0], this.invaderMats[inv.kind]);
        // Stand slightly tilted back toward camera so 3D silhouette is razor-crisp in TILT & ISO views!
        mesh.rotation.x = -0.42;
        this.invaderGroup.add(mesh);
        entry = { mesh, kind: inv.kind, frame: 0 };
        this.invaderMeshes.set(inv.id, entry);
      }

      if (entry.frame !== animFrame) {
        entry.mesh.geometry = this.invaderGeos[inv.kind][animFrame];
        entry.frame = animFrame;
      }

      const hover = Math.sin(this.time * 4.2 + inv.col * 0.55 + inv.row * 0.9) * 0.045;
      entry.mesh.position.set(inv.x, 0.44 + hover + stepBounce * 0.09, inv.z);
      entry.mesh.rotation.z = Math.sin(this.time * 3.2 + inv.col * 0.6) * 0.06;
    }

    // Remove dead invader meshes
    for (const [id, entry] of this.invaderMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.invaderGroup.remove(entry.mesh);
        this.invaderMeshes.delete(id);
      }
    }
  }

  syncBullets(playerBullet, alienBullets) {
    const activeIds = new Set();

    // Player Hyper-Laser Bolt
    if (playerBullet) {
      activeIds.add('p_bolt');
      let m = this.bulletMeshes.get('p_bolt');
      if (!m) {
        const grp = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 0.72, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        core.rotation.x = Math.PI / 2;
        grp.add(core);
        const halo = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.11, 0.84, 8),
          new THREE.MeshBasicMaterial({
            color: 0x3ee8ff,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        halo.rotation.x = Math.PI / 2;
        grp.add(halo);
        this.bulletGroup.add(grp);
        m = grp;
        this.bulletMeshes.set('p_bolt', m);
      }
      m.position.set(playerBullet.x, 0.42, playerBullet.z);
      this.laserLight.position.set(playerBullet.x, 0.95, playerBullet.z);
      this.laserLight.intensity = 3.2;
    } else {
      this.laserLight.intensity = 0;
    }

    // Distinct 3D Alien Projectile Types (Rolling / Plunger / Squiggly!)
    for (const ab of alienBullets) {
      activeIds.add(ab.id);
      let m = this.bulletMeshes.get(ab.id);
      if (!m) {
        const grp = new THREE.Group();
        if (ab.kind === 'rolling') {
          // Corkscrew neon-amber rolling shot
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.56), new THREE.MeshBasicMaterial({ color: 0xffc83b }));
          grp.add(bar);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 12), new THREE.MeshBasicMaterial({ color: 0xff6a29 }));
          grp.add(ring);
        } else if (ab.kind === 'plunger') {
          // Cross-shaped glowing magenta plasma shot
          const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.58), new THREE.MeshBasicMaterial({ color: 0xff52c8 }));
          const cross = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
          cross.position.z = 0.18;
          grp.add(shaft, cross);
        } else {
          // Jagged electric-white squiggly lightning bolt
          const mat = new THREE.MeshBasicMaterial({ color: 0xe6ffff });
          for (let s = 0; s < 3; s++) {
            const seg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.24), mat);
            seg.position.set((s % 2 === 0 ? -0.06 : 0.06), 0, (s - 1) * 0.18);
            seg.rotation.y = s % 2 === 0 ? 0.45 : -0.45;
            grp.add(seg);
          }
        }
        this.bulletGroup.add(grp);
        m = grp;
        this.bulletMeshes.set(ab.id, m);
      }
      m.position.set(ab.x, 0.42, ab.z);
      m.rotation.z = this.time * (ab.kind === 'squiggly' ? 16 : 9);
    }

    for (const [id, mesh] of this.bulletMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.bulletGroup.remove(mesh);
        mesh.traverse?.((n) => { n.geometry?.dispose?.(); n.material?.dispose?.(); });
        this.bulletMeshes.delete(id);
      }
    }
  }

  spawnExplosion(x, y, z, colorHex, count = 18, scale = 1.0) {
    // 3D Voxel Shard Burst!
    for (let i = 0; i < count; i++) {
      const sz = (0.08 + Math.random() * 0.09) * scale;
      const mat = new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0xffffff : colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), mat);
      mesh.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (2.8 + Math.random() * 5.2) * scale;
      this.fxGroup.add(mesh);
      this.particles.push({
        mesh, mat,
        vx: Math.cos(ang) * spd,
        vy: (2.2 + Math.random() * 4.5) * scale,
        vz: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }

    // Expanding glowing plasma shockwave ring!
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.28, 22), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.15, z);
    this.fxGroup.add(ring);
    this.shockwaves.push({ mesh: ring, mat: ringMat, life: 0.34, maxLife: 0.34, targetScale: 3.4 * scale });
  }

  render(state, dt) {
    this.time += dt;

    // Smooth camera yaw transition between TILT (0.0) and ISO (-0.24) — identical to Arkanoid!
    const yawDiff = this.targetYaw - this.yaw;
    if (Math.abs(yawDiff) > 0.0005) this.yaw += yawDiff * Math.min(1, dt * 10);
    else this.yaw = this.targetYaw;

    // Subtle deep-space star drift
    this.stars.rotation.y = Math.sin(this.time * 0.04) * 0.05;

    // Defense line danger pulse when lowest invader approaches shields
    const danger = state.lowestInvaderZ > SHIELD_Z - 1.6;
    if (danger) {
      this.defenseLineMat.color.setHex(0xff3855);
      this.defenseLineMat.opacity = 0.45 + Math.abs(Math.sin(this.time * 10)) * 0.55;
    } else {
      this.defenseLineMat.color.setHex(0x3bff88);
      this.defenseLineMat.opacity = 0.55;
    }

    // Player Cannon transform, banking tilt, barrel recoil & muzzle flash
    const p = state.player;
    this.playerGroup.visible = p.alive;
    if (p.alive) {
      this.playerGroup.position.set(p.x, 0, PLAYER_Z);
      this.playerGroup.rotation.z = THREE.MathUtils.lerp(this.playerGroup.rotation.z, -p.vx * 0.025, Math.min(1, dt * 14));
      this.playerBarrel.position.z = p.recoil * 0.24;
      const mf = Math.max(0, p.muzzleFlash);
      this.playerMuzzle.material.opacity = mf * 0.92;
      this.playerMuzzle.scale.setScalar(0.6 + mf * 0.9);
      this.muzzleLight.position.set(p.x, 0.65, PLAYER_Z - 0.7);
      this.muzzleLight.intensity = mf * 4.5;

      if (p.invulnTimer > 0) {
        this.playerBarrier.material.opacity = 0.24 + Math.sin(this.time * 24) * 0.16;
        this.playerBarrier.rotation.y = this.time * 3.5;
      } else {
        this.playerBarrier.material.opacity = 0;
      }
    } else {
      this.muzzleLight.intensity = 0;
    }

    // Mystery UFO saucer
    if (state.ufo && state.ufo.active) {
      this.ufoGroup.visible = true;
      this.ufoGroup.position.set(state.ufo.x, 0.08 + Math.sin(this.time * 7) * 0.05, UFO_Z);
      this.ufoLightsRing.rotation.y = this.time * 7.5;
      this.ufoLight.position.set(state.ufo.x, 1.2, UFO_Z);
      this.ufoLight.intensity = 3.8;
    } else {
      this.ufoGroup.visible = false;
      this.ufoLight.intensity = 0;
    }

    // Sync invaders, shields, and bullets
    this.syncInvaders(state.invaders, state.animFrame, state.stepBounce);
    if (state.shieldsDirty) {
      this.syncShields(state.shields);
      state.shieldsDirty = false;
    }
    this.syncBullets(state.playerBullet, state.alienBullets);

    // Update 3D particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.fxGroup.remove(pt.mesh);
        pt.mesh.geometry.dispose();
        pt.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 14.0 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y = Math.max(0.05, pt.mesh.position.y + pt.vy * dt);
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += dt * 11;
      pt.mesh.rotation.y += dt * 8;
      pt.mat.opacity = Math.max(0, pt.life / pt.maxLife);
    }

    // Update shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.fxGroup.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        sw.mat.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(1 + t * sw.targetScale);
      sw.mat.opacity = (1 - t) * 0.8;
    }

    // Camera positioning (Exact Arkanoid player-tilted angle + subtle micro-shake!)
    let sx = 0, sy = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const mag = this.shakeIntensity * (this.shakeTimer / 0.26);
      sx = (Math.random() - 0.5) * mag;
      sy = (Math.random() - 0.5) * mag;
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    const camY = this.camDist * Math.cos(this.pitch);
    const zBack = this.camDist * Math.sin(this.pitch);
    const camX = this.centerX - Math.sin(this.yaw) * zBack;
    const camZ = this.centerZ + Math.cos(this.yaw) * zBack;

    this.camera.position.set(camX + sx, camY + sy, camZ);
    this.camera.lookAt(this.centerX + sx * 0.4, 0.25 + sy * 0.4, this.centerZ - 0.35);

    this.renderer.render(this.scene, this.camera);
  }
}
