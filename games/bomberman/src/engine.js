import {
  BATTLE_ROUND_SECONDS,
  BATTLE_WINS_TARGET,
  BM_COLS,
  BM_DIR,
  BM_DIRS,
  BM_ROWS,
  BM_STATE,
  BM_TILE,
  BOMB_FUSE_TIME,
  BOMB_SLIDE_SPEED,
  FLAME_DURATION,
  FLAME_LETHAL_TIME,
  MONSTER_TYPES,
  PLAYER_ROSTER,
  POWERUP,
  POWERUP_META,
  REMOTE_SAFETY_FUSE,
  SKULL_CURSES,
  SUDDEN_DEATH_SECONDS,
} from './constants.js';
import { BombermanAI } from './ai.js';

const BM_HIGH_SCORE_KEY = 'iso_bomberman_3d_highscore_v1';

function buildSpiralOrder() {
  const order = [];
  let left = 1;
  let right = BM_COLS - 2;
  let top = 1;
  let bottom = BM_ROWS - 2;
  while (left <= right && top <= bottom) {
    for (let x = left; x <= right; x++) order.push({ x, y: top });
    top++;
    for (let y = top; y <= bottom; y++) order.push({ x: right, y });
    right--;
    if (top <= bottom) {
      for (let x = right; x >= left; x--) order.push({ x, y: bottom });
      bottom--;
    }
    if (left <= right) {
      for (let y = bottom; y >= top; y--) order.push({ x: left, y });
      left++;
    }
  }
  return order;
}

function pickWeightedPowerup() {
  const entries = Object.entries(POWERUP_META);
  const total = entries.reduce((sum, [, m]) => sum + m.weight, 0);
  let r = Math.random() * total;
  for (const [type, meta] of entries) {
    r -= meta.weight;
    if (r <= 0) return type;
  }
  return POWERUP.BOMB;
}

export class BombermanEngine {
  constructor(modeOrAiCount = 3) {
    this.multiMode = modeOrAiCount === 'multi';
    this.multiSubMode = 'battle'; // 'battle' | 'coop'
    this.multiSlots = { p1: true, ai1: true, ai2: true, ai3: true };
    this.aiCount = this.multiMode ? 1 : Math.max(0, Math.min(3, Number(modeOrAiCount) || 0)); // 0 = Solo Stage Mode, 1..3 = Battle Arena Mode
    this.ai = new BombermanAI();
    this.listeners = new Map();

    this.grid = [];
    this.hiddenPowerups = new Map(); // "x,y" -> powerupType
    this.powerups = []; // revealed on floor: { id, x, y, type, age }
    this.bombs = []; // { id, ownerId, x, y, vx, vy, sliding, range, pierce, isRemote, timer, age, passThroughIds }
    this.flames = []; // { id, x, y, timer, maxTimer, isCenter, dirName, pierce }
    this.players = [];
    this.monsters = [];

    this.exitDoor = null; // Solo mode: { x, y, revealed, open }
    this.nextUid = 1;

    this.score = 0;
    this.highScore = this.loadHighScore();
    this.lives = 3;
    this.level = 1;
    this.round = 1;
    this.roundTimer = BATTLE_ROUND_SECONDS;
    this.state = BM_STATE.ATTRACT;
    this.stateBeforePause = null;
    this.stateTimer = 0;
    this.roundWinner = null;

    this.winCounts = new Map(); // playerId -> wins in Battle Mode
    this.sdSpiral = buildSpiralOrder();
    this.sdIndex = 0;
    this.sdDropTimer = 0;
    this.suddenDeathActive = false;

    this.playerInputs = new Map(); // playerId -> { dir, bombBuffer, wantRemote }
    this.endScreenLockTimer = 0;
    this.deathHitstop = 0;
    this.spectateFastForward = false;
    this.continuePromptShown = false;
    this.continueTimer = 0;
    this.continueLastDigit = 9;
    this.continueLockTimer = 0;

    this.startAttractDemo();
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
  }

  emit(event, payload = {}) {
    const fns = this.listeners.get(event);
    if (!fns) return;
    const isDemo = this.state === BM_STATE.ATTRACT;
    const enriched = { ...payload, isDemo };
    for (const fn of fns) fn(enriched);
  }

  isDemoMode() {
    return this.state === BM_STATE.ATTRACT;
  }

  isCoopMode() {
    return this.multiMode && this.multiSubMode === 'coop';
  }

  isBattleMode() {
    return (this.multiMode && this.multiSubMode === 'battle') || (!this.multiMode && this.aiCount > 0);
  }

  setModeConfig(modeOrAiCount) {
    if (modeOrAiCount === 'multi') {
      this.multiMode = true;
      this.aiCount = this.multiSlots.ai3 ? 1 : 0;
    } else {
      this.multiMode = false;
      this.aiCount = Math.max(0, Math.min(3, Number(modeOrAiCount) || 0));
    }
    if (this.state === BM_STATE.ATTRACT) {
      this.startAttractDemo();
    }
    this.emit('configChanged', {
      aiCount: this.aiCount,
      multiMode: this.multiMode,
      multiSubMode: this.multiSubMode,
      multiSlots: { ...this.multiSlots },
    });
  }

  setAiCount(count) {
    this.setModeConfig(count);
  }

  setMultiSubMode(subMode) {
    const next = subMode === 'coop' ? 'coop' : 'battle';
    if (this.multiSubMode === next) return;
    this.multiSubMode = next;
    if (this.state === BM_STATE.ATTRACT) {
      this.startAttractDemo();
    }
    this.emit('configChanged', {
      aiCount: this.aiCount,
      multiMode: this.multiMode,
      multiSubMode: this.multiSubMode,
      multiSlots: { ...this.multiSlots },
    });
  }

  toggleMultiSlot(slotId) {
    if (!(slotId in this.multiSlots)) return false;
    const isCurrentlyOn = Boolean(this.multiSlots[slotId]);
    if (isCurrentlyOn) {
      const nextSlots = { ...this.multiSlots, [slotId]: false };
      const activeCount = Object.values(nextSlots).filter(Boolean).length;
      const humanCount = (nextSlots.p1 ? 1 : 0) + (nextSlots.ai1 ? 1 : 0) + (nextSlots.ai2 ? 1 : 0);
      // Enforce >= 2 active players and >= 1 human player (ai3 is the sole CPU slot, max 1 CPU).
      if (activeCount < 2 || humanCount < 1) {
        return false;
      }
      this.multiSlots = nextSlots;
    } else {
      this.multiSlots = { ...this.multiSlots, [slotId]: true };
    }
    this.aiCount = this.multiSlots.ai3 ? 1 : 0;
    this.emit('configChanged', {
      aiCount: this.aiCount,
      multiMode: this.multiMode,
      multiSubMode: this.multiSubMode,
      multiSlots: { ...this.multiSlots },
    });
    return true;
  }

