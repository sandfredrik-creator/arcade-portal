// Core 1986-Faithful Isometric Arkanoid Game Engine
// Sub-stepped swept physics, authentic 7-capsule power-up scheduler,
// classic top-hatch enemies, Break warp gate, score extra-lives, and attract mode.

import {
  PLAYFIELD_W,
  PLAYFIELD_H,
  BRICK_W,
  BRICK_H,
  BRICK_Z,
  TOP_WALL_OFFSET,
  VAUS_Y,
  VAUS_BASE_W,
  VAUS_EXPAND_W,
  VAUS_H,
  BALL_RADIUS,
  BALL_BASE_SPEED,
  BALL_MIN_SPEED,
  BALL_MAX_SPEED,
  BALL_ACCEL_DELAY,
  BALL_ACCEL_PER_SEC,
  CAPSULE_W,
  CAPSULE_H,
  CAPSULE_FALL_SPEED,
  LASER_SPEED,
  MAX_LASER_PAIRS,
  EXTRA_LIFE_FIRST,
  EXTRA_LIFE_EVERY,
  BRICK_TYPES,
  CAPSULES,
} from './constants.js';
import { getRoundData } from './levels.js';

export class ArkanoidGame {
  constructor(audio, onHudUpdate) {
    this.audio = audio;
    this.onHudUpdate = onHudUpdate || (() => {});

    this.highScore = this._loadHighScore();
    this.time = 0;

    // Keyboard state
    this.keys = { left: false, right: false };
    this.pointerTargetX = null; // Direct target X when using mouse/touch
    this.autoFireHeld = false;

    this.state = this._createInitialState();
    this._setupAttractBoard();
  }

  _loadHighScore() {
    try {
      const v = parseInt(localStorage.getItem('iso_arkanoid_hiscore') || '50000', 10);
      return Number.isFinite(v) && v >= 50000 ? v : 50000;
    } catch {
      return 50000;
    }
  }

  _saveHighScore() {
    try {
      localStorage.setItem('iso_arkanoid_hiscore', String(this.highScore));
    } catch {
      // ignore
    }
  }

  _createInitialState() {
    return {
      phase: 'title', // 'title' | 'round_intro' | 'spawning' | 'playing' | 'paused' | 'dying' | 'round_clear' | 'warping' | 'gameover'
      time: 0,
      score: 0,
      highScore: this.highScore,
      lives: 3,
      nextExtraLife: EXTRA_LIFE_FIRST,
      round: 1,
      roundName: 'THE MOTHERSHIP',
      themeIndex: 0,
      enemyKind: 'harmonies',
      bricks: [],
      breakableTotal: 0,
      breakableRemaining: 0,
      vausAlive: true,
      vaus: {
        x: PLAYFIELD_W * 0.5,
        prevX: PLAYFIELD_W * 0.5,
        vx: 0,
        width: VAUS_BASE_W,
        targetWidth: VAUS_BASE_W,
        mode: 'N', // 'N' | 'E' | 'L' | 'C'
        recoil: 0,
        spawnTimer: 0,
        laserCooldown: 0,
        entering: false,
        enterTimer: 0,
        enterDuration: 0,
        enterStartX: 0,
        exiting: false,
        exitTimer: 0,
        exitDuration: 0,
        exitStartX: 0,
      },
      balls: [],
      capsules: [],
      lasers: [],
      enemies: [],
      particles: [],
      popups: [],
      hatchOpen: [0, 0],
      hatchTimer: [0, 0],
      rightHatchOpen: 0,
      enemySpawnCooldown: 9.0,
      breakGateOpen: false,
      roundElapsed: 0,
      roundBaseSpeed: BALL_BASE_SPEED,
      // Authentic capsule drop rhythm state
      bricksSinceDrop: 0,
      nextDropInterval: 4, // First capsule arrives briskly around 4th-5th brick
      lastCapsuleType: null,
      playerDropUsedThisRound: false,
      breakDropUsedThisRound: false,
      comboCount: 0,
      phaseTimer: 0,
      shakeTime: 0,
      shakeMax: 0.2,
      shakeIntensity: 0,
      lastPowerupLabel: '',
    };
  }

  // Render an attractive live Round 1 board behind the title overlay
  _setupAttractBoard() {
    const s = this.state;
    s.phase = 'title';
    this._loadRoundBricks(1, false);
    s.vausAlive = true;
    s.vaus.x = PLAYFIELD_W * 0.5;
    s.vaus.prevX = PLAYFIELD_W * 0.5;
    s.vaus.vx = 0;
    s.vaus.width = VAUS_BASE_W;
    s.vaus.targetWidth = VAUS_BASE_W;
    s.vaus.mode = 'N';
    s.vaus.entering = false;
    s.vaus.exiting = false;
    s.rightHatchOpen = 0;
    s.balls = [
      {
        x: PLAYFIELD_W * 0.5,
        y: VAUS_Y - VAUS_H * 0.5 - BALL_RADIUS - 0.05,
        prevX: PLAYFIELD_W * 0.5,
        prevY: VAUS_Y - VAUS_H * 0.5 - BALL_RADIUS - 0.05,
        vx: 0,
        vy: 0,
        speed: BALL_BASE_SPEED,
        inPlayTime: 0,
        stuck: true,
        stuckOffset: 0.22,
        stuckTimer: 0,
        aimAngle: -Math.PI * 0.38,
        trail: [],
        trailAcc: 0,
        stalemateHits: 0,
      },
    ];
    this._emitHud();
  }

  startNewGame(startRound = 1) {
    this.audio.unlock();
    const s = this._createInitialState();
    this.state = s;
    s.round = Math.max(1, startRound);
    this._beginRound(s.round);
  }

  togglePause() {
    const s = this.state;
    if (s.phase === 'playing') {
      s.phase = 'paused';
      this._emitHud();
      return true;
    }
    if (s.phase === 'paused') {
      s.phase = 'playing';
      this._emitHud();
      return false;
    }
    return false;
  }

  _beginRound(roundNum) {
    const s = this.state;
    s.round = roundNum;
    s.phase = 'round_intro';
    s.phaseTimer = 1.65;
    s.roundElapsed = 0;
    s.capsules = [];
    s.lasers = [];
    s.enemies = [];
    s.breakGateOpen = false;
    s.hatchOpen = [0, 0];
    s.hatchTimer = [0, 0];
    s.enemySpawnCooldown = Math.max(6.5, 11.5 - roundNum * 0.35);
    s.bricksSinceDrop = 0;
    s.nextDropInterval = 4 + Math.floor(Math.random() * 3); // 4..6 on round start
    s.playerDropUsedThisRound = false;
    s.breakDropUsedThisRound = false;
    s.comboCount = 0;

    this._loadRoundBricks(roundNum, true);
    this._startVausHatchEntry(true, 1.05);
    this.audio.play('round_start', { gain: 0.72 });
    this._emitHud();
  }

