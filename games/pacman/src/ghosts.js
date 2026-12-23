import {
  BASE_SPEED,
  COLS,
  DIR,
  DIR_PRIORITY,
  FRIGHT_CLOCKWISE_DIRS,
  GHOST_CONFIGS,
  HOUSE_CENTER,
  HOUSE_EXIT,
  NO_UP_TILES,
  TUNNEL_ROW,
  oppositeDir,
} from './constants.js';

export const GHOST_STATE = {
  HOUSE: 'HOUSE',
  EXITING: 'EXITING',
  ACTIVE: 'ACTIVE',
  FRIGHTENED: 'FRIGHTENED',
  EATEN: 'EATEN',
  ENTERING: 'ENTERING',
};

export class Ghost {
  constructor(config) {
    this.config = config;
    this.id = config.id;
    this.name = config.name;
    this.color = config.color;
    this.glowColor = config.glowColor;
    this.dotCounter = 0;
    this.reset();
  }

  resetDotCounter() {
    this.dotCounter = 0;
  }

  reset() {
    this.x = this.config.startPos.x;
    this.y = this.config.startPos.y;
    this.dir = this.config.startDir;
    this.state = this.config.startInHouse ? GHOST_STATE.HOUSE : GHOST_STATE.ACTIVE;
    this.reverseQueued = false;
    this.lastTileKey = '';
    this.frightenedFlash = false;
    this.frightenedInHouse = false;
    this.animTime = Math.random() * 10;
    this.bobDir = this.config.startDir === DIR.DOWN ? 1 : -1;
    this.houseDots = 0;
  }

  queueReverse() {
    if (this.state === GHOST_STATE.ACTIVE || this.state === GHOST_STATE.FRIGHTENED) {
      this.reverseQueued = true;
    }
  }

  setFrightened(frightDuration) {
    if (this.state === GHOST_STATE.EATEN || this.state === GHOST_STATE.ENTERING) return;
    if (frightDuration <= 0) {
      // High levels: no blue time, ghosts still queue a reversal at next tile center!
      this.queueReverse();
      return;
    }
    if (this.state === GHOST_STATE.ACTIVE) {
      this.state = GHOST_STATE.FRIGHTENED;
      this.reverseQueued = true;
    } else if (this.state === GHOST_STATE.FRIGHTENED) {
      this.reverseQueued = true;
    } else if (this.state === GHOST_STATE.HOUSE || this.state === GHOST_STATE.EXITING) {
      // Ghosts already inside/exiting the house stay frightened until the energizer expires
      this.frightenedInHouse = true;
    }
  }

  getTargetTile(pacman, blinky, globalMode, elroyLevel) {
    if (this.state === GHOST_STATE.EATEN) {
      return { x: 13, y: 11 };
    }

    // Cruise Elroy: Blinky ignores scatter mode once dots are low!
    const useScatter = globalMode === 'SCATTER' && !(this.id === 'blinky' && elroyLevel > 0);
    if (useScatter) {
      return this.config.scatterTarget;
    }

    const px = Math.round(pacman.x);
    const py = Math.round(pacman.y);
    const dx = pacman.facing.x;
    const dy = pacman.facing.y;

    switch (this.id) {
      case 'blinky':
        return { x: px, y: py };

      case 'pinky': {
        // Authentic 1980 arcade Pinky targeting (including the famous upward-left overflow quirk!)
        let tx = px + dx * 4;
        let ty = py + dy * 4;
        if (pacman.facing === DIR.UP) {
          tx -= 4;
        }
        return { x: tx, y: ty };
      }

      case 'inky': {
        let pivX = px + dx * 2;
        let pivY = py + dy * 2;
        if (pacman.facing === DIR.UP) {
          pivX -= 2;
        }
        const bx = Math.round(blinky.x);
        const by = Math.round(blinky.y);
        return {
          x: 2 * pivX - bx,
          y: 2 * pivY - by,
        };
      }

      case 'clyde': {
        // Authentic integer-tile Euclidean distance check (> 8 tiles -> chase Pac-Man, else scatter corner)
        const gx = Math.round(this.x);
        const gy = Math.round(this.y);
        const distSq = (gx - px) ** 2 + (gy - py) ** 2;
        if (distSq > 64) {
          return { x: px, y: py };
        }
        return this.config.scatterTarget;
      }

      default:
        return { x: px, y: py };
    }
  }