  loadHighScore() {
    try {
      const v = parseInt(localStorage.getItem(BM_HIGH_SCORE_KEY) || '0', 10);
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch {
      return 0;
    }
  }

  saveHighScore() {
    try {
      localStorage.setItem(BM_HIGH_SCORE_KEY, String(this.highScore));
    } catch {
      // ignore
    }
  }

  addScore(pts) {
    if (this.isDemoMode()) return;
    this.score += pts;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.saveHighScore();
    }
  }

  getPlayerInput(id) {
    let inp = this.playerInputs.get(id);
    if (!inp) {
      inp = { dir: BM_DIR.NONE, bombBuffer: 0, wantRemote: false };
      this.playerInputs.set(id, inp);
    }
    return inp;
  }

  clearAllBombBuffers() {
    for (const inp of this.playerInputs.values()) {
      inp.bombBuffer = 0;
      inp.wantRemote = false;
    }
  }

  setPlayerDirection(id, dir) {
    this.getPlayerInput(id).dir = dir || BM_DIR.NONE;
  }

  triggerPlayerBomb(id) {
    if (this.state !== BM_STATE.PLAYING) return;
    this.getPlayerInput(id).bombBuffer = 0.16; // Crisp 160ms input buffer for effortless bomb chaining!
  }

  triggerPlayerRemote(id) {
    if (this.state !== BM_STATE.PLAYING) return;
    this.getPlayerInput(id).wantRemote = true;
  }

  setHumanDirection(dir) {
    this.setPlayerDirection('p1', dir);
  }

  triggerHumanBomb() {
    this.triggerPlayerBomb('p1');
  }

  triggerHumanRemote() {
    this.triggerPlayerRemote('p1');
  }

  togglePause() {
    if (this.state === BM_STATE.PLAYING || this.state === BM_STATE.ROUND_INTRO) {
      this.stateBeforePause = this.state;
      this.state = BM_STATE.PAUSED;
      this.emit('pauseChanged', { paused: true });
    } else if (this.state === BM_STATE.PAUSED) {
      this.state = this.stateBeforePause || BM_STATE.PLAYING;
      this.stateBeforePause = null;
      this.emit('pauseChanged', { paused: false });
    }
  }

  startAttractDemo() {
    this.state = BM_STATE.ATTRACT;
    this.level = 1;
    this.round = 1;
    this.winCounts.clear();
    this.setupArena(true);
    this.emit('boardReset', { level: this.level });
  }

  chooseWatchRest() {
    if (this.state !== BM_STATE.CONTINUE_PROMPT) return;
    this.state = BM_STATE.PLAYING;
    this.continueTimer = 0;
    this.continueLockTimer = 0;
    this.emit('continueWatch');
  }

  startNewGame() {
    this.score = 0;
    this.lives = this.isCoopMode() ? 5 : 3;
    this.level = 1;
    this.round = 1;
    this.winCounts.clear();
    for (const r of PLAYER_ROSTER) this.winCounts.set(r.id, 0);
    this.roundWinner = null;
    this.continuePromptShown = false;
    this.continueTimer = 0;
    this.continueLastDigit = 9;
    this.continueLockTimer = 0;
    this.setupArena(false);
    this.state = BM_STATE.ROUND_INTRO;
    this.stateTimer = 1.55;
    this.endScreenLockTimer = 0;
    this.deathHitstop = 0;
    this.spectateFastForward = false;
    this.emit('gameStart', {
      level: this.level,
      aiCount: this.aiCount,
      multiMode: this.multiMode,
      multiSubMode: this.multiSubMode,
    });
    this.emit('boardReset', { level: this.level });
  }

  startNextStageOrRound() {
    if (this.isBattleMode()) {
      this.round++;
      this.level = this.round; // Cycles 3D themes every battle round!
    } else {
      this.level++;
    }
    this.roundWinner = null;
    this.setupArena(false);
    this.state = BM_STATE.ROUND_INTRO;
    this.stateTimer = 1.45;
    this.spectateFastForward = false;
    this.emit('boardReset', { level: this.level });
  }