  _loadRoundBricks(roundNum, animateDrop) {
    const s = this.state;
    const data = getRoundData(roundNum);
    s.roundName = data.name;
    s.themeIndex = data.themeIndex;
    s.enemyKind = data.enemyType;
    s.bricks = [];
    s.breakableTotal = 0;

    for (let r = 0; r < data.rows.length; r++) {
      const rowStr = data.rows[r];
      for (let c = 0; c < Math.min(11, rowStr.length); c++) {
        const ch = rowStr[c];
        if (!ch || ch === '.' || !BRICK_TYPES[ch]) continue;
        const def = BRICK_TYPES[ch];
        const hp = def.indestructible ? 999 : def.silver ? data.silverHits : 1;
        if (!def.indestructible) s.breakableTotal++;
        s.bricks.push({
          row: r,
          col: c,
          x: c * BRICK_W,
          y: TOP_WALL_OFFSET + r * BRICK_H,
          type: ch,
          hp,
          maxHp: hp,
          alive: true,
          hitFlash: 0,
          sheenTimer: 0,
          dropZ: animateDrop ? 1.8 + (r * 0.14 + c * 0.04) : 0,
        });
      }
    }
    s.breakableRemaining = s.breakableTotal;
  }

  _resetVausAndBall(keepPowerups = false) {
    const s = this.state;
    s.vausAlive = true;
    s.vaus.x = PLAYFIELD_W * 0.5;
    s.vaus.prevX = PLAYFIELD_W * 0.5;
    s.vaus.vx = 0;
    s.vaus.recoil = 0;
    s.vaus.spawnTimer = 0.65;
    s.vaus.laserCooldown = 0;
    s.vaus.exiting = false;

    if (!keepPowerups) {
      s.vaus.mode = 'N';
      s.vaus.width = VAUS_BASE_W;
      s.vaus.targetWidth = VAUS_BASE_W;
      s.breakGateOpen = false;
      s.lastPowerupLabel = '';
    } else if (s.vaus.mode === 'E') {
      s.vaus.targetWidth = VAUS_EXPAND_W;
      s.vaus.width = VAUS_EXPAND_W;
    }

    const baseSpeed = Math.min(
      BALL_MAX_SPEED - 2.5,
      BALL_BASE_SPEED + (s.round - 1) * 0.42
    );
    s.roundBaseSpeed = baseSpeed;

    s.balls = [
      {
        x: s.vaus.x + 0.25,
        y: VAUS_Y - VAUS_H * 0.5 - BALL_RADIUS - 0.03,
        prevX: s.vaus.x + 0.25,
        prevY: VAUS_Y - VAUS_H * 0.5 - BALL_RADIUS - 0.03,
        vx: 0,
        vy: 0,
        speed: baseSpeed,
        inPlayTime: 0,
        stuck: true,
        stuckOffset: 0.25,
        stuckTimer: 0,
        aimAngle: -Math.PI * 0.37,
        trail: [],
        trailAcc: 0,
        stalemateHits: 0,
      },
    ];
    s.comboCount = 0;
  }

  _startVausHatchEntry(keepPowerups = false, duration = 0.95) {
    const s = this.state;
    this._resetVausAndBall(keepPowerups);
    const startX = PLAYFIELD_W + s.vaus.width * 0.5 + 0.55;
    s.vaus.spawnTimer = 0;
    s.vaus.x = startX;
    s.vaus.prevX = startX;
    s.vaus.vx = 0;
    s.vaus.entering = true;
    s.vaus.enterTimer = 0;
    s.vaus.enterDuration = duration;
    s.vaus.enterStartX = startX;
    s.rightHatchOpen = 0;
    this.pointerTargetX = null;

    for (const b of s.balls) {
      b.x = startX + (b.stuckOffset || 0);
      b.prevX = b.x;
    }
  }

  _updateVausHatchEntry(dt) {
    const s = this.state;
    const v = s.vaus;
    v.enterTimer += dt;

    const openDelay = 0.18;
    const moveDur = Math.max(0.25, v.enterDuration - openDelay);
    const u = Math.max(0, Math.min(1, (v.enterTimer - openDelay) / moveDur));
    const ease = 1 - Math.pow(1 - u, 3);
    const targetX = PLAYFIELD_W * 0.5;
    const nextX = v.enterStartX + (targetX - v.enterStartX) * ease;
    v.vx = (nextX - v.x) / Math.max(0.001, dt);
    v.x = nextX;

    // Keep right bulkhead hatch open until the Vaus fully clears the wall
    const hatchTarget = (v.x + v.width * 0.5 > PLAYFIELD_W - 0.18) ? 1 : 0;
    if (s.rightHatchOpen < hatchTarget) {
      s.rightHatchOpen = Math.min(hatchTarget, s.rightHatchOpen + dt * 6.5);
    } else if (s.rightHatchOpen > hatchTarget) {
      s.rightHatchOpen = Math.max(hatchTarget, s.rightHatchOpen - dt * 4.2);
    }

    // Subtle cyan docking sparks as Vaus crosses the right-side hatch threshold
    if (v.x + v.width * 0.5 > PLAYFIELD_W - 0.15 && v.x - v.width * 0.5 < PLAYFIELD_W && Math.random() < dt * 24) {
      this._spawnSparks(PLAYFIELD_W - 0.04, VAUS_Y, 0.25, '#8ef6ff', 1);
    }

    if (u >= 1) {
      v.x = targetX;
      v.vx = 0;
      v.entering = false;
    }
  }

  // Trigger launch (if ball is stuck) or fire lasers (if Laser mode)
  triggerAction() {
    this.audio.unlock();
    const s = this.state;
    if (s.phase === 'title' || s.phase === 'gameover') {
      this.startNewGame(1);
      return;
    }
    if (s.phase !== 'playing') return;

    // 1. Release any stuck balls first
    let released = false;
    for (const ball of s.balls) {
      if (ball.stuck) {
        this._launchBall(ball);
        released = true;
      }
    }
    if (released) {
      this.audio.play('paddle', { rate: 1.15 });
      return;
    }

    // 2. Fire twin lasers if in Laser mode
    if (s.vaus.mode === 'L') {
      this._tryFireLaser();
    }
  }

  _launchBall(ball) {
    ball.stuck = false;
    ball.stuckTimer = 0;
    if (ball.trail) ball.trail.length = 0;
    ball.trailAcc = 0;
    const ang = ball.aimAngle;
    ball.vx = Math.cos(ang) * ball.speed;
    ball.vy = Math.sin(ang) * ball.speed;
  }

