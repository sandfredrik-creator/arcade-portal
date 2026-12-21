import { BM_COLS, BM_DIR, BM_DIRS, BM_ROWS, BM_TILE, POWERUP } from './constants.js';

// Smart Tactical Bomberman AI:
// 1. Builds a live danger grid of every active bomb's blast cross (including chain reactions) & active flames.
// 2. Always prioritizes escaping danger tiles via BFS shortest path to safety.
// 3. Before dropping a bomb, runs a simulated BFS escape check so bots never trap themselves!
// 4. Hunts visible power-ups (avoids Skull curses!), bombs soft blocks, and traps nearby rivals.

export class BombermanAI {
  constructor() {
    this.thinkTimers = new Map();
    this.plans = new Map(); // botId -> { dir, wantBomb, wantRemote }
  }

  reset() {
    this.thinkTimers.clear();
    this.plans.clear();
  }

  buildDangerGrid(engine) {
    // 0 = safe, 1 = bomb blast danger, 2 = imminent/active flame
    const danger = new Uint8Array(BM_COLS * BM_ROWS);

    for (const f of engine.flames) {
      if (f.x >= 0 && f.x < BM_COLS && f.y >= 0 && f.y < BM_ROWS) {
        danger[f.y * BM_COLS + f.x] = 2;
      }
    }

    for (const b of engine.bombs) {
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      const sev = b.timer < 0.75 ? 2 : 1;
      this.markBombDanger(engine, danger, bx, by, b.range, b.pierce, sev);
    }

    // Mark next 4 sudden-death drop tiles as danger so bots evacuate the perimeter!
    if (engine.suddenDeathActive && engine.sdSpiral) {
      for (let i = 0; i < 6; i++) {
        const idx = engine.sdIndex + i;
        if (idx < engine.sdSpiral.length) {
          const t = engine.sdSpiral[idx];
          danger[t.y * BM_COLS + t.x] = 2;
        }
      }
    }

    return danger;
  }

  markBombDanger(engine, danger, bx, by, range, pierce, sev) {
    if (bx >= 0 && bx < BM_COLS && by >= 0 && by < BM_ROWS) {
      danger[by * BM_COLS + bx] = Math.max(danger[by * BM_COLS + bx], sev);
    }
    for (const d of BM_DIRS) {
      for (let step = 1; step <= range; step++) {
        const nx = bx + d.x * step;
        const ny = by + d.y * step;
        if (nx < 0 || nx >= BM_COLS || ny < 0 || ny >= BM_ROWS) break;
        const t = engine.grid[ny][nx];
        if (t === BM_TILE.HARD) break;
        danger[ny * BM_COLS + nx] = Math.max(danger[ny * BM_COLS + nx], sev);
        if (t === BM_TILE.SOFT && !pierce) break;
      }
    }
  }

  isTilePassableForBot(engine, x, y, startX, startY) {
    if (x < 0 || x >= BM_COLS || y < 0 || y >= BM_ROWS) return false;
    if (engine.grid[y][x] !== BM_TILE.EMPTY) return false;
    // Allow stepping off the bomb tile we are currently standing on
    if (x === startX && y === startY) return true;
    return !engine.hasBombAt(x, y);
  }

  bfsEscape(engine, danger, sx, sy, maxDepth = 10) {
    const visited = new Uint8Array(BM_COLS * BM_ROWS);
    const queue = [{ x: sx, y: sy, firstDir: BM_DIR.NONE, dist: 0 }];
    visited[sy * BM_COLS + sx] = 1;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.dist > 0 && danger[cur.y * BM_COLS + cur.x] === 0) {
        return { safe: true, dir: cur.firstDir, dist: cur.dist };
      }
      if (cur.dist >= maxDepth) continue;

