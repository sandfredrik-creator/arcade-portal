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

// Append a box into merged vertex-colored position/normal/color arrays with subtle directional bevel shading
function appendColoredBox(positions, normals, colors, cx, cy, cz, sx, sy, sz, baseCol) {
  const box = new THREE.BoxGeometry(sx, sy, sz);
  const bPos = box.attributes.position.array;
  const bNorm = box.attributes.normal.array;
  const bIdx = box.index.array;

  for (let i = 0; i < bIdx.length; i++) {
    const vi = bIdx[i] * 3;
    const nx = bNorm[vi];
    const ny = bNorm[vi + 1];
    const nz = bNorm[vi + 2];

    positions.push(bPos[vi] + cx, bPos[vi + 1] + cy, bPos[vi + 2] + cz);
    normals.push(nx, ny, nz);

    // Subtle sculpted 3D bevel contrast: top & front gleam, underside & rear darken for true volumetric depth!
    let shade = 1.0;
    if (ny > 0.5) shade = 1.22;
    else if (ny < -0.5) shade = 0.62;
    else if (nz > 0.5) shade = 1.12;
    else if (nz < -0.5) shade = 0.72;
    else shade = 0.88;

    colors.push(
      Math.min(1, baseCol.r * shade),
      Math.min(1, baseCol.g * shade),
      Math.min(1, baseCol.b * shade)
    );
  }
  box.dispose();
}

// Build a true volumetric multi-layer 3D alien sculpture (armored chassis + bulging carapace + recessed glowing eyes!)
function buildSculptedInvaderGeometries(spec, frameRows) {
  const rows = frameRows.length;
  const cols = frameRows[0].length;
  const vSize = spec.voxelSize;
  const halfW = (cols * vSize) * 0.5;
  const halfH = (rows * vSize) * 0.5;

  const isSolid = (r, c) => (r >= 0 && r < rows && c >= 0 && c < cols && frameRows[r][c] === '#');

  const bodyPos = [];
  const bodyNorm = [];
  const bodyCol = [];

  const glowPos = [];
  const glowNorm = [];
  const glowCol = [];

  const colMain = new THREE.Color(spec.color);
  const colDark = new THREE.Color(spec.armorDark);
  const colAccent = new THREE.Color(spec.accent);
  const colEye = new THREE.Color(spec.eyeColor);
  const colCore = new THREE.Color(spec.color).lerp(new THREE.Color(0xffffff), 0.35);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isSolid(r, c)) continue;

      const cx = c * vSize - halfW + vSize * 0.5;
      const cy = (rows - 1 - r) * vSize - halfH + vSize * 0.5;

      // Count orthogonal neighbors to distinguish bulging central torso vs sleek outer limbs/antennae
      const neighbors =
        (isSolid(r - 1, c) ? 1 : 0) +
        (isSolid(r + 1, c) ? 1 : 0) +
        (isSolid(r, c - 1) ? 1 : 0) +
        (isSolid(r, c + 1) ? 1 : 0);

      const distFromMidX = Math.abs(c - (cols - 1) * 0.5) / (cols * 0.5);
      const isLimb = r >= 5 || r === 0 || (neighbors <= 2 && distFromMidX > 0.62);
      const isTorsoCore = !isLimb && (neighbors >= 3 || (r >= 2 && r <= 4 && distFromMidX < 0.55));

      if (isTorsoCore) {
        // 1. Dark gunmetal-tinted armored backing chassis (creates rich 2-tone depth!)
        appendColoredBox(
          bodyPos, bodyNorm, bodyCol,
          cx, cy, -0.09,
          vSize * 0.96, vSize * 0.96, 0.24,
          colDark
        );
        // 2. Bulging sculpted neon carapace dome protruding forward & upward in 3D!
        const bulge = 0.28 + (1 - distFromMidX) * 0.14;
        appendColoredBox(
          bodyPos, bodyNorm, bodyCol,
          cx, cy, 0.04,
          vSize * 0.92, vSize * 0.92, bulge,
          colMain
        );
        // 3. Raised specular crown armor ridge on the center-upper brow
        if (r >= 1 && r <= 3 && distFromMidX < 0.45) {
          appendColoredBox(
            bodyPos, bodyNorm, bodyCol,
            cx, cy + vSize * 0.06, 0.18,
            vSize * 0.72, vSize * 0.72, 0.10,
            colCore
          );
        }
      } else if (isLimb) {
        // Articulated slimmer 3D claws, tentacles & antennae with bright accent tips
        const isTip = neighbors <= 1 || r === rows - 1 || r === 0;
        appendColoredBox(
          bodyPos, bodyNorm, bodyCol,
          cx, cy, isTip ? 0.02 : -0.02,
          vSize * 0.86, vSize * 0.86, isTip ? 0.18 : 0.22,
          isTip ? colAccent : colMain
        );
      } else {
        // Sculpted shoulder & rim carapace armor with dark backing
        appendColoredBox(
          bodyPos, bodyNorm, bodyCol,
          cx, cy, -0.07,
          vSize * 0.94, vSize * 0.94, 0.18,
          colDark
        );
        appendColoredBox(
          bodyPos, bodyNorm, bodyCol,
          cx, cy, 0.03,
          vSize * 0.90, vSize * 0.90, 0.24,
          colMain
        );
      }
    }
  }

  // Sculpted Recessed Eye Sockets + Bright Glowing 3D Eyes!
  if (spec.eyes) {
    for (const [er, ec] of spec.eyes) {
      const ex = ec * vSize - halfW + vSize * 0.5;
      const ey = (rows - 1 - er) * vSize - halfH + vSize * 0.5;
      // Dark armored backing behind eye cutout so the alien looks solid, not hollow!
      appendColoredBox(
        bodyPos, bodyNorm, bodyCol,
        ex, ey, -0.06,
        vSize * 0.98, vSize * 0.98, 0.22,
        colDark
      );
      // Glowing recessed eye lens!
      appendColoredBox(
        glowPos, glowNorm, glowCol,
        ex, ey, 0.11,
        vSize * 0.76, vSize * 0.70, 0.12,
        colEye
      );
    }
  }

  // Subtle glowing ventral hover-thruster bar beneath the torso core
  appendColoredBox(
    glowPos, glowNorm, glowCol,
    0, -halfH + vSize * 1.4, -0.08,
    vSize * 2.2, vSize * 0.34, 0.12,
    colAccent
  );

  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(bodyPos, 3));
  bodyGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bodyNorm, 3));
  bodyGeo.setAttribute('color', new THREE.Float32BufferAttribute(bodyCol, 3));

  const glowGeo = new THREE.BufferGeometry();
  glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
  glowGeo.setAttribute('normal', new THREE.Float32BufferAttribute(glowNorm, 3));
  glowGeo.setAttribute('color', new THREE.Float32BufferAttribute(glowCol, 3));

  return { bodyGeo, glowGeo };
}

