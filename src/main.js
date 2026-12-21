import * as THREE from '../vendor/three.module.min.js';
import { PacmanGameController } from './pacman/controller.js';
import { BombermanGameController } from './bomberman/controller.js';

// === LIVE 3D SHOWCASE BACKDROP FOR THE ARCADE SELECTOR MENU ===
class ArcadeMenuBackdrop {
  constructor(container) {
    this.container = container;
    this.disposed = false;
    this.time = 0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050816);
    this.scene.fog = new THREE.FogExp2(0x050816, 0.032);

    this.camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 80);
    this.camera.position.set(0, 5.8, 12.6);
    this.camera.lookAt(0, 0.55, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Lighting
    this.scene.add(new THREE.AmbientLight(0x5575c8, 1.0));
    const dir = new THREE.DirectionalLight(0xd8e8ff, 1.5);
    dir.position.set(8, 14, 10);
    this.scene.add(dir);

    // Classic arcade grid stage floor
    const grid = new THREE.GridHelper(28, 28, 0x2a5eff, 0x112054);
    grid.position.y = -0.02;
    this.scene.add(grid);

    // === LEFT PEDESTAL: 3D PAC-MAN + 3D BLINKY ===
    this.pacStage = new THREE.Group();
    this.pacStage.position.set(-4.1, 0, 0.1);
    this.buildPacShowcase(this.pacStage);
    this.scene.add(this.pacStage);

    // === CENTER PEDESTAL: 3D BOMBERMAN + 3D BOMB ===
    this.bmStage = new THREE.Group();
    this.bmStage.position.set(0, 0, -0.35);
    this.buildBomberShowcase(this.bmStage);
    this.scene.add(this.bmStage);

    // === RIGHT PEDESTAL: 3D ARKANOID VAUS + BRICKS + ENERGY BALL ===
    this.arkStage = new THREE.Group();
    this.arkStage.position.set(4.1, 0, 0.1);
    this.buildArkanoidShowcase(this.arkStage);
    this.scene.add(this.arkStage);

    this.onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this.onResize);
    this.onResize();

    this.lastTime = performance.now();
    this.animate = this.animate.bind(this);
    this.rafId = requestAnimationFrame(this.animate);
  }

  buildPacShowcase(parent) {
    // Glowing cobalt pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.9, 0.28, 32),
      new THREE.MeshStandardMaterial({ color: 0x1638b8, emissive: 0x0b1f7a, roughness: 0.25, metalness: 0.35 })
    );
    ped.position.y = 0.14;
    parent.add(ped);

    // 3D Hinged Pac-Man
    const pac = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffe01a, emissive: 0x7a4800, emissiveIntensity: 0.32, roughness: 0.22 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x7c1022, emissive: 0x3b050f, roughness: 0.5 });

    const up = new THREE.Group();
    up.add(new THREE.Mesh(new THREE.SphereGeometry(0.74, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat));
    const uCap = new THREE.Mesh(new THREE.CircleGeometry(0.735, 24, 0, Math.PI), mouthMat);
    uCap.rotation.x = Math.PI / 2;
    up.add(uCap);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      e.scale.set(0.84, 1.12, 0.6);
      e.position.set(s * 0.27, 0.40, 0.50);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshBasicMaterial({ color: 0x0a1026 }));
      pu.position.set(s * 0.27, 0.40, 0.59);
      up.add(e, pu);
    }

    const low = new THREE.Group();
    low.add(new THREE.Mesh(new THREE.SphereGeometry(0.74, 28, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bodyMat));
    const lCap = new THREE.Mesh(new THREE.CircleGeometry(0.735, 24, Math.PI, Math.PI), mouthMat);
    lCap.rotation.x = -Math.PI / 2;
    low.add(lCap);

    pac.add(up, low);
    pac.position.set(-0.35, 1.05, 0.25);
    pac.rotation.y = 0.45;
    parent.add(pac);
    this.pacUp = up;
    this.pacLow = low;

    // 3D Blinky ghost beside Pac-Man
    const ghost = new THREE.Group();
    const gMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0x5c0a0a, roughness: 0.22 });
    const gDome = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), gMat);
    gDome.position.y = 0.62;
    const gSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.54, 24), gMat);
    gSkirt.position.y = 0.35;
    ghost.add(gDome, gSkirt);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      e.position.set(s * 0.19, 0.72, 0.42);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), new THREE.MeshBasicMaterial({ color: 0x1034d4 }));
      pu.position.set(s * 0.19, 0.72, 0.51);
      ghost.add(e, pu);
    }
    ghost.position.set(0.85, 0.32, -0.45);
    ghost.rotation.y = -0.5;
    parent.add(ghost);
    this.menuGhost = ghost;
  }

  buildBomberShowcase(parent) {
    // Glowing fiery pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.9, 0.28, 32),
      new THREE.MeshStandardMaterial({ color: 0xb83616, emissive: 0x5c1406, roughness: 0.25, metalness: 0.35 })
    );
    ped.position.y = 0.14;
    parent.add(ped);

    // 3D Bomberman hero
    const bm = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f7ff, emissive: 0x222c44, roughness: 0.22 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x2a7bff, roughness: 0.28 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xff4286, emissive: 0x801038, roughness: 0.2 });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 14), blueMat);
    torso.position.y = 0.48;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.49, 24, 18), whiteMat);
    head.position.y = 1.05;
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), new THREE.MeshStandardMaterial({ color: 0xffe4c4, roughness: 0.3 }));
    face.scale.set(1.02, 0.78, 0.55);
    face.position.set(0, 1.04, 0.30);
    bm.add(torso, head, face);

    const eyeGeo = new THREE.CapsuleGeometry(0.048, 0.11, 6, 10);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x101424 });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(eyeGeo, eyeMat);
      e.position.set(s * 0.13, 1.06, 0.48);
      bm.add(e);
    }
    const ant = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), pinkMat);
    ant.position.set(0, 1.70, -0.12);
    bm.add(ant);

    bm.position.set(-0.32, 0.30, 0.2);
    bm.rotation.y = -0.4;
    parent.add(bm);
    this.menuBomber = bm;

    // Pulsing 3D Bomb beside Bomberman
    const bomb = new THREE.Group();
    const bMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 22, 16),
      new THREE.MeshStandardMaterial({ color: 0x161c2e, emissive: 0x180a08, roughness: 0.18, metalness: 0.65 })
    );
    bMesh.position.y = 0.52;
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xffe44d }));
    spark.position.set(0.06, 1.12, 0);
    bomb.add(bMesh, spark);
    bomb.position.set(0.82, 0.28, -0.35);
    parent.add(bomb);
    this.menuBomb = bMesh;
    this.menuSpark = spark;
  }

  buildArkanoidShowcase(parent) {
    // Sleek teal-chrome pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.9, 0.28, 32),
      new THREE.MeshStandardMaterial({ color: 0x127894, emissive: 0x08384a, roughness: 0.22, metalness: 0.45 })
    );
    ped.position.y = 0.14;
    parent.add(ped);

    // Classic Vaus spacecraft paddle
    const vaus = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xdce6f5, metalness: 0.72, roughness: 0.18 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0x6b0c0c, roughness: 0.25 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x3ee8ff, emissive: 0x16a8d4, emissiveIntensity: 0.9, roughness: 0.15 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.5, 16), hullMat);
    body.rotation.z = Math.PI / 2;
    vaus.add(body);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), tipMat);
      cap.position.x = s * 0.82;
      vaus.add(cap);
    }
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.24), coreMat);
    cockpit.position.y = 0.13;
    vaus.add(cockpit);
    vaus.position.set(0, 0.56, 0.75);
    parent.add(vaus);
    this.menuVaus = vaus;

    // Stacked glossy enamel Arkanoid bricks in back
    const brickCols = [0xff3b4e, 0xff9a24, 0xffe029, 0x38e068, 0x38b6ff];
    const brickGeo = new THREE.BoxGeometry(0.56, 0.24, 0.30);
    for (let r = 0; r < 3; r++) {
      for (let c = -1; c <= 1; c++) {
        const bMat = new THREE.MeshStandardMaterial({
          color: brickCols[(r + c + 4) % brickCols.length],
          emissive: new THREE.Color(brickCols[(r + c + 4) % brickCols.length]).multiplyScalar(0.22),
          roughness: 0.2,
          metalness: 0.15,
        });
        const bm = new THREE.Mesh(brickGeo, bMat);
        bm.position.set(c * 0.64, 0.44 + r * 0.28, -0.58);
        parent.add(bm);
      }
    }

    // Glowing bouncing energy ball
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x4ef6ff, emissiveIntensity: 1.4, roughness: 0.1 })
    );
    ball.position.set(0, 0.9, 0.1);
    parent.add(ball);
    this.menuBall = ball;
  }

  animate(now) {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.time += dt;

    this.pacStage.rotation.y = Math.sin(this.time * 0.6) * 0.28;
    const chomp = (Math.sin(this.time * 7.5) * 0.5 + 0.5) * 0.52;
    this.pacUp.rotation.x = -0.08 - chomp;
    this.pacLow.rotation.x = 0.08 + chomp;
    this.menuGhost.position.y = 0.34 + Math.sin(this.time * 4.5) * 0.08;

    this.bmStage.rotation.y = Math.cos(this.time * 0.55) * 0.28;
    this.menuBomber.position.y = 0.30 + Math.abs(Math.sin(this.time * 4.2)) * 0.12;
    const bp = 1 + Math.sin(this.time * 9) * 0.09;
    this.menuBomb.scale.set(bp, 1 / Math.sqrt(bp), bp);
    this.menuSpark.rotation.y = this.time * 10;

    this.arkStage.rotation.y = Math.sin(this.time * 0.52 + 1.2) * 0.26;
    this.menuVaus.position.x = Math.sin(this.time * 2.4) * 0.48;
    this.menuBall.position.set(
      Math.sin(this.time * 2.4) * 0.52,
      0.85 + Math.abs(Math.sin(this.time * 4.8)) * 0.48,
      Math.cos(this.time * 4.8) * 0.52
    );

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

const GAME_LIST = ['pacman', 'bomberman', 'arkanoid'];
const MENU_IDLE_DEMO_SECONDS = 15; // Launch classic silent arcade attract demo after 15s of menu idling!

// === ARCADE SUITE LAUNCHER ===
class ArcadeLauncher {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.iframe = document.getElementById('game-iframe');
    this.menuOverlay = document.getElementById('overlay-arcade-menu');
    this.activeGame = null;
    this.menuBackdrop = null;
    this.selectedIndex = 0; // 0: pacman, 1: bomberman, 2: arkanoid
    this.bombermanAiCount = 3;
    this.prevPadButtons = new Map();

    // Arcade cabinet idle attract-cycle state
    this.idleSeconds = 0;
    this.demoCycleIndex = 0;
    this.menuReturnCooldown = 0;
    this.lastMenuPollTime = performance.now();

    this.bindMenuEvents();
    this.showMenu();
    this.startMenuLoop();
  }

  resetIdleTimer() {
    this.idleSeconds = 0;
  }

  bindMenuEvents() {
    document.getElementById('arcade-pick-pacman')?.addEventListener('click', () => this.launchGame('pacman'));
    document.getElementById('arcade-pick-bomberman')?.addEventListener('click', () => this.launchGame('bomberman'));
    document.getElementById('arcade-pick-arkanoid')?.addEventListener('click', () => this.launchGame('arkanoid'));

    // Reset menu idle timer on any user activity while in menu
    window.addEventListener('pointerdown', () => { if (!this.activeGame) this.resetIdleTimer(); }, { passive: true });
    window.addEventListener('pointermove', () => { if (!this.activeGame) this.resetIdleTimer(); }, { passive: true });
    window.addEventListener('touchstart', () => { if (!this.activeGame) this.resetIdleTimer(); }, { passive: true });

    // Listen for RETURN_TO_ARCADE message from embedded Arkanoid iframe (menu button or demo end/interrupt)
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'RETURN_TO_ARCADE') {
        this.showMenu();
      }
    });

    // AI player count selector inside Bomberman arcade tile
    document.querySelectorAll('#menu-bm-ai [data-ai]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.resetIdleTimer();
        this.bombermanAiCount = parseInt(btn.getAttribute('data-ai'), 10);
        this.selectedIndex = 1;
        this.syncMenuSelection();
      });
    });

    // Keyboard navigation on the Arcade Selector Menu
    window.addEventListener('keydown', (e) => {
      if (this.activeGame || performance.now() < this.menuReturnCooldown) return;
      this.resetIdleTimer();
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'arrowup' || k === 'a' || k === 'w') {
        this.selectedIndex = (this.selectedIndex + GAME_LIST.length - 1) % GAME_LIST.length;
        this.syncMenuSelection();
      } else if (k === 'arrowright' || k === 'arrowdown' || k === 'd' || k === 's') {
        this.selectedIndex = (this.selectedIndex + 1) % GAME_LIST.length;
        this.syncMenuSelection();
      } else if (['0', '1', '2', '3'].includes(k)) {
        this.bombermanAiCount = parseInt(k, 10);
        this.selectedIndex = 1;
        this.syncMenuSelection();
      } else if (k === 'enter' || k === ' ') {
        e.preventDefault();
        this.launchGame(GAME_LIST[this.selectedIndex]);
      }
    });
  }

  syncMenuSelection() {
    const cur = GAME_LIST[this.selectedIndex];
    document.getElementById('arcade-pick-pacman')?.classList.toggle('selected', cur === 'pacman');
    document.getElementById('arcade-pick-bomberman')?.classList.toggle('selected', cur === 'bomberman');
    document.getElementById('arcade-pick-arkanoid')?.classList.toggle('selected', cur === 'arkanoid');
    document.querySelectorAll('#menu-bm-ai [data-ai]').forEach((b) => {
      b.classList.toggle('active', parseInt(b.getAttribute('data-ai'), 10) === this.bombermanAiCount);
    });
  }

  startMenuLoop() {
    const poll = (now) => {
      requestAnimationFrame(poll);
      const dt = Math.min((now - this.lastMenuPollTime) / 1000, 0.1);
      this.lastMenuPollTime = now;

      if (this.activeGame) return;

      // Poll Gamepad while in menu
      if (navigator.getGamepads && performance.now() >= this.menuReturnCooldown) {
        const pad = Array.from(navigator.getGamepads()).find((p) => p && p.connected);
        if (pad) {
          const b = pad.buttons;
          const down = (i) => Boolean(b[i] && (b[i].pressed || b[i].value > 0.5));
          const just = (i) => down(i) && !Boolean(this.prevPadButtons.get(i));

          const axisL = pad.axes[0] < -0.55 || pad.axes[1] < -0.55;
          const axisR = pad.axes[0] > 0.55 || pad.axes[1] > 0.55;
          if (axisL || axisR || b.some((btn) => btn && (btn.pressed || btn.value > 0.5))) {
            this.resetIdleTimer();
          }

          if (just(14) || just(12) || (axisL && !this.prevPadButtons.get('axisL'))) {
            this.selectedIndex = (this.selectedIndex + GAME_LIST.length - 1) % GAME_LIST.length;
            this.syncMenuSelection();
          } else if (just(15) || just(13) || (axisR && !this.prevPadButtons.get('axisR'))) {
            this.selectedIndex = (this.selectedIndex + 1) % GAME_LIST.length;
            this.syncMenuSelection();
          } else if (just(0) || just(9)) {
            this.launchGame(GAME_LIST[this.selectedIndex]);
            return;
          }

          for (let i = 0; i < b.length; i++) this.prevPadButtons.set(i, down(i));
          this.prevPadButtons.set('axisL', axisL);
          this.prevPadButtons.set('axisR', axisR);
        }
      }

      // Classic Arcade Cabinet Idle Attract Cycle!
      this.idleSeconds += dt;
      if (this.idleSeconds >= MENU_IDLE_DEMO_SECONDS) {
        const demoGame = GAME_LIST[this.demoCycleIndex % GAME_LIST.length];
        this.demoCycleIndex++;
        this.idleSeconds = 0;
        this.launchIdleDemo(demoGame);
      }
    };
    requestAnimationFrame(poll);
  }

  launchIdleDemo(id) {
    if (this.menuBackdrop) {
      this.menuBackdrop.dispose();
      this.menuBackdrop = null;
    }
    if (this.activeGame) {
      this.activeGame.dispose();
      this.activeGame = null;
    }
    this.menuOverlay?.classList.add('hidden');
    document.body.dataset.game = id;

    if (id === 'arkanoid') {
      if (this.iframe) {
        this.iframe.classList.remove('hidden');
        this.iframe.src = 'games/arkanoid/index.html?demo=1';
        this.iframe.focus();
      }
      this.activeGame = {
        dispose: () => {
          if (this.iframe) {
            this.iframe.src = 'about:blank';
            this.iframe.classList.add('hidden');
          }
        },
      };
    } else if (id === 'bomberman') {
      this.activeGame = new BombermanGameController(
        this.container,
        3,
        () => this.showMenu(),
        { isIdleDemo: true, maxDemoSeconds: 32 }
      );
    } else {
      this.activeGame = new PacmanGameController(
        this.container,
        () => this.showMenu(),
        { isIdleDemo: true, maxDemoSeconds: 32 }
      );
    }
  }

  showMenu() {
    if (this.activeGame) {
      this.activeGame.dispose();
      this.activeGame = null;
    }
    if (this.iframe) {
      this.iframe.src = 'about:blank';
      this.iframe.classList.add('hidden');
    }
    document.getElementById('hud-top')?.classList.add('hidden');
    document.getElementById('overlay-title')?.classList.add('hidden');
    document.getElementById('overlay-pause')?.classList.add('hidden');
    document.getElementById('overlay-gameover')?.classList.add('hidden');
    document.getElementById('center-banner')?.classList.add('hidden');
    document.getElementById('minimap-panel')?.classList.add('hidden');
    document.getElementById('virtual-joystick')?.classList.add('hidden');
    document.getElementById('btn-jump-touch')?.classList.add('hidden');
    document.getElementById('btn-detonate-touch')?.classList.add('hidden');

    this.idleSeconds = 0;
    this.menuReturnCooldown = performance.now() + 280;
    this.menuOverlay?.classList.remove('hidden');
    document.body.dataset.game = 'menu';
    this.syncMenuSelection();
    if (!this.menuBackdrop) {
      this.menuBackdrop = new ArcadeMenuBackdrop(this.container);
    }
  }

  launchGame(id) {
    if (this.menuBackdrop) {
      this.menuBackdrop.dispose();
      this.menuBackdrop = null;
    }
    if (this.activeGame) {
      this.activeGame.dispose();
      this.activeGame = null;
    }
    this.menuOverlay?.classList.add('hidden');
    document.body.dataset.game = id;

    if (id === 'arkanoid') {
      if (this.iframe) {
        this.iframe.classList.remove('hidden');
        this.iframe.src = 'games/arkanoid/index.html';
        this.iframe.focus();
      }
      this.activeGame = {
        dispose: () => {
          if (this.iframe) {
            this.iframe.src = 'about:blank';
            this.iframe.classList.add('hidden');
          }
        },
      };
    } else if (id === 'bomberman') {
      this.activeGame = new BombermanGameController(
        this.container,
        this.bombermanAiCount,
        () => this.showMenu()
      );
    } else {
      this.activeGame = new PacmanGameController(
        this.container,
        () => this.showMenu()
      );
    }
  }
}

new ArcadeLauncher();
