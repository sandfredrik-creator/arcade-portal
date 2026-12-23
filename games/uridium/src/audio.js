// 16-Bit Amiga / Arcade Sound Engine for URIDIUM
// Synced cabinet mute state, DynamicsCompressorNode + warm cabinet bus,
// pitch-reactive Manta jet hum, crisp twin plasma lasers, wave klaxon, LAND NOW beacon & cascading dreadnought booms.

import { RetroMusicEngine } from '../../../shared/audio/retroMusic.js';

const CABINET_MUTED_KEY = 'iso_arcade_muted_v1';

export class UridiumAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
    this.music = new RetroMusicEngine();

    try {
      this.muted = localStorage.getItem(CABINET_MUTED_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 11500;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.68;

      this.master.connect(warmth);
      warmth.connect(comp);
      comp.connect(this.ctx.destination);

      this._initBuffersAndEngine();
    }
    this.music.attachContext(this.ctx);

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _initBuffersAndEngine() {
    const len = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    // Continuous pitch-reactive Manta turbine hum
    this.engineOsc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    this.engineGain = this.ctx.createGain();

    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 72;
    filt.type = 'lowpass';
    filt.frequency.value = 260;
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(filt);
    filt.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.68, this.ctx.currentTime, 0.02);
    }
    try {
      localStorage.setItem(CABINET_MUTED_KEY, this.muted ? '1' : '0');
    } catch { /* ignore */ }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  get musicMuted() {
    return this.music.muted;
  }

  setMusicMuted(muted) {
    return this.music.setMuted(muted);
  }

  toggleMusic() {
    this.unlock();
    return this.music.toggleMuted();
  }

  setEnginePitch(speedNorm, active) {
    if (!this.ctx || !this.engineGain || !this.engineOsc || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const want = !this.muted && active;
    this.engineGain.gain.setTargetAtTime(want ? 0.065 : 0, now, 0.05);
    this.engineOsc.frequency.setTargetAtTime(64 + speedNorm * 68, now, 0.05);
  }

  _tone(f0, f1, dur, type = 'square', vol = 0.14, delay = 0) {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.008, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noiseBurst(dur, freqStart, freqEnd, vol = 0.24, delay = 0) {
    if (this.muted || !this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(freqStart, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  playUiClick() {
    if (this.muted) return;
    this.unlock();
    this._tone(540, 840, 0.04, 'square', 0.11, 0);
  }

  playPause(paused) {
    this.unlock();
    this._tone(paused ? 620 : 420, paused ? 380 : 720, 0.08, 'square', 0.12, 0);
  }

  playLaser() {
    this._tone(1420, 260, 0.085, 'sawtooth', 0.11, 0);
    this._tone(880, 180, 0.075, 'square', 0.08, 0);
  }

  playEnemyShot() {
    this._tone(620, 240, 0.09, 'triangle', 0.09, 0);
  }

  playFlip() {
    // Two-stage Immelmann backloop climb whine + inverted air whoosh + roll-out afterburner snap!
    this._tone(210, 620, 0.20, 'triangle', 0.13, 0);
    this._noiseBurst(0.24, 1150, 380, 0.12, 0.02);
    this._tone(580, 320, 0.16, 'triangle', 0.11, 0.20);
    this._noiseBurst(0.18, 1650, 480, 0.11, 0.22);
  }

  playMetallicHit() {
    this._tone(1180, 740, 0.07, 'triangle', 0.14, 0);
  }

  playExplosion(heavy = false) {
    this._tone(heavy ? 125 : 185, 32, heavy ? 0.34 : 0.20, 'sine', heavy ? 0.34 : 0.22, 0);
    this._noiseBurst(heavy ? 0.38 : 0.22, heavy ? 1450 : 1850, 180, heavy ? 0.26 : 0.16, 0);
  }

  playShipExplosion() {
    this._tone(165, 24, 0.85, 'sine', 0.42, 0);
    this._tone(290, 44, 0.55, 'sawtooth', 0.20, 0.02);
    this._noiseBurst(1.05, 1950, 130, 0.36, 0);
    this._noiseBurst(0.50, 1200, 160, 0.24, 0.18);
  }

  playWaveAlert() {
    this._tone(520, 740, 0.07, 'square', 0.09, 0);
    this._tone(520, 740, 0.07, 'square', 0.09, 0.09);
  }

  playWaveClear() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone(f, f, 0.10, 'square', 0.11, i * 0.065);
    });
  }

  playLandNow() {
    [659.25, 880, 659.25, 1046.5].forEach((f, i) => {
      this._tone(f, f, 0.12, 'square', 0.13, i * 0.10);
    });
  }

  playLandingLock() {
    this._tone(440, 880, 0.18, 'triangle', 0.16, 0);
    this._tone(660, 1320, 0.24, 'square', 0.10, 0.12);
  }

  playCoreOverload() {
    for (let i = 0; i < 4; i++) {
      this._tone(320 + i * 110, 180 + i * 90, 0.12, 'sawtooth', 0.15, i * 0.11);
    }
    this._noiseBurst(0.65, 1600, 220, 0.28, 0.25);
  }

  playDreadnoughtDestroyed() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this._tone(f, f, i === 4 ? 0.34 : 0.11, 'square', 0.13, i * 0.085);
    });
  }

  playLevelStart() {
    [329.63, 440.0, 523.25, 659.25].forEach((f, i) => {
      this._tone(f, f, i === 3 ? 0.22 : 0.09, 'square', 0.11, i * 0.075);
    });
  }

  playExtraLife() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._tone(f, f, 0.10, 'square', 0.12, i * 0.06);
    });
  }

  playGameOver() {
    [392.0, 349.23, 311.13, 246.94].forEach((f, i) => {
      this._tone(f, f * 0.94, 0.20, 'sawtooth', 0.13, i * 0.16);
    });
  }
}