  getSpeed(maze, spec, elroyLevel) {
    if (this.state === GHOST_STATE.EATEN || this.state === GHOST_STATE.ENTERING) {
      return BASE_SPEED * 1.85;
    }
    if (this.state === GHOST_STATE.HOUSE || this.state === GHOST_STATE.EXITING) {
      return BASE_SPEED * 0.45;
    }
    const col = Math.round(this.x);
    const row = Math.round(this.y);
    if (maze.isTunnel(col, row)) {
      return BASE_SPEED * spec.ghostTunnelSpeed;
    }
    if (this.state === GHOST_STATE.FRIGHTENED) {
      return BASE_SPEED * spec.ghostFrightSpeed;
    }
    if (this.id === 'blinky') {
      if (elroyLevel === 2) return BASE_SPEED * spec.elroy2Speed;
      if (elroyLevel === 1) return BASE_SPEED * spec.elroy1Speed;
    }
    return BASE_SPEED * spec.ghostSpeed;
  }

  update(dt, maze, pacman, blinky, globalMode, spec, elroyLevel, isGlobalFrightened) {
    this.animTime += dt;
    const speed = this.getSpeed(maze, spec, elroyLevel);
    const step = speed * dt;

    // 1. Bobbing inside ghost house
    if (this.state === GHOST_STATE.HOUSE) {
      this.y += this.bobDir * step * 0.7;
      if (this.y > 14.42) {
        this.y = 14.42;
        this.bobDir = -1;
        this.dir = DIR.UP;
      } else if (this.y < 13.58) {
        this.y = 13.58;
        this.bobDir = 1;
        this.dir = DIR.DOWN;
      }
      return;
    }

    // 2. Exiting ghost house to (13.5, 11)
    if (this.state === GHOST_STATE.EXITING) {
      const cx = HOUSE_EXIT.x;
      const cy = HOUSE_EXIT.y;
      if (Math.abs(this.x - cx) > 0.05) {
        const s = Math.sign(cx - this.x);
        this.x += s * Math.min(step, Math.abs(cx - this.x));
        this.dir = s > 0 ? DIR.RIGHT : DIR.LEFT;
      } else {
        this.x = cx;
        this.dir = DIR.UP;
        this.y -= Math.min(step, Math.abs(this.y - cy));
        if (this.y <= cy + 0.01) {
          this.y = cy;
          this.dir = DIR.LEFT;
          this.state = (isGlobalFrightened && this.frightenedInHouse)
            ? GHOST_STATE.FRIGHTENED
            : GHOST_STATE.ACTIVE;
          this.frightenedInHouse = false;
          this.lastTileKey = '';
          this.reverseQueued = false;
        }
      }
      return;
    }

    // 3. Entering ghost house (eyes descending back home)
    if (this.state === GHOST_STATE.ENTERING) {
      const hx = this.config.homePos.x;
      const hy = this.config.homePos.y;
      if (this.y < HOUSE_CENTER.y - 0.04) {
        this.x = HOUSE_EXIT.x;
        this.dir = DIR.DOWN;
        this.y += Math.min(step, HOUSE_CENTER.y - this.y);
      } else if (Math.abs(this.x - hx) > 0.05) {
        this.y = hy;
        const s = Math.sign(hx - this.x);
        this.x += s * Math.min(step, Math.abs(hx - this.x));
        this.dir = s > 0 ? DIR.RIGHT : DIR.LEFT;
      } else {
        this.x = hx;
        this.y = hy;
        // Revive immediately and exit house (always ACTIVE even if same energizer is still running!)
        this.state = GHOST_STATE.EXITING;
        this.frightenedInHouse = false;
        this.lastTileKey = '';
        this.reverseQueued = false;
      }
      return;
    }

    // 4. Eaten eyes arriving above ghost house door
    if (this.state === GHOST_STATE.EATEN) {
      if (Math.abs(this.x - HOUSE_EXIT.x) < 0.25 && Math.abs(this.y - HOUSE_EXIT.y) < 0.25) {
        this.x = HOUSE_EXIT.x;
        this.y = HOUSE_EXIT.y;
        this.state = GHOST_STATE.ENTERING;
        this.dir = DIR.DOWN;
        return;
      }
    }

    // 5. Grid-locked corridor movement with authentic tile-center decision & reversal
    this.moveOnGrid(step, maze, pacman, blinky, globalMode, elroyLevel);
  }

