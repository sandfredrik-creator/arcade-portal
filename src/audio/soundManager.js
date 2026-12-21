import { GAME_STATE } from '../game/constants.js';

const SFX_FILES = {
  power_pellet: 'assets/sfx/power_pellet.wav',
  eat_ghost: 'assets/sfx/eat_ghost.wav',
  eat_fruit: 'assets/sfx/eat_fruit.wav',
  extra_life: 'assets/sfx/extra_life.wav',
  level_clear: 'assets/sfx/level_clear.wav',
  warp: 'assets/sfx/warp.wav',
  pause_in: 'assets/sfx/pause_in.wav',
  pause_out: 'assets/sfx/pause_out.wav',
  menu_select: 'assets/sfx/menu_select.wav',
  death_hit: 'assets/sfx/death_hit.wav',
  blip_a: 'assets/sfx/blip_a.wav',
  blip_b: 'assets/sfx/blip_b.wav',
  jump: 'assets/sfx/jump.wav',
  land: 'assets/sfx/land.wav',
};

export class SoundManager {
  constructor(engine) {
    this.engine = engine;
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.loadingStarted = false;
    this.muted = false;

    // Continuous background siren / frightened / eyes oscillator nodes
    this.bgOsc = null;
    this.bgLfo = null;
    this.bgLfoGain = null;
    this.bgGain = null;
    this.bgMode = 'off';

    this.bindEngineEvents();
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.62;
      this.masterGain.connect(this.ctx.destination);
      this.initBackgroundSynth();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      this.preloadSamples();
    }
  }

  async preloadSamples() {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_FILES);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(arr);
          this.buffers.set(key, buf);
        } catch {
          // Graceful fallback to Web Audio procedural cues
        }
      })
    );
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.62, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  playSample(key, volume = 0.5, playbackRate = 1.0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
    const buf = this.buffers.get(key);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.masterGain);
    src.start();
    return true;
  }

  // Authentic iconic alternating Waka-Waka synth + subtle CC0 blip layer
  playWaka(toggle) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';

    if (toggle) {
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(510, now + 0.065);
    } else {
      osc.frequency.setValueAtTime(510, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.065);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);

    // Subtle CC0 retro blip texture
    this.playSample(toggle ? 'blip_a' : 'blip_b', 0.08, toggle ? 1.1 : 0.92);
  }

  // Classic arcade Pac-Man Start Jingle
  playStartJingle() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + 0.04;
    const notes = [
      // freq, startOffset, duration
      [493.88, 0.00, 0.12], // B4
      [987.77, 0.14, 0.12], // B5
      [739.99, 0.28, 0.12], // F#5
      [622.25, 0.42, 0.12], // D#5
      [987.77, 0.56, 0.10], // B5
      [739.99, 0.68, 0.18], // F#5
      [622.25, 0.88, 0.26], // D#5

      [523.25, 1.18, 0.12], // C5
      [1046.50, 1.32, 0.12], // C6
      [783.99, 1.46, 0.12], // G5
      [659.25, 1.60, 0.12], // E5
      [1046.50, 1.74, 0.10], // C6
      [783.99, 1.86, 0.18], // G5
      [659.25, 2.06, 0.28], // E5
    ];

    for (const [freq, off, dur] of notes) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + off);

      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime(0.16, now + off + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + off);
      osc.stop(now + off + dur + 0.02);
    }
  }

  // Authentic descending arcade death sweep + CC0 negative punch
  playDeath() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.playSample('death_hit', 0.25, 0.95);

    const now = this.ctx.currentTime;
    const steps = 11;
    for (let i = 0; i < steps; i++) {
      const t = now + i * 0.095;
      const baseFreq = 640 - i * 44;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(80, baseFreq * 0.62), t + 0.085);

      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.095);
    }
    // Iconic final double-pop
    for (let k = 0; k < 2; k++) {
      const t = now + 1.12 + k * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.1);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  initBackgroundSynth() {
    if (!this.ctx) return;
    this.bgOsc = this.ctx.createOscillator();
    this.bgLfo = this.ctx.createOscillator();
    this.bgLfoGain = this.ctx.createGain();
    this.bgGain = this.ctx.createGain();

    this.bgOsc.type = 'triangle';
    this.bgOsc.frequency.value = 180;
    this.bgLfo.type = 'sine';
    this.bgLfo.frequency.value = 3.2;
    this.bgLfoGain.gain.value = 48;
    this.bgGain.gain.value = 0;

    this.bgLfo.connect(this.bgLfoGain);
    this.bgLfoGain.connect(this.bgOsc.frequency);
    this.bgOsc.connect(this.bgGain);
    this.bgGain.connect(this.masterGain);

    this.bgOsc.start();
    this.bgLfo.start();
  }

  update() {
    if (!this.ctx || !this.bgGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this.muted || this.engine.state !== GAME_STATE.PLAYING) {
      if (this.bgMode !== 'off') {
        this.bgGain.gain.setTargetAtTime(0, now, 0.04);
        this.bgMode = 'off';
      }
      return;
    }

    if (this.engine.hasAnyEatenGhost()) {
      // Fast urgent retreating eyes hum
      this.bgOsc.type = 'sine';
      this.bgOsc.frequency.setTargetAtTime(560, now, 0.04);
      this.bgLfo.frequency.setTargetAtTime(11.0, now, 0.04);
      this.bgLfoGain.gain.setTargetAtTime(160, now, 0.04);
      this.bgGain.gain.setTargetAtTime(0.11, now, 0.04);
      this.bgMode = 'eyes';
    } else if (this.engine.frightTimer > 0) {
      // Power-pellet frightened warble
      this.bgOsc.type = 'sawtooth';
      this.bgOsc.frequency.setTargetAtTime(155, now, 0.05);
      this.bgLfo.frequency.setTargetAtTime(7.5, now, 0.05);
      this.bgLfoGain.gain.setTargetAtTime(52, now, 0.05);
      this.bgGain.gain.setTargetAtTime(0.08, now, 0.05);
      this.bgMode = 'fright';
    } else {
      // Classic 4-stage escalating ghost siren as dots clear!
      const rem = this.engine.maze.dotsRemaining;
      let baseFreq = 165;
      let lfoRate = 2.6;
      if (rem < 40) { baseFreq = 250; lfoRate = 4.6; }
      else if (rem < 100) { baseFreq = 218; lfoRate = 3.8; }
      else if (rem < 175) { baseFreq = 190; lfoRate = 3.2; }

      this.bgOsc.type = 'triangle';
      this.bgOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
      this.bgLfo.frequency.setTargetAtTime(lfoRate, now, 0.08);
      this.bgLfoGain.gain.setTargetAtTime(45, now, 0.08);
      this.bgGain.gain.setTargetAtTime(0.095, now, 0.06);
      this.bgMode = 'siren';
    }
  }

  bindEngineEvents() {
    this.engine.on('gameStart', () => this.playStartJingle());
    this.engine.on('dotEaten', ({ toggle, isDemo }) => {
      if (isDemo) return;
      this.playWaka(toggle);
    });
    this.engine.on('powerPellet', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('power_pellet', 0.45, 1.0);
    });
    this.engine.on('ghostEaten', ({ combo, isDemo }) => {
      if (isDemo) return;
      const rate = 1.0 + Math.min(combo - 1, 3) * 0.16;
      this.playSample('eat_ghost', 0.55, rate);
    });
    this.engine.on('ghostJumped', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('eat_fruit', 0.34, 1.38);
    });
    this.engine.on('pacmanJump', ({ isDemo }) => {
      if (isDemo) return;
      if (!this.playSample('jump', 0.42, 1.08)) {
        this.playJumpSynth();
      }
    });
    this.engine.on('pacmanLand', ({ primary, isDemo }) => {
      if (isDemo || !primary) return;
      this.playSample('land', 0.24, 1.05);
    });
    this.engine.on('fruitEaten', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('eat_fruit', 0.52, 1.0);
    });
    this.engine.on('extraLife', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('extra_life', 0.6, 1.0);
    });
    this.engine.on('levelClear', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('level_clear', 0.55, 1.0);
    });
    this.engine.on('warp', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('warp', 0.25, 1.15);
    });
    this.engine.on('pacmanDied', ({ isDemo }) => {
      if (isDemo) return;
      this.playDeath();
    });
    this.engine.on('pauseChanged', ({ paused }) => {
      this.playSample(paused ? 'pause_in' : 'pause_out', 0.42, 1.0);
    });
  }

  playJumpSynth() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playUiClick() {
    this.unlock();
    this.playSample('menu_select', 0.35, 1.05);
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
