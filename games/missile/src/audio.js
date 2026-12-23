// MISSILE COMMAND — Unified Cabinet Audio Bus with CC0 Kenney Sci-Fi & Interface WAV SFX

import { RetroMusicEngine } from '../../../shared/audio/retroMusic.js';

const CABINET_MUTED_KEY = 'iso_arcade_muted_v1';

const SOUND_MANIFEST = {
  launch: 'assets/sfx/launch.wav',
  explode_abm: 'assets/sfx/explode_abm.wav',
  kill_missile: 'assets/sfx/kill_missile.wav',
  city_hit: 'assets/sfx/city_hit.wav',
  smart_alert: 'assets/sfx/smart_alert.wav',
  bomber_hum: 'assets/sfx/bomber_hum.wav',
  silo_hatch: 'assets/sfx/silo_hatch.wav',
  empty_click: 'assets/sfx/empty_click.wav',
  tally_missile: 'assets/sfx/tally_missile.wav',
  tally_city: 'assets/sfx/tally_city.wav',
  bonus_city: 'assets/sfx/bonus_city.wav',
};

export class MissileAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.rawArrayBuffers = new Map();
    this.muted = false;
    this.volume = 0.72;
    this.loaded = false;
    this.loadingPromise = null;
    this.lastPlayed = new Map();
    // Music OFF by default so sirens, rocket launches, and deep explosions shine!
    this.music = new RetroMusicEngine({ prefKey: 'iso_missile_music_v1', defaultMuted: true });

    try {
      const shared = localStorage.getItem(CABINET_MUTED_KEY);
      if (shared !== null) this.muted = shared === '1';
    } catch { /* ignore */ }
  }

  async preload() {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = (async () => {
      await Promise.all(
        Object.entries(SOUND_MANIFEST).map(async ([key, url]) => {
          try {
            const res = await fetch(url);
            if (!res.ok) return;
            const ab = await res.arrayBuffer();
            this.rawArrayBuffers.set(key, ab);
            if (this.ctx) await this._decodeKey(key, ab);
          } catch {
            // Skip failed fetch gracefully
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
      const decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      this.buffers.set(key, decoded);
    } catch { /* ignore */ }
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
      comp.release.value = 0.16;

      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 11000;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.masterGain.connect(warmth);
      warmth.connect(comp);
      comp.connect(this.ctx.destination);
    }
    this.music.attachContext(this.ctx);
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    try {
      const silent = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch { /* ignore */ }

    for (const [key, ab] of this.rawArrayBuffers.entries()) {
      if (!this.buffers.has(key)) this._decodeKey(key, ab);
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    try { localStorage.setItem(CABINET_MUTED_KEY, this.muted ? '1' : '0'); } catch { /* ignore */ }
    return this.muted;
  }

  toggleMute() { return this.setMuted(!this.muted); }
  get musicMuted() { return this.music.muted; }
  setMusicMuted(muted) { return this.music.setMuted(muted); }
  toggleMusic() {
    this.unlock();
    return this.music.toggleMuted();
  }

  _tone(f0, f1, dur, type = 'triangle', vol = 0.12, delay = 0) {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, f0), t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.008, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  play(name, { gain = 1.0, rate = 1.0, minIntervalMs = 28, duration = null, fadeOut = 0.12 } = {}) {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const nowMs = performance.now();
    const prev = this.lastPlayed.get(name) || 0;
    if (nowMs - prev < minIntervalMs) return;
    this.lastPlayed.set(name, nowMs);

    const buf = this.buffers.get(name);
    if (!buf) return;

    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.45, Math.min(2.2, rate));

      const g = this.ctx.createGain();
      const targetGain = Math.max(0, Math.min(1.25, gain));
      g.gain.setValueAtTime(targetGain, now);

      src.connect(g);
      g.connect(this.masterGain);
      src.start(now);

      if (duration !== null && duration > 0.04) {
        const fadeStart = now + Math.max(0.02, duration - fadeOut);
        g.gain.setValueAtTime(targetGain, fadeStart);
        g.gain.exponentialRampToValueAtTime(0.001, now + duration);
        src.stop(now + duration + 0.02);
      }
    } catch { /* ignore */ }
  }

  playUiClick() {
    if (this.muted) return;
    this.unlock();
    this._tone(520, 820, 0.04, 'triangle', 0.11, 0);
  }

  // Crisp missile launch ignition (trimmed thruster roar + subtle rising ignition sweep)
  playLaunch(isCenter = false) {
    this.play('launch', {
      gain: isCenter ? 0.42 : 0.36,
      rate: isCenter ? 1.55 : 1.25 + Math.random() * 0.12,
      minIntervalMs: 42,
      duration: 0.34,
      fadeOut: 0.16,
    });
    this._tone(isCenter ? 260 : 210, isCenter ? 680 : 520, 0.14, 'triangle', 0.075, 0);
  }

  playAirburst() {
    this.play('explode_abm', {
      gain: 0.62,
      rate: 0.90 + Math.random() * 0.22,
      minIntervalMs: 45,
    });
  }

  playChainKill(combo = 1) {
    const pitch = Math.min(1.65, 1.0 + Math.max(0, combo - 1) * 0.08);
    this.play('kill_missile', {
      gain: 0.42,
      rate: pitch,
      minIntervalMs: 36,
      duration: 0.48,
      fadeOut: 0.20,
    });
  }

  playCityHit() {
    this.play('city_hit', {
      gain: 0.95,
      rate: 0.88 + Math.random() * 0.12,
      minIntervalMs: 90,
    });
  }

  playSmartAlert() {
    this.play('smart_alert', {
      gain: 0.30,
      rate: 1.35,
      minIntervalMs: 450,
      duration: 0.32,
      fadeOut: 0.14,
    });
  }

  playBomberFlyby() {
    this.play('bomber_hum', {
      gain: 0.18,
      rate: 0.92,
      minIntervalMs: 900,
      duration: 1.15,
      fadeOut: 0.35,
    });
  }

  playEmpty() {
    this.play('empty_click', { gain: 0.42, rate: 1.05, minIntervalMs: 110 });
  }

  playWaveAlert() {
    this.play('silo_hatch', { gain: 0.48, rate: 1.05, minIntervalMs: 250 });
    this._tone(440, 440, 0.14, 'triangle', 0.11, 0.08);
    this._tone(659.25, 659.25, 0.22, 'triangle', 0.11, 0.24);
  }

  playTallyMissile() {
    this.play('tally_missile', { gain: 0.36, rate: 1.08, minIntervalMs: 32 });
  }

  playTallyCity() {
    this.play('tally_city', { gain: 0.56, rate: 1.0, minIntervalMs: 80 });
  }

  playBonusCity() {
    this.play('bonus_city', { gain: 0.72, rate: 1.0, minIntervalMs: 150 });
  }

  playGameOver() {
    this.play('city_hit', { gain: 0.78, rate: 0.66, minIntervalMs: 120 });
    [330, 293.66, 261.63, 220].forEach((f, i) => {
      this._tone(f, f * 0.96, i === 3 ? 0.48 : 0.22, 'sawtooth', 0.08, i * 0.20);
    });
  }
}
