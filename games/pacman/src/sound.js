import { GAME_STATE } from './constants.js';
import { createMasterAudioChain, getSavedMuted, setSavedMuted } from '../../../shared/audio/cabinetAudio.js';

const SFX_FILES = {
  power_pellet: '../../shared/assets/sfx/power_pellet.wav',
  eat_ghost: '../../shared/assets/sfx/eat_ghost.wav',
  eat_fruit: '../../shared/assets/sfx/eat_fruit.wav',
  extra_life: '../../shared/assets/sfx/extra_life.wav',
  level_clear: '../../shared/assets/sfx/level_clear.wav',
  warp: '../../shared/assets/sfx/warp.wav',
  pause_in: '../../shared/assets/sfx/pause_in.wav',
  pause_out: '../../shared/assets/sfx/pause_out.wav',
  menu_select: '../../shared/assets/sfx/menu_select.wav',
  death_hit: '../../shared/assets/sfx/death_hit.wav',
  blip_a: '../../shared/assets/sfx/blip_a.wav',
  blip_b: '../../shared/assets/sfx/blip_b.wav',
  jump: '../../shared/assets/sfx/jump.wav',
  land: '../../shared/assets/sfx/land.wav',
};

export class SoundManager {
  constructor(engine) {
    this.engine = engine;
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.loadingStarted = false;
    this.muted = getSavedMuted();

    // Continuous background siren / frightened / eyes oscillator nodes
    this.bgOsc = null;
    this.bgLfo = null;
    this.bgLfoGain = null;
    this.bgFilter = null;
    this.bgGain = null;
    this.bgMode = 'off';

    this.bindEngineEvents();
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = createMasterAudioChain(this.ctx, this.muted ? 0 : 0.68);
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
    this.muted = Boolean(muted);
    setSavedMuted(this.muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.68, this.ctx.currentTime, 0.02);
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

  playTone(freqStart, freqEnd, dur, type = 'square', vol = 0.14, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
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
      osc.frequency.exponentialRampToValueAtTime(525, now + 0.065);
    } else {
      osc.frequency.setValueAtTime(525, now);
      osc.frequency.exponentialRampToValueAtTime(215, now + 0.065);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.25, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);

    this.playSample(toggle ? 'blip_a' : 'blip_b', 0.09, toggle ? 1.12 : 0.92);
  }

  // Classic two-voice Namco-style Pac-Man Start Jingle (lead + bass harmony!)
  playStartJingle() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const lead = [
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
    const bass = [
      [123.47, 0.00, 0.42], // B2
      [185.00, 0.46, 0.36], // F#3
      [123.47, 0.88, 0.24], // B2
      [130.81, 1.18, 0.42], // C3
      [196.00, 1.64, 0.36], // G3
      [130.81, 2.06, 0.28], // C3
    ];

    for (const [freq, off, dur] of lead) {
      this.playTone(freq, freq, dur, 'square', 0.15, 0.04 + off);
    }
    for (const [freq, off, dur] of bass) {
      this.playTone(freq, freq, dur, 'triangle', 0.18, 0.04 + off);
    }
  }

  // Authentic descending arcade death sweep + CC0 negative punch
  playDeath() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.playSample('death_hit', 0.26, 0.95);