  setupArena(isDemo) {
    this.ai.reset();
    this.bombs = [];
    this.flames = [];
    this.powerups = [];
    this.hiddenPowerups.clear();
    this.monsters = [];
    this.exitDoor = null;

    this.roundTimer = this.isBattleMode() || isDemo ? BATTLE_ROUND_SECONDS : 180;
    this.sdIndex = 0;
    this.sdDropTimer = 0;
    this.suddenDeathActive = false;
    this.deathHitstop = 0;
    this.continuePromptShown = false;
    this.continueTimer = 0;
    this.continueLastDigit = 9;
    this.continueLockTimer = 0;
    this.playerInputs.clear();

    // 1. Build classic 15x13 checkerboard arena
    this.grid = [];
    for (let y = 0; y < BM_ROWS; y++) {
      const row = new Uint8Array(BM_COLS);
      for (let x = 0; x < BM_COLS; x++) {
        if (x === 0 || y === 0 || x === BM_COLS - 1 || y === BM_ROWS - 1) {
          row[x] = BM_TILE.HARD;
        } else if (x % 2 === 0 && y % 2 === 0) {
          row[x] = BM_TILE.HARD;
        } else {
          row[x] = BM_TILE.EMPTY;
        }
      }
      this.grid.push(row);
    }

    // 2. Spawn players (in Demo mode, spawn 4 AI bots so the attract arena is packed with action!)
    const prevById = new Map();
    if (!isDemo && !this.isBattleMode() && this.level > 1) {
      for (const prevP of this.players) {
        prevById.set(prevP.id, prevP);
      }
    }

    const spawnEntries = [];
    if (isDemo) {
      for (const cfg of PLAYER_ROSTER) {
        spawnEntries.push({ cfg, isHuman: false, control: 'ai', inputTag: 'CPU', padIndex: -1 });
      }
    } else if (this.multiMode) {
      for (const cfg of PLAYER_ROSTER) {
        if (!this.multiSlots[cfg.id]) continue;
        if (cfg.id === 'p1') {
          spawnEntries.push({ cfg, isHuman: true, control: 'kb', inputTag: 'KB', padIndex: -1 });
        } else if (cfg.id === 'ai1') {
          spawnEntries.push({ cfg, isHuman: true, control: 'pad0', inputTag: 'P1', padIndex: 0 });
        } else if (cfg.id === 'ai2') {
          spawnEntries.push({ cfg, isHuman: true, control: 'pad1', inputTag: 'P2', padIndex: 1 });
        } else {
          spawnEntries.push({ cfg, isHuman: false, control: 'ai', inputTag: 'CPU', padIndex: -1 });
        }
      }
    } else {
      const totalPlayers = 1 + this.aiCount;
      for (let i = 0; i < totalPlayers; i++) {
        const cfg = PLAYER_ROSTER[i];
        const isHuman = cfg.id === 'p1';
        spawnEntries.push({
          cfg,
          isHuman,
          control: isHuman ? 'kb+pad0' : 'ai',
          inputTag: isHuman ? '1P' : 'CPU',
          padIndex: isHuman ? 0 : -1,
        });
      }
    }

    this.players = [];
    for (let i = 0; i < spawnEntries.length; i++) {
      const { cfg, isHuman, control, inputTag, padIndex } = spawnEntries[i];
      const keepUpgrades = prevById.get(cfg.id) || null;
      this.players.push({
        id: cfg.id,
        name: cfg.name,
        bodyColor: cfg.bodyColor,
        accentColor: cfg.accentColor,
        visorColor: cfg.visorColor,
        antennaColor: cfg.antennaColor,
        isHuman,
        control,
        inputTag,
        padIndex,
        spawnX: cfg.spawn.x,
        spawnY: cfg.spawn.y,
        x: cfg.spawn.x,
        y: cfg.spawn.y,
        dir: BM_DIR.NONE,
        facing: i % 2 === 0 ? BM_DIR.DOWN : BM_DIR.UP,
        moving: false,
        alive: true,
        deathTimer: 0,
        invulnTimer: 0,
        animTime: Math.random() * 6,
        maxBombs: keepUpgrades ? keepUpgrades.maxBombs : 1,
        activeBombs: 0,
        fireRange: keepUpgrades ? keepUpgrades.fireRange : 1, // Authentic classic Bomberman starts at Fire Range 1!
        speedLevel: keepUpgrades ? keepUpgrades.speedLevel : 0,
        hasKick: keepUpgrades ? keepUpgrades.hasKick : false,
        hasRemote: keepUpgrades ? keepUpgrades.hasRemote : false,
        hasPierce: keepUpgrades ? keepUpgrades.hasPierce : false,
        curse: null,
        curseTimer: 0,
        curseTransferCd: 0,
      });
    }

    // Protected spawn L-zones around all 4 corners
    const protectedTiles = new Set();
    for (const cfg of PLAYER_ROSTER) {
      const sx = cfg.spawn.x;
      const sy = cfg.spawn.y;
      protectedTiles.add(`${sx},${sy}`);
      for (const d of BM_DIRS) {
        const nx = sx + d.x;
        const ny = sy + d.y;
        if (nx > 0 && nx < BM_COLS - 1 && ny > 0 && ny < BM_ROWS - 1) {
          protectedTiles.add(`${nx},${ny}`);
        }
      }
    }

    // 3. Populate destructible soft blocks (~68% in Battle, ~52% in Solo Stage Mode)
    const softRatio = (this.isBattleMode() || isDemo) ? 0.68 : 0.50;
    const softList = [];
    for (let y = 1; y < BM_ROWS - 1; y++) {
      for (let x = 1; x < BM_COLS - 1; x++) {
        if (this.grid[y][x] !== BM_TILE.EMPTY) continue;
        if (protectedTiles.has(`${x},${y}`)) continue;
        if (Math.random() < softRatio) {
          this.grid[y][x] = BM_TILE.SOFT;
          softList.push({ x, y });
        }
      }
    }

    // Shuffle soft block list for fair power-up & exit distribution
    for (let i = softList.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [softList[i], softList[j]] = [softList[j], softList[i]];
    }

    // 4. Hide Exit Door in Classic Solo Stage Mode (0 AI)
    let softIdx = 0;
    if (!isDemo && !this.isBattleMode() && softList.length > 0) {
      const doorTile = softList[softIdx++];
      this.exitDoor = { x: doorTile.x, y: doorTile.y, revealed: false, open: false };
    }

    // 5. Hide generous classic power-ups under soft blocks!
    const basePuCount = this.isBattleMode() || isDemo ? 20 : (this.isCoopMode() ? 15 : 12);
    const powerupCount = Math.min(softList.length - softIdx, basePuCount);
    for (let k = 0; k < powerupCount; k++) {
      const tile = softList[softIdx++];
      this.hiddenPowerups.set(`${tile.x},${tile.y}`, pickWeightedPowerup());
    }

    // 6. Spawn Classic Monsters in Solo Stage Mode (0 AI) & Co-op Stage Mode
    if (!isDemo && !this.isBattleMode()) {
      const emptySpots = [];
      for (let y = 1; y < BM_ROWS - 1; y++) {
        for (let x = 1; x < BM_COLS - 1; x++) {
          if (this.grid[y][x] !== BM_TILE.EMPTY) continue;
          const tooClose = this.players.some((pl) => Math.hypot(x - pl.spawnX, y - pl.spawnY) < 3.6);
          if (tooClose) continue; // Fair distance from every active player's spawn corner!
          emptySpots.push({ x, y });
        }
      }
      for (let i = emptySpots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [emptySpots[i], emptySpots[j]] = [emptySpots[j], emptySpots[i]];
      }

      const coopBonus = this.isCoopMode() ? Math.min(3, Math.max(0, this.players.length - 1)) : 0;
      const monsterCount = Math.min(emptySpots.length, 4 + Math.min(this.level, 5) + coopBonus);
      for (let m = 0; m < monsterCount; m++) {
        const spot = emptySpots[m];
        let type = MONSTER_TYPES.balloom;
        if (this.level >= 3 && m % 3 === 0) type = MONSTER_TYPES.minvo;
        else if (this.level >= 2 && m % 2 === 0) type = MONSTER_TYPES.onil;
        else if (m === monsterCount - 1) type = MONSTER_TYPES.onil;

        this.monsters.push({
          id: `mon_${this.nextUid++}`,
          type,
          x: spot.x,
          y: spot.y,
          dir: BM_DIRS[Math.floor(Math.random() * 4)],
          alive: true,
          animTime: Math.random() * 5,
          lastTileKey: '',
          idleRetryTimer: 0,
          dashActive: false,
          turnCooldown: 0,
        });
      }
    }
  }

  hasBombAt(col, row, ignoreBombId = null) {
    return this.bombs.some(
      (b) => b.id !== ignoreBombId && Math.round(b.x) === col && Math.round(b.y) === row
    );
  }

  hasActiveFlameAt(col, row) {
    return this.flames.some(
      (f) => f.x === col && f.y === row && f.timer > (FLAME_DURATION - FLAME_LETHAL_TIME)
    );
  }