  _tryFireLaser() {
    const s = this.state;
    if (s.vaus.laserCooldown > 0) return;
    if (s.lasers.length >= MAX_LASER_PAIRS * 2) return;

    const offset = s.vaus.width * 0.5 * 0.58;
    const yStart = VAUS_Y - VAUS_H * 0.5 - 0.22;
    s.lasers.push(
      { x: s.vaus.x - offset, y: yStart },
      { x: s.vaus.x + offset, y: yStart }
    );
    s.vaus.laserCooldown = 0.22;
    s.vaus.recoil = Math.max(s.vaus.recoil, 0.35);
    this.audio.play('laser', { gain: 0.55, rate: 0.98 + Math.random() * 0.06 });
  }

  setPointerTarget(worldX) {
    if (this.state.vaus.entering) return;
    this.pointerTargetX = worldX;
  }

  movePaddleByDelta(worldDx) {
    const s = this.state;
    if (s.vaus.entering) return;
    if (s.phase !== 'playing' && s.phase !== 'round_intro') return;
    const base = this.pointerTargetX !== null ? this.pointerTargetX : s.vaus.x;
    const half = s.vaus.width * 0.5;
    const maxX = s.breakGateOpen ? PLAYFIELD_W + half * 0.45 : PLAYFIELD_W - half;
    this.pointerTargetX = Math.max(half, Math.min(maxX, base + worldDx));
  }

  _clampVaus() {
    const s = this.state;
    const half = s.vaus.width * 0.5;
    const minX = half;
    // Allow driving into right wall if Break warp gate is open!
    const maxX = s.breakGateOpen ? PLAYFIELD_W + half * 0.45 : PLAYFIELD_W - half;
    if (s.vaus.x < minX) s.vaus.x = minX;
    if (s.vaus.x > maxX) s.vaus.x = maxX;
  }

  update(dt) {
    const clampedDt = Math.min(0.05, Math.max(0.0005, dt));
    const s = this.state;
    s.time += clampedDt;
    this.time = s.time;

    // Snapshot previous positions for buttery-smooth render interpolation
    s.vaus.prevX = s.vaus.x;
    for (const b of s.balls) {
      b.prevX = b.x;
      b.prevY = b.y;
    }

    // Decay camera shake
    if (s.shakeTime > 0) {
      s.shakeTime = Math.max(0, s.shakeTime - clampedDt);
    }

    // Update particles & floating popups in all non-paused phases
    if (s.phase !== 'paused') {
      this._updateParticles(clampedDt);
      this._updatePopups(clampedDt);
      this._updateBrickEffects(clampedDt);
    }

    if (s.phase === 'title') {
      // Gentle attract animation on the Vaus
      s.vaus.x = PLAYFIELD_W * 0.5 + Math.sin(s.time * 1.1) * 2.2;
      if (s.balls[0]) {
        s.balls[0].x = s.vaus.x + 0.22;
        s.balls[0].aimAngle = -Math.PI * 0.5 + Math.sin(s.time * 2.1) * 0.45;
      }
      return;
    }

    if (s.phase === 'paused' || s.phase === 'gameover') return;

    if (s.phase === 'round_intro') {
      if (s.vaus.entering) {
        this._updateVausHatchEntry(clampedDt);
      } else {
        this._updateVausControl(clampedDt);
        if (s.rightHatchOpen > 0) {
          s.rightHatchOpen = Math.max(0, s.rightHatchOpen - clampedDt * 4.2);
        }
      }
      this._syncStuckBalls(clampedDt, false);
      s.phaseTimer -= clampedDt;
      if (s.phaseTimer <= 0 && !s.vaus.entering) {
        s.phase = 'playing';
        this._emitHud();
      }
      return;
    }

    if (s.phase === 'spawning') {
      this._updateVausHatchEntry(clampedDt);
      this._syncStuckBalls(clampedDt, false);
      this._updateEnemies(clampedDt);
      if (!s.vaus.entering) {
        s.phase = 'playing';
        this._emitHud();
      }
      return;
    }

    if (s.phase === 'dying') {
      s.phaseTimer -= clampedDt;
      if (s.phaseTimer <= 0) {
        s.lives--;
        if (s.lives <= 0) {
          s.phase = 'gameover';
          this.audio.play('game_over', { gain: 0.8 });
          this._emitHud();
        } else {
          s.capsules = [];
          s.lasers = [];
          this._startVausHatchEntry(false, 0.95);
          s.phase = 'spawning';
          this._emitHud();
        }
      }
      return;
    }

    if (s.phase === 'round_clear' || s.phase === 'warping') {
      if (s.phase === 'round_clear') {
        const v = s.vaus;
        if (v.exiting) {
          v.exitTimer += clampedDt;
          const openDelay = 0.28;
          const exitEndX = PLAYFIELD_W + v.width * 0.5 + 0.65;
          const u = Math.max(0, Math.min(1, (v.exitTimer - openDelay) / Math.max(0.25, v.exitDuration)));
          const ease = u * u * (3 - 2 * u);
          const nextX = v.exitStartX + (exitEndX - v.exitStartX) * ease;
          v.vx = (nextX - v.x) / Math.max(0.001, clampedDt);
          v.x = nextX;

          const hatchTarget = (v.x - v.width * 0.5 > PLAYFIELD_W + 0.12) ? 0 : 1;
          if (s.rightHatchOpen < hatchTarget) {
            s.rightHatchOpen = Math.min(hatchTarget, s.rightHatchOpen + clampedDt * 6.5);
          } else if (s.rightHatchOpen > hatchTarget) {
            s.rightHatchOpen = Math.max(hatchTarget, s.rightHatchOpen - clampedDt * 4.2);
          }

          if (v.x + v.width * 0.5 > PLAYFIELD_W - 0.15 && v.x - v.width * 0.5 < PLAYFIELD_W && Math.random() < clampedDt * 24) {
            this._spawnSparks(PLAYFIELD_W - 0.04, VAUS_Y, 0.25, '#8ef6ff', 1);
          }

          if (u >= 1) {
            v.vx = 0;
          }
        }
      } else if (s.phase === 'warping') {
        s.vaus.x += 5.5 * clampedDt;
      }
      s.phaseTimer -= clampedDt;
      if (s.phaseTimer <= 0) {
        this._beginRound(s.round + 1);
      }
      return;
    }

    // === PLAYING PHASE ===
    s.roundElapsed += clampedDt;
    if (s.rightHatchOpen > 0) {
      s.rightHatchOpen = Math.max(0, s.rightHatchOpen - clampedDt * 4.2);
    }
    this._updateVausControl(clampedDt);

    // Check Break warp gate entry!
    if (s.breakGateOpen && s.vaus.x + s.vaus.width * 0.5 >= PLAYFIELD_W + 0.18) {
      this._triggerWarpBreak();
      return;
    }

    // Auto-fire if player holds fire button/space in Laser mode
    if (this.autoFireHeld && s.vaus.mode === 'L') {
      this._tryFireLaser();
    }

    this._syncStuckBalls(clampedDt, true);
    this._updateBalls(clampedDt);
    this._updateLasers(clampedDt);
    this._updateCapsules(clampedDt);
    this._updateEnemies(clampedDt);

    // Check round clear!
    if (s.breakableRemaining <= 0 && s.phase === 'playing') {
      s.phase = 'round_clear';
      s.balls = [];
      s.capsules = [];
      s.lasers = [];
      s.enemies = [];
      const exitEndX = PLAYFIELD_W + s.vaus.width * 0.5 + 0.65;
      const dist = Math.max(1.5, exitEndX - s.vaus.x);
      s.vaus.exiting = true;
      s.vaus.exitTimer = 0;
      s.vaus.exitStartX = s.vaus.x;
      s.vaus.exitDuration = Math.max(1.45, Math.min(2.45, dist / 3.8));
      s.phaseTimer = 0.28 + s.vaus.exitDuration + 0.45;
      this.audio.play('round_clear', { gain: 0.8 });
      this._emitHud();
    }
  }

