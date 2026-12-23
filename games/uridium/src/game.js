// Core 1986-Faithful Uridium Gameplay Engine
// Bi-directional high-speed scrolling with 180° Manta flip, 6 progressive Bitmap Brothers chrome Dreadnoughts,
// destructible turrets & reactor cores, 5 classic enemy attack wave formations, LAND NOW runway sequence,
// and thrilling cascading Dreadnought destruction escape run!

import {
  DECK_BOTTOM,
  DECK_LANES,
  DECK_TOP,
  DTILE,
  EXTRA_LIFE_STEP,
  HIGH_SCORE_KEY,
  SHIP,
  TILE,
  VIEW_H,
  getDreadnoughtSpec,
  isWallTile,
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

export class UridiumGame {
  constructor(audio, onHudUpdate) {
    this.audio = audio;
    this.onHudUpdate = onHudUpdate || (() => {});
    this.highScore = this._loadHighScore();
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
    } catch {
      // ignore storage errors
    }
  }

  _createInitialState() {
    return {
      phase: 'title', // 'title' | 'intro' | 'playing' | 'paused' | 'landing' | 'escape' | 'dying' | 'stage_clear' | 'gameover'
      phaseBeforePause: null,
      phaseTimer: 0,
      time: 0,
      score: 0,
      highScore: this.highScore,
      lives: 3,
      nextExtraLife: EXTRA_LIFE_STEP,
      level: 1,
      spec: getDreadnoughtSpec(1),
      dreadLength: 124 * TILE,
      grid: [], // [lane 0..7][col 0..cols-1]
      runway: { x0: 3 * TILE, x1: 11 * TILE, y0: DECK_TOP + 3 * TILE, y1: DECK_TOP + 5 * TILE },

      ship: {
        x: 7 * TILE,
        y: DECK_TOP + 4 * TILE,
        vx: 220,
        vy: 0,
        facing: 1,     // +1 right, -1 left
        bank: 0,       // -1..+1
        flipTimer: 0,  // > 0 during Immelmann backloop + axial roll
        flipDuration: 0.44,
        loopAltitude: 0, // 0..1 vertical height off the Dreadnought deck during backloop
        fireCooldown: 0,
        invulnTimer: 0,
        alive: true,
        scale: 1,
      },

      camX: 0,
      camLead: 140,
      viewW: 960,

      // Mission progress
      kills: 0,
      targetKills: 18,
      landReady: false,
      landAlerted: false,
      waveCount: 0,
      waveTimer: 2.2,
      activeWaves: new Map(), // waveId -> { remaining, total, points }

      // Entities
      groundTargets: [], // turrets, reactor cores, radar dishes
      enemies: [],       // attack wave fighters & mines
      bullets: [],       // player twin plasma shots
      enemyBullets: [],  // turret & enemy bolts
      particles: [],
      shockwaves: [],
      popups: [],

      // Escape chain-destruction wall
      detonateX: 0,
      escapeBonus: 0,

      // Camera shake
      shakeTime: 0,
      shakeMax: 0.25,
      shakeIntensity: 0,
      bannerText: '',
      bannerSub: '',
    };
  }

  _buildDreadnought(spec) {
    const s = this.state;
    const cols = spec.cols;
    const rand = mulberry32(spec.level * 9137 + 1986);
    const grid = [];

    for (let r = 0; r < DECK_LANES; r++) {
      grid.push(new Array(cols).fill(DTILE.DECK_FLAT));
    }

    // 1. Decorate base deck with recessed grates & horizontal chrome conduit pipes
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < DECK_LANES; r++) {
        if ((r === 1 || r === 6) && c > 12 && c < cols - 10 && c % 3 !== 0) {
          grid[r][c] = DTILE.DECK_PIPE;
        } else if ((r === 2 || r === 5) && c > 14 && c < cols - 12 && (c % 5 === 0 || c % 5 === 1)) {
          grid[r][c] = DTILE.DECK_GRATE;
        }
      }
    }

    // 2. Stern Landing Runway (cols 3..10, lanes 3..4)
    for (let c = 3; c <= 10; c++) {
      grid[3][c] = DTILE.DECK_RUNWAY;
      grid[4][c] = DTILE.DECK_RUNWAY;
    }
    s.runway = {
      x0: 3 * TILE,
      x1: 11 * TILE,
      y0: DECK_TOP + 3 * TILE,
      y1: DECK_TOP + 5 * TILE,
    };

    // 3. Sculpted Bitmap Brothers raised chrome bulkheads with guaranteed smooth navigable channels!
    // Track a safe corridor center that drifts smoothly across the hull so there is ALWAYS a thrilling playable line!
    let corridorCenter = 3.5;
    let c = 15;
    while (c < cols - 12) {
      // Shift safe corridor smoothly every cluster
      corridorCenter = Math.max(1.5, Math.min(DECK_LANES - 2.5, corridorCenter + (rand() - 0.5) * 2.6));
      const pattern = Math.floor(rand() * 5);
      const segLen = 2 + Math.floor(rand() * 4);
      const wallType = rand() < 0.25 ? DTILE.WALL_TOWER : rand() < 0.5 ? DTILE.WALL_SPINE : DTILE.WALL_BLOCK;

      if (rand() < spec.wallDensity + 0.32) {
        if (pattern === 0) {
          // Top & bottom flanking armor walls leaving a generous center trench
          for (let k = 0; k < segLen && c + k < cols - 12; k++) {
            grid[0][c + k] = wallType;
            grid[7][c + k] = wallType;
            if (spec.level >= 3 && rand() < 0.45) {
              if (corridorCenter > 3.5) grid[1][c + k] = DTILE.WALL_BLOCK;
              else grid[6][c + k] = DTILE.WALL_BLOCK;
            }
          }
        } else if (pattern === 1) {
          // Central armored spine island (fly above OR below it!)
          const midR = corridorCenter > 3.5 ? 2 : 5;
          for (let k = 0; k < segLen && c + k < cols - 12; k++) {
            grid[midR][c + k] = k === 0 || k === segLen - 1 ? DTILE.WALL_TOWER : DTILE.WALL_SPINE;
          }
        } else if (pattern === 2) {
          // Staggered armored bastion towers (weave around them!)
          const r1 = corridorCenter > 3.5 ? 1 : 6;
          grid[r1][c] = DTILE.WALL_TOWER;
          if (c + 1 < cols - 12) grid[r1][c + 1] = DTILE.WALL_BLOCK;
        } else if (pattern === 3 && spec.level >= 2) {
          // Twin staggered bulkheads with guaranteed 3-lane open channel
          const topWall = Math.max(0, Math.floor(corridorCenter - 2.4));
          const botWall = Math.min(DECK_LANES - 1, Math.ceil(corridorCenter + 2.4));
          for (let k = 0; k < Math.min(3, segLen) && c + k < cols - 12; k++) {
            if (topWall >= 0 && Math.abs(topWall - corridorCenter) >= 2.0) grid[topWall][c + k] = DTILE.WALL_BLOCK;
            if (botWall < DECK_LANES && Math.abs(botWall - corridorCenter) >= 2.0) grid[botWall][c + k] = DTILE.WALL_BLOCK;
          }
        } else {
          // Short armored pier on upper or lower rim
          const rimR = rand() < 0.5 ? 0 : 7;
          const innerR = rimR === 0 ? 1 : 6;
          for (let k = 0; k < 2 && c + k < cols - 12; k++) {
            grid[rimR][c + k] = DTILE.WALL_BLOCK;
            if (Math.abs(innerR - corridorCenter) >= 1.8) grid[innerR][c + k] = DTILE.WALL_TOWER;
          }
        }
      }

      c += segLen + 2 + Math.floor(rand() * 3);
    }

    s.grid = grid;
    s.dreadLength = cols * TILE;

    // 4. Populate Destructible Ground Targets (Laser Turrets, Reactor Power Cores & Radar Dishes)
    s.groundTargets = [];
    for (let col = 14; col < cols - 10; col += 3) {
      for (let row = 0; row < DECK_LANES; row++) {
        if (isWallTile(grid[row][col]) || grid[row][col] === DTILE.DECK_RUNWAY) continue;
        const roll = rand();
        if (roll < 0.085 + spec.level * 0.008) {
          const kind = rand() < 0.45 ? 'turret' : rand() < 0.78 ? 'core' : 'radar';
          s.groundTargets.push({
            id: this.nextUid++,
            kind,
            x: (col + 0.5) * TILE,
            y: DECK_TOP + (row + 0.5) * TILE,
            alive: true,
            hp: kind === 'core' && spec.level >= 4 ? 2 : 1,
            aimAngle: Math.PI,
            fireTimer: 1.0 + rand() * spec.turretFireRate,
            hitFlash: 0,
            phase: rand() * Math.PI * 2,
          });
          break; // At most one ground target per 3-col slice so deck looks clean & readable
        }
      }
    }

    // 5. Place floating patrol Mines on Level 2+
    s.enemies = [];
    for (let i = 0; i < spec.mineCount; i++) {
      const mx = (18 + rand() * (cols - 32)) * TILE;
      const my = DECK_TOP + (1 + rand() * (DECK_LANES - 2)) * TILE;
      s.enemies.push({
        id: this.nextUid++,
        kind: 'mine',
        waveId: null,
        x: mx,
        y: my,
        baseY: my,
        vx: (rand() < 0.5 ? -1 : 1) * (45 + rand() * 35),
        vy: 0,
        radius: 15,
        hp: 1,
        points: 350,
        phase: rand() * Math.PI * 2,
        fireTimer: 99,
      });
    }
  }

  _setupAttractDemo() {
    const s = this.state;
    s.phase = 'title';
    s.level = 1;
    s.spec = getDreadnoughtSpec(1);
    this._buildDreadnought(s.spec);
    this._resetShipAtRunway(true);
    s.ship.invulnTimer = 0;
    s.waveTimer = 1.2;
    this._emitHud();
  }

  startNewGame(startLevel = 1) {
    this.audio.unlock();
    const s = this._createInitialState();
    this.state = s;
    s.level = Math.max(1, startLevel);
    this._beginDreadnought(s.level);
  }

  _beginDreadnought(levelNum) {
    const s = this.state;
    s.level = levelNum;
    s.spec = getDreadnoughtSpec(levelNum);
    s.kills = 0;
    s.targetKills = s.spec.targetKills;
    s.landReady = false;
    s.landAlerted = false;
    s.waveCount = 0;
    s.waveTimer = 2.0;
    s.activeWaves.clear();
    s.bullets = [];
    s.enemyBullets = [];
    s.particles = [];
    s.shockwaves = [];
    s.popups = [];

    this._buildDreadnought(s.spec);
    this._resetShipAtRunway(false);

    s.phase = 'intro';
    s.phaseTimer = 1.75;
    s.bannerText = `DREADNOUGHT ${String(levelNum).padStart(2, '0')}`;
    s.bannerSub = `${s.spec.name} · ${s.spec.element}`;
    this.audio.playLevelStart();
    this._emitHud();
  }

  _resetShipAtRunway(silent = false) {
    const s = this.state;
    s.ship.x = 7 * TILE;
    s.ship.y = DECK_TOP + 4 * TILE;
    s.ship.vx = 230;
    s.ship.vy = 0;
    s.ship.facing = 1;
    s.ship.bank = 0;
    s.ship.flipTimer = 0;
    s.ship.flipDuration = 0.44;
    s.ship.loopAltitude = 0;
    s.ship.fireCooldown = 0;
    s.ship.invulnTimer = silent ? 0 : SHIP.INVULN_TIME;
    s.ship.alive = true;
    s.ship.scale = 1;
    s.camLead = 150;
    s.camX = s.ship.x + s.camLead - s.viewW * 0.5;
  }

  _findSafeRespawnPosition() {
    const s = this.state;
    const cols = s.spec.cols;
    // Respawn near current X (clamped safely onto the dreadnought) in a guaranteed wall-free lane!
    const col = Math.max(5, Math.min(cols - 12, Math.floor(s.ship.x / TILE)));
    for (let offset = 0; offset < 12; offset++) {
      const testCol = Math.max(4, Math.min(cols - 10, col - offset));
      for (const lane of [3, 4, 2, 5, 1, 6]) {
        const clear =
          !isWallTile(s.grid[lane][testCol]) &&
          !isWallTile(s.grid[lane][Math.min(cols - 1, testCol + 1)]) &&
          !isWallTile(s.grid[lane][Math.max(0, testCol - 1)]);
        if (clear) {
          return { x: (testCol + 0.5) * TILE, y: DECK_TOP + (lane + 0.5) * TILE };
        }
      }
    }
    return { x: 7 * TILE, y: DECK_TOP + 4 * TILE };
  }

  togglePause() {
    const s = this.state;
    if (s.phase === 'playing' || s.phase === 'intro' || s.phase === 'landing' || s.phase === 'escape') {
      s.phaseBeforePause = s.phase;
      s.phase = 'paused';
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

  setViewportWidth(viewW) {
    this.state.viewW = Math.max(480, viewW);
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
        x,
        y,
        text: label || String(pts),
        color,
        big,
        life: big ? 1.15 : 0.78,
        maxLife: big ? 1.15 : 0.78,
      });
    }
    while (s.score >= s.nextExtraLife) {
      s.lives = Math.min(6, s.lives + 1);
      s.nextExtraLife += EXTRA_LIFE_STEP;
      this.audio.playExtraLife();
      s.popups.push({
        x: s.ship.x,
        y: s.ship.y - 24,
        text: '1UP',
        color: '#66ff9e',
        big: true,
        life: 1.25,
        maxLife: 1.25,
      });
    }
  }

  _registerKill(amount = 1) {
    const s = this.state;
    if (s.phase !== 'playing') return;
    s.kills += amount;
    if (!s.landReady && s.kills >= s.targetKills) {
      s.landReady = true;
      if (!s.landAlerted) {
        s.landAlerted = true;
        this.audio.playLandNow();
        s.popups.push({
          x: s.ship.x,
          y: s.ship.y - 36,
          text: 'LAND NOW!',
          color: '#66ff9e',
          big: true,
          life: 1.5,
          maxLife: 1.5,
        });
      }
    }
  }

  _triggerShake(intensity, duration = 0.24) {
    const s = this.state;
    if (intensity >= s.shakeIntensity || s.shakeTime <= 0) {
      s.shakeIntensity = intensity;
      s.shakeTime = duration;
      s.shakeMax = duration;
    }
  }

  _spawnExplosion(x, y, color, count = 18, scale = 1.0) {
    const s = this.state;
    s.shockwaves.push({ x, y, color, r: 4, maxR: 34 * scale, life: 0.34, maxLife: 0.34 });
    const palette = ['#ffffff', color, '#ffe229', '#ff7a29', '#9ab4d6'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (55 + Math.random() * 240) * Math.sqrt(scale);
      s.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: (2.5 + Math.random() * 4.5) * Math.sqrt(scale),
        color: palette[i % palette.length],
        life: 0.32 + Math.random() * 0.45,
        maxLife: 0.78,
        chrome: i % 3 === 0,
      });
    }
  }

  _spawnAttackWave() {
    const s = this.state;
    const spec = s.spec;
    const waveId = this.nextUid++;
    const count = spec.waveSize;
    const heading = s.ship.facing;
    const spawnX = s.camX + (heading > 0 ? s.viewW + 46 : -46);

    const patterns = spec.level === 1
      ? ['sine', 'diamond', 'v_swoop']
      : ['sine', 'diamond', 'v_swoop', 'pincer', 'hunter'];
    const pattern = patterns[s.waveCount % patterns.length];
    const kind = pattern === 'diamond' ? 'saucer' : pattern === 'hunter' ? 'spinner' : 'dart';
    const baseY = DECK_TOP + 68 + Math.random() * (DECK_BOTTOM - DECK_TOP - 136);
    const speed = spec.enemySpeed * (pattern === 'hunter' ? 1.15 : 1.0);

    s.activeWaves.set(waveId, {
      remaining: count,
      total: count,
      points: 1000 + Math.min(4000, (spec.level - 1) * 500),
    });

    for (let i = 0; i < count; i++) {
      let ox = i * 44 * heading;
      let oy = 0;
      if (pattern === 'v_swoop') {
        const side = i % 2 === 0 ? -1 : 1;
        const rank = Math.ceil(i / 2);
        ox = rank * 38 * heading;
        oy = side * rank * 30;
      } else if (pattern === 'diamond') {
        const ring = [[0, 0], [34, -28], [34, 28], [68, 0], [102, -26], [102, 26], [136, 0]];
        const pt = ring[i % ring.length];
        ox = pt[0] * heading;
        oy = pt[1];
      } else if (pattern === 'pincer') {
        ox = Math.floor(i / 2) * 44 * heading;
        oy = i % 2 === 0 ? -105 : 105;
      }

      const ey = Math.max(DECK_TOP + 22, Math.min(DECK_BOTTOM - 22, baseY + oy));
      s.enemies.push({
        id: this.nextUid++,
        kind,
        pattern,
        waveId,
        x: spawnX + ox,
        y: ey,
        baseY: ey,
        vx: -heading * speed,
        vy: 0,
        dir: -heading,
        radius: 15,
        hp: 1,
        points: kind === 'spinner' ? 300 : kind === 'saucer' ? 200 : 150,
        phase: i * 0.65,
        age: 0,
        fireTimer: 0.9 + Math.random() * Math.max(0.9, spec.turretFireRate * 0.9),
      });
    }

    s.waveCount++;
    if (s.phase === 'playing') {
      this.audio.playWaveAlert();
    }
  }

  _firePlayerLaser() {
    const s = this.state;
    const ship = s.ship;
    if (!ship.alive || ship.fireCooldown > 0) return;

    const dir = ship.facing;
    const muzzleX = ship.x + dir * 22;
    const vx = dir * SHIP.BULLET_SPEED + ship.vx * 0.22;

    // Classic Uridium twin plasma bolts firing straight from the forward-swept Manta horns!
    s.bullets.push(
      { id: this.nextUid++, x: muzzleX, y: ship.y - 13, vx, vy: 0, life: 0.72 },
      { id: this.nextUid++, x: muzzleX, y: ship.y + 13, vx, vy: 0, life: 0.72 }
    );
    ship.fireCooldown = SHIP.FIRE_INTERVAL;
    if (s.phase === 'playing') {
      this.audio.playLaser();
    }
  }

  _killShip() {
    const s = this.state;
    const ship = s.ship;
    if (!ship.alive) return;

    ship.alive = false;
    this._spawnExplosion(ship.x, ship.y, '#4ef6ff', 42, 1.85);
    this._spawnExplosion(ship.x, ship.y, '#ff5c38', 24, 1.35);
    this._triggerShake(13, 0.45);
    this.audio.playShipExplosion();

    if (s.phase === 'title') {
      s.phaseTimer = 1.1;
      return;
    }

    s.lives--;
    s.phase = 'dying';
    s.phaseTimer = s.lives <= 0 ? 2.1 : SHIP.RESPAWN_DELAY;
    this._emitHud();
  }

  _stepAttractAI(dt) {
    const s = this.state;
    const ship = s.ship;
    if (!ship.alive) return;

    this.keys.left = false;
    this.keys.right = false;
    this.keys.up = false;
    this.keys.down = false;
    this.keys.fire = false;

    // Cruise back and forth across the Dreadnought using authentic backloops!
    if (!this._attractDir) this._attractDir = 1;
    if (ship.x > s.dreadLength - 22 * TILE) this._attractDir = -1;
    else if (ship.x < 16 * TILE) this._attractDir = 1;

    if (this._attractDir > 0) this.keys.right = true;
    else this.keys.left = true;

    // Look ahead for raised chrome walls and steer smoothly into a clear lane!
    const lookCol = Math.max(0, Math.min(s.spec.cols - 1, Math.floor((ship.x + ship.facing * 125) / TILE)));
    const curLane = Math.max(0, Math.min(DECK_LANES - 1, Math.floor((ship.y - DECK_TOP) / TILE)));
    if (isWallTile(s.grid[curLane][lookCol])) {
      let bestLane = curLane;
      let bestDist = 99;
      for (let r = 0; r < DECK_LANES; r++) {
        if (!isWallTile(s.grid[r][lookCol])) {
          const d = Math.abs(r - curLane);
          if (d < bestDist) { bestDist = d; bestLane = r; }
        }
      }
      const targetY = DECK_TOP + (bestLane + 0.5) * TILE;
      if (targetY < ship.y - 6) this.keys.up = true;
      else if (targetY > ship.y + 6) this.keys.down = true;
    } else {
      // Gently line up with ahead targets/enemies to blast them!
      const ahead = s.enemies.find((e) => (e.x - ship.x) * ship.facing > 30 && (e.x - ship.x) * ship.facing < 360);
      if (ahead) {
        if (ahead.y < ship.y - 10) this.keys.up = true;
        else if (ahead.y > ship.y + 10) this.keys.down = true;
        if (Math.abs(ahead.y - ship.y) < 34) this.keys.fire = true;
      } else if (Math.sin(s.time * 5) > 0.3) {
        this.keys.fire = true;
      }
    }
  }

  update(dt) {
    const s = this.state;
    const cdt = Math.min(dt, 0.05);

    if (s.phase === 'paused') {
      this.audio.setEnginePitch(0, false);
      return;
    }

    s.time += cdt;

    if (s.shakeTime > 0) {
      s.shakeTime = Math.max(0, s.shakeTime - cdt);
    }

    this._updateParticlesAndPopups(cdt);

    if (s.phase === 'gameover') {
      this.audio.setEnginePitch(0, false);
      return;
    }

    if (s.phase === 'intro') {
      s.phaseTimer -= cdt;
      // Smooth fly-in along stern runway
      s.ship.x += 170 * cdt;
      this._updateCamera(cdt);
      this.audio.setEnginePitch(0.35, true);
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
      this._updateEnemies(cdt);
      this._updateBullets(cdt);
      this.audio.setEnginePitch(0, false);
      if (s.phaseTimer <= 0) {
        if (s.lives <= 0) {
          s.phase = 'gameover';
          this.audio.playGameOver();
        } else {
          const pos = this._findSafeRespawnPosition();
          s.ship.x = pos.x;
          s.ship.y = pos.y;
          s.ship.vx = s.ship.facing * 200;
          s.ship.vy = 0;
          s.ship.alive = true;
          s.ship.invulnTimer = SHIP.INVULN_TIME;
          s.enemyBullets = [];
          s.phase = 'playing';
        }
        this._emitHud();
      }
      return;
    }

    if (s.phase === 'landing') {
      // Smooth cinematic descent onto the stern runway -> reactor overload -> launch escape!
      s.phaseTimer -= cdt;
      const targetX = (s.runway.x0 + s.runway.x1) * 0.5;
      const targetY = (s.runway.y0 + s.runway.y1) * 0.5;
      s.ship.x += (targetX - s.ship.x) * Math.min(1, cdt * 5.5);
      s.ship.y += (targetY - s.ship.y) * Math.min(1, cdt * 7.0);
      s.ship.bank *= Math.exp(-8 * cdt);
      s.ship.scale = Math.max(0.76, 1 - (1 - s.phaseTimer / 1.45) * 0.24);
      this._updateCamera(cdt);
      this.audio.setEnginePitch(0.2, true);

      if (s.phaseTimer <= 0) {
        // REACTOR OVERLOAD -> BLAST OFF INTO HIGH-SPEED ESCAPE RUN!
        s.phase = 'escape';
        s.ship.facing = 1;
        s.ship.vx = SHIP.MAX_SPEED * 1.18;
        s.ship.scale = 1;
        s.ship.invulnTimer = 99;
        s.detonateX = -80;
        s.enemies = [];
        s.enemyBullets = [];
        s.escapeBonus = 2500 + s.level * 1000;
        s.bannerText = 'CORE OVERLOAD!';
        s.bannerSub = 'ESCAPE TO BOW!';
        this.audio.playCoreOverload();
        this._emitHud();
      }
      return;
    }

    if (s.phase === 'escape') {
      // Iconic Uridium Escape Run: Manta blasts right while the entire Dreadnought chain-explodes behind!
      s.ship.vx = Math.min(SHIP.MAX_SPEED * 1.32, s.ship.vx + 220 * cdt);
      s.ship.x += s.ship.vx * cdt;

      // Allow player to steer up/down triumphantly while escaping
      let vy = 0;
      if (this.keys.up || this.joy.y < -0.25) vy = -SHIP.VERT_SPEED;
      else if (this.keys.down || this.joy.y > 0.25) vy = SHIP.VERT_SPEED;
      s.ship.y = Math.max(DECK_TOP + 22, Math.min(DECK_BOTTOM - 22, s.ship.y + vy * cdt));
      s.ship.bank += ((vy / SHIP.VERT_SPEED) - s.ship.bank) * Math.min(1, cdt * 10);

      // Rolling chain-detonation wave consuming the entire Dreadnought behind the Manta!
      s.detonateX += Math.max(SHIP.MAX_SPEED * 1.15, s.ship.vx * 0.96) * cdt;
      if (s.detonateX < s.dreadLength + 120 && Math.random() < 0.82) {
        const bx = Math.min(s.dreadLength, s.detonateX - Math.random() * 180);
        const by = DECK_TOP + Math.random() * (DECK_BOTTOM - DECK_TOP);
        this._spawnExplosion(bx, by, Math.random() < 0.5 ? '#ff7a29' : s.spec.palette.accent, 14, 1.35);
        this._triggerShake(6.5, 0.16);
        if (Math.random() < 0.28) this.audio.playExplosion(true);
      }

      this._updateCamera(cdt);
      this.audio.setEnginePitch(0.95, true);

      if (s.ship.x > s.dreadLength + 240) {
        this._addScore(s.escapeBonus, s.ship.x - 160, s.ship.y, `+${s.escapeBonus}`, '#66ff9e', true);
        s.phase = 'stage_clear';
        s.phaseTimer = 2.1;
        s.bannerText = `${s.spec.name} DESTROYED`;
        s.bannerSub = `+${s.escapeBonus} BONUS`;
        this.audio.playDreadnoughtDestroyed();
        this._emitHud();
      }
      return;
    }

    if (s.phase === 'stage_clear') {
      s.phaseTimer -= cdt;
      this.audio.setEnginePitch(0, false);
      if (s.phaseTimer <= 0) {
        this._beginDreadnought(s.level + 1);
      }
      return;
    }

    // === PLAYING OR LIVE ATTRACT DEMO ===
    if (s.phase === 'title') {
      if (!s.ship.alive) {
        s.phaseTimer -= cdt;
        if (s.phaseTimer <= 0) {
          this._resetShipAtRunway(true);
        }
      } else {
        this._stepAttractAI(cdt);
      }
    }

    this._updateShip(cdt);
    this._updateCamera(cdt);
    this._updateGroundTargets(cdt);
    this._updateEnemies(cdt);
    this._updateBullets(cdt);
    this._checkCollisions();

    // Attack Wave Spawner
    if (s.ship.alive) {
      s.waveTimer -= cdt;
      const activeFighters = s.enemies.filter((e) => e.kind !== 'mine').length;
      if (s.waveTimer <= 0 && activeFighters < 10) {
        this._spawnAttackWave();
        s.waveTimer = s.spec.waveInterval;
      }
    }

    if (s.phase === 'playing') {
      const spdNorm = Math.min(1, Math.abs(s.ship.vx) / SHIP.MAX_SPEED);
      this.audio.setEnginePitch(spdNorm, s.ship.alive);
      this._emitHud();
    } else {
      this.audio.setEnginePitch(0, false);
    }
  }

  _triggerBackloop(newFacing) {
    const s = this.state;
    const ship = s.ship;
    ship.facing = newFacing;
    ship.flipDuration = 0.44;
    ship.flipTimer = ship.flipDuration;
    ship.loopAltitude = 0.05;
    // Crisp sonic loop burst ring at pull-up entry
    s.shockwaves.push({
      x: ship.x,
      y: ship.y,
      color: '#78faff',
      r: 5,
      maxR: 32,
      life: 0.26,
      maxLife: 0.26,
    });
    if (s.phase === 'playing') this.audio.playFlip();
  }

  _updateShip(dt) {
    const s = this.state;
    const ship = s.ship;
    if (!ship.alive) return;

    if (ship.invulnTimer > 0) ship.invulnTimer = Math.max(0, ship.invulnTimer - dt);
    if (ship.fireCooldown > 0) ship.fireCooldown = Math.max(0, ship.fireCooldown - dt);
    if (ship.flipTimer > 0) {
      ship.flipTimer = Math.max(0, ship.flipTimer - dt);
      const flipT = 1 - ship.flipTimer / Math.max(0.01, ship.flipDuration || 0.44);
      ship.loopAltitude = Math.sin(flipT * Math.PI);

      // Luminous curling wingtip vapor contrails during the Immelmann backloop!
      if (Math.random() < 0.72) {
        const liftY = -ship.loopAltitude * 16;
        for (const wingSide of [-1, 1]) {
          s.particles.push({
            x: ship.x - ship.facing * 8 + (Math.random() - 0.5) * 4,
            y: ship.y + liftY + wingSide * (14 * (1 - Math.abs(flipT - 0.75) * 0.6)),
            vx: -ship.vx * 0.12 + (Math.random() - 0.5) * 24,
            vy: (Math.random() - 0.5) * 18,
            size: 2.6 + ship.loopAltitude * 1.8,
            color: flipT < 0.54 ? '#78faff' : '#eef6ff',
            life: 0.24,
            maxLife: 0.24,
          });
        }
      }
    } else {
      ship.loopAltitude = 0;
    }

    // Horizontal Acceleration & Iconic Uridium Immelmann Backloop + Axial Roll!
    let inputX = 0;
    if (this.keys.left) inputX -= 1;
    if (this.keys.right) inputX += 1;
    if (Math.abs(this.joy.x) > 0.18) inputX = this.joy.x;

    if (inputX !== 0) {
      ship.vx += inputX * SHIP.ACCEL * dt;
      // Trigger classic Manta backloop when velocity crosses into opposite heading!
      if (inputX > 0.2 && ship.facing === -1 && ship.vx > -45 && ship.flipTimer <= 0.08) {
        this._triggerBackloop(1);
      } else if (inputX < -0.2 && ship.facing === 1 && ship.vx < 45 && ship.flipTimer <= 0.08) {
        this._triggerBackloop(-1);
      }
    } else {
      // Smooth cruise momentum along current heading (classic Uridium forward glide!)
      const targetCruise = ship.facing * SHIP.MIN_CRUISE;
      ship.vx += (targetCruise - ship.vx) * Math.min(1, dt * 1.8);
    }

    ship.vx = Math.max(-SHIP.MAX_SPEED, Math.min(SHIP.MAX_SPEED, ship.vx));

    // Vertical climb/dive + banking roll
    let inputY = 0;
    if (this.keys.up) inputY -= 1;
    if (this.keys.down) inputY += 1;
    if (Math.abs(this.joy.y) > 0.18) inputY = this.joy.y;

    ship.vy = inputY * SHIP.VERT_SPEED;
    ship.bank += (inputY - ship.bank) * Math.min(1, dt * 12);

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // Soft wrap / turnback bounds at far ends of the Dreadnought space envelope
    const minX = -120;
    const maxX = s.dreadLength + 120;
    if (ship.x < minX) {
      ship.x = minX;
      ship.vx = Math.abs(ship.vx) * 0.4 + 120;
      this._triggerBackloop(1);
    } else if (ship.x > maxX) {
      ship.x = maxX;
      ship.vx = -Math.abs(ship.vx) * 0.4 - 120;
      this._triggerBackloop(-1);
    }

    // Vertical flight corridor (can skim slightly out into deep space margins above/below hull!)
    ship.y = Math.max(DECK_TOP - 28, Math.min(DECK_BOTTOM + 28, ship.y));

    if (this.keys.fire) {
      this._firePlayerLaser();
    }

    // Check LAND NOW stern runway touchdown!
    if (s.phase === 'playing' && s.landReady) {
      const rw = s.runway;
      if (ship.x >= rw.x0 && ship.x <= rw.x1 && ship.y >= rw.y0 - 10 && ship.y <= rw.y1 + 10) {
        s.phase = 'landing';
        s.phaseTimer = 1.45;
        s.bannerText = 'LANDING LOCK';
        s.bannerSub = 'ARMING CORE OVERLOAD';
        this.audio.playLandingLock();
        this._emitHud();
      }
    }
  }

  _updateCamera(dt) {
    const s = this.state;
    const desiredLead = s.ship.facing * Math.min(200, s.viewW * 0.21);
    s.camLead += (desiredLead - s.camLead) * Math.min(1, dt * 4.4);
    const targetCamX = s.ship.x + s.camLead - s.viewW * 0.5;
    s.camX += (targetCamX - s.camX) * Math.min(1, dt * 9.5);
  }

  _updateGroundTargets(dt) {
    const s = this.state;
    const ship = s.ship;
    for (const gt of s.groundTargets) {
      if (!gt.alive) continue;
      if (gt.hitFlash > 0) gt.hitFlash = Math.max(0, gt.hitFlash - dt * 5);

      if (gt.kind === 'turret') {
        const dx = ship.x - gt.x;
        const dy = ship.y - gt.y;
        const dist = Math.hypot(dx, dy);
        gt.aimAngle = Math.atan2(dy, dx);

        if (s.phase === 'playing' && ship.alive && dist < 410 && dist > 95) {
          gt.fireTimer -= dt;
          if (gt.fireTimer <= 0) {
            gt.fireTimer = s.spec.turretFireRate * (0.85 + Math.random() * 0.35);
            const spd = 250 + s.level * 18;
            s.enemyBullets.push({
              id: this.nextUid++,
              x: gt.x + Math.cos(gt.aimAngle) * 16,
              y: gt.y + Math.sin(gt.aimAngle) * 16,
              vx: Math.cos(gt.aimAngle) * spd,
              vy: Math.sin(gt.aimAngle) * spd,
              life: 2.0,
            });
            this.audio.playEnemyShot();
          }
        }
      }
    }
  }

  _updateEnemies(dt) {
    const s = this.state;
    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];

      if (e.kind === 'mine') {
        e.x += e.vx * dt;
        e.y = e.baseY + Math.sin(s.time * 2.4 + e.phase) * 26;
        if (e.x < 14 * TILE) e.vx = Math.abs(e.vx);
        if (e.x > s.dreadLength - 12 * TILE) e.vx = -Math.abs(e.vx);
        continue;
      }

      e.age += dt;
      if (e.pattern === 'sine') {
        e.x += e.vx * dt;
        e.y = e.baseY + Math.sin(e.age * 3.8 + e.phase) * 58;
      } else if (e.pattern === 'v_swoop') {
        e.x += e.vx * dt;
        e.y += Math.sin(e.age * 2.5 + e.phase) * 90 * dt;
      } else if (e.pattern === 'pincer') {
        e.x += e.vx * dt;
        const dy = s.ship.y - e.y;
        e.y += Math.sign(dy) * Math.min(Math.abs(dy), 85 * dt);
      } else if (e.pattern === 'hunter') {
        e.x += e.vx * dt;
        const dy = s.ship.y - e.y;
        e.y += Math.sign(dy) * Math.min(Math.abs(dy), 125 * dt);
      } else {
        e.x += e.vx * dt;
        e.y = e.baseY + Math.sin(e.age * 2.2 + e.phase) * 32;
      }
      e.y = Math.max(DECK_TOP - 16, Math.min(DECK_BOTTOM + 16, e.y));

      // Occasional enemy fighter shot
      if (s.phase === 'playing' && s.ship.alive) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && Math.abs(e.x - s.ship.x) < 420 && Math.abs(e.x - s.ship.x) > 100) {
          e.fireTimer = Math.max(1.2, s.spec.turretFireRate * 1.15);
          const ang = Math.atan2(s.ship.y - e.y, s.ship.x - e.x);
          const spd = 285 + s.level * 16;
          s.enemyBullets.push({
            id: this.nextUid++,
            x: e.x,
            y: e.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 1.8,
          });
          this.audio.playEnemyShot();
        }
      }

      // Remove enemy once well past the viewport
      if (Math.abs(e.x - s.ship.x) > s.viewW * 1.15) {
        s.enemies.splice(i, 1);
      }
    }
  }

  _updateBullets(dt) {
    const s = this.state;
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const b = s.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) {
        s.bullets.splice(i, 1);
        continue;
      }
      // Player shots stop cleanly against raised chrome armor walls with sparks!
      if (this._pointHitsWall(b.x, b.y)) {
        s.particles.push({
          x: b.x,
          y: b.y,
          vx: -b.vx * 0.14 + (Math.random() - 0.5) * 90,
          vy: (Math.random() - 0.5) * 110,
          size: 3,
          color: '#ffffff',
          life: 0.16,
          maxLife: 0.16,
        });
        s.bullets.splice(i, 1);
      }
    }

    for (let i = s.enemyBullets.length - 1; i >= 0; i--) {
      const b = s.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.y < 0 || b.y > VIEW_H) {
        s.enemyBullets.splice(i, 1);
      }
    }
  }

  _pointHitsWall(x, y) {
    const s = this.state;
    if (x < 0 || x >= s.dreadLength || y < DECK_TOP || y >= DECK_BOTTOM) return false;
    const col = Math.floor(x / TILE);
    const lane = Math.floor((y - DECK_TOP) / TILE);
    if (lane < 0 || lane >= DECK_LANES || col < 0 || col >= s.spec.cols) return false;
    return isWallTile(s.grid[lane][col]);
  }

  _checkCollisions() {
    const s = this.state;
    const ship = s.ship;

    // 1. Player bullets vs Enemy Fighters & Mines
    for (let bi = s.bullets.length - 1; bi >= 0; bi--) {
      const b = s.bullets[bi];
      let hit = false;

      for (let ei = s.enemies.length - 1; ei >= 0; ei--) {
        const e = s.enemies[ei];
        if (Math.hypot(b.x - e.x, b.y - e.y) < e.radius + 9) {
          s.bullets.splice(bi, 1);
          e.hp--;
          if (e.hp <= 0) {
            s.enemies.splice(ei, 1);
            this._spawnExplosion(e.x, e.y, s.spec.palette.accent, 14, 0.9);
            this._addScore(e.points, e.x, e.y, String(e.points), '#ffe229');
            this._registerKill(1);
            if (s.phase === 'playing') this.audio.playExplosion(false);

            // Check full attack wave clear bonus!
            if (e.waveId && s.activeWaves.has(e.waveId)) {
              const w = s.activeWaves.get(e.waveId);
              w.remaining--;
              if (w.remaining <= 0) {
                s.activeWaves.delete(e.waveId);
                this._addScore(w.points, e.x, e.y - 22, `WAVE +${w.points}`, '#66ff9e', true);
                this._registerKill(2);
                if (s.phase === 'playing') this.audio.playWaveClear();
              }
            }
          }
          hit = true;
          break;
        }
      }
      if (hit) continue;

      // 2. Player bullets vs Destructible Ground Targets (Turrets, Reactor Cores, Radar Dishes)
      for (const gt of s.groundTargets) {
        if (!gt.alive) continue;
        if (Math.hypot(b.x - gt.x, b.y - gt.y) < 20) {
          s.bullets.splice(bi, 1);
          gt.hp--;
          gt.hitFlash = 1;
          if (gt.hp <= 0) {
            gt.alive = false;
            const pts = gt.kind === 'core' ? 400 : gt.kind === 'radar' ? 300 : 250;
            this._spawnExplosion(gt.x, gt.y, gt.kind === 'core' ? s.spec.palette.core : '#ff7a29', 22, 1.2);
            this._triggerShake(5.5, 0.16);
            this._addScore(pts, gt.x, gt.y, String(pts), '#4ef6ff');
            this._registerKill(1);
            if (s.phase === 'playing') this.audio.playExplosion(true);
          } else if (s.phase === 'playing') {
            this.audio.playMetallicHit();
          }
          break;
        }
      }
    }

    if (!ship.alive || ship.invulnTimer > 0) return;

    // 3. Manta vs Raised Chrome Bulkheads (clears low obstacles cleanly at the high apex of a backloop!)
    const hx = SHIP.HIT_RX;
    const hy = SHIP.HIT_RY;
    if (
      ship.loopAltitude < 0.52 &&
      (this._pointHitsWall(ship.x + hx, ship.y - hy) ||
        this._pointHitsWall(ship.x + hx, ship.y + hy) ||
        this._pointHitsWall(ship.x - hx, ship.y - hy) ||
        this._pointHitsWall(ship.x - hx, ship.y + hy))
    ) {
      this._killShip();
      return;
    }

    // 4. Manta vs Enemy Fighters & Mines
    for (let ei = s.enemies.length - 1; ei >= 0; ei--) {
      const e = s.enemies[ei];
      if (Math.hypot(ship.x - e.x, ship.y - e.y) < e.radius + 11) {
        s.enemies.splice(ei, 1);
        this._spawnExplosion(e.x, e.y, '#ff7a29', 14, 0.9);
        this._killShip();
        return;
      }
    }

    // 5. Manta vs Enemy Bullets
    for (let bi = s.enemyBullets.length - 1; bi >= 0; bi--) {
      const b = s.enemyBullets[bi];
      if (Math.hypot(ship.x - b.x, ship.y - b.y) < 13) {
        s.enemyBullets.splice(bi, 1);
        this._killShip();
        return;
      }
    }
  }

  _updateParticlesAndPopups(dt) {
    const s = this.state;
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const p = s.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        s.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
    }

    for (let i = s.shockwaves.length - 1; i >= 0; i--) {
      const sw = s.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        s.shockwaves.splice(i, 1);
        continue;
      }
      const t = 1 - sw.life / sw.maxLife;
      sw.r = 4 + (sw.maxR - 4) * (1 - Math.pow(1 - t, 2));
    }

    for (let i = s.popups.length - 1; i >= 0; i--) {
      const pop = s.popups[i];
      pop.life -= dt;
      pop.y -= 32 * dt;
      if (pop.life <= 0) s.popups.splice(i, 1);
    }
  }

  _emitHud() {
    const s = this.state;
    this.onHudUpdate({
      phase: s.phase,
      score: s.score,
      highScore: this.highScore,
      lives: s.lives,
      level: s.level,
      dreadName: s.spec.name,
      element: s.spec.element,
      kills: s.kills,
      targetKills: s.targetKills,
      landReady: s.landReady,
      shipX: s.ship.x,
      dreadLength: s.dreadLength,
    });
  }
}
