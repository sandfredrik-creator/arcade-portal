// MISSILE COMMAND — Core 1980-Faithful Game Engine (Smart Auto-Nearest + Manual 3-Silo Defense)
// Features: ICBMs, MIRV splits, Bombers, Satellites, dodging Smart Bombs, chain-reaction plasma domes,
// animated end-of-wave bonus tally, Bonus City reconstruction every 10,000 pts, and live AI attract demo.

import {
  WORLD_W,
  WORLD_H,
  GROUND_Y,
  MIN_TARGET_Y,
  MAX_TARGET_Y,
  SILO_MAX_AMMO,
  SILO_CONFIGS,
  CITY_XS,
  ABM_MAX_RADIUS,
  CHAIN_MAX_RADIUS,
  CITY_BLAST_RADIUS,
  EXPLOSION_GROW,
  EXPLOSION_HOLD,
  EXPLOSION_FADE,
  SCORE_ICBM,
  SCORE_BOMBER,
  SCORE_SAT,
  SCORE_SMART,
  SCORE_BONUS_MISSILE,
  SCORE_BONUS_CITY,
  BONUS_CITY_EVERY,
  BIOMES,
  getWaveMultiplier,
} from './constants.js';

const HI_SCORE_KEY = 'iso_missile_hiscore_v1';

export class MissileCommandGame {
  constructor(audio, onHudUpdate) {
    this.audio = audio;
    this.onHudUpdate = onHudUpdate || (() => {});
    this.highScore = this._loadHighScore();
    this.isAttractDemo = false;

    this.state = this._createInitialState();
    this._setupAttractDemo();
  }

  _loadHighScore() {
    try {
      const v = parseInt(localStorage.getItem(HI_SCORE_KEY) || '0', 10);
      return Number.isFinite(v) && v >= 0 ? v : 0;
    } catch {
      return 0;
    }
  }

  _saveHighScore() {
    try {
      localStorage.setItem(HI_SCORE_KEY, String(this.highScore));
    } catch { /* ignore */ }
  }

  _createInitialState() {
    return {
      phase: 'title', // 'title' | 'wave_intro' | 'playing' | 'paused' | 'wave_tally' | 'ending' | 'gameover'
      time: 0,
      phaseTimer: 0,
      score: 0,
      highScore: this.highScore,
      wave: 1,
      biomeIndex: 0,
      nextBonusCityScore: BONUS_CITY_EVERY,
      bonusCitiesBanked: 0,
      cities: CITY_XS.map((x, idx) => ({
        id: idx,
        x,
        y: GROUND_Y,
        alive: true,
        rubbleSeed: idx * 31 + 7,
        rebuildAnim: 0,
      })),
      silos: SILO_CONFIGS.map((cfg) => ({
        ...cfg,
        alive: true,
        ammo: SILO_MAX_AMMO,
        muzzleFlash: 0,
        warnFlash: 0,
      })),
      reticle: { x: WORLD_W * 0.5, y: WORLD_H * 0.42 },
      playerMissiles: [],
      enemyMissiles: [],
      flyers: [], // bombers & satellites
      smartBombs: [],
      explosions: [],
      particles: [],
      popups: [],
      // Wave scheduling
      icbmsToSpawn: 0,
      icbmSpawnTimer: 0,
      flyersToSpawn: 0,
      flyerSpawnTimer: 0,
      smartToSpawn: 0,
      smartSpawnTimer: 0,
      aiFireCooldown: 0.65,
      // Tally state
      tally: {
        stage: 'missiles', // 'missiles' | 'cities' | 'bonus' | 'done'
        tickTimer: 0,
        missilesCounted: 0,
        missilePoints: 0,
        citiesCounted: 0,
        cityPoints: 0,
        rebuiltCity: false,
      },
      // FX state
      shakeTime: 0,
      shakeMax: 0.25,
      shakeIntensity: 0,
      skyFlash: 0,
      skyFlashColor: '62, 232, 255',
      radarAngle: 0,
      lastHitCombo: 0,
      activeSmartAlert: false,
    };
  }

  _setupAttractDemo() {
    this.isAttractDemo = true;
    const s = this._createInitialState();
    this.state = s;
    s.phase = 'title';
    s.biomeIndex = 0;
    s.icbmsToSpawn = 999;
    s.icbmSpawnTimer = 0.4;
    s.flyersToSpawn = 99;
    s.flyerSpawnTimer = 4.5;
    s.aiFireCooldown = 0.7;
    this._emitHud();
  }