  _updateVausControl(dt) {
    const s = this.state;
    const v = s.vaus;

    // Smoothly animate Expand / normal width transition
    const wDiff = v.targetWidth - v.width;
    if (Math.abs(wDiff) > 0.005) {
      v.width += wDiff * Math.min(1, dt * 11);
    } else {
      v.width = v.targetWidth;
    }

    if (v.recoil > 0) v.recoil = Math.max(0, v.recoil - dt * 5.2);
    if (v.spawnTimer > 0) v.spawnTimer = Math.max(0, v.spawnTimer - dt);
    if (v.laserCooldown > 0) v.laserCooldown = Math.max(0, v.laserCooldown - dt);

    // Keyboard movement uses ultra-smooth high-speed arcade acceleration (zero jerky stepping)
    const keyDir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (keyDir !== 0) {
      this.pointerTargetX = null;
      const maxSpeed = 16.8;
      const targetVx = keyDir * maxSpeed;
      const blend = 1 - Math.exp(-34 * dt);
      v.vx = (v.vx || 0) + (targetVx - (v.vx || 0)) * blend;
      v.x += v.vx * dt;
    } else if (this.pointerTargetX !== null) {
      // Silky 1:1 exponential pointer smoothing (crisp like an optical arcade spinner)
      v.vx = 0;
      const follow = 1 - Math.exp(-54 * dt);
      v.x += (this.pointerTargetX - v.x) * follow;
    } else if (Math.abs(v.vx || 0) > 0.05) {
      // Crisp micro-glide deceleration on key release
      v.vx *= Math.exp(-30 * dt);
      v.x += v.vx * dt;
    } else {
      v.vx = 0;
    }

    this._clampVaus();
  }

  _syncStuckBalls(dt, allowAutoLaunch) {
    const s = this.state;
    for (const ball of s.balls) {
      if (!ball.stuck) continue;
      const maxOff = Math.max(0.15, s.vaus.width * 0.5 - BALL_RADIUS - 0.08);
      ball.stuckOffset = Math.max(-maxOff, Math.min(maxOff, ball.stuckOffset));
      ball.x = s.vaus.x + ball.stuckOffset;
      ball.y = VAUS_Y - VAUS_H * 0.5 - BALL_RADIUS - 0.03;

      // Aim angle maps cleanly to where ball sits on Vaus (plus gentle sway on serve)
      const norm = ball.stuckOffset / Math.max(0.25, s.vaus.width * 0.5);
      ball.aimAngle = -Math.PI * 0.5 + norm * 0.72;

      if (allowAutoLaunch) {
        ball.stuckTimer += dt;
        // Authentic 1986 arcade auto-release timer (~4.5s) so Catch can't stall indefinitely
        if (ball.stuckTimer >= 4.5) {
          this._launchBall(ball);
          this.audio.play('paddle', { rate: 1.1 });
        }
      }
    }
  }

