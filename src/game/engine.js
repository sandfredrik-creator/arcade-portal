import {
  BASE_SPEED,
  COLS,
  DIR,
  FRUIT_POS,
  GAME_STATE,
  PACMAN_START,
  SCORE,
  TILE,
  TUNNEL_ROW,
  getFruitForLevel,
  getLevelSpec,
  oppositeDir,
} from './constants.js';
import { Maze } from './maze.js';
import { GHOST_STATE, createGhosts } from './ghosts.js';

const HIGH_SCORE_KEY = 'iso_pacman_3d_highscore_v1';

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
    this.state = GAME_STATE.TITLE;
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
    this.wakaToggle = false;

    this.fruit = null; // { ...fruitInfo, x, y, timer }
    this.fruitsSpawnedThisLevel = 0;
    this.lastEatenGhostId = null;

    this.pacman = {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: DIR.LEFT,
      facing: DIR.LEFT,
      nextDir: DIR.NONE,
      moving: false,
      mouthPhase: 0,
      deathProgress: 0,
    };

    this.resetPositions();
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
  }

  emit(event, payload = {}) {
    const fns = this.listeners.get(event);
    if (!fns) return;
    for (const fn of fns) fn(payload);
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
      // Ignore storage errors in private browsing
    }
  }

  addScore(points) {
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
    this.resetWaveTimers();
    this.resetPositions();
    this.state = GAME_STATE.READY;
    this.stateTimer = 2.6;
    this.emit('gameStart', { level: this.level });
    this.emit('mazeReset', { level: this.level });
  }

  startNextLevel() {
    this.level++;
    this.spec = getLevelSpec(this.level);
    this.maze.reset();
    this.fruitsSpawnedThisLevel = 0;
    this.fruit = null;
    this.resetWaveTimers();
    this.resetPositions();
    this.state = GAME_STATE.READY;
    this.stateTimer = 2.0;
    this.emit('mazeReset', { level: this.level });
    this.emit('levelStart', { level: this.level });
  }

  resetWaveTimers() {
    this.waveIndex = 0;
    this.waveTimer = this.spec.scatterChase[0];
    this.globalMode = 'SCATTER';
  }

  resetPositions() {
    this.pacman.x = PACMAN_START.x;
    this.pacman.y = PACMAN_START.y;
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
    this.pacman.nextDir = dir;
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
    // Clamp large frame jumps (e.g. tab switch)
    const clampedDt = Math.min(dt, 0.05);

    if (this.state === GAME_STATE.TITLE || this.state === GAME_STATE.PAUSED || this.state === GAME_STATE.GAME_OVER) {
      // Gently animate ghosts on title screen
      if (this.state === GAME_STATE.TITLE) {
        for (const g of this.ghosts) g.animTime += clampedDt;
      }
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
      this.pacman.deathProgress = Math.min(1, 1 - this.stateTimer / 1.55);
      if (this.stateTimer <= 0) {
        this.lives--;
        if (this.lives <= 0) {
          this.state = GAME_STATE.GAME_OVER;
          this.emit('gameOver', { score: this.score, highScore: this.highScore });
        } else {
          this.fruit = null;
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

  updateTimers(dt) {
    // Frightened timer pauses scatter/chase wave clock (authentic arcade rule!)
    if (this.frightTimer > 0) {
      this.frightTimer -= dt;
      if (this.frightTimer <= 0) {
        this.frightTimer = 0;
        this.frightCombo = 0;
        for (const g of this.ghosts) {
          if (g.state === GHOST_STATE.FRIGHTENED) {
            g.state = GHOST_STATE.ACTIVE;
          }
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

    // Bonus fruit lifetime
    if (this.fruit) {
      this.fruit.timer -= dt;
      if (this.fruit.timer <= 0) {
        this.fruit = null;
        this.emit('fruitExpired');
      }
    }

    this.dotIdleTimer += dt;
  }

  updatePacman(dt) {
    const p = this.pacman;
    const speedFactor = this.frightTimer > 0 ? this.spec.pacFrightSpeed : this.spec.pacSpeed;
    const step = BASE_SPEED * speedFactor * dt;

    // Allow immediate 180-degree reversal at any time
    if (p.nextDir !== DIR.NONE && p.nextDir === oppositeDir(p.dir)) {
      p.dir = p.nextDir;
      p.facing = p.dir;
      p.moving = true;
    }

    // Attempt perpendicular turn (with generous arcade cornering window!)
    if (p.nextDir !== DIR.NONE && p.nextDir !== p.dir) {
      const cx = Math.round(p.x);
      const cy = Math.round(p.y);
      const alignDist = p.nextDir.x !== 0 ? Math.abs(p.y - cy) : Math.abs(p.x - cx);
      const alongDist = p.nextDir.x !== 0 ? Math.abs(p.x - cx) : Math.abs(p.y - cy);

      if (alignDist <= 0.36 && alongDist <= 0.38) {
        if (this.maze.isWalkableForPacman(cx + p.nextDir.x, cy + p.nextDir.y)) {
          // Cornering snap into the new lane
          if (p.nextDir.x !== 0) p.y = cy;
          else p.x = cx;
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

    // Move along current direction
    const prevX = p.x;
    const prevY = p.y;
    const nextX = p.x + p.dir.x * step;
    const nextY = p.y + p.dir.y * step;

    const curCol = Math.round(p.x);
    const curRow = Math.round(p.y);

    // Keep aligned to corridor axis
    if (p.dir.x !== 0) p.y += (curRow - p.y) * Math.min(1, dt * 22);
    if (p.dir.y !== 0) p.x += (curCol - p.x) * Math.min(1, dt * 22);

    // Check wall ahead
    const aheadCol = curCol + p.dir.x;
    const aheadRow = curRow + p.dir.y;
    const canContinue = this.maze.isWalkableForPacman(aheadCol, aheadRow);

    if (!canContinue) {
      // Move up to center of current tile and stop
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

    // Animate mouth chomp when actually moving
    if (p.moving && (Math.abs(p.x - prevX) > 0.0001 || Math.abs(p.y - prevY) > 0.0001)) {
      p.mouthPhase += dt * 19.0;
    }

    // Check pellet consumption at current tile
    const eatCol = Math.round(p.x);
    const eatRow = Math.round(p.y);
    if (Math.abs(p.x - eatCol) < 0.42 && Math.abs(p.y - eatRow) < 0.42) {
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

    // Check bonus fruit pickup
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

  onDotEaten() {
    // Authentic bonus fruit spawns at 70 and 170 dots eaten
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

    // Level clear when all 244 pellets eaten!
    if (this.maze.dotsRemaining <= 0) {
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

  updateHouseRelease(dt) {
    // Release ghosts from the ghost house based on dots eaten or idle timer (authentic fallback)
    const releaseOrder = ['pinky', 'inky', 'clyde'];
    const levelScale = this.level === 1 ? 1 : this.level === 2 ? 0.5 : 0;

    for (const id of releaseOrder) {
      const g = this.ghosts.find((ghost) => ghost.id === id);
      if (!g || g.state !== GHOST_STATE.HOUSE) continue;

      const requiredDots = Math.round(g.config.dotLimit * levelScale);
      const idleForceTime = this.level >= 5 ? 3.0 : 4.0;

      if (this.maze.dotsEaten >= requiredDots || this.dotIdleTimer >= idleForceTime) {
        g.state = GHOST_STATE.EXITING;
        this.dotIdleTimer = 0;
        break; // Release one ghost at a time
      }
      break; // Strict priority order: Pinky -> Inky -> Clyde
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
      if (dist < 0.62) {
        if (g.state === GHOST_STATE.FRIGHTENED) {
          this.frightCombo++;
          const pts = SCORE.GHOST_BASE * Math.pow(2, Math.min(this.frightCombo - 1, 3));
          this.addScore(pts);
          g.state = GHOST_STATE.EATEN;
          g.lastTileKey = '';
          this.lastEatenGhostId = g.id;
          this.state = GAME_STATE.GHOST_EATEN_PAUSE;
          this.stateTimer = 0.68;
          this.emit('ghostEaten', {
            ghost: g,
            points: pts,
            combo: this.frightCombo,
            x: g.x,
            y: g.y,
          });
          return;
        } else if (g.state === GHOST_STATE.ACTIVE) {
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
