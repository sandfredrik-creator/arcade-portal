import { BM_COLS, BM_DIR, BM_DIRS, BM_ROWS, BM_TILE, POWERUP } from './constants.js';

// Smart Tactical Bomberman AI (Step-Locked & Oscillation-Free):
// 1. Builds a live danger grid of every active bomb's blast cross & active flames.
// 2. Always prioritizes escaping danger tiles via deterministic shortest-path BFS.
// 3. Uses strict tile-to-tile step-locking, persistent multi-tile goals, and anti-backtrack memory
//    so bots never vibrate or pace back and forth between adjacent tiles.
// 4. Before dropping a bomb, runs a simulated BFS escape check so bots never trap themselves.
// 5. Holds calmly on a safe tile while waiting for an active bomb fuse when no power-up is nearby.

function hashBotSeed(botId) {
  const s = String(botId || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 4;
}

export class BombermanAI {
  constructor() {
    this.botState = new Map(); // botId -> persistent state
  }

  reset() {
    this.botState.clear();
  }

  getBotState(bot, tx, ty) {
    let st = this.botState.get(bot.id);
    if (!st) {
      st = {
        stepDir: BM_DIR.NONE,
        stepTargetX: null,
        stepTargetY: null,
        goalX: null,
        goalY: null,
        goalKind: null, // 'PU' | 'BOMB' | 'CHASE' | 'CENTER' | null
        prevTileX: tx,
        prevTileY: ty,
        recentTiles: [`${tx},${ty}`],
        lastTileKey: `${tx},${ty}`,
        seed: hashBotSeed(bot.id),
        holdTimer: 0,
      };
      this.botState.set(bot.id, st);
    }
    return st;
  }

  recordTile(st, tx, ty) {
    const key = `${tx},${ty}`;
    if (st.lastTileKey === key) return;
    const parts = st.lastTileKey.split(',');
    st.prevTileX = parseInt(parts[0], 10);
    st.prevTileY = parseInt(parts[1], 10);
    st.lastTileKey = key;
    st.recentTiles.push(key);
    if (st.recentTiles.length > 6) {
      st.recentTiles.shift();
    }
  }

  clearGoal(st) {
    st.goalX = null;
    st.goalY = null;
    st.goalKind = null;
  }

  clearStep(st) {
    st.stepDir = BM_DIR.NONE;
    st.stepTargetX = null;
    st.stepTargetY = null;
  }

  getOrderedDirs(st, curX, curY, isEscape) {
    const base = [];
    for (let i = 0; i < 4; i++) {
      base.push(BM_DIRS[(st.seed + i) % 4]);
    }

    // Prefer continuing current stepDir for crisp forward momentum on equal-length ties
    const momentum = st.stepDir;
    const scored = base.map((d, idx) => {
      let score = 0;
      if (d === momentum) score += 10;
      if (!isEscape) {
        const nx = curX + d.x;
        const ny = curY + d.y;
        const nk = `${nx},${ny}`;
        if (nx === st.prevTileX && ny === st.prevTileY) score -= 25;
        else if (st.recentTiles.includes(nk)) score -= 8;
      }
      return { d, score, idx };
    });

    scored.sort((a, b) => (b.score - a.score) || (a.idx - b.idx));
    return scored.map((entry) => entry.d);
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

    // Mark next 6 sudden-death drop tiles as danger so bots evacuate the perimeter!
    if (engine.suddenDeathActive && engine.sdSpiral) {
      for (let i = 0; i < 6; i++) {
        const idx = engine.sdIndex + i;
        if (idx < engine.sdSpiral.length) {
          const t = engine.sdSpiral[idx];
          danger[t.y * BM_COLS + t.x] = 2;
        }
      }
    }

    // In Co-op Stage Mode, treat living monsters as high-priority hazards so the CPU ally dodges them!
    if (engine.isCoopMode && engine.isCoopMode()) {
      for (const m of engine.monsters) {
        if (!m.alive) continue;
        const mx = Math.round(m.x);
        const my = Math.round(m.y);
        if (mx >= 0 && mx < BM_COLS && my >= 0 && my < BM_ROWS) {
          danger[my * BM_COLS + mx] = Math.max(danger[my * BM_COLS + mx], 2);
        }
        for (const d of BM_DIRS) {
          const nx = mx + d.x;
          const ny = my + d.y;
          if (nx >= 0 && nx < BM_COLS && ny >= 0 && ny < BM_ROWS && engine.grid[ny][nx] === BM_TILE.EMPTY) {
            danger[ny * BM_COLS + nx] = Math.max(danger[ny * BM_COLS + nx], 1);
          }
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

  bfsEscape(engine, danger, sx, sy, st, maxDepth = 10) {
    const visited = new Uint8Array(BM_COLS * BM_ROWS);
    const queue = [{ x: sx, y: sy, firstDir: BM_DIR.NONE, dist: 0 }];
    visited[sy * BM_COLS + sx] = 1;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.dist > 0 && danger[cur.y * BM_COLS + cur.x] === 0) {
        return { safe: true, dir: cur.firstDir, dist: cur.dist, x: cur.x, y: cur.y };
      }
      if (cur.dist >= maxDepth) continue;

      // Deterministic tie-breaking: momentum + per-bot seed (never random per tick!)
      const dirs = cur.dist === 0
        ? this.getOrderedDirs(st, cur.x, cur.y, true)
        : [
            BM_DIRS[st.seed % 4],
            BM_DIRS[(st.seed + 1) % 4],
            BM_DIRS[(st.seed + 2) % 4],
            BM_DIRS[(st.seed + 3) % 4],
          ];

      for (const d of dirs) {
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

  bfsToGoal(engine, danger, sx, sy, st, goalFn, maxDepth = 14) {
    const visited = new Uint8Array(BM_COLS * BM_ROWS);
    const queue = [{ x: sx, y: sy, firstDir: BM_DIR.NONE, dist: 0 }];
    visited[sy * BM_COLS + sx] = 1;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.dist > 0 && goalFn(cur.x, cur.y)) {
        return { found: true, dir: cur.firstDir, dist: cur.dist, x: cur.x, y: cur.y };
      }
      if (cur.dist >= maxDepth) continue;

      // Deprioritize reversing into prevTile / recentTiles at the root expansion
      const dirs = cur.dist === 0
        ? this.getOrderedDirs(st, cur.x, cur.y, false)
        : [
            BM_DIRS[st.seed % 4],
            BM_DIRS[(st.seed + 1) % 4],
            BM_DIRS[(st.seed + 2) % 4],
            BM_DIRS[(st.seed + 3) % 4],
          ];

      for (const d of dirs) {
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
    const isCoop = Boolean(engine.isCoopMode && engine.isCoopMode());
    // In Co-op, avoid dropping a bomb when an alive teammate is in clear LOS blast range
    if (isCoop) {
      for (const other of engine.players) {
        if (!other.alive || other.id === bot.id) continue;
        const ox = Math.round(other.x);
        const oy = Math.round(other.y);
        if ((ox === x && Math.abs(oy - y) <= bot.fireRange) || (oy === y && Math.abs(ox - x) <= bot.fireRange)) {
          if (this.hasClearLine(engine, x, y, ox, oy)) return false;
        }
      }
    }

    // Check adjacent soft blocks
    for (const d of BM_DIRS) {
      const nx = x + d.x;
      const ny = y + d.y;
      if (nx >= 0 && nx < BM_COLS && ny >= 0 && ny < BM_ROWS && engine.grid[ny][nx] === BM_TILE.SOFT) {
        return true;
      }
    }

    if (isCoop) {
      // Check living monsters within clear line-of-sight blast range
      for (const m of engine.monsters) {
        if (!m.alive) continue;
        const mx = Math.round(m.x);
        const my = Math.round(m.y);
        if (mx === x && Math.abs(my - y) <= bot.fireRange) {
          if (this.hasClearLine(engine, x, y, mx, my)) return true;
        } else if (my === y && Math.abs(mx - x) <= bot.fireRange) {
          if (this.hasClearLine(engine, x, y, mx, my)) return true;
        }
      }
      return false;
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

  isGoalStillValid(engine, danger, bot, st) {
    if (st.goalX === null || st.goalY === null || !st.goalKind) return false;
    const gx = st.goalX;
    const gy = st.goalY;
    if (gx < 0 || gx >= BM_COLS || gy < 0 || gy >= BM_ROWS) return false;
    if (engine.grid[gy][gx] !== BM_TILE.EMPTY) return false;
    if (danger[gy * BM_COLS + gx] > 0) return false;
    if (engine.hasBombAt(gx, gy)) return false;

    switch (st.goalKind) {
      case 'PU':
        return engine.powerups.some((p) => p.x === gx && p.y === gy && p.type !== POWERUP.SKULL);
      case 'BOMB':
        return (
          bot.activeBombs < bot.maxBombs &&
          this.hasAdjacentSoftOrEnemy(engine, bot, gx, gy) &&
          this.canSafelyPlaceBomb(engine, danger, bot, gx, gy)
        );
      case 'CHASE':
        if (engine.isCoopMode && engine.isCoopMode()) {
          return engine.monsters.some(
            (m) => m.alive && Math.abs(Math.round(m.x) - gx) + Math.abs(Math.round(m.y) - gy) <= 2
          );
        }
        return engine.players.some(
          (o) => o.alive && o.id !== bot.id && Math.abs(Math.round(o.x) - gx) + Math.abs(Math.round(o.y) - gy) <= 2
        );
      case 'CENTER': {
        const cx = Math.floor(BM_COLS / 2);
        const cy = Math.floor(BM_ROWS / 2);
        return Math.abs(gx - cx) <= 2 && Math.abs(gy - cy) <= 2;
      }
      default:
        return false;
    }
  }

  commitStep(engine, danger, curDanger, tx, ty, st, dir) {
    if (!dir || dir === BM_DIR.NONE) {
      this.clearStep(st);
      return BM_DIR.NONE;
    }
    const nx = tx + dir.x;
    const ny = ty + dir.y;
    if (!this.isTilePassableForBot(engine, nx, ny, tx, ty)) {
      this.clearStep(st);
      return BM_DIR.NONE;
    }
    if (engine.hasActiveFlameAt(nx, ny)) {
      this.clearStep(st);
      return BM_DIR.NONE;
    }
    if (curDanger === 0 && danger[ny * BM_COLS + nx] > 0) {
      this.clearStep(st);
      return BM_DIR.NONE;
    }
    st.stepDir = dir;
    st.stepTargetX = nx;
    st.stepTargetY = ny;
    return dir;
  }

  getInputForBot(engine, bot, dt) {
    const tx = Math.round(bot.x);
    const ty = Math.round(bot.y);
    const st = this.getBotState(bot, tx, ty);
    this.recordTile(st, tx, ty);

    const danger = this.buildDangerGrid(engine);
    const curDanger = danger[ty * BM_COLS + tx];
    let wantRemote = false;

    // 0. If bot has remote bombs armed and is safely outside all blast zones, trigger when enemy is in range!
    const isCoop = Boolean(engine.isCoopMode && engine.isCoopMode());
    if (bot.hasRemote && curDanger === 0) {
      const myBomb = engine.bombs.find((b) => b.ownerId === bot.id && b.isRemote);
      if (myBomb) {
        const bx = Math.round(myBomb.x);
        const by = Math.round(myBomb.y);
        const teammateInBlast = isCoop && engine.players.some((o) => {
          if (!o.alive || o.id === bot.id) return false;
          const ox = Math.round(o.x);
          const oy = Math.round(o.y);
          return (ox === bx && Math.abs(oy - by) <= myBomb.range) || (oy === by && Math.abs(ox - bx) <= myBomb.range);
        });
        const targets = isCoop ? engine.monsters : engine.players.filter((o) => o.id !== bot.id);
        const enemyInBlast = targets.some((o) => {
          if (!o.alive) return false;
          const ox = Math.round(o.x);
          const oy = Math.round(o.y);
          return (ox === bx && Math.abs(oy - by) <= myBomb.range) || (oy === by && Math.abs(ox - bx) <= myBomb.range);
        });
        if (!teammateInBlast && (enemyInBlast || myBomb.age > 2.4)) {
          wantRemote = true;
        }
      }
    }

    // Strict tile-to-tile step-locking: keep moving to committed next tile center unless interrupted by new danger/obstacle
    if (st.stepTargetX !== null && st.stepTargetY !== null && st.stepDir !== BM_DIR.NONE) {
      const distToTarget = Math.hypot(bot.x - st.stepTargetX, bot.y - st.stepTargetY);
      if (distToTarget > 0.14) {
        const tgtPassable = this.isTilePassableForBot(engine, st.stepTargetX, st.stepTargetY, tx, ty);
        const tgtDanger = danger[st.stepTargetY * BM_COLS + st.stepTargetX];
        const tgtFlame = engine.hasActiveFlameAt(st.stepTargetX, st.stepTargetY);
        const interrupted =
          !tgtPassable ||
          tgtFlame ||
          (curDanger === 0 && tgtDanger > 0) ||
          (tgtDanger === 2 && curDanger < 2);

        if (!interrupted) {
          return { dir: st.stepDir, wantBomb: false, wantRemote };
        }
      }
      // Arrived at target tile center or interrupted — clear step lock to evaluate next decision
      this.clearStep(st);
    }

    if (st.holdTimer > 0) {
      st.holdTimer = Math.max(0, st.holdTimer - dt);
    }

    // Clear goal once we reach it
    if (st.goalX !== null && tx === st.goalX && ty === st.goalY) {
      this.clearGoal(st);
    }

    // 1. TOP PRIORITY: Escape danger tiles immediately via deterministic shortest path!
    if (curDanger > 0) {
      this.clearGoal(st);
      const esc = this.bfsEscape(engine, danger, tx, ty, st, 10);
      if (esc.safe) {
        const dir = this.commitStep(engine, danger, curDanger, tx, ty, st, esc.dir);
        return { dir, wantBomb: false, wantRemote };
      }
      // Fallback: pick any passable non-flame tile
      const fallbackDirs = this.getOrderedDirs(st, tx, ty, true);
      for (const d of fallbackDirs) {
        const nx = tx + d.x;
        const ny = ty + d.y;
        if (this.isTilePassableForBot(engine, nx, ny, tx, ty) && !engine.hasActiveFlameAt(nx, ny)) {
          const dir = this.commitStep(engine, danger, curDanger, tx, ty, st, d);
          return { dir, wantBomb: false, wantRemote };
        }
      }
      this.clearStep(st);
      return { dir: BM_DIR.NONE, wantBomb: false, wantRemote };
    }

    // 2. Safe and standing right next to a soft block or enemy in LOS -> drop bomb if escape exists!
    const nearCenter = Math.hypot(bot.x - tx, bot.y - ty) < 0.24;
    if (nearCenter && bot.activeBombs < bot.maxBombs && this.hasAdjacentSoftOrEnemy(engine, bot, tx, ty)) {
      if (this.canSafelyPlaceBomb(engine, danger, bot, tx, ty)) {
        this.clearGoal(st);
        // Immediately compute escape direction for stepping off the freshly dropped bomb!
        const simDanger = new Uint8Array(danger);
        this.markBombDanger(engine, simDanger, tx, ty, bot.fireRange, bot.hasPierce, 1);
        const esc = this.bfsEscape(engine, simDanger, tx, ty, st, 8);
        if (esc.safe) {
          st.stepDir = esc.dir;
          st.stepTargetX = tx + esc.dir.x;
          st.stepTargetY = ty + esc.dir.y;
          return { dir: esc.dir, wantBomb: true, wantRemote };
        }
        return { dir: BM_DIR.NONE, wantBomb: true, wantRemote };
      }
    }

    // 3. Follow persisted committed goal if still valid & safe
    if (this.isGoalStillValid(engine, danger, bot, st)) {
      const gx = st.goalX;
      const gy = st.goalY;
      const route = this.bfsToGoal(engine, danger, tx, ty, st, (x, y) => x === gx && y === gy, 16);
      if (route.found) {
        const dir = this.commitStep(engine, danger, curDanger, tx, ty, st, route.dir);
        return { dir, wantBomb: false, wantRemote };
      }
      this.clearGoal(st);
    } else if (st.goalX !== null) {
      this.clearGoal(st);
    }

    // 4. Hunt nearby beneficial power-ups (skip Skull curses!)
    const puSearch = this.bfsToGoal(
      engine,
      danger,
      tx,
      ty,
      st,
      (x, y) => engine.powerups.some((p) => p.x === x && p.y === y && p.type !== POWERUP.SKULL),
      10
    );
    if (puSearch.found) {
      st.goalX = puSearch.x;
      st.goalY = puSearch.y;
      st.goalKind = 'PU';
      const dir = this.commitStep(engine, danger, curDanger, tx, ty, st, puSearch.dir);
      return { dir, wantBomb: false, wantRemote };
    }

    // 5. Bomb-Cooling Safe Hold: when all bombs are out on fuse, hold safely instead of pacing!
    if (bot.activeBombs >= bot.maxBombs) {
      this.clearGoal(st);
      this.clearStep(st);
      st.holdTimer = 0.2;
      return { dir: BM_DIR.NONE, wantBomb: false, wantRemote };
    }

    // 6. Seek a safely bombable tile adjacent to a rival Bomberman or soft block
    const targetSearch = this.bfsToGoal(
      engine,
      danger,
      tx,
      ty,
      st,
      (x, y) =>
        this.hasAdjacentSoftOrEnemy(engine, bot, x, y) &&
        this.canSafelyPlaceBomb(engine, danger, bot, x, y),
      14
    );
    if (targetSearch.found) {
      st.goalX = targetSearch.x;
      st.goalY = targetSearch.y;
      st.goalKind = 'BOMB';
      const dir = this.commitStep(engine, danger, curDanger, tx, ty, st, targetSearch.dir);
      return { dir, wantBomb: false, wantRemote };
    }

    // 7. Endgame aggression: hunt toward nearest living rival (or monster in Co-op)!
    let nearestEnemy = null;
    let nearestDist = Infinity;
    const huntList = isCoop
      ? engine.monsters.filter((m) => m.alive)
      : engine.players.filter((other) => other.alive && other.id !== bot.id);
    for (const other of huntList) {
      const d = Math.hypot(other.x - tx, other.y - ty);
      if (d < nearestDist) {
        nearestDist = d;
        nearestEnemy = other;
      }
    }
    if (nearestEnemy) {
      const ex = Math.round(nearestEnemy.x);
      const ey = Math.round(nearestEnemy.y);
      if (Math.abs(tx - ex) + Math.abs(ty - ey) <= 2) {
        this.clearGoal(st);
        this.clearStep(st);
        return { dir: BM_DIR.NONE, wantBomb: false, wantRemote };
      }
      const chase = this.bfsToGoal(
        engine,
        danger,
        tx,
        ty,
        st,
        (x, y) => Math.abs(x - ex) + Math.abs(y - ey) <= 2,
        16
      );
      if (chase.found) {
        st.goalX = chase.x;
        st.goalY = chase.y;
        st.goalKind = 'CHASE';
        const dir = this.commitStep(engine, danger, curDanger, tx, ty, st, chase.dir);
        return { dir, wantBomb: false, wantRemote };
      }
    }

    // 8. Fallback: drift safely toward arena center (hold if already inside the center zone!)
    const cx = Math.floor(BM_COLS / 2);
    const cy = Math.floor(BM_ROWS / 2);
    if (Math.abs(tx - cx) <= 2 && Math.abs(ty - cy) <= 2) {
      this.clearGoal(st);
      this.clearStep(st);
      return { dir: BM_DIR.NONE, wantBomb: false, wantRemote };
    }
    const centerSearch = this.bfsToGoal(
      engine,
      danger,
      tx,
      ty,
      st,
      (x, y) => Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2,
      14
    );
    if (centerSearch.found) {
      st.goalX = centerSearch.x;
      st.goalY = centerSearch.y;
      st.goalKind = 'CENTER';
      const dir = this.commitStep(engine, danger, curDanger, tx, ty, st, centerSearch.dir);
      return { dir, wantBomb: false, wantRemote };
    }

    this.clearStep(st);
    return { dir: BM_DIR.NONE, wantBomb: false, wantRemote };
  }
}