  _updateBalls(dt) {
    const s = this.state;

    for (let i = s.balls.length - 1; i >= 0; i--) {
      const ball = s.balls[i];
      if (ball.stuck) continue;

      // Gradually accelerate balls after they have been in play for a while
      ball.inPlayTime = (ball.inPlayTime || 0) + dt;
      if (ball.inPlayTime > BALL_ACCEL_DELAY) {
        ball.speed = Math.min(BALL_MAX_SPEED, ball.speed + BALL_ACCEL_PER_SEC * dt);
        this._normalizeBallSpeed(ball);
      }

      // Record smooth time-spaced motion trail
      ball.trailAcc = (ball.trailAcc || 0) + dt;
      if (ball.trailAcc >= 0.011) {
        ball.trailAcc = 0;
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 11) ball.trail.shift();
      }

      // Sub-step motion so high-speed balls never tunnel through bricks or walls
      const dist = ball.speed * dt;
      const steps = Math.max(1, Math.ceil(dist / 0.065));
      const stepDt = dt / steps;

      for (let step = 0; step < steps; step++) {
        ball.x += ball.vx * stepDt;
        ball.y += ball.vy * stepDt;

        // 1. Arena wall collisions
        if (ball.x - BALL_RADIUS < 0) {
          ball.x = BALL_RADIUS;
          ball.vx = Math.abs(ball.vx);
          ball.stalemateHits++;
          this._guardHorizontalAngle(ball);
          this.audio.play('wall', { gain: 0.72, rate: 0.96 + Math.random() * 0.08 });
          this._spawnSparks(0.02, ball.y, 0.28, '#9be8ff', 4);
        } else if (ball.x + BALL_RADIUS > PLAYFIELD_W) {
          ball.x = PLAYFIELD_W - BALL_RADIUS;
          ball.vx = -Math.abs(ball.vx);
          ball.stalemateHits++;
          this._guardHorizontalAngle(ball);
          this.audio.play('wall', { gain: 0.72, rate: 0.96 + Math.random() * 0.08 });
          this._spawnSparks(PLAYFIELD_W - 0.02, ball.y, 0.28, '#9be8ff', 4);
        }

        if (ball.y - BALL_RADIUS < 0) {
          ball.y = BALL_RADIUS;
          ball.vy = Math.abs(ball.vy);
          ball.stalemateHits++;
          this._guardHorizontalAngle(ball);
          this.audio.play('wall', { gain: 0.72, rate: 0.96 + Math.random() * 0.08 });
          this._spawnSparks(ball.x, 0.02, 0.28, '#9be8ff', 4);
        }

        // 2. Vaus paddle collision (only when ball travels downward!)
        if (ball.vy > 0 && s.vausAlive) {
          const half = s.vaus.width * 0.5;
          const vTop = VAUS_Y - VAUS_H * 0.5;
          const vBot = VAUS_Y + VAUS_H * 0.5;
          if (
            ball.y + BALL_RADIUS >= vTop &&
            ball.y - BALL_RADIUS <= vBot + 0.14 &&
            ball.x + BALL_RADIUS * 0.9 >= s.vaus.x - half &&
            ball.x - BALL_RADIUS * 0.9 <= s.vaus.x + half
          ) {
            ball.y = vTop - BALL_RADIUS - 0.01;
            ball.stalemateHits = 0;
            s.comboCount = 0;
            s.vaus.recoil = 1.0;

            const rel = Math.max(-1, Math.min(1, (ball.x - s.vaus.x) / half));

            if (s.vaus.mode === 'C') {
              // Authentic Catch magnetic lock!
              ball.stuck = true;
              ball.stuckOffset = ball.x - s.vaus.x;
              ball.stuckTimer = 0;
              ball.vx = 0;
              ball.vy = 0;
              if (ball.trail) ball.trail.length = 0;
              ball.trailAcc = 0;
              this.audio.play('catch', { gain: 0.78 });
              this._spawnSparks(ball.x, vTop, 0.34, '#6bff9c', 7);
              break;
            }

            // Authentic Arkanoid zone-based bounce angle:
            // Center bounces steeply (-90 deg +/- 16 deg), outer bumper caps bounce sharply (+/- 60 deg)
            const bounceAngle = -Math.PI * 0.5 + rel * (Math.PI * 0.345);
            // Subtle bump on paddle hits (primary ramp is time in play)
            ball.speed = Math.min(BALL_MAX_SPEED, ball.speed + 0.04);
            ball.vx = Math.cos(bounceAngle) * ball.speed;
            ball.vy = Math.sin(bounceAngle) * ball.speed;
            this.audio.play('paddle', { gain: 0.88, rate: 0.94 + Math.abs(rel) * 0.12 });
            this._spawnSparks(ball.x, vTop, 0.32, '#8ef6ff', 6);
          }
        }

        // 3. Brick collisions (choose closest overlapping brick cleanly!)
        let hitBrick = null;
        let bestDistSq = Infinity;
        let hitNormalX = 0;
        let hitNormalY = 0;

        for (const b of s.bricks) {
          if (!b.alive) continue;
          const cx = Math.max(b.x, Math.min(ball.x, b.x + BRICK_W));
          const cy = Math.max(b.y, Math.min(ball.y, b.y + BRICK_H));
          const dx = ball.x - cx;
          const dy = ball.y - cy;
          const dSq = dx * dx + dy * dy;
          if (dSq <= BALL_RADIUS * BALL_RADIUS && dSq < bestDistSq) {
            bestDistSq = dSq;
            hitBrick = b;
            // Determine dominant reflection axis from brick overlap
            const ox = Math.min(ball.x + BALL_RADIUS - b.x, b.x + BRICK_W - (ball.x - BALL_RADIUS));
            const oy = Math.min(ball.y + BALL_RADIUS - b.y, b.y + BRICK_H - (ball.y - BALL_RADIUS));
            if (ox < oy) {
              hitNormalX = ball.x < b.x + BRICK_W * 0.5 ? -1 : 1;
              hitNormalY = 0;
            } else {
              hitNormalX = 0;
              hitNormalY = ball.y < b.y + BRICK_H * 0.5 ? -1 : 1;
            }
          }
        }

        if (hitBrick) {
          if (hitNormalX !== 0) {
            ball.vx = Math.abs(ball.vx) * hitNormalX;
            ball.x += hitNormalX * 0.03;
          } else {
            ball.vy = Math.abs(ball.vy) * hitNormalY;
            ball.y += hitNormalY * 0.03;
          }

          // Tiny acceleration on brick hits (primary ramp is time in play)
          ball.speed = Math.min(BALL_MAX_SPEED, ball.speed + 0.02);
          this._normalizeBallSpeed(ball);

          const destroyed = this._hitBrick(hitBrick, ball.x, ball.y);
          if (destroyed) {
            ball.stalemateHits = 0;
          } else {
            ball.stalemateHits++;
            this._guardHorizontalAngle(ball);
          }
          break; // One brick resolution per sub-step
        }

        // 4. Enemy collisions
        for (let ei = s.enemies.length - 1; ei >= 0; ei--) {
          const e = s.enemies[ei];
          const dx = ball.x - e.x;
          const dy = ball.y - e.y;
          const minD = BALL_RADIUS + e.radius;
          if (dx * dx + dy * dy <= minD * minD) {
            // Deflect ball unpredictably (classic Arkanoid enemy hazard!)
            const deflect = (Math.random() - 0.5) * 1.1;
            const curAng = Math.atan2(ball.vy, ball.vx) + Math.PI + deflect;
            ball.vx = Math.cos(curAng) * ball.speed;
            ball.vy = Math.sin(curAng) * ball.speed;
            this._guardHorizontalAngle(ball);
            this._destroyEnemy(ei);
            break;
          }
        }
      }

      // Check bottom fall-out
      if (ball.y - BALL_RADIUS > PLAYFIELD_H + 0.45) {
        s.balls.splice(i, 1);
      }
    }