  update(dt) {
    const cdt = Math.min(dt, 0.05);

    if (this.state === BM_STATE.PAUSED) {
      return;
    }

    if (this.state === BM_STATE.GAME_OVER || this.state === BM_STATE.MATCH_OVER) {
      if (this.endScreenLockTimer > 0) this.endScreenLockTimer = Math.max(0, this.endScreenLockTimer - cdt);
      return;
    }

    if (this.state === BM_STATE.ROUND_INTRO) {
      this.stateTimer -= cdt;
      this.clearAllBombBuffers(); // Never accidentally drop a bomb before GO!
      if (this.stateTimer <= 0) {
        this.state = BM_STATE.PLAYING;
      }
      return;
    }

    if (this.state === BM_STATE.ROUND_OVER) {
      this.stateTimer -= cdt;
      this.updateFlames(cdt);
      if (this.stateTimer <= 0) {
        if (this.roundWinner && (this.winCounts.get(this.roundWinner.id) || 0) >= BATTLE_WINS_TARGET) {
          this.state = BM_STATE.MATCH_OVER;
          this.endScreenLockTimer = 0.9;
          this.emit('matchOver', { winner: this.roundWinner });
        } else {
          this.startNextStageOrRound();
        }
      }
      return;
    }

    if (this.state === BM_STATE.STAGE_CLEAR) {
      this.stateTimer -= cdt;
      if (this.stateTimer <= 0) {
        this.startNextStageOrRound();
      }
      return;
    }

    if (this.state === BM_STATE.CONTINUE_PROMPT) {
      this.continueLockTimer = Math.max(0, this.continueLockTimer - cdt);
      this.continueTimer = Math.max(0, this.continueTimer - cdt);
      const digit = Math.min(9, Math.max(0, Math.floor(this.continueTimer)));
      if (digit !== this.continueLastDigit) {
        this.continueLastDigit = digit;
        this.emit('continueTick', { digit });
      }
      if (this.continueTimer <= 0) {
        this.chooseWatchRest();
      }
      return;
    }

    // Crisp 220ms impact freeze-frame when human Player 1 is knocked out!
    if (this.deathHitstop > 0) {
      this.deathHitstop = Math.max(0, this.deathHitstop - cdt);
      return;
    }

    // === PLAYING or ATTRACT DEMO ===
    // Allow 3x fast-forward when spectating remaining AI bots in Battle Mode!
    const isSpectating = this.isBattleMode() && !this.isDemoMode() && this.players.every((p) => !p.isHuman || !p.alive);
    const simSteps = (isSpectating && this.spectateFastForward) ? 3 : 1;
    for (let s = 0; s < simSteps; s++) {
      if (this.state !== BM_STATE.PLAYING && this.state !== BM_STATE.ATTRACT) break;
      this.updateRoundTimerAndSuddenDeath(cdt);
      this.updatePlayers(cdt);
      this.updateMonsters(cdt);
      this.updateBombs(cdt);
      this.updateFlames(cdt);
      this.updatePowerups(cdt);
      this.checkWinOrLoss();
    }
  }

  updateRoundTimerAndSuddenDeath(dt) {
    this.roundTimer = Math.max(0, this.roundTimer - dt);

    if ((this.isBattleMode() || this.isDemoMode()) && this.roundTimer <= SUDDEN_DEATH_SECONDS) {
      if (!this.suddenDeathActive) {
        this.suddenDeathActive = true;
        this.emit('suddenDeathStart');
      }
      this.sdDropTimer -= dt;
      if (this.sdDropTimer <= 0 && this.sdIndex < this.sdSpiral.length - 12) {
        this.sdDropTimer = 0.42;
        const t = this.sdSpiral[this.sdIndex++];
        if (this.grid[t.y][t.x] !== BM_TILE.HARD) {
          this.grid[t.y][t.x] = BM_TILE.HARD;
          this.hiddenPowerups.delete(`${t.x},${t.y}`);
          this.powerups = this.powerups.filter((pu) => !(pu.x === t.x && pu.y === t.y));
          this.bombs = this.bombs.filter((b) => !(Math.round(b.x) === t.x && Math.round(b.y) === t.y));
          // Crush any player caught under a falling sudden-death block!
          for (const p of this.players) {
            if (p.alive && Math.round(p.x) === t.x && Math.round(p.y) === t.y) {
              this.killPlayer(p, null);
            }
          }
          this.emit('hardBlockDrop', { x: t.x, y: t.y });
        }
      }
    }
  }

  getPlayerSpeed(p) {
    let base = 4.65 + p.speedLevel * 0.58;
    if (p.curse === 'SLOW') base = 2.3;
    else if (p.curse === 'TURBO') base = 8.4;
    return base;
  }

