// Authentic Williams 1981 Defender Arcade Sound Synthesizer
// Synced cabinet mute state, DynamicsCompressorNode + warm cabinet bus,
// iconic Defender plasma laser, reactive rocket thruster, abduction siren, smart bomb,
// hyperspace warp, humanoid rescue chimes & cataclysmic planet explosion!

import { RetroMusicEngine } from '../../../shared/audio/retroMusic.js';

const CABINET_MUTED_KEY = 'iso_arcade_muted_v1';

export class DefenderAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.thrustSrc = null;
    this.thrustGain = null;
    this.thrustFilt = null;
    this.muted = false;
    this.lastAlertTime = 0;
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
      comp.threshold.value = -13;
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

      this._initNoiseAndThruster();
    }
    this.music.attachContext(this.ctx);

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _initNoiseAndThruster() {
    const len = this.ctx.sampleRate * 2.0;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    // Continuous filtered jet thruster rumble (modulated smoothly by thrust intensity)
    this.thrustSrc = this.ctx.createBufferSource();
    this.thrustSrc.buffer = this.noiseBuffer;
    this.thrustSrc.loop = true;

    this.thrustFilt = this.ctx.createBiquadFilter();
    this.thrustFilt.type = 'bandpass';
    this.thrustFilt.frequency.value = 180;
    this.thrustFilt.Q.value = 1.6;

    this.thrustGain = this.ctx.createGain();
    this.thrustGain.gain.value = 0;

    this.thrustSrc.connect(this.thrustFilt);
    this.thrustFilt.connect(this.thrustGain);
    this.thrustGain.connect(this.master);
    this.thrustSrc.start();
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

  setThruster(level, active, braking = false) {
    if (!this.ctx || !this.thrustGain || !this.thrustFilt || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const want = !this.muted && active ? Math.max(0, Math.min(1, level)) : 0;
    this.thrustGain.gain.setTargetAtTime(want * (braking ? 0.11 : 0.15), now, 0.04);
    this.thrustFilt.frequency.setTargetAtTime(braking ? 680 + want * 520 : 140 + want * 420, now, 0.04);
  }

  playTurnFlip() {
    this._tone(310, 620, 0.09, 'triangle', 0.09, 0);
    this._noiseBurst(0.08, 1600, 480, 0.09, 0);
  }

  _tone(f0, f1, dur, type = 'square', vol = 0.14, delay = 0) {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(22, f1), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.006, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noiseBurst(dur, fStart, fEnd, vol = 0.24, delay = 0) {
    if (this.muted || !this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(fStart, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(55, fEnd), t + dur);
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
    this._tone(580, 920, 0.04, 'square', 0.11, 0);
  }

  playPause(paused) {
    this.unlock();
    this._tone(paused ? 640 : 420, paused ? 360 : 760, 0.08, 'square', 0.12, 0);
  }

  playLaser() {
    // Classic Williams Defender rapid sweeping plasma pulse + crisp noise snap!
    this._tone(1680, 210, 0.11, 'sawtooth', 0.13, 0);
    this._tone(1120, 145, 0.09, 'square', 0.09, 0.008);
    this._noiseBurst(0.045, 4200, 900, 0.08, 0);
  }

  playEnemyShot() {
    this._tone(540, 230, 0.08, 'triangle', 0.08, 0);
  }

  playWarpIn() {
    // Iconic shimmering Defender materialization sweep!
    for (let i = 0; i < 4; i++) {
      this._tone(240 + i * 160, 980 - i * 80, 0.09, 'sine', 0.07, i * 0.045);
    }
  }

  playEnemyExplode(big = false) {
    this._tone(big ? 150 : 210, 32, big ? 0.32 : 0.18, 'sawtooth', big ? 0.24 : 0.16, 0);
    this._noiseBurst(big ? 0.36 : 0.20, big ? 2200 : 1850, 160, big ? 0.28 : 0.18, 0);
  }

  playSmartBomb() {
    // Screen-shattering Williams Smart Bomb!
    this._tone(120, 24, 0.72, 'sine', 0.44, 0);
    this._tone(480, 52, 0.55, 'sawtooth', 0.22, 0.02);
    this._noiseBurst(0.85, 3200, 110, 0.38, 0);
    this._noiseBurst(0.45, 1600, 120, 0.24, 0.16);
  }

  playHyperspace() {
    // Electric Williams Hyperspace phase-shift sweep!
    for (let i = 0; i < 5; i++) {
      this._tone(280 + i * 240, 1200 - i * 140, 0.07, 'square', 0.11, i * 0.04);
    }
    this._noiseBurst(0.24, 3400, 420, 0.16, 0.04);
  }

  playAbductionAlert() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this.lastAlertTime < 1.1) return;
    this.lastAlertTime = now;
    // Urgent Williams 3-chirp abduction warning!
    this._tone(880, 1320, 0.075, 'square', 0.11, 0);
    this._tone(880, 1320, 0.075, 'square', 0.11, 0.10);
    this._tone(1046, 1568, 0.09, 'square', 0.12, 0.20);
  }

  playMutate() {
    this._tone(240, 1280, 0.22, 'sawtooth', 0.16, 0);
    this._tone(1280, 320, 0.18, 'square', 0.13, 0.12);
  }

  playHumanoidCatch() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone(f, f, 0.08, 'square', 0.12, i * 0.055);
    });
  }

  playHumanoidSaved() {
    [659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._tone(f, f, i === 3 ? 0.22 : 0.085, 'triangle', 0.15, i * 0.065);
    });
  }

  playHumanoidLost() {
    this._tone(420, 110, 0.28, 'sawtooth', 0.16, 0);
    this._noiseBurst(0.18, 900, 160, 0.14, 0.04);
  }

  playPlanetExplosion() {
    // Cataclysmic Williams Planet Destruction!
    this._tone(95, 22, 1.45, 'sine', 0.46, 0);
    this._tone(240, 32, 1.10, 'sawtooth', 0.24, 0.05);
    this._noiseBurst(1.55, 2800, 85, 0.42, 0);
    this._noiseBurst(0.95, 1800, 95, 0.30, 0.35);
  }

  playShipExplosion() {
    this._tone(175, 24, 0.90, 'sine', 0.42, 0);
    this._tone(340, 44, 0.58, 'sawtooth', 0.22, 0.02);
    this._noiseBurst(1.05, 2400, 115, 0.38, 0);
    this._noiseBurst(0.55, 1350, 130, 0.24, 0.22);
  }

  playWaveStart() {
    [329.63, 440.0, 523.25, 659.25, 880.0].forEach((f, i) => {
      this._tone(f, f, i === 4 ? 0.26 : 0.085, 'square', 0.11, i * 0.07);
    });
  }

  playWaveClear() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this._tone(f, f, i === 4 ? 0.32 : 0.10, 'square', 0.13, i * 0.08);
    });
  }

  playExtraBonus() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
      this._tone(f, f, 0.09, 'square', 0.12, i * 0.055);
    });
  }

  playGameOver() {
    [392.0, 349.23, 311.13, 246.94].forEach((f, i) => {
      this._tone(f, f * 0.92, 0.22, 'sawtooth', 0.13, i * 0.17);
    });
  }
}