      // Shuffle neighbor order slightly so bots look organic & don't circle predictably
      const startOff = Math.floor(Math.random() * 4);
      for (let i = 0; i < 4; i++) {
        const d = BM_DIRS[(startOff + i) % 4];
        const nx = cur.x + d.x;
        const ny = cur.y + d.y;
        if (nx < 0 || nx >= BM_COLS || ny < 0 || ny >= BM_ROWS) continue;
        const k = ny * BM_COLS + nx;
        if (visited[k]) continue;
        if (!this.isTilePassableForBot(engine, nx, ny, sx, sy)) continue;
        // Don't walk straight into active burning flames
        if (engine.hasActiveFlameAt(nx, ny)) continue;
        visited[k] = 1;
        queue.push({
          x: nx,
          y: ny,
          firstDir: cur.firstDir === BM_DIR.NONE ? d : cur.firstDir,
          dist: cur.dist + 1,
        });
      }
    }
    return { safe: false, dir: BM_DIR.NONE, dist: Infinity };
  }

  canSafelyPlaceBomb(engine, danger, bot, bx, by) {
    if (bot.activeBombs >= bot.maxBombs) return false;
    if (engine.hasBombAt(bx, by)) return false;

    const simDanger = new Uint8Array(danger);
    this.markBombDanger(engine, simDanger, bx, by, bot.fireRange, bot.hasPierce, 1);

    // Check if there is a safe tile reachable from (bx, by) without walking through the new bomb
    const visited = new Uint8Array(BM_COLS * BM_ROWS);
    const queue = [{ x: bx, y: by, dist: 0 }];
    visited[by * BM_COLS + bx] = 1;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.dist > 0 && simDanger[cur.y * BM_COLS + cur.x] === 0) {
        return true;
      }
      if (cur.dist >= 6) continue;
      for (const d of BM_DIRS) {
        const nx = cur.x + d.x;
        const ny = cur.y + d.y;
        if (nx < 0 || nx >= BM_COLS || ny < 0 || ny >= BM_ROWS) continue;
        const k = ny * BM_COLS + nx;
        if (visited[k]) continue;
        if (engine.grid[ny][nx] !== BM_TILE.EMPTY) continue;
        if (engine.hasBombAt(nx, ny) || engine.hasActiveFlameAt(nx, ny)) continue;
        visited[k] = 1;
        queue.push({ x: nx, y: ny, dist: cur.dist + 1 });
      }
    }
    return false;
  }

  bfsToGoal(engine, danger, sx, sy, goalFn, maxDepth = 14) {
    const visited = new Uint8Array(BM_COLS * BM_ROWS);
    const queue = [{ x: sx, y: sy, firstDir: BM_DIR.NONE, dist: 0 }];
    visited[sy * BM_COLS + sx] = 1;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.dist > 0 && goalFn(cur.x, cur.y)) {
        return { found: true, dir: cur.firstDir, dist: cur.dist, x: cur.x, y: cur.y };
      }
      if (cur.dist >= maxDepth) continue;

      for (const d of BM_DIRS) {
        const nx = cur.x + d.x;
        const ny = cur.y + d.y;
        if (nx < 0 || nx >= BM_COLS || ny < 0 || ny >= BM_ROWS) continue;
        const k = ny * BM_COLS + nx;
        if (visited[k]) continue;
        if (!this.isTilePassableForBot(engine, nx, ny, sx, sy)) continue;
        // Stay out of blast zones when wandering/hunting
        if (danger[k] > 0) continue;
        visited[k] = 1;
        queue.push({
          x: nx,
          y: ny,
          firstDir: cur.firstDir === BM_DIR.NONE ? d : cur.firstDir,
          dist: cur.dist + 1,
        });
      }
    }
    return { found: false, dir: BM_DIR.NONE, dist: Infinity };
  }

  hasAdjacentSoftOrEnemy(engine, bot, x, y) {
    // Check adjacent soft blocks
    for (const d of BM_DIRS) {
      const nx = x + d.x;
      const ny = y + d.y;
      if (nx >= 0 && nx < BM_COLS && ny >= 0 && ny < BM_ROWS && engine.grid[ny][nx] === BM_TILE.SOFT) {
        return true;
      }
    }
    // Check rival bombermen within CLEAR line-of-sight blast range (don't bomb through hard pillars!)
    for (const other of engine.players) {
      if (!other.alive || other.id === bot.id) continue;
      const ox = Math.round(other.x);
      const oy = Math.round(other.y);
      if (ox === x && Math.abs(oy - y) <= bot.fireRange) {
        if (this.hasClearLine(engine, x, y, ox, oy)) return true;
      } else if (oy === y && Math.abs(ox - x) <= bot.fireRange) {
        if (this.hasClearLine(engine, x, y, ox, oy)) return true;
      }
    }
    return false;
  }

  hasClearLine(engine, x1, y1, x2, y2) {
    const dx = Math.sign(x2 - x1);
    const dy = Math.sign(y2 - y1);
    let cx = x1 + dx;
    let cy = y1 + dy;
    let guard = 0;
    while ((cx !== x2 || cy !== y2) && guard++ < 10) {
      if (engine.grid[cy]?.[cx] === BM_TILE.HARD) return false;
      cx += dx;
      cy += dy;
    }
    return true;
  }

  getInputForBot(engine, bot, dt) {
    const prevT = (this.thinkTimers.get(bot.id) ?? 0) - dt;
    const tx = Math.round(bot.x);
    const ty = Math.round(bot.y);
    const nearCenter = Math.hypot(bot.x - tx, bot.y - ty) < 0.22;

    if (prevT > 0 && !nearCenter && this.plans.has(bot.id)) {
      this.thinkTimers.set(bot.id, prevT);
      const cached = this.plans.get(bot.id);
      return { dir: cached.dir, wantBomb: false, wantRemote: false };
    }

    this.thinkTimers.set(bot.id, 0.14 + Math.random() * 0.06);
    const danger = this.buildDangerGrid(engine);
    const curDanger = danger[ty * BM_COLS + tx];

    let dir = BM_DIR.NONE;
    let wantBomb = false;
    let wantRemote = false;

    // 0. If bot has remote bombs armed and is safely outside all blast zones, trigger when enemy is in range!
    if (bot.hasRemote && curDanger === 0) {
      const myBomb = engine.bombs.find((b) => b.ownerId === bot.id && b.isRemote);
      if (myBomb) {
        const bx = Math.round(myBomb.x);
        const by = Math.round(myBomb.y);
        const enemyInBlast = engine.players.some((o) => {
          if (!o.alive || o.id === bot.id) return false;
          const ox = Math.round(o.x);
          const oy = Math.round(o.y);
          return (ox === bx && Math.abs(oy - by) <= myBomb.range) || (oy === by && Math.abs(ox - bx) <= myBomb.range);
        });
        if (enemyInBlast || myBomb.age > 2.4) {
          wantRemote = true;
        }
      }
    }

    // 1. TOP PRIORITY: Escape danger tiles immediately!
    if (curDanger > 0) {
      const esc = this.bfsEscape(engine, danger, tx, ty, 10);
      if (esc.safe) {
        dir = esc.dir;
      } else {
        // Fallback: pick any passable non-flame tile moving away from nearest bomb
        for (const d of BM_DIRS) {
          const nx = tx + d.x;
          const ny = ty + d.y;
          if (this.isTilePassableForBot(engine, nx, ny, tx, ty) && !engine.hasActiveFlameAt(nx, ny)) {
            dir = d;
            break;
          }
        }
      }
      this.plans.set(bot.id, { dir });
      return { dir, wantBomb: false, wantRemote };
    }

    // 2. If safe and standing right next to a soft block or enemy in line-of-sight -> drop bomb if escape exists!
    if (nearCenter && this.hasAdjacentSoftOrEnemy(engine, bot, tx, ty)) {
      if (this.canSafelyPlaceBomb(engine, danger, bot, tx, ty)) {
        wantBomb = true;
        // Immediately compute escape direction for after dropping!
        const simDanger = new Uint8Array(danger);
        this.markBombDanger(engine, simDanger, tx, ty, bot.fireRange, bot.hasPierce, 1);
        const esc = this.bfsEscape(engine, simDanger, tx, ty, 8);
        dir = esc.safe ? esc.dir : BM_DIR.NONE;
        this.plans.set(bot.id, { dir });
        return { dir, wantBomb, wantRemote };
      }
    }

    // 3. Hunt nearby beneficial power-ups (skip Skull curses!)
    const puSearch = this.bfsToGoal(
      engine,
      danger,
      tx,
      ty,
      (x, y) => engine.powerups.some((p) => p.x === x && p.y === y && p.type !== POWERUP.SKULL),
      10
    );
    if (puSearch.found) {
      dir = puSearch.dir;
      this.plans.set(bot.id, { dir });
      return { dir, wantBomb: false, wantRemote };
    }

    // 4. Seek a tile adjacent to a rival Bomberman or soft block to blast
    const targetSearch = this.bfsToGoal(
      engine,
      danger,
      tx,
      ty,
      (x, y) => this.hasAdjacentSoftOrEnemy(engine, bot, x, y),
      14
    );
    if (targetSearch.found) {
      dir = targetSearch.dir;
      this.plans.set(bot.id, { dir });
      return { dir, wantBomb: false, wantRemote };
    }

    // 5. Endgame aggression: if few soft blocks remain, hunt directly toward nearest living rival!
    let nearestEnemy = null;
    let nearestDist = Infinity;
    for (const other of engine.players) {
      if (!other.alive || other.id === bot.id) continue;
      const d = Math.hypot(other.x - tx, other.y - ty);
      if (d < nearestDist) {
        nearestDist = d;
        nearestEnemy = other;
      }
    }
    if (nearestEnemy) {
      const ex = Math.round(nearestEnemy.x);
      const ey = Math.round(nearestEnemy.y);
      const chase = this.bfsToGoal(
        engine,
        danger,
        tx,
        ty,
        (x, y) => Math.abs(x - ex) + Math.abs(y - ey) <= 2,
        16
      );
      if (chase.found) {
        dir = chase.dir;
        this.plans.set(bot.id, { dir });
        return { dir, wantBomb: false, wantRemote };
      }
    }

    // 6. Fallback: drift safely toward arena center (especially helpful in Sudden Death!)
    const cx = Math.floor(BM_COLS / 2);
    const cy = Math.floor(BM_ROWS / 2);
    const centerSearch = this.bfsToGoal(
      engine,
      danger,
      tx,
      ty,
      (x, y) => Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2,
      14
    );
    if (centerSearch.found) {
      dir = centerSearch.dir;
    }

    this.plans.set(bot.id, { dir });
    return { dir, wantBomb, wantRemote };
  }
}