    // Lost the last ball -> Vaus explodes!
    if (s.balls.length === 0 && s.phase === 'playing') {
      this._triggerVausDeath();
    }
  }

  _normalizeBallSpeed(ball) {
    const mag = Math.hypot(ball.vx, ball.vy);
    if (mag > 0.0001) {
      ball.vx = (ball.vx / mag) * ball.speed;
      ball.vy = (ball.vy / mag) * ball.speed;
    }
  }

  _guardHorizontalAngle(ball) {
    // Ensure ball never gets locked in a near-horizontal bounce loop
    let ang = Math.atan2(ball.vy, ball.vx);
    const minVert = 0.34;
    if (Math.abs(Math.sin(ang)) < minVert) {
      const signY = ball.vy >= 0 ? 1 : -1;
      const signX = ball.vx >= 0 ? 1 : -1;
      ball.vy = signY * ball.speed * minVert;
      ball.vx = signX * ball.speed * Math.sqrt(1 - minVert * minVert);
    }
    // Anti-stalemate nudge if trapped between walls & gold bricks
    if (ball.stalemateHits >= 14) {
      ball.stalemateHits = 0;
      const nudge = (ball.vy >= 0 ? 1 : -1) * 0.14;
      ang = Math.atan2(ball.vy, ball.vx) + nudge;
      ball.vx = Math.cos(ang) * ball.speed;
      ball.vy = Math.sin(ang) * ball.speed;
    }
  }

  _hitBrick(brick, impactX, impactY) {
    const s = this.state;
    const def = BRICK_TYPES[brick.type];
    brick.hitFlash = 1.0;

    if (def.indestructible) {
      // Gold brick muffled heavy clang + sheen wave
      brick.sheenTimer = 0.42;
      this.audio.play('gold', { gain: 0.80, rate: 0.94 + Math.random() * 0.08 });
      this._spawnSparks(impactX, impactY, BRICK_Z, '#ffe878', 6);
      return false;
    }

    brick.hp--;
    if (brick.hp > 0) {
      // Silver brick damaged (muffled armored knock), not yet broken
      brick.sheenTimer = 0.42;
      this.audio.play('silver', { gain: 0.84, rate: 0.95 });
      this._spawnSparks(impactX, impactY, BRICK_Z, '#eef6ff', 7);
      this._addShake(2.2, 0.08);
      return false;
    }

    // Brick destroyed!
    brick.alive = false;
    s.breakableRemaining--;
    s.comboCount++;

    const pts = def.silver ? def.points * s.round : def.points;
    this._addScore(pts);

    if (def.silver) {
      this.audio.play('brick', { gain: 0.85, rate: 1.12 });
    } else {
      const pitch = Math.min(1.38, 0.96 + Math.min(10, s.comboCount) * 0.032);
      this.audio.play('brick', { gain: 0.82, rate: pitch });
    }

    if (def.silver) {
      this._addShake(3.8, 0.14);
    }

    // Tumbling 3D arcade brick debris + sparks
    this._spawnBrickShatter(brick, def);
    this._spawnPopup(
      brick.x + BRICK_W * 0.5,
      brick.y + BRICK_H * 0.5,
      BRICK_Z + 0.15,
      `+${pts}`,
      def.topHi,
      def.silver
    );

    // Brick Streak Combo Bonus Callouts!
    const streakMilestones = {
      5: { bonus: 250, label: 'STREAK ×5! +250', color: '#66ff9e' },
      10: { bonus: 500, label: 'ON FIRE ×10! +500', color: '#ffe229' },
      15: { bonus: 750, label: 'MEGA ×15! +750', color: '#3ee8ff' },
      20: { bonus: 1000, label: 'GODLIKE ×20! +1000', color: '#ff8cff' },
    };
    const ms = streakMilestones[s.comboCount];
    if (ms && s.phase === 'playing') {
      this._addScore(ms.bonus);
      this._spawnSparks(brick.x + BRICK_W * 0.5, brick.y + BRICK_H * 0.5, BRICK_Z + 0.2, ms.color, 12);
      this._spawnPopup(brick.x + BRICK_W * 0.5, brick.y + BRICK_H * 0.5 - 0.55, BRICK_Z + 0.45, ms.label, ms.color, true);
    }

    // Authentic 1986 capsule drop logic: ONLY colored bricks can drop power-ups!
    if (def.droppable) {
      this._maybeSpawnCapsule(brick.x + BRICK_W * 0.5, brick.y + BRICK_H * 0.5);
    }

    this._emitHud();
    return true;
  }

  _maybeSpawnCapsule(x, y) {
    const s = this.state;
    // Authentic rules:
    // 1. Never drop while a capsule is already falling
    // 2. Never drop while Disruption (multi-ball > 1) is active
    if (s.capsules.length > 0 || s.balls.length > 1) return;

    s.bricksSinceDrop++;
    if (s.bricksSinceDrop < s.nextDropInterval) return;

    // Reset cadence: authentic ~1 in 6.5 bricks (bounded 5..8 colored bricks for steady arcade fun!)
    s.bricksSinceDrop = 0;
    s.nextDropInterval = 5 + Math.floor(Math.random() * 4);

    // Build weighted pool following authentic 1986 Taito restrictions
    const clearedRatio =
      s.breakableTotal > 0 ? 1 - s.breakableRemaining / s.breakableTotal : 0;

    const candidates = [];
    for (const def of Object.values(CAPSULES)) {
      const id = def.id;
      if (id === s.lastCapsuleType) continue; // Anti-repeat rule
      if (id === 'E' && s.vaus.mode === 'E') continue;
      if (id === 'L' && s.vaus.mode === 'L') continue;
      if (id === 'C' && s.vaus.mode === 'C') continue;
      if (id === 'B') {
        if (s.breakGateOpen || s.breakDropUsedThisRound) continue;
        if (clearedRatio < 0.28 && s.roundElapsed < 16) continue;
      }
      if (id === 'P') {
        if (s.playerDropUsedThisRound || s.lives >= 6) continue;
      }

      let w = def.weight;
      // Weight Slow (S) slightly higher when the ball is moving fast
      const avgSpeed = s.balls[0] ? s.balls[0].speed : BALL_BASE_SPEED;
      if (id === 'S' && avgSpeed > BALL_BASE_SPEED + 2.2) w *= 1.45;
      if (id === 'S' && avgSpeed <= BALL_MIN_SPEED + 0.6) w *= 0.35;

      candidates.push({ id, w });
    }

    if (candidates.length === 0) return;

    const totalW = candidates.reduce((acc, c) => acc + c.w, 0);
    let roll = Math.random() * totalW;
    let chosen = candidates[0].id;
    for (const c of candidates) {
      roll -= c.w;
      if (roll <= 0) {
        chosen = c.id;
        break;
      }
    }

    s.lastCapsuleType = chosen;
    if (chosen === 'P') s.playerDropUsedThisRound = true;
    if (chosen === 'B') s.breakDropUsedThisRound = true;

    s.capsules.push({
      type: chosen,
      x,
      y,
      phase: Math.random() * Math.PI * 2,
    });
  }

  _updateCapsules(dt) {
    const s = this.state;
    const halfV = s.vaus.width * 0.5;
    const vTop = VAUS_Y - VAUS_H * 0.5;
    const vBot = VAUS_Y + VAUS_H * 0.5;

    for (let i = s.capsules.length - 1; i >= 0; i--) {
      const cap = s.capsules[i];
      cap.y += CAPSULE_FALL_SPEED * dt;

      // Caught by Vaus!
      if (
        s.vausAlive &&
        cap.y + CAPSULE_H * 0.5 >= vTop - 0.05 &&
        cap.y - CAPSULE_H * 0.5 <= vBot + 0.12 &&
        cap.x + CAPSULE_W * 0.5 >= s.vaus.x - halfV &&
        cap.x - CAPSULE_W * 0.5 <= s.vaus.x + halfV
      ) {
        this._applyCapsule(cap.type, cap.x, VAUS_Y);
        s.capsules.splice(i, 1);
        continue;
      }

      if (cap.y > PLAYFIELD_H + 0.8) {
        s.capsules.splice(i, 1);
      }
    }
  }

  _applyCapsule(type, x, y) {
    const s = this.state;
    const def = CAPSULES[type];
    if (!def) return;

    // Every capsule awards flat 1,000 points (authentic 1986 Taito rule!)
    this._addScore(1000);
    s.lastPowerupLabel = `${def.id}: ${def.name}`;
    this._spawnSparks(x, y, 0.35, def.glow, 14);
    this._spawnPopup(x, y - 0.5, 0.55, `${def.name}! +1000`, def.hi, true);

    // Helper: release any caught balls if leaving Catch mode
    const releaseAllStuck = () => {
      for (const b of s.balls) {
        if (b.stuck) this._launchBall(b);
      }
    };

    switch (type) {
      case 'S': {
        // SLOW: reset ball speed & acceleration timer back to base speed (or slow further if already slow)
        const targetSpeed = Math.max(BALL_MIN_SPEED, Math.min(s.roundBaseSpeed || BALL_BASE_SPEED, BALL_BASE_SPEED));
        for (const b of s.balls) {
          b.inPlayTime = 0;
          b.speed = b.speed > targetSpeed + 0.35
            ? targetSpeed
            : Math.max(BALL_MIN_SPEED, b.speed * 0.85);
          this._normalizeBallSpeed(b);
        }
        this.audio.play('powerup', { gain: 0.82, rate: 0.86 });
        break;
      }
      case 'C': {
        // CATCH: magnetic paddle mode (replaces E / L)
        s.vaus.mode = 'C';
        s.vaus.targetWidth = VAUS_BASE_W;
        this.audio.play('powerup', { gain: 0.82, rate: 1.05 });
        break;
      }
      case 'E': {
        // EXPAND: widens Vaus 1.5x (replaces C / L)
        releaseAllStuck();
        s.vaus.mode = 'E';
        s.vaus.targetWidth = VAUS_EXPAND_W;
        this.audio.play('expand', { gain: 0.85 });
        break;
      }
      case 'L': {
        // LASER: twin cannons (replaces C / E)
        releaseAllStuck();
        s.vaus.mode = 'L';
        s.vaus.targetWidth = VAUS_BASE_W;
        this.audio.play('expand', { gain: 0.85, rate: 1.18 });
        break;
      }
      case 'D': {
        // DISRUPTION: splits into 3 balls & reverts Vaus to normal (authentic 1986!)
        releaseAllStuck();
        s.vaus.mode = 'N';
        s.vaus.targetWidth = VAUS_BASE_W;
        const source = s.balls[0];
        if (source) {
          const baseAng = Math.atan2(source.vy, source.vx);
          const offsets = [-0.42, 0.42];
          for (const off of offsets) {
            if (s.balls.length >= 3) break;
            const a = baseAng + off;
            const nb = {
              x: source.x,
              y: source.y,
              prevX: source.x,
              prevY: source.y,
              vx: Math.cos(a) * source.speed,
              vy: Math.sin(a) * source.speed,
              speed: source.speed,
              inPlayTime: source.inPlayTime || 0,
              stuck: false,
              stuckOffset: 0,
              stuckTimer: 0,
              aimAngle: -Math.PI * 0.5,
              trail: [],
              trailAcc: 0,
              stalemateHits: 0,
            };
            this._guardHorizontalAngle(nb);
            s.balls.push(nb);
          }
        }
        this.audio.play('disrupt', { gain: 0.85 });
        this._addShake(3.2, 0.14);
        break;
      }
      case 'B': {
        // BREAK: opens lower-right warp portal!
        s.breakGateOpen = true;
        this.audio.play('break_gate', { gain: 0.82 });
        this._spawnPopup(PLAYFIELD_W - 1.2, VAUS_Y - 1.2, 0.6, 'WARP OPEN!', '#ff8cff', true);
        break;
      }
      case 'P': {
        // PLAYER: +1 Extra Life (1-UP!)
        s.lives++;
        this.audio.play('extra_life', { gain: 0.85 });
        this._spawnPopup(x, y - 1.1, 0.75, '1-UP!', '#ffffff', true);
        break;
      }
    }

    this._emitHud();
  }

  _triggerWarpBreak() {
    const s = this.state;
    s.phase = 'warping';
    s.phaseTimer = 1.55;
    s.balls = [];
    s.capsules = [];
    s.lasers = [];
    s.enemies = [];
    this._addScore(10000);
    this.audio.play('break_gate', { gain: 0.9, rate: 1.15 });
    this._spawnSparks(PLAYFIELD_W, VAUS_Y, 0.35, '#ff6bff', 22);
    this._emitHud();
  }

  _updateLasers(dt) {
    const s = this.state;
    for (let i = s.lasers.length - 1; i >= 0; i--) {
      const l = s.lasers[i];
      l.y -= LASER_SPEED * dt;

      if (l.y < 0) {
        s.lasers.splice(i, 1);
        continue;
      }

      // Hit brick?
      let hit = false;
      for (const b of s.bricks) {
        if (!b.alive) continue;
        if (l.x >= b.x && l.x <= b.x + BRICK_W && l.y >= b.y && l.y <= b.y + BRICK_H) {
          this._hitBrick(b, l.x, l.y);
          s.lasers.splice(i, 1);
          hit = true;
          break;
        }
      }
      if (hit) continue;

      // Hit enemy?
      for (let ei = s.enemies.length - 1; ei >= 0; ei--) {
        const e = s.enemies[ei];
        if (Math.hypot(l.x - e.x, l.y - e.y) <= e.radius + 0.18) {
          this._destroyEnemy(ei);
          s.lasers.splice(i, 1);
          break;
        }
      }
    }
  }

  _updateEnemies(dt) {
    const s = this.state;

    // Animate hatch bay doors
    for (let h = 0; h < 2; h++) {
      if (s.hatchTimer[h] > 0) {
        s.hatchTimer[h] = Math.max(0, s.hatchTimer[h] - dt);
        s.hatchOpen[h] = Math.min(1, s.hatchOpen[h] + dt * 3.8);
      } else {
        s.hatchOpen[h] = Math.max(0, s.hatchOpen[h] - dt * 2.5);
      }
    }

    // Spawn classic Arkanoid spatial enemies on schedule (max 3 on screen)
    if (s.enemies.length < 3) {
      s.enemySpawnCooldown -= dt;
      if (s.enemySpawnCooldown <= 0) {
        const hatchIdx = Math.random() < 0.5 ? 0 : 1;
        s.hatchTimer[hatchIdx] = 1.2;
        const spawnX = hatchIdx === 0 ? 3.0 : 8.0;
        s.enemies.push({
          kind: s.enemyKind,
          x: spawnX,
          y: 0.35,
          vx: (Math.random() < 0.5 ? -1 : 1) * 1.45,
          vy: 1.55,
          radius: 0.38,
          phase: Math.random() * Math.PI * 2,
          turnTimer: 1.2 + Math.random() * 1.5,
        });
        s.enemySpawnCooldown = Math.max(8.5, 14.0 - s.round * 0.35);
      }
    }

    const halfV = s.vaus.width * 0.5;
    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      e.turnTimer -= dt;
      if (e.turnTimer <= 0) {
        e.turnTimer = 1.4 + Math.random() * 1.6;
        // Gently weave horizontally while descending
        e.vx = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random() * 0.9);
      }

      const nx = e.x + e.vx * dt;
      const ny = e.y + e.vy * dt;

      // Wall bounce
      if (nx - e.radius < 0.08 || nx + e.radius > PLAYFIELD_W - 0.08) {
        e.vx = -e.vx;
      } else {
        e.x = nx;
      }

      // Slide cleanly around bricks
      let blockedY = false;
      for (const b of s.bricks) {
        if (!b.alive) continue;
        if (
          e.x + e.radius > b.x &&
          e.x - e.radius < b.x + BRICK_W &&
          ny + e.radius > b.y &&
          ny - e.radius < b.y + BRICK_H
        ) {
          blockedY = true;
          break;
        }
      }
      if (!blockedY) {
        e.y = ny;
      } else {
        // Sidestep around brick
        e.x += (e.vx >= 0 ? 1 : -1) * 1.6 * dt;
        e.x = Math.max(e.radius + 0.1, Math.min(PLAYFIELD_W - e.radius - 0.1, e.x));
      }

      // Vaus rams enemy -> destroys enemy for 100 pts (authentic Arkanoid: never hurts Vaus!)
      if (
        s.vausAlive &&
        !s.vaus.entering &&
        Math.abs(e.y - VAUS_Y) <= VAUS_H * 0.5 + e.radius &&
        Math.abs(e.x - s.vaus.x) <= halfV + e.radius
      ) {
        this._destroyEnemy(i);
        continue;
      }

      if (e.y > PLAYFIELD_H + 0.9) {
        s.enemies.splice(i, 1);
      }
    }
  }

  _destroyEnemy(index) {
    const s = this.state;
    const e = s.enemies[index];
    if (!e) return;
    s.enemies.splice(index, 1);
    this._addScore(100);
    this.audio.play('enemy', { gain: 0.72, rate: 0.95 + Math.random() * 0.14 });
    this._addShake(2.8, 0.11);
    this._spawnSparks(e.x, e.y, 0.4, '#ff9c42', 14);
    this._spawnSparks(e.x, e.y, 0.4, '#ffffff', 6);
    this._spawnPopup(e.x, e.y, 0.55, '+100', '#ffd266', false);
    this._emitHud();
  }

  _triggerVausDeath() {
    const s = this.state;
    s.phase = 'dying';
    s.phaseTimer = 1.35;
    s.vausAlive = false;
    this.audio.play('death', { gain: 0.85 });
    this._addShake(7.5, 0.36);

    // Classic arcade Vaus shatter explosion
    this._spawnSparks(s.vaus.x, VAUS_Y, 0.3, '#ff6833', 26);
    this._spawnSparks(s.vaus.x, VAUS_Y, 0.35, '#8eeeff', 18);
    this._spawnSparks(s.vaus.x, VAUS_Y, 0.32, '#ffffff', 12);
    this._emitHud();
  }

  _addScore(pts) {
    const s = this.state;
    s.score += pts;
    if (s.score > this.highScore) {
      this.highScore = s.score;
      s.highScore = this.highScore;
      this._saveHighScore();
    }
    // Authentic score-threshold extra lives (20,000 then every 60,000)
    if (s.score >= s.nextExtraLife) {
      s.lives++;
      s.nextExtraLife += EXTRA_LIFE_EVERY;
      this.audio.play('extra_life', { gain: 0.85 });
      this._spawnPopup(s.vaus.x, VAUS_Y - 1.2, 0.7, '1-UP!', '#ffffff', true);
    }
  }

  _addShake(intensity, duration) {
    const s = this.state;
    if (intensity >= s.shakeIntensity || s.shakeTime <= 0) {
      s.shakeIntensity = intensity;
      s.shakeTime = duration;
      s.shakeMax = duration;
    }
  }

  _spawnBrickShatter(brick, def) {
    const cx = brick.x + BRICK_W * 0.5;
    const cy = brick.y + BRICK_H * 0.5;
    for (let i = 0; i < 11; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.2;
      this.state.particles.push({
        x: cx + (Math.random() - 0.5) * BRICK_W * 0.7,
        y: cy + (Math.random() - 0.5) * BRICK_H * 0.7,
        z: 0.25 + Math.random() * BRICK_Z,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 1.8 + Math.random() * 3.2,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 14,
        size: 0.14 + Math.random() * 0.15,
        color: i % 3 === 0 ? def.topHi : def.top,
        shiny: true,
        life: 0.42 + Math.random() * 0.28,
        maxLife: 0.7,
      });
    }
  }

  _spawnSparks(x, y, z, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 4.8;
      this.state.particles.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 1.2 + Math.random() * 3.0,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 10,
        size: 0.09 + Math.random() * 0.1,
        color,
        shiny: false,
        life: 0.24 + Math.random() * 0.24,
        maxLife: 0.48,
      });
    }
  }

  _spawnPopup(x, y, z, text, color, big = false) {
    this.state.popups.push({
      x: Math.max(1.1, Math.min(PLAYFIELD_W - 1.1, x)),
      y,
      z,
      text,
      color,
      big,
      life: big ? 1.15 : 0.72,
      maxLife: big ? 1.15 : 0.72,
    });
  }

  _updateParticles(dt) {
    const arr = this.state.particles;
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.life -= dt;
      if (p.life <= 0) {
        arr.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vz -= 9.5 * dt;
      p.z = Math.max(0.02, p.z + p.vz * dt);
      p.rot += p.vrot * dt;
    }
  }

  _updatePopups(dt) {
    const arr = this.state.popups;
    for (let i = arr.length - 1; i >= 0; i--) {
      const pop = arr[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        arr.splice(i, 1);
        continue;
      }
      pop.z += 1.25 * dt;
      pop.y -= 0.4 * dt;
    }
  }

  _updateBrickEffects(dt) {
    for (const b of this.state.bricks) {
      if (!b.alive) continue;
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 7);
      if (b.sheenTimer > 0) b.sheenTimer = Math.max(0, b.sheenTimer - dt);
      if (b.dropZ > 0) b.dropZ = Math.max(0, b.dropZ - dt * 5.2);
    }
  }

  _emitHud() {
    const s = this.state;
    this.onHudUpdate({
      phase: s.phase,
      score: s.score,
      highScore: this.highScore,
      lives: s.lives,
      round: s.round,
      roundName: s.roundName,
      vausMode: s.vaus.mode,
      breakGateOpen: s.breakGateOpen,
      hasStuckBall: s.balls.some((b) => b.stuck),
      ballCount: s.balls.length,
      lastPowerupLabel: s.lastPowerupLabel,
    });
  }
}
