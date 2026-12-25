// SPACE INVADERS 3D — Authentic 1978 4-Note Escalating Heartbeat Bass, UFO Warble & Crisp Arcade SFX

import {
  createMasterAudioChain,
  getSavedMusicMuted,
  getSavedMuted,
  setSavedMusicMuted,
  setSavedMuted,
} from '../../../shared/audio/cabinetAudio.js';

// Iconic 1978 Taito Space Invaders 4-note descending march pulse (F2 -> Eb2 -> D2 -> C2)
const MARCH_FREQS = [92.5, 82.41, 73.42, 65.41];

export class InvadersAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.muted = getSavedMuted();
    this.musicMuted = getSavedMusicMuted();

    this.marchIndex = 0;
    this.ufoOsc = null;
    this.ufoLfo = null;
    this.ufoGain = null;
    this.lastPlayed = new Map();
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = createMasterAudioChain(this.ctx, 0.74);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0 : 0.88;
      this.sfxGain.connect(this.master);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.musicMuted ? 0 : 0.65;
      this.bgmGain.connect(this.master);

      this._initUfoSiren();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _initUfoSiren() {
    if (!this.ctx || this.ufoOsc) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 540;

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 7.8;

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 135;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(this.sfxGain);

    osc.start();
    lfo.start();
    this.ufoOsc = osc;
    this.ufoLfo = lfo;
    this.ufoGain = gain;
  }

  setUfoActive(active) {
    if (!this.ctx || !this.ufoGain || this.ctx.state !== 'running') return;
    const target = (active && !this.muted) ? 0.14 : 0;
    this.ufoGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    setSavedMuted(this.muted);
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 0.88, this.ctx.currentTime, 0.02);
    }
    if (this.muted) this.setUfoActive(false);
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setMusicMuted(muted) {
    this.musicMuted = Boolean(muted);
    setSavedMusicMuted(this.musicMuted);
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.65, this.ctx.currentTime, 0.02);
    }
    return this.musicMuted;
  }

  toggleMusic() {
    this.unlock();
    return this.setMusicMuted(!this.musicMuted);
  }

  _throttle(key, ms) {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) || 0;
    if (now - prev < ms) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  _noise(dur, freq, type = 'bandpass', vol = 0.25, delay = 0) {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.3);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(freq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
  }

  _tone(f0, f1, dur, type = 'square', vol = 0.16, delay = 0, dest = null) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const out = dest || this.sfxGain;
    if (!out) return;
    if (out === this.sfxGain && this.muted) return;
    if (out === this.bgmGain && this.musicMuted) return;

    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(28, f0), t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(28, f1), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.007, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // Iconic 4-note analog pulse synchronized to invader fleet steps!
  playMarchStep(speedRatio = 0) {
    if (this.musicMuted || !this.ctx || this.ctx.state !== 'running') return;
    const freq = MARCH_FREQS[this.marchIndex % MARCH_FREQS.length];
    this.marchIndex = (this.marchIndex + 1) % MARCH_FREQS.length;
    const dur = Math.max(0.065, 0.13 - speedRatio * 0.05);
    this._tone(freq, freq * 0.86, dur, 'sawtooth', 0.24, 0, this.bgmGain);
    this._tone(freq * 0.5, freq * 0.45, dur, 'triangle', 0.22, 0, this.bgmGain);
  }

  playShoot() {
    if (!this._throttle('shoot', 50)) return;
    this._tone(1320, 290, 0.13, 'sawtooth', 0.17);
    this._tone(880, 210, 0.11, 'square', 0.10);
  }

  playInvaderKill(kind = 'crab') {
    if (!this._throttle('kill', 28)) return;
    const baseF = kind === 'squid' ? 740 : (kind === 'crab' ? 580 : 460);
    this._tone(baseF, 110, 0.16, 'square', 0.17);
    this._noise(0.15, 1600, 'bandpass', 0.22);
  }

  playUfoHit() {
    // Shimmering retro jackpot explosion!
    this._noise(0.38, 1200, 'bandpass', 0.34);
    const notes = [1046.5, 880, 1318.5, 1567.98];
    notes.forEach((f, i) => {
      this._tone(f, f * 0.72, 0.11, 'square', 0.16, i * 0.055);
    });
  }

  playShieldChip() {
    if (!this._throttle('shield', 35)) return;
    this._noise(0.07, 2400, 'highpass', 0.15);
    this._tone(340, 160, 0.05, 'triangle', 0.09);
  }

  playIntercept() {
    if (!this._throttle('intercept', 45)) return;
    this._tone(1480, 620, 0.08, 'triangle', 0.14);
    this._noise(0.08, 3200, 'highpass', 0.14);
  }

  playPlayerHit() {
    this._noise(0.65, 520, 'lowpass', 0.42);
    this._tone(240, 48, 0.55, 'sawtooth', 0.24);
    this._tone(150, 38, 0.52, 'square', 0.18, 0.04);
  }

  playExtraLife() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this._tone(f, f, 0.11, 'square', 0.15, i * 0.075);
    });
  }

  playWaveClear() {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((f, i) => {
      this._tone(f, f, i === 4 ? 0.34 : 0.10, 'square', 0.17, i * 0.085);
    });
  }

  playGameOver() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((f, i) => {
      this._tone(f, f * 0.92, i === 3 ? 0.5 : 0.16, 'sawtooth', 0.18, i * 0.15);
    });
  }

  playUiClick() {
    if (this.muted) return;
    this.unlock();
    this._tone(580, 920, 0.04, 'triangle', 0.11);
  }
}
