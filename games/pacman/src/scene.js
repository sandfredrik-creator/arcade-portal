import * as THREE from '../../../shared/vendor/three.module.min.js';
import { COLS, DIR, GAME_STATE, ROWS, TILE, TUNNEL_ROW } from './constants.js';
import { GHOST_STATE } from './ghosts.js';
import { createSpriteLibrary } from './sprites.js';
import { createPopupTexture } from '../../../shared/render/popup.js';
import {
  MAZE_THEMES,
  createThemedFloorCanvas,
  createThemedWallBumpCanvas,
  createThemedWallCanvas,
  getThemeForLevel,
} from '../../../shared/render/themes.js';

export const CAMERA_MODES = [
  { id: 'follow', label: 'ISO FOLLOW' },
  { id: 'fpv', label: 'FPV' },
  { id: 'diamond', label: '45° DIAMOND' },
  { id: 'overview', label: 'FULL BOARD' },
];

export class PacmanScene {
  constructor(container, engine) {
    this.container = container;
    this.engine = engine;
    this.cameraModeIndex = 0; // Default: Pac-Mania Close-Up Isometric Follow-Cam!

    this.time = 0;
    this.shakeIntensity = 0;
    this.frightEnvMix = 0;
    this.pacYaw = -Math.PI / 2; // Facing LEFT initially
    this.fpvYaw = -Math.PI / 2;
    this.wallHeightScale = 1.0;
    this.currentFov = 34;
    this.camCurrentPos = new THREE.Vector3(13.5, 16, 33);
    this.camCurrentTarget = new THREE.Vector3(13.5, 0, 23);

    this.themeOverrideIndex = null; // null = AUTO (progresses by stage level!)
    this.currentTheme = getThemeForLevel(1);
    this.floorTextures = new Map();
    this.wallTextures = new Map();
    this.wallBumpTextures = new Map();
    this.wallTilesCache = [];

    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.dotMeshes = new Map();
    this.powerMeshes = new Map();

    this.sprites = createSpriteLibrary();
    this.initRenderer();
    this.initLights();
    this.buildBoard();
    this.buildEntities();
    this.applyTheme(this.currentTheme);
    this.bindEngineEvents();
    this.resize();
  }

  initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050816);
    this.scene.fog = new THREE.FogExp2(0x050816, 0.015);

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.12, 140);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.container.appendChild(this.renderer.domElement);
  }

  initLights() {
    this.ambientLight = new THREE.AmbientLight(0x4b68b8, 0.95);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x88b4ff, 0x0b1030, 0.7);
    this.scene.add(this.hemiLight);

    // Key isometric directional light for crisp 3D wall face contrast & shadows
    this.dirLight = new THREE.DirectionalLight(0xcde2ff, 1.35);
    this.dirLight.position.set(22, 34, 28);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 90;
    const d = 22;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.001;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);
    this.dirLight.target.position.set(13.5, 0, 15);

    // Dynamic warm golden glow carried by Pac-Man (lights up nearby 3D walls!)
    this.pacLight = new THREE.PointLight(0xffdc38, 2.4, 7.5, 1.7);
    this.pacLight.position.set(13.5, 1.4, 23);
    this.scene.add(this.pacLight);

    // Dynamic colored glow lights for each ghost (huge playability aid in close-up follow-cam!)
    this.ghostLights = new Map();
    for (const g of this.engine.ghosts) {
      const pl = new THREE.PointLight(g.glowColor, 1.65, 6.2, 1.8);
      pl.position.set(g.x, 1.1, g.y);
      this.scene.add(pl);
      this.ghostLights.set(g.id, pl);
    }
  }

  getFloorTexture(style) {
    if (this.floorTextures.has(style)) return this.floorTextures.get(style);
    const c = createThemedFloorCanvas(style);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(COLS / 4, ROWS / 4);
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

  buildBoard() {
    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    // Outer ambient arcade cabinet pedestal beneath the maze
    const baseGeo = new THREE.BoxGeometry(COLS + 2.4, 1.0, ROWS + 2.4);
    this.baseMat = new THREE.MeshStandardMaterial({
      color: 0x05091a,
      roughness: 0.65,
      metalness: 0.35,
    });
    const baseMesh = new THREE.Mesh(baseGeo, this.baseMat);
    baseMesh.position.set((COLS - 1) / 2, -0.55, (ROWS - 1) / 2);
    baseMesh.receiveShadow = true;
    this.boardGroup.add(baseMesh);

    // Glossy themed maze floor
    const floorGeo = new THREE.PlaneGeometry(COLS + 0.6, ROWS + 0.6);
    this.floorMat = new THREE.MeshStandardMaterial({
      map: this.getFloorTexture('neon'),
      roughness: 0.42,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((COLS - 1) / 2, 0.0, (ROWS - 1) / 2);
    floor.receiveShadow = true;
    this.boardGroup.add(floor);

    // Dynamic ambient theme weather / atmosphere particles (stars, snowfall, fireflies, embers, cyber sparks!)
    const ambCount = 280;
    const ambPos = new Float32Array(ambCount * 3);
    this.ambSeeds = new Float32Array(ambCount);
    for (let i = 0; i < ambCount; i++) {
      ambPos[i * 3] = (Math.random() - 0.5) * 46 + 14;
      ambPos[i * 3 + 1] = Math.random() * 14 - 1;
      ambPos[i * 3 + 2] = (Math.random() - 0.5) * 48 + 15;
      this.ambSeeds[i] = Math.random() * Math.PI * 2;
    }
    this.ambGeo = new THREE.BufferGeometry();
    this.ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
    this.ambMat = new THREE.PointsMaterial({
      color: 0x5d8cff,
      size: 0.24,
      transparent: true,
      opacity: 0.65,
    });
    this.ambPoints = new THREE.Points(this.ambGeo, this.ambMat);
    this.scene.add(this.ambPoints);

    // Shared neon wall materials (re-themed per stage & animated on power-pellet / level clear!)
    this.wallBodyMat = new THREE.MeshStandardMaterial({
      color: 0x1638b8,
      emissive: 0x0b1f7a,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.32,
    });
    this.wallCapMat = new THREE.MeshStandardMaterial({
      color: 0x3b86ff,
      emissive: 0x2674ff,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.2,
    });

    // Build connected 3D beveled walls using InstancedMesh for butter-smooth 60fps on phones & iPads!
    const maze = this.engine.maze;
    const wallTiles = [];
    const hBridges = [];
    const vBridges = [];
    const quadFills = [];

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (maze.grid[y][x] === TILE.WALL) {
          wallTiles.push({ x, y, tileX: x, tileY: y });
          const hasRight = x + 1 < COLS && maze.grid[y][x + 1] === TILE.WALL;
          const hasDown = y + 1 < ROWS && maze.grid[y + 1][x] === TILE.WALL;
          const hasDiag = x + 1 < COLS && y + 1 < ROWS && maze.grid[y + 1][x + 1] === TILE.WALL;
          if (hasRight) hBridges.push({ x: x + 0.5, y, tileX: x, tileY: y });
          if (hasDown) vBridges.push({ x, y: y + 0.5, tileX: x, tileY: y });
          if (hasRight && hasDown && hasDiag) quadFills.push({ x: x + 0.5, y: y + 0.5, tileX: x, tileY: y });
        }
      }
    }
    this.wallTilesCache = wallTiles;

    // Group 4-connected wall tiles into islands and assign symmetric solid LEGO molded brick colors
    const LEGO_BRICK_PALETTE = [
      new THREE.Color(0xe62b26), // 0: LEGO Red
      new THREE.Color(0xf7c911), // 1: LEGO Yellow
      new THREE.Color(0x1478e8), // 2: LEGO Blue
      new THREE.Color(0x24b84b), // 3: LEGO Green
    ];
    this.legoTileColors = new Map();
    const visited = new Set();
    const dirs4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const wt of wallTiles) {
      const startKey = `${wt.x},${wt.y}`;
      if (visited.has(startKey)) continue;
      const queue = [{ x: wt.x, y: wt.y }];
      const island = [];
      visited.add(startKey);
      let touchesBorder = false;
      let sumX = 0;
      let sumY = 0;
      while (queue.length > 0) {
        const cur = queue.pop();
        island.push(cur);
        sumX += cur.x;
        sumY += cur.y;
        if (cur.x === 0 || cur.x === COLS - 1 || cur.y === 0 || cur.y === ROWS - 1) {
          touchesBorder = true;
        }
        for (const [dx, dy] of dirs4) {
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
          const nk = `${nx},${ny}`;
          if (visited.has(nk) || maze.grid[ny][nx] !== TILE.WALL) continue;
          visited.add(nk);
          queue.push({ x: nx, y: ny });
        }
      }
      const cx = sumX / island.length;
      const cy = sumY / island.length;
      let colorIdx = 0;
      if (touchesBorder) {
        colorIdx = 0; // Outer border: classic LEGO Red
      } else if (Math.abs(cx - 13.5) < 3.5 && Math.abs(cy - 14) < 2.8) {
        colorIdx = 2; // Central Ghost House: LEGO Blue
      } else {
        const mx = Math.round(Math.min(cx, COLS - 1 - cx) * 2);
        const my = Math.round(cy * 2);
        colorIdx = (mx * 3 + my * 5) % LEGO_BRICK_PALETTE.length;
      }
      const islandColor = LEGO_BRICK_PALETTE[colorIdx];
      for (const cell of island) {
        this.legoTileColors.set(`${cell.x},${cell.y}`, islandColor);
      }
    }
    this.wallInstEntries = [];
    this.legoStudMat = null;
    const initWhite = new THREE.Color(0xffffff);

    // Pac-Mania proportions: chunky 3D beveled walls low enough that sprites stand proud and crystal-clear!
    const wallH = 0.54;
    const bodyCore = 0.64;
    const capH = 0.08;
    const capInset = 0.44;
    const dummy = new THREE.Object3D();

    // Group all vertical maze wall meshes so they smoothly rise taller in FPV mode!
    this.wallScaleGroup = new THREE.Group();
    this.boardGroup.add(this.wallScaleGroup);

    // 1. Main wall pillars
    const pillarGeo = new THREE.BoxGeometry(bodyCore, wallH, bodyCore);
    const pillarInst = new THREE.InstancedMesh(pillarGeo, this.wallBodyMat, wallTiles.length);
    pillarInst.castShadow = true;
    pillarInst.receiveShadow = true;

    const capGeo = new THREE.BoxGeometry(capInset, capH, capInset);
    const capInst = new THREE.InstancedMesh(capGeo, this.wallCapMat, wallTiles.length);

    wallTiles.forEach((t, i) => {
      dummy.position.set(t.x, wallH / 2, t.y);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(i, dummy.matrix);
      pillarInst.setColorAt(i, initWhite);

      dummy.position.set(t.x, wallH + capH * 0.35, t.y);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
      capInst.setColorAt(i, initWhite);
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    if (pillarInst.instanceColor) pillarInst.instanceColor.needsUpdate = true;
    if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
    this.wallInstEntries.push(
      { mesh: pillarInst, coords: wallTiles },
      { mesh: capInst, coords: wallTiles }
    );
    this.wallScaleGroup.add(pillarInst, capInst);

    // 2. Horizontal wall connectors
    const hBodyGeo = new THREE.BoxGeometry(1.0, wallH, bodyCore);
    const hBodyInst = new THREE.InstancedMesh(hBodyGeo, this.wallBodyMat, hBridges.length);
    hBodyInst.castShadow = true;
    hBodyInst.receiveShadow = true;

    const hCapGeo = new THREE.BoxGeometry(1.0, capH, capInset);
    const hCapInst = new THREE.InstancedMesh(hCapGeo, this.wallCapMat, hBridges.length);

    hBridges.forEach((b, i) => {
      dummy.position.set(b.x, wallH / 2, b.y);
      dummy.updateMatrix();
      hBodyInst.setMatrixAt(i, dummy.matrix);
      hBodyInst.setColorAt(i, initWhite);

      dummy.position.set(b.x, wallH + capH * 0.35, b.y);
      dummy.updateMatrix();
      hCapInst.setMatrixAt(i, dummy.matrix);
      hCapInst.setColorAt(i, initWhite);
    });
    hBodyInst.instanceMatrix.needsUpdate = true;
    hCapInst.instanceMatrix.needsUpdate = true;
    if (hBodyInst.instanceColor) hBodyInst.instanceColor.needsUpdate = true;
    if (hCapInst.instanceColor) hCapInst.instanceColor.needsUpdate = true;
    this.wallInstEntries.push(
      { mesh: hBodyInst, coords: hBridges },
      { mesh: hCapInst, coords: hBridges }
    );
    this.wallScaleGroup.add(hBodyInst, hCapInst);

    // 3. Vertical wall connectors
    const vBodyGeo = new THREE.BoxGeometry(bodyCore, wallH, 1.0);
    const vBodyInst = new THREE.InstancedMesh(vBodyGeo, this.wallBodyMat, vBridges.length);
    vBodyInst.castShadow = true;
    vBodyInst.receiveShadow = true;

    const vCapGeo = new THREE.BoxGeometry(capInset, capH, 1.0);
    const vCapInst = new THREE.InstancedMesh(vCapGeo, this.wallCapMat, vBridges.length);

    vBridges.forEach((b, i) => {
      dummy.position.set(b.x, wallH / 2, b.y);
      dummy.updateMatrix();
      vBodyInst.setMatrixAt(i, dummy.matrix);
      vBodyInst.setColorAt(i, initWhite);

      dummy.position.set(b.x, wallH + capH * 0.35, b.y);
      dummy.updateMatrix();
      vCapInst.setMatrixAt(i, dummy.matrix);
      vCapInst.setColorAt(i, initWhite);
    });
    vBodyInst.instanceMatrix.needsUpdate = true;
    vCapInst.instanceMatrix.needsUpdate = true;
    if (vBodyInst.instanceColor) vBodyInst.instanceColor.needsUpdate = true;
    if (vCapInst.instanceColor) vCapInst.instanceColor.needsUpdate = true;
    this.wallInstEntries.push(
      { mesh: vBodyInst, coords: vBridges },
      { mesh: vCapInst, coords: vBridges }
    );
    this.wallScaleGroup.add(vBodyInst, vCapInst);

    // 4. Seamless 2x2 solid block interior fills (eliminates grid gaps on thick maze blocks!)
    if (quadFills.length > 0) {
      const qBodyGeo = new THREE.BoxGeometry(1.0, wallH, 1.0);
      const qBodyInst = new THREE.InstancedMesh(qBodyGeo, this.wallBodyMat, quadFills.length);
      qBodyInst.castShadow = true;
      qBodyInst.receiveShadow = true;

      const qCapGeo = new THREE.BoxGeometry(1.0, capH, 1.0);
      const qCapInst = new THREE.InstancedMesh(qCapGeo, this.wallCapMat, quadFills.length);

      quadFills.forEach((q, i) => {
        dummy.position.set(q.x, wallH / 2, q.y);
        dummy.updateMatrix();
        qBodyInst.setMatrixAt(i, dummy.matrix);
        qBodyInst.setColorAt(i, initWhite);

        dummy.position.set(q.x, wallH + capH * 0.35, q.y);
        dummy.updateMatrix();
        qCapInst.setMatrixAt(i, dummy.matrix);
        qCapInst.setColorAt(i, initWhite);
      });
      qBodyInst.instanceMatrix.needsUpdate = true;
      qCapInst.instanceMatrix.needsUpdate = true;
      if (qBodyInst.instanceColor) qBodyInst.instanceColor.needsUpdate = true;
      if (qCapInst.instanceColor) qCapInst.instanceColor.needsUpdate = true;
      this.wallInstEntries.push(
        { mesh: qBodyInst, coords: quadFills },
        { mesh: qCapInst, coords: quadFills }
      );
      this.wallScaleGroup.add(qBodyInst, qCapInst);
    }

    // Ghost House glowing laser gate at (13..14, 12)
    const gateGeo = new THREE.BoxGeometry(2.15, 0.18, 0.22);
    this.gateMat = new THREE.MeshStandardMaterial({
      color: 0xffa6e6,
      emissive: 0xff59c7,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.ghostGate = new THREE.Mesh(gateGeo, this.gateMat);
    this.ghostGate.position.set(13.5, 0.42, 12);
    this.wallScaleGroup.add(this.ghostGate);

    // Subtle tinted floor pad inside the Ghost House
    this.housePadMat = new THREE.MeshBasicMaterial({
      color: 0x3b1b5e,
      transparent: true,
      opacity: 0.45,
    });
    const housePad = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.7), this.housePadMat);
    housePad.rotation.x = -Math.PI / 2;
    housePad.position.set(13.5, 0.015, 14);
    this.boardGroup.add(housePad);

    // Shimmering Warp Tunnel Portal Arches + Rotating Inner Energy Rings on left & right of row 14
    this.portalRings = [];
    this.portalInnerRings = [];
    const portalGeo = new THREE.TorusGeometry(0.68, 0.075, 12, 28);
    const innerPortalGeo = new THREE.TorusGeometry(0.46, 0.032, 8, 24);
    this.portalMat = new THREE.MeshStandardMaterial({
      color: 0x5ceeff,
      emissive: 0x18c8ff,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    });
    this.portalInnerMat = new THREE.MeshBasicMaterial({
      color: 0xc2fbff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const px of [-0.55, COLS - 0.45]) {
      const ring = new THREE.Mesh(portalGeo, this.portalMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(px, 0.68, TUNNEL_ROW);
      const inner = new THREE.Mesh(innerPortalGeo, this.portalInnerMat);
      inner.rotation.y = Math.PI / 2;
      inner.position.set(px, 0.68, TUNNEL_ROW);
      this.boardGroup.add(ring, inner);
      this.portalRings.push(ring);
      this.portalInnerRings.push(inner);
    }

    // Container for theme-specific 3D wall decorations & perimeter props (rises with walls in FPV!)
    this.themeDecorGroup = new THREE.Group();
    this.wallScaleGroup.add(this.themeDecorGroup);

    // Shared pellet material so theme colors update live!
    this.dotMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: 0xffb866,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    // Build pellets container
    this.pelletGroup = new THREE.Group();
    this.scene.add(this.pelletGroup);
    this.rebuildPellets();
  }

  getActiveTheme() {
    return this.currentTheme;
  }

  getThemeLabel() {
    if (this.themeOverrideIndex === null) {
      return `AUTO (${this.currentTheme.shortLabel})`;
    }
    return this.currentTheme.shortLabel;
  }

  cycleThemeMode() {
    if (this.themeOverrideIndex === null) {
      // Jump straight to the next theme after current stage's theme so clicking always gives instant visual feedback!
      const curIdx = MAZE_THEMES.findIndex((t) => t.id === this.currentTheme.id);
      this.themeOverrideIndex = (curIdx + 1) % MAZE_THEMES.length;
    } else if (this.themeOverrideIndex === MAZE_THEMES.length - 1) {
      this.themeOverrideIndex = null;
    } else {
      this.themeOverrideIndex++;
    }
    const nextTheme = this.themeOverrideIndex === null
      ? getThemeForLevel(this.engine.level)
      : MAZE_THEMES[this.themeOverrideIndex];
    this.applyTheme(nextTheme);
    return { theme: nextTheme, label: this.getThemeLabel() };
  }

  applyThemeForLevel(level) {
    if (this.themeOverrideIndex !== null) return;
    const t = getThemeForLevel(level);
    if (t.id !== this.currentTheme.id) {
      this.applyTheme(t);
    }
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

    this.baseMat.color.setHex(theme.pedestalHex);
    this.floorMat.map = this.getFloorTexture(theme.floorStyle);
    this.floorMat.needsUpdate = true;

    this.wallBodyMat.map = this.getWallTexture(theme.floorStyle);
    this.wallBodyMat.bumpMap = this.getWallBumpTexture(theme.floorStyle);
    this.wallBodyMat.bumpScale = theme.floorStyle === 'lego' ? 0 : 0.045;
    this.wallBodyMat.color.setHex(theme.wallBody.color);
    this.wallBodyMat.emissive.setHex(theme.wallBody.emissive);
    this.wallBodyMat.emissiveIntensity = theme.wallBody.emissiveIntensity;
    this.wallBodyMat.roughness = theme.wallBody.roughness;
    this.wallBodyMat.metalness = theme.wallBody.metalness;
    this.wallBodyMat.needsUpdate = true;

    this.wallCapMat.color.setHex(theme.wallCap.color);
    this.wallCapMat.emissive.setHex(theme.wallCap.emissive);
    this.wallCapMat.emissiveIntensity = theme.wallCap.emissiveIntensity;
    this.wallCapMat.roughness = theme.wallCap.roughness;
    this.wallCapMat.metalness = theme.wallCap.metalness;

    this.applyWallInstanceColors(theme.decorStyle === 'legoStuds');

    this.gateMat.color.setHex(theme.gateHex);
    this.gateMat.emissive.setHex(theme.gateEmissive);
    this.portalMat.color.setHex(theme.portalHex);
    this.portalMat.emissive.setHex(theme.portalEmissive);
    this.housePadMat.color.setHex(theme.housePadHex);
    this.dotMat.color.setHex(theme.dotHex);
    this.dotMat.emissive.setHex(theme.dotEmissive);

    // Update ambient weather/particle appearance
    this.ambMat.color.setHex(theme.particleColor);
    this.ambMat.size = theme.particleStyle === 'snowfall' ? 0.34 : theme.particleStyle === 'fireflies' ? 0.30 : 0.24;
    this.ambMat.opacity = theme.particleStyle === 'snowfall' ? 0.85 : 0.68;

    this.rebuildThemeDecor(theme);
  }

  applyWallInstanceColors(isLego) {
    if (!this.wallInstEntries) return;
    const white = new THREE.Color(0xffffff);
    for (const { mesh, coords } of this.wallInstEntries) {
      for (let i = 0; i < coords.length; i++) {
        const c = coords[i];
        const col = isLego
          ? (this.legoTileColors.get(`${c.tileX},${c.tileY}`) || white)
          : white;
        mesh.setColorAt(i, col);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  rebuildThemeDecor(theme) {
    // Clean up old theme props & dispose geometries/materials cleanly
    this.legoStudMat = null;
    while (this.themeDecorGroup.children.length > 0) {
      const child = this.themeDecorGroup.children[0];
      this.themeDecorGroup.remove(child);
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    }

    const wallTiles = this.wallTilesCache;
    const dummy = new THREE.Object3D();

    if (theme.decorStyle === 'legoStuds') {
      // Iconic glossy 3D cylindrical LEGO studs molded in the exact same color as each brick underneath!
      const studGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 16);
      const studMat = new THREE.MeshStandardMaterial({
        color: theme.wallCap.color,
        emissive: theme.wallCap.emissive,
        emissiveIntensity: theme.wallCap.emissiveIntensity,
        roughness: theme.wallCap.roughness,
        metalness: theme.wallCap.metalness,
      });
      this.legoStudMat = studMat;
      const inst = new THREE.InstancedMesh(studGeo, studMat, wallTiles.length);
      inst.castShadow = true;
      inst.receiveShadow = true;

      const fallbackColor = new THREE.Color(0xffffff);
      wallTiles.forEach((t, i) => {
        dummy.position.set(t.x, 0.65, t.y);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        inst.setColorAt(i, this.legoTileColors.get(`${t.x},${t.y}`) || fallbackColor);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.themeDecorGroup.add(inst);
    } else if (theme.decorStyle === 'snowCaps') {
      // Soft rounded 3D snowdrift cushions atop walls + miniature frosted pine trees along outer flanks!
      const puffGeo = new THREE.SphereGeometry(0.32, 12, 8);
      const puffMat = new THREE.MeshStandardMaterial({
        color: 0xf4fbff,
        emissive: 0x8bc8ff,
        emissiveIntensity: 0.25,
        roughness: 0.72,
      });
      const snowTiles = wallTiles.filter((t) => ((t.x * 7 + t.y * 13) % 3 === 0));
      const puffs = new THREE.InstancedMesh(puffGeo, puffMat, snowTiles.length);
      snowTiles.forEach((t, i) => {
        const s = 0.85 + ((t.x + t.y) % 3) * 0.14;
        dummy.position.set(t.x, 0.60, t.y);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, 0.34, s);
        dummy.updateMatrix();
        puffs.setMatrixAt(i, dummy.matrix);
      });
      puffs.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(puffs);

      // Cute low-poly frosted snow pines framing outside left & right board edges
      const treeCoords = [
        [-2.2, 4], [-2.2, 10], [-2.2, 18], [-2.2, 26],
        [COLS + 1.2, 4], [COLS + 1.2, 10], [COLS + 1.2, 18], [COLS + 1.2, 26],
      ];
      const coneGeo = new THREE.ConeGeometry(0.68, 1.75, 7);
      const coneMat = new THREE.MeshStandardMaterial({
        color: 0x1e6b62,
        emissive: 0x0b2e33,
        emissiveIntensity: 0.35,
        roughness: 0.6,
      });
      const snowTipGeo = new THREE.ConeGeometry(0.42, 0.72, 7);
      const trees = new THREE.InstancedMesh(coneGeo, coneMat, treeCoords.length);
      const tips = new THREE.InstancedMesh(snowTipGeo, puffMat, treeCoords.length);
      treeCoords.forEach(([tx, tz], i) => {
        dummy.position.set(tx, 0.9, tz);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        trees.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tx, 1.52, tz);
        dummy.updateMatrix();
        tips.setMatrixAt(i, dummy.matrix);
      });
      trees.instanceMatrix.needsUpdate = true;
      tips.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(trees, tips);
    } else if (theme.decorStyle === 'jungleFoliage') {
      // Lush 3D emerald moss bushes & golden temple corner accents on wall tops!
      const bushGeo = new THREE.DodecahedronGeometry(0.24, 0);
      const bushMat = new THREE.MeshStandardMaterial({
        color: 0x3be05f,
        emissive: 0x0f5c22,
        emissiveIntensity: 0.45,
        roughness: 0.65,
      });
      const foliageTiles = wallTiles.filter((t) => ((t.x * 11 + t.y * 5) % 4 === 0));
      const bushes = new THREE.InstancedMesh(bushGeo, bushMat, foliageTiles.length);
      foliageTiles.forEach((t, i) => {
        const sc = 0.75 + ((t.x * 3 + t.y) % 4) * 0.16;
        dummy.position.set(t.x, 0.68, t.y);
        dummy.rotation.set(0.3 * i, 0.7 * i, 0);
        dummy.scale.set(sc * 1.15, sc * 0.62, sc * 1.15);
        dummy.updateMatrix();
        bushes.setMatrixAt(i, dummy.matrix);
      });
      bushes.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(bushes);

      // Stylized golden Mayan obelisks flanking outside the temple maze
      const totemCoords = [[-2.1, 6], [-2.1, 24], [COLS + 1.1, 6], [COLS + 1.1, 24]];
      const totemGeo = new THREE.CylinderGeometry(0.32, 0.52, 1.7, 4);
      const totemMat = new THREE.MeshStandardMaterial({
        color: 0xd4a442,
        emissive: 0x5c3c08,
        emissiveIntensity: 0.45,
        roughness: 0.5,
      });
      const totems = new THREE.InstancedMesh(totemGeo, totemMat, totemCoords.length);
      totemCoords.forEach(([tx, tz], i) => {
        dummy.position.set(tx, 0.85, tz);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        totems.setMatrixAt(i, dummy.matrix);
      });
      totems.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(totems);
    } else if (theme.decorStyle === 'scifiConduits') {
      // Glowing holographic energy nodes spaced cleanly along corridor wall hubs!
      const nodeGeo = new THREE.OctahedronGeometry(0.15, 0);
      const nodeMat = new THREE.MeshStandardMaterial({
        color: 0x4affdf,
        emissive: 0x00f5c8,
        emissiveIntensity: 1.5,
        roughness: 0.12,
        metalness: 0.3,
      });
      const nodeTiles = wallTiles.filter((t) => ((t.x % 3 === 0 && t.y % 3 === 0)));
      const nodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeTiles.length);
      nodeTiles.forEach((t, i) => {
        dummy.position.set(t.x, 0.74, t.y);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.set(1, 1.15, 1);
        dummy.updateMatrix();
        nodes.setMatrixAt(i, dummy.matrix);
      });
      nodes.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(nodes);
    } else if (theme.decorStyle === 'volcanoCracks') {
      // Glowing molten obsidian-magma crystal vents along wall ridges!
      const crystalGeo = new THREE.ConeGeometry(0.16, 0.34, 5);
      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xffa629,
        emissive: 0xff4500,
        emissiveIntensity: 1.6,
        roughness: 0.25,
      });
      const ventTiles = wallTiles.filter((t) => ((t.x * 5 + t.y * 9) % 5 === 0));
      const vents = new THREE.InstancedMesh(crystalGeo, crystalMat, ventTiles.length);
      ventTiles.forEach((t, i) => {
        dummy.position.set(t.x, 0.72, t.y);
        dummy.rotation.set(0.12, i * 0.9, 0);
        dummy.scale.set(1, 0.85 + (i % 3) * 0.25, 1);
        dummy.updateMatrix();
        vents.setMatrixAt(i, dummy.matrix);
      });
      vents.instanceMatrix.needsUpdate = true;
      this.themeDecorGroup.add(vents);
    }
  }

  rebuildPellets() {
    while (this.pelletGroup.children.length > 0) {
      this.pelletGroup.remove(this.pelletGroup.children[0]);
    }
    this.dotMeshes.clear();
    this.powerMeshes.clear();

    const dotGeo = new THREE.SphereGeometry(0.145, 10, 10);
    const dotMat = this.dotMat;

    const powerGeo = new THREE.SphereGeometry(0.32, 16, 16);
    const powerMat = new THREE.MeshStandardMaterial({
      color: 0xfff5c0,
      emissive: 0xffc838,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });

    const maze = this.engine.maze;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = maze.grid[y][x];
        const key = `${x},${y}`;
        if (t === TILE.DOT) {
          const m = new THREE.Mesh(dotGeo, dotMat);
          m.position.set(x, 0.28, y);
          this.pelletGroup.add(m);
          this.dotMeshes.set(key, m);
        } else if (t === TILE.POWER) {
          const group = new THREE.Group();
          group.position.set(x, 0.38, y);

          const orb = new THREE.Mesh(powerGeo, powerMat);
          group.add(orb);

          // Glowing golden halo disc on the floor under each power pellet
          const halo = new THREE.Mesh(
            new THREE.PlaneGeometry(1.45, 1.45),
            new THREE.MeshBasicMaterial({
              map: this.sprites.radialGlow,
              color: 0xffbe2e,
              transparent: true,
              opacity: 0.65,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            })
          );
          halo.rotation.x = -Math.PI / 2;
          halo.position.y = -0.35;
          group.add(halo);

          this.pelletGroup.add(group);
          this.powerMeshes.set(key, group);
        }
      }
    }
  }

  makeFloorDisc(colorHex, size, opacity, additive = false) {
    const mat = new THREE.MeshBasicMaterial({
      map: this.sprites.radialGlow,
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.025;
    return mesh;
  }

  buildPacman3D() {
    // True full-3D hinged-jaw Pac-Man with sculpted inner mouth cavity and directional 3D eyes!
    // Local +Z is forward (movement direction), +Y is up.
    const R = 0.56;
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffe01a,
      emissive: 0x8a5200,
      emissiveIntensity: 0.36,
      roughness: 0.22,
      metalness: 0.08,
    });

    const mouthInsideMat = new THREE.MeshStandardMaterial({
      color: 0x7c1022,
      emissive: 0x3b050f,
      emissiveIntensity: 0.55,
      roughness: 0.55,
      metalness: 0.05,
    });

    const tongueMat = new THREE.MeshStandardMaterial({
      color: 0xff5a7a,
      emissive: 0x6b1228,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });

    // === UPPER JAW (hinges up around X axis) ===
    const upperJaw = new THREE.Group();
    const upperDome = new THREE.Mesh(
      new THREE.SphereGeometry(R, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2),
      bodyMat
    );
    upperDome.castShadow = true;
    upperDome.receiveShadow = true;
    upperJaw.add(upperDome);

    // Front half-disc interior roof of the mouth (z >= 0, facing -Y)
    const upperCap = new THREE.Mesh(
      new THREE.CircleGeometry(R * 0.996, 28, 0, Math.PI),
      mouthInsideMat
    );
    upperCap.rotation.x = Math.PI / 2;
    upperJaw.add(upperCap);

    // Expressive 3D eyes mounted on the upper brow, looking squarely forward (+Z) in movement direction
    const scleraMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdde8ff,
      emissiveIntensity: 0.3,
      roughness: 0.15,
    });
    const pupilMat = new THREE.MeshStandardMaterial({
      color: 0x0a1026,
      roughness: 0.1,
      metalness: 0.2,
    });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    this.pacPupilGroups = [];
    const scleraGeo = new THREE.SphereGeometry(0.135, 18, 16);
    const pupilGeo = new THREE.SphereGeometry(0.078, 14, 14);
    const glintGeo = new THREE.SphereGeometry(0.026, 10, 10);

    for (const side of [-1, 1]) {
      const eyeSocket = new THREE.Group();
      // Placed proudly on the upper front brow so they read clearly from every isometric angle
      eyeSocket.position.set(side * 0.21, 0.31, 0.38);
      eyeSocket.rotation.y = side * 0.24;
      eyeSocket.rotation.x = -0.22;

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(0.84, 1.12, 0.62);
      eyeSocket.add(sclera);

      const pupilGroup = new THREE.Group();
      pupilGroup.position.set(0, 0.005, 0.064);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.set(0.88, 1.1, 0.55);
      pupilGroup.add(pupil);

      const glint = new THREE.Mesh(glintGeo, glintMat);
      glint.position.set(-0.022, 0.036, 0.036);
      pupilGroup.add(glint);

      eyeSocket.add(pupilGroup);
      upperJaw.add(eyeSocket);
      this.pacPupilGroups.push({ group: pupilGroup, side });
    }

    // === LOWER JAW (hinges down around X axis) ===
    const lowerJaw = new THREE.Group();
    const lowerDome = new THREE.Mesh(
      new THREE.SphereGeometry(R, 32, 18, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      bodyMat
    );
    lowerDome.castShadow = true;
    lowerDome.receiveShadow = true;
    lowerJaw.add(lowerDome);

    // Front half-disc interior floor of the mouth (z >= 0, facing +Y)
    const lowerCap = new THREE.Mesh(
      new THREE.CircleGeometry(R * 0.996, 28, Math.PI, Math.PI),
      mouthInsideMat
    );
    lowerCap.rotation.x = -Math.PI / 2;
    lowerJaw.add(lowerCap);

    // Subtle sculpted 3D tongue nestled inside the lower jaw
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), tongueMat);
    tongue.scale.set(1.05, 0.3, 1.15);
    tongue.position.set(0, 0.03, 0.19);
    lowerJaw.add(tongue);

    // Inner rear throat core sphere so deep mouth angles look rich and solid
    const throat = new THREE.Mesh(new THREE.SphereGeometry(R * 0.52, 16, 14), mouthInsideMat);
    group.add(throat);

    group.add(upperJaw, lowerJaw);
    this.pacUpperJaw = upperJaw;
    this.pacLowerJaw = lowerJaw;
    this.pacGroup = group;
    this.scene.add(group);
  }

  buildGhostSkirtGeometry(radius, height, lobes = 6) {
    // Sculpted 3D rounded bell skirt with smooth undulating 3D scalloped bottom lobes!
    const radialSegs = 54;
    const heightSegs = 12;
    const geo = new THREE.CylinderGeometry(radius, radius * 1.09, height, radialSegs, heightSegs, true);
    const pos = geo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const theta = Math.atan2(vz, vx);
      // t = 0 at top seam (meets dome), t = 1 at bottom hem
      const t = THREE.MathUtils.clamp((height / 2 - vy) / height, 0, 1);

      // Smoothly round/curve the skirt profile outward then tuck slightly at the very tips
      const bellCurve = 1.0 + Math.sin(t * Math.PI * 0.85) * 0.055;
      const wave = Math.cos(theta * lobes);
      // Radial puff on each lobe so the skirt feels genuinely plush & 3D
      const lobeRadial = 1.0 + (t * t) * wave * 0.065;
      const rScale = bellCurve * lobeRadial;

      // Vertical scalloped wave along the lower half of the skirt
      const scallopDrop = (t * t) * (wave * 0.085);

      pos.setXYZ(i, vx * rScale, vy - scallopDrop, vz * rScale);
    }

    geo.computeVertexNormals();
    return geo;
  }

  buildGhost3D(ghost) {
    // True full-3D sculpted ghost matching Pac-Man's glossy 3D proportions (local +Z = forward)
    const R = 0.50;
    const domeY = 0.58;
    const skirtH = 0.50;

    const group = new THREE.Group();
    const baseColor = new THREE.Color(ghost.color);
    const baseEmissive = baseColor.clone().multiplyScalar(0.36);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: baseColor.clone(),
      emissive: baseEmissive.clone(),
      emissiveIntensity: 0.72,
      roughness: 0.22,
      metalness: 0.08,
    });

    const bodyGroup = new THREE.Group();

    // 1. Glossy rounded upper dome
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(R, 30, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      bodyMat
    );
    dome.position.y = domeY;
    dome.castShadow = true;
    dome.receiveShadow = true;
    bodyGroup.add(dome);

    // 2. Sculpted 3D rounded wavy skirt (rotates gently to ripple seamlessly!)
    const skirtGeo = this.buildGhostSkirtGeometry(R, skirtH, 6);
    const skirtMesh = new THREE.Mesh(skirtGeo, bodyMat);
    skirtMesh.position.y = domeY - skirtH / 2 + 0.005;
    skirtMesh.castShadow = true;
    skirtMesh.receiveShadow = true;
    bodyGroup.add(skirtMesh);

    // Subtle dark recessed interior underside plug so low angles never look hollow
    const innerPlug = new THREE.Mesh(
      new THREE.CircleGeometry(R * 0.96, 24),
      new THREE.MeshBasicMaterial({ color: 0x090b1c, side: THREE.DoubleSide })
    );
    innerPlug.rotation.x = Math.PI / 2;
    innerPlug.position.y = 0.20;
    bodyGroup.add(innerPlug);

    group.add(bodyGroup);

    // 3. Normal & Eaten 3D Expressive Eyes (mounted on front +Z brow)
    const normalEyesGroup = new THREE.Group();
    const scleraMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdce8ff,
      emissiveIntensity: 0.35,
      roughness: 0.14,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: 0x1034d4,
      emissive: 0x091d80,
      emissiveIntensity: 0.45,
      roughness: 0.15,
    });
    const pupilMat = new THREE.MeshStandardMaterial({
      color: 0x050b24,
      roughness: 0.1,
    });
    const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const scleraGeo = new THREE.SphereGeometry(0.145, 18, 16);
    const irisGeo = new THREE.SphereGeometry(0.088, 14, 14);
    const pupilGeo = new THREE.SphereGeometry(0.052, 12, 12);
    const glintGeo = new THREE.SphereGeometry(0.024, 10, 10);

    for (const side of [-1, 1]) {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.185, domeY + 0.11, 0.395);
      eyeSocket.rotation.y = side * 0.25;
      eyeSocket.rotation.x = -0.1;

      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(0.84, 1.14, 0.64);
      eyeSocket.add(sclera);

      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.set(0.88, 1.08, 0.55);
      iris.position.set(0, 0, 0.068);
      eyeSocket.add(iris);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.set(0.9, 1.05, 0.5);
      pupil.position.set(0, 0, 0.098);
      eyeSocket.add(pupil);

      const glint = new THREE.Mesh(glintGeo, glintMat);
      glint.position.set(-0.024, 0.042, 0.112);
      eyeSocket.add(glint);

      normalEyesGroup.add(eyeSocket);
    }
    group.add(normalEyesGroup);

    // 4. Frightened 3D Face (glowing little rounded eyes + 3D zig-zag worried mouth!)
    const frightFaceGroup = new THREE.Group();
    const frightFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffd2a6,
      emissive: 0xffb878,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    const fEyeGeo = new THREE.SphereGeometry(0.072, 14, 12);
    for (const side of [-1, 1]) {
      const fe = new THREE.Mesh(fEyeGeo, frightFaceMat);
      fe.scale.set(0.85, 1.18, 0.65);
      fe.position.set(side * 0.16, domeY + 0.10, 0.45);
      frightFaceGroup.add(fe);
    }

    // Sculpted 3D zig-zag mouth wrapping smoothly across the front curve
    const mouthPts = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * 2 - 1; // -1 to +1
      const angle = u * 0.56;
      const mx = Math.sin(angle) * (R + 0.025);
      const mz = Math.cos(angle) * (R + 0.025);
      const my = domeY - 0.12 + (i % 2 === 1 ? 0.042 : -0.036);
      mouthPts.push(new THREE.Vector3(mx, my, mz));
    }
    const mouthCurve = new THREE.CatmullRomCurve3(mouthPts, false, 'catmullrom', 0.15);
    const mouthTube = new THREE.Mesh(
      new THREE.TubeGeometry(mouthCurve, 28, 0.032, 8, false),
      frightFaceMat
    );
    frightFaceGroup.add(mouthTube);
    frightFaceGroup.visible = false;
    group.add(frightFaceGroup);

    this.scene.add(group);
    return {
      group,
      bodyGroup,
      skirtMesh,
      bodyMat,
      normalEyesGroup,
      frightFaceGroup,
      frightFaceMat,
      baseColor,
      baseEmissive,
      yaw: -Math.PI / 2,
    };
  }

  buildEntities() {
    // === FULL 3D PAC-MAN + SHADOW + AURA + TURN INDICATOR ===
    this.buildPacman3D();

    this.pacShadow = this.makeFloorDisc(0x000000, 1.18, 0.58, false);
    this.pacAura = this.makeFloorDisc(0xffd433, 1.9, 0.36, true);
    this.pacAura.position.y = 0.03;

    // 3D Jump Ground-Target Ring (crystal-clear depth alignment when vaulting over ghosts!)
    this.pacJumpRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.46, 24),
      new THREE.MeshBasicMaterial({
        color: 0x62f6ff,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.pacJumpRing.rotation.x = -Math.PI / 2;
    this.pacJumpRing.position.y = 0.035;
    this.pacJumpRing.visible = false;

    this.scene.add(this.pacShadow, this.pacAura, this.pacJumpRing);

    // Buffered next-turn floor chevron indicator (great playability aid!)
    this.turnArrow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.65, 0.65),
      new THREE.MeshBasicMaterial({
        map: this.sprites.arrowTexture,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.turnArrow.rotation.x = -Math.PI / 2;
    this.turnArrow.position.y = 0.04;
    this.scene.add(this.turnArrow);

    // === FULL 3D GHOSTS + FLOOR GLOW POOLS ===
    this.ghostVisuals = new Map();
    for (const g of this.engine.ghosts) {
      const ghost3D = this.buildGhost3D(g);
      const shadow = this.makeFloorDisc(0x000000, 1.15, 0.55, false);
      const glow = this.makeFloorDisc(g.glowColor, 2.05, 0.42, true);
      glow.position.y = 0.03;
      this.scene.add(shadow, glow);

      this.ghostVisuals.set(g.id, { ...ghost3D, shadow, glow });
    }

    // === BONUS FRUIT SPRITE ===
    const fruitMat = new THREE.SpriteMaterial({
      map: this.sprites.fruits.cherry,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    this.fruitSprite = new THREE.Sprite(fruitMat);
    this.fruitSprite.scale.set(1.32, 1.32, 1);
    this.fruitSprite.renderOrder = 10;
    this.fruitSprite.visible = false;
    this.scene.add(this.fruitSprite);

    this.fruitGlow = this.makeFloorDisc(0xff6688, 1.8, 0.55, true);
    this.fruitGlow.visible = false;
    this.scene.add(this.fruitGlow);
  }

  bindEngineEvents() {
    this.engine.on('mazeReset', ({ level }) => {
      this.applyThemeForLevel(level || this.engine.level);
      this.rebuildPellets();
      this.clearTransients();
    });

    this.engine.on('dotEaten', ({ x, y }) => {
      const key = `${x},${y}`;
      const mesh = this.dotMeshes.get(key);
      if (mesh) {
        this.pelletGroup.remove(mesh);
        this.dotMeshes.delete(key);
      }
      if (!this.isFpvMode()) {
        this.spawnBurst(x, 0.32, y, 0xffd873, 5, 2.2, 0.28);
      }
    });

    this.engine.on('powerPellet', ({ x, y }) => {
      const key = `${x},${y}`;
      const grp = this.powerMeshes.get(key);
      if (grp) {
        this.pelletGroup.remove(grp);
        this.powerMeshes.delete(key);
      }
      if (!this.isFpvMode()) {
        this.spawnBurst(x, 0.45, y, 0xffe45e, 22, 5.2, 0.55);
      }
      this.spawnShockwave(x, y, 0x4caeff, 6.5, 0.6);
      this.addShake(0.32);
    });

    this.engine.on('ghostEaten', ({ points, x, y, isDemo }) => {
      this.spawnBurst(x, 0.65, y, 0x4ef6ff, 26, 6.2, 0.65);
      this.spawnShockwave(x, y, 0x4ef6ff, 4.4, 0.48);
      if (!isDemo) {
        this.spawnPopup(x, y, String(points), '#52f7ff');
        this.addShake(0.42);
      }
    });

    this.engine.on('pacmanJump', ({ x, y }) => {
      if (!this.isFpvMode()) {
        this.spawnBurst(x, 0.15, y, 0xfff080, 10, 2.8, 0.32);
        this.spawnShockwave(x, y, 0xffe44d, 1.7, 0.28);
      }
    });

    this.engine.on('pacmanLand', ({ x, y, primary }) => {
      if (primary && !this.isFpvMode()) {
        this.spawnBurst(x, 0.1, y, 0xd8ebff, 8, 2.4, 0.26);
        this.spawnShockwave(x, y, 0x8cd8ff, 1.5, 0.22);
      }
    });

    this.engine.on('ghostJumped', ({ points, x, y, isDemo }) => {
      this.spawnBurst(x, 1.05, y, 0x7eff9b, 14, 4.2, 0.42);
      if (!isDemo) {
        this.spawnPopup(x, y, `+${points}`, '#7eff9b');
      }
    });

    this.engine.on('fruitSpawned', ({ x, y, color }) => {
      this.spawnShockwave(x, y, new THREE.Color(color).getHex(), 3.2, 0.5);
    });

    this.engine.on('fruitEaten', ({ x, y, points, color }) => {
      const hex = new THREE.Color(color).getHex();
      this.spawnBurst(x, 0.55, y, hex, 24, 5.4, 0.6);
      this.spawnPopup(x, y, String(points), '#ff92d0');
      this.addShake(0.2);
    });

    this.engine.on('extraLife', ({ x, y }) => {
      this.spawnPopup(x, y, '1UP!', '#6bff7b');
      this.spawnShockwave(x, y, 0x6bff7b, 5.5, 0.7);
    });

    this.engine.on('pacmanDied', ({ x, y }) => {
      this.spawnBurst(x, 0.55, y, 0xffe23b, 32, 6.0, 0.9);
      this.spawnShockwave(x, y, 0xff4b4b, 5.0, 0.75);
      this.addShake(0.55);
    });

    this.engine.on('warp', ({ x, y }) => {
      this.spawnBurst(x, 0.5, y, 0x3cecff, 16, 4.5, 0.45);
    });
  }

  clearTransients() {
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    for (const s of this.shockwaves) this.scene.remove(s.mesh);
    this.shockwaves = [];
    for (const pop of this.popups) this.scene.remove(pop.sprite);
    this.popups = [];
  }

  addShake(amount) {
    this.shakeIntensity = Math.min(0.85, Math.max(this.shakeIntensity, amount));
  }

  spawnBurst(x, y, z, colorHex, count, speed, life) {
    const geo = new THREE.SphereGeometry(0.11, 6, 6);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.65) * speed;
      const vy = 1.4 + Math.random() * 3.6;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy,
        vz: Math.sin(angle) * spd,
        life,
        maxLife: life,
      });
    }
  }

  spawnShockwave(x, z, colorHex, maxScale, duration) {
    const geo = new THREE.RingGeometry(0.32, 0.48, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.08, z);
    this.scene.add(mesh);
    this.shockwaves.push({
      mesh,
      maxScale,
      age: 0,
      duration,
    });
  }

  spawnPopup(x, z, text, color) {
    const tex = createPopupTexture(text, color);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.3, 1.15, 1);
    sprite.position.set(x, 1.35, z);
    sprite.renderOrder = 20;
    this.scene.add(sprite);
    this.popups.push({
      sprite,
      age: 0,
      duration: 1.05,
    });
  }

  cycleCameraMode() {
    this.cameraModeIndex = (this.cameraModeIndex + 1) % CAMERA_MODES.length;
    const mode = CAMERA_MODES[this.cameraModeIndex];
    if (mode.id === 'fpv') {
      this.fpvYaw = this.pacYaw;
    }
    return mode;
  }

  getCameraMode() {
    return CAMERA_MODES[this.cameraModeIndex];
  }

  isFpvMode() {
    return CAMERA_MODES[this.cameraModeIndex].id === 'fpv';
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
    this.updateMazeEffects(dt);
    this.updatePacmanVisuals(dt);
    this.updateGhostVisuals(dt);
    this.updateFruitVisuals();
    this.updateTransients(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  updateMazeEffects(dt) {
    const theme = this.currentTheme;

    // Power pellet smooth pulsing
    const pulse = 1 + Math.sin(this.time * 8.0) * 0.22;
    for (const grp of this.powerMeshes.values()) {
      grp.children[0].scale.setScalar(pulse);
      grp.children[1].scale.setScalar(0.92 + Math.sin(this.time * 8.0) * 0.25);
    }

    // Warp tunnel portal gentle shimmer & rotating inner energy rings
    for (const ring of this.portalRings) {
      ring.scale.setScalar(1 + Math.sin(this.time * 4.5) * 0.05);
    }
    if (this.portalInnerRings) {
      for (let i = 0; i < this.portalInnerRings.length; i++) {
        const inner = this.portalInnerRings[i];
        inner.rotation.x = this.time * (i === 0 ? 3.2 : -3.2);
        inner.scale.setScalar(0.86 + Math.sin(this.time * 6.5 + i) * 0.14);
      }
    }

    // Animate theme-specific ambient weather particles!
    const ambPos = this.ambGeo.attributes.position;
    const style = theme.particleStyle;
    for (let i = 0; i < ambPos.count; i++) {
      let x = ambPos.getX(i);
      let y = ambPos.getY(i);
      let z = ambPos.getZ(i);
      const seed = this.ambSeeds[i];

      if (style === 'snowfall') {
        y -= dt * (1.8 + (i % 4) * 0.45);
        x += Math.sin(this.time * 1.4 + seed) * dt * 0.7;
        if (y < 0) y = 13.5;
      } else if (style === 'embers' || style === 'cyberData') {
        y += dt * (1.4 + (i % 4) * 0.5);
        x += Math.cos(this.time * 1.6 + seed) * dt * 0.4;
        if (y > 13.5) y = 0.2;
      } else if (style === 'fireflies') {
        y = 1.4 + Math.sin(this.time * 1.5 + seed) * 1.1 + (i % 3) * 0.9;
        x += Math.sin(this.time * 0.8 + seed) * dt * 0.55;
        z += Math.cos(this.time * 0.9 + seed) * dt * 0.55;
      } else {
        // Gentle arcade star drift
        y += Math.sin(this.time * 0.5 + seed) * dt * 0.15;
      }
      ambPos.setXYZ(i, x, y, z);
    }
    ambPos.needsUpdate = true;

    // Level Clear classic arcade flashing maze walls!
    if (this.engine.state === GAME_STATE.LEVEL_CLEAR) {
      const whiteFlash = Math.floor(this.time * 7) % 2 === 0;
      if (whiteFlash) {
        this.wallBodyMat.color.setHex(0xe8f0ff);
        this.wallBodyMat.emissive.setHex(0x88b4ff);
        this.wallCapMat.color.setHex(0xffffff);
        this.wallCapMat.emissive.setHex(0xffffff);
      } else {
        this.wallBodyMat.color.setHex(theme.wallBody.color);
        this.wallBodyMat.emissive.setHex(theme.wallBody.emissive);
        this.wallCapMat.color.setHex(theme.wallCap.color);
        this.wallCapMat.emissive.setHex(theme.wallCap.emissive);
      }
      if (this.legoStudMat) {
        this.legoStudMat.color.copy(this.wallCapMat.color);
        this.legoStudMat.emissive.copy(this.wallCapMat.emissive);
      }
      return;
    }

    // Energized frightened atmosphere tint blended cleanly over active theme's walls!
    const targetMix = this.engine.frightTimer > 0 ? 1 : 0;
    this.frightEnvMix += (targetMix - this.frightEnvMix) * Math.min(1, dt * 6);

    const baseBody = new THREE.Color(theme.wallBody.color);
    const frightBody = new THREE.Color(theme.frightBodyHex);
    this.wallBodyMat.color.copy(baseBody).lerp(frightBody, this.frightEnvMix);
    this.wallBodyMat.emissive.setHex(this.frightEnvMix > 0.35 ? 0x1e0e6e : theme.wallBody.emissive);

    const baseCap = new THREE.Color(theme.wallCap.color);
    const frightCap = new THREE.Color(theme.frightCapHex);
    this.wallCapMat.color.copy(baseCap).lerp(frightCap, this.frightEnvMix);
    this.wallCapMat.emissive.copy(new THREE.Color(theme.wallCap.emissive)).lerp(frightCap, this.frightEnvMix);
    if (this.legoStudMat) {
      this.legoStudMat.color.copy(this.wallCapMat.color);
      this.legoStudMat.emissive.copy(this.wallCapMat.emissive);
    }
  }

  updatePacmanVisuals(dt = 0.016) {
    const p = this.engine.pacman;
    const isDying = this.engine.state === GAME_STATE.DYING;
    const isGhostChompPause = this.engine.state === GAME_STATE.GHOST_EATEN_PAUSE;

    const isFpv = this.isFpvMode();
    // Hide Pac-Man's own 3D mesh/aura in FPV so the corridor view is 100% unobstructed!
    this.pacGroup.visible = !isFpv || isDying;
    this.pacShadow.visible = !isFpv;
    this.pacAura.visible = !isFpv && !isDying;

    const bob = p.moving && !isDying && p.z < 0.02 ? Math.abs(Math.sin(p.mouthPhase * 0.5)) * 0.075 : 0;
    this.pacGroup.position.set(p.x, 0.62 + bob + p.z, p.y);
    this.pacShadow.position.set(p.x, 0.025, p.y);
    // Shrink and soften floor shadow realistically as Pac-Man jumps higher!
    const shadowScale = Math.max(0.42, 1.0 - p.z * 0.34);
    this.pacShadow.scale.setScalar(shadowScale);
    this.pacShadow.material.opacity = Math.max(0.22, 0.58 - p.z * 0.22);

    this.pacAura.position.set(p.x, 0.03, p.y);
    this.pacAura.scale.setScalar(1.0 + p.z * 0.22);
    this.pacLight.position.set(p.x, 1.45 + p.z, p.y);

    // Golden-cyan jump target ring on floor directly beneath Pac-Man during aerial jumps
    if (this.pacJumpRing) {
      const showRing = !isFpv && !isDying && p.z > 0.04;
      this.pacJumpRing.visible = showRing;
      if (showRing) {
        this.pacJumpRing.position.set(p.x, 0.035, p.y);
        const rScale = 0.92 + Math.min(0.65, p.z * 0.42);
        this.pacJumpRing.scale.setScalar(rScale);
        this.pacJumpRing.material.color.setHex(p.z > 0.55 ? 0x62f6ff : 0xffe229);
        this.pacJumpRing.material.opacity = 0.48 + Math.sin(this.time * 24) * 0.24;
      }
    }

    // Compute exact target yaw (+Z forward) matching direction of movement
    let targetYaw = this.pacYaw;
    if (p.facing === DIR.DOWN) targetYaw = 0;
    else if (p.facing === DIR.RIGHT) targetYaw = Math.PI / 2;
    else if (p.facing === DIR.UP) targetYaw = Math.PI;
    else if (p.facing === DIR.LEFT) targetYaw = -Math.PI / 2;

    if (isDying) {
      // Classic 3D arcade death: face upward, peel jaws wide open, spin & vanish!
      const prog = p.deathProgress;
      this.pacGroup.rotation.y = this.pacYaw + prog * Math.PI * 3.5;
      this.pacGroup.rotation.x = -prog * 0.65;
      const openAngle = Math.min(Math.PI * 0.52, prog * Math.PI * 0.62);
      this.pacUpperJaw.rotation.x = -openAngle;
      this.pacLowerJaw.rotation.x = openAngle;
      const sc = prog > 0.78 ? Math.max(0.01, 1 - (prog - 0.78) / 0.22) : 1;
      this.pacGroup.scale.setScalar(sc);
    } else {
      // Ultra-snappy shortest-angle yaw turn toward direction of movement
      let diff = targetYaw - this.pacYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnBlend = 1 - Math.exp(-44 * dt);
      this.pacYaw += diff * turnBlend;

      // Subtle playful jump pitch tilt (nose up on takeoff, slight nose-down on descent)
      const jumpPitch = p.jumpPhase === 'air' ? THREE.MathUtils.clamp(-p.vz * 0.038, -0.32, 0.28) : 0;
      this.pacGroup.rotation.order = 'YXZ';
      this.pacGroup.rotation.set(jumpPitch, this.pacYaw, 0);

      // Tactile squash-and-stretch on jump launch and landing bounce!
      const sy = 1 + p.squash;
      const sxz = 1 - p.squash * 0.5;
      this.pacGroup.scale.set(sxz, sy, sxz);

      // Smooth full-3D hinged jaw chomp animation (holds celebratory wide bite during ghost-eat hitstop!)
      const isReady = this.engine.state === GAME_STATE.READY;
      const chomp = isReady ? 0.14 : isGhostChompPause ? 0.88 : (Math.sin(p.mouthPhase * 1.15) * 0.5 + 0.5);
      const jawAngle = 0.04 + chomp * 0.58;
      this.pacUpperJaw.rotation.x = -jawAngle;
      this.pacLowerJaw.rotation.x = jawAngle;

      // Subtle eye glance ahead (and slight peek toward buffered turn if queued!)
      let glanceX = 0;
      if (p.nextDir !== DIR.NONE && p.nextDir !== p.facing) {
        const cross = p.facing.x * p.nextDir.y - p.facing.y * p.nextDir.x;
        glanceX = cross > 0 ? -0.022 : cross < 0 ? 0.022 : 0;
      }
      for (const item of this.pacPupilGroups) {
        item.group.position.x = glanceX;
      }
    }

    // Turn-buffer preview chevron when a perpendicular turn is queued
    if (
      this.engine.state === GAME_STATE.PLAYING &&
      p.nextDir !== DIR.NONE &&
      p.nextDir !== p.dir
    ) {
      this.turnArrow.material.opacity = 0.72 + Math.sin(this.time * 14) * 0.22;
      this.turnArrow.position.set(
        p.x + p.nextDir.x * 0.85,
        0.05,
        p.y + p.nextDir.y * 0.85
      );
      let rotZ = 0;
      if (p.nextDir === DIR.UP) rotZ = 0;
      else if (p.nextDir === DIR.DOWN) rotZ = Math.PI;
      else if (p.nextDir === DIR.LEFT) rotZ = Math.PI * 0.5;
      else if (p.nextDir === DIR.RIGHT) rotZ = -Math.PI * 0.5;
      this.turnArrow.rotation.z = rotZ;
    } else {
      this.turnArrow.material.opacity = 0;
    }
  }

  updateGhostVisuals(dt = 0.016) {
    const hideGhosts =
      this.engine.state === GAME_STATE.DYING ||
      this.engine.state === GAME_STATE.LEVEL_CLEAR;

    for (const g of this.engine.ghosts) {
      const vis = this.ghostVisuals.get(g.id);
      const light = this.ghostLights.get(g.id);
      if (!vis) continue;

      const hiddenForScore =
        this.engine.state === GAME_STATE.GHOST_EATEN_PAUSE &&
        this.engine.lastEatenGhostId === g.id;

      const visible = !hideGhosts && !hiddenForScore;
      vis.group.visible = visible;
      vis.shadow.visible = visible;
      vis.glow.visible = visible;
      light.intensity = visible ? 1.65 : 0;

      if (!visible) continue;

      // Smooth floating hover + playful skirt ripple animation!
      const hover = 0.07 + Math.sin(g.animTime * 8.5) * 0.055;
      vis.group.position.set(g.x, hover, g.y);
      vis.shadow.position.set(g.x, 0.025, g.y);
      vis.glow.position.set(g.x, 0.032, g.y);
      light.position.set(g.x, 1.15, g.y);

      // Rotate smoothly toward movement direction (+Z forward) so 3D eyes & face always look where the ghost moves!
      let targetYaw = vis.yaw;
      if (g.dir === DIR.DOWN) targetYaw = 0;
      else if (g.dir === DIR.RIGHT) targetYaw = Math.PI / 2;
      else if (g.dir === DIR.UP) targetYaw = Math.PI;
      else if (g.dir === DIR.LEFT) targetYaw = -Math.PI / 2;

      let diff = targetYaw - vis.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      vis.yaw += diff * (1 - Math.exp(-26 * dt));
      vis.group.rotation.set(0.06, vis.yaw, Math.sin(g.animTime * 9.0) * 0.04);

      // Continuous wavy 3D skirt flutter!
      vis.skirtMesh.rotation.y = g.animTime * 2.8;

      const isEaten = g.state === GHOST_STATE.EATEN || g.state === GHOST_STATE.ENTERING;
      const isFrightVisual =
        g.state === GHOST_STATE.FRIGHTENED ||
        ((g.state === GHOST_STATE.HOUSE || g.state === GHOST_STATE.EXITING) &&
          g.frightenedInHouse &&
          this.engine.frightTimer > 0);

      if (isEaten) {
        // Floating 3D eyes racing back to the ghost house!
        vis.bodyGroup.visible = false;
        vis.normalEyesGroup.visible = true;
        vis.frightFaceGroup.visible = false;
        vis.shadow.material.opacity = 0.22;
        vis.glow.material.color.setHex(0x6de8ff);
        vis.glow.material.opacity = 0.3;
        light.color.setHex(0x6de8ff);
        light.intensity = 1.0;
      } else if (isFrightVisual) {
        vis.bodyGroup.visible = true;
        vis.normalEyesGroup.visible = false;
        vis.frightFaceGroup.visible = true;
        vis.shadow.material.opacity = 0.55;

        if (g.frightenedFlash) {
          vis.bodyMat.color.setHex(0xf2f6ff);
          vis.bodyMat.emissive.setHex(0x8899bb);
          vis.frightFaceMat.color.setHex(0xe81c42);
          vis.frightFaceMat.emissive.setHex(0xa80b2a);
          vis.glow.material.color.setHex(0xffffff);
          light.color.setHex(0xffffff);
        } else {
          vis.bodyMat.color.setHex(0x2140ff);
          vis.bodyMat.emissive.setHex(0x10209e);
          vis.frightFaceMat.color.setHex(0xffd2a6);
          vis.frightFaceMat.emissive.setHex(0xffb878);
          vis.glow.material.color.setHex(0x2f5bff);
          light.color.setHex(0x2f5bff);
        }
        vis.glow.material.opacity = 0.45;
      } else {
        vis.bodyGroup.visible = true;
        vis.normalEyesGroup.visible = true;
        vis.frightFaceGroup.visible = false;
        vis.shadow.material.opacity = 0.55;
        vis.bodyMat.color.copy(vis.baseColor);
        vis.bodyMat.emissive.copy(vis.baseEmissive);
        vis.glow.material.color.setHex(g.glowColor);
        vis.glow.material.opacity = 0.44;
        light.color.setHex(g.glowColor);
      }
    }
  }

  updateFruitVisuals() {
    const f = this.engine.fruit;
    if (!f) {
      this.fruitSprite.visible = false;
      this.fruitGlow.visible = false;
      return;
    }
    this.fruitSprite.visible = true;
    this.fruitGlow.visible = true;
    this.fruitSprite.material.map = this.sprites.fruits[f.id] || this.sprites.fruits.cherry;
    const bob = 0.68 + Math.sin(this.time * 6) * 0.12;
    this.fruitSprite.position.set(f.x, bob, f.y);
    this.fruitGlow.position.set(f.x, 0.035, f.y);
    this.fruitGlow.material.color.set(f.color);
    this.fruitGlow.scale.setScalar(1 + Math.sin(this.time * 6) * 0.14);
  }

  updateTransients(dt) {
    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      p.mesh.material.opacity = ratio;
      p.mesh.scale.setScalar(0.4 + ratio * 0.85);
    }

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.age += dt;
      if (s.age >= s.duration) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = s.age / s.duration;
      const ease = 1 - (1 - t) * (1 - t);
      s.mesh.scale.setScalar(0.6 + ease * s.maxScale);
      s.mesh.material.opacity = (1 - t) * 0.85;
    }

    // Floating 3D Score Popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      if (pop.age >= pop.duration) {
        this.scene.remove(pop.sprite);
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
    const p = this.engine.pacman;
    const mode = CAMERA_MODES[this.cameraModeIndex].id;
    const aspect = this.camera.aspect || 1;
    const isPortrait = aspect < 0.95;

    // Smoothly adapt FOV & corridor wall height when entering/exiting FPV!
    const targetFov = mode === 'fpv' ? (isPortrait ? 82 : 74) : 34;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * (1 - Math.exp(-10 * dt));
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const targetWallScale = mode === 'fpv' ? 2.15 : 1.0;
    this.wallHeightScale += (targetWallScale - this.wallHeightScale) * (1 - Math.exp(-9 * dt));
    if (this.wallScaleGroup) {
      this.wallScaleGroup.scale.y = this.wallHeightScale;
    }

    // Camera shake decay
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.002) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * (mode === 'fpv' ? 0.28 : 1.1);
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * (mode === 'fpv' ? 0.28 : 1.1);
      this.shakeIntensity *= Math.exp(-9.0 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    if (mode === 'fpv') {
      // === IMMERSIVE FIRST-PERSON VIEW — DOWN INSIDE THE 3D MAZE ===
      let targetYaw = this.fpvYaw;
      if (p.facing === DIR.DOWN) targetYaw = 0;
      else if (p.facing === DIR.RIGHT) targetYaw = Math.PI / 2;
      else if (p.facing === DIR.UP) targetYaw = Math.PI;
      else if (p.facing === DIR.LEFT) targetYaw = -Math.PI / 2;

      let diff = targetYaw - this.fpvYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.fpvYaw += diff * (1 - Math.exp(-15 * dt));

      const fwdX = Math.sin(this.fpvYaw);
      const fwdZ = Math.cos(this.fpvYaw);

      const walkBob = p.moving && p.z < 0.02 ? Math.sin(p.mouthPhase * 0.55) * 0.04 : 0;
      const eyeY = 0.72 + walkBob + p.z;

      // Position camera cleanly inside the corridor at Pac-Man's eye level (soaring above walls when jumping!)
      const camX = p.x - fwdX * 0.14;
      const camZ = p.y - fwdZ * 0.14;

      // Look straight down the corridor (tilting slightly downward while high in a jump to spot ghosts below!)
      const lookDown = p.z * 0.28;
      const lookX = camX + fwdX * 6.0;
      const lookY = Math.max(0.25, eyeY - 0.12 - lookDown);
      const lookZ = camZ + fwdZ * 6.0;

      // Sync camCurrentPos/Target so switching back to ISO smoothly glides out
      this.camCurrentPos.set(camX, eyeY, camZ);
      this.camCurrentTarget.set(lookX, lookY, lookZ);

      this.camera.position.set(camX + shakeX, eyeY + shakeY, camZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      return;
    }

    const desiredTarget = new THREE.Vector3();
    const desiredPos = new THREE.Vector3();

    if (mode === 'follow') {
      // Classic Pac-Mania Close-Up Isometric Follow-Cam!
      const lookAheadX = p.facing.x * 1.45;
      const lookAheadZ = p.facing.y * 1.45;

      const tx = THREE.MathUtils.clamp(p.x + lookAheadX, 4.5, COLS - 5.5);
      const tz = THREE.MathUtils.clamp(p.y + lookAheadZ, 4.5, ROWS - 5.0);
      desiredTarget.set(tx, 0.35, tz);

      const zoomScale = isPortrait ? 1.24 : 1.0;
      const height = 13.8 * zoomScale;
      const zBack = 12.6 * zoomScale;
      const xSide = 3.8 * zoomScale;

      desiredPos.set(tx + xSide, height, tz + zBack);
    } else if (mode === 'diamond') {
      // Classic 45-degree Diamond Isometric Follow-Cam
      const tx = THREE.MathUtils.clamp(p.x, 4, COLS - 5);
      const tz = THREE.MathUtils.clamp(p.y, 4, ROWS - 5);
      desiredTarget.set(tx, 0.35, tz);

      const zoomScale = isPortrait ? 1.26 : 1.02;
      desiredPos.set(tx + 11.5 * zoomScale, 15.2 * zoomScale, tz + 11.5 * zoomScale);
    } else {
      // Full-Board Isometric Overview
      const cx = (COLS - 1) / 2;
      const cz = (ROWS - 1) / 2 + 0.5;
      desiredTarget.set(cx, 0, cz);

      const distScale = isPortrait ? Math.max(1.32, 1.05 / aspect) : 1.0;
      desiredPos.set(cx, 38.5 * distScale, cz + 25.5 * distScale);
    }

    const smooth = 1 - Math.exp(-7.8 * dt);
    this.camCurrentPos.lerp(desiredPos, smooth);
    this.camCurrentTarget.lerp(desiredTarget, smooth);

    this.camera.position.set(
      this.camCurrentPos.x + shakeX,
      this.camCurrentPos.y + shakeY,
      this.camCurrentPos.z
    );
    this.camera.lookAt(this.camCurrentTarget);
  }

  dispose() {
    for (const tex of this.floorTextures.values()) tex.dispose();
    for (const tex of this.wallTextures.values()) tex.dispose();
    for (const tex of this.wallBumpTextures.values()) tex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
