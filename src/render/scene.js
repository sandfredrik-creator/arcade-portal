import * as THREE from '../../vendor/three.module.min.js';
import { COLS, DIR, GAME_STATE, ROWS, TILE, TUNNEL_ROW } from '../game/constants.js';
import { GHOST_STATE } from '../game/ghosts.js';
import { createPopupTexture, createSpriteLibrary } from './sprites.js';

export const CAMERA_MODES = [
  { id: 'follow', label: 'ISO FOLLOW' },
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
    this.camCurrentPos = new THREE.Vector3(13.5, 16, 33);
    this.camCurrentTarget = new THREE.Vector3(13.5, 0, 23);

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
    this.bindEngineEvents();
    this.resize();
  }

  initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050816);
    this.scene.fog = new THREE.FogExp2(0x050816, 0.015);

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 140);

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

  createFloorTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#070b1e';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle arcade tile grid
    ctx.strokeStyle = 'rgba(38, 86, 210, 0.22)';
    ctx.lineWidth = 2;
    const step = 64;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Subtle inner tile dot accents
    ctx.fillStyle = 'rgba(55, 118, 255, 0.14)';
    for (let x = 32; x < 512; x += step) {
      for (let y = 32; y < 512; y += step) {
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(COLS / 4, ROWS / 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  buildBoard() {
    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    // Outer ambient arcade cabinet pedestal beneath the maze
    const baseGeo = new THREE.BoxGeometry(COLS + 2.4, 1.0, ROWS + 2.4);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x05091a,
      roughness: 0.65,
      metalness: 0.35,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.set((COLS - 1) / 2, -0.55, (ROWS - 1) / 2);
    baseMesh.receiveShadow = true;
    this.boardGroup.add(baseMesh);

    // Glossy grid maze floor
    const floorGeo = new THREE.PlaneGeometry(COLS + 0.6, ROWS + 0.6);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.createFloorTexture(),
      roughness: 0.42,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((COLS - 1) / 2, 0.0, (ROWS - 1) / 2);
    floor.receiveShadow = true;
    this.boardGroup.add(floor);

    // Starfield / neon floating dust backdrop outside the maze
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 90 + 14;
      starPos[i * 3 + 1] = -4 - Math.random() * 14;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 90 + 15;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x5d8cff,
      size: 0.24,
      transparent: true,
      opacity: 0.55,
    });
    this.scene.add(new THREE.Points(starGeo, starMat));

    // Shared neon wall materials (animated on power-pellet & level clear!)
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
          wallTiles.push({ x, y });
          const hasRight = x + 1 < COLS && maze.grid[y][x + 1] === TILE.WALL;
          const hasDown = y + 1 < ROWS && maze.grid[y + 1][x] === TILE.WALL;
          const hasDiag = x + 1 < COLS && y + 1 < ROWS && maze.grid[y + 1][x + 1] === TILE.WALL;
          if (hasRight) hBridges.push({ x: x + 0.5, y });
          if (hasDown) vBridges.push({ x, y: y + 0.5 });
          if (hasRight && hasDown && hasDiag) quadFills.push({ x: x + 0.5, y: y + 0.5 });
        }
      }
    }

    // Pac-Mania proportions: chunky 3D beveled walls low enough that sprites stand proud and crystal-clear!
    const wallH = 0.54;
    const bodyCore = 0.64;
    const capH = 0.08;
    const capInset = 0.44;
    const dummy = new THREE.Object3D();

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

      dummy.position.set(t.x, wallH + capH * 0.35, t.y);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    this.boardGroup.add(pillarInst, capInst);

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

      dummy.position.set(b.x, wallH + capH * 0.35, b.y);
      dummy.updateMatrix();
      hCapInst.setMatrixAt(i, dummy.matrix);
    });
    hBodyInst.instanceMatrix.needsUpdate = true;
    hCapInst.instanceMatrix.needsUpdate = true;
    this.boardGroup.add(hBodyInst, hCapInst);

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

      dummy.position.set(b.x, wallH + capH * 0.35, b.y);
      dummy.updateMatrix();
      vCapInst.setMatrixAt(i, dummy.matrix);
    });
    vBodyInst.instanceMatrix.needsUpdate = true;
    vCapInst.instanceMatrix.needsUpdate = true;
    this.boardGroup.add(vBodyInst, vCapInst);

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

        dummy.position.set(q.x, wallH + capH * 0.35, q.y);
        dummy.updateMatrix();
        qCapInst.setMatrixAt(i, dummy.matrix);
      });
      qBodyInst.instanceMatrix.needsUpdate = true;
      qCapInst.instanceMatrix.needsUpdate = true;
      this.boardGroup.add(qBodyInst, qCapInst);
    }

    // Ghost House glowing pink laser gate at (13..14, 12)
    const gateGeo = new THREE.BoxGeometry(2.15, 0.18, 0.22);
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0xffa6e6,
      emissive: 0xff59c7,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.ghostGate = new THREE.Mesh(gateGeo, gateMat);
    this.ghostGate.position.set(13.5, 0.42, 12);
    this.boardGroup.add(this.ghostGate);

    // Subtle tinted floor pad inside the Ghost House
    const housePad = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 2.7),
      new THREE.MeshBasicMaterial({
        color: 0x3b1b5e,
        transparent: true,
        opacity: 0.45,
      })
    );
    housePad.rotation.x = -Math.PI / 2;
    housePad.position.set(13.5, 0.015, 14);
    this.boardGroup.add(housePad);

    // Shimmering Warp Tunnel Portal Arches on left & right of row 14
    this.portalRings = [];
    const portalGeo = new THREE.TorusGeometry(0.68, 0.075, 12, 28);
    const portalMat = new THREE.MeshStandardMaterial({
      color: 0x5ceeff,
      emissive: 0x18c8ff,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    });
    for (const px of [-0.55, COLS - 0.45]) {
      const ring = new THREE.Mesh(portalGeo, portalMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(px, 0.68, TUNNEL_ROW);
      this.boardGroup.add(ring);
      this.portalRings.push(ring);
    }

    // Build pellets container
    this.pelletGroup = new THREE.Group();
    this.scene.add(this.pelletGroup);
    this.rebuildPellets();
  }

  rebuildPellets() {
    while (this.pelletGroup.children.length > 0) {
      this.pelletGroup.remove(this.pelletGroup.children[0]);
    }
    this.dotMeshes.clear();
    this.powerMeshes.clear();

    const dotGeo = new THREE.SphereGeometry(0.145, 10, 10);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: 0xffb866,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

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
    this.scene.add(this.pacShadow, this.pacAura);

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
    this.engine.on('mazeReset', () => {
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
      this.spawnBurst(x, 0.32, y, 0xffd873, 5, 2.2, 0.28);
    });

    this.engine.on('powerPellet', ({ x, y }) => {
      const key = `${x},${y}`;
      const grp = this.powerMeshes.get(key);
      if (grp) {
        this.pelletGroup.remove(grp);
        this.powerMeshes.delete(key);
      }
      this.spawnBurst(x, 0.45, y, 0xffe45e, 22, 5.2, 0.55);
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
      this.spawnBurst(x, 0.15, y, 0xfff080, 10, 2.8, 0.32);
      this.spawnShockwave(x, y, 0xffe44d, 1.7, 0.28);
    });

    this.engine.on('pacmanLand', ({ x, y, primary }) => {
      if (primary) {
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
    return CAMERA_MODES[this.cameraModeIndex];
  }

  getCameraMode() {
    return CAMERA_MODES[this.cameraModeIndex];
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
    // Power pellet smooth pulsing
    const pulse = 1 + Math.sin(this.time * 8.0) * 0.22;
    for (const grp of this.powerMeshes.values()) {
      grp.children[0].scale.setScalar(pulse);
      grp.children[1].scale.setScalar(0.92 + Math.sin(this.time * 8.0) * 0.25);
    }

    // Warp tunnel portal gentle shimmer
    for (const ring of this.portalRings) {
      ring.scale.setScalar(1 + Math.sin(this.time * 4.5) * 0.05);
    }

    // Level Clear classic arcade flashing maze walls!
    if (this.engine.state === GAME_STATE.LEVEL_CLEAR) {
      const whiteFlash = Math.floor(this.time * 7) % 2 === 0;
      if (whiteFlash) {
        this.wallBodyMat.color.setHex(0xcfe0ff);
        this.wallBodyMat.emissive.setHex(0x88b4ff);
        this.wallCapMat.color.setHex(0xffffff);
        this.wallCapMat.emissive.setHex(0xffffff);
      } else {
        this.wallBodyMat.color.setHex(0x1638b8);
        this.wallBodyMat.emissive.setHex(0x0b1f7a);
        this.wallCapMat.color.setHex(0x3b86ff);
        this.wallCapMat.emissive.setHex(0x2674ff);
      }
      return;
    }

    // Energized frightened atmosphere tint on maze walls
    const targetMix = this.engine.frightTimer > 0 ? 1 : 0;
    this.frightEnvMix += (targetMix - this.frightEnvMix) * Math.min(1, dt * 6);

    const baseBody = new THREE.Color(0x1638b8);
    const frightBody = new THREE.Color(0x1c1470);
    this.wallBodyMat.color.copy(baseBody).lerp(frightBody, this.frightEnvMix);
    this.wallBodyMat.emissive.setHex(this.frightEnvMix > 0.3 ? 0x1e0e6e : 0x0b1f7a);

    const baseCap = new THREE.Color(0x3b86ff);
    const frightCap = new THREE.Color(0x8a5cff);
    this.wallCapMat.color.copy(baseCap).lerp(frightCap, this.frightEnvMix);
    this.wallCapMat.emissive.copy(baseCap).lerp(frightCap, this.frightEnvMix);
  }

  updatePacmanVisuals(dt = 0.016) {
    const p = this.engine.pacman;
    const isDying = this.engine.state === GAME_STATE.DYING;
    const isGhostChompPause = this.engine.state === GAME_STATE.GHOST_EATEN_PAUSE;

    // Keep Pac-Man ALWAYS visible (even during the brief score freeze-frame when eating a blue ghost!)
    this.pacGroup.visible = true;
    this.pacShadow.visible = true;
    this.pacAura.visible = !isDying;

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

    const desiredTarget = new THREE.Vector3();
    const desiredPos = new THREE.Vector3();

    if (mode === 'follow') {
      // Classic Pac-Mania Close-Up Isometric Follow-Cam!
      // Slight look-ahead + subtle horizontal isometric angle so every wall's 3D sides shine
      const lookAheadX = p.facing.x * 1.45;
      const lookAheadZ = p.facing.y * 1.45;

      // Clamp target softly so we don't stare mostly into empty void past board edges
      const tx = THREE.MathUtils.clamp(p.x + lookAheadX, 4.5, COLS - 5.5);
      const tz = THREE.MathUtils.clamp(p.y + lookAheadZ, 4.5, ROWS - 5.0);
      desiredTarget.set(tx, 0.35, tz);

      // Adjust height cleanly for portrait phones vs landscape iPads/desktops
      const zoomScale = isPortrait ? 1.24 : 1.0;
      const height = 13.8 * zoomScale;
      const zBack = 12.6 * zoomScale;
      // Gentle isometric offset gives true 3D side-wall depth while keeping Up/Down/Left/Right 100% intuitive!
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

    // Camera shake decay
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.002) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * 1.1;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 1.1;
      this.shakeIntensity *= Math.exp(-9.0 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(
      this.camCurrentPos.x + shakeX,
      this.camCurrentPos.y + shakeY,
      this.camCurrentPos.z
    );
    this.camera.lookAt(this.camCurrentTarget);
  }
}