    const steps = 11;
    for (let i = 0; i < steps; i++) {
      const baseFreq = 650 - i * 45;
      this.playTone(baseFreq, Math.max(80, baseFreq * 0.62), 0.088, 'sawtooth', 0.15, i * 0.095);
    }
    for (let k = 0; k < 2; k++) {
      this.playTone(145, 52, 0.11, 'triangle', 0.26, 1.12 + k * 0.14);
    }
  }

  initBackgroundSynth() {
    if (!this.ctx) return;
    this.bgOsc = this.ctx.createOscillator();
    this.bgLfo = this.ctx.createOscillator();
    this.bgLfoGain = this.ctx.createGain();
    this.bgFilter = this.ctx.createBiquadFilter();
    this.bgGain = this.ctx.createGain();

    this.bgOsc.type = 'triangle';
    this.bgOsc.frequency.value = 180;
    this.bgLfo.type = 'sine';
    this.bgLfo.frequency.value = 3.2;
    this.bgLfoGain.gain.value = 48;

    this.bgFilter.type = 'lowpass';
    this.bgFilter.frequency.value = 950;
    this.bgFilter.Q.value = 1.4;
    this.bgGain.gain.value = 0;

    this.bgLfo.connect(this.bgLfoGain);
    this.bgLfoGain.connect(this.bgOsc.frequency);
    this.bgOsc.connect(this.bgFilter);
    this.bgFilter.connect(this.bgGain);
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
      this.bgOsc.type = 'sine';
      this.bgOsc.frequency.setTargetAtTime(560, now, 0.04);
      this.bgLfo.frequency.setTargetAtTime(11.0, now, 0.04);
      this.bgLfoGain.gain.setTargetAtTime(160, now, 0.04);
      this.bgFilter.frequency.setTargetAtTime(1800, now, 0.05);
      this.bgGain.gain.setTargetAtTime(0.10, now, 0.04);
      this.bgMode = 'eyes';
    } else if (this.engine.frightTimer > 0) {
      this.bgOsc.type = 'sawtooth';
      this.bgOsc.frequency.setTargetAtTime(155, now, 0.05);
      this.bgLfo.frequency.setTargetAtTime(7.5, now, 0.05);
      this.bgLfoGain.gain.setTargetAtTime(52, now, 0.05);
      this.bgFilter.frequency.setTargetAtTime(640, now, 0.05);
      this.bgGain.gain.setTargetAtTime(0.085, now, 0.05);
      this.bgMode = 'fright';
    } else {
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
      this.bgFilter.frequency.setTargetAtTime(920, now, 0.08);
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
      this.playSample('power_pellet', 0.48, 1.0);
      this.playTone(340, 880, 0.16, 'triangle', 0.14, 0);
      this.playTone(520, 1240, 0.18, 'square', 0.08, 0.06);
    });
    this.engine.on('ghostEaten', ({ combo, isDemo }) => {
      if (isDemo) return;
      const step = Math.min((combo || 1) - 1, 3);
      const rate = 1.0 + step * 0.16;
      this.playSample('eat_ghost', 0.56, rate);
      const base = 360 * Math.pow(1.22, step);
      this.playTone(base, base * 2.1, 0.18, 'square', 0.12, 0);
    });
    this.engine.on('ghostJumped', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('eat_fruit', 0.34, 1.38);
      this.playTone(580, 980, 0.09, 'triangle', 0.11, 0);
    });
    this.engine.on('pacmanJump', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('jump', 0.42, 1.08);
      this.playJumpSynth();
    });
    this.engine.on('pacmanLand', ({ primary, isDemo }) => {
      if (isDemo || !primary) return;
      this.playSample('land', 0.25, 1.05);
    });
    this.engine.on('fruitEaten', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('eat_fruit', 0.52, 1.0);
      this.playTone(523.25, 659.25, 0.08, 'square', 0.09, 0);
      this.playTone(783.99, 1046.5, 0.14, 'square', 0.10, 0.07);
    });
    this.engine.on('extraLife', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('extra_life', 0.58, 1.0);
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.playTone(f, f, 0.10, 'square', 0.11, i * 0.065);
      });
    });
    this.engine.on('levelClear', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('level_clear', 0.55, 1.0);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.playTone(f, f, 0.14, 'square', 0.11, i * 0.085);
      });
    });
    this.engine.on('warp', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('warp', 0.28, 1.15);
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
    this.playTone(220, 620, 0.12, 'triangle', 0.14, 0);
  }

  playUiClick() {
    this.unlock();
    if (!this.playSample('menu_select', 0.34, 1.06)) {
      this.playTone(540, 820, 0.04, 'square', 0.12, 0);
    }
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
