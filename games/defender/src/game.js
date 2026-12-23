// Authentic 1981 Williams DEFENDER Simulation Engine + Modernized Directional Flight & Polish
// Seamless 4800px cylindrical wrap-around planet, 10 Humanoids with abduction/falling/mid-air catch,
// Landers, Mutants, Bombers + Space Mines, Pods + Swarmers, Baiters, Smart Bombs, Hyperspace & Planet Explosion!

import {
  BONUS_STEP,
  HIGH_SCORE_KEY,
  PLAY_BOTTOM,
  PLAY_TOP,
  SCORES,
  SHIP,
  TERRAIN_SEGMENTS,
  TERRAIN_STEP,
  VIEW_H,
  WORLD_W,
  deltaX,
  getWaveSpec,
  wrapX,
} from './constants.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class DefenderGame {
  constructor(audio, onHudUpdate) {
    this.audio = audio;
    this.onHudUpdate = onHudUpdate || (() => {});
    this.highScore = this._loadHighScore();
    this.viewW = 920;
    this.nextUid = 1;

    this.keys = {
      left: false,
      right: false,
      up: false,
      down: false,
      fire: false,
    };
    this.joy = { x: 0, y: 0 };

    this.state = this._createInitialState();
    this._setupAttractDemo();
  }

  setViewportWidth(w) {
    this.viewW = Math.max(540, Math.min(1300, Math.floor(w)));
    this.state.viewW = this.viewW;
  }

  _loadHighScore() {
    try {
      const v = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10);
      return Number.isFinite(v) && v >= 0 ? v : 0;
    } catch {
      return 0;
    }
  }

  _saveHighScore() {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
    } catch { /* ignore */ }
  }

  _createInitialState() {
    return {
      phase: 'title', // 'title' | 'wave_intro' | 'playing' | 'paused' | 'dying' | 'wave_clear' | 'gameover'
      phaseBeforePause: null,
      phaseTimer: 0,
      time: 0,
      waveElapsed: 0,
      viewW: this.viewW,

      score: 0,
      highScore: this.highScore,
      lives: SHIP.START_LIVES,
      smartBombs: SHIP.START_BOMBS,
      nextBonus: BONUS_STEP,
      wave: 1,
      spec: getWaveSpec(1),

      // Cylindrical terrain & Planet Destruction state
      terrain: [],
      farTerrain: [],
      planetDestroyed: false,
      planetFlash: 0,
      smartFlash: 0,

      // Defender Ship
      ship: {
        x: 600,
        y: VIEW_H * 0.50,
        vx: 0,
        vy: 0,
        facing: 1,         // +1 right, -1 left
        thrusting: false,
        braking: false,
        turnAnim: 0,       // Smooth 180-degree banking roll animation on direction change (0..1)
        muzzleFlash: 0,
        alive: true,
        invulnTimer: 0,
        fireCooldown: 0,
        hyperCooldown: 0,
        carryingId: null,  // ID of rescued Humanoid currently carried under hull!
      },

      // Smooth Lead-Ahead Camera (world X of viewport left edge)
      camX: 340,
      camLead: 0,

      // World Entities
      humanoids: [],
      enemies: [],
      lasers: [],
      enemyShots: [],
      mines: [],
      particles: [],
      shockwaves: [],
      popups: [],

      // Wave Reinforcements & Baiters
      landersPending: 0,
      landerSpawnTimer: 0,
      baiterTimer: 38,

      // Feedback
      shakeTime: 0,
      shakeMax: 0.25,
      shakeIntensity: 0,
      bannerText: '',
      bannerSub: '',
      waveBonusTotal: 0,
      waveSurvivingHumans: 10,
    };
  }

  _generateTerrain(seed) {
    const rand = mulberry32(seed * 4871 + 1981);
    const pts = new Array(TERRAIN_SEGMENTS);
    const far = new Array(TERRAIN_SEGMENTS);

    // Periodic harmonics so terrain wraps 100% seamlessly at WORLD_W!
    const p1 = rand() * Math.PI * 2;
    const p2 = rand() * Math.PI * 2;
    const p3 = rand() * Math.PI * 2;
    const p4 = rand() * Math.PI * 2;

    for (let i = 0; i < TERRAIN_SEGMENTS; i++) {
      const a = (i / TERRAIN_SEGMENTS) * Math.PI * 2;
      const base =
        Math.sin(a * 3 + p1) * 34 +
        Math.sin(a * 7 + p2) * 24 +
        Math.cos(a * 13 + p3) * 16 +
        Math.sin(a * 23 + p4) * 9;
      // Add jagged Williams peaks & flat valleys
      const jagged = (rand() - 0.5) * 16;
      pts[i] = Math.max(VIEW_H - 132, Math.min(VIEW_H - 28, VIEW_H - 68 - base + jagged));

      const fBase =
        Math.sin(a * 2 + p2) * 42 +
        Math.cos(a * 5 + p1) * 28 +
        Math.sin(a * 11 + p4) * 16;
      far[i] = Math.max(VIEW_H - 195, Math.min(VIEW_H - 72, VIEW_H - 118 - fBase));
    }

    return { pts, far };
  }

  getTerrainY(worldX) {
    const s = this.state;
    if (s.planetDestroyed || !s.terrain.length) return VIEW_H - 18;
    const wx = wrapX(worldX);
    const f = wx / TERRAIN_STEP;
    const i0 = Math.floor(f) % TERRAIN_SEGMENTS;
    const i1 = (i0 + 1) % TERRAIN_SEGMENTS;
    const t = f - Math.floor(f);
    return s.terrain[i0] * (1 - t) + s.terrain[i1] * t;
  }

  _spawnHumanoids() {
    const s = this.state;
    s.humanoids = [];
    for (let i = 0; i < 10; i++) {
      const hx = wrapX((i + 0.5) * (WORLD_W / 10) + (Math.random() - 0.5) * 180);
      const hy = this.getTerrainY(hx) - 8;
      s.humanoids.push({
        id: this.nextUid++,
        x: hx,
        y: hy,
        vy: 0,
        walkDir: Math.random() < 0.5 ? -1 : 1,
        state: 'walking', // 'walking' | 'abducted' | 'falling' | 'carried'
        abductorId: null,
        fallStartY: hy,
        alive: true,
      });
    }
  }

  _spawnEnemy(kind, x, y, withWarp = true) {
    const s = this.state;
    const spec = s.spec;
    const wx = wrapX(x);
    const clampedY = Math.max(PLAY_TOP + 22, Math.min(PLAY_BOTTOM - 70, y));
    const e = {
      id: this.nextUid++,
      kind, // 'lander' | 'mutant' | 'bomber' | 'pod' | 'swarmer' | 'baiter'
      x: wx,
      y: clampedY,
      vx: (Math.random() < 0.5 ? -1 : 1) * (kind === 'bomber' ? 75 : kind === 'pod' ? 42 : spec.landerSpeed),
      vy: 0,
      warpTimer: withWarp ? 0.55 : 0,
      fireTimer: 0.7 + Math.random() * spec.fireInterval,
      mineTimer: 1.4 + Math.random() * 1.4,
      aiTimer: 0.5 + Math.random() * 1.5,
      targetHumanId: null,
      carryingHumanId: null,
      phase: Math.random() * Math.PI * 2,
      points:
        kind === 'pod' ? SCORES.POD
        : kind === 'bomber' ? SCORES.BOMBER
        : kind === 'baiter' ? SCORES.BAITER
        : SCORES.LANDER,
    };
    s.enemies.push(e);
    return e;
  }

  _setupAttractDemo() {
    const s = this.state;
    s.phase = 'title';
    s.wave = 1;
    s.spec = getWaveSpec(1);
    const { pts, far } = this._generateTerrain(1);
    s.terrain = pts;
    s.farTerrain = far;
    s.planetDestroyed = false;

    s.ship.x = 600;
    s.ship.y = VIEW_H * 0.46;
    s.ship.vx = 240;
    s.ship.vy = 0;
    s.ship.facing = 1;
    s.ship.alive = true;
    s.ship.invulnTimer = 0;
    s.ship.carryingId = null;
    s.camLead = this.viewW * 0.22;
    s.camX = wrapX(s.ship.x - this.viewW * 0.28);

    this._spawnHumanoids();
    s.enemies = [];
    s.lasers = [];
    s.enemyShots = [];
    s.mines = [];
    s.particles = [];
    s.shockwaves = [];
    s.popups = [];

    for (let i = 0; i < 10; i++) {
      this._spawnEnemy('lander', i * 480 + 240, PLAY_TOP + 60 + (i % 3) * 75, false);
    }
    for (let i = 0; i < 3; i++) {
      this._spawnEnemy('bomber', i * 1500 + 700, PLAY_TOP + 120 + i * 50, false);
    }
    this._spawnEnemy('pod', 1350, PLAY_TOP + 140, false);
    this._spawnEnemy('pod', 3400, PLAY_TOP + 160, false);
    this._emitHud();
  }

  startNewGame(startWave = 1) {
    this.audio.unlock();
    const s = this._createInitialState();
    this.state = s;
    s.wave = Math.max(1, startWave);
    this._beginWave(s.wave, true);
  }

  _beginWave(waveNum, resetHumans = false) {
    const s = this.state;
    s.wave = waveNum;
    s.spec = getWaveSpec(waveNum);
    s.waveElapsed = 0;
    s.baiterTimer = s.spec.baiterDelay;
    s.lasers = [];
    s.enemyShots = [];
    s.mines = [];
    s.enemies = [];
    s.particles = [];
    s.shockwaves = [];
    s.popups = [];

    // Restore planet every 5th wave (classic 1981 Williams Defender rule!) or on new game
    const restorePlanet = resetHumans || (waveNum > 1 && (waveNum - 1) % 5 === 0);
    if (restorePlanet || s.terrain.length === 0) {
      const { pts, far } = this._generateTerrain(waveNum);
      s.terrain = pts;
      s.farTerrain = far;
      s.planetDestroyed = false;
      this._spawnHumanoids();
    } else if (!s.planetDestroyed) {
      // Regenerate new alien planet terrain silhouette while keeping surviving humanoids grounded!
      const { pts, far } = this._generateTerrain(waveNum);
      s.terrain = pts;
      s.farTerrain = far;
      for (const h of s.humanoids) {
        if (!h.alive) continue;
        h.state = 'walking';
        h.abductorId = null;
        h.vy = 0;
        h.y = this.getTerrainY(h.x) - 8;
      }
    }

    s.ship.x = 600;
    s.ship.y = VIEW_H * 0.48;
    s.ship.vx = 0;
    s.ship.vy = 0;
    s.ship.facing = 1;
    s.ship.thrusting = false;
    s.ship.braking = false;
    s.ship.turnAnim = 0;
    s.ship.muzzleFlash = 0;
    s.ship.alive = true;
    s.ship.invulnTimer = SHIP.INVULN_TIME;
    s.ship.carryingId = null;
    s.camLead = this.viewW * 0.22;
    s.camX = wrapX(s.ship.x - this.viewW * 0.28);

    // Spawn initial batch of Landers (or Mutants if in Mutant Space!), Bombers & Pods!
    const initialLanders = Math.min(8, s.spec.landersTotal);
    s.landersPending = Math.max(0, s.spec.landersTotal - initialLanders);
    s.landerSpawnTimer = 5.2;

    for (let i = 0; i < initialLanders; i++) {
      const ex = wrapX(s.ship.x + 420 + i * ((WORLD_W - 700) / Math.max(1, initialLanders)));
      const ey = PLAY_TOP + 45 + Math.random() * 140;
      this._spawnEnemy(s.planetDestroyed ? 'mutant' : 'lander', ex, ey, true);
    }
    for (let i = 0; i < s.spec.bombersCount; i++) {
      const bx = wrapX(s.ship.x + 700 + i * (WORLD_W / s.spec.bombersCount));
      this._spawnEnemy('bomber', bx, PLAY_TOP + 80 + Math.random() * 190, true);
    }
    for (let i = 0; i < s.spec.podsCount; i++) {
      const px = wrapX(s.ship.x + 1100 + i * (WORLD_W / Math.max(1, s.spec.podsCount)));
      this._spawnEnemy('pod', px, PLAY_TOP + 70 + Math.random() * 180, true);
    }

    s.phase = 'wave_intro';
    s.phaseTimer = 1.65;
    s.bannerText = `ATTACK WAVE ${String(waveNum).padStart(2, '0')}`;
    s.bannerSub = s.planetDestroyed ? 'MUTANT SPACE!' : s.spec.world.name;
    this.audio.playWaveStart();
    this.audio.playWarpIn();
    this._emitHud();
  }

  togglePause() {
    const s = this.state;
    if (s.phase === 'playing' || s.phase === 'wave_intro') {
      s.phaseBeforePause = s.phase;
      s.phase = 'paused';
      this.audio.setThruster(0, false);
      this.audio.playPause(true);
      this._emitHud();
      return true;
    }
    if (s.phase === 'paused') {
      s.phase = s.phaseBeforePause || 'playing';
      s.phaseBeforePause = null;
      this.audio.playPause(false);
      this._emitHud();
      return false;
    }
    return false;
  }

  triggerSmartBomb() {
    const s = this.state;
    if (s.phase !== 'playing' || !s.ship.alive || s.smartBombs <= 0) return;

    s.smartBombs--;
    s.smartFlash = 1.0;
    this._triggerShake(13, 0.45);
    this.audio.playSmartBomb();

    // Vaporize every enemy, enemy projectile, and space mine currently inside the visible screen!
    const halfView = this.viewW * 0.56;
    const screenCenterX = wrapX(s.camX + this.viewW * 0.5);

    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      if (Math.abs(deltaX(screenCenterX, e.x)) <= halfView) {
        this._destroyEnemy(i, true);
      }
    }
    for (let i = s.enemyShots.length - 1; i >= 0; i--) {
      if (Math.abs(deltaX(screenCenterX, s.enemyShots[i].x)) <= halfView) {
        s.enemyShots.splice(i, 1);
      }
    }
    for (let i = s.mines.length - 1; i >= 0; i--) {
      if (Math.abs(deltaX(screenCenterX, s.mines[i].x)) <= halfView) {
        s.mines.splice(i, 1);
      }
    }

    // 3 staggered expanding prismatic shockwave rings
    s.shockwaves.push(
      {
        x: s.ship.x,
        y: s.ship.y,
        r: 14,
        maxR: this.viewW * 0.58,
        color: '#ffffff',
        life: 0.46,
        maxLife: 0.46,
      },
      {
        x: s.ship.x,
        y: s.ship.y,
        r: 8,
        maxR: this.viewW * 0.46,
        color: '#3ee8ff',
        life: 0.56,
        maxLife: 0.56,
      },
      {
        x: s.ship.x,
        y: s.ship.y,
        r: 4,
        maxR: this.viewW * 0.34,
        color: '#ffe229',
        life: 0.66,
        maxLife: 0.66,
      }
    );
    this._emitHud();
  }

  triggerHyperspace() {
    const s = this.state;
    const sh = s.ship;
    if (s.phase !== 'playing' || !sh.alive || sh.hyperCooldown > 0) return;

    this._spawnExplosion(sh.x, sh.y, '#3ee8ff', 18, false);
    sh.hyperCooldown = SHIP.HYPERSPACE_COOLDOWN;

    // Teleport to random planet sector!
    sh.x = wrapX(Math.random() * WORLD_W);
    sh.y = PLAY_TOP + 55 + Math.random() * (VIEW_H - PLAY_TOP - 220);
    sh.vx *= 0.25;
    sh.vy = 0;
    s.camX = wrapX(sh.x - (sh.facing > 0 ? this.viewW * 0.28 : this.viewW * 0.72));

    this._spawnExplosion(sh.x, sh.y, '#ffffff', 22, false);
    s.shockwaves.push({ x: sh.x, y: sh.y, r: 8, maxR: 78, color: '#3ee8ff', life: 0.32, maxLife: 0.32 });
    this.audio.playHyperspace();

    // If carrying a humanoid, teleport them safely underneath the ship too
    if (sh.carryingId) {
      const hum = s.humanoids.find((h) => h.id === sh.carryingId && h.alive);
      if (hum) {
        hum.x = sh.x;
        hum.y = sh.y + 18;
      }
    }
  }

  _addScore(pts, x = null, y = null, label = null, color = '#ffe229', big = false) {
    const s = this.state;
    if (s.phase === 'title') return;
    s.score += pts;
    if (s.score > this.highScore) {
      this.highScore = s.score;
      s.highScore = this.highScore;
      this._saveHighScore();
    }
    if (x !== null && y !== null) {
      s.popups.push({
        x: wrapX(x),
        y,
        text: label || String(pts),
        color,
        big,
        life: big ? 1.15 : 0.78,
        maxLife: big ? 1.15 : 0.78,
      });
    }
    while (s.score >= s.nextBonus) {
      s.lives = Math.min(6, s.lives + 1);
      s.smartBombs = Math.min(SHIP.MAX_BOMBS, s.smartBombs + 1);
      s.nextBonus += BONUS_STEP;
      this.audio.playExtraBonus();
      s.popups.push({
        x: s.ship.x,
        y: s.ship.y - 26,
        text: '1UP + BOMB!',
        color: '#66ff9e',
        big: true,
        life: 1.35,
        maxLife: 1.35,
      });
    }
  }

  _triggerShake(intensity, dur = 0.24) {
    const s = this.state;
    if (intensity >= s.shakeIntensity || s.shakeTime <= 0) {
      s.shakeIntensity = intensity;
      s.shakeTime = dur;
      s.shakeMax = dur;
    }
  }

  _spawnExplosion(x, y, primaryColor = '#ffe229', count = 20, heavy = false) {
    const s = this.state;
    const wx = wrapX(x);
    s.shockwaves.push({
      x: wx,
      y,
      r: 4,
      maxR: heavy ? 74 : 42,
      color: primaryColor,
      life: heavy ? 0.42 : 0.28,
      maxLife: heavy ? 0.42 : 0.28,
    });
    const cols = ['#ffffff', primaryColor, '#ffe229', '#3ee8ff', '#ff5268'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * (heavy ? 310 : 195);
      s.particles.push({
        x: wx,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * (heavy ? 4.8 : 3.2),
        color: cols[i % cols.length],
        life: 0.30 + Math.random() * (heavy ? 0.55 : 0.36),
        maxLife: heavy ? 0.85 : 0.66,
      });
    }
  }

  _destroyEnemy(index, fromSmartBomb = false) {
    const s = this.state;
    const e = s.enemies[index];
    if (!e) return;
    s.enemies.splice(index, 1);

    // Release abducted humanoid cleanly so they fall (player can catch them!)
    if (e.carryingHumanId) {
      const h = s.humanoids.find((hu) => hu.id === e.carryingHumanId && hu.alive);
      if (h) {
        h.state = 'falling';
        h.abductorId = null;
        h.vy = 18;
        h.fallStartY = h.y;
      }
    }

    const col =
      e.kind === 'lander' ? '#48ff94'
      : e.kind === 'mutant' ? '#ff44ec'
      : e.kind === 'bomber' ? '#3ee8ff'
      : e.kind === 'pod' ? '#ffe229'
      : e.kind === 'baiter' ? '#66ffec'
      : '#ff5252';

    this._spawnExplosion(e.x, e.y, col, e.kind === 'pod' ? 28 : 18, e.kind === 'pod');
    this._addScore(e.points, e.x, e.y, String(e.points), col, e.kind === 'pod');
    if (s.phase === 'playing' && !fromSmartBomb) {
      this.audio.playEnemyExplode(e.kind === 'pod');
    }

    // Authentic Williams Defender: Destroying a Pod releases 4 Swarmers (unless vaporized by Smart Bomb)!
    if (e.kind === 'pod' && !fromSmartBomb) {
      for (let k = 0; k < 4; k++) {
        const sw = this._spawnEnemy('swarmer', e.x + (k - 1.5) * 18, e.y + (Math.random() - 0.5) * 24, false);
        const a = (k / 4) * Math.PI * 2 + 0.4;
        sw.vx = Math.cos(a) * 210;
        sw.vy = Math.sin(a) * 160;
      }
    }
  }

  _triggerPlanetExplosion() {
    const s = this.state;
    if (s.planetDestroyed) return;
    s.planetDestroyed = true;
    s.planetFlash = 1.0;
    this._triggerShake(18, 1.1);
    this.audio.playPlanetExplosion();

    // Shatter terrain across screen into fiery cosmic rubble!
    for (let i = 0; i < 48; i++) {
      const px = wrapX(s.camX + Math.random() * this.viewW);
      const py = VIEW_H - 35 - Math.random() * 85;
      this._spawnExplosion(px, py, i % 2 === 0 ? '#ff485c' : '#ffe229', 6, true);
    }

    // Instantly mutate EVERY remaining Lander into a relentless Mutant!
    for (const e of s.enemies) {
      if (e.kind === 'lander') {
        e.kind = 'mutant';
        e.targetHumanId = null;
        e.carryingHumanId = null;
      }
    }

    s.bannerText = 'PLANET DESTROYED!';
    s.bannerSub = 'MUTANT SPACE';
    setTimeout(() => {
      if (this.state === s && s.bannerText === 'PLANET DESTROYED!') {
        s.bannerText = '';
        s.bannerSub = '';
      }
    }, 2200);
  }

  _killShip() {
    const s = this.state;
    const sh = s.ship;
    if (!sh.alive || sh.invulnTimer > 0) return;

    sh.alive = false;
    // Drop carried humanoid safely if low, or falling if high
    if (sh.carryingId) {
      const h = s.humanoids.find((hu) => hu.id === sh.carryingId && hu.alive);
      if (h) {
        h.state = 'falling';
        h.vy = 20;
        h.fallStartY = h.y;
      }
      sh.carryingId = null;
    }

    this._spawnExplosion(sh.x, sh.y, '#3ee8ff', 44, true);
    this._spawnExplosion(sh.x, sh.y, '#ffe229', 26, true);
    this._triggerShake(14, 0.55);
    this.audio.setThruster(0, false);
    this.audio.playShipExplosion();

    if (s.phase === 'title') {
      s.phaseTimer = 1.2;
      return;
    }

    s.lives--;
    s.phase = 'dying';
    s.phaseTimer = s.lives <= 0 ? 2.2 : SHIP.RESPAWN_DELAY;
    this._emitHud();
  }

  _stepAttractAI() {
    const s = this.state;
    const sh = s.ship;
    this.keys.left = false;
    this.keys.right = true;
    this.keys.up = Math.sin(s.time * 1.4) < -0.25;
    this.keys.down = Math.sin(s.time * 1.4) > 0.35;
    this.keys.fire = Math.sin(s.time * 6.5) > -0.05;

    // Aim cleanly toward nearest enemy ahead
    const target = s.enemies.find((e) => {
      const dx = deltaX(sh.x, e.x);
      return dx > 40 && dx < 460;
    });
    if (target) {
      this.keys.up = target.y < sh.y - 16;
      this.keys.down = target.y > sh.y + 16;
      this.keys.fire = Math.abs(target.y - sh.y) < 36;
    }

    // Keep demo action lively if enemies run low
    if (s.enemies.length < 6) {
      this._spawnEnemy('lander', sh.x + 560, PLAY_TOP + 80 + Math.random() * 180, true);
    }
  }

  update(dt) {
    const s = this.state;
    const cdt = Math.min(dt, 0.05);

    if (s.phase === 'paused') {
      this.audio.setThruster(0, false);
      return;
    }

    s.time += cdt;
    if (s.shakeTime > 0) s.shakeTime = Math.max(0, s.shakeTime - cdt);
    if (s.smartFlash > 0) s.smartFlash = Math.max(0, s.smartFlash - cdt * 2.4);
    if (s.planetFlash > 0) s.planetFlash = Math.max(0, s.planetFlash - cdt * 1.3);

    this._updateEffects(cdt);

    if (s.phase === 'gameover') {
      this.audio.setThruster(0, false);
      return;
    }

    if (s.phase === 'wave_intro') {
      s.phaseTimer -= cdt;
      this._updateWarpTimers(cdt);
      if (s.phaseTimer <= 0) {
        s.phase = 'playing';
        s.bannerText = '';
        s.bannerSub = '';
        this._emitHud();
      }
      return;
    }

    if (s.phase === 'dying') {
      s.phaseTimer -= cdt;
      this._updateProjectiles(cdt);
      if (s.phaseTimer <= 0) {
        if (s.lives <= 0) {
          s.phase = 'gameover';
          this.audio.playGameOver();
        } else {
          s.ship.alive = true;
          s.ship.vx = 0;
          s.ship.vy = 0;
          s.ship.y = VIEW_H * 0.45;
          s.ship.invulnTimer = SHIP.INVULN_TIME;
          s.enemyShots = [];
          s.phase = 'playing';
        }
        this._emitHud();
      }
      return;
    }

    if (s.phase === 'wave_clear') {
      s.phaseTimer -= cdt;
      this.audio.setThruster(0, false);
      if (s.phaseTimer <= 0) {
        this._beginWave(s.wave + 1, false);
      }
      return;
    }

    // === PLAYING OR LIVE ATTRACT DEMO ===
    if (s.phase === 'title') {
      this.audio.setThruster(0, false);
      if (!s.ship.alive) {
        s.phaseTimer -= cdt;
        if (s.phaseTimer <= 0) this._setupAttractDemo();
        return;
      }
      this._stepAttractAI();
    } else {
      s.waveElapsed += cdt;
    }

    this._updateShip(cdt);
    this._updateCamera(cdt);
    this._updateWaveSpawners(cdt);
    this._updateHumanoids(cdt);
    this._updateEnemies(cdt);
    this._updateProjectiles(cdt);
    this._checkWaveCompletion();

    if (s.phase === 'playing') {
      this._emitHud();
    }
  }

  _updateWarpTimers(dt) {
    for (const e of this.state.enemies) {
      if (e.warpTimer > 0) e.warpTimer = Math.max(0, e.warpTimer - dt);
    }
  }

  _updateShip(dt) {
    const s = this.state;
    const sh = s.ship;
    if (!sh.alive) return;

    if (sh.invulnTimer > 0) sh.invulnTimer = Math.max(0, sh.invulnTimer - dt);
    if (sh.fireCooldown > 0) sh.fireCooldown = Math.max(0, sh.fireCooldown - dt);
    if (sh.hyperCooldown > 0) sh.hyperCooldown = Math.max(0, sh.hyperCooldown - dt);
    if (sh.muzzleFlash > 0) sh.muzzleFlash = Math.max(0, sh.muzzleFlash - dt);
    if (sh.turnAnim > 0) sh.turnAnim = Math.max(0, sh.turnAnim - dt * 4.2);

    let inX = 0;
    let inY = 0;
    if (this.keys.left) inX -= 1;
    if (this.keys.right) inX += 1;
    if (this.keys.up) inY -= 1;
    if (this.keys.down) inY += 1;
    if (Math.abs(this.joy.x) > 0.18) inX = this.joy.x;
    if (Math.abs(this.joy.y) > 0.18) inY = this.joy.y;

    sh.thrusting = false;
    sh.braking = false;

    // Directional Accelerate / Retro-Brake / Turnaround Flight Physics:
    // - Same direction as facing -> Main Afterburner Accelerate!
    // - Opposite direction while moving fast -> Retro-Thruster Hard Brake!
    // - Once slowed below threshold (or from slow cruise/stop) -> Crisp 180° Banking Turnaround & Accelerate!
    // - Neutral -> Smooth low-drag space momentum coast!
    if (Math.abs(inX) > 0.15) {
      const wantDir = inX > 0 ? 1 : -1;
      const forwardSpeed = sh.vx * sh.facing;

      if (wantDir === sh.facing) {
        // Accelerate forward!
        sh.thrusting = true;
        sh.vx += wantDir * Math.abs(inX) * SHIP.ACCEL_X * dt;
      } else if (forwardSpeed > SHIP.FLIP_SPEED_THRESHOLD) {
        // Opposite directional pressed while flying fast -> Hard Retro-Brake!
        sh.braking = true;
        const decel = Math.abs(inX) * SHIP.BRAKE_X * dt;
        sh.vx -= sh.facing * Math.min(forwardSpeed, decel);
        // Emit crisp cyan-white nose retro-thruster sparks!
        if (Math.random() < 0.85) {
          s.particles.push({
            x: wrapX(sh.x + sh.facing * 20),
            y: sh.y + (Math.random() - 0.5) * 9,
            vx: sh.facing * (180 + Math.random() * 140) + sh.vx * 0.4,
            vy: (Math.random() - 0.5) * 48,
            size: 2.0 + Math.random() * 2.0,
            color: Math.random() < 0.6 ? '#7ef6ff' : '#ffffff',
            life: 0.14 + Math.random() * 0.08,
            maxLife: 0.22,
          });
        }
      } else {
        // Slowed down -> Execute crisp 180° banking direction change & fire thruster!
        sh.facing = wantDir;
        sh.turnAnim = 1.0;
        sh.thrusting = true;
        sh.vx += wantDir * Math.abs(inX) * SHIP.ACCEL_X * 1.15 * dt;
        if (s.phase === 'playing') this.audio.playTurnFlip();
      }
    } else {
      // Smooth low-drag space glide when coasting
      sh.vx *= Math.pow(SHIP.COAST_DRAG_X, dt * 60);
      if (Math.abs(sh.vx) < 3) sh.vx = 0;
    }

    sh.vx = Math.max(-SHIP.MAX_SPEED_X, Math.min(SHIP.MAX_SPEED_X, sh.vx));
    sh.vy = inY * SHIP.SPEED_Y;

    sh.x = wrapX(sh.x + sh.vx * dt);
    sh.y = Math.max(PLAY_TOP + 12, Math.min(PLAY_BOTTOM - 10, sh.y + sh.vy * dt));

    // Reactive rocket engine / retro-brake audio & exhaust sparks!
    const speedNorm = Math.abs(sh.vx) / SHIP.MAX_SPEED_X;
    const thrustNorm = sh.thrusting
      ? Math.min(1, 0.42 + speedNorm * 0.58)
      : sh.braking
        ? 0.55
        : speedNorm * 0.16;
    if (s.phase === 'playing') {
      this.audio.setThruster(thrustNorm, true, sh.braking);
    }
    if (sh.thrusting && Math.random() < 0.85) {
      s.particles.push({
        x: wrapX(sh.x - sh.facing * 22),
        y: sh.y + (Math.random() - 0.5) * 6,
        vx: -sh.facing * (180 + Math.random() * 190) + sh.vx * 0.22,
        vy: (Math.random() - 0.5) * 30,
        size: 2.2 + Math.random() * 2.5,
        color: Math.random() < 0.45 ? '#ffffff' : Math.random() < 0.7 ? '#ffe229' : '#3ee8ff',
        life: 0.18 + Math.random() * 0.14,
        maxLife: 0.32,
      });
    }

    // Fire Iconic Horizontal Williams Plasma Beam Laser!
    if (this.keys.fire && sh.fireCooldown <= 0) {
      sh.fireCooldown = SHIP.FIRE_INTERVAL;
      sh.muzzleFlash = 0.075;
      s.lasers.push({
        id: this.nextUid++,
        x: wrapX(sh.x + sh.facing * 26),
        y: sh.y + 1,
        dir: sh.facing,
        vx: sh.facing * SHIP.LASER_SPEED + sh.vx * 0.25,
        len: 54,
        maxLen: SHIP.LASER_LENGTH,
        life: SHIP.LASER_LIFE,
        maxLife: SHIP.LASER_LIFE,
        hue: (s.time * 420) % 360,
      });
      if (s.phase === 'playing') this.audio.playLaser();
    }
  }

  _updateCamera(dt) {
    const s = this.state;
    const sh = s.ship;
    // Authentic Defender wide forward sightline!
    const targetLead = sh.facing > 0 ? this.viewW * 0.22 : -this.viewW * 0.22;
    s.camLead += (targetLead - s.camLead) * Math.min(1, dt * 4.8);
    const desiredCenter = wrapX(sh.x + s.camLead);
    const desiredLeft = wrapX(desiredCenter - this.viewW * 0.5);
    const err = deltaX(s.camX, desiredLeft);
    s.camX = wrapX(s.camX + err * Math.min(1, dt * 14));
  }

  _updateWaveSpawners(dt) {
    const s = this.state;
    if (s.phase !== 'playing') return;

    // Periodic Lander reinforcement warp-ins
    if (s.landersPending > 0) {
      s.landerSpawnTimer -= dt;
      if (s.landerSpawnTimer <= 0) {
        s.landerSpawnTimer = 5.4;
        const batch = Math.min(5, s.landersPending);
        s.landersPending -= batch;
        for (let i = 0; i < batch; i++) {
          const ex = wrapX(s.ship.x + 500 + Math.random() * (WORLD_W - 1000));
          const ey = PLAY_TOP + 34 + Math.random() * 110;
          this._spawnEnemy(s.planetDestroyed ? 'mutant' : 'lander', ex, ey, true);
        }
        this.audio.playWarpIn();
      }
    }

    // Classic Williams Baiters warp in if the wave drags on too long!
    s.baiterTimer -= dt;
    if (s.baiterTimer <= 0) {
      s.baiterTimer = 11.0;
      const bx = wrapX(s.ship.x + (Math.random() < 0.5 ? -440 : 440));
      this._spawnEnemy('baiter', bx, PLAY_TOP + 50 + Math.random() * 160, true);
      this.audio.playWarpIn();
    }
  }

  _updateHumanoids(dt) {
    const s = this.state;
    const sh = s.ship;

    for (const h of s.humanoids) {
      if (!h.alive) continue;

      if (h.state === 'walking') {
        if (s.planetDestroyed) {
          h.alive = false;
          continue;
        }
        h.x = wrapX(h.x + h.walkDir * 11 * dt);
        h.y = this.getTerrainY(h.x) - 8;
        if (Math.random() < 0.005) h.walkDir *= -1;
      } else if (h.state === 'falling') {
        h.vy = Math.min(265, h.vy + 225 * dt);
        h.y += h.vy * dt;

        // Mid-Air Rescue Catch by Defender Ship!
        if (sh.alive && !sh.carryingId && Math.abs(deltaX(sh.x, h.x)) < 26 && Math.abs(sh.y - h.y) < 24) {
          h.state = 'carried';
          sh.carryingId = h.id;
          this._addScore(SCORES.HUMANOID_CATCH, h.x, h.y - 16, 'CATCH +500!', '#66ff9e', true);
          if (s.phase === 'playing') this.audio.playHumanoidCatch();
          continue;
        }

        // Check ground impact
        const groundY = this.getTerrainY(h.x) - 8;
        if (h.y >= groundY) {
          const dropHeight = groundY - h.fallStartY;
          if (!s.planetDestroyed && dropHeight < 155) {
            // Safe low-altitude landing!
            h.y = groundY;
            h.vy = 0;
            h.state = 'walking';
            this._addScore(SCORES.HUMANOID_DROP_SAFE, h.x, h.y - 14, 'SAFE +250', '#66ff9e');
            if (s.phase === 'playing') this.audio.playHumanoidSaved();
          } else {
            // Fell from too high!
            h.alive = false;
            this._spawnExplosion(h.x, groundY, '#ff485c', 16, false);
            if (s.phase === 'playing') this.audio.playHumanoidLost();
            this._checkAllHumanoidsLost();
          }
        }
      } else if (h.state === 'carried') {
        if (!sh.alive) {
          h.state = 'falling';
          h.vy = 10;
          h.fallStartY = h.y;
          continue;
        }
        h.x = sh.x;
        h.y = sh.y + 18;
        const groundY = this.getTerrainY(h.x) - 8;
        if (!s.planetDestroyed && h.y >= groundY - 4) {
          // Safely set Humanoid back onto the planet surface!
          h.y = groundY;
          h.vy = 0;
          h.state = 'walking';
          sh.carryingId = null;
          this._addScore(SCORES.HUMANOID_LANDED, h.x, h.y - 18, 'RESCUED +500!', '#ffe229', true);
          if (s.phase === 'playing') this.audio.playHumanoidSaved();
        }
      }
    }
  }

  _checkAllHumanoidsLost() {
    const s = this.state;
    if (s.planetDestroyed || s.phase !== 'playing') return;
    const anyLeft = s.humanoids.some((h) => h.alive);
    if (!anyLeft) {
      this._triggerPlanetExplosion();
    }
  }

  _updateEnemies(dt) {
    const s = this.state;
    const sh = s.ship;
    const spec = s.spec;

    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      if (e.warpTimer > 0) {
        e.warpTimer = Math.max(0, e.warpTimer - dt);
        continue;
      }

      const dxToShip = deltaX(e.x, sh.x);
      const dyToShip = sh.y - e.y;
      const distToShip = Math.hypot(dxToShip, dyToShip);

      if (e.kind === 'lander') {
        if (e.carryingHumanId) {
          // Hauling an abducted Humanoid straight to top of sky to MUTATE!
          const h = s.humanoids.find((hu) => hu.id === e.carryingHumanId && hu.alive);
          if (!h) {
            e.carryingHumanId = null;
          } else {
            e.vx *= 0.92;
            e.vy = -56 - s.wave * 3.5;
            e.x = wrapX(e.x + e.vx * dt);
            e.y += e.vy * dt;
            h.x = e.x;
            h.y = e.y + 19;

            if (e.y <= PLAY_TOP + 16) {
              // REACHED TOP — HUMANOID CONSUMED, LANDER BECOMES A MUTANT!
              h.alive = false;
              e.carryingHumanId = null;
              e.targetHumanId = null;
              e.kind = 'mutant';
              e.points = SCORES.MUTANT;
              this._spawnExplosion(e.x, e.y, '#ff44ec', 24, true);
              this._addScore(0, e.x, e.y + 14, 'MUTANT!', '#ff44ec', true);
              if (s.phase === 'playing') this.audio.playMutate();
              this._checkAllHumanoidsLost();
              continue;
            }
          }
        } else {
          // Seek an un-abducted walking Humanoid or patrol terrain contour
          let targetH = e.targetHumanId
            ? s.humanoids.find((hu) => hu.id === e.targetHumanId && hu.alive && hu.state === 'walking')
            : null;

          const maxSimultaneousAbductors = Math.min(3, 1 + Math.floor(s.wave * 0.5));
          const activeAbductors = s.enemies.filter((o) => o.kind === 'lander' && (o.targetHumanId || o.carryingHumanId)).length;
          if (!targetH && !s.planetDestroyed && activeAbductors < maxSimultaneousAbductors && Math.random() < 0.012) {
            // Pick closest available walking humanoid not targeted by another lander
            let best = null;
            let bestD = 700;
            for (const h of s.humanoids) {
              if (!h.alive || h.state !== 'walking') continue;
              const alreadyTargeted = s.enemies.some((o) => o !== e && (o.targetHumanId === h.id || o.carryingHumanId === h.id));
              if (alreadyTargeted) continue;
              const d = Math.abs(deltaX(e.x, h.x));
              if (d < bestD) { bestD = d; best = h; }
            }
            if (best) {
              e.targetHumanId = best.id;
              targetH = best;
            }
          }

          if (targetH) {
            const dxH = deltaX(e.x, targetH.x);
            if (Math.abs(dxH) > 10) {
              e.vx = Math.sign(dxH) * spec.landerSpeed;
              const hoverY = Math.min(targetH.y - 70, PLAY_BOTTOM - 90);
              e.vy = (hoverY - e.y) * 1.4;
            } else {
              // Descend vertically to abduct!
              e.vx = dxH * 4;
              e.vy = 82;
              if (Math.abs(e.y - (targetH.y - 18)) < 14) {
                targetH.state = 'abducted';
                targetH.abductorId = e.id;
                e.carryingHumanId = targetH.id;
                e.targetHumanId = null;
                if (s.phase === 'playing') this.audio.playAbductionAlert();
              }
            }
          } else {
            // Cruise smoothly along the mountain contour
            const desiredY = Math.max(PLAY_TOP + 34, this.getTerrainY(e.x) - 92 - Math.sin(s.time * 1.8 + e.phase) * 42);
            e.vy = (desiredY - e.y) * 1.8;
            if (Math.abs(e.vx) < 40) e.vx = (Math.random() < 0.5 ? -1 : 1) * spec.landerSpeed;
          }

          e.x = wrapX(e.x + e.vx * dt);
          e.y = Math.max(PLAY_TOP + 16, Math.min(PLAY_BOTTOM - 22, e.y + e.vy * dt));
        }
      } else if (e.kind === 'mutant') {
        // Relentless twitchy vertical-hunting Mutant!
        const dirX = dxToShip >= 0 ? 1 : -1;
        e.vx += (dirX * spec.mutantSpeed - e.vx) * Math.min(1, dt * 3.8);
        const jitter = Math.sin(s.time * 22 + e.phase) * 195;
        const targetY = sh.y + (Math.abs(dxToShip) < 110 ? (e.y < sh.y ? -32 : 32) : 0);
        e.vy = (targetY - e.y) * 3.4 + jitter;
        e.x = wrapX(e.x + e.vx * dt);
        e.y = Math.max(PLAY_TOP + 14, Math.min(PLAY_BOTTOM - 16, e.y + e.vy * dt));
      } else if (e.kind === 'bomber') {
        // Sine-wave geometric Bomber dropping glowing Space Mines!
        e.x = wrapX(e.x + e.vx * dt);
        e.y = Math.max(PLAY_TOP + 26, Math.min(PLAY_BOTTOM - 75, e.y + Math.sin(s.time * 1.9 + e.phase) * 65 * dt));
        e.mineTimer -= dt;
        if (e.mineTimer <= 0 && Math.abs(dxToShip) < this.viewW * 0.72) {
          e.mineTimer = 2.0 + Math.random() * 1.6;
          s.mines.push({ x: e.x, y: e.y, life: 7.5, maxLife: 7.5 });
          if (s.mines.length > 26) s.mines.shift();
        }
      } else if (e.kind === 'pod') {
        e.x = wrapX(e.x + e.vx * dt);
        e.y = Math.max(PLAY_TOP + 30, Math.min(PLAY_BOTTOM - 95, e.y + Math.cos(s.time * 1.2 + e.phase) * 38 * dt));
      } else if (e.kind === 'swarmer') {
        // Corkscrewing high-speed crimson Swarmer!
        const dirX = dxToShip >= 0 ? 1 : -1;
        e.vx += (dirX * 265 - e.vx) * Math.min(1, dt * 2.4);
        e.vy = (sh.y - e.y) * 1.8 + Math.sin(s.time * 14 + e.phase) * 165;
        e.x = wrapX(e.x + e.vx * dt);
        e.y = Math.max(PLAY_TOP + 14, Math.min(PLAY_BOTTOM - 16, e.y + e.vy * dt));
      } else if (e.kind === 'baiter') {
        // Ultra-fast interceptor saucer!
        const dirX = dxToShip >= 0 ? 1 : -1;
        e.vx += (dirX * 480 - e.vx) * Math.min(1, dt * 2.8);
        e.vy += ((sh.y - e.y) * 3.2 - e.vy) * Math.min(1, dt * 4.0);
        e.x = wrapX(e.x + e.vx * dt);
        e.y = Math.max(PLAY_TOP + 16, Math.min(PLAY_BOTTOM - 20, e.y + e.vy * dt));
      }

      // Enemy Firing (Landers, Mutants, Swarmers, Baiters fire when on screen!)
      if (sh.alive && e.kind !== 'pod' && e.kind !== 'bomber' && Math.abs(dxToShip) < this.viewW * 0.52) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = (e.kind === 'mutant' || e.kind === 'baiter' ? spec.fireInterval * 0.58 : spec.fireInterval) + Math.random() * 0.7;
          const ang = Math.atan2(dyToShip, dxToShip);
          const spd = e.kind === 'baiter' ? 350 : e.kind === 'mutant' ? 285 : 230;
          s.enemyShots.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 2.3,
          });
          if (s.phase === 'playing') this.audio.playEnemyShot();
        }
      }

      // Direct collision with Defender ship
      if (sh.alive && sh.invulnTimer <= 0 && distToShip < (e.kind === 'swarmer' ? 16 : 21)) {
        this._destroyEnemy(i, false);
        this._killShip();
        return;
      }
    }
  }

  _updateProjectiles(dt) {
    const s = this.state;
    const sh = s.ship;

    // 1. Player Blazing Horizontal Plasma Beams
    for (let li = s.lasers.length - 1; li >= 0; li--) {
      const l = s.lasers[li];
      l.life -= dt;
      l.x = wrapX(l.x + l.vx * dt);
      l.len = Math.min(l.maxLen, l.len + 780 * dt);
      if (l.life <= 0) {
        s.lasers.splice(li, 1);
        continue;
      }

      // Check beam segment hit against enemies
      let hit = false;
      for (let ei = s.enemies.length - 1; ei >= 0; ei--) {
        const e = s.enemies[ei];
        if (e.warpTimer > 0.25) continue;
        if (Math.abs(e.y - l.y) > (e.kind === 'swarmer' ? 14 : 18)) continue;
        const dx = deltaX(l.x, e.x) * l.dir; // negative along tail behind tip, near 0 at tip
        if (dx <= 18 && dx >= -l.len - 10) {
          this._destroyEnemy(ei, false);
          s.lasers.splice(li, 1);
          hit = true;
          break;
        }
      }
      if (hit) continue;

      // Authentic Williams risk: shooting a falling/abducted Humanoid kills them if you're careless!
      // (We give a forgiving narrow vertical band so rescues feel thrilling yet fair!)
      for (const h of s.humanoids) {
        if (!h.alive || h.state === 'walking' || h.state === 'carried') continue;
        if (Math.abs(h.y - l.y) < 9) {
          const dx = deltaX(l.x, h.x) * l.dir;
          if (dx <= 10 && dx >= -l.len) {
            h.alive = false;
            this._spawnExplosion(h.x, h.y, '#ff485c', 16, false);
            if (s.phase === 'playing') this.audio.playHumanoidLost();
            s.lasers.splice(li, 1);
            this._checkAllHumanoidsLost();
            break;
          }
        }
      }
    }

    // 2. Enemy Plasma Orbs
    for (let si = s.enemyShots.length - 1; si >= 0; si--) {
      const b = s.enemyShots[si];
      b.life -= dt;
      b.x = wrapX(b.x + b.vx * dt);
      b.y += b.vy * dt;
      if (b.life <= 0 || b.y < PLAY_TOP || b.y > PLAY_BOTTOM) {
        s.enemyShots.splice(si, 1);
        continue;
      }
      if (sh.alive && sh.invulnTimer <= 0 && Math.abs(deltaX(b.x, sh.x)) < 15 && Math.abs(b.y - sh.y) < 12) {
        s.enemyShots.splice(si, 1);
        this._killShip();
        return;
      }
    }

    // 3. Bomber Space Mines
    for (let mi = s.mines.length - 1; mi >= 0; mi--) {
      const m = s.mines[mi];
      m.life -= dt;
      if (m.life <= 0) {
        s.mines.splice(mi, 1);
        continue;
      }
      if (sh.alive && sh.invulnTimer <= 0 && Math.abs(deltaX(m.x, sh.x)) < 14 && Math.abs(m.y - sh.y) < 13) {
        s.mines.splice(mi, 1);
        this._killShip();
        return;
      }
    }
  }

  _checkWaveCompletion() {
    const s = this.state;
    if (s.phase !== 'playing') return;
    if (s.landersPending > 0) return;

    // Wave clears when all Landers, Mutants, Bombers, Pods, and Swarmers are eliminated (Baiters clear with the wave!)
    const threatsLeft = s.enemies.some((e) => e.kind !== 'baiter');
    if (!threatsLeft) {
      s.enemies = [];
      s.enemyShots = [];
      s.mines = [];
      const surviving = s.humanoids.filter((h) => h.alive).length;
      const bonus = surviving * SCORES.WAVE_HUMANOID_BONUS;
      s.waveSurvivingHumans = surviving;
      s.waveBonusTotal = bonus;
      this._addScore(bonus);

      s.phase = 'wave_clear';
      s.phaseTimer = 3.0;
      s.bannerText = `ATTACK WAVE ${String(s.wave).padStart(2, '0')} COMPLETED`;
      s.bannerSub = `BONUS × ${surviving} HUMANOIDS = +${bonus}`;
      this.audio.playWaveClear();
      this._emitHud();
    }
  }

  _updateEffects(dt) {
    const s = this.state;
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const pt = s.particles[i];
      pt.life -= dt;
      pt.x = wrapX(pt.x + pt.vx * dt);
      pt.y += pt.vy * dt;
      pt.vx *= 0.965;
      pt.vy *= 0.965;
      if (pt.life <= 0) s.particles.splice(i, 1);
    }
    for (let i = s.shockwaves.length - 1; i >= 0; i--) {
      const sw = s.shockwaves[i];
      sw.life -= dt;
      const t = 1 - sw.life / sw.maxLife;
      sw.r = 4 + (sw.maxR - 4) * (1 - Math.pow(1 - t, 2));
      if (sw.life <= 0) s.shockwaves.splice(i, 1);
    }
    for (let i = s.popups.length - 1; i >= 0; i--) {
      const pop = s.popups[i];
      pop.life -= dt;
      pop.y -= 26 * dt;
      if (pop.life <= 0) s.popups.splice(i, 1);
    }
  }

  _emitHud() {
    const s = this.state;
    const activeAbduction = s.enemies.some((e) => e.kind === 'lander' && e.carryingHumanId);
    this.onHudUpdate({
      phase: s.phase,
      score: s.score,
      highScore: this.highScore,
      lives: s.lives,
      smartBombs: s.smartBombs,
      wave: s.wave,
      worldName: s.spec.world.name,
      abductionAlert: activeAbduction,
      planetDestroyed: s.planetDestroyed,
    });
  }
}
