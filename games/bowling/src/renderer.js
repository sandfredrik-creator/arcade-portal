// BOWLING PRO 3D — Hyper-Realistic 3D Bowling Alley Renderer (Classic Hardwood & Cosmic Glow)

import * as THREE from '../../../shared/vendor/three.module.min.js';
import {
  APPROACH_LENGTH,
  BALL_RADIUS,
  BALL_STYLES,
  FOUL_Z,
  GUTTER_WIDTH,
  LANE_LENGTH,
  LANE_WIDTH,
  PIN_HEIGHT,
  PIN_LAYOUT,
  PIN_MAX_RADIUS,
  PIT_Z,
} from './constants.js';

function createMapleLaneTextures(cosmic = false) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 2048;
  const ctx = c.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 1024;
  const rCtx = rCanvas.getContext('2d');

  // 39 regulation narrow wood boards across the lane width
  const boards = 39;
  const bw = c.width / boards;
  const classicTones = ['#dfb883', '#d5aa70', '#e5c493', '#cba066', '#dcaf74', '#d1a46a'];
  const cosmicTones = ['#141236', '#191645', '#100e2d', '#1d194c', '#16133c'];

  for (let b = 0; b < boards; b++) {
    ctx.fillStyle = cosmic ? cosmicTones[(b * 5) % cosmicTones.length] : classicTones[(b * 7 + 3) % classicTones.length];
    ctx.fillRect(b * bw, 0, bw, c.height);

    // Subtle wood plank seams & longitudinal maple wood grain
    ctx.fillStyle = cosmic ? 'rgba(92, 232, 255, 0.14)' : 'rgba(92, 54, 18, 0.22)';
    ctx.fillRect(b * bw, 0, 1.5, c.height);

    ctx.strokeStyle = cosmic ? 'rgba(217, 70, 239, 0.08)' : 'rgba(110, 68, 25, 0.12)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 4; g++) {
      const gx = b * bw + ((g + 0.5) / 4) * bw;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(gx + 2, c.height * 0.35, gx - 2, c.height * 0.7, gx, c.height);
      ctx.stroke();
    }
  }

  // Board-by-board splice joints every ~180px down the lane
  ctx.fillStyle = cosmic ? 'rgba(56, 189, 248, 0.16)' : 'rgba(85, 50, 18, 0.24)';
  for (let b = 0; b < boards; b++) {
    const stepY = 220;
    const offset = (b * 97) % stepY;
    for (let y = offset; y < c.height; y += stepY) {
      ctx.fillRect(b * bw + 1, y, bw - 2, 2);
    }
  }

  // Roughness map: slick low-roughness oil zone down heads/mid-lane vs satin dry backend
  const roughGrad = rCtx.createLinearGradient(0, rCanvas.height, 0, 0);
  roughGrad.addColorStop(0.0, '#1e1e1e'); // Foul line oil
  roughGrad.addColorStop(0.62, '#242424'); // Mid-lane oil pattern
  roughGrad.addColorStop(0.75, '#464646'); // Dry backend transition
  roughGrad.addColorStop(1.0, '#525252'); // Pin deck
  rCtx.fillStyle = roughGrad;
  rCtx.fillRect(0, 0, rCanvas.width, rCanvas.height);

  // Subtle side gutter buffer edge sheen
  rCtx.fillStyle = 'rgba(130, 130, 130, 0.4)';
  rCtx.fillRect(0, 0, 32, rCanvas.height);
  rCtx.fillRect(rCanvas.width - 32, 0, 32, rCanvas.height);

  // Target guide dots (~7 ft = z -2.1m => y ~ 0.88 * H) & 7 chevron arrows (~15 ft = y ~ 0.74 * H)
  // Note: Plane spans from Z=0 (y = H) to Z=-LANE_LENGTH (y = 0)
  const dotY = c.height * (1 - 2.13 / LANE_LENGTH);
  const arrowY = c.height * (1 - 4.57 / LANE_LENGTH);
  const dotBoards = [3, 5, 8, 11, 14, 19, 24, 27, 30, 33, 35];
  ctx.fillStyle = cosmic ? '#38bdf8' : '#2b190c';
  for (const b of dotBoards) {
    const dx = (b + 0.5) * bw;
    ctx.beginPath();
    ctx.arc(dx, dotY, b === 19 ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7 staggered bowling aiming chevrons pointing toward head pin
  const chevronBoards = [4, 9, 14, 19, 24, 29, 34];
  chevronBoards.forEach((b, idx) => {
    const distFromCenter = Math.abs(idx - 3);
    const cy = arrowY - (3 - distFromCenter) * 44;
    const cx = (b + 0.5) * bw;
    ctx.fillStyle = cosmic ? (idx === 3 ? '#f472b6' : '#38bdf8') : (idx === 3 ? '#9f1239' : '#291709');
    ctx.beginPath();
    ctx.moveTo(cx, cy - 28);
    ctx.lineTo(cx + 12, cy + 16);
    ctx.lineTo(cx, cy + 4);
    ctx.lineTo(cx - 12, cy + 16);
    ctx.closePath();
    ctx.fill();
  });

  if (cosmic) {
    // Neon outer gutter track pinstripes along full lane length
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(6, 0, 12, c.height);
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(c.width - 18, 0, 12, c.height);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

function createSwirlBallTexture(style) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = style.primary;
  ctx.fillRect(0, 0, 512, 256);

  // Pearlescent acrylic swirl ribbons
  for (let i = 0; i < 14; i++) {
    const y0 = (i / 14) * 256;
    ctx.strokeStyle = i % 2 === 0 ? style.swirl : style.accent;
    ctx.globalAlpha = i % 3 === 0 ? 0.55 : 0.35;
    ctx.lineWidth = 10 + (i % 4) * 6;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(
      170, y0 + Math.sin(i * 1.3) * 68,
      340, y0 + Math.cos(i * 1.9) * 68,
      512, y0
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  // Metallic mica pearl sparkle flecks
  for (let i = 0; i < 480; i++) {
    ctx.fillStyle = style.accent;
    ctx.globalAlpha = 0.25 + (i % 5) * 0.1;
    ctx.fillRect((i * 137) % 512, (i * 89) % 256, 2, 2);
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createMaskingHeaderTexture(laneNum, cosmic = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');

  ctx.fillStyle = cosmic ? '#14082b' : '#18181b';
  ctx.fillRect(0, 0, 512, 192);

  // Glowing horizontal neon strip
  const accent = cosmic ? '#e879f9' : '#f59e0b';
  ctx.fillStyle = accent;
  ctx.fillRect(0, 14, 512, 10);
  ctx.fillRect(0, 168, 512, 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 84px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(`0${laneNum}`, 256, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPinLatheGeometry() {
  // Authentic USBC 15-inch bowling pin profile scaled cleanly
  const pts = [
    new THREE.Vector2(0.001, 0.000),
    new THREE.Vector2(0.0286, 0.000), // Flat base (2.25 in dia)
    new THREE.Vector2(0.045, 0.036),
    new THREE.Vector2(0.0603, 0.114), // Belly max diameter (4.75 in)
    new THREE.Vector2(0.056, 0.165),
    new THREE.Vector2(0.037, 0.232),
    new THREE.Vector2(0.023, 0.268),  // Neck waist
    new THREE.Vector2(0.029, 0.312),  // Head bulge
    new THREE.Vector2(0.032, 0.345),
    new THREE.Vector2(0.021, 0.371),
    new THREE.Vector2(0.001, 0.381),  // Crown
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  // Shift vertically so origin (0,0,0) aligns at Center of Mass y = 0.172 m for realistic tipping rotation!
  geo.translate(0, -0.172, 0);
  return geo;
}

export class BowlingRenderer {
  constructor(canvas, jumbotron) {
    this.canvas = canvas;
    this.jumbotron = jumbotron;
    this.theme = 'classic';
    this.camMode = 0; // 0: Dynamic Follow, 1: Broadcast Angle, 2: High Alley View

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b111c);
    this.scene.fog = new THREE.Fog(0x0b111c, 22, 48);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.08, 90);
    this.camera.position.set(0, 1.48, 3.35);
    this.camera.lookAt(0, 0.35, -14.0);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.envMaps = this._buildEnvMaps();
    this.laneMaterials = [];
    this.laneLights = [];
    this.pinCollarMats = [];
    this.ballMeshes = [];
    this.pinMeshes = [];
    this.particles = [];
    this.pinsetterY = 0.65;
    this.targetPinsetterY = 0.65;
    this.pinsetterSweeping = false;
    this.flashTimer = 0;
    this.flashColor = new THREE.Color(0xfbbf24);
    this.thudAmt = 0;

    this._buildLights();
    this._buildBowlingHall();
    this._buildMainBallAndPins();
    this._buildAimGuide();
    this._buildParticles();
    this.setTheme('classic');
    this.handleResize();
  }

  _buildEnvMaps() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const makeEnv = (bg, ceil, laneGlow, wall) => {
      const s = new THREE.Scene();
      s.background = new THREE.Color(bg);
      const addStrip = (col, x, y, z, w, h) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
        );
        m.position.set(x, y, z);
        m.rotation.x = Math.PI / 2;
        s.add(m);
      };
      addStrip(ceil, 0, 5, -6, 6, 16);
      addStrip(laneGlow, -3.5, 3.8, -8, 1.5, 16);
      addStrip(laneGlow, 3.5, 3.8, -8, 1.5, 16);
      const endWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), new THREE.MeshBasicMaterial({ color: wall }));
      endWall.position.set(0, 2, -16);
      s.add(endWall);
      return pmrem.fromScene(s, 0.04).texture;
    };
    const out = {
      classic: makeEnv(0x28211b, 0xfff5e4, 0xffd89e, 0x3b2d22),
      cosmic: makeEnv(0x090418, 0xc026d3, 0x22d3ee, 0x160836),
    };
    pmrem.dispose();
    return out;
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0xfff4e0, 0x2d241c, 0.85);
    this.scene.add(this.hemi);

    this.dirLight = new THREE.DirectionalLight(0xfff3dc, 1.35);
    this.dirLight.position.set(3.2, 8.5, 4.5);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(2048, 2048);
    this.dirLight.shadow.camera.near = 1;
    this.dirLight.shadow.camera.far = 34;
    this.dirLight.shadow.camera.left = -4.5;
    this.dirLight.shadow.camera.right = 4.5;
    this.dirLight.shadow.camera.top = 6;
    this.dirLight.shadow.camera.bottom = -22;
    this.dirLight.shadow.bias = -0.0004;
    this.scene.add(this.dirLight);

    // Pin deck crisp overhead spotlight so lacquer pins pop brightly!
    this.pinSpot = new THREE.SpotLight(0xfff6e5, 18, 12, Math.PI / 4, 0.48, 1.3);
    this.pinSpot.position.set(0, 3.3, -17.1);
    this.pinSpot.target.position.set(0, 0.2, -18.7);
    this.scene.add(this.pinSpot);
    this.scene.add(this.pinSpot.target);

    // Dynamic Strike/Gutter event flash light over pin deck
    this.eventLight = new THREE.PointLight(0xfbbf24, 0, 14, 1.4);
    this.eventLight.position.set(0, 2.2, -17.6);
    this.scene.add(this.eventLight);
  }

  _buildBowlingHall() {
    this.classicTex = createMapleLaneTextures(false);
    this.cosmicTex = createMapleLaneTextures(true);

    // Main floor slab underneath hall
    this.hallFloorMat = new THREE.MeshStandardMaterial({ color: 0x16171d, roughness: 0.72, metalness: 0.08 });
    const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(16, 36), this.hallFloorMat);
    hallFloor.rotation.x = -Math.PI / 2;
    hallFloor.position.set(0, -0.068, -8);
    hallFloor.receiveShadow = true;
    this.scene.add(hallFloor);

    // Build 3 side-by-side lanes: Flanking Lane 01 (-1.82), Hero Lane 02 (0), Flanking Lane 03 (+1.82)
    this.laneOffsets = [-1.82, 0, 1.82];
    const gutterMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a1e26,
      roughness: 0.32,
      metalness: 0.4,
      clearcoat: 0.4,
    });
    this.gutterMat = gutterMat;

    const approachMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4a46a,
      roughness: 0.34,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    });
    this.approachMat = approachMat;

    const foulMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35 });
    this.foulMat = foulMat;

    this.laneOffsets.forEach((lx, idx) => {
      const laneNum = idx + 1;
      const laneMat = new THREE.MeshPhysicalMaterial({
        map: this.classicTex.map,
        roughnessMap: this.classicTex.roughnessMap,
        roughness: 0.42,
        metalness: 0.04,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.25,
      });
      this.laneMaterials.push(laneMat);

      // Playing lane surface (z = 0 -> -LANE_LENGTH - 1.1)
      const totalLaneLen = LANE_LENGTH + 1.1;
      const laneGeo = new THREE.PlaneGeometry(LANE_WIDTH, totalLaneLen);
      const laneMesh = new THREE.Mesh(laneGeo, laneMat);
      laneMesh.rotation.x = -Math.PI / 2;
      laneMesh.position.set(lx, 0, -totalLaneLen * 0.5);
      laneMesh.receiveShadow = true;
      this.scene.add(laneMesh);

      // Approach wood deck (z = +APPROACH_LENGTH -> 0)
      const appMesh = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH + GUTTER_WIDTH * 2, 0.06, APPROACH_LENGTH), approachMat);
      appMesh.position.set(lx, -0.03, APPROACH_LENGTH * 0.5);
      appMesh.receiveShadow = true;
      this.scene.add(appMesh);

      // Crimson / Laser Foul Line
      const foulBar = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH + 0.04, 0.004, 0.045), foulMat);
      foulBar.position.set(lx, 0.002, FOUL_Z);
      this.scene.add(foulBar);

      // Left & Right dropped gutters (curved dark channels)
      for (const sx of [-1, 1]) {
        const gx = lx + sx * (LANE_WIDTH * 0.5 + GUTTER_WIDTH * 0.5);
        const gutter = new THREE.Mesh(
          new THREE.CylinderGeometry(GUTTER_WIDTH * 0.5, GUTTER_WIDTH * 0.5, totalLaneLen, 14, 1, true, 0, Math.PI),
          gutterMat
        );
        gutter.rotation.z = Math.PI / 2;
        gutter.rotation.y = Math.PI / 2;
        gutter.position.set(gx, -0.006, -totalLaneLen * 0.5);
        gutter.scale.set(0.55, 1, 1);
        gutter.receiveShadow = true;
        this.scene.add(gutter);

        // Raised lane divider rail / capping between lanes
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 0.08, totalLaneLen),
          new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.45, metalness: 0.35 })
        );
        rail.position.set(lx + sx * (LANE_WIDTH * 0.5 + GUTTER_WIDTH + 0.055), 0.02, -totalLaneLen * 0.5);
        this.scene.add(rail);
      }

      // Pin pit recessed back box + kickbacks
      const pitWallMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.85 });
      const backCushion = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH + 0.14, 1.35, 0.18), pitWallMat);
      backCushion.position.set(lx, 0.65, PIT_Z - 0.35);
      this.scene.add(backCushion);

      // Masking unit facade above pinsetter with glowing lane badge (`01`, `02`, `03`)
      const maskTex = createMaskingHeaderTexture(laneNum, false);
      const maskMat = new THREE.MeshStandardMaterial({
        map: maskTex,
        emissiveMap: maskTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.45,
        roughness: 0.3,
      });
      const maskPanel = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH + GUTTER_WIDTH * 2 + 0.08, 0.82, 0.12), maskMat);
      maskPanel.position.set(lx, 1.48, -LANE_LENGTH + 0.58);
      this.scene.add(maskPanel);

      // Pit dark ceiling arch
      const hood = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH + GUTTER_WIDTH * 2 + 0.1, 0.35, 2.5), pitWallMat);
      hood.position.set(lx, 2.02, -LANE_LENGTH - 0.65);
      this.scene.add(hood);

      // Static decorative pins standing on neighboring lanes 01 and 03 for realism
      if (idx !== 1) {
        const refGeo = buildPinLatheGeometry();
        const decoMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f0e1, roughness: 0.22, clearcoat: 0.7 });
        for (const p of PIN_LAYOUT) {
          const pm = new THREE.Mesh(refGeo, decoMat);
          pm.position.set(lx + p.x, 0.172, p.z);
          this.scene.add(pm);
        }
      }
    });

    // Sleek Ball Return Track & Rack between Lane 01 and Hero Lane 02
    const track = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.16, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.6 })
    );
    track.position.set(-0.91, 0.32, 2.4);
    this.scene.add(track);
    const hoodReturn = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.26, 0.75),
      new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.22, metalness: 0.5, clearcoat: 0.6 })
    );
    hoodReturn.position.set(-0.91, 0.48, 0.45);
    this.scene.add(hoodReturn);

    // Architectural Side Walls & Overhead Ceiling Trusses
    this.wallMat = new THREE.MeshStandardMaterial({ color: 0x261d17, roughness: 0.78 });
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 28), this.wallMat);
      wall.position.set(sx * 3.65, 2.1, -8);
      this.scene.add(wall);
    }

    // Mechanical Pinsetter Sweep Bar over Hero Lane 02
    this.pinsetterBar = new THREE.Mesh(
      new THREE.BoxGeometry(LANE_WIDTH + 0.04, 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.72 })
    );
    this.pinsetterBar.position.set(0, 0.68, -LANE_LENGTH + 0.46);
    this.scene.add(this.pinsetterBar);

    // Hanging Overhead HD Jumbotron LED Screen centered above Hero Lane 02!
    const jumbotronHousing = new THREE.Mesh(
      new THREE.BoxGeometry(3.46, 1.76, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.75 })
    );
    jumbotronHousing.position.set(0, 2.86, -17.35);
    this.scene.add(jumbotronHousing);

    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.26, 1.58),
      new THREE.MeshBasicMaterial({ map: this.jumbotron.texture })
    );
    screenMesh.position.set(0, 2.86, -17.25);
    this.scene.add(screenMesh);

    // Ceiling hanging rods supporting Jumbotron
    for (const sx of [-1.2, 1.2]) {
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 1.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 })
      );
      rod.position.set(sx, 4.2, -17.35);
      this.scene.add(rod);
    }
  }

  _buildMainBallAndPins() {
    // 1. Marbleized Acrylic Bowling Ball + 3 Recessed Finger Holes!
    this.ballGroup = new THREE.Group();
    this.ballTextures = BALL_STYLES.map((st) => createSwirlBallTexture(st));
    this.ballMat = new THREE.MeshPhysicalMaterial({
      map: this.ballTextures[0],
      roughness: 0.12,
      metalness: 0.06,
      clearcoat: 0.96,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.4,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 36, 28), this.ballMat);
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    this.ballGroup.add(sphere);

    // 3 dark finger grip holes near upper hemisphere so rolling spin looks hyper-real
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: 0.8 });
    const gripDirs = [
      new THREE.Vector3(-0.022, 0.095, -0.042),
      new THREE.Vector3(0.022, 0.095, -0.042),
      new THREE.Vector3(0.0, 0.084, 0.062),
    ];
    for (const v of gripDirs) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.014, 12), holeMat);
      hole.position.copy(v);
      hole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
      this.ballGroup.add(hole);
    }
    this.scene.add(this.ballGroup);

    // 2. Contoured LatheGeometry Maple Bowling Pins with dual crimson/neon neck stripes
    const pinGeo = buildPinLatheGeometry();
    const pinBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8f3e8,
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.82,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.1,
    });
    this.pinBodyMat = pinBodyMat;

    const stripeMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
      roughness: 0.25,
      clearcoat: 0.7,
    });
    this.pinStripeMat = stripeMat;

    // Two slim torus bands snug on pin neck (remember origin is at CoM y=0.172, so neck y ~ 0.08 & 0.105)
    const bandLowerGeo = new THREE.TorusGeometry(0.026, 0.0045, 8, 22);
    bandLowerGeo.rotateX(Math.PI / 2);
    const bandUpperGeo = new THREE.TorusGeometry(0.0235, 0.0045, 8, 22);
    bandUpperGeo.rotateX(Math.PI / 2);

    this.pinMeshes = PIN_LAYOUT.map(() => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(pinGeo, pinBodyMat);
      body.castShadow = true;
      body.receiveShadow = true;
      const b1 = new THREE.Mesh(bandLowerGeo, stripeMat);
      b1.position.y = 0.072;
      const b2 = new THREE.Mesh(bandUpperGeo, stripeMat);
      b2.position.y = 0.096;
      g.add(body, b1, b2);
      this.scene.add(g);
      return g;
    });
  }

  _buildAimGuide() {
    const pts = [];
    for (let i = 0; i < 36; i++) pts.push(new THREE.Vector3(0, 0.015, -i * 0.5));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    this.aimMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    this.aimLine = new THREE.Line(geo, this.aimMat);
    this.scene.add(this.aimLine);

    this.aimReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.08, 0.125, 24),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    this.aimReticle.rotation.x = -Math.PI / 2;
    this.aimReticle.position.y = 0.012;
    this.scene.add(this.aimReticle);
  }

  _buildParticles() {
    const count = 90;
    const pGeo = new THREE.BoxGeometry(0.045, 0.045, 0.015);
    const cols = [0xfbbf24, 0x38bdf8, 0xf43f5e, 0x34d399, 0xe879f9];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: cols[i % cols.length], transparent: true, opacity: 0 });
      const m = new THREE.Mesh(pGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.particles.push({ mesh: m, mat, vx: 0, vy: 0, vz: 0, vr: 0, life: 0, maxLife: 1 });
    }
  }

  spawnCelebrationBurst(heavy = true) {
    const count = heavy ? this.particles.length : Math.floor(this.particles.length * 0.5);
    for (let i = 0; i < count; i++) {
      const pt = this.particles[i];
      pt.life = 0;
      pt.maxLife = 1.4 + Math.random() * 1.1;
      pt.mesh.visible = true;
      pt.mesh.position.set((Math.random() - 0.5) * 0.9, 0.4 + Math.random() * 0.5, -18.3 - Math.random() * 0.9);
      pt.vx = (Math.random() - 0.5) * 4.5;
      pt.vy = 2.8 + Math.random() * 4.4;
      pt.vz = (Math.random() - 0.5) * 3.8;
      pt.vr = (Math.random() - 0.5) * 12;
      pt.mat.opacity = 1;
    }
  }

  triggerFlash(colorHex) {
    this.flashColor.set(colorHex);
    this.flashTimer = 1.6;
  }

  triggerHeavyThud(amt = 0.5) {
    this.thudAmt = Math.max(this.thudAmt, Math.min(1, amt));
  }

  setBallStyle(idx) {
    const tex = this.ballTextures[idx % this.ballTextures.length];
    if (tex && this.ballMat) {
      this.ballMat.map = tex;
      this.ballMat.needsUpdate = true;
    }
  }

  setTheme(theme) {
    this.theme = theme === 'cosmic' ? 'cosmic' : 'classic';
    const isCos = this.theme === 'cosmic';
    this.jumbotron.setLiveStats({ cosmic: isCos });

    this.scene.environment = isCos ? this.envMaps.cosmic : this.envMaps.classic;
    this.scene.background.setHex(isCos ? 0x050214 : 0x161210);
    this.scene.fog.color.setHex(isCos ? 0x050214 : 0x161210);

    const tex = isCos ? this.cosmicTex : this.classicTex;
    for (const mat of this.laneMaterials) {
      mat.map = tex.map;
      mat.roughnessMap = tex.roughnessMap;
      mat.emissive.setHex(isCos ? 0x160a38 : 0x000000);
      mat.emissiveIntensity = isCos ? 0.35 : 0;
      mat.needsUpdate = true;
    }

    this.approachMat.color.setHex(isCos ? 0x18133d : 0xd4a46a);
    this.foulMat.color.setHex(isCos ? 0xe879f9 : 0x991b1b);
    this.gutterMat.color.setHex(isCos ? 0x0c0a24 : 0x1a1e26);
    this.wallMat.color.setHex(isCos ? 0x0e0824 : 0x2a1f18);

    this.hemi.color.setHex(isCos ? 0xa855f7 : 0xfff4e0);
    this.hemi.groundColor.setHex(isCos ? 0x0c0424 : 0x2d241c);
    this.hemi.intensity = isCos ? 0.65 : 0.88;

    this.dirLight.color.setHex(isCos ? 0x7dd3fc : 0xfff3dc);
    this.dirLight.intensity = isCos ? 0.85 : 1.38;

    this.pinSpot.color.setHex(isCos ? 0xe0f2fe : 0xfff6e5);
    this.pinSpot.intensity = isCos ? 22 : 18;

    this.pinBodyMat.color.setHex(isCos ? 0xf5f8ff : 0xf8f3e8);
    this.pinBodyMat.emissive.setHex(isCos ? 0x3b82f6 : 0x000000);
    this.pinBodyMat.emissiveIntensity = isCos ? 0.28 : 0;

    this.pinStripeMat.color.setHex(isCos ? 0xf43f5e : 0xdc2626);
    this.pinStripeMat.emissive.setHex(isCos ? 0xf43f5e : 0x000000);
    this.pinStripeMat.emissiveIntensity = isCos ? 0.95 : 0;
  }

  cycleCameraMode() {
    this.camMode = (this.camMode + 1) % 3;
    return ['FOLLOW', 'TV ANGLE', 'OVERHEAD'][this.camMode];
  }

  setPinsetterSweep(active) {
    this.pinsetterSweeping = active;
  }

  updateAimGuide(visible, { startX = 0, aimAngle = 0, power = 0.8, spin = 0 }) {
    this.aimLine.visible = visible;
    this.aimReticle.visible = visible;
    if (!visible) return;

    const posAttr = this.aimLine.geometry.attributes.position;
    const speed = 6.6 + power * 7.2;
    let x = startX;
    let z = 0.35;
    let vx = Math.sin(aimAngle) * speed;
    let vz = -Math.cos(aimAngle) * speed;
    let sp = spin;
    const stepDt = 0.016;
    const stepsPerDot = 3;

    for (let i = 0; i < 36; i++) {
      posAttr.setXYZ(i, Math.max(-0.56, Math.min(0.56, x)), 0.015, z);
      for (let s = 0; s < stepsPerDot; s++) {
        if (z < -0.3 && Math.abs(x) > 0.518) {
          x = Math.sign(x) * 0.65;
          vx = 0;
        } else if (z < 0) {
          const inDry = z < -12.0;
          const drag = inDry ? 0.14 : 0.055;
          vx *= Math.max(0, 1 - drag * stepDt);
          vz *= Math.max(0, 1 - drag * 0.45 * stepDt);
          vx += -sp * (inDry ? 0.235 : 0.055) * stepDt;
          sp *= Math.max(0, 1 - (inDry ? 0.48 : 0.08) * stepDt);
        }
        x += vx * stepDt;
        z += vz * stepDt;
      }
      if (z < -LANE_LENGTH - 0.1) z = -LANE_LENGTH - 0.1;
    }
    posAttr.needsUpdate = true;

    this.aimReticle.position.set(
      Math.max(-0.5, Math.min(0.5, x)),
      0.014,
      Math.max(-LANE_LENGTH, z)
    );
  }

  syncPhysics(physics, dt) {
    // 1. Ball transform
    const b = physics.ball;
    this.ballGroup.position.set(b.x, b.y, b.z);
    this.ballGroup.rotation.set(b.rotX, b.rotY, b.rotZ);

    // 2. Pin rigid transforms
    const qYaw = new THREE.Quaternion();
    const qTilt = new THREE.Quaternion();
    const tiltAxis = new THREE.Vector3();
    const upY = new THREE.Vector3(0, 1, 0);

    physics.pins.forEach((p, i) => {
      const m = this.pinMeshes[i];
      if (p.removed) {
        m.visible = false;
        return;
      }
      m.visible = true;
      m.position.set(p.x, p.y, p.z);

      tiltAxis.set(p.tiltDirZ, 0, -p.tiltDirX);
      if (tiltAxis.lengthSq() < 1e-5) tiltAxis.set(1, 0, 0);
      tiltAxis.normalize();

      qTilt.setFromAxisAngle(tiltAxis, p.tiltAngle);
      qYaw.setFromAxisAngle(upY, p.yaw);
      m.quaternion.multiplyQuaternions(qTilt, qYaw);
    });

    // 3. Mechanical Pinsetter Bar smooth animation
    this.targetPinsetterY = this.pinsetterSweeping ? 0.08 : 0.68;
    this.pinsetterY += (this.targetPinsetterY - this.pinsetterY) * Math.min(1, dt * 8);
    const sweepZ = this.pinsetterSweeping ? -LANE_LENGTH - 0.25 : -LANE_LENGTH + 0.46;
    this.pinsetterBar.position.y = this.pinsetterY;
    this.pinsetterBar.position.z += (sweepZ - this.pinsetterBar.position.z) * Math.min(1, dt * 5);

    // 4. Particles & Event flash light
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      this.eventLight.color.copy(this.flashColor);
      this.eventLight.intensity = Math.sin(this.flashTimer * 18) > -0.2 ? this.flashTimer * 10 : 1.5;
    } else {
      this.eventLight.intensity = 0;
    }

    for (const pt of this.particles) {
      if (!pt.mesh.visible) continue;
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        pt.mesh.visible = false;
        continue;
      }
      pt.vy -= 9.5 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.rotation.x += pt.vr * dt;
      pt.mesh.rotation.y += pt.vr * 0.8 * dt;
      pt.mat.opacity = 1 - pt.life / pt.maxLife;
    }

    // 5. Dynamic Cinematic Camera tracking
    let targetPos;
    let targetLook;

    if (this.camMode === 1) {
      // Broadcast TV side-angle tracking
      const bz = b.active ? Math.max(-15.5, b.z + 3.2) : 2.6;
      targetPos = new THREE.Vector3(1.18, 1.65, bz + 1.8);
      targetLook = new THREE.Vector3(0, 0.35, b.active ? Math.min(-18.2, b.z - 4.5) : -15.0);
    } else if (this.camMode === 2) {
      // High overhead alley camera
      targetPos = new THREE.Vector3(0, 3.35, b.active ? Math.max(-11.5, b.z + 5.2) : 4.2);
      targetLook = new THREE.Vector3(0, 0.25, b.active ? Math.min(-18.5, b.z - 5.5) : -14.5);
    } else {
      // Dynamic Bowler Follow Camera!
      if (b.active || b.enteredDeck) {
        if (b.z > -14.5) {
          // Follow cleanly behind rolling ball down the maple lane
          targetPos = new THREE.Vector3(b.x * 0.45, 0.92, Math.max(-12.5, b.z + 2.65));
          targetLook = new THREE.Vector3(b.x * 0.3, 0.32, Math.min(-18.5, b.z - 5.2));
        } else {
          // Dramatic pin-deck & Jumbotron framing when pins scatter!
          targetPos = new THREE.Vector3(0.42, 1.38, -13.1);
          targetLook = new THREE.Vector3(0, 0.95, -18.2);
        }
      } else {
        targetPos = new THREE.Vector3(b.x * 0.55, 1.38, 3.35);
        targetLook = new THREE.Vector3(b.x * 0.25, 0.45, -14.5);
      }
    }

    this.camera.position.lerp(targetPos, Math.min(1, dt * 4.5));
    if (this.thudAmt > 0.001) {
      this.camera.position.y += Math.sin(this.thudAmt * 38) * this.thudAmt * 0.022;
      this.thudAmt = Math.max(0, this.thudAmt - dt * 4.5);
    }
    if (!this._lookVec) this._lookVec = targetLook.clone();
    this._lookVec.lerp(targetLook, Math.min(1, dt * 6.0));
    this.camera.lookAt(this._lookVec);
  }

  handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  render(dt) {
    this.jumbotron.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
