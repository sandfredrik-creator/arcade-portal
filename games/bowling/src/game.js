// BOWLING PRO 3D — 10-Frame Multiplayer + AI Exhibition State Machine

import { AI_PROFILES, BALL_STYLES, HI_SCORE_KEY, PIN_LAYOUT } from './constants.js';
import { BowlingPhysics } from './physics.js';
import {
  createPlayerScoreState,
  formatRollSymbol,
  isFrameComplete,
  recordRollOutcome,
} from './scoring.js';

export class BowlingGame {
  constructor({ audio, renderer, jumbotron, input, ui }) {
    this.audio = audio;
    this.renderer = renderer;
    this.jumbotron = jumbotron;
    this.input = input;
    this.ui = ui;

    this.hiScore = this._loadHiScore();
    this.modeConfig = 'ai-pro'; // '1p', 'ai-easy', 'ai-pro', 'ai-champ', '2p', '3p', '4p'
    this.isDemo = false;

    this.players = [];
    this.playerIdx = 0;
    this.frameIdx = 0;
    this.state = 'title'; // 'title' | 'aiming' | 'ai_prep' | 'rolling' | 'post_roll' | 'paused' | 'gameover'
    this.prevStateBeforePause = 'aiming';
    this.timer = 0;
    this.aiShotPlan = null;
    this.standingBeforeRoll = [];
    this.lastOutcome = null;

    this.physics = new BowlingPhysics({
      onBallDrop: (intensity, x) => {
        this.audio.playBallDrop(intensity, x);
        this.renderer.triggerHeavyThud(intensity * 0.45);
      },
      onDeckCrash: (intensity, x) => {
        this.audio.playDeckStrikeCrash(intensity, x);
        this.renderer.triggerHeavyThud(intensity * 0.7);
      },
      onGutterEnter: (side) => {
        this.audio.playGutterEnter(side);
        this.renderer.triggerFlash(0xf43f5e);
      },
      onPinHit: (intensity, x, isFloor) => this.audio.playPinHit(intensity, x, isFloor),
      onPinDown: () => {},
      onSettle: (res) => this._handleRollSettle(res),
    });

    this.setupDemoOrMode('ai-pro', false);
  }

  _loadHiScore() {
    try {
      return Math.max(0, parseInt(localStorage.getItem(HI_SCORE_KEY) || '0', 10) || 0);
    } catch {
      return 0;
    }
  }

  _saveHiScore(val) {
    if (val > this.hiScore) {
      this.hiScore = val;
      try {
        localStorage.setItem(HI_SCORE_KEY, String(val));
      } catch {
        // ignore storage errors
      }
    }
  }

  setupDemoOrMode(modeKey, isDemo = false) {
    this.modeConfig = modeKey;
    this.isDemo = isDemo;
    this.players = this._buildPlayers(modeKey, isDemo);
    this.playerIdx = 0;
    this.frameIdx = 0;
    this.physics.resetRack();
    this.physics.placeBallAtStance(0);
    this.renderer.setBallStyle(this.players[0].ballIdx);
    this.renderer.setPinsetterSweep(false);

    if (isDemo) {
      this.state = 'ai_prep';
      this.timer = 0.8;
      this.aiShotPlan = this._computeAiShot(this.players[0]);
      this.ui.showOverlay('none');
      this.audio.startBgm();
    } else {
      this.state = 'title';
      this.ui.showOverlay('title');
    }
    this._syncHudAndBoard();
  }

  _buildPlayers(modeKey, isDemo) {
    if (isDemo) {
      return [
        createPlayerScoreState('PRO BOT', { isAI: true, aiLevel: 'pro', ballIdx: 1 }),
        createPlayerScoreState('CHAMP BOT', { isAI: true, aiLevel: 'champ', ballIdx: 3 }),
      ];
    }
    if (modeKey === '1p') {
      return [createPlayerScoreState('PLAYER 1', { isAI: false, ballIdx: 0 })];
    }
    if (modeKey.startsWith('ai-')) {
      const lv = modeKey.slice(3);
      const prof = AI_PROFILES[lv] || AI_PROFILES.pro;
      return [
        createPlayerScoreState('PLAYER 1', { isAI: false, ballIdx: 0 }),
        createPlayerScoreState(prof.label, { isAI: true, aiLevel: lv, ballIdx: prof.colorIdx }),
      ];
    }
    const count = Math.max(2, Math.min(4, parseInt(modeKey, 10) || 2));
    return Array.from({ length: count }, (_, idx) =>
      createPlayerScoreState(`PLAYER ${idx + 1}`, { isAI: false, ballIdx: idx % BALL_STYLES.length })
    );
  }