// High-detail procedural beveled metallic-hex texture for destructible 3D bunker voxels
function createBunkerVoxelTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e8fff2';
  ctx.fillRect(0, 0, 64, 64);

  // Crisp sunlit chamfered top/left bevel & deep metallic bottom/right bevel
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(0, 0, 64, 7);
  ctx.fillRect(0, 0, 7, 64);

  ctx.fillStyle = 'rgba(0, 28, 16, 0.48)';
  ctx.fillRect(0, 57, 64, 7);
  ctx.fillRect(57, 0, 7, 64);

  // Recessed armored plate seam & micro-rivet detail
  ctx.strokeStyle = 'rgba(0, 48, 28, 0.38)';
  ctx.lineWidth = 3;
  ctx.strokeRect(11, 11, 42, 42);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.fillRect(16, 16, 14, 5);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft radial glow-shadow texture for hovering aliens & cannon
function createHoverShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  g.addColorStop(0.58, 'rgba(0, 0, 0, 0.35)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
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
    this.renderer.toneMappingExposure = 1.22;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030612);
    this.scene.fog = new THREE.FogExp2(0x030612, 0.013);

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

    // Rich 3-Point Arcade Lighting for strong 3D sculptural relief!
    this.scene.add(new THREE.AmbientLight(0x7598e8, 0.72));
    this.scene.add(new THREE.HemisphereLight(0xcbe8ff, 0x091026, 0.78));

    const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.75);
    keyLight.position.set(10, 22, 16);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xff52c8, 0.85);
    rimLight.position.set(-14, 11, -10);
    this.scene.add(rimLight);

    const sideFill = new THREE.DirectionalLight(0x3ee8ff, 0.55);
    sideFill.position.set(14, 6, -4);
    this.scene.add(sideFill);

    // Dynamic traveling laser point light & UFO glow light!
    this.laserLight = new THREE.PointLight(0x4ef6ff, 0, 8.5);
    this.scene.add(this.laserLight);

    this.ufoLight = new THREE.PointLight(0xff2e54, 0, 9.0);
    this.scene.add(this.ufoLight);

    this.muzzleLight = new THREE.PointLight(0x5effb8, 0, 6.0);
    this.scene.add(this.muzzleLight);

    this.shadowTex = createHoverShadowTexture();
    this.bunkerTex = createBunkerVoxelTexture();

    // Pre-build cached sculpted volumetric 3D invader geometries (3 species x 2 frames!)
    this.invaderGeos = {};
    this.invaderBodyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.54,
    });
    this.invaderGlowMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
    });

    for (const [kind, spec] of Object.entries(INVADER_TYPES)) {
      this.invaderGeos[kind] = [
        buildSculptedInvaderGeometries(spec, spec.frames[0]),
        buildSculptedInvaderGeometries(spec, spec.frames[1]),
      ];
    }

    this._buildEnvironment();
    this._buildBunkerFoundations();
    this._buildPlayerCannon();
    this._buildUfo();
    this._buildShieldInstancedMesh();
    this._buildInvaderShadows();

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
    this._tmpColor = new THREE.Color();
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
    const fitBoost = aspect < 1.15 ? 1.15 / Math.max(aspect, 0.56) : 1.0;
    this.camDist = 23.2 * Math.min(1.85, fitBoost);
    this.camera.updateProjectionMatrix();
  }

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

    // 2. Sculpted Tilted Orbital Battle Deck
    const deckTex = createDeckTexture();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_W + 0.4, 0.36, ARENA_D + 0.6),
      new THREE.MeshStandardMaterial({
        map: deckTex,
        roughness: 0.30,
        metalness: 0.55,
      })
    );
    deck.position.set(ARENA_W * 0.5, -0.18, ARENA_D * 0.5);
    this.scene.add(deck);

    // Brushed-Chrome Tubular Side Rails + Top Rail (Arkanoid signature cabinet look!)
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

    for (const rx of [-0.04, ARENA_W + 0.04]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, ARENA_D), neonRailMat);
      strip.position.set(rx, 0.04, ARENA_D * 0.5);
      this.scene.add(strip);
    }

    // Armored corner pylons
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

    // Glowing Defense Threshold Line
    this.defenseLineMat = new THREE.MeshBasicMaterial({
      color: 0x3bff88,
      transparent: true,
      opacity: 0.65,
    });
    const defLine = new THREE.Mesh(new THREE.BoxGeometry(ARENA_W - 0.1, 0.03, 0.08), this.defenseLineMat);
    defLine.position.set(ARENA_W * 0.5, 0.02, INVASION_LINE_Z);
    this.scene.add(defLine);
  }

  // Bolted titanium foundation pads grounding each of the 4 destructible 3D bunkers to the battle deck!
  _buildBunkerFoundations() {
    const positions = [2.25, 5.28, 8.32, 11.35];
    const plateW = SHIELD_BLUEPRINT[0].length * SHIELD_VOXEL_W + 0.16;
    const plateD = SHIELD_BLUEPRINT.length * SHIELD_VOXEL_D + 0.14;

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x1c2b3d,
      emissive: 0x05141e,
      roughness: 0.35,
      metalness: 0.78,
    });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x20d978 });
    const boltMat = new THREE.MeshStandardMaterial({ color: 0x9bb2cc, roughness: 0.2, metalness: 0.9 });

    for (const sx of positions) {
      const grp = new THREE.Group();
      grp.position.set(sx, 0, SHIELD_Z);

      // Recessed dark steel anchor deck slab
      const slab = new THREE.Mesh(new THREE.BoxGeometry(plateW, 0.06, plateD), steelMat);
      slab.position.y = 0.03;
      grp.add(slab);

      // Glowing emerald perimeter power conduit strip
      const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(plateW - 0.08, 0.02, 0.035), trimMat);
      frontTrim.position.set(0, 0.065, -plateD * 0.48);
      grp.add(frontTrim);

      // 4 machined corner anchor bolts
      for (const [bx, bz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.08, 6), boltMat);
        bolt.position.set(bx * (plateW * 0.45), 0.06, bz * (plateD * 0.43));
        grp.add(bolt);
      }

      this.scene.add(grp);
    }
  }

  _buildPlayerCannon() {
    const g = new THREE.Group();

    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x2df578,
      emissive: 0x0a5926,
      roughness: 0.22,
      metalness: 0.54,
    });
    const darkArmorMat = new THREE.MeshStandardMaterial({
      color: 0x124729,
      roughness: 0.35,
      metalness: 0.65,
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

    // Twin armored hover-tread sponsons with side wing fins
    for (const sx of [-0.48, 0.48]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.74), chromeMat);
      tread.position.set(sx, 0.14, 0.04);
      g.add(tread);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.48), darkArmorMat);
      wing.position.set(sx * 1.24, 0.12, 0.10);
      g.add(wing);

      const thruster = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.09, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x3ee8ff })
      );
      thruster.position.set(sx, 0.14, 0.42);
      g.add(thruster);
    }

    // Sloped main hull chassis
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.26, 0.64), armorMat);
    hull.position.set(0, 0.20, 0.02);
    g.add(hull);

    // Sculpted turret bridge + glowing cyan canopy
    const turret = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 0.44), armorMat);
    turret.position.set(0, 0.40, 0.02);
    g.add(turret);

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.26), canopyMat);
    canopy.position.set(0, 0.52, 0.06);
    g.add(canopy);

    // Recoiling central plasma railgun barrel!
    const barrelGroup = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.095, 0.58, 12), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.42, -0.36);
    barrelGroup.add(barrel);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 12), darkArmorMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.42, -0.22);
    barrelGroup.add(collar);

    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.08, 12),
      new THREE.MeshBasicMaterial({ color: 0x7affff })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.42, -0.66);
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
    muzzle.position.set(0, 0.42, -0.76);
    g.add(muzzle);

    // Respawn energy barrier dome
    const barrier = new THREE.Mesh(
      new THREE.SphereGeometry(0.78, 18, 12),
      new THREE.MeshBasicMaterial({
        color: 0x4ef6ff,
        transparent: true,
        opacity: 0,
        wireframe: true,
      })
    );
    barrier.position.y = 0.34;
    g.add(barrier);

    // Projected ground contact shadow beneath player cannon
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 1.15),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    g.add(shadow);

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
      metalness: 0.76,
    });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.78, 0.20, 22), hullMat);
    saucer.position.y = 0.62;
    g.add(saucer);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.36, 0.16, 22), hullMat);
    lower.position.y = 0.46;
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
    dome.position.y = 0.70;
    g.add(dome);

    const lightsRing = new THREE.Group();
    lightsRing.position.y = 0.56;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 8, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffe84d : 0xffffff })
      );
      bulb.position.set(Math.cos(a) * 0.74, 0, Math.sin(a) * 0.74);
      lightsRing.add(bulb);
    }
    g.add(lightsRing);

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.70, 0.90, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff3b5c,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cone.position.y = 0.14;
    g.add(cone);

    this.scene.add(g);
    this.ufoGroup = g;
    this.ufoLightsRing = lightsRing;
  }

  _buildShieldInstancedMesh() {
    const maxCount = 4 * SHIELD_BLUEPRINT.length * SHIELD_BLUEPRINT[0].length;
    // Unit-height box scaled dynamically per bunker voxel for true multi-height sculpted fortification profile!
    const geo = new THREE.BoxGeometry(SHIELD_VOXEL_W * 0.95, 1.0, SHIELD_VOXEL_D * 0.95);
    const mat = new THREE.MeshStandardMaterial({
      map: this.bunkerTex,
      color: 0xffffff,
      emissive: 0x08381d,
      emissiveIntensity: 0.55,
      roughness: 0.26,
      metalness: 0.48,
    });
    this.shieldMesh = new THREE.InstancedMesh(geo, mat, maxCount);
    this.shieldMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Initialize instanceColor buffer so per-voxel armor/core/scorched-crater coloring renders crisply!
    const initCol = new THREE.Color(0x2eff88);
    for (let i = 0; i < maxCount; i++) this.shieldMesh.setColorAt(i, initCol);
    this.shieldMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.shieldMesh);
  }

  _buildInvaderShadows() {
    // 55 instanced floor hover shadows under every living invader for crystal-clear 3D altitude depth!
    const geo = new THREE.PlaneGeometry(0.84, 0.56);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.invaderShadowMesh = new THREE.InstancedMesh(geo, mat, 55);
    this.invaderShadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.invaderShadowMesh);
  }

  syncShields(shields) {
    let idx = 0;
    const colRim = new THREE.Color(0x1db86c);     // Heavy dark-jade outer titanium glacis armor
    const colCore = new THREE.Color(0x36f58c);    // Glowing interior structural emerald armor
    const colCrest = new THREE.Color(0x88ffbf);   // Bright sunlit fortified top parapet ridge
    const colScorch = new THREE.Color(0xff842b);  // Superheated glowing orange-amber blast crater rim!

    for (const sh of shields) {
      const rows = sh.rows;
      const cols = sh.cols;
      const halfW = (cols * SHIELD_VOXEL_W) * 0.5;
      const halfD = (rows * SHIELD_VOXEL_D) * 0.5;
      const orig = sh.originalCells || sh.cells;

      const isSolidNow = (r, c) => (r >= 0 && r < rows && c >= 0 && c < cols && sh.cells[r * cols + c] === 1);
      const wasSolidOrig = (r, c) => (r >= 0 && r < rows && c >= 0 && c < cols && orig[r * cols + c] === 1);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!sh.cells[r * cols + c]) continue;

          // Check if adjacent to a battle-blasted crater cell!
          let touchesCrater = false;
          let touchesOrigEdge = false;
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nr = r + dr, nc = c + dc;
            if (!wasSolidOrig(nr, nc)) touchesOrigEdge = true;
            else if (!isSolidNow(nr, nc)) touchesCrater = true;
          }

          // Multi-height sculpted armored bunker profile (sloped front glacis -> tall central crest -> stepped rear bay!)
          const centerXFrac = 1.0 - Math.abs(c - (cols - 1) * 0.5) / (cols * 0.5);
          let h = SHIELD_VOXEL_H;
          if (r <= 2) {
            // Sloped front blast glacis rising toward the parapet
            h = 0.34 + r * 0.13 + centerXFrac * 0.08;
          } else if (r <= 5) {
            // Tall fortified central armored crest!
            h = 0.62 + centerXFrac * 0.15;
          } else {
            // Stepped rear defensive arch wall
            h = 0.52 - (r - 6) * 0.025;
          }
          if (touchesCrater) h *= 0.88; // slight blast deformation around craters!

          const vx = sh.x + c * SHIELD_VOXEL_W - halfW + SHIELD_VOXEL_W * 0.5;
          const vz = sh.z + r * SHIELD_VOXEL_D - halfD + SHIELD_VOXEL_D * 0.5;
          this._dummy.position.set(vx, 0.06 + h * 0.5, vz);
          this._dummy.rotation.set(0, 0, 0);
          this._dummy.scale.set(1, h, 1);
          this._dummy.updateMatrix();
          this.shieldMesh.setMatrixAt(idx, this._dummy.matrix);

          if (touchesCrater) {
            this._tmpColor.copy(colScorch);
          } else if (r >= 3 && r <= 4 && !touchesOrigEdge) {
            this._tmpColor.copy(colCrest);
          } else if (touchesOrigEdge) {
            this._tmpColor.copy(colRim);
          } else {
            this._tmpColor.copy(colCore);
          }
          this.shieldMesh.setColorAt(idx, this._tmpColor);
          idx++;
        }
      }
    }
    this.shieldMesh.count = idx;
    this.shieldMesh.instanceMatrix.needsUpdate = true;
    if (this.shieldMesh.instanceColor) this.shieldMesh.instanceColor.needsUpdate = true;
  }

  syncInvaders(invaders, animFrame, stepBounce) {
    const aliveIds = new Set();
    let shadowIdx = 0;

    for (const inv of invaders) {
      if (!inv.alive) continue;
      aliveIds.add(inv.id);

      let entry = this.invaderMeshes.get(inv.id);
      if (!entry) {
        const grp = new THREE.Group();
        const pair = this.invaderGeos[inv.kind][0];
        const bodyMesh = new THREE.Mesh(pair.bodyGeo, this.invaderBodyMat);
        const glowMesh = new THREE.Mesh(pair.glowGeo, this.invaderGlowMat);
        grp.add(bodyMesh, glowMesh);
        this.invaderGroup.add(grp);
        entry = { grp, bodyMesh, glowMesh, kind: inv.kind, frame: 0 };
        this.invaderMeshes.set(inv.id, entry);
      }

      if (entry.frame !== animFrame) {
        const pair = this.invaderGeos[inv.kind][animFrame];
        entry.bodyMesh.geometry = pair.bodyGeo;
        entry.glowMesh.geometry = pair.glowGeo;
        entry.frame = animFrame;
      }

      const hover = Math.sin(this.time * 4.2 + inv.col * 0.55 + inv.row * 0.9) * 0.055;
      const alt = 0.56 + hover + stepBounce * 0.11;
      entry.grp.position.set(inv.x, alt, inv.z);
      // Slight upright 3D posture tilted back toward camera + living march rock!
      entry.grp.rotation.x = -0.34 - stepBounce * 0.08;
      entry.grp.rotation.z = Math.sin(this.time * 3.2 + inv.col * 0.6) * 0.075;

      // Update projected floor hover shadow right under this alien
      this._dummy.position.set(inv.x, 0.025, inv.z + 0.06);
      this._dummy.rotation.set(0, 0, 0);
      const sc = 1.0 - (alt - 0.5) * 0.22;
      this._dummy.scale.set(sc, 1, sc);
      this._dummy.updateMatrix();
      this.invaderShadowMesh.setMatrixAt(shadowIdx++, this._dummy.matrix);
    }

    this.invaderShadowMesh.count = shadowIdx;
    this.invaderShadowMesh.instanceMatrix.needsUpdate = true;

    for (const [id, entry] of this.invaderMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.invaderGroup.remove(entry.grp);
        this.invaderMeshes.delete(id);
      }
    }
  }

  syncBullets(playerBullet, alienBullets) {
    const activeIds = new Set();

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
      m.position.set(playerBullet.x, 0.44, playerBullet.z);
      this.laserLight.position.set(playerBullet.x, 1.05, playerBullet.z);
      this.laserLight.intensity = 3.6;
    } else {
      this.laserLight.intensity = 0;
    }

    for (const ab of alienBullets) {
      activeIds.add(ab.id);
      let m = this.bulletMeshes.get(ab.id);
      if (!m) {
        const grp = new THREE.Group();
        if (ab.kind === 'rolling') {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.56), new THREE.MeshBasicMaterial({ color: 0xffc83b }));
          grp.add(bar);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 12), new THREE.MeshBasicMaterial({ color: 0xff6a29 }));
          grp.add(ring);
        } else if (ab.kind === 'plunger') {
          const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.58), new THREE.MeshBasicMaterial({ color: 0xff52c8 }));
          const cross = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
          cross.position.z = 0.18;
          grp.add(shaft, cross);
        } else {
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
      m.position.set(ab.x, 0.44, ab.z);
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

    const yawDiff = this.targetYaw - this.yaw;
    if (Math.abs(yawDiff) > 0.0005) this.yaw += yawDiff * Math.min(1, dt * 10);
    else this.yaw = this.targetYaw;

    this.stars.rotation.y = Math.sin(this.time * 0.04) * 0.05;

    const danger = state.lowestInvaderZ > SHIELD_Z - 1.6;
    if (danger) {
      this.defenseLineMat.color.setHex(0xff3855);
      this.defenseLineMat.opacity = 0.45 + Math.abs(Math.sin(this.time * 10)) * 0.55;
    } else {
      this.defenseLineMat.color.setHex(0x3bff88);
      this.defenseLineMat.opacity = 0.55;
    }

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

    this.syncInvaders(state.invaders, state.animFrame, state.stepBounce);
    if (state.shieldsDirty) {
      this.syncShields(state.shields);
      state.shieldsDirty = false;
    }
    this.syncBullets(state.playerBullet, state.alienBullets);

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
