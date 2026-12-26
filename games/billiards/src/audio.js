// ISO BILLIARDS 3D — Realistic CC0 WAV Sample Audio Engine (Web Audio API)

import {
  createMasterAudioChain,
  getSavedMuted,
  setSavedMuted,
} from '../../../shared/audio/cabinetAudio.js';
import { HALF_L } from './constants.js';

const WAV_FILES = {
  ball1: 'assets/sfx/ball_hit_1.wav',
  ball2: 'assets/sfx/ball_hit_2.wav',
  ball3: 'assets/sfx/ball_hit_3.wav',
  ballSoft: 'assets/sfx/ball_soft.wav',
  cueStrike: 'assets/sfx/cue_strike.wav',
  cueTip: 'assets/sfx/cue_tip.wav',
  cushion: 'assets/sfx/cushion.wav',
  pocketDrop: 'assets/sfx/pocket_drop.wav',
  pocketJaw: 'assets/sfx/pocket_jaw.wav',
  chalk: 'assets/sfx/chalk.wav',
  foul: 'assets/sfx/foul.wav',
  win: 'assets/sfx/win.wav',
};

export class BilliardsAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.buffers = new Map();
    this.rawCache = new Map();
    this.muted = getSavedMuted();
    this.loadingStarted = false;
    this.lastBallHitAt = 0;
    this.lastCushionAt = 0;
    this.ballHitIndex = 0;

    // Pre-fetch WAV bytes right away so decoding is instant on first user gesture
    this.preloadRaw();
  }

  preloadRaw() {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    for (const [key, url] of Object.entries(WAV_FILES)) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => {
          if (!buf) return;
          this.rawCache.set(key, buf);
          if (this.ctx) this._decodeOne(key, buf);
        })
        .catch(() => {});
    }
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = createMasterAudioChain(this.ctx, this.muted ? 0 : 0.85);
      for (const [key, raw] of this.rawCache.entries()) {
        this._decodeOne(key, raw);
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _decodeOne(key, rawArrayBuffer) {
    if (!this.ctx || this.buffers.has(key)) return;
    // Clone slice because decodeAudioData detaches the buffer
    const copy = rawArrayBuffer.slice(0);
    this.ctx.decodeAudioData(copy)
      .then((audioBuf) => {
        this.buffers.set(key, audioBuf);
      })
      .catch(() => {});
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    setSavedMuted(this.muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _playSample(key, {
    gain = 0.6,
    rate = 1.0,
    pan = 0,
    highpassHz = 0,
    lowpassHz = 0,
    delay = 0,
  } = {}) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const buffer = this.buffers.get(key);
    if (!buffer) return;

    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(Math.max(0.45, Math.min(2.6, rate)), now);

    let node = src;

    if (highpassHz > 0) {
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(highpassHz, now);
      node.connect(hp);
      node = hp;
    }

    if (lowpassHz > 0) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(lowpassHz, now);
      node.connect(lp);
      node = lp;
    }

    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(Math.max(0.001, Math.min(1.25, gain)), now);
    node.connect(amp);
    node = amp;

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.82, Math.min(0.82, pan)), now);
      node.connect(panner);
      panner.connect(this.master);
    } else {
      node.connect(this.master);
    }

    src.start(now);
  }

  _tablePan(worldX) {
    return Math.max(-0.75, Math.min(0.75, (worldX || 0) / HALF_L * 0.72));
  }

  playCueStrike(power01, worldX = 0) {
    const p = Math.max(0.08, Math.min(1, power01));
    const pan = this._tablePan(worldX);
    // Warm maple shaft + leather tip pop (layer wooden impact + crisp tip transient)
    this._playSample('cueStrike', {
      gain: 0.28 + p * 0.56,
      rate: 0.88 + p * 0.28 + (Math.random() - 0.5) * 0.05,
      pan,
      lowpassHz: 2400 + p * 4800,
    });
    this._playSample('cueTip', {
      gain: 0.14 + p * 0.34,
      rate: 1.15 + p * 0.25 + (Math.random() - 0.5) * 0.06,
      pan,
      highpassHz: 600,
      lowpassHz: 4200 + p * 3000,
    });
  }

  playBallHit(impactSpeed, worldX = 0) {
    const nowMs = performance.now();
    // Allow rapid crisp break cascades while capping identical-substep bursts
    if (nowMs - this.lastBallHitAt < 14 && impactSpeed < 1.2) return;
    this.lastBallHitAt = nowMs;

    const norm = Math.max(0, Math.min(1, impactSpeed / 4.2));
    const gain = 0.06 + Math.pow(norm, 0.72) * 0.78;
    const pan = this._tablePan(worldX);

    if (norm < 0.16 && this.buffers.has('ballSoft')) {
      this._playSample('ballSoft', {
        gain: gain * 0.85,
        rate: 1.42 + (Math.random() - 0.5) * 0.12,
        pan,
        highpassHz: 900,
      });
      return;
    }

    // Cycle across 3 studio-recorded hardwood clacks pitched to phenolic resin resonance
    const keys = ['ball1', 'ball2', 'ball3'];
    const key = keys[this.ballHitIndex++ % keys.length];
    this._playSample(key, {
      gain,
      rate: 1.34 + norm * 0.18 + (Math.random() - 0.5) * 0.08,
      pan,
      highpassHz: 780,
      lowpassHz: 6500 + norm * 4500,
    });
  }

  playCushionHit(impactSpeed, worldX = 0, isJaw = false) {
    const nowMs = performance.now();
    if (nowMs - this.lastCushionAt < 28 && impactSpeed < 0.9) return;
    this.lastCushionAt = nowMs;

    const norm = Math.max(0, Math.min(1, impactSpeed / 3.8));
    const gain = 0.08 + Math.pow(norm, 0.78) * 0.62;
    const pan = this._tablePan(worldX);

    this._playSample(isJaw ? 'pocketJaw' : 'cushion', {
      gain,
      rate: (isJaw ? 0.96 : 0.78) + norm * 0.16 + (Math.random() - 0.5) * 0.06,
      pan,
      lowpassHz: isJaw ? 2400 : 1250 + norm * 900,
    });
  }

  playPocketDrop(worldX = 0) {
    const pan = this._tablePan(worldX);
    // Leather rim bump followed closely by hollow wood ball-return thump
    this._playSample('pocketJaw', {
      gain: 0.42,
      rate: 0.86 + (Math.random() - 0.5) * 0.08,
      pan,
      lowpassHz: 1800,
    });
    this._playSample('pocketDrop', {
      gain: 0.54,
      rate: 0.82 + (Math.random() - 0.5) * 0.08,
      pan,
      lowpassHz: 1500,
      delay: 0.065,
    });
  }

  playChalk() {
    this._playSample('chalk', {
      gain: 0.22,
      rate: 0.92 + (Math.random() - 0.5) * 0.1,
      highpassHz: 1400,
      lowpassHz: 5400,
    });
  }

  playFoul() {
    this._playSample('foul', {
      gain: 0.44,
      rate: 0.86,
      lowpassHz: 1800,
    });
  }

  playWin() {
    this._playSample('win', {
      gain: 0.48,
      rate: 0.96,
      lowpassHz: 4200,
    });
  }

  handlePhysicsEvents(events) {
    if (!events || events.length === 0) return;
    // Cap per-frame audio bursts gracefully on huge breaks while keeping richest impacts
    let ballCount = 0;
    for (const ev of events) {
      if (ev.type === 'ball') {
        if (ballCount < 5) {
          this.playBallHit(ev.speed, ev.x);
          ballCount++;
        }
      } else if (ev.type === 'cushion' || ev.type === 'jaw') {
        this.playCushionHit(ev.speed, ev.x, ev.type === 'jaw');
      } else if (ev.type === 'pocket') {
        this.playPocketDrop(ev.x);
      }
    }
  }
}
