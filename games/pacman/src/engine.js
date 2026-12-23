import {
  BASE_SPEED,
  COLS,
  DIR,
  DIR_PRIORITY,
  FRUIT_POS,
  GAME_STATE,
  PACMAN_START,
  SCORE,
  TILE,
  TUNNEL_ROW,
  getFruitForLevel,
  getGhostHouseDotLimits,
  getLevelSpec,
  oppositeDir,
} from './constants.js';
import { Maze } from './maze.js';
import { GHOST_STATE, createGhosts } from './ghosts.js';

const HIGH_SCORE_KEY = 'iso_pacman_3d_highscore_v1';

// Jump tuning (Pac-Mania feel: ~0.68s main airtime, 1.48 peak height, subtle springy landing bounce)
const JUMP_VELOCITY = 8.4;
const JUMP_GRAVITY = 24.6;
const BOUNCE_VELOCITY = 2.35;
const JUMP_COOLDOWN = 0.22;
const GHOST_CLEAR_HEIGHT = 0.62;

export class PacmanEngine {
  constructor() {
    this.maze = new Maze();
    this.ghosts = createGhosts();
    this.listeners = new Map();

    this.highScore = this.loadHighScore();
    this.score = 0;
    this.lives = 3;
    this.extraLifeAwarded = false;
    this.level = 1;
    this.state = GAME_STATE.TITLE; // Starts in silent live classic arcade demo mode!
    this.stateBeforePause = null;
    this.stateTimer = 0;

    this.spec = getLevelSpec(1);
    this.waveIndex = 0;
    this.waveTimer = 0;
    this.globalMode = 'SCATTER';

    this.frightTimer = 0;
    this.frightDuration = 0;
    this.frightCombo = 0;

    this.dotIdleTimer = 0;
    this.useGlobalDotCounter = false;
    this.globalDotCounter = 0;
    this.elroySuspended = false;
    this.wakaToggle = false;
    this.demoDecisionTimer = 0;

    this.fruit = null;
    this.fruitsSpawnedThisLevel = 0;
    this.lastEatenGhostId = null;

    this.pacman = {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      z: 0,
      vz: 0,
      jumpPhase: 'ground', // 'ground' | 'air' | 'bounce'
      jumpCooldown: 0,
      squash: 0, // >0 stretch on launch, <0 squash on landing
      jumpedGhosts: new Set(),
      dir: DIR.LEFT,
      facing: DIR.LEFT,
      nextDir: DIR.NONE,
      moving: true,
      mouthPhase: 0,
      deathProgress: 0,
    };

    this.resetWaveTimers();
    this.resetPositions();
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
  }

  emit(event, payload = {}) {
    const fns = this.listeners.get(event);
    if (!fns) return;
    const isDemo = this.state === GAME_STATE.TITLE;
    const enriched = { ...payload, isDemo };
    for (const fn of fns) fn(enriched);
  }

  isDemoMode() {
    return this.state === GAME_STATE.TITLE;
  }

  loadHighScore() {
    try {
      const v = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10);
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch {
      return 0;
    }
  }

