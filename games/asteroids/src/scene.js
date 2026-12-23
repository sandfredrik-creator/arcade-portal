// High-Craft 3D Isometric Asteroids Renderer (Three.js)
// Sculpted delta starfighter, 5 faceted crater-textured & edge-lit asteroid meshes,
// rotating 3D UFO saucer, glowing toroidal space-grid arena, 6 sector themes & 3 iso cameras.

import * as THREE from '../../../shared/vendor/three.module.min.js';
import {
  AST_H,
  AST_HALF_H,
  AST_HALF_W,
  AST_RADIUS,
  AST_SIZE,
  AST_STATE,
  AST_THEMES,
  AST_W,
  UFO_TYPE,
  getAstThemeForWave,
} from './constants.js';
import { createPopupTexture } from '../../../shared/render/popup.js';

export const AST_CAMERA_MODES = [
  { id: 'arena', label: 'ISO ARENA' },
  { id: 'follow', label: 'ISO FOLLOW' },
  { id: 'diamond', label: '45° DIAMOND' },
];

function createSectorGridCanvas(theme) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.clearRect(0, 0, 512, 512);
  ctx.fillStyle = 'rgba(6, 12, 28, 0.42)';
  ctx.fillRect(0, 0, 512, 512);

  const step = 64;
  ctx.strokeStyle = theme.gridLine;
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }

  ctx.fillStyle = theme.gridNode;
  for (let y = 0; y <= 512; y += step) {
    for (let x = 0; x <= 512; x += step) {
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }
  return c;
}

function createAsteroidTextureCanvas(theme) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = theme.rockBase;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle mineral mottling
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect((i * 53) % 240, (i * 97) % 240, 14 + (i % 18), 10 + (i % 16));
  }

  // Impact craters with bright rim highlights
  for (let i = 0; i < 16; i++) {
    const cx = 24 + ((i * 67) % 208);
    const cy = 24 + ((i * 113) % 208);
    const r = 10 + (i % 4) * 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = theme.rockCrater;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.stroke();
  }

  // Glowing mineral fissure veins
  ctx.strokeStyle = theme.rockVein;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(16, 48); ctx.lineTo(78, 92); ctx.lineTo(148, 76); ctx.lineTo(222, 132);
  ctx.moveTo(78, 92); ctx.lineTo(64, 184); ctx.lineTo(136, 232);
  ctx.stroke();
  ctx.globalAlpha = 1;
  return c;
}

function createAsteroidBumpCanvas() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 16; i++) {
    const cx = 24 + ((i * 67) % 208);
    const cy = 24 + ((i * 113) % 208);
    const r = 10 + (i % 4) * 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
    ctx.fillStyle = '#d4d4d4';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
    ctx.fillStyle = '#383838';
    ctx.fill();
  }
  return c;
}

function createNebulaBackdropCanvas() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  const blobs = [
    [150, 170, 190, 'rgba(155, 62, 255, 0.42)'],
    [350, 320, 210, 'rgba(42, 165, 255, 0.36)'],
    [260, 240, 160, 'rgba(255, 82, 190, 0.24)'],
  ];
  for (const [bx, by, r, col] of blobs) {
    const g = ctx.createRadialGradient(bx, by, 10, bx, by, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  }
  return c;
}

function createGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.36)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Create sculpted craggy polyhedral 3D asteroid geometry + matching crisp wireframe edges
function buildCraggyAsteroidVariant(seed) {
  const geo = new THREE.IcosahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  // Quantize vertex positions so coincident seam vertices displace identically!
  const cache = new Map();
  const hash = (x, y, z) => {
    const key = `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;
    if (cache.has(key)) return cache.get(key);
    const n = Math.sin(x * 3.1 + seed * 1.7) * Math.cos(y * 2.9 - seed * 2.3) +
              Math.sin(z * 3.7 + seed * 3.1) * 0.65;
    const scale = 0.80 + (n * 0.5 + 0.5) * 0.36;
    cache.set(key, scale);
    return scale;
  };

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const s = hash(x, y, z);
    // Slightly flatten Y for bold isometric silhouette readability
    pos.setXYZ(i, x * s, y * s * 0.82, z * s);
  }
  geo.computeVertexNormals();
  const edges = new THREE.EdgesGeometry(geo, 16);
  return { geo, edges };
}

export class AsteroidsScene {
  constructor(container, engine) {
    this.container = container;
    this.engine = engine;
    this.cameraModeIndex = 0; // Default: ISO ARENA
    this.themeOverrideIndex = null;
    this.currentTheme = getAstThemeForWave(1);

    this.time = 0;
    this.shakeIntensity = 0;
    this.camCurrentPos = new THREE.Vector3(0, 26, 22);
    this.camCurrentTarget = new THREE.Vector3(0, 0, 0);

    this.gridTextures = new Map();
    this.rockTextures = new Map();
    this.rockBumpTex = new THREE.CanvasTexture(createAsteroidBumpCanvas());
    this.glowTex = createGlowTexture();

    this.asteroidVariants = [];
    for (let i = 0; i < 5; i++) {
      this.asteroidVariants.push(buildCraggyAsteroidVariant(i + 1));
    }

    this.asteroidMeshes = new Map();
    this.bulletMeshes = new Map();
    this.ufoBulletMeshes = new Map();
    this.particles = [];
    this.shockwaves = [];
    this.fireballs = [];
    this.popups = [];

    this.initRenderer();
    this.initLights();
    this.buildSpaceArena();
    this.buildShip3D();
    this.buildUfo3D();
    this.applyTheme(this.currentTheme);
    this.bindEngineEvents();
    this.resize();
  }

  initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040714);
    this.scene.fog = new THREE.FogExp2(0x040714, 0.011);

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.2, 160);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    this.container.appendChild(this.renderer.domElement);
  }

  initLights() {
    this.ambientLight = new THREE.AmbientLight(0x4f6ec8, 0.95);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x98c8ff, 0x090f28, 0.72);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xd8ecff, 1.45);
    this.dirLight.position.set(14, 28, 18);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    const d = 22;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    // Dynamic glowing light carried by the hero starfighter!
    this.shipLight = new THREE.PointLight(0x4eeeff, 2.2, 9.5, 1.5);
    this.shipLight.position.set(0, 1.2, 0);
    this.scene.add(this.shipLight);

    // Dynamic explosion flash light!
    this.blastLight = new THREE.PointLight(0xff8c38, 0, 14, 1.4);
    this.blastLight.position.set(0, 1.8, 0);
    this.scene.add(this.blastLight);
  }

  getGridTexture(theme) {
    if (this.gridTextures.has(theme.id)) return this.gridTextures.get(theme.id);
    const tex = new THREE.CanvasTexture(createSectorGridCanvas(theme));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(AST_W / 4, AST_H / 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.gridTextures.set(theme.id, tex);
    return tex;
  }

  getRockTexture(theme) {
    if (this.rockTextures.has(theme.id)) return this.rockTextures.get(theme.id);
    const tex = new THREE.CanvasTexture(createAsteroidTextureCanvas(theme));
    tex.colorSpace = THREE.SRGBColorSpace;
    this.rockTextures.set(theme.id, tex);
    return tex;
  }

  buildSpaceArena() {
    // Deep multi-layer 3D starfield
    const starCount = 340;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 86;
      starPos[i * 3 + 1] = -2.5 - Math.random() * 18;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 68;
    }
    this.starGeo = new THREE.BufferGeometry();
    this.starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0x9ac8ff, size: 0.22, transparent: true, opacity: 0.8 });
    this.starField = new THREE.Points(this.starGeo, this.starMat);
    this.scene.add(this.starField);

    // Deep-Space Volumetric Cosmic Nebula Plane far beneath the orbital grid
    this.nebulaTex = new THREE.CanvasTexture(createNebulaBackdropCanvas());
    this.nebulaTex.colorSpace = THREE.SRGBColorSpace;
    this.nebulaMat = new THREE.MeshBasicMaterial({
      map: this.nebulaTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const nebulaPlane = new THREE.Mesh(new THREE.PlaneGeometry(95, 78), this.nebulaMat);
    nebulaPlane.rotation.x = -Math.PI / 2;
    nebulaPlane.position.y = -11.5;
    this.scene.add(nebulaPlane);

    // Floating isometric space-grid plane beneath the action plane (gives instant 3D spatial depth!)
    this.gridMat = new THREE.MeshStandardMaterial({
      map: this.getGridTexture(this.currentTheme),
      transparent: true,
      opacity: 0.92,
      roughness: 0.55,
      metalness: 0.25,
    });
    const gridPlane = new THREE.Mesh(new THREE.PlaneGeometry(AST_W, AST_H), this.gridMat);
    gridPlane.rotation.x = -Math.PI / 2;
    gridPlane.position.y = -0.75;
    gridPlane.receiveShadow = true;
    this.scene.add(gridPlane);

    // Glowing toroidal sector boundary rails (4 thin glowing neon beams + corner pylons)
    this.borderMat = new THREE.MeshStandardMaterial({
      color: 0xe85cff,
      emissive: 0xb024d4,
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.4,
    });
    const railT = 0.14;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(AST_W + railT, railT, railT), this.borderMat);
    topRail.position.set(0, -0.70, -AST_HALF_H);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(AST_W + railT, railT, railT), this.borderMat);
    botRail.position.set(0, -0.70, AST_HALF_H);
    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(railT, railT, AST_H + railT), this.borderMat);
    leftRail.position.set(-AST_HALF_W, -0.70, 0);
    const rightRail = new THREE.Mesh(new THREE.BoxGeometry(railT, railT, AST_H + railT), this.borderMat);
    rightRail.position.set(AST_HALF_W, -0.70, 0);
    this.scene.add(topRail, botRail, leftRail, rightRail);

    // Corner beacons
    const beaconGeo = new THREE.OctahedronGeometry(0.28, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const b = new THREE.Mesh(beaconGeo, this.borderMat);
        b.position.set(sx * AST_HALF_W, -0.52, sz * AST_HALF_H);
        this.scene.add(b);
      }
    }

    // Shared asteroid materials (updated per theme!)
    this.rockMat = new THREE.MeshStandardMaterial({
      map: this.getRockTexture(this.currentTheme),
      bumpMap: this.rockBumpTex,
      bumpScale: 0.08,
      color: 0x8ea6cc,
      emissive: 0x162448,
      emissiveIntensity: 0.55,
      roughness: 0.58,
      metalness: 0.18,
      flatShading: true,
    });
    this.rockEdgeMat = new THREE.LineBasicMaterial({
      color: 0x62e8ff,
      transparent: true,
      opacity: 0.46,
    });

    // Dynamic entity groups
    this.asteroidGroup = new THREE.Group();
    this.bulletGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.asteroidGroup, this.bulletGroup, this.fxGroup);
  }

  buildShip3D() {
    // Sleek sculpted 3D delta-wing arcade starfighter (+X = forward nose in local space, matching angle 0!)
    const root = new THREE.Group();
    const hull = new THREE.Group();

    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xf0f6ff,
      emissive: 0x1e2c4d,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.55,
    });
    const wingTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe85cff,
      emissive: 0x9c1ec8,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      metalness: 0.35,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x4ef4ff,
      emissive: 0x18c4ff,
      emissiveIntensity: 1.15,
      roughness: 0.12,
      metalness: 0.25,
    });

    // Main sharp fuselage cone pointing along +X
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.48, 4), whiteMat);
    nose.rotation.z = -Math.PI / 2;
    nose.rotation.x = Math.PI / 4;
    nose.scale.set(1.0, 1.0, 0.52);
    nose.position.set(0.14, 0.04, 0);
    nose.castShadow = true;
    hull.add(nose);

    // Swept delta wings (extruded sleek wedge)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0.45, 0);
    wingShape.lineTo(-0.56, 0.72);
    wingShape.lineTo(-0.68, 0.62);
    wingShape.lineTo(-0.42, 0.14);
    wingShape.lineTo(-0.42, -0.14);
    wingShape.lineTo(-0.68, -0.62);
    wingShape.lineTo(-0.56, -0.72);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);
    const wings = new THREE.Mesh(wingGeo, whiteMat);
    wings.position.y = 0.04;
    wings.castShadow = true;
    hull.add(wings);

    // Wingtip neon laser pods
    const podGeo = new THREE.BoxGeometry(0.42, 0.12, 0.12);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, wingTrimMat);
      pod.position.set(-0.34, 0.02, side * 0.56);
      hull.add(pod);
    }

    // Glowing cockpit canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), canopyMat);
    canopy.scale.set(1.45, 0.68, 0.72);
    canopy.position.set(0.08, 0.18, 0);
    hull.add(canopy);

    // Vertical tail stabilizer fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.06), wingTrimMat);
    fin.position.set(-0.36, 0.20, 0);
    hull.add(fin);

    // Animated aft plasma thruster flame cone
    this.thrusterMat = new THREE.MeshBasicMaterial({
      color: 0x4ef6ff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const flameGeo = new THREE.ConeGeometry(0.18, 0.85, 10);
    flameGeo.rotateZ(Math.PI / 2);
    this.shipFlame = new THREE.Mesh(flameGeo, this.thrusterMat);
    this.shipFlame.position.set(-0.92, 0.02, 0);
    this.shipFlame.visible = false;
    hull.add(this.shipFlame);

    // Spawn invulnerability translucent energy shield
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: 0x52f2ff,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
    });
    this.shipShield = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), this.shieldMat);
    hull.add(this.shipShield);

    // Holographic 3-tick nose aim sightline for effortless isometric shot alignment!
    const sightMat = new THREE.MeshBasicMaterial({
      color: 0x62f6ff,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sightGeo = new THREE.BoxGeometry(0.32, 0.035, 0.055);
    for (const sx of [1.55, 2.25, 2.95]) {
      const tick = new THREE.Mesh(sightGeo, sightMat);
      tick.position.set(sx, 0.03, 0);
      hull.add(tick);
    }

    root.add(hull);

    // World-aligned Zero-G Drift Velocity Chevron (shows true inertia vector for opposite-thrust braking!)
    this.driftChevronMat = new THREE.MeshBasicMaterial({
      color: 0xff62e8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const chevGeo = new THREE.ConeGeometry(0.18, 0.42, 3);
    chevGeo.rotateZ(-Math.PI / 2);
    this.driftChevron = new THREE.Mesh(chevGeo, this.driftChevronMat);
    this.driftChevron.visible = false;
    root.add(this.driftChevron);

    // Crisp orbital ground glow marker beneath ship for effortless isometric aiming!
    const shadowGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.75),
      new THREE.MeshBasicMaterial({
        map: this.glowTex,
        color: 0x3ee8ff,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    shadowGlow.rotation.x = -Math.PI / 2;
    shadowGlow.position.y = -0.72;
    root.add(shadowGlow);

    this.shipHull = hull;
    this.shipGroup = root;
    this.scene.add(root);
  }

  buildUfo3D() {
    const group = new THREE.Group();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xd0dced,
      emissive: 0x26324d,
      roughness: 0.18,
      metalness: 0.78,
    });
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0x4aff88,
      emissive: 0x16c852,
      emissiveIntensity: 1.25,
      roughness: 0.12,
    });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xff52e8 });

    // Classic double-bevel saucer disc
    const upperDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.96, 0.24, 24), hullMat);
    upperDisc.position.y = 0.12;
    const lowerDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.42, 0.18, 24), hullMat);
    lowerDisc.position.y = -0.09;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
    dome.position.y = 0.22;
    group.add(upperDisc, lowerDisc, dome);

    // 6 spinning rim lights
    this.ufoRimRing = new THREE.Group();
    const lampGeo = new THREE.SphereGeometry(0.085, 8, 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const l = new THREE.Mesh(lampGeo, lampMat);
      l.position.set(Math.cos(a) * 0.86, 0.04, Math.sin(a) * 0.86);
      this.ufoRimRing.add(l);
    }
    group.add(this.ufoRimRing);

    // Under-glow on the orbital grid
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.3),
      new THREE.MeshBasicMaterial({
        map: this.glowTex,
        color: 0xff4ae0,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.72;
    group.add(glow);

    group.visible = false;
    this.ufoGroup = group;
    this.scene.add(group);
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
      const curIdx = AST_THEMES.findIndex((t) => t.id === this.currentTheme.id);
      this.themeOverrideIndex = (curIdx + 1) % AST_THEMES.length;
    } else if (this.themeOverrideIndex === AST_THEMES.length - 1) {
      this.themeOverrideIndex = null;
    } else {
      this.themeOverrideIndex++;
    }
    const next = this.themeOverrideIndex === null
      ? getAstThemeForWave(this.engine.wave)
      : AST_THEMES[this.themeOverrideIndex];
    this.applyTheme(next);
    return { theme: next, label: this.getThemeLabel() };
  }

  applyThemeForWave(wave) {
    if (this.themeOverrideIndex !== null) return;
    const t = getAstThemeForWave(wave);
    if (t.id !== this.currentTheme.id) this.applyTheme(t);
  }

  applyTheme(theme) {
    this.currentTheme = theme;
    this.scene.background.setHex(theme.bgHex);
    this.scene.fog.color.setHex(theme.bgHex);
    this.scene.fog.density = theme.fogDensity;

    this.ambientLight.color.setHex(theme.ambientHex);
    this.ambientLight.intensity = theme.ambientIntensity;
    this.dirLight.color.setHex(theme.dirHex);
    this.dirLight.intensity = theme.dirIntensity;

    this.gridMat.map = this.getGridTexture(theme);
    this.gridMat.needsUpdate = true;

    this.borderMat.color.setHex(theme.borderHex);
    this.borderMat.emissive.setHex(theme.borderEmissive);

    this.rockMat.map = this.getRockTexture(theme);
    this.rockMat.color.setHex(theme.rockColorHex);
    this.rockMat.emissive.setHex(theme.rockEmissiveHex);
    this.rockMat.needsUpdate = true;
    this.rockEdgeMat.color.setHex(theme.rockEdgeHex);

    this.starMat.color.setHex(theme.starColor);
    if (this.nebulaMat) {
      this.nebulaMat.color.setHex(theme.borderHex);
    }
  }

  getCameraMode() {
    return AST_CAMERA_MODES[this.cameraModeIndex];
  }

  cycleCameraMode() {
    this.cameraModeIndex = (this.cameraModeIndex + 1) % AST_CAMERA_MODES.length;
    return this.getCameraMode();
  }

  bindEngineEvents() {
    this.engine.on('boardReset', ({ wave }) => {
      this.applyThemeForWave(wave || 1);
    });
    this.engine.on('asteroidDestroyed', ({ x, y, size }) => {
      const count = size === AST_SIZE.LARGE ? 20 : size === AST_SIZE.MEDIUM ? 14 : 10;
      const color = size === AST_SIZE.SMALL ? 0x5cffd6 : this.currentTheme.rockEdgeHex;
      this.spawnExplosion(x, y, color, count, size === AST_SIZE.LARGE ? 1.5 : 1.0);
      this.shakeIntensity = Math.max(this.shakeIntensity, size === AST_SIZE.LARGE ? 0.34 : 0.20);
    });
    this.engine.on('asteroidBounce', ({ x, y, intensity }) => {
      const count = 4 + Math.round((intensity || 0.4) * 5);
      const sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xffffff : this.currentTheme.rockEdgeHex,
          transparent: true,
          opacity: 0.92,
        });
        const m = new THREE.Mesh(sparkGeo, mat);
        m.position.set(x, 0.08, y);
        const a = Math.random() * Math.PI * 2;
        const spd = 2.0 + Math.random() * 4.2;
        this.fxGroup.add(m);
        this.particles.push({
          mesh: m,
          vx: Math.cos(a) * spd,
          vy: 0.8 + Math.random() * 2.2,
          vz: Math.sin(a) * spd,
          life: 0.22 + Math.random() * 0.16,
          maxLife: 0.38,
        });
      }
    });
    this.engine.on('ufoDestroyed', ({ x, y }) => {
      this.spawnExplosion(x, y, 0xff52e8, 28, 1.85);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.48);
    });
    this.engine.on('shipDestroyed', ({ x, y, vx = 0, vy = 0, angle = 0 }) => {
      this.spawnShipExplosion(x, y, vx, vy, angle);
    });
    this.engine.on('shipRespawn', ({ x, y }) => {
      this.spawnShockwave(x, y, 0x4ef6ff, 2.1, 0, 0.45);
      this.spawnShockwave(x, y, 0xe85cff, 1.3, 0.08, 0.40);
    });
    this.engine.on('hyperspace', ({ oldX, oldY, x, y }) => {
      this.spawnShockwave(oldX, oldY, 0xe85cff, 1.6);
      this.spawnShockwave(x, y, 0x4ef6ff, 1.8);
    });
    this.engine.on('scorePopup', ({ x, y, text, color }) => {
      this.spawnPopup(x, y, text, color);
    });
  }

  spawnExplosion(x, y, colorHex, count, scale = 1.0) {
    this.blastLight.position.set(x, 1.8, y);
    this.blastLight.color.setHex(colorHex);
    this.blastLight.intensity = 6.5 * scale;
    this.spawnShockwave(x, y, colorHex, scale * 1.45);

    const shardGeo = new THREE.OctahedronGeometry(0.16 * Math.sqrt(scale), 0);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xffffff : colorHex, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(shardGeo, mat);
      m.position.set(x, 0.1, y);
      const a = Math.random() * Math.PI * 2;
      const spd = (2.2 + Math.random() * 6.8) * Math.sqrt(scale);
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 1.2 + Math.random() * 3.8,
        vz: Math.sin(a) * spd,
        life: 0.42 + Math.random() * 0.45,
        maxLife: 0.85,
      });
    }
  }

  spawnShipExplosion(x, y, vx = 0, vy = 0, angle = 0) {
    // Intense multi-stage cinematic arcade ship detonation!
    this.blastLight.position.set(x, 2.4, y);
    this.blastLight.color.setHex(0xffc866);
    this.blastLight.intensity = 16.0;
    this.shakeIntensity = Math.max(this.shakeIntensity, 1.25);

    // 1. Expanding multi-layer plasma fireball core (white-hot -> gold -> orange -> magenta)
    const coreSpecs = [
      { r: 0.42, color: 0xffffff, endColor: 0xffe466, maxScale: 4.8, dur: 0.58, delay: 0 },
      { r: 0.50, color: 0xff9a2e, endColor: 0xff2e63, maxScale: 6.2, dur: 0.92, delay: 0.04 },
      { r: 0.36, color: 0x4ef6ff, endColor: 0xe85cff, maxScale: 5.4, dur: 0.78, delay: 0.08 },
    ];
    for (const sp of coreSpecs) {
      const geo = new THREE.IcosahedronGeometry(sp.r, 2);
      const mat = new THREE.MeshBasicMaterial({
        color: sp.color,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.18, y);
      mesh.visible = sp.delay === 0;
      this.fxGroup.add(mesh);
      this.fireballs.push({
        mesh,
        startColor: new THREE.Color(sp.color),
        endColor: new THREE.Color(sp.endColor),
        age: -sp.delay,
        dur: sp.dur,
        maxScale: sp.maxScale,
      });
    }

    // 2. Triple staggered shockwave rings!
    this.spawnShockwave(x, y, 0xffffff, 2.8, 0.0, 0.42);
    this.spawnShockwave(x, y, 0x4ef6ff, 4.4, 0.07, 0.58);
    this.spawnShockwave(x, y, 0xff9a2e, 5.6, 0.16, 0.68);
    this.spawnShockwave(x, y, 0xe85cff, 6.8, 0.28, 0.78);

    // 3. Sculpted 3D ship hull wreckage pieces tumbling outward with momentum & fire trails!
    const hullParts = [
      { geo: new THREE.ConeGeometry(0.24, 0.82, 4), color: 0xf2f7ff, emissive: 0x26385e }, // broken nose
      { geo: new THREE.BoxGeometry(0.75, 0.10, 0.44), color: 0xe8f0ff, emissive: 0x223052 }, // left wing
      { geo: new THREE.BoxGeometry(0.75, 0.10, 0.44), color: 0xe8f0ff, emissive: 0x223052 }, // right wing
      { geo: new THREE.BoxGeometry(0.42, 0.13, 0.13), color: 0xe85cff, emissive: 0x9c1ec8 }, // magenta pod L
      { geo: new THREE.BoxGeometry(0.42, 0.13, 0.13), color: 0xe85cff, emissive: 0x9c1ec8 }, // magenta pod R
      { geo: new THREE.SphereGeometry(0.20, 10, 8), color: 0x4ef6ff, emissive: 0x18c4ff },   // shattered canopy
      { geo: new THREE.BoxGeometry(0.38, 0.24, 0.07), color: 0xff62c8, emissive: 0x8a1860 }, // tail fin
    ];
    hullParts.forEach((part, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: part.color,
        emissive: part.emissive,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.5,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(part.geo, mat);
      m.position.set(x, 0.16, y);
      m.rotation.y = -angle + idx * 0.7;
      const a = angle + (idx / hullParts.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 3.2 + Math.random() * 5.6;
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: vx * 0.45 + Math.cos(a) * spd,
        vy: 1.6 + Math.random() * 3.4,
        vz: vy * 0.45 + Math.sin(a) * spd,
        spinX: (Math.random() - 0.5) * 14,
        spinY: (Math.random() - 0.5) * 14,
        spinZ: (Math.random() - 0.5) * 14,
        life: 1.35 + Math.random() * 0.55,
        maxLife: 1.9,
        isWreckage: true,
        disposeGeo: true,
      });
    });

    // 4. 72 high-velocity incandescent sparks & plasma streaks!
    const palette = [0xffffff, 0xffe454, 0xff7b24, 0x4ef6ff, 0xe85cff, 0xff3b58];
    const sparkGeo = new THREE.OctahedronGeometry(0.17, 0);
    const streakGeo = new THREE.BoxGeometry(0.42, 0.07, 0.07);
    for (let i = 0; i < 72; i++) {
      const col = palette[i % palette.length];
      const isStreak = i % 3 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(isStreak ? streakGeo : sparkGeo, mat);
      m.position.set(x, 0.15, y);
      const a = Math.random() * Math.PI * 2;
      const spd = isStreak ? 6.5 + Math.random() * 11.5 : 1.8 + Math.random() * 8.5;
      if (isStreak) m.rotation.y = -a;
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: vx * 0.25 + Math.cos(a) * spd,
        vy: (Math.random() * 4.8) - 0.3,
        vz: vy * 0.25 + Math.sin(a) * spd,
        spinX: isStreak ? 0 : 7,
        spinY: isStreak ? 0 : 8,
        spinZ: isStreak ? 0 : 6,
        life: 0.55 + Math.random() * 1.15,
        maxLife: 1.7,
        drag: isStreak ? 0.96 : 0.985,
      });
    }
  }

  spawnShockwave(x, y, colorHex, maxRadius, delay = 0, dur = 0.42) {
    const geo = new THREE.RingGeometry(0.28, 0.44, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.08, y);
    m.visible = delay === 0;
    this.fxGroup.add(m);
    this.shockwaves.push({ mesh: m, age: -delay, dur, maxRadius });
  }

  spawnPopup(x, y, text, color) {
    const tex = createPopupTexture(text, color);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, 1.35, y);
    sp.scale.set(2.1, 1.05, 1);
    this.fxGroup.add(sp);
    this.popups.push({ sprite: sp, tex, age: 0, dur: 0.85 });
  }

  syncAsteroids() {
    const aliveIds = new Set();
    for (const a of this.engine.asteroids) {
      aliveIds.add(a.id);
      let entry = this.asteroidMeshes.get(a.id);
      if (!entry) {
        const v = this.asteroidVariants[a.variant % this.asteroidVariants.length];
        const g = new THREE.Group();
        const mesh = new THREE.Mesh(v.geo, this.rockMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const lines = new THREE.LineSegments(v.edges, this.rockEdgeMat);
        lines.scale.setScalar(1.015);
        g.add(mesh, lines);

        // Ground shadow disc on the space grid
        const shad = new THREE.Mesh(
          new THREE.PlaneGeometry(2.2, 2.2),
          new THREE.MeshBasicMaterial({
            map: this.glowTex,
            color: 0x02040c,
            transparent: true,
            opacity: 0.52,
            depthWrite: false,
          })
        );
        shad.rotation.x = -Math.PI / 2;

        const wrap = new THREE.Group();
        wrap.add(g, shad);
        this.asteroidGroup.add(wrap);
        entry = { wrap, rock: g, shad };
        this.asteroidMeshes.set(a.id, entry);
      }

      const r = AST_RADIUS[a.size];
      entry.wrap.position.set(a.x, 0, a.y);
      entry.rock.scale.setScalar(r);
      entry.rock.rotation.set(a.rotX, a.rotY, a.rotZ);
      entry.shad.position.y = -0.73;
      entry.shad.scale.setScalar(r * 0.95);
    }

    for (const [id, entry] of this.asteroidMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.asteroidGroup.remove(entry.wrap);
        this.asteroidMeshes.delete(id);
      }
    }
  }

  syncBullets(list, map, colorHex, glowHex) {
    const aliveIds = new Set();
    for (const b of list) {
      aliveIds.add(b.id);
      let mesh = map.get(b.id);
      if (!mesh) {
        const g = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.10, 0.56, 4, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        core.rotation.z = Math.PI / 2;
        const aura = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 10, 8),
          new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
          })
        );
        aura.scale.set(1.9, 0.85, 0.85);
        g.add(core, aura);
        this.bulletGroup.add(g);
        mesh = g;
        map.set(b.id, mesh);
      }
      mesh.position.set(b.x, 0.08, b.y);
      mesh.rotation.y = -b.angle;
    }

    for (const [id, mesh] of map.entries()) {
      if (!aliveIds.has(id)) {
        this.bulletGroup.remove(mesh);
        map.delete(id);
      }
    }
  }

  updateFx(dt) {
    if (this.blastLight.intensity > 0.05) {
      this.blastLight.intensity *= Math.exp(-9.5 * dt);
    } else {
      this.blastLight.intensity = 0;
    }

    // Engine thruster sparks while thrusting
    const s = this.engine.ship;
    if (s.alive && s.thrusting && Math.random() < 0.7) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.11, 0.11),
        new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0x4ef6ff : 0xffe229, transparent: true, opacity: 0.9 })
      );
      const backX = s.x - Math.cos(s.angle) * 0.78;
      const backY = s.y - Math.sin(s.angle) * 0.78;
      m.position.set(backX, 0.04, backY);
      const spread = (Math.random() - 0.5) * 0.55;
      const a = s.angle + Math.PI + spread;
      const spd = 4.5 + Math.random() * 4.5;
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: (Math.random() - 0.5) * 0.9,
        vz: Math.sin(a) * spd,
        life: 0.24,
        maxLife: 0.24,
      });
    }

    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const fb = this.fireballs[i];
      fb.age += dt;
      if (fb.age < 0) continue;
      fb.mesh.visible = true;
      const t = fb.age / fb.dur;
      if (t >= 1) {
        this.fxGroup.remove(fb.mesh);
        fb.mesh.geometry?.dispose?.();
        fb.mesh.material?.dispose?.();
        this.fireballs.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      fb.mesh.scale.setScalar(0.4 + easeOut * fb.maxScale);
      fb.mesh.rotation.x += 2.2 * dt;
      fb.mesh.rotation.y += 3.1 * dt;
      fb.mesh.material.color.lerpColors(fb.startColor, fb.endColor, t);
      fb.mesh.material.opacity = Math.pow(1 - t, 1.4) * 0.92;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxGroup.remove(p.mesh);
        if (p.disposeGeo) p.mesh.geometry?.dispose?.();
        p.mesh.material?.dispose?.();
        this.particles.splice(i, 1);
        continue;
      }
      if (p.drag) {
        const d = Math.pow(p.drag, dt * 60);
        p.vx *= d;
        p.vz *= d;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += (p.spinX !== undefined ? p.spinX : 5) * dt;
      p.mesh.rotation.y += (p.spinY !== undefined ? p.spinY : 6) * dt;
      if (p.spinZ) p.mesh.rotation.z += p.spinZ * dt;

      // Trailing embers off spinning hull wreckage fragments!
      if (p.isWreckage && p.life > 0.35 && Math.random() < 0.38) {
        const em = new THREE.Mesh(
          new THREE.BoxGeometry(0.10, 0.10, 0.10),
          new THREE.MeshBasicMaterial({
            color: Math.random() < 0.5 ? 0xff8c29 : 0xffe454,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        em.position.copy(p.mesh.position);
        this.fxGroup.add(em);
        this.particles.push({
          mesh: em,
          vx: (Math.random() - 0.5) * 1.2,
          vy: 0.5 + Math.random() * 0.8,
          vz: (Math.random() - 0.5) * 1.2,
          life: 0.32,
          maxLife: 0.32,
          disposeGeo: true,
        });
      }

      const t = Math.max(0, p.life / p.maxLife);
      p.mesh.material.opacity = p.isWreckage ? Math.min(1, t * 1.8) : t;
      if (!p.isWreckage) {
        p.mesh.scale.setScalar(0.35 + t * 0.75);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age < 0) continue;
      sw.mesh.visible = true;
      const t = sw.age / sw.dur;
      if (t >= 1) {
        this.fxGroup.remove(sw.mesh);
        sw.mesh.geometry?.dispose?.();
        sw.mesh.material?.dispose?.();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 2);
      const sc = 0.6 + ease * sw.maxRadius * 2.2;
      sw.mesh.scale.setScalar(sc);
      sw.mesh.material.opacity = (1 - t) * 0.88;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      const t = pop.age / pop.dur;
      if (t >= 1) {
        this.fxGroup.remove(pop.sprite);
        pop.sprite.material?.dispose?.();
        pop.tex?.dispose?.();
        this.popups.splice(i, 1);
        continue;
      }
      pop.sprite.position.y += 1.45 * dt;
      pop.sprite.material.opacity = 1 - Math.max(0, (t - 0.5) * 2);
    }
  }

  updateCamera(dt) {
    const mode = this.getCameraMode().id;
    const aspect = this.camera.aspect || 1.6;
    const isPortrait = aspect < 1.0;

    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const s = this.engine.ship;

    if (mode === 'arena') {
      desiredTarget.set(0, 0, -0.35);
      const fit = isPortrait
        ? Math.max(1.65, 1.65 / Math.max(aspect, 0.5))
        : Math.max(1.0, 1.54 / Math.max(aspect, 0.8));
      desiredPos.set(0, 31.8 * fit, 23.6 * fit);
    } else if (mode === 'follow') {
      const tx = THREE.MathUtils.clamp(s.x + s.vx * 0.22, -AST_HALF_W + 6, AST_HALF_W - 6);
      const tz = THREE.MathUtils.clamp(s.y + s.vy * 0.22, -AST_HALF_H + 5, AST_HALF_H - 5);
      desiredTarget.set(tx, 0.15, tz);
      const z = isPortrait ? 1.28 : 1.0;
      desiredPos.set(tx + 3.2 * z, 15.8 * z, tz + 13.8 * z);
    } else {
      desiredTarget.set(0, 0, 0);
      const fit = isPortrait ? 1.55 : 1.15;
      desiredPos.set(18.5 * fit, 25.0 * fit, 18.5 * fit);
    }

    const smooth = 1 - Math.exp(-7.2 * dt);
    this.camCurrentPos.lerp(desiredPos, smooth);
    this.camCurrentTarget.lerp(desiredTarget, smooth);

    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.004) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-9.5 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(this.camCurrentPos.x + sx, this.camCurrentPos.y + sy, this.camCurrentPos.z);
    this.camera.lookAt(this.camCurrentTarget);
  }

  update(dt) {
    this.time += dt;
    this.starField.rotation.y = this.time * 0.008;

    // Update Hero Ship
    const s = this.engine.ship;
    this.shipGroup.visible = s.alive;
    if (s.alive) {
      this.shipGroup.position.set(s.x, 0.12 + Math.sin(this.time * 4.5) * 0.04, s.y);
      this.shipHull.rotation.y = -s.angle;
      // Subtle banking tilt when turning!
      const turnInput = (this.engine.input.right ? 1 : 0) - (this.engine.input.left ? 1 : 0);
      this.shipHull.rotation.x = THREE.MathUtils.lerp(this.shipHull.rotation.x, turnInput * 0.28, Math.min(1, dt * 10));

      this.shipFlame.visible = s.thrusting;
      if (s.thrusting) {
        const flick = 0.8 + Math.random() * 0.55;
        this.shipFlame.scale.set(flick, 0.9 + Math.random() * 0.2, 0.9 + Math.random() * 0.2);
      }

      const showShield = s.invulnTimer > 0;
      this.shipShield.visible = showShield;
      if (showShield) {
        this.shipShield.rotation.y = this.time * 2.5;
        this.shieldMat.opacity = s.invulnTimer < 0.7 ? (Math.sin(this.time * 24) > 0 ? 0.35 : 0.08) : 0.26;
      }

      this.shipLight.position.set(s.x, 1.2, s.y);
      this.shipLight.intensity = s.thrusting ? 3.2 : 1.9;

      // Update Zero-G Drift Velocity Chevron pointing along true momentum vector
      if (this.driftChevron) {
        const spd = Math.hypot(s.vx, s.vy);
        if (spd > 1.2) {
          const velAng = Math.atan2(s.vy, s.vx);
          this.driftChevron.visible = true;
          this.driftChevron.position.set(Math.cos(velAng) * 1.45, -0.35, Math.sin(velAng) * 1.45);
          this.driftChevron.rotation.y = -velAng;
          this.driftChevronMat.opacity = Math.min(0.88, 0.28 + spd * 0.08);
        } else {
          this.driftChevron.visible = false;
        }
      }
    } else {
      this.shipLight.intensity = 0;
      if (this.driftChevron) this.driftChevron.visible = false;
    }

    // Update UFO
    const u = this.engine.ufo;
    this.ufoGroup.visible = Boolean(u);
    if (u) {
      const sc = u.type === UFO_TYPE.SMALL ? 0.68 : 1.05;
      this.ufoGroup.position.set(u.x, 0.22 + Math.sin(this.time * 6.5) * 0.08, u.y);
      this.ufoGroup.scale.setScalar(sc);
      this.ufoRimRing.rotation.y = this.time * 4.2;
    }

    this.syncAsteroids();
    this.syncBullets(this.engine.bullets, this.bulletMeshes, 0x3ee8ff, 0x3ee8ff);
    this.syncBullets(this.engine.ufoBullets, this.ufoBulletMeshes, 0xff425c, 0xff425c);

    if (this.engine.state !== AST_STATE.PAUSED) {
      this.updateFx(dt);
    }
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  dispose() {
    for (const tex of this.gridTextures.values()) tex.dispose();
    for (const tex of this.rockTextures.values()) tex.dispose();
    for (const v of this.asteroidVariants) {
      v.geo.dispose();
      v.edges.dispose();
    }
    this.rockBumpTex?.dispose?.();
    this.glowTex?.dispose?.();
    this.starGeo?.dispose?.();
    this.starMat?.dispose?.();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