  moveOnGrid(step, maze, pacman, blinky, globalMode, elroyLevel) {
    let remaining = step;
    let safety = 0;

    while (remaining > 0.0001 && safety++ < 4) {
      const curCol = Math.round(this.x);
      const curRow = Math.round(this.y);

      // Compute distance to next tile center along movement axis
      let distToCenter = 0;
      if (this.dir.x !== 0) {
        const nextCenter = this.dir.x > 0
          ? (this.x < curCol ? curCol : curCol + 1)
          : (this.x > curCol ? curCol : curCol - 1);
        distToCenter = Math.abs(nextCenter - this.x);
        this.y = curRow; // Keep perfectly centered on corridor lane
      } else if (this.dir.y !== 0) {
        const nextCenter = this.dir.y > 0
          ? (this.y < curRow ? curRow : curRow + 1)
          : (this.y > curRow ? curRow : curRow - 1);
        distToCenter = Math.abs(nextCenter - this.y);
        this.x = curCol;
      }

      if (remaining >= distToCenter && distToCenter > 0.00001) {
        this.x += this.dir.x * distToCenter;
        this.y += this.dir.y * distToCenter;
        remaining -= distToCenter;

        // Snap precisely to tile center
        const cx = Math.round(this.x);
        const cy = Math.round(this.y);
        this.x = cx;
        this.y = cy;

        // Tunnel wrap check
        if (cy === TUNNEL_ROW) {
          if (this.x < -0.5) {
            this.x = COLS - 0.5;
            this.lastTileKey = '';
            continue;
          } else if (this.x > COLS - 0.5) {
            this.x = -0.5;
            this.lastTileKey = '';
            continue;
          }
        }

        // Choose next direction at this tile center
        this.chooseDirectionAt(cx, cy, maze, pacman, blinky, globalMode, elroyLevel);
      } else {
        this.x += this.dir.x * remaining;
        this.y += this.dir.y * remaining;
        remaining = 0;

        // Tunnel wrap check
        if (Math.round(this.y) === TUNNEL_ROW) {
          if (this.x < -0.5) {
            this.x += COLS;
            this.lastTileKey = '';
          } else if (this.x > COLS - 0.5) {
            this.x -= COLS;
            this.lastTileKey = '';
          }
        }
      }
    }
  }

  chooseDirectionAt(col, row, maze, pacman, blinky, globalMode, elroyLevel) {
    const key = `${col},${row}`;
    if (this.lastTileKey === key) return;
    this.lastTileKey = key;

    const opp = oppositeDir(this.dir);

    // Authentic 1980 arcade behavior: queued reversals execute cleanly upon entering the next tile center
    if (this.reverseQueued) {
      this.reverseQueued = false;
      if (this.state === GHOST_STATE.ACTIVE || this.state === GHOST_STATE.FRIGHTENED) {
        if (maze.isWalkableForGhost(col + opp.x, row + opp.y, false)) {
          this.dir = opp;
          return;
        }
      }
    }

    // Authentic frightened-mode PRNG pick with clockwise fallback (UP -> RIGHT -> DOWN -> LEFT), ignoring red zones
    if (this.state === GHOST_STATE.FRIGHTENED) {
      const startIdx = Math.floor(Math.random() * 4);
      for (let i = 0; i < 4; i++) {
        const d = FRIGHT_CLOCKWISE_DIRS[(startIdx + i) % 4];
        if (d === opp) continue;
        if (maze.isWalkableForGhost(col + d.x, row + d.y, false)) {
          this.dir = d;
          return;
        }
      }
      if (maze.isWalkableForGhost(col + opp.x, row + opp.y, false)) {
        this.dir = opp;
      }
      return;
    }

    // Authentic red-zone restriction applies ONLY during Scatter / Chase (ACTIVE), not Frightened or Eaten
    const forbidUp = this.state === GHOST_STATE.ACTIVE && NO_UP_TILES.has(key);

    const candidates = [];
    for (const d of DIR_PRIORITY) {
      if (d === opp) continue;
      if (forbidUp && d === DIR.UP) continue;
      const nx = col + d.x;
      const ny = row + d.y;
      if (maze.isWalkableForGhost(nx, ny, false)) {
        candidates.push(d);
      }
    }

    if (candidates.length === 0) {
      // Dead-end fallback (should never happen in classic Pac-Man maze, safe guard)
      if (maze.isWalkableForGhost(col + opp.x, row + opp.y, false)) {
        this.dir = opp;
      }
      return;
    }

    if (candidates.length === 1) {
      this.dir = candidates[0];
      return;
    }

    const target = this.getTargetTile(pacman, blinky, globalMode, elroyLevel);
    let bestDir = candidates[0];
    let bestDistSq = Infinity;

    for (const d of candidates) {
      const nx = col + d.x;
      const ny = row + d.y;
      const distSq = (nx - target.x) ** 2 + (ny - target.y) ** 2;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestDir = d;
      }
    }

    this.dir = bestDir;
  }
}

export function createGhosts() {
  return GHOST_CONFIGS.map((cfg) => new Ghost(cfg));
}