  saveHighScore() {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
    } catch {
      // Ignore storage errors
    }
  }

  addScore(points) {
    if (this.isDemoMode()) return; // Demo run never alters real score / high score
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.saveHighScore();
    }
    if (!this.extraLifeAwarded && this.score >= SCORE.EXTRA_LIFE) {
      this.extraLifeAwarded = true;
      this.lives++;
      this.emit('extraLife', { x: this.pacman.x, y: this.pacman.y });
    }
  }

  startNewGame() {
    this.score = 0;
    this.lives = 3;
    this.extraLifeAwarded = false;
    this.level = 1;
    this.spec = getLevelSpec(1);
    this.maze.reset();
    this.fruitsSpawnedThisLevel = 0;
    this.fruit = null;
    this.resetLevelHouseCounters();
    this.resetWaveTimers();
    this.resetPositions();
    this.state = GAME_STATE.READY;
    this.stateTimer = 2.4;
    this.emit('gameStart', { level: this.level });
    this.emit('mazeReset', { level: this.level });
  }

  resetDemoRun() {
    this.spec = getLevelSpec(1);
    this.maze.reset();
    this.fruitsSpawnedThisLevel = 0;
    this.fruit = null;
    this.resetLevelHouseCounters();
    this.resetWaveTimers();
    this.resetPositions();
    this.emit('mazeReset', { level: 1 });
  }

  startNextLevel() {
    this.level++;
    this.spec = getLevelSpec(this.level);
    this.maze.reset();
    this.fruitsSpawnedThisLevel = 0;
    this.fruit = null;
    this.resetLevelHouseCounters();
    this.resetWaveTimers();
    this.resetPositions();
    this.state = GAME_STATE.READY;
    this.stateTimer = 1.9;
    this.emit('mazeReset', { level: this.level });
    this.emit('levelStart', { level: this.level });
  }

  resetLevelHouseCounters() {
    this.useGlobalDotCounter = false;
    this.globalDotCounter = 0;
    this.elroySuspended = false;
    for (const g of this.ghosts) {
      g.resetDotCounter();
    }
  }

  resetWaveTimers() {
    this.waveIndex = 0;
    this.waveTimer = this.spec.scatterChase[0];
    this.globalMode = 'SCATTER';
  }

  resetPositions() {
    this.pacman.x = PACMAN_START.x;
    this.pacman.y = PACMAN_START.y;
    this.pacman.z = 0;
    this.pacman.vz = 0;
    this.pacman.jumpPhase = 'ground';
    this.pacman.jumpCooldown = 0;
    this.pacman.squash = 0;
    this.pacman.jumpedGhosts.clear();
    this.pacman.dir = DIR.LEFT;
    this.pacman.facing = DIR.LEFT;
    this.pacman.nextDir = DIR.NONE;
    this.pacman.moving = true;
    this.pacman.mouthPhase = 0;
    this.pacman.deathProgress = 0;

    this.frightTimer = 0;
    this.frightDuration = 0;
    this.frightCombo = 0;
    this.dotIdleTimer = 0;
    this.lastEatenGhostId = null;

    for (const g of this.ghosts) {
      g.reset();
    }
  }

  queueDirection(dir) {
    if (!dir || dir === DIR.NONE) return;
    if (this.state === GAME_STATE.TITLE) return;
    this.pacman.nextDir = dir;
  }

  tryJump() {
    if (this.state !== GAME_STATE.PLAYING && this.state !== GAME_STATE.TITLE) return false;
    const p = this.pacman;
    if (p.jumpPhase !== 'ground' || p.jumpCooldown > 0) return false;

    p.jumpPhase = 'air';
    p.vz = JUMP_VELOCITY;
    p.squash = 0.22; // Launch stretch
    p.jumpedGhosts.clear();
    this.emit('pacmanJump', { x: p.x, y: p.y });
    return true;
  }

  togglePause() {
    if (this.state === GAME_STATE.PLAYING || this.state === GAME_STATE.READY) {
      this.stateBeforePause = this.state;
      this.state = GAME_STATE.PAUSED;
      this.emit('pauseChanged', { paused: true });
    } else if (this.state === GAME_STATE.PAUSED) {
      this.state = this.stateBeforePause || GAME_STATE.PLAYING;
      this.stateBeforePause = null;
      this.emit('pauseChanged', { paused: false });
    }
  }

  getElroyLevel() {
    if (this.elroySuspended) return 0;
    if (this.maze.dotsRemaining <= this.spec.elroy2Dots) return 2;
    if (this.maze.dotsRemaining <= this.spec.elroy1Dots) return 1;
    return 0;
  }

  isFrightFlashing() {
    if (this.frightTimer <= 0) return false;
    const flashWindow = Math.min(2.0, this.frightDuration * 0.35);
    if (this.frightTimer > flashWindow) return false;
    return Math.floor(this.frightTimer * 6.5) % 2 === 0;
  }

  hasAnyEatenGhost() {
    return this.ghosts.some(
      (g) => g.state === GHOST_STATE.EATEN || g.state === GHOST_STATE.ENTERING
    );
  }

  update(dt) {
    const clampedDt = Math.min(dt, 0.05);

    if (this.state === GAME_STATE.PAUSED || this.state === GAME_STATE.GAME_OVER) {
      return;
    }

    // === SILENT CLASSIC ARCADE DEMO RUN (ATTRACT MODE) ===
    if (this.state === GAME_STATE.TITLE) {
      this.updateDemoAI(clampedDt);
      this.updateTimers(clampedDt);
      this.updatePacman(clampedDt);
      this.updateHouseRelease(clampedDt);
      this.updateGhosts(clampedDt);
      this.checkCollisions();
      return;
    }

    if (this.state === GAME_STATE.READY) {
      this.stateTimer -= clampedDt;
      if (this.stateTimer <= 0) {
        this.state = GAME_STATE.PLAYING;
        this.emit('playBegin', { level: this.level });
      }
      return;
    }

    if (this.state === GAME_STATE.GHOST_EATEN_PAUSE) {
      this.stateTimer -= clampedDt;
      if (this.stateTimer <= 0) {
        this.state = GAME_STATE.PLAYING;
        this.lastEatenGhostId = null;
      }
      return;
    }

    if (this.state === GAME_STATE.DYING) {
      this.stateTimer -= clampedDt;
      this.pacman.z = Math.max(0, this.pacman.z - clampedDt * 6);
      this.pacman.deathProgress = Math.min(1, 1 - this.stateTimer / 1.55);
      if (this.stateTimer <= 0) {
        this.lives--;
        if (this.lives <= 0) {
          this.state = GAME_STATE.GAME_OVER;
          this.emit('gameOver', { score: this.score, highScore: this.highScore });
        } else {
          this.fruit = null;
          this.useGlobalDotCounter = true;
          this.globalDotCounter = 0;
          this.elroySuspended = true;
          this.resetPositions();
          this.state = GAME_STATE.READY;
          this.stateTimer = 1.85;
          this.emit('respawn', { lives: this.lives });
        }
      }
      return;
    }

    if (this.state === GAME_STATE.LEVEL_CLEAR) {
      this.stateTimer -= clampedDt;
      if (this.stateTimer <= 0) {
        this.startNextLevel();
      }
      return;
    }

    // === PLAYING STATE ===
    this.updateTimers(clampedDt);
    this.updatePacman(clampedDt);
    this.updateHouseRelease(clampedDt);
    this.updateGhosts(clampedDt);
    this.checkCollisions();
  }

  updateDemoAI(dt) {
    const p = this.pacman;
    this.demoDecisionTimer -= dt;

    // Smart timed jump over approaching active ghost during demo!
    for (const g of this.ghosts) {
      if (g.state !== GHOST_STATE.ACTIVE) continue;
      const dist = Math.hypot(g.x - p.x, g.y - p.y);
      if (dist < 1.55 && dist > 0.65) {
        this.tryJump();
        break;
      }
    }

    if (this.demoDecisionTimer > 0) return;
    this.demoDecisionTimer = 0.08;

    const cx = Math.round(p.x);
    const cy = Math.round(p.y);
    const opp = oppositeDir(p.dir);

    let bestDir = p.dir;
    let bestScore = -Infinity;

    for (const d of DIR_PRIORITY) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (!this.maze.isWalkableForPacman(nx, ny)) continue;

      let score = 0;

      // Avoid reversing unless trapped or fleeing danger
      if (d === opp) score -= 18;
      if (d === p.dir) score += 4;

      // Look 1-3 tiles ahead for pellets & power pellets
      for (let step = 1; step <= 3; step++) {
        const tx = cx + d.x * step;
        const ty = cy + d.y * step;
        if (!this.maze.isWalkableForPacman(tx, ty)) break;
        const tile = this.maze.getTile(tx, ty);
        if (tile === TILE.POWER) score += 32 / step;
        else if (tile === TILE.DOT) score += 14 / step;
      }

      // Evaluate ghost threat / frightened target
      for (const g of this.ghosts) {
        if (g.state === GHOST_STATE.HOUSE || g.state === GHOST_STATE.EATEN || g.state === GHOST_STATE.ENTERING) {
          continue;
        }
        const distNow = Math.hypot(g.x - cx, g.y - cy);
        const distNext = Math.hypot(g.x - nx, g.y - ny);
        if (g.state === GHOST_STATE.FRIGHTENED) {
          if (distNext < distNow && distNow < 10) score += 36 / Math.max(1, distNext);
        } else if (g.state === GHOST_STATE.ACTIVE && distNow < 7.5) {
          if (distNext < distNow) score -= 95 / Math.max(0.6, distNext);
          else score += 28 / Math.max(1, distNow);
        }
      }

      // Small variety jitter so demo runs look organic
      score += Math.random() * 2.5;

      if (score > bestScore) {
        bestScore = score;
        bestDir = d;
      }
    }

    p.nextDir = bestDir;
  }

  updateTimers(dt) {
    if (this.frightTimer > 0) {
      this.frightTimer -= dt;
      if (this.frightTimer <= 0) {
        this.frightTimer = 0;
        this.frightCombo = 0;
        for (const g of this.ghosts) {
          if (g.state === GHOST_STATE.FRIGHTENED) {
            g.state = GHOST_STATE.ACTIVE;
          }
          g.frightenedInHouse = false;
        }
        this.emit('frightEnd');
      }
    } else {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0 && this.waveIndex < this.spec.scatterChase.length - 1) {
        this.waveIndex++;
        this.waveTimer = this.spec.scatterChase[this.waveIndex];
        this.globalMode = this.waveIndex % 2 === 0 ? 'SCATTER' : 'CHASE';
        for (const g of this.ghosts) {
          g.queueReverse();
        }
      }
    }

    if (this.fruit) {
      this.fruit.timer -= dt;
      if (this.fruit.timer <= 0) {
        this.fruit = null;
        this.emit('fruitExpired');
      }
    }

    this.dotIdleTimer += dt;
  }

  updateJumpPhysics(dt) {
    const p = this.pacman;

    if (p.jumpCooldown > 0) {
      p.jumpCooldown = Math.max(0, p.jumpCooldown - dt);
    }

    // Smoothly relax squash/stretch spring back toward 0
    p.squash *= Math.exp(-14 * dt);
    if (Math.abs(p.squash) < 0.002) p.squash = 0;

    if (p.jumpPhase === 'ground') {
      p.z = 0;
      p.vz = 0;
      return;
    }

    p.vz -= JUMP_GRAVITY * dt;
    p.z += p.vz * dt;

    if (p.z <= 0) {
      p.z = 0;
      if (p.jumpPhase === 'air') {
        // Primary touchdown: trigger subtle springy bounce + soft landing squash!
        p.jumpPhase = 'bounce';
        p.vz = BOUNCE_VELOCITY;
        p.squash = -0.22;
        this.emit('pacmanLand', { x: p.x, y: p.y, primary: true });
      } else {
        // Settle cleanly back on the ground after the subtle bounce
        p.jumpPhase = 'ground';
        p.vz = 0;
        p.squash = -0.07;
        p.jumpCooldown = JUMP_COOLDOWN;
        p.jumpedGhosts.clear();
        this.emit('pacmanLand', { x: p.x, y: p.y, primary: false });
      }
    }
  }

  updatePacman(dt) {
    const p = this.pacman;
    this.updateJumpPhysics(dt);

    const speedFactor = this.frightTimer > 0 ? this.spec.pacFrightSpeed : this.spec.pacSpeed;
    const step = BASE_SPEED * speedFactor * dt;

    // 1. Instant 180-degree reversal anywhere in a corridor (zero latency!)
    if (p.nextDir !== DIR.NONE && p.nextDir === oppositeDir(p.dir)) {
      p.dir = p.nextDir;
      p.facing = p.dir;
      p.moving = true;
    }

    // 2. Ultra-snappy Arcade Pre-Cornering:
    // Accepts perpendicular turns up to 0.48 tiles early AND smoothly cuts the corner!
    if (p.nextDir !== DIR.NONE && p.nextDir !== p.dir) {
      const cx = Math.round(p.x);
      const cy = Math.round(p.y);
      const alignDist = p.nextDir.x !== 0 ? Math.abs(p.y - cy) : Math.abs(p.x - cx);
      const alongDist = p.nextDir.x !== 0 ? Math.abs(p.x - cx) : Math.abs(p.y - cy);

      if (alignDist <= 0.48 && alongDist <= 0.48 && this.maze.isWalkableForPacman(cx + p.nextDir.x, cy + p.nextDir.y)) {
        // Carry leftover cornering progress straight into the new direction!
        if (p.nextDir.x !== 0) {
          p.y = cy;
        } else {
          p.x = cx;
        }
        p.dir = p.nextDir;
        p.facing = p.dir;
        p.moving = true;
      } else if (p.moving) {
        // Also check if crossing the center of the next tile during THIS frame opens the queued turn
        const lookX = Math.round(p.x + p.dir.x * step);
        const lookY = Math.round(p.y + p.dir.y * step);
        if (
          (lookX !== cx || lookY !== cy) &&
          this.maze.isWalkableForPacman(lookX + p.nextDir.x, lookY + p.nextDir.y)
        ) {
          p.x = lookX;
          p.y = lookY;
          p.dir = p.nextDir;
          p.facing = p.dir;
          p.moving = true;
        }
      }
    }

    if (p.dir === DIR.NONE) {
      p.moving = false;
      return;
    }

    // 3. Move along current direction (Walls ALWAYS block movement — cannot jump over walls!)
    const prevX = p.x;
    const prevY = p.y;
    const nextX = p.x + p.dir.x * step;
    const nextY = p.y + p.dir.y * step;

    const curCol = Math.round(p.x);
    const curRow = Math.round(p.y);

    // Fast lane centering for crisp corridor feel
    if (p.dir.x !== 0) p.y += (curRow - p.y) * Math.min(1, dt * 32);
    if (p.dir.y !== 0) p.x += (curCol - p.x) * Math.min(1, dt * 32);

    const aheadCol = curCol + p.dir.x;
    const aheadRow = curRow + p.dir.y;
    const canContinue = this.maze.isWalkableForPacman(aheadCol, aheadRow);

    if (!canContinue) {
      if (p.dir.x > 0 && nextX >= curCol) {
        p.x = curCol;
        p.moving = false;
      } else if (p.dir.x < 0 && nextX <= curCol) {
        p.x = curCol;
        p.moving = false;
      } else if (p.dir.y > 0 && nextY >= curRow) {
        p.y = curRow;
        p.moving = false;
      } else if (p.dir.y < 0 && nextY <= curRow) {
        p.y = curRow;
        p.moving = false;
      } else {
        p.x = nextX;
        p.y = nextY;
        p.moving = true;
      }
    } else {
      p.x = nextX;
      p.y = nextY;
      p.moving = true;
    }

    // Warp tunnel wrap on row 14
    if (Math.round(p.y) === TUNNEL_ROW) {
      if (p.x < -0.5) {
        p.x = COLS - 0.5;
        this.emit('warp', { side: 'left', x: p.x, y: p.y });
      } else if (p.x > COLS - 0.5) {
        p.x = -0.5;
        this.emit('warp', { side: 'right', x: p.x, y: p.y });
      }
    }

    if (p.moving && (Math.abs(p.x - prevX) > 0.0001 || Math.abs(p.y - prevY) > 0.0001)) {
      p.mouthPhase += dt * 19.5;
    }

    // Only eat floor pellets & fruits when near the ground (authentic Pac-Mania jump behavior!)
    if (p.z < 0.52) {
      const eatCol = Math.round(p.x);
      const eatRow = Math.round(p.y);
      if (Math.abs(p.x - eatCol) < 0.44 && Math.abs(p.y - eatRow) < 0.44) {
        const eaten = this.maze.eatAt(eatCol, eatRow);
        if (eaten === TILE.DOT) {
          this.dotIdleTimer = 0;
          this.wakaToggle = !this.wakaToggle;
          this.addScore(SCORE.DOT);
          this.onDotEaten();
          this.emit('dotEaten', { x: eatCol, y: eatRow, toggle: this.wakaToggle });
        } else if (eaten === TILE.POWER) {
          this.dotIdleTimer = 0;
          this.addScore(SCORE.POWER);
          this.activateFrightened();
          this.onDotEaten();
          this.emit('powerPellet', { x: eatCol, y: eatRow, duration: this.frightDuration });
        }
      }

      if (this.fruit) {
        const dist = Math.hypot(p.x - this.fruit.x, p.y - this.fruit.y);
        if (dist < 0.72) {
          const info = this.fruit;
          this.fruit = null;
          this.addScore(info.points);
          this.emit('fruitEaten', { ...info });
        }
      }
    }
  }

  onDotEaten() {
    // Authentic 1980 Namco ghost-house dot counting (global after life loss, personal otherwise)
    if (this.useGlobalDotCounter) {
      this.globalDotCounter++;
      const clyde = this.ghosts.find((ghost) => ghost.id === 'clyde');
      if (this.globalDotCounter === 32 && clyde && clyde.state === GHOST_STATE.HOUSE) {
        this.useGlobalDotCounter = false;
        this.globalDotCounter = 0;
      }
    } else {
      for (const id of ['pinky', 'inky', 'clyde']) {
        const g = this.ghosts.find((ghost) => ghost.id === id);
        if (g && g.state === GHOST_STATE.HOUSE) {
          g.dotCounter++;
          break;
        }
      }
    }

    if (
      (this.maze.dotsEaten === 70 && this.fruitsSpawnedThisLevel < 1) ||
      (this.maze.dotsEaten === 170 && this.fruitsSpawnedThisLevel < 2)
    ) {
      this.fruitsSpawnedThisLevel++;
      const fruitInfo = getFruitForLevel(this.level);
      this.fruit = {
        ...fruitInfo,
        x: FRUIT_POS.x,
        y: FRUIT_POS.y,
        timer: 9.5,
      };
      this.emit('fruitSpawned', { ...this.fruit });
    }

    if (this.maze.dotsRemaining <= 0) {
      if (this.isDemoMode()) {
        this.emit('demoEnded', { reason: 'clear' });
        this.resetDemoRun();
        return;
      }
      this.state = GAME_STATE.LEVEL_CLEAR;
      this.stateTimer = 2.4;
      this.frightTimer = 0;
      this.fruit = null;
      this.emit('levelClear', { level: this.level });
    }
  }

  activateFrightened() {
    this.frightDuration = this.spec.frightTime;
    this.frightTimer = this.spec.frightTime;
    this.frightCombo = 0;
    for (const g of this.ghosts) {
      g.setFrightened(this.spec.frightTime);
    }
  }

  updateHouseRelease() {
    const releaseOrder = ['pinky', 'inky', 'clyde'];
    const idleForceTime = this.level >= 5 ? 3.0 : 4.0;
    const limits = getGhostHouseDotLimits(this.level);

    for (const id of releaseOrder) {
      const g = this.ghosts.find((ghost) => ghost.id === id);
      if (!g || g.state !== GHOST_STATE.HOUSE) continue;

      const hitIdle = this.dotIdleTimer >= idleForceTime;
      let shouldRelease = hitIdle;

      if (!shouldRelease) {
        if (this.useGlobalDotCounter) {
          if (id === 'pinky') shouldRelease = this.globalDotCounter >= 7;
          else if (id === 'inky') shouldRelease = this.globalDotCounter >= 17;
          else if (id === 'clyde') shouldRelease = this.globalDotCounter >= 32;
        } else {
          shouldRelease = g.dotCounter >= (limits[id] ?? 0);
        }
      }

      if (shouldRelease) {
        g.state = GHOST_STATE.EXITING;
        if (id === 'clyde') {
          this.elroySuspended = false;
        }
        if (hitIdle) {
          this.dotIdleTimer = 0;
        }
      }
      break;
    }
  }

  updateGhosts(dt) {
    const blinky = this.ghosts[0];
    const elroy = this.getElroyLevel();
    const isGlobalFright = this.frightTimer > 0;
    const flash = this.isFrightFlashing();

    for (const g of this.ghosts) {
      g.frightenedFlash = flash;
      g.update(dt, this.maze, this.pacman, blinky, this.globalMode, this.spec, elroy, isGlobalFright);
    }
  }

  checkCollisions() {
    const p = this.pacman;
    for (const g of this.ghosts) {
      if (
        g.state === GHOST_STATE.EATEN ||
        g.state === GHOST_STATE.ENTERING ||
        g.state === GHOST_STATE.HOUSE ||
        g.state === GHOST_STATE.EXITING
      ) {
        continue;
      }

      const dist = Math.hypot(p.x - g.x, p.y - g.y);

      // Well-timed jump clears ghosts cleanly!
      if (p.z >= GHOST_CLEAR_HEIGHT) {
        if (dist < 0.78 && g.state === GHOST_STATE.ACTIVE && !p.jumpedGhosts.has(g.id)) {
          p.jumpedGhosts.add(g.id);
          this.addScore(SCORE.JUMP_BONUS);
          this.emit('ghostJumped', {
            ghost: g,
            points: SCORE.JUMP_BONUS,
            x: g.x,
            y: g.y,
          });
        }
        continue;
      }

      if (dist < 0.62) {
        if (g.state === GHOST_STATE.FRIGHTENED) {
          this.frightCombo++;
          const pts = SCORE.GHOST_BASE * Math.pow(2, Math.min(this.frightCombo - 1, 3));
          this.addScore(pts);
          g.state = GHOST_STATE.EATEN;
          g.lastTileKey = '';
          this.lastEatenGhostId = g.id;
          if (!this.isDemoMode()) {
            this.state = GAME_STATE.GHOST_EATEN_PAUSE;
            this.stateTimer = 0.68;
          }
          this.emit('ghostEaten', {
            ghost: g,
            points: pts,
            combo: this.frightCombo,
            x: g.x,
            y: g.y,
          });
          return;
        } else if (g.state === GHOST_STATE.ACTIVE) {
          if (this.isDemoMode()) {
            this.emit('demoEnded', { reason: 'caught' });
            this.resetDemoRun();
            return;
          }
          this.state = GAME_STATE.DYING;
          this.stateTimer = 1.55;
          this.pacman.deathProgress = 0;
          this.frightTimer = 0;
          this.emit('pacmanDied', { x: p.x, y: p.y, killer: g.id });
          return;
        }
      }
    }
  }
}
