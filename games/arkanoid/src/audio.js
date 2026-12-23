// Retro Arcade WebAudio Sound Engine (Unified Cabinet Bus + Layered Arcade Synthesis)
// Plays real downloaded CC0 WAV arcade sound effects from assets/sfx/ with master compression & punchy synth polish.

import { RetroMusicEngine } from '../../../shared/audio/retroMusic.js';

const CABINET_MUTED_KEY = 'iso_arcade_muted_v1';

const SOUND_MANIFEST = {
  paddle: 'assets/sfx/paddle.wav',
  wall: 'assets/sfx/wall.wav',
  brick: 'assets/sfx/brick.wav',
  silver: 'assets/sfx/silver.wav',
  gold: 'assets/sfx/gold.wav',
  laser: 'assets/sfx/laser.wav',
  powerup: 'assets/sfx/powerup.wav',
  expand: 'assets/sfx/expand.wav',
  catch: 'assets/sfx/catch.wav',
  disrupt: 'assets/sfx/disrupt.wav',
  break_gate: 'assets/sfx/break_gate.wav',
  extra_life: 'assets/sfx/extra_life.wav',
  enemy: 'assets/sfx/enemy.wav',
  death: 'assets/sfx/death.wav',
  round_start: 'assets/sfx/round_start.wav',
  round_clear: 'assets/sfx/round_clear.wav',
  game_over: 'assets/sfx/game_over.wav',
};

export class ArcadeAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.rawArrayBuffers = new Map();
    this.muted = false;
    this.volume = 0.70;
    this.loaded = false;
    this.loadingPromise = null;
    this.lastPlayed = new Map();
    this.music = new RetroMusicEngine();

    try {
      const shared = localStorage.getItem(CABINET_MUTED_KEY);
      if (shared !== null) {
        this.muted = shared === '1';
      } else {
        const legacy = localStorage.getItem('iso_arkanoid_muted');
        if (legacy === '1') this.muted = true;
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  async preload() {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      const entries = Object.entries(SOUND_MANIFEST);
      await Promise.all(
        entries.map(async ([key, url]) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const ab = await res.arrayBuffer();
            this.rawArrayBuffers.set(key, ab);
            if (this.ctx) {
              await this._decodeKey(key, ab);
            }
          } catch {
            // Silently skip failed fetch so game never crashes
          }
        })
      );
      this.loaded = true;
    })();
    return this.loadingPromise;
  }

  async _decodeKey(key, arrayBuffer) {
    if (!this.ctx || this.buffers.has(key)) return;
    try {
      const copy = arrayBuffer.slice(0);
      const decoded = await this.ctx.decodeAudioData(copy);
      this.buffers.set(key, decoded);
    } catch {
      // Ignore decode failure
    }
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      // Master cabinet compressor + speaker warmth bus
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 11500;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.masterGain.connect(warmth);
      warmth.connect(comp);
      comp.connect(this.ctx.destination);
    }
    this.music.attachContext(this.ctx);
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Wake iOS Safari audio hardware
    try {
      const silent = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }

    for (const [key, ab] of this.rawArrayBuffers.entries()) {
      if (!this.buffers.has(key)) {
        this._decodeKey(key, ab);
      }
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    try {
      localStorage.setItem(CABINET_MUTED_KEY, this.muted ? '1' : '0');
      localStorage.setItem('iso_arkanoid_muted', this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    return this.muted;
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

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  _tone(f0, f1, dur, type = 'square', vol = 0.12, delay = 0) {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t + dur);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.008, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playUiClick() {
    if (this.muted) return;
    this.unlock();
    this._tone(540, 840, 0.04, 'square', 0.11, 0);
  }

  // Subtle retro arcade harmonic layers reinforcing WAV samples for rich cabinet presence
  _playAccentLayer(name, rate) {
    if (name === 'gold') {
      // Unmistakable resonant metallic bell ring for indestructible gold bricks
      this._tone(1320 * rate, 1280 * rate, 0.13, 'sine', 0.14, 0);
      this._tone(1980 * rate, 1940 * rate, 0.09, 'triangle', 0.08, 0);
    } else if (name === 'silver') {
      this._tone(960 * rate, 760 * rate, 0.075, 'triangle', 0.12, 0);
    } else if (name === 'brick') {
      const f = 520 * Math.max(0.85, Math.min(1.65, rate));
      this._tone(f, f * 1.12, 0.055, 'triangle', 0.09, 0);
    } else if (name === 'paddle') {
      this._tone(210 * rate, 340 * rate, 0.065, 'triangle', 0.14, 0);
    } else if (name === 'laser') {
      this._tone(1180 * rate, 310 * rate, 0.07, 'sawtooth', 0.09, 0);
    } else if (name === 'extra_life') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this._tone(f, f, 0.09, 'square', 0.10, i * 0.06);
      });
    } else if (name === 'round_start') {
      [392.0, 523.25, 659.25, 783.99].forEach((f, i) => {
        this._tone(f, f, i === 3 ? 0.18 : 0.08, 'square', 0.09, i * 0.075);
      });
    }
  }

  play(name, { gain = 1.0, rate = 1.0, minIntervalMs = 28 } = {}) {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const nowMs = performance.now();
    const prev = this.lastPlayed.get(name) || 0;
    if (nowMs - prev < minIntervalMs) return;
    this.lastPlayed.set(name, nowMs);

    const clampedRate = Math.max(0.5, Math.min(2.0, rate));
    this._playAccentLayer(name, clampedRate);

    const buf = this.buffers.get(name);
    if (!buf) return;

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = clampedRate;

      const g = this.ctx.createGain();
      g.gain.value = Math.max(0, Math.min(1.2, gain));

      src.connect(g);
      g.connect(this.masterGain);
      src.start(0);
    } catch {
      // ignore playback edge case
    }
  }
}