  startMatch(modeKey = this.modeConfig) {
    this.audio.unlock();
    this.isDemo = false;
    this.modeConfig = modeKey;
    this.players = this._buildPlayers(modeKey, false);
    this.playerIdx = 0;
    this.frameIdx = 0;
    this.input.resetDefaults();
    this.physics.resetRack();
    this.physics.placeBallAtStance(0);
    this.renderer.setBallStyle(this.players[0].ballIdx);
    this.renderer.setPinsetterSweep(false);
    this.audio.startBgm();

    this.ui.showOverlay('none');
    this._beginTurn();
  }

  getActivePlayer() {
    return this.players[this.playerIdx] || this.players[0];
  }

  _beginTurn() {
    const p = this.getActivePlayer();
    this.ui.showCallout('', '');
    this.renderer.setBallStyle(p.ballIdx);
    this.physics.placeBallAtStance(p.isAI ? 0.16 : this.input.startX);

    if (p.isAI) {
      this.state = 'ai_prep';
      this.timer = 1.05;
      this.aiShotPlan = this._computeAiShot(p);
    } else {
      this.state = 'aiming';
    }
    this._syncHudAndBoard();
  }

  _simulateLandingX({ startX, aimAngle, power, spin }) {
    const speed = 6.6 + Math.max(0.28, Math.min(1.0, power)) * 7.2;
    let x = startX;
    let z = 0.35;
    let vx = Math.sin(aimAngle) * speed;
    let vz = -Math.cos(aimAngle) * speed;
    let sp = spin;
    const h = 0.016;
    for (let step = 0; step < 260 && z > -18.288; step++) {
      if (z < -0.3 && Math.abs(x) > 0.518) {
        return Math.sign(x) * 0.65;
      }
      if (z < 0) {
        const dry = z < -12.0;
        const drag = dry ? 0.14 : 0.055;
        vx *= Math.max(0, 1 - drag * h);
        vz *= Math.max(0, 1 - drag * 0.45 * h);
        vx += -sp * (dry ? 0.235 : 0.055) * h;
        sp *= Math.max(0, 1 - (dry ? 0.48 : 0.08) * h);
      }
      x += vx * h;
      z += vz * h;
    }
    return x;
  }