  startNewGame() {
    this.audio.unlock();
    this.isAttractDemo = false;
    const s = this._createInitialState();
    this.state = s;
    this._beginWave(1);
  }

  togglePause() {
    const s = this.state;
    if (s.phase === 'playing' || s.phase === 'wave_intro') {
      s.prevPhase = s.phase;
      s.phase = 'paused';
      this._emitHud();
      return true;
    }
    if (s.phase === 'paused') {
      s.phase = s.prevPhase || 'playing';
      this._emitHud();
      return false;
    }
    return false;
  }

  _beginWave(waveNum) {
    const s = this.state;
    s.wave = waveNum;
    s.biomeIndex = (waveNum - 1) % BIOMES.length;
    s.phase = 'wave_intro';
    s.phaseTimer = 2.05;

    // Refill all 3 silos every wave (classic 1980 Missile Command!)
    for (const silo of s.silos) {
      silo.alive = true;
      silo.ammo = SILO_MAX_AMMO;
      silo.muzzleFlash = 0;
      silo.warnFlash = 0;
    }

    s.playerMissiles = [];
    s.enemyMissiles = [];
    s.flyers = [];
    s.smartBombs = [];
    s.explosions = [];
    s.activeSmartAlert = false;

    // Classic escalating threat counts
    s.icbmsToSpawn = Math.min(34, 10 + waveNum * 2);
    s.icbmSpawnTimer = 0.45;
    s.flyersToSpawn = waveNum >= 2 ? Math.min(5, Math.floor(waveNum * 0.65)) : 0;
    s.flyerSpawnTimer = 4.2 + Math.random() * 2.0;
    s.smartToSpawn = waveNum >= 6 ? Math.min(5, waveNum - 4) : 0;
    s.smartSpawnTimer = 5.5 + Math.random() * 2.5;

    if (!this.isAttractDemo) {
      this.audio.playWaveAlert();
    }
    this._emitHud();
  }

  setReticle(worldX, worldY) {
    const s = this.state;
    s.reticle.x = Math.max(24, Math.min(WORLD_W - 24, worldX));
    s.reticle.y = Math.max(MIN_TARGET_Y, Math.min(MAX_TARGET_Y, worldY));
  }

  moveReticle(dx, dy) {
    this.setReticle(this.state.reticle.x + dx, this.state.reticle.y + dy);
  }

  // Smart Auto-Nearest silo selection (or direct battery when preferredSilo is 0, 1, or 2)
  fireAt(tx, ty, preferredSilo = null) {
    const s = this.state;
    if (s.phase !== 'playing' && s.phase !== 'title') return false;

    const clampedX = Math.max(24, Math.min(WORLD_W - 24, tx));
    const clampedY = Math.max(MIN_TARGET_Y, Math.min(MAX_TARGET_Y, ty));
    s.reticle.x = clampedX;
    s.reticle.y = clampedY;

    let chosen = null;
    if (preferredSilo !== null && s.silos[preferredSilo]) {
      const cand = s.silos[preferredSilo];
      if (cand.alive && cand.ammo > 0) {
        chosen = cand;
      } else {
        cand.warnFlash = 0.35;
        if (!this.isAttractDemo) this.audio.playEmpty();
        return false;
      }
    } else {
      let bestScore = Infinity;
      for (const silo of s.silos) {
        if (!silo.alive || silo.ammo <= 0) continue;
        // Slight preference for fast DELTA battery near center
        const dist = Math.hypot(clampedX - silo.x, clampedY - silo.y);
        const bias = silo.id === 1 ? -45 : 0;
        if (dist + bias < bestScore) {
          bestScore = dist + bias;
          chosen = silo;
        }
      }
    }

    if (!chosen) {
      if (!this.isAttractDemo) {
        for (const silo of s.silos) silo.warnFlash = 0.32;
        this.audio.playEmpty();
      }
      return false;
    }

    chosen.ammo--;
    chosen.muzzleFlash = 0.16;

    const dx = clampedX - chosen.x;
    const dy = clampedY - chosen.y;
    const dist = Math.max(10, Math.hypot(dx, dy));
    const vx = (dx / dist) * chosen.speed;
    const vy = (dy / dist) * chosen.speed;

    s.playerMissiles.push({
      siloId: chosen.id,
      sx: chosen.x,
      sy: chosen.y - 6,
      x: chosen.x,
      y: chosen.y - 6,
      tx: clampedX,
      ty: clampedY,
      vx,
      vy,
      totalTime: dist / chosen.speed,
      elapsed: 0,
      color: chosen.id === 1 ? '#2eff8a' : '#3ee8ff',
    });

    // Subtle launch smoke burst
    for (let i = 0; i < 6; i++) {
      s.particles.push({
        x: chosen.x + (Math.random() - 0.5) * 14,
        y: chosen.y - 6,
        vx: (Math.random() - 0.5) * 75,
        vy: -25 - Math.random() * 55,
        size: 3 + Math.random() * 4,
        color: i % 2 === 0 ? '#d8f4ff' : chosen.color,
        life: 0.25 + Math.random() * 0.22,
        maxLife: 0.47,
        gravity: -15,
      });
    }

    if (!this.isAttractDemo) {
      this.audio.playLaunch(chosen.id === 1);
    }
    this._emitHud();
    return true;
  }

