// Core 1979-Faithful Isometric 3D Asteroids Game Engine
// Inertial starfighter physics, toroidal screen-wrap, 3-stage asteroid splitting,
// classic Large & Small UFO saucers, Hyperspace warp, extra lives, and live AI attract demo.

import {
  AST_HALF_H,
  AST_HALF_W,
  AST_HIGH_SCORE_KEY,
  AST_POINTS,
  AST_RADIUS,
  AST_SIZE,
  AST_STATE,
  AST_W,
  AST_H,
  EXTRA_LIFE_STEP,
  SHIP_SPEC,
  UFO_SPEC,
  UFO_TYPE,
} from './constants.js';

function wrapX(x) {
  if (x < -AST_HALF_W) return x + AST_W;
  if (x > AST_HALF_W) return x - AST_W;
  return x;
}

function wrapY(y) {
  if (y < -AST_HALF_H) return y + AST_H;
  if (y > AST_HALF_H) return y - AST_H;
  return y;
}

function torusDelta(ax, ay, bx, by) {
  let dx = bx - ax;
  let dy = by - ay;
  if (dx > AST_HALF_W) dx -= AST_W;
  else if (dx < -AST_HALF_W) dx += AST_W;
  if (dy > AST_HALF_H) dy -= AST_H;
  else if (dy < -AST_HALF_H) dy += AST_H;
  return { dx, dy, dist: Math.hypot(dx, dy) };
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class AsteroidsEngine {
  constructor() {
    this.listeners = new Map();
    this.nextUid = 1;

    this.state = AST_STATE.ATTRACT;
    this.stateBeforePause = null;
    this.stateTimer = 0;

    this.score = 0;
    this.highScore = this.loadHighScore();
    this.lives = 3;
    this.wave = 1;
    this.nextExtraLife = EXTRA_LIFE_STEP;
    this.endScreenLockTimer = 0;
    this.pendingGameOverTimer = 0;

    // Input state
    this.input = {
      left: false,
      right: false,
      thrust: false,
      fire: false,
      hyperspace: false,
      analogTurn: 0,
    };

    this.ship = this.createShip();
    this.asteroids = [];
    this.bullets = [];
    this.ufoBullets = [];
    this.ufo = null;
    this.ufoSpawnTimer = 11.0;

    // Classic accelerating Asteroids heartbeat pulse state
    this.beatTimer = 0.85;
    this.beatToggle = false;
    this.waveInitialRocks = 4;

    this.startAttractDemo();
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
  }

  emit(event, payload = {}) {
    const fns = this.listeners.get(event);
    if (!fns) return;
    const isDemo = this.state === AST_STATE.ATTRACT;
    const enriched = { ...payload, isDemo };
    for (const fn of fns) fn(enriched);
  }

  isDemoMode() {
    return this.state === AST_STATE.ATTRACT;
  }

  loadHighScore() {
    try {
      const v = parseInt(localStorage.getItem(AST_HIGH_SCORE_KEY) || '0', 10);
      return Number.isFinite(v) && v >= 0 ? v : 0;
    } catch {
      return 0;
    }
  }

  saveHighScore() {
    try {
      localStorage.setItem(AST_HIGH_SCORE_KEY, String(this.highScore));
    } catch {
      // ignore storage restrictions
    }
  }

  createShip() {
    return {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2, // Pointing "north" (-Z on XZ plane)
      alive: true,
      thrusting: false,
      fireCooldown: 0,
      respawnTimer: 0,
      invulnTimer: SHIP_SPEC.INVULN_TIME,
      hyperspaceCooldown: 0,
      hyperspaceFlash: 0,
    };
  }

  startAttractDemo() {
    this.state = AST_STATE.ATTRACT;
    this.score = 0;
    this.lives = 3;
    this.wave = 1;
    this.bullets = [];
    this.ufoBullets = [];
    this.ufo = null;
    this.ufoSpawnTimer = 9.0;
    this.ship = this.createShip();
    this.ship.invulnTimer = 0.5;
    this.spawnWaveAsteroids(5);
    this.emit('boardReset', { wave: this.wave });
  }

  startNewGame() {
    this.state = AST_STATE.WAVE_INTRO;
    this.stateTimer = 1.45;
    this.score = 0;
    this.lives = 3;
    this.wave = 1;
    this.nextExtraLife = EXTRA_LIFE_STEP;
    this.endScreenLockTimer = 0;
    this.pendingGameOverTimer = 0;
    this.bullets = [];
    this.ufoBullets = [];
    this.ufo = null;
    this.ufoSpawnTimer = 13.5;
    this.ship = this.createShip();
    this.spawnWaveAsteroids(4);
    this.beatTimer = 0.9;
    this.beatToggle = false;
    this.emit('gameStart', { wave: this.wave });
    this.emit('boardReset', { wave: this.wave });
  }

  togglePause() {
    if (this.state === AST_STATE.PLAYING || this.state === AST_STATE.WAVE_INTRO) {
      this.stateBeforePause = this.state;
      this.state = AST_STATE.PAUSED;
      this.emit('pauseChanged', { paused: true });
      return true;
    }
    if (this.state === AST_STATE.PAUSED) {
      this.state = this.stateBeforePause || AST_STATE.PLAYING;
      this.stateBeforePause = null;
      this.emit('pauseChanged', { paused: false });
      return false;
    }
    return false;
  }

  addScore(pts, x = null, y = null, label = null, color = '#ffe229') {
    if (this.isDemoMode()) return;
    this.score += pts;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.saveHighScore();
    }
    if (x !== null && y !== null) {
      this.emit('scorePopup', { x, y, text: label || String(pts), color });
    }
    while (this.score >= this.nextExtraLife) {
      this.lives = Math.min(6, this.lives + 1);
      this.nextExtraLife += EXTRA_LIFE_STEP;
      this.emit('extraLife', { x: this.ship.x, y: this.ship.y });
      this.emit('scorePopup', { x: this.ship.x, y: this.ship.y, text: '1UP', color: '#66ff9e' });
    }
  }

  spawnWaveAsteroids(count) {
    this.asteroids = [];
    this.waveInitialRocks = count;
    const speedBoost = 1 + Math.min(0.65, (this.wave - 1) * 0.08);

    for (let i = 0; i < count; i++) {
      // Spawn cleanly away from ship center
      let x = 0;
      let y = 0;
      for (let attempt = 0; attempt < 30; attempt++) {
        const edge = Math.floor(Math.random() * 4);
        if (edge === 0) { x = -AST_HALF_W + 1.5; y = (Math.random() - 0.5) * (AST_H - 2); }
        else if (edge === 1) { x = AST_HALF_W - 1.5; y = (Math.random() - 0.5) * (AST_H - 2); }
        else if (edge === 2) { x = (Math.random() - 0.5) * (AST_W - 2); y = -AST_HALF_H + 1.5; }
        else { x = (Math.random() - 0.5) * (AST_W - 2); y = AST_HALF_H - 1.5; }

        const clearShip = torusDelta(this.ship.x, this.ship.y, x, y).dist > 5.8;
        const clearRocks = this.asteroids.every((a) => torusDelta(a.x, a.y, x, y).dist > 3.6);
        if (clearShip && clearRocks) break;
      }

      const dir = Math.random() * Math.PI * 2;
      const spd = (1.9 + Math.random() * 1.45) * speedBoost;
      this.asteroids.push(this.makeAsteroid(x, y, Math.cos(dir) * spd, Math.sin(dir) * spd, AST_SIZE.LARGE));
    }
  }

  makeAsteroid(x, y, vx, vy, size, splitGrace = 0) {
    return {
      id: this.nextUid++,
      x,
      y,
      vx,
      vy,
      size,
      radius: AST_RADIUS[size],
      variant: Math.floor(Math.random() * 5),
      splitGrace,
      rotX: Math.random() * Math.PI * 2,
      rotY: Math.random() * Math.PI * 2,
      rotZ: Math.random() * Math.PI * 2,
      spinX: (Math.random() - 0.5) * (size === AST_SIZE.SMALL ? 3.2 : 1.7),
      spinY: (Math.random() - 0.5) * (size === AST_SIZE.SMALL ? 3.2 : 1.7),
      spinZ: (Math.random() - 0.5) * 1.4,
    };
  }

  triggerFire() {
    if (this.state !== AST_STATE.PLAYING && this.state !== AST_STATE.ATTRACT) return false;
    if (!this.ship.alive || this.ship.fireCooldown > 0) return false;
    if (this.bullets.length >= SHIP_SPEC.MAX_BULLETS) return false;

    const s = this.ship;
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    const bx = s.x + cos * (SHIP_SPEC.RADIUS + 0.35);
    const by = s.y + sin * (SHIP_SPEC.RADIUS + 0.35);

    this.bullets.push({
      id: this.nextUid++,
      x: bx,
      y: by,
      vx: cos * SHIP_SPEC.BULLET_SPEED + s.vx * 0.28,
      vy: sin * SHIP_SPEC.BULLET_SPEED + s.vy * 0.28,
      angle: s.angle,
      life: SHIP_SPEC.BULLET_LIFE,
    });
    s.fireCooldown = SHIP_SPEC.FIRE_COOLDOWN;
    this.emit('laserFired', { x: bx, y: by });
    return true;
  }

  triggerHyperspace() {
    if (this.state !== AST_STATE.PLAYING) return false;
    const s = this.ship;
    if (!s.alive || s.hyperspaceCooldown > 0) return false;

    const oldX = s.x;
    const oldY = s.y;
    s.x = (Math.random() - 0.5) * (AST_W - 4);
    s.y = (Math.random() - 0.5) * (AST_H - 4);
    s.vx *= 0.25;
    s.vy *= 0.25;
    s.hyperspaceCooldown = SHIP_SPEC.HYPERSPACE_COOLDOWN;
    s.hyperspaceFlash = 0.55;
    this.emit('hyperspace', { oldX, oldY, x: s.x, y: s.y });
    return true;
  }

  spawnUfo() {
    const preferSmall = this.score >= 10000 || this.wave >= 3 || Math.random() < 0.32;
    const type = preferSmall ? UFO_TYPE.SMALL : UFO_TYPE.LARGE;
    const spec = UFO_SPEC[type];
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? -AST_HALF_W + 0.6 : AST_HALF_W - 0.6;
    const y = (Math.random() - 0.5) * (AST_H * 0.72);

    this.ufo = {
      id: this.nextUid++,
      type,
      x,
      y,
      vx: fromLeft ? spec.speed : -spec.speed,
      vy: 0,
      radius: spec.radius,
      fireTimer: spec.fireInterval * 0.85,
      courseTimer: 1.4 + Math.random() * 1.4,
      distanceTraveled: 0,
    };
    this.emit('ufoSpawned', { type, x, y });
  }

  destroyAsteroid(ast, awardedByPlayer = true) {
    const idx = this.asteroids.indexOf(ast);
    if (idx !== -1) this.asteroids.splice(idx, 1);

    if (awardedByPlayer) {
      const pts = AST_POINTS[ast.size] || 20;
      const color = ast.size === AST_SIZE.SMALL ? '#5cffd6' : ast.size === AST_SIZE.MEDIUM ? '#ffe229' : '#e85cff';
      this.addScore(pts, ast.x, ast.y, String(pts), color);
    }

    this.emit('asteroidDestroyed', { x: ast.x, y: ast.y, size: ast.size });

    // Classic split into 2 smaller rocks!
    const nextSize = ast.size === AST_SIZE.LARGE
      ? AST_SIZE.MEDIUM
      : ast.size === AST_SIZE.MEDIUM
      ? AST_SIZE.SMALL
      : null;

    if (nextSize) {
      const baseSpeed = Math.hypot(ast.vx, ast.vy);
      const childSpeed = Math.min(8.2, Math.max(2.6, baseSpeed * 1.38 + (nextSize === AST_SIZE.SMALL ? 1.4 : 0.7)));
      const baseAng = Math.atan2(ast.vy, ast.vx);
      const sep = Math.max(0.45, AST_RADIUS[nextSize] * 0.75);
      for (const side of [-1, 1]) {
        const ang = baseAng + side * (0.55 + Math.random() * 0.55);
        const child = this.makeAsteroid(
          wrapX(ast.x + Math.cos(ang) * sep),
          wrapY(ast.y + Math.sin(ang) * sep),
          Math.cos(ang) * childSpeed,
          Math.sin(ang) * childSpeed,
          nextSize,
          0.65
        );
        this.asteroids.push(child);
      }
    }
  }

  destroyUfo(awardedByPlayer = true) {
    if (!this.ufo) return;
    const u = this.ufo;
    this.ufo = null;
    this.ufoSpawnTimer = Math.max(9.5, 17.5 - this.wave * 0.8);

    if (awardedByPlayer) {
      const pts = UFO_SPEC[u.type].points;
      this.addScore(pts, u.x, u.y, String(pts), '#ff68f0');
    }
    this.emit('ufoDestroyed', { x: u.x, y: u.y, type: u.type });
  }

  killShip() {
    const s = this.ship;
    if (!s.alive) return;
    s.alive = false;
    s.thrusting = false;
    this.emit('shipDestroyed', { x: s.x, y: s.y, vx: s.vx, vy: s.vy, angle: s.angle });

    if (this.isDemoMode()) {
      s.respawnTimer = 1.65;
      return;
    }

    this.lives--;
    if (this.lives <= 0) {
      // Dramatic aftermath pause so the player sees the full explosion before GAME OVER appears
      this.pendingGameOverTimer = SHIP_SPEC.GAME_OVER_DELAY;
    } else {
      s.respawnTimer = SHIP_SPEC.RESPAWN_DELAY;
    }
  }

  isCenterSafe() {
    for (const a of this.asteroids) {
      if (torusDelta(0, 0, a.x, a.y).dist < a.radius + 3.2) return false;
    }
    if (this.ufo && torusDelta(0, 0, this.ufo.x, this.ufo.y).dist < 4.5) return false;
    for (const b of this.ufoBullets) {
      if (torusDelta(0, 0, b.x, b.y).dist < 3.2) return false;
    }
    return true;
  }

  // Intelligent autopilot AI for silent cabinet attract demo!
  stepAttractAI(dt) {
    const s = this.ship;
    this.input.left = false;
    this.input.right = false;
    this.input.thrust = false;
    this.input.fire = false;

    if (!s.alive) return;

    // Find closest threat (UFO or Asteroid)
    let closest = null;
    let closestDist = Infinity;
    let closestDx = 0;
    let closestDy = 0;

    const consider = (x, y, vx, vy, priorityBonus = 0) => {
      const dx = x - s.x;
      const dy = y - s.y;
      const dist = Math.hypot(dx, dy);
      const eff = dist - priorityBonus;
      if (eff < closestDist) {
        closestDist = eff;
        closest = { x, y, vx, vy, dist };
        closestDx = dx;
        closestDy = dy;
      }
    };

    if (this.ufo) consider(this.ufo.x, this.ufo.y, this.ufo.vx, this.ufo.vy, 3.5);
    for (const a of this.asteroids) consider(a.x, a.y, a.vx, a.vy, 0);

    if (!closest) return;

    // Lead the target slightly
    const leadT = Math.min(0.42, closest.dist / SHIP_SPEC.BULLET_SPEED);
    const aimAngle = Math.atan2(closestDy + closest.vy * leadT, closestDx + closest.vx * leadT);
    const diff = normalizeAngle(aimAngle - s.angle);

    if (diff < -0.09) this.input.left = true;
    else if (diff > 0.09) this.input.right = true;

    // Fire whenever roughly lined up
    if (Math.abs(diff) < 0.24 && closest.dist < 14.5) {
      this.input.fire = true;
    }

    // Evade if a rock gets close, or counter-thrust to keep demo speed controlled in zero-G
    const speed = Math.hypot(s.vx, s.vy);
    const velAngle = Math.atan2(s.vy, s.vx);
    const retroDiff = Math.abs(normalizeAngle(velAngle + Math.PI - s.angle));
    if (closest.dist < 4.2 && Math.abs(diff) > 1.0 && speed < 6.5) {
      this.input.thrust = true;
    } else if (speed > 4.6 && retroDiff < 0.7) {
      this.input.thrust = true;
    } else if (speed < 2.2 && closest.dist > 6.5 && Math.abs(diff) < 0.6) {
      this.input.thrust = true;
    }
  }

  update(dt) {
    const cdt = Math.min(dt, 0.05);

    if (this.state === AST_STATE.PAUSED) return;

    if (this.state === AST_STATE.GAME_OVER) {
      if (this.endScreenLockTimer > 0) this.endScreenLockTimer -= cdt;
      this.updateAsteroids(cdt);
      this.updateBullets(cdt);
      return;
    }

    if (this.state === AST_STATE.WAVE_INTRO) {
      this.stateTimer -= cdt;
      this.updateAsteroids(cdt);
      if (this.stateTimer <= 0) {
        this.state = AST_STATE.PLAYING;
      }
      return;
    }

    // === PLAYING or ATTRACT ===
    if (this.isDemoMode()) {
      this.stepAttractAI(cdt);
    }

    if (this.pendingGameOverTimer > 0) {
      this.pendingGameOverTimer -= cdt;
      this.updateAsteroids(cdt);
      this.updateUfo(cdt);
      this.updateBullets(cdt);
      this.handleCollisions();
      if (this.pendingGameOverTimer <= 0) {
        this.pendingGameOverTimer = 0;
        this.state = AST_STATE.GAME_OVER;
        this.endScreenLockTimer = 0.65;
        this.emit('gameOver', { score: this.score, highScore: this.highScore });
      }
      return;
    }

    this.updateShip(cdt);
    this.updateAsteroids(cdt);
    this.updateUfo(cdt);
    this.updateBullets(cdt);
    this.handleCollisions();
    this.updateHeartbeat(cdt);

    // Check Wave Clear
    if (this.asteroids.length === 0 && !this.ufo) {
      if (this.isDemoMode()) {
        this.wave = (this.wave % 6) + 1;
        this.spawnWaveAsteroids(5);
        this.emit('demoEnded', { reason: 'waveClear' });
        this.emit('boardReset', { wave: this.wave });
      } else {
        this.wave++;
        const nextRocks = Math.min(11, 3 + this.wave);
        this.state = AST_STATE.WAVE_INTRO;
        this.stateTimer = 1.65;
        this.bullets = [];
        this.ufoBullets = [];
        this.ship.invulnTimer = Math.max(this.ship.invulnTimer, 1.8);
        this.spawnWaveAsteroids(nextRocks);
        this.emit('waveClear', { wave: this.wave });
        this.emit('boardReset', { wave: this.wave });
      }
    }
  }

  updateHeartbeat(dt) {
    if (this.isDemoMode() || this.state !== AST_STATE.PLAYING || !this.ship.alive) return;
    this.beatTimer -= dt;
    if (this.beatTimer <= 0) {
      const ratio = Math.max(0, Math.min(1, this.asteroids.length / Math.max(1, this.waveInitialRocks * 2.4)));
      // Classic Atari acceleration: ~0.88s calm down to 0.24s frantic heartbeat!
      const nextInterval = 0.24 + ratio * 0.64;
      this.beatTimer = nextInterval;
      this.beatToggle = !this.beatToggle;
      this.emit('heartbeat', { high: this.beatToggle });
    }
  }

  updateShip(dt) {
    const s = this.ship;
    if (s.hyperspaceCooldown > 0) s.hyperspaceCooldown = Math.max(0, s.hyperspaceCooldown - dt);
    if (s.hyperspaceFlash > 0) s.hyperspaceFlash = Math.max(0, s.hyperspaceFlash - dt);

    if (!s.alive) {
      s.respawnTimer -= dt;
      if (s.respawnTimer <= 0 && (this.isCenterSafe() || s.respawnTimer < -2.2)) {
        s.alive = true;
        s.x = 0;
        s.y = 0;
        s.vx = 0;
        s.vy = 0;
        s.angle = -Math.PI / 2;
        s.invulnTimer = SHIP_SPEC.INVULN_TIME;
        s.fireCooldown = 0.2;
        this.emit('shipRespawn', { x: 0, y: 0 });
      }
      return;
    }

    if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
    if (s.fireCooldown > 0) s.fireCooldown = Math.max(0, s.fireCooldown - dt);

    // Rotation
    let turn = 0;
    if (this.input.left) turn -= 1;
    if (this.input.right) turn += 1;
    if (Math.abs(this.input.analogTurn) > 0.12) turn = this.input.analogTurn;
    s.angle = normalizeAngle(s.angle + turn * SHIP_SPEC.TURN_SPEED * dt);

    // Thrust
    s.thrusting = Boolean(this.input.thrust);
    if (s.thrusting) {
      s.vx += Math.cos(s.angle) * SHIP_SPEC.THRUST_ACCEL * dt;
      s.vy += Math.sin(s.angle) * SHIP_SPEC.THRUST_ACCEL * dt;
      const spd = Math.hypot(s.vx, s.vy);
      if (spd > SHIP_SPEC.MAX_SPEED) {
        const k = SHIP_SPEC.MAX_SPEED / spd;
        s.vx *= k;
        s.vy *= k;
      }
    }

    // Pure zero-G Newtonian drift: ship retains exact velocity until counter-thrust!
    s.x = wrapX(s.x + s.vx * dt);
    s.y = wrapY(s.y + s.vy * dt);

    if (this.input.fire) {
      this.triggerFire();
    }
    if (this.input.hyperspace) {
      this.input.hyperspace = false;
      this.triggerHyperspace();
    }
  }

  updateAsteroids(dt) {
    for (const a of this.asteroids) {
      if (a.splitGrace > 0) a.splitGrace = Math.max(0, a.splitGrace - dt);
      a.x = wrapX(a.x + a.vx * dt);
      a.y = wrapY(a.y + a.vy * dt);
      a.rotX += a.spinX * dt;
      a.rotY += a.spinY * dt;
      a.rotZ += a.spinZ * dt;
    }
  }

  updateUfo(dt) {
    if (!this.ufo) {
      if (this.asteroids.length > 0) {
        this.ufoSpawnTimer -= dt;
        if (this.ufoSpawnTimer <= 0) {
          this.spawnUfo();
        }
      }
      return;
    }

    const u = this.ufo;
    const spec = UFO_SPEC[u.type];

    // Occasional classic diagonal zig-zag course change
    u.courseTimer -= dt;
    if (u.courseTimer <= 0) {
      u.courseTimer = 1.1 + Math.random() * 1.4;
      const choice = Math.floor(Math.random() * 3);
      u.vy = choice === 0 ? 0 : choice === 1 ? spec.speed * 0.52 : -spec.speed * 0.52;
    }

    u.x += u.vx * dt;
    u.y = wrapY(u.y + u.vy * dt);
    u.distanceTraveled += Math.abs(u.vx * dt);

    // Leave arena cleanly after traversing across space
    if (u.distanceTraveled > AST_W + 1.5) {
      this.ufo = null;
      this.ufoSpawnTimer = Math.max(9.5, 16.5 - this.wave * 0.7);
      this.emit('ufoExited', {});
      return;
    }

    // UFO plasma firing (direct line-of-sight since shots terminate at sector borders)
    u.fireTimer -= dt;
    if (u.fireTimer <= 0 && this.ship.alive) {
      u.fireTimer = spec.fireInterval;
      const dx = this.ship.x - u.x;
      const dy = this.ship.y - u.y;
      const aim = Math.atan2(dy, dx) + (Math.random() - 0.5) * spec.aimSpread * 2;
      const spd = 15.5;
      this.ufoBullets.push({
        id: this.nextUid++,
        x: u.x + Math.cos(aim) * (u.radius + 0.3),
        y: u.y + Math.sin(aim) * (u.radius + 0.3),
        vx: Math.cos(aim) * spd,
        vy: Math.sin(aim) * spd,
        angle: aim,
        life: 1.5,
      });
      this.emit('ufoFired', { x: u.x, y: u.y });
    }
  }

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || Math.abs(b.x) > AST_HALF_W || Math.abs(b.y) > AST_HALF_H) {
        this.bullets.splice(i, 1);
      }
    }
    for (let i = this.ufoBullets.length - 1; i >= 0; i--) {
      const b = this.ufoBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || Math.abs(b.x) > AST_HALF_W || Math.abs(b.y) > AST_HALF_H) {
        this.ufoBullets.splice(i, 1);
      }
    }
  }

  handleCollisions() {
    // 1. Player bullets vs Asteroids & UFO
    for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
      const b = this.bullets[bi];
      let hit = false;

      if (this.ufo) {
        const d = Math.hypot(b.x - this.ufo.x, b.y - this.ufo.y);
        if (d < this.ufo.radius + 0.28) {
          this.bullets.splice(bi, 1);
          this.destroyUfo(true);
          continue;
        }
      }

      for (let ai = this.asteroids.length - 1; ai >= 0; ai--) {
        const a = this.asteroids[ai];
        if (Math.hypot(b.x - a.x, b.y - a.y) < a.radius + 0.24) {
          this.bullets.splice(bi, 1);
          this.destroyAsteroid(a, true);
          hit = true;
          break;
        }
      }
      if (hit) continue;
    }

    // 2. UFO bullets vs Asteroids & Ship
    for (let bi = this.ufoBullets.length - 1; bi >= 0; bi--) {
      const b = this.ufoBullets[bi];
      if (this.ship.alive && this.ship.invulnTimer <= 0) {
        if (Math.hypot(b.x - this.ship.x, b.y - this.ship.y) < SHIP_SPEC.RADIUS + 0.24) {
          this.ufoBullets.splice(bi, 1);
          this.killShip();
          continue;
        }
      }
      for (let ai = this.asteroids.length - 1; ai >= 0; ai--) {
        const a = this.asteroids[ai];
        if (Math.hypot(b.x - a.x, b.y - a.y) < a.radius + 0.22) {
          this.ufoBullets.splice(bi, 1);
          this.destroyAsteroid(a, false);
          break;
        }
      }
    }

    // 3. Asteroid vs Asteroid collisions:
    //    - High-speed or direct head-on impacts shatter both asteroids
    //    - Slow or grazing collisions bounce elastically with mass-weighted momentum!
    const collidedRocks = new Set();
    const rockCount = this.asteroids.length;
    for (let i = 0; i < rockCount; i++) {
      const a = this.asteroids[i];
      if (a.splitGrace > 0 || collidedRocks.has(a)) continue;
      for (let j = i + 1; j < rockCount; j++) {
        const b = this.asteroids[j];
        if (b.splitGrace > 0 || collidedRocks.has(b)) continue;

        const { dx, dy, dist } = torusDelta(a.x, a.y, b.x, b.y);
        const minDist = (a.radius + b.radius) * 0.88;
        if (dist >= minDist) continue;

        const safeDist = Math.max(dist, 0.0001);
        const nx = dx / safeDist;
        const ny = dy / safeDist;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const closingSpeed = -(rvx * nx + rvy * ny);
        const relSpeed = Math.hypot(rvx, rvy);
        const directness = relSpeed > 0.05 ? closingSpeed / relSpeed : 0;

        // Break up on high closing speed OR a direct head-on impact; otherwise bounce!
        const shouldBreak = closingSpeed >= 4.4 || (closingSpeed >= 3.1 && directness >= 0.78);
        if (shouldBreak) {
          collidedRocks.add(a);
          collidedRocks.add(b);
          break;
        }

        // Elastic 2D mass-weighted bounce (mass ~ radius^2)
        const invMassA = 1 / (a.radius * a.radius);
        const invMassB = 1 / (b.radius * b.radius);
        const invMassSum = invMassA + invMassB;

        if (closingSpeed > 0) {
          const restitution = 0.88;
          const impulse = ((1 + restitution) * closingSpeed) / invMassSum;
          a.vx -= impulse * invMassA * nx;
          a.vy -= impulse * invMassA * ny;
          b.vx += impulse * invMassB * nx;
          b.vy += impulse * invMassB * ny;

          // Subtle spin transfer on glancing impact
          const tang = rvx * -ny + rvy * nx;
          a.spinZ += tang * 0.08;
          b.spinZ -= tang * 0.08;

          const cx = wrapX(a.x + nx * a.radius * 0.9);
          const cy = wrapY(a.y + ny * a.radius * 0.9);
          this.emit('asteroidBounce', { x: cx, y: cy, intensity: Math.min(1, closingSpeed / 4.2) });
        }

        // Separate overlapping rocks cleanly along normal so they never stick
        const overlap = minDist - dist + 0.02;
        a.x = wrapX(a.x - nx * overlap * (invMassA / invMassSum));
        a.y = wrapY(a.y - ny * overlap * (invMassA / invMassSum));
        b.x = wrapX(b.x + nx * overlap * (invMassB / invMassSum));
        b.y = wrapY(b.y + ny * overlap * (invMassB / invMassSum));
      }
    }
    for (const rock of collidedRocks) {
      this.destroyAsteroid(rock, false);
    }

    // 4. UFO vs Asteroids
    if (this.ufo) {
      for (let ai = this.asteroids.length - 1; ai >= 0; ai--) {
        const a = this.asteroids[ai];
        if (torusDelta(this.ufo.x, this.ufo.y, a.x, a.y).dist < this.ufo.radius + a.radius * 0.85) {
          this.destroyAsteroid(a, false);
          this.destroyUfo(false);
          break;
        }
      }
    }

    // 4. Ship vs Asteroids & UFO
    if (this.ship.alive && this.ship.invulnTimer <= 0) {
      if (this.ufo && torusDelta(this.ship.x, this.ship.y, this.ufo.x, this.ufo.y).dist < SHIP_SPEC.RADIUS + this.ufo.radius * 0.85) {
        this.destroyUfo(true);
        this.killShip();
        return;
      }
      for (let ai = this.asteroids.length - 1; ai >= 0; ai--) {
        const a = this.asteroids[ai];
        if (torusDelta(this.ship.x, this.ship.y, a.x, a.y).dist < SHIP_SPEC.RADIUS + a.radius * 0.82) {
          this.destroyAsteroid(a, true);
          this.killShip();
          return;
        }
      }
    }
  }
}