  updatePlayers(dt) {
    for (const p of this.players) {
      p.animTime += dt;
      if (!p.alive) {
        p.deathTimer = Math.min(1, p.deathTimer + dt * 0.9);
        continue;
      }

      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.curseTransferCd > 0) p.curseTransferCd = Math.max(0, p.curseTransferCd - dt);

      if (p.curse) {
        p.curseTimer -= dt;
        if (p.curseTimer <= 0) {
          p.curse = null;
          p.curseTimer = 0;
        }
      }

      let moveDir = BM_DIR.NONE;
      let wantBomb = false;
      let wantRemote = false;

      if (p.isHuman) {
        const inp = this.getPlayerInput(p.id);
        moveDir = inp.dir;
        if (inp.bombBuffer > 0) {
          inp.bombBuffer = Math.max(0, inp.bombBuffer - dt);
          wantBomb = true;
        }
        wantRemote = inp.wantRemote;
        inp.wantRemote = false;
      } else {
        const aiAct = this.ai.getInputForBot(this, p, dt);
        moveDir = aiAct.dir;
        wantBomb = aiAct.wantBomb;
        wantRemote = aiAct.wantRemote;
      }

      // Apply Skull Curse effects
      if (p.curse === 'REVERSE' && moveDir !== BM_DIR.NONE) {
        if (moveDir === BM_DIR.UP) moveDir = BM_DIR.DOWN;
        else if (moveDir === BM_DIR.DOWN) moveDir = BM_DIR.UP;
        else if (moveDir === BM_DIR.LEFT) moveDir = BM_DIR.RIGHT;
        else if (moveDir === BM_DIR.RIGHT) moveDir = BM_DIR.LEFT;
      }
      if (p.curse === 'AUTOBOMB') {
        wantBomb = true;
      }

      if (wantBomb && this.placeBomb(p) && p.isHuman) {
        this.getPlayerInput(p.id).bombBuffer = 0;
      }
      if (wantRemote) this.detonateRemoteBomb(p);

      // Move player with signature Bomberman smooth pillar corner-sliding!
      this.movePlayerSmooth(p, moveDir, dt);

      // Update bomb pass-through grace (once player leaves bomb tile, it becomes solid)
      for (const b of this.bombs) {
        if (b.passThroughIds.has(p.id)) {
          if (Math.hypot(p.x - b.x, p.y - b.y) > 0.88) {
            b.passThroughIds.delete(p.id);
          }
        }
      }

      // Pickup floor power-ups
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      for (let i = this.powerups.length - 1; i >= 0; i--) {
        const pu = this.powerups[i];
        if (Math.hypot(p.x - pu.x, p.y - pu.y) < 0.62) {
          this.applyPowerup(p, pu);
          this.powerups.splice(i, 1);
        }
      }

      // Skull curse contact transfer between Bomberman players!
      if (p.curse && p.curseTransferCd <= 0) {
        for (const other of this.players) {
          if (!other.alive || other.id === p.id || other.curse) continue;
          if (Math.hypot(p.x - other.x, p.y - other.y) < 0.68) {
            other.curse = p.curse;
            other.curseTimer = Math.max(5.5, p.curseTimer);
            other.curseTransferCd = 1.2;
            p.curse = null;
            p.curseTimer = 0;
            this.emit('skullCurse', { player: other, curse: other.curse, x: other.x, y: other.y });
            break;
          }
        }
      }

      // Solo Mode Exit Door check (open once all monsters are cleared!)
      if (this.exitDoor && this.exitDoor.revealed) {
        this.exitDoor.open = this.monsters.every((m) => !m.alive);
        if (this.exitDoor.open && p.isHuman && px === this.exitDoor.x && py === this.exitDoor.y && Math.hypot(p.x - px, p.y - py) < 0.45) {
          this.addScore(1000);
          this.state = BM_STATE.STAGE_CLEAR;
          this.stateTimer = 2.2;
          this.emit('stageClear', { level: this.level });
          return;
        }
      }
    }
  }

  isBlockedForPlayer(p, col, row, kickDir = null) {
    if (col < 0 || col >= BM_COLS || row < 0 || row >= BM_ROWS) return true;
    if (this.grid[row][col] !== BM_TILE.EMPTY) return true;

    const bomb = this.bombs.find((b) => Math.round(b.x) === col && Math.round(b.y) === row);
    if (!bomb) return false;
    if (bomb.passThroughIds.has(p.id)) return false;

    // Bomb Kick! Walking straight into a solid bomb slides it down the corridor!
    if (p.hasKick && kickDir && !bomb.sliding) {
      const nextCol = col + kickDir.x;
      const nextRow = row + kickDir.y;
      if (
        nextCol > 0 && nextCol < BM_COLS - 1 &&
        nextRow > 0 && nextRow < BM_ROWS - 1 &&
        this.grid[nextRow][nextCol] === BM_TILE.EMPTY &&
        !this.hasBombAt(nextCol, nextRow, bomb.id)
      ) {
        bomb.sliding = true;
        bomb.vx = kickDir.x * BOMB_SLIDE_SPEED;
        bomb.vy = kickDir.y * BOMB_SLIDE_SPEED;
        this.emit('bombKick', { x: bomb.x, y: bomb.y });
        return false;
      }
    }
    return true;
  }

  movePlayerSmooth(p, dir, dt) {
    if (dir === BM_DIR.NONE) {
      p.moving = false;
      p.dir = BM_DIR.NONE;
      return;
    }

    p.facing = dir;
    p.dir = dir;
    const speed = this.getPlayerSpeed(p);
    const step = speed * dt;
    const curCol = Math.round(p.x);
    const curRow = Math.round(p.y);

    if (dir.x !== 0) {
      const aheadCol = curCol + dir.x;
      const offsetY = curRow - p.y;
      const blockedAhead = this.isBlockedForPlayer(p, aheadCol, curRow, dir);

      if (!blockedAhead) {
        // Smoothly center vertically into the open corridor
        if (Math.abs(offsetY) > 0.005) {
          p.y += Math.sign(offsetY) * Math.min(Math.abs(offsetY), step * 1.15);
        } else {
          p.y = curRow;
        }
        p.x += dir.x * step;
        p.moving = true;
      } else {
        // Signature Bomberman Corner Slide! Smoothly glide around pillars even on slight misalignment!
        const slideDir = p.y > curRow ? 1 : -1;
        const altRow = curRow + slideDir;
        if (Math.abs(p.y - curRow) > 0.08 && !this.isBlockedForPlayer(p, aheadCol, altRow)) {
          p.y += slideDir * step * 1.12;
          p.moving = true;
        } else {
          // Move right up to tile center and stop cleanly
          const distToCenter = (curCol - p.x) * dir.x;
          if (distToCenter > 0) {
            p.x += dir.x * Math.min(step, distToCenter);
            p.moving = true;
          } else {
            p.x = curCol;
            p.moving = false;
          }
        }
      }
    } else if (dir.y !== 0) {
      const aheadRow = curRow + dir.y;
      const offsetX = curCol - p.x;
      const blockedAhead = this.isBlockedForPlayer(p, curCol, aheadRow, dir);

      if (!blockedAhead) {
        if (Math.abs(offsetX) > 0.005) {
          p.x += Math.sign(offsetX) * Math.min(Math.abs(offsetX), step * 1.15);
        } else {
          p.x = curCol;
        }
        p.y += dir.y * step;
        p.moving = true;
      } else {
        const slideDir = p.x > curCol ? 1 : -1;
        const altCol = curCol + slideDir;
        if (Math.abs(p.x - curCol) > 0.08 && !this.isBlockedForPlayer(p, altCol, aheadRow)) {
          p.x += slideDir * step * 1.12;
          p.moving = true;
        } else {
          const distToCenter = (curRow - p.y) * dir.y;
          if (distToCenter > 0) {
            p.y += dir.y * Math.min(step, distToCenter);
            p.moving = true;
          } else {
            p.y = curRow;
            p.moving = false;
          }
        }
      }
    }
  }

  placeBomb(p) {
    if (!p.alive || p.activeBombs >= p.maxBombs) return false;
    const bx = Math.round(p.x);
    const by = Math.round(p.y);
    if (this.grid[by][bx] !== BM_TILE.EMPTY) return false;
    if (this.hasBombAt(bx, by)) return false;

    const passThroughIds = new Set();
    for (const pl of this.players) {
      if (pl.alive && Math.hypot(pl.x - bx, pl.y - by) < 0.85) {
        passThroughIds.add(pl.id);
      }
    }

    const bomb = {
      id: `bomb_${this.nextUid++}`,
      ownerId: p.id,
      x: bx,
      y: by,
      vx: 0,
      vy: 0,
      sliding: false,
      range: p.fireRange,
      pierce: p.hasPierce,
      isRemote: p.hasRemote,
      timer: p.hasRemote ? REMOTE_SAFETY_FUSE : BOMB_FUSE_TIME,
      age: 0,
      passThroughIds,
    };

    p.activeBombs++;
    this.bombs.push(bomb);
    this.emit('bombPlaced', { x: bx, y: by, bomb });
    return true;
  }

  detonateRemoteBomb(p) {
    if (!p.alive || !p.hasRemote) return false;
    const bomb = this.bombs.find((b) => b.ownerId === p.id && b.isRemote);
    if (!bomb) return false;
    bomb.timer = 0.001;
    return true;
  }

  updateBombs(dt) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.age += dt;
      b.timer -= dt;

      if (b.sliding) {
        const nextX = b.x + b.vx * dt;
        const nextY = b.y + b.vy * dt;
        const checkCol = b.vx > 0 ? Math.ceil(nextX) : b.vx < 0 ? Math.floor(nextX) : Math.round(b.x);
        const checkRow = b.vy > 0 ? Math.ceil(nextY) : b.vy < 0 ? Math.floor(nextY) : Math.round(b.y);

        const hitWall =
          checkCol <= 0 || checkCol >= BM_COLS - 1 ||
          checkRow <= 0 || checkRow >= BM_ROWS - 1 ||
          this.grid[checkRow][checkCol] !== BM_TILE.EMPTY ||
          this.hasBombAt(checkCol, checkRow, b.id);

        const hitActor =
          this.players.some((pl) => pl.alive && !b.passThroughIds.has(pl.id) && Math.hypot(pl.x - nextX, pl.y - nextY) < 0.62) ||
          this.monsters.some((m) => m.alive && Math.hypot(m.x - nextX, m.y - nextY) < 0.62);

        if (hitWall || hitActor) {
          b.x = Math.round(b.x);
          b.y = Math.round(b.y);
          b.vx = 0;
          b.vy = 0;
          b.sliding = false;
        } else {
          b.x = nextX;
          b.y = nextY;
        }
      }

      if (b.timer <= 0) {
        this.bombs.splice(i, 1);
        this.explodeBomb(b);
      }
    }
  }

  explodeBomb(b) {
    const owner = this.players.find((pl) => pl.id === b.ownerId);
    if (owner) owner.activeBombs = Math.max(0, owner.activeBombs - 1);

    const bx = Math.round(b.x);
    const by = Math.round(b.y);
    const destroyedSoft = [];

    this.spawnFlameTile(bx, by, true, 'center', b.pierce);

    for (const d of BM_DIRS) {
      for (let step = 1; step <= b.range; step++) {
        const nx = bx + d.x * step;
        const ny = by + d.y * step;
        if (nx <= 0 || nx >= BM_COLS - 1 || ny <= 0 || ny >= BM_ROWS - 1) break;

        const tile = this.grid[ny][nx];
        if (tile === BM_TILE.HARD) break;

        this.spawnFlameTile(nx, ny, false, d.name, b.pierce);

        // Chain-detonate any bomb hit by this blast!
        const hitBomb = this.bombs.find((ob) => Math.round(ob.x) === nx && Math.round(ob.y) === ny);
        if (hitBomb && hitBomb.timer > 0.07) {
          hitBomb.timer = 0.07;
          hitBomb.sliding = false;
        }

        // Destroy soft block & reveal hidden power-up or Exit Door!
        if (tile === BM_TILE.SOFT) {
          this.grid[ny][nx] = BM_TILE.EMPTY;
          destroyedSoft.push({ x: nx, y: ny });
          if (owner && owner.isHuman) this.addScore(10); // Classic +10 pts per blasted brick!
          // Immediately wake any nearby stopped monsters so they spring out as soon as a wall opens!
          for (const m of this.monsters) {
            if (m.alive && m.dir === BM_DIR.NONE && Math.abs(m.x - nx) + Math.abs(m.y - ny) <= 2.2) {
              m.idleRetryTimer = 0;
              m.lastTileKey = '';
            }
          }
          const key = `${nx},${ny}`;
          if (this.hiddenPowerups.has(key)) {
            const pType = this.hiddenPowerups.get(key);
            this.hiddenPowerups.delete(key);
            this.powerups.push({
              id: `pu_${this.nextUid++}`,
              x: nx,
              y: ny,
              type: pType,
              age: 0,
              grace: FLAME_DURATION + 0.15, // Newly revealed power-up survives the blast that revealed it!
            });
          }
          if (this.exitDoor && this.exitDoor.x === nx && this.exitDoor.y === ny) {
            this.exitDoor.revealed = true;
          }
          if (!b.pierce) break;
        } else {
          // Exposed power-up hit by a subsequent blast gets burned!
          for (let pi = this.powerups.length - 1; pi >= 0; pi--) {
            const pu = this.powerups[pi];
            if (pu.x === nx && pu.y === ny && pu.grace <= 0) {
              this.powerups.splice(pi, 1);
            }
          }
        }
      }
    }

    this.emit('bombExploded', {
      x: bx,
      y: by,
      range: b.range,
      pierce: b.pierce,
      destroyedSoft,
      isChain: b.age < 0.25,
    });
  }

  spawnFlameTile(x, y, isCenter, dirName, pierce) {
    this.flames.push({
      id: `fl_${this.nextUid++}`,
      x,
      y,
      timer: FLAME_DURATION,
      maxTimer: FLAME_DURATION,
      isCenter,
      dirName,
      pierce,
    });
  }

  updateFlames(dt) {
    for (let i = this.flames.length - 1; i >= 0; i--) {
      const f = this.flames[i];
      f.timer -= dt;
      if (f.timer <= 0) {
        this.flames.splice(i, 1);
        continue;
      }

      // Check lethal flame damage while flame is hot
      if (f.timer > FLAME_DURATION - FLAME_LETHAL_TIME) {
        for (const p of this.players) {
          if (!p.alive || p.invulnTimer > 0) continue;
          if (Math.hypot(p.x - f.x, p.y - f.y) < 0.62) {
            this.killPlayer(p, 'flame');
          }
        }
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - f.x, m.y - f.y) < 0.66) {
            m.alive = false;
            this.addScore(m.type.points);
            this.emit('monsterKilled', { monster: m, points: m.type.points, x: m.x, y: m.y });
          }
        }
      }
    }
  }

  updatePowerups(dt) {
    for (const pu of this.powerups) {
      pu.age += dt;
      if (pu.grace > 0) pu.grace = Math.max(0, pu.grace - dt);
    }
  }

  applyPowerup(p, pu) {
    const meta = POWERUP_META[pu.type];
    if (pu.type === POWERUP.BOMB) p.maxBombs = Math.min(8, p.maxBombs + 1);
    else if (pu.type === POWERUP.FIRE) p.fireRange = Math.min(8, p.fireRange + 1);
    else if (pu.type === POWERUP.SPEED) p.speedLevel = Math.min(5, p.speedLevel + 1);
    else if (pu.type === POWERUP.KICK) p.hasKick = true;
    else if (pu.type === POWERUP.REMOTE) p.hasRemote = true;
    else if (pu.type === POWERUP.PIERCE) p.hasPierce = true;
    else if (pu.type === POWERUP.SKULL) {
      p.curse = SKULL_CURSES[Math.floor(Math.random() * SKULL_CURSES.length)];
      p.curseTimer = 9.5;
      p.curseTransferCd = 0.8;
      this.emit('skullCurse', { player: p, curse: p.curse, x: pu.x, y: pu.y });
      return;
    }

    if (p.isHuman) this.addScore(150);
    this.emit('powerupPicked', { player: p, type: pu.type, label: meta?.label || '', color: meta?.color || '#fff', x: pu.x, y: pu.y });
  }

  bfsMonsterStep(sx, sy, tx, ty, maxDepth = 12) {
    const visited = new Uint8Array(BM_COLS * BM_ROWS);
    const queue = [{ x: sx, y: sy, firstDir: BM_DIR.NONE, dist: 0 }];
    visited[sy * BM_COLS + sx] = 1;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === tx && cur.y === ty && cur.firstDir !== BM_DIR.NONE) {
        return cur.firstDir;
      }
      if (cur.dist >= maxDepth) continue;

      for (const d of BM_DIRS) {
        const nx = cur.x + d.x;
        const ny = cur.y + d.y;
        if (nx <= 0 || nx >= BM_COLS - 1 || ny <= 0 || ny >= BM_ROWS - 1) continue;
        const k = ny * BM_COLS + nx;
        if (visited[k]) continue;
        if (this.grid[ny][nx] !== BM_TILE.EMPTY) continue;
        if (this.hasBombAt(nx, ny) || this.hasActiveFlameAt(nx, ny)) continue;
        visited[k] = 1;
        queue.push({
          x: nx,
          y: ny,
          firstDir: cur.firstDir === BM_DIR.NONE ? d : cur.firstDir,
          dist: cur.dist + 1,
        });
      }
    }
    return BM_DIR.NONE;
  }

  hasClearLineOfSight(x1, y1, x2, y2) {
    if (x1 !== x2 && y1 !== y2) return false;
    const dx = Math.sign(x2 - x1);
    const dy = Math.sign(y2 - y1);
    let cx = x1 + dx;
    let cy = y1 + dy;
    let steps = 0;
    while ((cx !== x2 || cy !== y2) && steps++ < 10) {
      if (this.grid[cy]?.[cx] !== BM_TILE.EMPTY || this.hasBombAt(cx, cy)) return false;
      cx += dx;
      cy += dy;
    }
    return true;
  }

  isTileImminentBlast(col, row) {
    if (this.hasActiveFlameAt(col, row)) return true;
    for (const b of this.bombs) {
      if (b.timer > 1.35) continue;
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      if (bx === col && Math.abs(by - row) <= b.range) return true;
      if (by === row && Math.abs(bx - col) <= b.range) return true;
    }
    return false;
  }

  updateMonsters(dt) {
    const alivePlayers = this.players.filter((p) => p.alive);

    for (const m of this.monsters) {
      if (!m.alive) continue;
      m.animTime += dt;
      if (m.idleRetryTimer > 0) m.idleRetryTimer -= dt;

      const cx = Math.round(m.x);
      const cy = Math.round(m.y);

      // Pick nearest alive player as chase/LOS target (supports Solo & Co-op!)
      let target = null;
      let targetDist = Infinity;
      for (const pl of alivePlayers) {
        const d = Math.hypot(pl.x - m.x, pl.y - m.y);
        if (d < targetDist) {
          targetDist = d;
          target = pl;
        }
      }
      const tx = target ? Math.round(target.x) : -1;
      const ty = target ? Math.round(target.y) : -1;

      // Minvo predator dash when spotting a player straight down an open hallway!
      m.dashActive = false;
      if (m.type.id === 'minvo' && target && this.hasClearLineOfSight(cx, cy, tx, ty)) {
        const dist = Math.abs(cx - tx) + Math.abs(cy - ty);
        if (dist > 0 && dist <= 7) {
          m.dashActive = true;
        }
      }

      const speedMult = m.dashActive ? 1.38 : 1.0;
      const step = m.type.speed * speedMult * dt;
      const nearCenter = Math.hypot(m.x - cx, m.y - cy) < 0.14;

      // Always re-evaluate if stopped (NONE) so monsters NEVER stay stuck after nearby walls are blasted!
      if (nearCenter) {
        const key = `${cx},${cy}`;
        const isStopped = m.dir === BM_DIR.NONE;
        const blockedAhead =
          isStopped ||
          this.grid[cy + m.dir.y]?.[cx + m.dir.x] !== BM_TILE.EMPTY ||
          this.hasBombAt(cx + m.dir.x, cy + m.dir.y) ||
          this.hasActiveFlameAt(cx + m.dir.x, cy + m.dir.y);

        const needDecision =
          (isStopped && m.idleRetryTimer <= 0) ||
          blockedAhead ||
          m.lastTileKey !== key;

        if (needDecision) {
          m.lastTileKey = key;
          m.x = cx;
          m.y = cy;

          const openDirs = BM_DIRS.filter((d) => {
            const nx = cx + d.x;
            const ny = cy + d.y;
            return (
              this.grid[ny]?.[nx] === BM_TILE.EMPTY &&
              !this.hasBombAt(nx, ny) &&
              !this.hasActiveFlameAt(nx, ny)
            );
          });

          if (openDirs.length === 0) {
            m.dir = BM_DIR.NONE;
            m.idleRetryTimer = 0.14; // Quickly retry until a wall or bomb clears!
          } else {
            // Prefer directions that don't walk into imminent blasts (smart Onil & Minvo dodge bombs!)
            const safeDirs = openDirs.filter((d) => !this.isTileImminentBlast(cx + d.x, cy + d.y));
            const candidates = (safeDirs.length > 0 && (m.type.id !== 'balloom' || Math.random() < 0.65))
              ? safeDirs
              : openDirs;

            // Avoid instant 180° ping-pong reversal when other turns exist
            const reverse = m.dir === BM_DIR.UP ? BM_DIR.DOWN
              : m.dir === BM_DIR.DOWN ? BM_DIR.UP
              : m.dir === BM_DIR.LEFT ? BM_DIR.RIGHT
              : m.dir === BM_DIR.RIGHT ? BM_DIR.LEFT
              : BM_DIR.NONE;
            const forwardCandidates = candidates.length > 1
              ? candidates.filter((d) => d !== reverse)
              : candidates;

            let chosen = BM_DIR.NONE;

            // 1. If fleeing an imminent bomb on current tile, prioritize escaping to a safe neighbor!
            if (this.isTileImminentBlast(cx, cy) && safeDirs.length > 0) {
              chosen = safeDirs[Math.floor(Math.random() * safeDirs.length)];
            }
            // 2. Minvo & Onil use real BFS pathfinding to weave around pillars toward nearest player!
            else if (target && m.type.id !== 'balloom' && Math.random() < m.type.chaseChance) {
              const depth = m.type.id === 'minvo' ? 14 : 9;
              const bfsDir = this.bfsMonsterStep(cx, cy, tx, ty, depth);
              if (bfsDir !== BM_DIR.NONE && candidates.includes(bfsDir)) {
                chosen = bfsDir;
              }
            }

            // 3. Dynamic intersection wandering: actively take turns at junctions instead of only hitting walls!
            if (chosen === BM_DIR.NONE) {
              const isJunction = forwardCandidates.length >= 2;
              if (!blockedAhead && forwardCandidates.includes(m.dir) && (!isJunction || Math.random() < 0.52)) {
                chosen = m.dir;
              } else {
                chosen = forwardCandidates[Math.floor(Math.random() * forwardCandidates.length)];
              }
            }

            m.dir = chosen;
          }
        }
      }

      if (m.dir !== BM_DIR.NONE) {
        const nx = m.x + m.dir.x * step;
        const ny = m.y + m.dir.y * step;
        // Keep neatly centered on perpendicular axis
        if (m.dir.x !== 0) m.y += (cy - m.y) * Math.min(1, dt * 16);
        if (m.dir.y !== 0) m.x += (cx - m.x) * Math.min(1, dt * 16);

        const checkC = m.dir.x > 0 ? Math.ceil(nx) : m.dir.x < 0 ? Math.floor(nx) : Math.round(m.x);
        const checkR = m.dir.y > 0 ? Math.ceil(ny) : m.dir.y < 0 ? Math.floor(ny) : Math.round(m.y);
        if (
          this.grid[checkR]?.[checkC] === BM_TILE.EMPTY &&
          !this.hasBombAt(checkC, checkR) &&
          !this.hasActiveFlameAt(checkC, checkR)
        ) {
          m.x = nx;
          m.y = ny;
        } else {
          m.x = Math.round(m.x);
          m.y = Math.round(m.y);
          m.lastTileKey = '';
          m.dir = BM_DIR.NONE;
          m.idleRetryTimer = 0;
        }
      }

      // Monster touches any alive player
      for (const pl of this.players) {
        if (!pl.alive || pl.invulnTimer > 0) continue;
        if (Math.hypot(pl.x - m.x, pl.y - m.y) < 0.62) {
          this.killPlayer(pl, 'monster');
        }
      }
    }
  }

  killPlayer(p, cause) {
    if (!p.alive) return;
    p.alive = false;
    p.deathTimer = 0;
    if (p.isHuman && !this.isDemoMode()) {
      this.deathHitstop = this.multiMode ? 0.14 : 0.22;
    }
    this.emit('playerDied', { player: p, cause, x: p.x, y: p.y });
  }

  checkWinOrLoss() {
    // 1. Live Attract Demo: emit demoEnded and reset silently when 1 or fewer bots survive
    if (this.isDemoMode()) {
      const alive = this.players.filter((p) => p.alive);
      if (alive.length <= 1 || this.roundTimer <= 0) {
        this.emit('demoEnded', { reason: 'roundEnd' });
        this.setupArena(true);
        this.emit('boardReset', { level: 1 });
      }
      return;
    }

    // 2. Battle Arena Mode (1..3 AI Rivals)
    if (this.isBattleMode()) {
      const alive = this.players.filter((p) => p.alive);
      if (alive.length <= 1 || this.roundTimer <= 0) {
        this.roundWinner = alive.length === 1 ? alive[0] : null;
        if (this.roundWinner) {
          const cur = (this.winCounts.get(this.roundWinner.id) || 0) + 1;
          this.winCounts.set(this.roundWinner.id, cur);
          if (this.roundWinner.isHuman) this.addScore(500);
        }
        this.state = BM_STATE.ROUND_OVER;
        this.stateTimer = 2.6;
        this.emit('roundOver', { winner: this.roundWinner });
      } else if (!this.multiMode && !this.continuePromptShown && alive.length >= 2) {
        const p1 = this.players.find((p) => p.isHuman);
        if (p1 && !p1.alive && p1.deathTimer >= 0.95) {
          this.continuePromptShown = true;
          this.state = BM_STATE.CONTINUE_PROMPT;
          this.continueTimer = 9.99;
          this.continueLastDigit = 9;
          this.continueLockTimer = 0.45;
          this.spectateFastForward = false;
          this.emit('continuePromptStart');
        }
      }
      return;
    }

    // 3. Co-op Stage Mode (Multi + Co-op)
    if (this.isCoopMode()) {
      const humans = this.players.filter((p) => p.isHuman);
      for (const p of humans) {
        if (!p.alive && p.deathTimer >= 0.95 && this.lives > 0) {
          this.lives--;
          p.alive = true;
          p.x = p.spawnX;
          p.y = p.spawnY;
          p.invulnTimer = 2.6;
          p.curse = null;
          p.curseTimer = 0;
        }
      }
      const allHumansDown = humans.length > 0 && humans.every((p) => !p.alive && p.deathTimer >= 0.95);
      if (allHumansDown && this.lives <= 0) {
        this.state = BM_STATE.GAME_OVER;
        this.endScreenLockTimer = 0.9;
        this.emit('gameOver', { score: this.score, highScore: this.highScore });
      }
      return;
    }

    // 4. Classic Solo Stage Mode (0 AI)
    const p1 = this.players[0];
    if (p1 && !p1.alive && p1.deathTimer >= 0.95) {
      this.lives--;
      if (this.lives <= 0) {
        this.state = BM_STATE.GAME_OVER;
        this.endScreenLockTimer = 0.9;
        this.emit('gameOver', { score: this.score, highScore: this.highScore });
      } else {
        // Respawn Player 1 at (1,1) with brief invulnerability shimmer!
        p1.alive = true;
        p1.x = 1;
        p1.y = 1;
        p1.invulnTimer = 2.4;
        p1.curse = null;
        p1.curseTimer = 0;
        this.bombs = [];
        this.flames = [];
        p1.activeBombs = 0;
      }
    }
  }
}