  _addScore(pts) {
    if (this.isAttractDemo) return;
    const s = this.state;
    s.score += pts;
    if (s.score > this.highScore) {
      this.highScore = s.score;
      s.highScore = this.highScore;
      this._saveHighScore();
    }
    while (s.score >= s.nextBonusCityScore) {
      s.nextBonusCityScore += BONUS_CITY_EVERY;
      s.bonusCitiesBanked++;
      this._spawnPopup(WORLD_W * 0.5, 160, 'BONUS CITY BANKED!', '#2eff8a', true);
      this.audio.playBonusCity();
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

  _spawnExplosion(x, y, maxRadius, kind = 'abm', combo = 0) {
    const s = this.state;
    const colorSets = {
      abm: { core: '#ffffff', mid: '#3ee8ff', outer: '#0d6bff', sky: '62, 232, 255' },
      delta: { core: '#ffffff', mid: '#2eff8a', outer: '#0ea866', sky: '46, 255, 138' },
      chain: { core: '#fffde0', mid: '#ffe229', outer: '#ff5c26', sky: '255, 184, 48' },
      city: { core: '#ffffff', mid: '#ff9038', outer: '#ff1f4a', sky: '255, 72, 62' },
    };
    const palette = colorSets[kind] || colorSets.abm;
    s.explosions.push({
      x,
      y,
      kind,
      maxRadius,
      radius: 6,
      elapsed: 0,
      growDur: EXPLOSION_GROW,
      holdDur: EXPLOSION_HOLD,
      fadeDur: EXPLOSION_FADE,
      palette,
      combo,
      active: true,
    });
    s.skyFlash = Math.min(0.45, s.skyFlash + (kind === 'city' ? 0.36 : 0.12));
    s.skyFlashColor = palette.sky;

    const sparkCount = kind === 'city' ? 28 : kind === 'chain' ? 14 : 10;
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (kind === 'city' ? 95 : 55) + Math.random() * (kind === 'city' ? 210 : 120);
      s.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (kind === 'city' ? 85 : 0),
        size: 2 + Math.random() * (kind === 'city' ? 4.5 : 2.8),
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? palette.mid : palette.outer,
        life: 0.35 + Math.random() * (kind === 'city' ? 0.65 : 0.32),
        maxLife: 1.0,
        gravity: kind === 'city' ? 220 : 40,
      });
    }
  }

  _spawnPopup(x, y, text, color, big = false) {
    if (this.isAttractDemo) return;
    this.state.popups.push({
      x: Math.max(85, Math.min(WORLD_W - 85, x)),
      y: Math.max(92, y),
      text,
      color,
      big,
      life: big ? 1.45 : 0.9,
      maxLife: big ? 1.45 : 0.9,
    });
  }

  update(dt) {
    const clampedDt = Math.min(0.05, Math.max(0.0005, dt));
    const s = this.state;
    if (s.phase === 'paused') return;

    s.time += clampedDt;
    s.radarAngle = (s.radarAngle + clampedDt * 0.52) % (Math.PI * 2);
    if (s.shakeTime > 0) s.shakeTime = Math.max(0, s.shakeTime - clampedDt);
    if (s.skyFlash > 0) s.skyFlash = Math.max(0, s.skyFlash - clampedDt * 1.15);

    for (const silo of s.silos) {
      if (silo.muzzleFlash > 0) silo.muzzleFlash = Math.max(0, silo.muzzleFlash - clampedDt);
      if (silo.warnFlash > 0) silo.warnFlash = Math.max(0, silo.warnFlash - clampedDt);
    }
    for (const city of s.cities) {
      if (city.rebuildAnim > 0) city.rebuildAnim = Math.max(0, city.rebuildAnim - clampedDt);
      // Ambient ember smoke rising from destroyed cities
      if (!city.alive && Math.random() < clampedDt * 4.5) {
        s.particles.push({
          x: city.x + (Math.random() - 0.5) * 44,
          y: GROUND_Y - 6,
          vx: (Math.random() - 0.5) * 14 + 8,
          vy: -22 - Math.random() * 26,
          size: 2 + Math.random() * 3.5,
          color: Math.random() < 0.3 ? '#ff6a38' : 'rgba(120,130,150,0.45)',
          life: 0.7 + Math.random() * 0.7,
          maxLife: 1.4,
          gravity: -10,
        });
      }
    }

    this._updateParticles(clampedDt);
    this._updatePopups(clampedDt);

    if (s.phase === 'gameover') return;

    if (s.phase === 'title') {
      this._updateAttractAI(clampedDt);
      this._updateSpawners(clampedDt, true);
      this._updatePlayerMissiles(clampedDt);
      this._updateEnemyMissiles(clampedDt);
      this._updateFlyers(clampedDt);
      this._updateExplosions(clampedDt);
      // Keep demo cities & silos healthy so backdrop stays cinematic forever
      for (const silo of s.silos) { silo.alive = true; if (silo.ammo < 3) silo.ammo = SILO_MAX_AMMO; }
      for (const city of s.cities) { city.alive = true; }
      return;
    }

    if (s.phase === 'wave_intro') {
      s.phaseTimer -= clampedDt;
      if (s.phaseTimer <= 0) {
        s.phase = 'playing';
        this._emitHud();
      }
      return;
    }

    if (s.phase === 'wave_tally') {
      this._updateExplosions(clampedDt);
      this._updateWaveTally(clampedDt);
      return;
    }

    if (s.phase === 'ending') {
      this._updateExplosions(clampedDt);
      s.phaseTimer -= clampedDt;
      if (s.phaseTimer <= 0) {
        s.phase = 'gameover';
        this._emitHud();
      }
      return;
    }

    // === PLAYING ===
    this._updateSpawners(clampedDt, false);
    this._updatePlayerMissiles(clampedDt);
    this._updateEnemyMissiles(clampedDt);
    this._updateFlyers(clampedDt);
    this._updateSmartBombs(clampedDt);
    this._updateExplosions(clampedDt);

    s.activeSmartAlert = s.smartBombs.length > 0;

    // Check wave completion!
    const allThreatsGone =
      s.icbmsToSpawn <= 0 &&
      s.flyersToSpawn <= 0 &&
      s.smartToSpawn <= 0 &&
      s.enemyMissiles.length === 0 &&
      s.flyers.length === 0 &&
      s.smartBombs.length === 0;

    const anyCityAlive = s.cities.some((c) => c.alive);

    if (allThreatsGone && s.playerMissiles.length === 0 && s.explosions.length === 0) {
      if (!anyCityAlive && s.bonusCitiesBanked <= 0) {
        s.phase = 'ending';
        s.phaseTimer = 2.4;
        this._addShake(12, 0.7);
        this.audio.playGameOver();
        this._emitHud();
      } else {
        this._startWaveTally();
      }
    }
  }

  _updateAttractAI(dt) {
    const s = this.state;
    s.aiFireCooldown -= dt;
    if (s.aiFireCooldown > 0) return;

    // Pick lowest incoming threat and lead it cleanly
    let target = null;
    let bestY = -1;
    for (const m of s.enemyMissiles) {
      if (m.y > bestY && m.y < GROUND_Y - 120) {
        bestY = m.y;
        target = m;
      }
    }
    if (target) {
      const leadX = Math.max(60, Math.min(WORLD_W - 60, target.x + target.vx * 0.42));
      const leadY = Math.max(MIN_TARGET_Y + 30, Math.min(GROUND_Y - 140, target.y + target.vy * 0.42));
      this.fireAt(leadX, leadY);
      s.aiFireCooldown = 0.65 + Math.random() * 0.55;
    } else {
      s.aiFireCooldown = 0.3;
    }
  }

  _pickGroundTarget(preferAlive = true) {
    const s = this.state;
    const targets = [];
    for (const c of s.cities) {
      if (!preferAlive || c.alive) targets.push({ type: 'city', id: c.id, x: c.x, y: GROUND_Y - 12 });
    }
    for (const silo of s.silos) {
      if (!preferAlive || silo.alive) targets.push({ type: 'silo', id: silo.id, x: silo.x, y: silo.y });
    }
    if (targets.length === 0) return this._pickGroundTarget(false);
    return targets[Math.floor(Math.random() * targets.length)];
  }

  _spawnEnemyICBM(sx = null, sy = -12, canSplit = true) {
    const s = this.state;
    const startX = sx !== null ? sx : 55 + Math.random() * (WORLD_W - 110);
    const tgt = this._pickGroundTarget(true);
    const baseSpd = this.isAttractDemo ? 74 : Math.min(188, 60 + s.wave * 11.5);
    const spd = baseSpd * (0.86 + Math.random() * 0.28);
    const dx = tgt.x - startX;
    const dy = tgt.y - sy;
    const dist = Math.max(10, Math.hypot(dx, dy));

    const mirvChance = !canSplit || this.isAttractDemo ? 0 : (s.wave >= 2 ? Math.min(0.42, 0.14 + s.wave * 0.03) : 0);
    const willSplit = Math.random() < mirvChance && sy < 120;

    s.enemyMissiles.push({
      sx: startX,
      sy,
      x: startX,
      y: sy,
      vx: (dx / dist) * spd,
      vy: (dy / dist) * spd,
      speed: spd,
      target: tgt,
      willSplit,
      splitY: willSplit ? 165 + Math.random() * 145 : 9999,
      isChild: !canSplit,
    });
  }

  _updateSpawners(dt, isDemo) {
    const s = this.state;

    // 1. ICBMs (spawn in tight dramatic salvos!)
    if (s.icbmsToSpawn > 0) {
      s.icbmSpawnTimer -= dt;
      if (s.icbmSpawnTimer <= 0) {
        const salvo = isDemo ? 2 : Math.min(s.icbmsToSpawn, s.wave >= 5 ? 4 : s.wave >= 3 ? 3 : 2);
        for (let i = 0; i < salvo; i++) {
          this._spawnEnemyICBM(null, -12 - i * 18, true);
          if (!isDemo) s.icbmsToSpawn--;
        }
        s.icbmSpawnTimer = isDemo
          ? 2.2 + Math.random() * 1.4
          : Math.max(1.35, 3.2 - s.wave * 0.18) + Math.random() * 0.9;
      }
    }

    // 2. Bombers & Killer Satellites
    if (s.flyersToSpawn > 0) {
      s.flyerSpawnTimer -= dt;
      if (s.flyerSpawnTimer <= 0) {
        const fromLeft = Math.random() < 0.5;
        const isSat = !isDemo && s.wave >= 3 && Math.random() < 0.45;
        const alt = isSat ? 112 + Math.random() * 90 : 178 + Math.random() * 120;
        s.flyers.push({
          kind: isSat ? 'sat' : 'bomber',
          x: fromLeft ? -48 : WORLD_W + 48,
          y: alt,
          vx: (fromLeft ? 1 : -1) * (isSat ? 118 : 82),
          dropTimer: 1.8 + Math.random() * 1.5,
          dropsLeft: isSat ? 3 : 4,
          phase: Math.random() * Math.PI * 2,
        });
        if (!isDemo) {
          s.flyersToSpawn--;
          this.audio.playBomberFlyby();
        }
        s.flyerSpawnTimer = isDemo ? 9.5 : Math.max(4.5, 9.0 - s.wave * 0.35);
      }
    }

    // 3. Smart Bombs (Wave 6+)
    if (!isDemo && s.smartToSpawn > 0) {
      s.smartSpawnTimer -= dt;
      if (s.smartSpawnTimer <= 0) {
        const tgt = this._pickGroundTarget(true);
        const sx = 90 + Math.random() * (WORLD_W - 180);
        s.smartBombs.push({
          x: sx,
          y: -16,
          vx: 0,
          vy: Math.min(130, 68 + s.wave * 6),
          speed: Math.min(130, 68 + s.wave * 6),
          target: tgt,
          phase: Math.random() * Math.PI * 2,
        });
        s.smartToSpawn--;
        this.audio.playSmartAlert();
        s.smartSpawnTimer = Math.max(4.2, 8.2 - s.wave * 0.25);
      }
    }
  }

  _updatePlayerMissiles(dt) {
    const s = this.state;
    for (let i = s.playerMissiles.length - 1; i >= 0; i--) {
      const pm = s.playerMissiles[i];
      pm.elapsed += dt;
      pm.x += pm.vx * dt;
      pm.y += pm.vy * dt;

      if (pm.elapsed >= pm.totalTime) {
        this._spawnExplosion(pm.tx, pm.ty, ABM_MAX_RADIUS, pm.siloId === 1 ? 'delta' : 'abm', 0);
        if (!this.isAttractDemo) this.audio.playAirburst();
        s.playerMissiles.splice(i, 1);
      }
    }
  }

  _updateEnemyMissiles(dt) {
    const s = this.state;
    for (let i = s.enemyMissiles.length - 1; i >= 0; i--) {
      const em = s.enemyMissiles[i];
      em.x += em.vx * dt;
      em.y += em.vy * dt;

      // MIRV split!
      if (em.willSplit && em.y >= em.splitY) {
        em.willSplit = false;
        const children = Math.min(3, 1 + Math.floor(s.wave * 0.35));
        for (let c = 0; c < children; c++) {
          this._spawnEnemyICBM(em.x, em.y, false);
        }
        for (let p = 0; p < 6; p++) {
          s.particles.push({
            x: em.x,
            y: em.y,
            vx: (Math.random() - 0.5) * 90,
            vy: (Math.random() - 0.5) * 90,
            size: 2.5,
            color: '#ffe229',
            life: 0.28,
            maxLife: 0.28,
            gravity: 0,
          });
        }
      }

      if (em.y >= em.target.y) {
        this._handleGroundImpact(em.x, em.target);
        s.enemyMissiles.splice(i, 1);
      }
    }
  }

  _handleGroundImpact(x, target) {
    const s = this.state;
    if (this.isAttractDemo) {
      this._spawnExplosion(x, GROUND_Y - 12, 34, 'chain', 0);
      return;
    }

    if (target.type === 'city') {
      const city = s.cities[target.id];
      if (city && city.alive) {
        city.alive = false;
        this._spawnExplosion(city.x, GROUND_Y - 14, CITY_BLAST_RADIUS, 'city', 0);
        this._addShake(11, 0.45);
        this.audio.playCityHit();
        this._spawnPopup(city.x, GROUND_Y - 72, 'CITY LOST', '#ff4d5d', true);
      } else {
        this._spawnExplosion(x, GROUND_Y - 10, 44, 'city', 0);
        this._addShake(5, 0.2);
        this.audio.playAirburst();
      }
    } else if (target.type === 'silo') {
      const silo = s.silos[target.id];
      if (silo && silo.alive) {
        silo.alive = false;
        silo.ammo = 0;
        this._spawnExplosion(silo.x, silo.y, CITY_BLAST_RADIUS * 0.92, 'city', 0);
        this._addShake(9, 0.4);
        this.audio.playCityHit();
        this._spawnPopup(silo.x, silo.y - 68, `${silo.code} DESTROYED`, '#ff9a2e', false);
      } else {
        this._spawnExplosion(x, GROUND_Y - 10, 40, 'city', 0);
        this.audio.playAirburst();
      }
    }
    this._emitHud();
  }

  _updateFlyers(dt) {
    const s = this.state;
    for (let i = s.flyers.length - 1; i >= 0; i--) {
      const f = s.flyers[i];
      f.x += f.vx * dt;
      f.phase += dt * 4.5;

      if (f.dropsLeft > 0 && f.x > 120 && f.x < WORLD_W - 120) {
        f.dropTimer -= dt;
        if (f.dropTimer <= 0) {
          this._spawnEnemyICBM(f.x, f.y + 12, false);
          f.dropsLeft--;
          f.dropTimer = 1.65 + Math.random() * 1.1;
        }
      }

      if (f.x < -80 || f.x > WORLD_W + 80) {
        s.flyers.splice(i, 1);
      }
    }
  }

  _updateSmartBombs(dt) {
    const s = this.state;
    for (let i = s.smartBombs.length - 1; i >= 0; i--) {
      const sb = s.smartBombs[i];
      sb.phase += dt * 8;

      // Homing vector toward target
      const tx = sb.target.x - sb.x;
      const ty = sb.target.y - sb.y;
      const td = Math.max(1, Math.hypot(tx, ty));
      let dirX = tx / td;
      let dirY = ty / td;

      // Active evasion steering around nearby active explosions!
      for (const ex of s.explosions) {
        if (!ex.active) continue;
        const dx = sb.x - ex.x;
        const dy = sb.y - ex.y;
        const d = Math.hypot(dx, dy);
        const safeDist = ex.radius + 54;
        if (d > 1 && d < safeDist) {
          const push = (safeDist - d) / safeDist;
          dirX += (dx / d) * push * 2.8;
          dirY += (dy / d) * push * 1.4;
        }
      }

      const mag = Math.max(0.01, Math.hypot(dirX, dirY));
      sb.vx = (dirX / mag) * sb.speed;
      sb.vy = Math.max(28, (dirY / mag) * sb.speed);
      sb.x = Math.max(32, Math.min(WORLD_W - 32, sb.x + sb.vx * dt));
      sb.y += sb.vy * dt;

      if (sb.y >= sb.target.y) {
        this._handleGroundImpact(sb.x, sb.target);
        s.smartBombs.splice(i, 1);
      }
    }
  }

  _updateExplosions(dt) {
    const s = this.state;
    const mult = getWaveMultiplier(s.wave);

    for (let i = s.explosions.length - 1; i >= 0; i--) {
      const ex = s.explosions[i];
      ex.elapsed += dt;

      if (ex.elapsed < ex.growDur) {
        const u = ex.elapsed / ex.growDur;
        ex.radius = Math.max(6, ex.maxRadius * (1 - Math.pow(1 - u, 2.4)));
        ex.active = true;
      } else if (ex.elapsed < ex.growDur + ex.holdDur) {
        ex.radius = ex.maxRadius;
        ex.active = true;
      } else if (ex.elapsed < ex.growDur + ex.holdDur + ex.fadeDur) {
        const u = (ex.elapsed - ex.growDur - ex.holdDur) / ex.fadeDur;
        ex.radius = Math.max(0, ex.maxRadius * (1 - u * 0.68));
        ex.active = u < 0.45;
      } else {
        s.explosions.splice(i, 1);
        continue;
      }

      if (!ex.active || ex.kind === 'city') continue;

      const rSq = ex.radius * ex.radius;

      // Intercept enemy ICBMs -> chain-reaction blasts!
      for (let ei = s.enemyMissiles.length - 1; ei >= 0; ei--) {
        const em = s.enemyMissiles[ei];
        const dx = em.x - ex.x;
        const dy = em.y - ex.y;
        if (dx * dx + dy * dy <= rSq) {
          const nextCombo = ex.combo + 1;
          const pts = SCORE_ICBM * mult;
          this._addScore(pts);
          this._spawnExplosion(em.x, em.y, CHAIN_MAX_RADIUS, 'chain', nextCombo);
          if (!this.isAttractDemo) {
            this.audio.playChainKill(nextCombo);
            this._spawnPopup(
              em.x,
              em.y - 14,
              nextCombo >= 2 ? `+${pts} ×${nextCombo}` : `+${pts}`,
              nextCombo >= 2 ? '#ffe229' : '#d8fff0',
              nextCombo >= 3
            );
          }
          s.enemyMissiles.splice(ei, 1);
        }
      }

      // Intercept Bombers & Killer Satellites
      for (let fi = s.flyers.length - 1; fi >= 0; fi--) {
        const f = s.flyers[fi];
        const dx = f.x - ex.x;
        const dy = f.y - ex.y;
        const hitR = ex.radius + 22;
        if (dx * dx + dy * dy <= hitR * hitR) {
          const pts = (f.kind === 'sat' ? SCORE_SAT : SCORE_BOMBER) * mult;
          this._addScore(pts);
          this._spawnExplosion(f.x, f.y, CHAIN_MAX_RADIUS * 1.15, 'chain', ex.combo + 1);
          if (!this.isAttractDemo) {
            this.audio.playChainKill(ex.combo + 2);
            this._spawnPopup(f.x, f.y - 20, `${f.kind === 'sat' ? 'SAT' : 'BOMBER'} +${pts}`, '#ffe229', true);
          }
          s.flyers.splice(fi, 1);
        }
      }

      // Intercept Smart Bombs
      for (let si = s.smartBombs.length - 1; si >= 0; si--) {
        const sb = s.smartBombs[si];
        const dx = sb.x - ex.x;
        const dy = sb.y - ex.y;
        const hitR = ex.radius + 14;
        if (dx * dx + dy * dy <= hitR * hitR) {
          const pts = SCORE_SMART * mult;
          this._addScore(pts);
          this._spawnExplosion(sb.x, sb.y, CHAIN_MAX_RADIUS * 1.1, 'chain', ex.combo + 2);
          if (!this.isAttractDemo) {
            this.audio.playChainKill(ex.combo + 3);
            this._spawnPopup(sb.x, sb.y - 18, `SMART +${pts}`, '#ff8cff', true);
          }
          s.smartBombs.splice(si, 1);
        }
      }
    }
  }

  _startWaveTally() {
    const s = this.state;
    s.phase = 'wave_tally';
    s.tally = {
      stage: 'missiles',
      tickTimer: 0.35,
      missilesCounted: 0,
      missilePoints: 0,
      citiesCounted: 0,
      cityPoints: 0,
      rebuiltCity: false,
    };
    this._emitHud();
  }

  _updateWaveTally(dt) {
    const s = this.state;
    const t = s.tally;
    const mult = getWaveMultiplier(s.wave);
    t.tickTimer -= dt;
    if (t.tickTimer > 0) return;

    if (t.stage === 'missiles') {
      const silo = s.silos.find((b) => b.alive && b.ammo > 0);
      if (silo) {
        silo.ammo--;
        t.missilesCounted++;
        const pts = SCORE_BONUS_MISSILE * mult;
        t.missilePoints += pts;
        this._addScore(pts);
        this.audio.playTallyMissile();
        t.tickTimer = 0.055;
      } else {
        t.stage = 'cities';
        t.tickTimer = 0.42;
      }
      return;
    }

    if (t.stage === 'cities') {
      const aliveCities = s.cities.filter((c) => c.alive);
      if (t.citiesCounted < aliveCities.length) {
        const city = aliveCities[t.citiesCounted];
        t.citiesCounted++;
        const pts = SCORE_BONUS_CITY * mult;
        t.cityPoints += pts;
        this._addScore(pts);
        this.audio.playTallyCity();
        this._spawnPopup(city.x, GROUND_Y - 64, `+${pts}`, '#2eff8a', false);
        t.tickTimer = 0.24;
      } else {
        t.stage = 'bonus';
        t.tickTimer = 0.45;
      }
      return;
    }

    if (t.stage === 'bonus') {
      const deadCity = s.cities.find((c) => !c.alive);
      if (s.bonusCitiesBanked > 0 && deadCity) {
        s.bonusCitiesBanked--;
        deadCity.alive = true;
        deadCity.rebuildAnim = 1.25;
        t.rebuiltCity = true;
        this.audio.playBonusCity();
        this._spawnPopup(deadCity.x, GROUND_Y - 88, 'CITY REBUILT!', '#3ee8ff', true);
        t.tickTimer = 1.15;
      } else {
        t.stage = 'done';
        t.tickTimer = 0.85;
      }
      return;
    }

    this._beginWave(s.wave + 1);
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
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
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
      pop.y -= 28 * dt;
    }
  }

  _emitHud() {
    const s = this.state;
    this.onHudUpdate({
      phase: s.phase,
      score: s.score,
      highScore: this.highScore,
      wave: s.wave,
      multiplier: getWaveMultiplier(s.wave),
      citiesAlive: s.cities.map((c) => c.alive),
      smartAlert: s.activeSmartAlert,
      totalAmmo: s.silos.reduce((acc, b) => acc + (b.alive ? b.ammo : 0), 0),
    });
  }
}