  _solveAimAngleForTarget({ startX, targetX, power, spin }) {
    let lo = -0.14;
    let hi = 0.14;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      const land = this._simulateLandingX({ startX, aimAngle: mid, power, spin });
      if (land < targetX) lo = mid;
      else hi = mid;
    }
    return (lo + hi) * 0.5;
  }

  _computeAiShot(player) {
    const prof = AI_PROFILES[player.aiLevel] || AI_PROFILES.pro;
    const standingIds = this.physics.getStandingPinIds();
    const power = prof.powerMin + Math.random() * (prof.powerMax - prof.powerMin);
    const radNoise =
      player.aiLevel === 'champ' ? 0.0028 :
      player.aiLevel === 'pro' ? 0.0068 : 0.022;

    if (standingIds.length === 10 || standingIds.includes(1)) {
      // Fresh strike rack: aim right-handed pocket (+0.052m) or left pocket (-0.052m)
      const rightHanded = Math.random() > 0.22;
      const spin = (rightHanded ? 1 : -1) * (prof.hookRange + (Math.random() - 0.5) * prof.spinJitter * 0.6);
      const startX = (rightHanded ? 0.18 : -0.18) + (Math.random() - 0.5) * 0.04;
      const pocketX = rightHanded ? 0.052 : -0.052;
      const exactAngle = this._solveAimAngleForTarget({ startX, targetX: pocketX, power, spin });
      return {
        startX,
        aimAngle: exactAngle + (Math.random() - 0.5) * radNoise,
        power,
        spin,
      };
    }

    // Spare shot: aim directly at centroid of remaining standing pins
    const targets = PIN_LAYOUT.filter((pin) => standingIds.includes(pin.id));
    const avgX = targets.reduce((sum, pin) => sum + pin.x, 0) / Math.max(1, targets.length);
    const startX = Math.max(-0.36, Math.min(0.36, avgX * 0.45));
    const spin = (Math.random() - 0.5) * (prof.spinJitter * 0.7);
    const exactAngle = this._solveAimAngleForTarget({ startX, targetX: avgX, power: Math.min(0.95, power + 0.04), spin });
    return {
      startX,
      aimAngle: exactAngle + (Math.random() - 0.5) * radNoise * 1.15,
      power: Math.min(0.95, power + 0.04),
      spin,
    };
  }

  launchPlayerShot(params) {
    if (this.state !== 'aiming') return;
    this.audio.unlock();
    this._executeLaunch(params);
  }

  _executeLaunch(params) {
    this.standingBeforeRoll = this.physics.getStandingPinIds();
    this.physics.launchBall(params);
    this.state = 'rolling';
    this.ui.showCallout('', '');
  }

  _handleRollSettle(res) {
    const p = this.getActivePlayer();
    const outcome = recordRollOutcome(p, this.frameIdx, res.knockedCount, {
      gutter: res.gutter,
      standingBefore: this.standingBeforeRoll,
      standingAfter: res.standingAfter,
    });
    this.lastOutcome = { ...outcome, ...res };

    if (!p.isAI && !this.isDemo) {
      this._saveHiScore(p.total);
    }

    // Jumbotron special animation + 3D alley fireworks + SFX!
    this.jumbotron.setLiveStats({
      playerName: p.name,
      frameNum: this.frameIdx + 1,
      score: p.total,
      lastSpeedKmh: res.speedKmh,
      lastRpm: res.rpm,
      standingCount: res.standingAfter.length,
    });

    if (outcome.eventType !== 'normal') {
      this.jumbotron.triggerEvent(outcome.eventType, {
        pins: res.knockedCount,
        speedKmh: res.speedKmh,
      });
    }

    this.audio.playOutcomeReaction(outcome.eventType);

    if (['strike', 'double', 'turkey', 'four_bagger'].includes(outcome.eventType)) {
      this.renderer.spawnCelebrationBurst(true);
      this.renderer.triggerFlash(0xfbbf24);
      this.ui.showCallout(outcome.streak >= 3 ? 'TURKEY!! XXX' : outcome.streak === 2 ? 'DOUBLE! XX' : 'STRIKE!', 'gold');
    } else if (outcome.eventType === 'spare' || outcome.eventType === 'split_convert') {
      this.renderer.spawnCelebrationBurst(false);
      this.renderer.triggerFlash(0x34d399);
      this.ui.showCallout(outcome.eventType === 'split_convert' ? 'CLUTCH SPLIT SPARE!' : 'SPARE!', 'emerald');
    } else if (outcome.eventType === 'gutter' || outcome.eventType === 'miss') {
      this.renderer.triggerFlash(0xf43f5e);
      this.ui.showCallout(outcome.gutter ? 'GUTTER BALL!' : 'WHIFF! ZERO', 'danger');
    } else if (outcome.eventType === 'split_710' || outcome.eventType === 'split') {
      this.ui.showCallout(outcome.eventType === 'split_710' ? '7-10 SPLIT!' : 'SPLIT!', 'magenta');
    } else if (res.knockedCount > 0) {
      this.ui.showCallout(`${res.knockedCount} PINS`, 'sky');
    }

    // Trigger mechanical pinsetter sweep if frame continues with remaining pins OR full rack needed
    this.state = 'post_roll';
    const isCelebration = ['strike', 'double', 'turkey', 'four_bagger', 'spare', 'split_convert', 'gutter'].includes(outcome.eventType);
    this.timer = isCelebration ? 2.45 : 1.55;
    this.sweepStarted = false;
    this._syncHudAndBoard();
  }

  _advanceAfterPostRoll() {
    this.renderer.setPinsetterSweep(false);
    const p = this.getActivePlayer();
    const fr = p.frames[this.frameIdx];
    const done = isFrameComplete(p, this.frameIdx);

    if (!done) {
      // Same player rolls again in this frame (check if 10th frame cleared all 10 pins!)
      const resetAllIn10th =
        this.frameIdx === 9 &&
        ((fr.rolls.length === 1 && fr.rolls[0] === 10) ||
          (fr.rolls.length === 2 && (fr.rolls[1] === 10 || fr.rolls[0] + fr.rolls[1] === 10)));
      if (resetAllIn10th) {
        this.physics.resetRack();
      } else {
        this.physics.clearFallenPins();
      }
      this._beginTurn();
      return;
    }

    // Frame complete for this player -> advance to next player or next frame
    this.physics.resetRack();
    if (this.playerIdx + 1 < this.players.length) {
      this.playerIdx++;
      this._beginTurn();
      return;
    }

    this.playerIdx = 0;
    if (this.frameIdx + 1 < 10) {
      this.frameIdx++;
      this._beginTurn();
      return;
    }

    // Match Complete (10 Frames Finished)!
    if (this.isDemo) {
      this.setupDemoOrMode('ai-pro', true);
      return;
    }
    this.state = 'gameover';
    this.ui.showCallout('', '');
    this.ui.showFinalStandings(this.players, this.hiScore);
    this.ui.showOverlay('gameover');
    this._syncHudAndBoard();
  }

  togglePause() {
    if (this.isDemo) return;
    if (this.state === 'title' || this.state === 'gameover') return;
    if (this.state === 'paused') {
      this.state = this.prevStateBeforePause;
      this.ui.showOverlay('none');
    } else {
      this.prevStateBeforePause = this.state;
      this.state = 'paused';
      this.ui.showOverlay('pause');
    }
  }

  cyclePlayerBall() {
    const p = this.getActivePlayer();
    if (p.isAI || this.state !== 'aiming') return;
    p.ballIdx = (p.ballIdx + 1) % BALL_STYLES.length;
    this.renderer.setBallStyle(p.ballIdx);
    this.ui.syncBallName(BALL_STYLES[p.ballIdx].name);
  }

  _syncHudAndBoard() {
    const active = this.getActivePlayer();
    this.jumbotron.setLiveStats({
      playerName: active.name,
      frameNum: this.frameIdx + 1,
      score: active.total,
      standingCount: this.physics.getStandingPinIds().length,
    });
    this.ui.renderScoreboard(this.players, this.playerIdx, this.frameIdx, this.hiScore, formatRollSymbol);
    this.ui.syncBallName(BALL_STYLES[active.ballIdx].name);
  }

  update(dt) {
    if (this.state === 'paused') return;

    const canAim = this.state === 'aiming';
    const inputState = this.input.update(dt, canAim);
    this.ui.syncGamepad(inputState.gp.count, inputState.gp.badgeText);

    if (canAim && inputState.activeParams) {
      this.physics.placeBallAtStance(inputState.activeParams.startX);
      this.renderer.updateAimGuide(true, inputState.activeParams);
      this.ui.syncControlsHud(inputState.activeParams, inputState.charging);
    } else {
      this.renderer.updateAimGuide(false, {});
      this.ui.syncControlsHud(null, false);
    }

    if (this.state === 'ai_prep') {
      this.timer -= dt;
      if (this.aiShotPlan) {
        const curX = this.aiShotPlan.startX * (1 - Math.max(0, this.timer));
        this.physics.placeBallAtStance(curX);
      }
      if (this.timer <= 0) {
        this._executeLaunch(this.aiShotPlan || { startX: 0, aimAngle: 0, power: 0.85, spin: 3 });
      }
    } else if (this.state === 'rolling') {
      this.physics.step(dt);
      const b = this.physics.ball;
      const spd = Math.hypot(b.vx, b.vz);
      this.audio.updateRollHum(b.active && !b.inPit, spd, b.inGutter);
    } else if (this.state === 'post_roll') {
      this.audio.updateRollHum(false, 0, false);
      this.timer -= dt;
      if (!this.sweepStarted && this.timer <= 0.72) {
        this.sweepStarted = true;
        this.renderer.setPinsetterSweep(true);
        this.audio.playPinsetterSweep();
      }
      if (this.timer <= 0) {
        this._advanceAfterPostRoll();
      }
    } else {
      this.audio.updateRollHum(false, 0, false);
    }

    this.renderer.syncPhysics(this.physics, dt);
    this.renderer.render(dt);
  }
}
