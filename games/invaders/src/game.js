// SPACE INVADERS 3D — Authentic 1978 Arcade Gameplay Engine, Destructible Voxel Shields & Attract AI

import {
  ALIEN_BULLET_SPEED,
  ARENA_D,
  ARENA_W,
  EXTRA_LIFE_EVERY,
  EXTRA_LIFE_FIRST,
  HI_SCORE_KEY,
  INVADER_COLS,
  INVADER_COL_SPACING,
  INVADER_ROWS,
  INVADER_ROW_SPACING,
  INVADER_START_Z,
  INVADER_TYPES,
  INVASION_LINE_Z,
  PLAYER_BULLET_SPEED,
  PLAYER_SPEED,
  PLAYER_Z,
  ROW_KIND,
  SHIELD_BLUEPRINT,
  SHIELD_VOXEL_D,
  SHIELD_VOXEL_W,
  SHIELD_Z,
  UFO_SCORE_TABLE,
  UFO_Z,
} from './constants.js';

function loadHiScore() {
  try {
    const v = parseInt(localStorage.getItem(HI_SCORE_KEY) || '0', 10);
    return Number.isFinite(v) && v >= 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveHiScore(score) {
  try {
    localStorage.setItem(HI_SCORE_KEY, String(Math.floor(score)));
  } catch { /* ignore */ }
}

export class InvadersGame {
  constructor({ renderer, audio, ui, isPortalDemo = false, onRumble = null }) {
    this.renderer = renderer;
    this.audio = audio;
    this.ui = ui;
    this.isPortalDemo = isPortalDemo;
    this.onRumble = onRumble;

    this.state = 'attract'; // attract | wave_intro | playing | player_hit | paused | gameover
    this.score = 0;
    this.hiScore = loadHiScore();
    this.lives = 3;
    this.wave = 1;
    this.nextExtraLife = EXTRA_LIFE_FIRST;
    this.shotCounter = 0;
    this.bulletSeq = 0;

    this.player = {
      x: ARENA_W * 0.5,
      vx: 0,
      alive: true,
      recoil: 0,
      muzzleFlash: 0,
      invulnTimer: 0,
    };

    this.invaders = [];
    this.shields = [];
    this.shieldsDirty = true;
    this.playerBullet = null;
    this.alienBullets = [];
    this.ufo = { active: false, x: 0, dir: 1, cooldown: 14 };

    this.fleetDir = 1;
    this.animFrame = 0;
    this.stepTimer = 0;
    this.stepBounce = 0;
    this.alienFireTimer = 1.0;
    this.plungerCol = 0;
    this.stateTimer = 0;
    this.lowestInvaderZ = INVADER_START_Z;

    this._initWave(1, true);
    this.ui.showOverlay('title');
    this.syncHud();
  }

  _buildShields() {
    const rows = SHIELD_BLUEPRINT.length;
    const cols = SHIELD_BLUEPRINT[0].length;
    const positions = [2.25, 5.28, 8.32, 11.35];
    this.shields = positions.map((sx) => {
      const cells = new Uint8Array(rows * cols);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          cells[r * cols + c] = SHIELD_BLUEPRINT[r][c] === '#' ? 1 : 0;
        }
      }
      return { x: sx, z: SHIELD_Z, rows, cols, cells, originalCells: new Uint8Array(cells) };
    });
    this.shieldsDirty = true;
  }

  _initWave(waveNum, rebuildShields = true) {
    this.wave = waveNum;
    if (rebuildShields) this._buildShields();

    this.invaders = [];
    const fleetW = (INVADER_COLS - 1) * INVADER_COL_SPACING;
    const startX = (ARENA_W - fleetW) * 0.5;
    const waveDrop = Math.min(2.6, ((waveNum - 1) % 8) * 0.38);

    for (let r = 0; r < INVADER_ROWS; r++) {
      const kind = ROW_KIND[r];
      for (let c = 0; c < INVADER_COLS; c++) {
        this.invaders.push({
          id: `w${waveNum}_r${r}_c${c}`,
          row: r,
          col: c,
          kind,
          points: INVADER_TYPES[kind].points,
          x: startX + c * INVADER_COL_SPACING,
          z: INVADER_START_Z + waveDrop + r * INVADER_ROW_SPACING,
          alive: true,
        });
      }
    }

    this.fleetDir = 1;
    this.animFrame = 0;
    this.stepTimer = 0.55;
    this.stepBounce = 0;
    this.playerBullet = null;
    this.alienBullets = [];
    this.alienFireTimer = Math.max(0.42, 1.05 - waveNum * 0.06);
    this.ufo.active = false;
    this.ufo.cooldown = 12 + Math.random() * 7;
    this.audio.setUfoActive(false);
    this.lowestInvaderZ = INVADER_START_Z + waveDrop + (INVADER_ROWS - 1) * INVADER_ROW_SPACING;
  }

  startNewGame() {
    this.audio.unlock();
    this.isPortalDemo = false;
    this.score = 0;
    this.lives = 3;
    this.shotCounter = 0;
    this.nextExtraLife = EXTRA_LIFE_FIRST;
    this.player.x = ARENA_W * 0.5;
    this.player.vx = 0;
    this.player.alive = true;
    this.player.invulnTimer = 0.8;
    this._initWave(1, true);
    this._enterWaveIntro();
  }

  _enterWaveIntro() {
    this.state = 'wave_intro';
    this.stateTimer = 1.25;
    this.ui.showOverlay(null);
    this.ui.showBanner(`WAVE ${String(this.wave).padStart(2, '0')}`, 'DEFEND THE SECTOR');
    this.syncHud();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.audio.setUfoActive(false);
      this.ui.showOverlay('pause');
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.ui.showOverlay(null);
      if (this.ufo.active) this.audio.setUfoActive(true);
    }
  }

  addScore(pts, popupPos = null, popupColor = '#ffe229') {
    this.score += pts;
    if (this.score > this.hiScore) {
      this.hiScore = this.score;
      saveHiScore(this.hiScore);
    }
    if (popupPos && this.state === 'playing') {
      const sc = this.renderer.worldToScreen(popupPos.x, 0.75, popupPos.z);
      this.ui.spawnPopup(`+${pts}`, sc.x, sc.y, popupColor);
    }
    if (this.state === 'playing' && this.score >= this.nextExtraLife) {
      this.lives = Math.min(6, this.lives + 1);
      this.nextExtraLife = this.nextExtraLife === EXTRA_LIFE_FIRST
        ? EXTRA_LIFE_EVERY
        : this.nextExtraLife + EXTRA_LIFE_EVERY;
      this.audio.playExtraLife();
      const sc = this.renderer.worldToScreen(this.player.x, 1.0, PLAYER_Z);
      this.ui.spawnPopup('1UP!', sc.x, sc.y, '#4eff9f');
    }
  }

  _hitShield(x, z, blastR, isFromTop) {
    for (const sh of this.shields) {
      const halfW = (sh.cols * SHIELD_VOXEL_W) * 0.5;
      const halfD = (sh.rows * SHIELD_VOXEL_D) * 0.5;
      if (x < sh.x - halfW - 0.12 || x > sh.x + halfW + 0.12) continue;
      if (z < sh.z - halfD - 0.12 || z > sh.z + halfD + 0.12) continue;

      // Check if any solid cell is touched near (x, z)
      let hitCell = false;
      for (let r = 0; r < sh.rows; r++) {
        const cz = sh.z + r * SHIELD_VOXEL_D - halfD + SHIELD_VOXEL_D * 0.5;
        if (Math.abs(cz - z) > 0.14) continue;
        for (let c = 0; c < sh.cols; c++) {
          if (!sh.cells[r * sh.cols + c]) continue;
          const cx = sh.x + c * SHIELD_VOXEL_W - halfW + SHIELD_VOXEL_W * 0.5;
          if (Math.abs(cx - x) <= 0.13) {
            hitCell = true;
            break;
          }
        }
        if (hitCell) break;
      }

      if (!hitCell) continue;

      // Carve realistic irregular 3D voxel blast crater!
      const craterZ = z + (isFromTop ? 0.08 : -0.08);
      for (let r = 0; r < sh.rows; r++) {
        const cz = sh.z + r * SHIELD_VOXEL_D - halfD + SHIELD_VOXEL_D * 0.5;
        for (let c = 0; c < sh.cols; c++) {
          if (!sh.cells[r * sh.cols + c]) continue;
          const cx = sh.x + c * SHIELD_VOXEL_W - halfW + SHIELD_VOXEL_W * 0.5;
          const d = Math.hypot(cx - x, cz - craterZ);
          if (d < blastR * (0.78 + Math.random() * 0.42)) {
            sh.cells[r * sh.cols + c] = 0;
          }
        }
      }
      this.shieldsDirty = true;
      return true;
    }
    return false;
  }

  _erodeShieldsByInvaders() {
    let changed = false;
    for (const inv of this.invaders) {
      if (!inv.alive || inv.z < SHIELD_Z - 1.0) continue;
      for (const sh of this.shields) {
        const halfW = (sh.cols * SHIELD_VOXEL_W) * 0.5;
        const halfD = (sh.rows * SHIELD_VOXEL_D) * 0.5;
        if (Math.abs(inv.x - sh.x) > halfW + 0.5) continue;
        for (let r = 0; r < sh.rows; r++) {
          const cz = sh.z + r * SHIELD_VOXEL_D - halfD + SHIELD_VOXEL_D * 0.5;
          if (Math.abs(cz - inv.z) > 0.52) continue;
          for (let c = 0; c < sh.cols; c++) {
            if (!sh.cells[r * sh.cols + c]) continue;
            const cx = sh.x + c * SHIELD_VOXEL_W - halfW + SHIELD_VOXEL_W * 0.5;
            if (Math.abs(cx - inv.x) < 0.48) {
              sh.cells[r * sh.cols + c] = 0;
              changed = true;
            }
          }
        }
      }
    }
    if (changed) this.shieldsDirty = true;
  }

  _firePlayerLaser(isAttract = false) {
    if (!this.player.alive || this.playerBullet) return;
    this.playerBullet = { x: this.player.x, z: PLAYER_Z - 0.65 };
    this.player.recoil = 1.0;
    this.player.muzzleFlash = 1.0;
    if (!isAttract) {
      this.shotCounter++;
      this.audio.playShoot();
    }
  }

  _fireAlienBolt() {
    // Max simultaneous alien bolts scales gently by wave (3 -> 5)
    const maxBolts = Math.min(5, 3 + Math.floor((this.wave - 1) / 2));
    if (this.alienBullets.length >= maxBolts) return;

    // Gather bottom-most living invader in each column
    const bottomByCol = [];
    for (let c = 0; c < INVADER_COLS; c++) {
      let lowest = null;
      for (const inv of this.invaders) {
        if (inv.alive && inv.col === c && (!lowest || inv.row > lowest.row)) {
          lowest = inv;
        }
      }
      if (lowest) bottomByCol.push(lowest);
    }
    if (!bottomByCol.length) return;

    const r = Math.random();
    let shooter = null;
    let kind = 'plunger';
    let speed = ALIEN_BULLET_SPEED + Math.min(2.8, (this.wave - 1) * 0.32);

    if (r < 0.42) {
      // Rolling shot: aimed from column nearest player!
      kind = 'rolling';
      let bestDist = Infinity;
      for (const cand of bottomByCol) {
        const d = Math.abs(cand.x - this.player.x);
        if (d < bestDist) { bestDist = d; shooter = cand; }
      }
    } else if (r < 0.78) {
      // Plunger shot: sweeps columns
      kind = 'plunger';
      shooter = bottomByCol[this.plungerCol % bottomByCol.length];
      this.plungerCol++;
    } else {
      // Squiggly shot: faster lightning bolt!
      kind = 'squiggly';
      speed *= 1.24;
      shooter = bottomByCol[Math.floor(Math.random() * bottomByCol.length)];
    }

    if (!shooter) return;
    this.alienBullets.push({
      id: `ab_${++this.bulletSeq}`,
      kind,
      x: shooter.x,
      z: shooter.z + 0.45,
      speed,
    });
  }

  _computeAttractInput() {
    // Dodge any incoming alien bolt within danger corridor
    let move = 0;
    let dangerBolt = null;
    for (const ab of this.alienBullets) {
      if (ab.z > SHIELD_Z - 1.5 && ab.z < PLAYER_Z + 0.3 && Math.abs(ab.x - this.player.x) < 1.1) {
        if (!dangerBolt || ab.z > dangerBolt.z) dangerBolt = ab;
      }
    }
    if (dangerBolt) {
      move = this.player.x >= dangerBolt.x ? 1 : -1;
      if (this.player.x < 1.5) move = 1;
      if (this.player.x > ARENA_W - 1.5) move = -1;
      return { move, targetX: null, fire: false };
    }

    // Otherwise track UFO or nearest lowest invader!
    let targetX = ARENA_W * 0.5;
    if (this.ufo.active) {
      targetX = this.ufo.x;
    } else {
      let best = null;
      for (const inv of this.invaders) {
        if (!inv.alive) continue;
        if (!best || inv.z > best.z || (inv.z === best.z && Math.abs(inv.x - this.player.x) < Math.abs(best.x - this.player.x))) {
          best = inv;
        }
      }
      if (best) targetX = best.x;
    }

    const diff = targetX - this.player.x;
    if (Math.abs(diff) > 0.25) move = Math.sign(diff);
    return { move, targetX: null, fire: Math.abs(diff) < 0.72 };
  }

  step(dt, input) {
    // Decay recoil, muzzle flash & step bounce
    this.player.recoil = Math.max(0, this.player.recoil - dt * 7.5);
    this.player.muzzleFlash = Math.max(0, this.player.muzzleFlash - dt * 11.0);
    this.stepBounce = Math.max(0, this.stepBounce - dt * 6.5);
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);

    if (this.state === 'paused' || this.state === 'gameover') {
      this.renderer.render(this, dt);
      return;
    }

    if (this.state === 'wave_intro') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'playing';
        this.ui.hideBanner();
      }
      this.renderer.render(this, dt);
      return;
    }

    if (this.state === 'player_hit') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        if (this.lives <= 0) {
          this.state = 'gameover';
          this.audio.setUfoActive(false);
          this.audio.playGameOver();
          this.ui.showGameOver({ score: this.score, hiScore: this.hiScore, wave: this.wave });
        } else {
          this.player.alive = true;
          this.player.x = ARENA_W * 0.5;
          this.player.invulnTimer = 2.0;
          this.alienBullets = [];
          this.state = 'playing';
          if (this.ufo.active) this.audio.setUfoActive(true);
        }
        this.syncHud();
      }
      this.renderer.render(this, dt);
      return;
    }

    const isAttract = this.state === 'attract';
    const ctrl = isAttract ? this._computeAttractInput() : input;

    // 1. Player movement (supports smooth pointer/touch X target AND keyboard/gamepad velocity!)
    if (this.player.alive) {
      const prevX = this.player.x;
      if (ctrl.targetX !== null && ctrl.targetX !== undefined) {
        const clamped = Math.max(0.85, Math.min(ARENA_W - 0.85, ctrl.targetX));
        const delta = clamped - this.player.x;
        const maxStep = PLAYER_SPEED * 2.4 * dt;
        this.player.x += Math.max(-maxStep, Math.min(maxStep, delta));
      } else if (ctrl.move) {
        this.player.x += ctrl.move * PLAYER_SPEED * dt;
        this.player.x = Math.max(0.85, Math.min(ARENA_W - 0.85, this.player.x));
      }
      this.player.vx = (this.player.x - prevX) / Math.max(0.001, dt);

      if (ctrl.fire) {
        this._firePlayerLaser(isAttract);
      }
    }

    // 2. Fleet Step March (Authentic Accelerating Heartbeat!)
    let aliveCount = 0;
    let minX = Infinity, maxX = -Infinity, maxZ = 0;
    for (const inv of this.invaders) {
      if (!inv.alive) continue;
      aliveCount++;
      if (inv.x < minX) minX = inv.x;
      if (inv.x > maxX) maxX = inv.x;
      if (inv.z > maxZ) maxZ = inv.z;
    }
    this.lowestInvaderZ = maxZ;

    if (aliveCount === 0) {
      if (isAttract) {
        this._initWave(1, true);
      } else {
        this.audio.playWaveClear();
        this.onRumble?.(0.35, 0.55, 220);
        this._initWave(this.wave + 1, true);
        this._enterWaveIntro();
      }
      this.renderer.render(this, dt);
      return;
    }

    // Authentic Space Invaders acceleration curve: steady at 55, frantic at 1!
    const fracLeft = (aliveCount - 1) / (INVADER_ROWS * INVADER_COLS - 1);
    const waveFactor = Math.max(0.58, 1.0 - (this.wave - 1) * 0.055);
    const stepInterval = (0.068 + Math.pow(fracLeft, 1.48) * 0.56) * waveFactor;

    this.stepTimer -= dt;
    if (this.stepTimer <= 0) {
      this.stepTimer = stepInterval;
      this.animFrame = 1 - this.animFrame;
      this.stepBounce = 1.0;

      const stepX = aliveCount === 1 ? 0.44 : 0.30;
      const wouldHitRight = this.fleetDir > 0 && maxX + stepX > ARENA_W - 0.65;
      const wouldHitLeft = this.fleetDir < 0 && minX - stepX < 0.65;

      if (wouldHitRight || wouldHitLeft) {
        this.fleetDir *= -1;
        for (const inv of this.invaders) {
          if (inv.alive) inv.z += 0.56;
        }
        this._erodeShieldsByInvaders();
      } else {
        for (const inv of this.invaders) {
          if (inv.alive) inv.x += this.fleetDir * stepX;
        }
      }

      if (!isAttract) {
        this.audio.playMarchStep(1 - fracLeft);
      }

      // Check ground invasion breach!
      let breached = false;
      for (const inv of this.invaders) {
        if (inv.alive && inv.z >= INVASION_LINE_Z) { breached = true; break; }
      }
      if (breached) {
        if (isAttract) {
          this._initWave(1, true);
        } else {
          this.lives = 0;
          this._triggerPlayerHit();
          return;
        }
      }
    }

    // 3. Mystery UFO Saucer
    if (this.ufo.active) {
      this.ufo.x += this.ufo.dir * 3.85 * dt;
      if ((this.ufo.dir > 0 && this.ufo.x > ARENA_W + 1.4) || (this.ufo.dir < 0 && this.ufo.x < -1.4)) {
        this.ufo.active = false;
        this.ufo.cooldown = 15 + Math.random() * 9;
        this.audio.setUfoActive(false);
      }
    } else if (aliveCount >= 7) {
      this.ufo.cooldown -= dt;
      if (this.ufo.cooldown <= 0) {
        this.ufo.active = true;
        this.ufo.dir = Math.random() < 0.5 ? 1 : -1;
        this.ufo.x = this.ufo.dir > 0 ? -1.1 : ARENA_W + 1.1;
        if (!isAttract) this.audio.setUfoActive(true);
      }
    }

    // 4. Alien Firing Cadence
    this.alienFireTimer -= dt;
    if (this.alienFireTimer <= 0) {
      this._fireAlienBolt();
      const baseFire = Math.max(0.32, 0.92 - (this.wave - 1) * 0.065);
      this.alienFireTimer = baseFire * (0.6 + Math.random() * 0.75);
    }

    // 5. Update Player Laser Bolt
    if (this.playerBullet) {
      this.playerBullet.z -= PLAYER_BULLET_SPEED * dt;
      let consumed = false;

      if (this.playerBullet.z < 0.1) {
        this.renderer.spawnExplosion(this.playerBullet.x, 0.42, 0.15, 0x3ee8ff, 8, 0.6);
        consumed = true;
      }

      // Shield erosion from below
      if (!consumed && this._hitShield(this.playerBullet.x, this.playerBullet.z, 0.24, false)) {
        this.renderer.spawnExplosion(this.playerBullet.x, 0.35, this.playerBullet.z, 0x2eff88, 7, 0.55);
        if (!isAttract) this.audio.playShieldChip();
        consumed = true;
      }

      // Mid-air Alien Bolt Interception!
      if (!consumed) {
        for (let i = this.alienBullets.length - 1; i >= 0; i--) {
          const ab = this.alienBullets[i];
          if (Math.abs(ab.x - this.playerBullet.x) < 0.34 && Math.abs(ab.z - this.playerBullet.z) < 0.52) {
            this.alienBullets.splice(i, 1);
            this.renderer.spawnExplosion(this.playerBullet.x, 0.42, this.playerBullet.z, 0xffe84d, 12, 0.75);
            if (!isAttract) {
              this.audio.playIntercept();
              this.addScore(10, { x: this.playerBullet.x, z: this.playerBullet.z }, '#ffe84d');
            }
            consumed = true;
            break;
          }
        }
      }

      // Mystery UFO Hit!
      if (!consumed && this.ufo.active) {
        if (Math.abs(this.playerBullet.x - this.ufo.x) < 0.85 && Math.abs(this.playerBullet.z - UFO_Z) < 0.55) {
          const bonus = UFO_SCORE_TABLE[(Math.max(0, this.shotCounter - 1)) % UFO_SCORE_TABLE.length];
          this.ufo.active = false;
          this.ufo.cooldown = 16 + Math.random() * 8;
          this.audio.setUfoActive(false);
          this.renderer.spawnExplosion(this.ufo.x, 0.55, UFO_Z, 0xff264c, 32, 1.45);
          this.renderer.triggerShake(0.32, 0.32);
          if (!isAttract) {
            this.audio.playUfoHit();
            this.onRumble?.(0.55, 0.45, 190);
            this.addScore(bonus, { x: this.ufo.x, z: UFO_Z }, '#ff527a');
          }
          consumed = true;
        }
      }

      // Invader Hit!
      if (!consumed) {
        for (const inv of this.invaders) {
          if (!inv.alive) continue;
          if (Math.abs(this.playerBullet.x - inv.x) < 0.45 && Math.abs(this.playerBullet.z - inv.z) < 0.44) {
            inv.alive = false;
            const spec = INVADER_TYPES[inv.kind];
            this.renderer.spawnExplosion(inv.x, 0.48, inv.z, spec.color, 18, 1.0);
            this.renderer.triggerShake(0.10, 0.12);
            if (!isAttract) {
              this.audio.playInvaderKill(inv.kind);
              this.onRumble?.(0.22, 0.16, 60);
              this.addScore(inv.points, { x: inv.x, z: inv.z }, `#${spec.color.toString(16).padStart(6, '0')}`);
            }
            consumed = true;
            break;
          }
        }
      }

      if (consumed) this.playerBullet = null;
    }

    // 6. Update Alien Bolts
    for (let i = this.alienBullets.length - 1; i >= 0; i--) {
      const ab = this.alienBullets[i];
      ab.z += ab.speed * dt;

      if (ab.z > ARENA_D - 0.15) {
        this.renderer.spawnExplosion(ab.x, 0.18, ARENA_D - 0.2, 0xff8a29, 6, 0.45);
        this.alienBullets.splice(i, 1);
        continue;
      }

      // Shield erosion from above
      if (this._hitShield(ab.x, ab.z, 0.30, true)) {
        this.renderer.spawnExplosion(ab.x, 0.35, ab.z, 0x2eff88, 9, 0.65);
        if (!isAttract) this.audio.playShieldChip();
        this.alienBullets.splice(i, 1);
        continue;
      }

      // Player Cannon Hit!
      if (this.player.alive && this.player.invulnTimer <= 0 &&
          Math.abs(ab.x - this.player.x) < 0.56 && Math.abs(ab.z - PLAYER_Z) < 0.46) {
        this.alienBullets.splice(i, 1);
        if (isAttract) {
          this.renderer.spawnExplosion(this.player.x, 0.4, PLAYER_Z, 0x2df578, 20, 1.1);
          this.player.invulnTimer = 1.6;
        } else {
          this.lives--;
          this._triggerPlayerHit();
          return;
        }
      }
    }

    if (!isAttract) this.syncHud();
    this.renderer.render(this, dt);
  }

  _triggerPlayerHit() {
    this.player.alive = false;
    this.playerBullet = null;
    this.state = 'player_hit';
    this.stateTimer = 1.45;
    this.audio.setUfoActive(false);
    this.audio.playPlayerHit();
    this.renderer.spawnExplosion(this.player.x, 0.45, PLAYER_Z, 0x2df578, 36, 1.5);
    this.renderer.triggerShake(0.42, 0.38);
    this.onRumble?.(0.85, 0.6, 320);
    this.syncHud();
  }

  syncHud() {
    this.ui.updateHud({
      score: this.score,
      hiScore: this.hiScore,
      wave: this.wave,
      lives: this.lives,
    });
  }
}
