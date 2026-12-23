import * as THREE from '../../../shared/vendor/three.module.min.js';
import {
  BM_COLS,
  BM_DIR,
  BM_ROWS,
  BM_STATE,
  BM_TILE,
  POWERUP,
  POWERUP_META,
} from './constants.js';
import {
  MAZE_THEMES,
  createBomberFloorCanvas,
  createBomberSoftBlockCanvas,
  createThemedWallBumpCanvas,
  createThemedWallCanvas,
  getThemeForLevel,
} from '../../../shared/render/themes.js';
import { createPopupTexture } from '../../../shared/render/popup.js';

export const BM_CAMERA_MODES = [
  { id: 'arena', label: 'ISO ARENA' },
  { id: 'follow', label: 'ISO FOLLOW' },
  { id: 'diamond', label: '45° DIAMOND' },
];

function createPowerupTexture(type) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  const meta = POWERUP_META[type] || { color: '#3b82ff', badge: '?' };

  // Crisp glossy arcade power-up tile
  const grad = ctx.createLinearGradient(0, 0, 160, 160);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.14, meta.color);
  grad.addColorStop(1, '#101428');
  ctx.fillStyle = grad;
  ctx.fillRect(8, 8, 144, 144);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 136, 136);

  // Dark crisp inner emblem plate
  ctx.fillStyle = 'rgba(8, 12, 28, 0.72)';
  ctx.beginPath();
  ctx.arc(80, 80, 48, 0, Math.PI * 2);
  ctx.fill();

  // Hand-drawn crisp vector icon per power-up!
  ctx.save();
  ctx.translate(80, 80);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === POWERUP.BOMB) {
    ctx.fillStyle = '#182238';
    ctx.beginPath(); ctx.arc(0, 8, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -18); ctx.quadraticCurveTo(22, -34, 30, -24); ctx.stroke();
    ctx.fillStyle = '#ffe229';
    ctx.beginPath(); ctx.arc(32, -24, 9, 0, Math.PI * 2); ctx.fill();
  } else if (type === POWERUP.FIRE) {
    ctx.fillStyle = '#ff7b1c';
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.quadraticCurveTo(32, -4, 24, 24);
    ctx.quadraticCurveTo(0, 40, -24, 24);
    ctx.quadraticCurveTo(-32, -4, 0, -36);
    ctx.fill();
    ctx.fillStyle = '#fff275';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(14, 6, 10, 20);
    ctx.quadraticCurveTo(0, 28, -10, 20);
    ctx.quadraticCurveTo(-14, 6, 0, -14);
    ctx.fill();
  } else if (type === POWERUP.SPEED) {
    // Lightning bolt / skate speed icon
    ctx.fillStyle = '#3ef4ff';
    ctx.beginPath();
    ctx.moveTo(8, -36);
    ctx.lineTo(-22, 4);
    ctx.lineTo(0, 4);
    ctx.lineTo(-10, 36);
    ctx.lineTo(24, -6);
    ctx.lineTo(2, -6);
    ctx.closePath();
    ctx.fill();
  } else if (type === POWERUP.KICK) {
    // Classic boot kicking a bomb
    ctx.fillStyle = '#4bff84';
    ctx.beginPath();
    ctx.moveTo(-26, -26);
    ctx.lineTo(-6, -26);
    ctx.lineTo(-6, 4);
    ctx.lineTo(24, 4);
    ctx.lineTo(28, 24);
    ctx.lineTo(-26, 24);
    ctx.closePath();
    ctx.fill();
  } else if (type === POWERUP.REMOTE) {
    // Remote detonator with red button
    ctx.fillStyle = '#dde6ff';
    ctx.fillRect(-18, -12, 36, 42);
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = '#ff2952';
    ctx.beginPath(); ctx.arc(0, 8, 11, 0, Math.PI * 2); ctx.fill();
  } else if (type === POWERUP.PIERCE) {
    // Golden 4-point piercing blast star
    ctx.fillStyle = '#ffe438';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 36 : 12;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (type === POWERUP.SKULL) {
    // Classic purple/white Skull curse icon
    ctx.fillStyle = '#f3d4ff';
    ctx.beginPath(); ctx.arc(0, -6, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-14, 10, 28, 18);
    ctx.fillStyle = '#240836';
    ctx.beginPath(); ctx.arc(-10, -8, 7, 0, Math.PI * 2); ctx.arc(10, -8, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-8, 18, 4, 9);
    ctx.fillRect(4, 18, 4, 9);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftBlockTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Crisp classic brick/crate texture for destructible soft blocks
  ctx.fillStyle = '#c47a42';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(30, 14, 4, 0.55)';
  ctx.lineWidth = 8;
  // Horizontal brick mortar lines
  for (const y of [0, 64, 128, 192, 256]) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  // Staggered vertical mortar joints
  const rows = [
    [0, [128]],
    [64, [64, 192]],
    [128, [128]],
    [192, [64, 192]],
  ];
  for (const [ry, xs] of rows) {
    for (const x of xs) {
      ctx.beginPath(); ctx.moveTo(x, ry); ctx.lineTo(x, ry + 64); ctx.stroke();
    }
  }

  // Subtle top highlight bevel on bricks
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 240);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadialGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.38)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class BombermanScene {
  constructor(container, engine) {
    this.container = container;
    this.engine = engine;
    this.cameraModeIndex = 0; // Default: ISO ARENA (standard tilted isometric showing full arena!)
    this.themeOverrideIndex = null;
    this.currentTheme = getThemeForLevel(1);

    this.time = 0;
    this.shakeIntensity = 0;
    this.camCurrentPos = new THREE.Vector3(7, 17, 17);
    this.camCurrentTarget = new THREE.Vector3(7, 0, 6);

    this.floorTextures = new Map();
    this.wallTextures = new Map();
    this.wallBumpTextures = new Map();
    this.softBlockTextures = new Map();
    this.powerupTextures = new Map();
    for (const type of Object.values(POWERUP)) {
      this.powerupTextures.set(type, createPowerupTexture(type));
    }
    this.softBlockTex = createSoftBlockTexture();
    this.radialGlowTex = createRadialGlowTexture();

    this.softMeshes = new Map();     // "x,y" -> Mesh
    this.extraHardMeshes = new Map();// Sudden-death falling hard blocks
    this.playerVisuals = new Map();  // playerId -> { group, ... }
    this.monsterVisuals = new Map(); // monsterId -> { group, ... }
    this.bombVisuals = new Map();    // bombId -> { group, ... }
    this.flameVisuals = new Map();   // flameId -> Mesh
    this.powerupVisuals = new Map(); // puId -> { group, ... }
    this.debris = [];
    this.shockwaves = [];
    this.scorches = [];
    this.popups = [];

    this.initRenderer();
    this.initLights();
    this.buildStaticArena();
    this.applyTheme(this.currentTheme);
    this.rebuildDynamicBoard();
    this.bindEngineEvents();
    this.resize();
  }

  initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050816);
    this.scene.fog = new THREE.FogExp2(0x050816, 0.012);

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.2, 120);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;

    this.container.appendChild(this.renderer.domElement);
  }

  initLights() {
    this.ambientLight = new THREE.AmbientLight(0x5d78c8, 1.0);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x9ac2ff, 0x0c1130, 0.72);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xd8e8ff, 1.45);
    this.dirLight.position.set(16, 26, 20);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    const d = 14;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.001;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);
    this.dirLight.target.position.set((BM_COLS - 1) / 2, 0, (BM_ROWS - 1) / 2);

    // Dynamic explosion flash light!
    this.blastLight = new THREE.PointLight(0xff8c29, 0, 11, 1.5);
    this.blastLight.position.set(7, 1.8, 6);
    this.scene.add(this.blastLight);
  }

  getFloorTexture(style) {
    if (this.floorTextures.has(style)) return this.floorTextures.get(style);
    const c = createBomberFloorCanvas(style);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(BM_COLS / 4, BM_ROWS / 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.floorTextures.set(style, tex);
    return tex;
  }

  getWallTexture(style) {
    if (this.wallTextures.has(style)) return this.wallTextures.get(style);
    const c = createThemedWallCanvas(style);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.wallTextures.set(style, tex);
    return tex;
  }

  getWallBumpTexture(style) {
    if (this.wallBumpTextures.has(style)) return this.wallBumpTextures.get(style);
    const c = createThemedWallBumpCanvas(style);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    this.wallBumpTextures.set(style, tex);
    return tex;
  }

  getSoftBlockTexture(style) {
    if (this.softBlockTextures.has(style)) return this.softBlockTextures.get(style);
    const c = createBomberSoftBlockCanvas(style);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.softBlockTextures.set(style, tex);
    return tex;
  }

  buildStaticArena() {
    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    const cx = (BM_COLS - 1) / 2;
    const cz = (BM_ROWS - 1) / 2;

    // Arcade pedestal beneath the 15x13 arena
    this.baseMat = new THREE.MeshStandardMaterial({ color: 0x05091a, roughness: 0.65, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(BM_COLS + 1.8, 1.0, BM_ROWS + 1.8), this.baseMat);
    base.position.set(cx, -0.55, cz);
    base.receiveShadow = true;
    this.boardGroup.add(base);

    // Glossy themed arena floor
    this.floorMat = new THREE.MeshStandardMaterial({
      map: this.getFloorTexture('neon'),
      roughness: 0.42,
      metalness: 0.22,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(BM_COLS + 0.2, BM_ROWS + 0.2), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    this.boardGroup.add(floor);

    // Theme weather particles (stars, snowfall, fireflies, embers, cyber sparks)
    const ambCount = 190;
    const ambPos = new Float32Array(ambCount * 3);
    this.ambSeeds = new Float32Array(ambCount);
    for (let i = 0; i < ambCount; i++) {
      ambPos[i * 3] = (Math.random() - 0.5) * 28 + cx;
      ambPos[i * 3 + 1] = Math.random() * 11;
      ambPos[i * 3 + 2] = (Math.random() - 0.5) * 26 + cz;
      this.ambSeeds[i] = Math.random() * Math.PI * 2;
    }
    this.ambGeo = new THREE.BufferGeometry();
    this.ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
    this.ambMat = new THREE.PointsMaterial({ color: 0x5d8cff, size: 0.22, transparent: true, opacity: 0.65 });
    this.scene.add(new THREE.Points(this.ambGeo, this.ambMat));

    // Shared themed hard-pillar materials
    this.wallBodyMat = new THREE.MeshStandardMaterial({
      color: 0x1638b8,
      emissive: 0x0b1f7a,
      emissiveIntensity: 0.65,
      roughness: 0.26,
      metalness: 0.34,
    });
    this.wallCapMat = new THREE.MeshStandardMaterial({
      color: 0x3b86ff,
      emissive: 0x2674ff,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.2,
    });
    this.softBlockMat = new THREE.MeshStandardMaterial({
      map: this.softBlockTex,
      color: 0xdba06b,
      roughness: 0.55,
      metalness: 0.08,
    });

    // Collect permanent hard wall/pillar positions
    this.hardTiles = [];
    for (let y = 0; y < BM_ROWS; y++) {
      for (let x = 0; x < BM_COLS; x++) {
        if (x === 0 || y === 0 || x === BM_COLS - 1 || y === BM_ROWS - 1 || (x % 2 === 0 && y % 2 === 0)) {
          this.hardTiles.push({ x, y });
        }
      }
    }

    const dummy = new THREE.Object3D();
    const pillarH = 0.78;
    const pillarGeo = new THREE.BoxGeometry(0.92, pillarH, 0.92);
    const capGeo = new THREE.BoxGeometry(0.76, 0.1, 0.76);
    const pillarInst = new THREE.InstancedMesh(pillarGeo, this.wallBodyMat, this.hardTiles.length);
    pillarInst.castShadow = true;
    pillarInst.receiveShadow = true;
    const capInst = new THREE.InstancedMesh(capGeo, this.wallCapMat, this.hardTiles.length);

    this.hardTiles.forEach((t, i) => {
      dummy.position.set(t.x, pillarH / 2, t.y);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, pillarH + 0.04, t.y);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    this.boardGroup.add(pillarInst, capInst);

    this.themeDecorGroup = new THREE.Group();
    this.boardGroup.add(this.themeDecorGroup);

    // Dynamic layers
    this.softGroup = new THREE.Group();
    this.actorGroup = new THREE.Group();
    this.bombGroup = new THREE.Group();
    this.flameGroup = new THREE.Group();
    this.powerupGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.softGroup, this.powerupGroup, this.bombGroup, this.actorGroup, this.flameGroup, this.fxGroup);

    // Glowing Solo Exit Door portal (golden-emerald frame + vertical light beacon when open!)
    this.exitMesh = new THREE.Group();
    const doorBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.50, 0.10, 24),
      new THREE.MeshStandardMaterial({ color: 0xffd238, emissive: 0x6b4a00, metalness: 0.6, roughness: 0.25 })
    );
    doorBase.position.y = 0.05;
    this.exitCoreMat = new THREE.MeshStandardMaterial({
      color: 0x38d8ff,
      emissive: 0x16a8ff,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const doorCore = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 24), this.exitCoreMat);
    doorCore.position.y = 0.07;
    this.exitBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 2.2, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x5eff9a,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.exitBeacon.position.y = 1.15;
    this.exitBeacon.visible = false;
    this.exitMesh.add(doorBase, doorCore, this.exitBeacon);
    this.exitMesh.visible = false;
    this.scene.add(this.exitMesh);

    // Subtle tile alignment reticles under each active human player so bomb placement is always 100% exact!
    const retGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.92, 0.92));
    this.playerReticles = new Map();
    const reticleColors = {
      p1: 0xffffff,
      ai1: 0xff5252,
      ai2: 0x38a8ff,
    };
    for (const [id, hex] of Object.entries(reticleColors)) {
      const ret = new THREE.LineSegments(
        retGeo,
        new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: id === 'p1' ? 0.36 : 0.46 })
      );
      ret.rotation.x = -Math.PI / 2;
      ret.position.y = 0.025;
      ret.visible = false;
      this.scene.add(ret);
      this.playerReticles.set(id, ret);
    }

    // Sudden Death next-tile red warning reticle
    this.sdWarningMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.92),
      new THREE.MeshBasicMaterial({ color: 0xff2a44, transparent: true, opacity: 0.5, depthWrite: false })
    );
    this.sdWarningMesh.rotation.x = -Math.PI / 2;
    this.sdWarningMesh.position.y = 0.03;
    this.sdWarningMesh.visible = false;
    this.scene.add(this.sdWarningMesh);
  }

  getActiveTheme() {
    return this.currentTheme;
  }

  getThemeLabel() {
    if (this.themeOverrideIndex === null) return `AUTO (${this.currentTheme.shortLabel})`;
    return this.currentTheme.shortLabel;
  }

  cycleThemeMode() {
    if (this.themeOverrideIndex === null) {
      const curIdx = MAZE_THEMES.findIndex((t) => t.id === this.currentTheme.id);
      this.themeOverrideIndex = (curIdx + 1) % MAZE_THEMES.length;
    } else if (this.themeOverrideIndex === MAZE_THEMES.length - 1) {
      this.themeOverrideIndex = null;
    } else {
      this.themeOverrideIndex++;
    }
    const next = this.themeOverrideIndex === null
      ? getThemeForLevel(this.engine.level)
      : MAZE_THEMES[this.themeOverrideIndex];
    this.applyTheme(next);
    return { theme: next, label: this.getThemeLabel() };
  }

  applyThemeForLevel(level) {
    if (this.themeOverrideIndex !== null) return;
    const t = getThemeForLevel(level);
    if (t.id !== this.currentTheme.id) this.applyTheme(t);
  }

  applyTheme(theme) {
    this.currentTheme = theme;
    // Rich twilight outer backdrops (brighter than pure black so the arena & bombs pop clearly!)
    const bmBackdrops = {
      neon: 0x131d36,
      lego: 0x1b2b4a,
      snow: 0x183252,
      jungle: 0x122b1e,
      scifi: 0x141d2e,
      volcano: 0x2b130e,
    };
    const bgHex = bmBackdrops[theme.id] || 0x141e38;
    this.scene.background.setHex(bgHex);
    this.scene.fog.color.setHex(bgHex);
    this.scene.fog.density = theme.fogDensity * 0.65;

    this.ambientLight.color.setHex(theme.ambientHex);
    this.ambientLight.intensity = theme.ambientIntensity * 1.15;
    this.dirLight.color.setHex(theme.dirHex);
    this.dirLight.intensity = theme.dirIntensity * 1.05;

    this.baseMat.color.setHex(theme.pedestalHex);
    this.floorMat.map = this.getFloorTexture(theme.floorStyle);
    this.floorMat.needsUpdate = true;

    this.wallBodyMat.map = this.getWallTexture(theme.floorStyle);
    this.wallBodyMat.bumpMap = this.getWallBumpTexture(theme.floorStyle);
    this.wallBodyMat.bumpScale = 0.05;
    this.wallBodyMat.color.setHex(theme.wallBody.color);
    this.wallBodyMat.emissive.setHex(theme.wallBody.emissive);
    this.wallBodyMat.emissiveIntensity = theme.wallBody.emissiveIntensity;
    this.wallBodyMat.roughness = theme.wallBody.roughness;
    this.wallBodyMat.metalness = theme.wallBody.metalness;
    this.wallBodyMat.needsUpdate = true;

    this.wallCapMat.color.setHex(theme.wallCap.color);
    this.wallCapMat.emissive.setHex(theme.wallCap.emissive);
    this.wallCapMat.emissiveIntensity = theme.wallCap.emissiveIntensity;

    // Theme-matched procedural destructible crate/block textures!
    this.softBlockMat.map = this.getSoftBlockTexture(theme.floorStyle);
    this.softBlockMat.bumpMap = this.getWallBumpTexture(theme.floorStyle);
    this.softBlockMat.bumpScale = 0.04;
    this.softBlockMat.color.setHex(0xffffff);
    this.softBlockMat.needsUpdate = true;

    this.ambMat.color.setHex(theme.particleColor);
    this.ambMat.size = theme.particleStyle === 'snowfall' ? 0.30 : 0.22;

    this.rebuildThemeDecor(theme);
  }

  rebuildThemeDecor(theme) {
    while (this.themeDecorGroup.children.length > 0) {
      const c = this.themeDecorGroup.children[0];
      this.themeDecorGroup.remove(c);
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }

    const dummy = new THREE.Object3D();
    const tiles = this.hardTiles;

    if (theme.decorStyle === 'legoStuds') {
      // 4 classic LEGO studs per pillar top!
      const studGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.11, 14);
      const studMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0.05 });
      const inst = new THREE.InstancedMesh(studGeo, studMat, tiles.length * 4);
      const palette = [new THREE.Color(0xff3b30), new THREE.Color(0x0a84ff), new THREE.Color(0x30d158), new THREE.Color(0xffd60a)];
      let idx = 0;
      const offs = [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]];
      for (const t of tiles) {
        const isBorder = t.x === 0 || t.x === BM_COLS - 1 || t.y === 0 || t.y === BM_ROWS - 1;
        const col = palette[isBorder ? 0 : ((t.x + t.y) / 2) % palette.length];
        for (const [ox, oz] of offs) {
          dummy.position.set(t.x + ox, 0.89, t.y + oz);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
          inst.setColorAt(idx, col);
          idx++;
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.themeDecorGroup.add(inst);
    } else if (theme.decorStyle === 'snowCaps') {
      const puffGeo = new THREE.SphereGeometry(0.38, 12, 8);
      const puffMat = new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0x8bc8ff, emissiveIntensity: 0.25, roughness: 0.72 });
      const puffs = new THREE.InstancedMesh(puffGeo, puffMat, tiles.length);
      tiles.forEach((t, i) => {
        dummy.position.set(t.x, 0.84, t.y);
        dummy.scale.set(1.05, 0.34, 1.05);
        dummy.updateMatrix();
        puffs.setMatrixAt(i, dummy.matrix);
      });
      puffs.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(puffs);
    } else if (theme.decorStyle === 'jungleFoliage') {
      const bushGeo = new THREE.DodecahedronGeometry(0.26, 0);
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x3be05f, emissive: 0x0f5c22, emissiveIntensity: 0.45, roughness: 0.65 });
      const subset = tiles.filter((t) => (t.x + t.y) % 2 === 0);
      const bushes = new THREE.InstancedMesh(bushGeo, bushMat, subset.length);
      subset.forEach((t, i) => {
        dummy.position.set(t.x, 0.9, t.y);
        dummy.rotation.set(0.3 * i, 0.8 * i, 0);
        dummy.scale.set(1.15, 0.65, 1.15);
        dummy.updateMatrix();
        bushes.setMatrixAt(i, dummy.matrix);
      });
      bushes.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(bushes);
    } else if (theme.decorStyle === 'scifiConduits') {
      const nodeGeo = new THREE.OctahedronGeometry(0.16, 0);
      const nodeMat = new THREE.MeshStandardMaterial({ color: 0x4affdf, emissive: 0x00f5c8, emissiveIntensity: 1.5, roughness: 0.14 });
      const inner = tiles.filter((t) => t.x > 0 && t.x < BM_COLS - 1 && t.y > 0 && t.y < BM_ROWS - 1);
      const nodes = new THREE.InstancedMesh(nodeGeo, nodeMat, inner.length);
      inner.forEach((t, i) => {
        dummy.position.set(t.x, 0.96, t.y);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.set(1, 1.15, 1);
        dummy.updateMatrix();
        nodes.setMatrixAt(i, dummy.matrix);
      });
      nodes.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(nodes);
    } else if (theme.decorStyle === 'volcanoCracks') {
      const crystalGeo = new THREE.ConeGeometry(0.18, 0.36, 5);
      const crystalMat = new THREE.MeshStandardMaterial({ color: 0xffa629, emissive: 0xff4500, emissiveIntensity: 1.6, roughness: 0.25 });
      const inner = tiles.filter((t) => t.x > 0 && t.x < BM_COLS - 1 && t.y > 0 && t.y < BM_ROWS - 1);
      const vents = new THREE.InstancedMesh(crystalGeo, crystalMat, inner.length);
      inner.forEach((t, i) => {
        dummy.position.set(t.x, 0.96, t.y);
        dummy.rotation.set(0.1, i * 0.9, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        vents.setMatrixAt(i, dummy.matrix);
      });
      vents.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(vents);
    }
  }

  // === SCULPTED FULL-3D BOMBERMAN CHARACTER ===
  buildBomberman3D(p) {
    const group = new THREE.Group();
    const suitMat = new THREE.MeshStandardMaterial({
      color: p.bodyColor,
      emissive: new THREE.Color(p.bodyColor).multiplyScalar(0.18),
      roughness: 0.24,
      metalness: 0.08,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: p.accentColor,
      roughness: 0.3,
      metalness: 0.15,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xffe4c4,
      emissive: 0x543822,
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const antennaMat = new THREE.MeshStandardMaterial({
      color: p.antennaColor,
      emissive: p.antennaColor,
      emissiveIntensity: 0.55,
      roughness: 0.18,
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x101424 });

    // Torso
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), accentMat);
    torso.scale.set(1.0, 0.92, 0.9);
    torso.position.y = 0.36;
    torso.castShadow = true;
    group.add(torso);

    // Belt + Golden Buckle
    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.275, 0.28, 0.08, 18),
      new THREE.MeshStandardMaterial({ color: 0x181c2e, roughness: 0.4 })
    );
    belt.position.y = 0.28;
    group.add(belt);
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.10, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xffd838, emissive: 0x805a00, metalness: 0.5, roughness: 0.2 })
    );
    buckle.position.set(0, 0.28, 0.25);
    group.add(buckle);

    // Glossy Helmet Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), suitMat);
    head.position.y = 0.78;
    head.castShadow = true;
    group.add(head);

    // Classic Bomberman Faceplate Visor (+Z front)
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), visorMat);
    face.scale.set(1.02, 0.78, 0.55);
    face.position.set(0, 0.77, 0.22);
    group.add(face);

    // Cute vertical classic Bomberman eyes
    const eyeGeo = new THREE.CapsuleGeometry(0.036, 0.085, 6, 10);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.095, 0.79, 0.355);
      group.add(eye);
    }

    // Iconic Spring Antenna + Glowing Ball!
    const antennaStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8), suitMat);
    antennaStem.position.set(0, 1.16, -0.06);
    antennaStem.rotation.x = -0.35;
    group.add(antennaStem);
    const antennaBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), antennaMat);
    antennaBall.position.set(0, 1.28, -0.11);
    group.add(antennaBall);

    // Animated Swinging Arms & Feet
    const handGeo = new THREE.SphereGeometry(0.105, 12, 10);
    const leftArm = new THREE.Mesh(handGeo, antennaMat);
    const rightArm = new THREE.Mesh(handGeo, antennaMat);
    leftArm.position.set(-0.34, 0.38, 0.04);
    rightArm.position.set(0.34, 0.38, 0.04);
    group.add(leftArm, rightArm);

    const footGeo = new THREE.SphereGeometry(0.125, 12, 10);
    const leftFoot = new THREE.Mesh(footGeo, antennaMat);
    const rightFoot = new THREE.Mesh(footGeo, antennaMat);
    leftFoot.scale.set(0.95, 0.72, 1.25);
    rightFoot.scale.set(0.95, 0.72, 1.25);
    leftFoot.position.set(-0.14, 0.09, 0.04);
    rightFoot.position.set(0.14, 0.09, 0.04);
    group.add(leftFoot, rightFoot);

    // Contact shadow + Skull curse aura ring
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({ map: this.radialGlowTex, color: 0x000000, transparent: true, opacity: 0.52, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;

    const curseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.52, 24),
      new THREE.MeshBasicMaterial({ color: 0xc24cff, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })
    );
    curseRing.rotation.x = -Math.PI / 2;
    curseRing.position.y = 0.05;
    curseRing.visible = false;

    this.actorGroup.add(group, shadow, curseRing);
    return { group, shadow, curseRing, leftArm, rightArm, leftFoot, rightFoot, antennaBall, yaw: 0 };
  }

  // === SCULPTED FULL-3D CLASSIC SOLO MONSTERS ===
  buildMonster3D(m) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: m.type.color,
      emissive: new THREE.Color(m.type.color).multiplyScalar(0.35),
      roughness: 0.22,
      metalness: 0.08,
    });

    if (m.type.id === 'balloom') {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.40, 22, 16), mat);
      body.position.y = 0.48;
      body.castShadow = true;
      group.add(body);
    } else if (m.type.id === 'onil') {
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.86, 16), mat);
      body.position.y = 0.46;
      body.castShadow = true;
      group.add(body);
    } else {
      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mat);
      body.position.y = 0.48;
      body.castShadow = true;
      group.add(body);
    }

    // Expressive eyes tucked cleanly onto the monster's body (zero wall clipping!)
    const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0a0d1c });
    for (const side of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), scleraMat);
      s.scale.set(0.9, 1.05, 0.72);
      s.position.set(side * 0.13, 0.55, 0.29);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), pupilMat);
      pu.position.set(side * 0.13, 0.55, 0.355);
      group.add(s, pu);
    }

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({ map: this.radialGlowTex, color: 0x000000, transparent: true, opacity: 0.48, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;

    this.actorGroup.add(group, shadow);
    return { group, shadow, yaw: 0 };
  }

  buildBomb3D(b) {
    const group = new THREE.Group();
    const bombMat = new THREE.MeshStandardMaterial({
      color: 0x1c253b,
      emissive: b.isRemote ? 0x520b20 : 0x0d1528,
      roughness: 0.18,
      metalness: 0.58,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.40, 22, 16), bombMat);
    sphere.position.y = 0.42;
    sphere.castShadow = true;
    group.add(sphere);

    // Subtle metallic equatorial rim band for strong silhouette readability
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.025, 8, 24),
      new THREE.MeshStandardMaterial({ color: b.isRemote ? 0xff4c7a : 0x6280b5, emissive: b.isRemote ? 0x660c24 : 0x1c2b4a, roughness: 0.3 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.42;
    group.add(rim);

    // Metallic fuse collar
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 0.11, 12),
      new THREE.MeshStandardMaterial({ color: b.isRemote ? 0xff2b55 : 0xdcb450, emissive: b.isRemote ? 0xff1644 : 0x4a3408, metalness: 0.65, roughness: 0.25 })
    );
    cap.position.y = 0.82;
    group.add(cap);

    // Glowing crackling spark tip
    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.125, 0),
      new THREE.MeshBasicMaterial({ color: b.isRemote ? 0xff4278 : 0xffe44d })
    );
    spark.position.set(0.06, 0.96, 0);
    group.add(spark);

    // Always-visible floor ring right around the bomb tile (even when Bomberman is standing on top of it!)
    const ringMat = new THREE.MeshBasicMaterial({
      color: b.isRemote ? 0xff4278 : 0xffbe38,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.47, 24), ringMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.032;
    group.add(floorRing);

    // Wall-clipped tactical blast-range warning cross on floor (4 reusable directional arms!)
    const crossGroup = new THREE.Group();
    const crossMat = new THREE.MeshBasicMaterial({
      color: 0xff4a24,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const armGeo = new THREE.PlaneGeometry(1, 0.28);
    armGeo.rotateX(-Math.PI / 2);
    const armCenter = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), crossMat);
    armCenter.rotation.x = -Math.PI / 2;
    armCenter.position.y = 0.028;
    const armL = new THREE.Mesh(armGeo, crossMat);
    const armR = new THREE.Mesh(armGeo, crossMat);
    const armU = new THREE.Mesh(armGeo, crossMat);
    const armD = new THREE.Mesh(armGeo, crossMat);
    armL.position.y = 0.028;
    armR.position.y = 0.028;
    armU.position.y = 0.028;
    armD.position.y = 0.028;
    crossGroup.add(armCenter, armL, armR, armU, armD);
    crossGroup.visible = false;
    group.add(crossGroup);

    this.bombGroup.add(group);
    return { group, sphere, bombMat, spark, floorRing, ringMat, crossGroup, crossMat, armL, armR, armU, armD };
  }

  rebuildDynamicBoard() {
    // Clear soft blocks, extra sudden-death blocks, actors, bombs, flames, powerups
    for (const grp of [this.softGroup, this.actorGroup, this.bombGroup, this.flameGroup, this.powerupGroup, this.fxGroup]) {
      while (grp.children.length > 0) grp.remove(grp.children[0]);
    }
    this.softMeshes.clear();
    this.extraHardMeshes.clear();
    this.playerVisuals.clear();
    this.monsterVisuals.clear();
    this.bombVisuals.clear();
    this.flameVisuals.clear();
    this.powerupVisuals.clear();
    this.debris = [];
    this.shockwaves = [];
    this.scorches = [];
    this.popups = [];

    // Build destructible soft blocks
    const softGeo = new THREE.BoxGeometry(0.90, 0.72, 0.90);
    for (let y = 1; y < BM_ROWS - 1; y++) {
      for (let x = 1; x < BM_COLS - 1; x++) {
        if (this.engine.grid[y][x] === BM_TILE.SOFT) {
          const m = new THREE.Mesh(softGeo, this.softBlockMat);
          m.position.set(x, 0.36, y);
          m.castShadow = true;
          m.receiveShadow = true;
          this.softGroup.add(m);
          this.softMeshes.set(`${x},${y}`, m);
        }
      }
    }

    // Build 3D Bomberman players
    for (const p of this.engine.players) {
      this.playerVisuals.set(p.id, this.buildBomberman3D(p));
    }

    // Build Solo monsters
    for (const m of this.engine.monsters) {
      this.monsterVisuals.set(m.id, this.buildMonster3D(m));
    }
  }

  bindEngineEvents() {
    this.engine.on('boardReset', ({ level }) => {
      this.applyThemeForLevel(level || this.engine.level);
      this.rebuildDynamicBoard();
    });

    this.engine.on('bombExploded', ({ x, y, destroyedSoft, pierce }) => {
      this.blastLight.position.set(x, 1.8, y);
      this.blastLight.color.setHex(pierce ? 0xffe44d : 0xff7b1c);
      this.blastLight.intensity = 5.5;
      this.shakeIntensity = Math.min(0.65, this.shakeIntensity + 0.35);
      this.spawnShockwave(x, y, pierce ? 0xffe44d : 0xff7b1c, 3.6, 0.38);

      // Spawn fading scorched ground blast decal on the arena floor
      const scorchMat = new THREE.MeshBasicMaterial({
        map: this.radialGlowTex,
        color: 0x0b0504,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const scorch = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 2.35), scorchMat);
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.set(x, 0.015, y);
      this.fxGroup.add(scorch);
      this.scorches.push({ mesh: scorch, life: 2.2, maxLife: 2.2 });

      for (const s of destroyedSoft) {
        const key = `${s.x},${s.y}`;
        const mesh = this.softMeshes.get(key);
        if (mesh) {
          this.softGroup.remove(mesh);
          this.softMeshes.delete(key);
        }
        this.spawnDebris(s.x, s.y);
      }
    });

    this.engine.on('hardBlockDrop', ({ x, y }) => {
      const key = `${x},${y}`;
      const soft = this.softMeshes.get(key);
      if (soft) {
        this.softGroup.remove(soft);
        this.softMeshes.delete(key);
      }
      if (!this.extraHardMeshes.has(key)) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 0.92), this.wallBodyMat);
        m.position.set(x, 0.39, y);
        m.castShadow = true;
        m.receiveShadow = true;
        this.softGroup.add(m);
        this.extraHardMeshes.set(key, m);
        this.shakeIntensity = Math.min(0.4, this.shakeIntensity + 0.14);
      }
    });

    this.engine.on('powerupPicked', ({ x, y, label, color, isDemo }) => {
      this.spawnShockwave(x, y, new THREE.Color(color).getHex(), 2.2, 0.35);
      if (!isDemo && label) this.spawnPopup(x, y, label, color);
    });

    this.engine.on('skullCurse', ({ x, y, curse, isDemo }) => {
      this.spawnShockwave(x, y, 0xb44cff, 2.8, 0.45);
      if (!isDemo) this.spawnPopup(x, y, curse, '#d87aff');
    });

    this.engine.on('monsterKilled', ({ x, y, points, isDemo }) => {
      this.spawnDebris(x, y, 0xff9438);
      if (!isDemo) this.spawnPopup(x, y, `+${points}`, '#ffe44d');
    });

    this.engine.on('playerDied', ({ player, x, y, isDemo }) => {
      const isHuman = Boolean(player?.isHuman);
      const accentHex = player?.accentColor ?? 0xff3b4e;
      const bodyHex = player?.bodyColor ?? 0xffffff;

      // Heavy dramatic camera shake & bright fiery flash
      this.shakeIntensity = Math.min(0.95, this.shakeIntensity + (isHuman ? 0.85 : 0.48));
      this.blastLight.position.set(x, 2.4, y);
      this.blastLight.color.setHex(isHuman ? 0xff2a3a : accentHex);
      this.blastLight.intensity = isHuman ? 8.0 : 5.5;

      // Two staggered expanding shockwave rings
      this.spawnShockwave(x, y, 0xfff0a6, 3.2, 0.36);
      this.spawnShockwave(x, y, isHuman ? 0xff2a3a : accentHex, 5.0, 0.55);

      // 26-particle radial ember, gold star & suit-colored shard burst
      this.spawnDeathBurst(x, y, bodyHex, accentHex);

      // Bold floating arcade KO callout
      if (!isDemo) {
        const label = isHuman ? 'K.O.!' : `${player?.name || 'RIVAL'} OUT!`;
        this.spawnPopup(x, y, label, isHuman ? '#ff3b4e' : '#ffe229');
      }

      // Full-screen crimson edge flash when Human Player 1 is knocked out
      if (isHuman && !isDemo) {
        const appEl = document.getElementById('app');
        if (appEl) {
          appEl.classList.remove('bm-ko-flash');
          void appEl.offsetWidth;
          appEl.classList.add('bm-ko-flash');
          if (this._koFlashTimer) clearTimeout(this._koFlashTimer);
          this._koFlashTimer = setTimeout(() => {
            appEl.classList.remove('bm-ko-flash');
            this._koFlashTimer = null;
          }, 420);
        }
      }
    });
  }

  spawnDeathBurst(x, z, bodyColor, accentColor) {
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const colors = [bodyColor, accentColor, 0xffdf38, 0xff5a26, 0xffffff];
    for (let i = 0; i < 26; i++) {
      const col = colors[i % colors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: i % 2 === 0 ? 0.65 : 0.25,
        roughness: 0.3,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const sc = 0.65 + Math.random() * 0.85;
      mesh.scale.setScalar(sc);
      mesh.position.set(x + (Math.random() - 0.5) * 0.35, 0.65 + Math.random() * 0.35, z + (Math.random() - 0.5) * 0.35);
      const a = (i / 26) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 2.8 + Math.random() * 4.8;
      this.fxGroup.add(mesh);
      this.debris.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 4.8 + Math.random() * 4.2,
        vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 18,
        ry: (Math.random() - 0.5) * 18,
        life: 0.88,
        maxLife: 0.88,
      });
    }
  }

  spawnDebris(x, z, colorOverride = null) {
    const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const col = colorOverride || this.softBlockMat.color.getHex();
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.4, 0.45, z + (Math.random() - 0.5) * 0.4);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 3.2;
      this.fxGroup.add(mesh);
      this.debris.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 3.5 + Math.random() * 3.0,
        vz: Math.sin(a) * spd,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        life: 0.55,
        maxLife: 0.55,
      });
    }
  }

  spawnShockwave(x, z, colorHex, maxScale, duration) {
    const geo = new THREE.RingGeometry(0.26, 0.44, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.06, z);
    this.fxGroup.add(mesh);
    this.shockwaves.push({ mesh, maxScale, age: 0, duration });
  }

  spawnPopup(x, z, text, color) {
    const tex = createPopupTexture(text, color);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.0, 1.0, 1);
    sprite.position.set(x, 1.45, z);
    sprite.renderOrder = 25;
    this.fxGroup.add(sprite);
    this.popups.push({ sprite, age: 0, duration: 0.95 });
  }

  cycleCameraMode() {
    this.cameraModeIndex = (this.cameraModeIndex + 1) % BM_CAMERA_MODES.length;
    return BM_CAMERA_MODES[this.cameraModeIndex];
  }

  getCameraMode() {
    return BM_CAMERA_MODES[this.cameraModeIndex];
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  update(dt) {
    this.time += dt;
    this.blastLight.intensity *= Math.exp(-10 * dt);

    this.updateWeather(dt);
    this.updatePlayersVisuals(dt);
    this.updateMonstersVisuals(dt);
    this.updateBombsVisuals();
    this.updateFlamesVisuals();
    this.updatePowerupsVisuals();
    this.updateExitDoor();
    this.updateFx(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);
  }

  updateWeather(dt) {
    const pos = this.ambGeo.attributes.position;
    const style = this.currentTheme.particleStyle;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const seed = this.ambSeeds[i];
      if (style === 'snowfall') {
        y -= dt * (1.8 + (i % 4) * 0.4);
        x += Math.sin(this.time * 1.4 + seed) * dt * 0.6;
        if (y < 0) y = 10.5;
      } else if (style === 'embers' || style === 'cyberData') {
        y += dt * (1.4 + (i % 4) * 0.45);
        if (y > 10.5) y = 0.2;
      } else if (style === 'fireflies') {
        y = 1.4 + Math.sin(this.time * 1.5 + seed) * 0.9;
        x += Math.sin(this.time * 0.8 + seed) * dt * 0.45;
      } else {
        y += Math.sin(this.time * 0.5 + seed) * dt * 0.12;
      }
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }

  updatePlayersVisuals(dt) {
    for (const p of this.engine.players) {
      const vis = this.playerVisuals.get(p.id);
      if (!vis) continue;

      if (!p.alive) {
        const t = p.deathTimer;
        vis.group.visible = t < 0.96;
        vis.shadow.visible = t < 0.88;
        vis.curseRing.visible = false;
        const arcY = Math.sin(t * Math.PI) * 2.5 + t * 0.85;
        vis.group.position.set(p.x, arcY, p.y);
        vis.group.rotation.set(t * Math.PI * 3.5, vis.yaw + t * Math.PI * 6, 0);
        const popScale = t < 0.72
          ? 1 + Math.sin(t * Math.PI) * 0.22
          : Math.max(0.01, (1 - (t - 0.72) / 0.24) * 1.12);
        vis.group.scale.setScalar(popScale);
        continue;
      }

      // Blink cleanly during respawn invulnerability
      const blinkHide = p.invulnTimer > 0 && Math.floor(this.time * 16) % 2 === 0;
      vis.group.visible = !blinkHide;
      vis.shadow.visible = !blinkHide;

      const stride = p.moving ? Math.sin(p.animTime * 16) : 0;
      const celebrating = (
        this.engine.state === BM_STATE.ROUND_OVER ||
        this.engine.state === BM_STATE.STAGE_CLEAR ||
        this.engine.state === BM_STATE.MATCH_OVER
      );
      const winHop = celebrating
        ? Math.abs(Math.sin(this.time * 9)) * 0.42
        : 0;
      const bounce = p.moving ? Math.abs(Math.sin(p.animTime * 16)) * 0.08 : 0;

      vis.group.position.set(p.x, bounce + winHop, p.y);
      vis.group.scale.setScalar(1);
      vis.shadow.position.set(p.x, 0.02, p.y);

      // Face the camera directly while celebrating so Bomberman's face is always visible
      let targetYaw = vis.yaw;
      if (celebrating) {
        targetYaw = Math.atan2(this.camera.position.x - p.x, this.camera.position.z - p.y);
      } else if (p.facing === BM_DIR.DOWN) targetYaw = 0;
      else if (p.facing === BM_DIR.RIGHT) targetYaw = Math.PI / 2;
      else if (p.facing === BM_DIR.UP) targetYaw = Math.PI;
      else if (p.facing === BM_DIR.LEFT) targetYaw = -Math.PI / 2;

      let diff = targetYaw - vis.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      vis.yaw += diff * (1 - Math.exp(-26 * dt));
      vis.group.rotation.set(0, vis.yaw, 0);

      // Swing arms & feet + bouncy antenna (raise cheering arms during celebration hops!)
      const armY = celebrating ? 0.44 + winHop * 0.72 : 0.38;
      vis.leftFoot.position.z = 0.04 + stride * 0.14;
      vis.rightFoot.position.z = 0.04 - stride * 0.14;
      vis.leftArm.position.y = armY;
      vis.rightArm.position.y = armY;
      vis.leftArm.position.z = 0.04 - stride * 0.12;
      vis.rightArm.position.z = 0.04 + stride * 0.12;
      vis.antennaBall.position.y = 1.28 + Math.sin(p.animTime * 12) * 0.03;

      // Skull curse aura indicator
      vis.curseRing.visible = Boolean(p.curse);
      if (p.curse) {
        vis.curseRing.position.set(p.x, 0.05, p.y);
        vis.curseRing.scale.setScalar(1 + Math.sin(this.time * 12) * 0.14);
      }
    }
  }

  updateMonstersVisuals(dt) {
    for (const m of this.engine.monsters) {
      const vis = this.monsterVisuals.get(m.id);
      if (!vis) continue;
      vis.group.visible = m.alive;
      vis.shadow.visible = m.alive;
      if (!m.alive) continue;

      const t = m.animTime;
      const isMoving = m.dir !== BM_DIR.NONE;

      // Distinct playful 3D movement personality per monster type!
      let hop = 0;
      let sx = 1;
      let sy = 1;
      let tiltX = 0;
      let tiltZ = 0;

      if (m.type.id === 'balloom') {
        // Cheerful rhythmic bouncy balloon with squash-and-stretch!
        const wave = Math.sin(t * 7.5);
        hop = Math.max(0, wave) * 0.24;
        const stretch = wave > 0 ? wave * 0.12 : wave * 0.10;
        sy = 1 + stretch;
        sx = 1 - stretch * 0.5;
        tiltZ = isMoving ? Math.cos(t * 7.5) * 0.12 : 0;
      } else if (m.type.id === 'onil') {
        // Playful wobbling chase glide leaning into turns!
        hop = 0.05 + Math.abs(Math.sin(t * 9.5)) * 0.12;
        tiltZ = Math.sin(t * 9.5) * 0.16;
        tiltX = isMoving ? 0.14 : 0;
      } else {
        // Minvo: aggressive pulsing hunter that surges forward when dashing!
        const rate = m.dashActive ? 18 : 11;
        hop = 0.08 + Math.abs(Math.sin(t * rate)) * (m.dashActive ? 0.22 : 0.14);
        const pulse = 1 + Math.sin(t * rate) * (m.dashActive ? 0.12 : 0.06);
        sx = pulse;
        sy = 1 / Math.sqrt(pulse);
        tiltX = m.dashActive ? 0.28 : (isMoving ? 0.12 : 0);
      }

      vis.group.position.set(m.x, hop, m.y);
      vis.group.scale.set(sx, sy, sx);
      vis.shadow.position.set(m.x, 0.02, m.y);
      vis.shadow.scale.setScalar(Math.max(0.6, 1 - hop * 0.9));

      let targetYaw = vis.yaw;
      if (m.dir === BM_DIR.DOWN) targetYaw = 0;
      else if (m.dir === BM_DIR.RIGHT) targetYaw = Math.PI / 2;
      else if (m.dir === BM_DIR.UP) targetYaw = Math.PI;
      else if (m.dir === BM_DIR.LEFT) targetYaw = -Math.PI / 2;
      let diff = targetYaw - vis.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      vis.yaw += diff * (1 - Math.exp(-18 * dt));
      vis.group.rotation.order = 'YXZ';
      vis.group.rotation.set(tiltX, vis.yaw, tiltZ);
    }
  }

  updateBombsVisuals() {
    const activeIds = new Set(this.engine.bombs.map((b) => b.id));
    for (const [id, vis] of this.bombVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.bombGroup.remove(vis.group);
        this.bombVisuals.delete(id);
      }
    }

    for (const b of this.engine.bombs) {
      let vis = this.bombVisuals.get(b.id);
      if (!vis) {
        vis = this.buildBomb3D(b);
        this.bombVisuals.set(b.id, vis);
      }
      vis.group.position.set(b.x, 0, b.y);
      const urgent = b.isRemote ? b.timer < 1.5 : b.timer < 0.75;
      const pulseFreq = urgent ? 24 : b.isRemote ? 6 : 9;
      const pulseAmp = urgent ? 0.16 : 0.07;
      const sc = 1 + Math.sin(this.time * pulseFreq) * pulseAmp;
      vis.sphere.scale.set(sc, 1 / Math.sqrt(sc), sc);
      if (urgent) {
        const flash = Math.floor(this.time * 18) % 2 === 0;
        vis.bombMat.emissive.setHex(flash ? 0xcc2200 : 0x330800);
        vis.ringMat.color.setHex(flash ? 0xff3b24 : 0xffe048);
        vis.ringMat.opacity = 0.92;
        vis.crossGroup.visible = true;
        vis.crossMat.color.setHex(b.pierce ? 0xffe94d : flash ? 0xff3b24 : 0xff8a24);
        vis.crossMat.opacity = flash ? 0.52 : 0.30;

        // Ray-step outward up to b.range along each cardinal direction, clipping cleanly against HARD/SOFT blocks!
        const bx = Math.round(b.x);
        const by = Math.round(b.y);
        const rayLen = (dx, dy) => {
          let steps = 0;
          for (let i = 1; i <= b.range; i++) {
            const tx = bx + dx * i;
            const ty = by + dy * i;
            if (tx < 0 || tx >= BM_COLS || ty < 0 || ty >= BM_ROWS) break;
            const t = this.engine.grid[ty]?.[tx];
            if (t === BM_TILE.HARD) break;
            steps = i;
            if (t === BM_TILE.SOFT && !b.pierce) break;
          }
          return steps;
        };
        const lL = rayLen(-1, 0);
        const lR = rayLen(1, 0);
        const lU = rayLen(0, -1);
        const lD = rayLen(0, 1);

        vis.armL.visible = lL > 0;
        vis.armL.scale.set(Math.max(0.01, lL), 1, 1);
        vis.armL.position.set(-lL * 0.5 - 0.15, 0.028, 0);
        vis.armR.visible = lR > 0;
        vis.armR.scale.set(Math.max(0.01, lR), 1, 1);
        vis.armR.position.set(lR * 0.5 + 0.15, 0.028, 0);
        vis.armU.visible = lU > 0;
        vis.armU.rotation.set(0, Math.PI / 2, 0);
        vis.armU.scale.set(Math.max(0.01, lU), 1, 1);
        vis.armU.position.set(0, 0.028, -lU * 0.5 - 0.15);
        vis.armD.visible = lD > 0;
        vis.armD.rotation.set(0, Math.PI / 2, 0);
        vis.armD.scale.set(Math.max(0.01, lD), 1, 1);
        vis.armD.position.set(0, 0.028, lD * 0.5 + 0.15);
      } else {
        vis.bombMat.emissive.setHex(b.isRemote ? 0x520b20 : 0x0d1528);
        vis.ringMat.color.setHex(b.isRemote ? 0xff4278 : 0xffbe38);
        vis.ringMat.opacity = 0.55 + Math.sin(this.time * 8) * 0.18;
        vis.crossGroup.visible = false;
      }
      vis.spark.rotation.y = this.time * 12;
      vis.spark.scale.setScalar(0.8 + Math.sin(this.time * 32) * 0.35);
    }
  }

  updateFlamesVisuals() {
    const activeIds = new Set(this.engine.flames.map((f) => f.id));
    for (const [id, mesh] of this.flameVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.flameGroup.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        this.flameVisuals.delete(id);
      }
    }

    for (const f of this.engine.flames) {
      let mesh = this.flameVisuals.get(f.id);
      if (!mesh) {
        const geo = f.isCenter
          ? new THREE.SphereGeometry(0.46, 14, 12)
          : new THREE.BoxGeometry(
              f.dirName === 'left' || f.dirName === 'right' ? 1.02 : 0.62,
              0.58,
              f.dirName === 'up' || f.dirName === 'down' ? 1.02 : 0.62
            );
        const mat = new THREE.MeshBasicMaterial({
          color: f.pierce ? 0xffe94d : 0xff7b1c,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(f.x, 0.38, f.y);
        this.flameGroup.add(mesh);
        this.flameVisuals.set(f.id, mesh);
      }
      const ratio = Math.max(0, f.timer / f.maxTimer);
      mesh.material.opacity = ratio * 0.95;
      mesh.scale.setScalar(0.65 + ratio * 0.5);
    }
  }

  updatePowerupsVisuals() {
    const activeIds = new Set(this.engine.powerups.map((p) => p.id));
    for (const [id, vis] of this.powerupVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.powerupGroup.remove(vis.group);
        this.powerupVisuals.delete(id);
      }
    }

    for (const pu of this.engine.powerups) {
      let vis = this.powerupVisuals.get(pu.id);
      if (!vis) {
        const group = new THREE.Group();
        const tex = this.powerupTextures.get(pu.type);
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.70, 0.70, 0.22),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.18, emissive: 0x303030 })
        );
        box.position.y = 0.50;
        const glow = new THREE.Mesh(
          new THREE.PlaneGeometry(1.3, 1.3),
          new THREE.MeshBasicMaterial({
            map: this.radialGlowTex,
            color: POWERUP_META[pu.type]?.color || '#ffffff',
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        glow.rotation.x = -Math.PI / 2;
        glow.position.y = 0.03;
        group.add(box, glow);
        this.powerupGroup.add(group);
        vis = { group, box };
        this.powerupVisuals.set(pu.id, vis);
      }
      vis.group.position.set(pu.x, 0, pu.y);
      vis.box.rotation.y = this.time * 2.4 + pu.x;
      vis.box.position.y = 0.50 + Math.sin(this.time * 5 + pu.y) * 0.09;
    }
  }

  updateExitDoor() {
    // Update grid-tile alignment reticles for every alive human player
    if (this.playerReticles) {
      const isPlaying = this.engine.state === BM_STATE.PLAYING;
      for (const [id, ret] of this.playerReticles.entries()) {
        const pl = this.engine.players.find((p) => p.id === id);
        const showRet = Boolean(pl && pl.alive && pl.isHuman && isPlaying);
        ret.visible = showRet;
        if (showRet) {
          ret.position.set(Math.round(pl.x), 0.025, Math.round(pl.y));
        }
      }
    }

    // Sudden Death next-tile warning flash
    if (this.sdWarningMesh) {
      const showSd = this.engine.suddenDeathActive && this.engine.sdIndex < this.engine.sdSpiral.length - 12;
      this.sdWarningMesh.visible = showSd;
      if (showSd) {
        const nextT = this.engine.sdSpiral[this.engine.sdIndex];
        this.sdWarningMesh.position.set(nextT.x, 0.03, nextT.y);
        this.sdWarningMesh.material.opacity = 0.35 + Math.abs(Math.sin(this.time * 16)) * 0.45;
      }
    }

    const door = this.engine.exitDoor;
    if (!door || !door.revealed) {
      this.exitMesh.visible = false;
      return;
    }
    this.exitMesh.visible = true;
    this.exitMesh.position.set(door.x, 0, door.y);
    if (door.open) {
      this.exitCoreMat.color.setHex(0x66ff9e);
      this.exitCoreMat.emissive.setHex(0x1ce668);
      this.exitCoreMat.emissiveIntensity = 1.8 + Math.sin(this.time * 8) * 0.45;
      this.exitBeacon.visible = true;
      this.exitBeacon.material.opacity = 0.22 + Math.sin(this.time * 6) * 0.12;
    } else {
      this.exitCoreMat.color.setHex(0xffc938);
      this.exitCoreMat.emissive.setHex(0x9e6600);
      this.exitCoreMat.emissiveIntensity = 0.9;
      this.exitBeacon.visible = false;
    }
  }

  updateFx(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.fxGroup.remove(d.mesh);
        d.mesh.material.dispose();
        this.debris.splice(i, 1);
        continue;
      }
      d.vy -= 14 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y = Math.max(0.08, d.mesh.position.y + d.vy * dt);
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      const r = d.life / d.maxLife;
      d.mesh.material.opacity = r;
      d.mesh.scale.setScalar(0.4 + r * 0.6);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.age += dt;
      if (s.age >= s.duration) {
        this.fxGroup.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = s.age / s.duration;
      s.mesh.scale.setScalar(0.5 + (1 - (1 - t) * (1 - t)) * s.maxScale);
      s.mesh.material.opacity = (1 - t) * 0.85;
    }

    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i];
      sc.life -= dt;
      if (sc.life <= 0) {
        this.fxGroup.remove(sc.mesh);
        sc.mesh.geometry.dispose();
        sc.mesh.material.dispose();
        this.scorches.splice(i, 1);
        continue;
      }
      sc.mesh.material.opacity = (sc.life / sc.maxLife) * 0.68;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      if (pop.age >= pop.duration) {
        this.fxGroup.remove(pop.sprite);
        pop.sprite.material.map.dispose();
        pop.sprite.material.dispose();
        this.popups.splice(i, 1);
        continue;
      }
      const t = pop.age / pop.duration;
      pop.sprite.position.y += dt * 1.4;
      pop.sprite.material.opacity = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
    }
  }

  updateCamera(dt) {
    const mode = BM_CAMERA_MODES[this.cameraModeIndex].id;
    const aspect = this.camera.aspect || 1;
    const isPortrait = aspect < 0.95;
    const cx = (BM_COLS - 1) / 2;
    const cz = (BM_ROWS - 1) / 2;
    const aliveHumans = this.engine.players.filter((p) => p.isHuman && p.alive);
    const focusPlayer = aliveHumans[0] || this.engine.players[0] || { x: cx, y: cz };
    const effectiveMode = (mode === 'follow' && this.engine.multiMode && aliveHumans.length >= 2)
      ? 'arena'
      : mode;

    const desiredTarget = new THREE.Vector3();
    const desiredPos = new THREE.Vector3();

    if (effectiveMode === 'arena') {
      // Standard tilted isometric view framing the entire 15x13 arena cleanly!
      desiredTarget.set(cx, 0.2, cz + 0.3);
      const fit = isPortrait ? Math.max(1.32, 1.15 / aspect) : Math.max(1.0, 1.42 / Math.max(aspect, 0.8));
      desiredPos.set(cx, 18.2 * fit, cz + 12.8 * fit);
    } else if (effectiveMode === 'follow') {
      const tx = THREE.MathUtils.clamp(focusPlayer.x, 3, BM_COLS - 4);
      const tz = THREE.MathUtils.clamp(focusPlayer.y, 3, BM_ROWS - 4);
      desiredTarget.set(tx, 0.35, tz);
      const z = isPortrait ? 1.2 : 1.0;
      desiredPos.set(tx + 3.0 * z, 11.8 * z, tz + 10.6 * z);
    } else {
      // 45° Diamond Isometric showing the arena cleanly
      desiredTarget.set(cx, 0.2, cz);
      const fit = isPortrait ? 1.45 : 1.08;
      desiredPos.set(cx + 12.2 * fit, 16.5 * fit, cz + 12.2 * fit);
    }

    const smooth = 1 - Math.exp(-7.5 * dt);
    this.camCurrentPos.lerp(desiredPos, smooth);
    this.camCurrentTarget.lerp(desiredTarget, smooth);

    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.002) {
      sx = (Math.random() - 0.5) * this.shakeIntensity * 0.9;
      sy = (Math.random() - 0.5) * this.shakeIntensity * 0.9;
      this.shakeIntensity *= Math.exp(-10 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(this.camCurrentPos.x + sx, this.camCurrentPos.y + sy, this.camCurrentPos.z);
    this.camera.lookAt(this.camCurrentTarget);
  }

  dispose() {
    for (const tex of this.floorTextures.values()) tex.dispose();
    for (const tex of this.wallTextures.values()) tex.dispose();
    for (const tex of this.wallBumpTextures.values()) tex.dispose();
    for (const tex of this.softBlockTextures.values()) tex.dispose();
    for (const tex of this.powerupTextures.values()) tex.dispose();
    this.softBlockTex?.dispose?.();
    this.radialGlowTex?.dispose?.();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
