// Authentic 1979 Arcade Asteroids WebAudio Sound Engine
// Iconic accelerating bass heartbeat, continuous filtered rocket thruster rumble,
// warbling UFO saucer siren, crisp plasma pew, layered asteroid booms & cabinet compression.

import { AST_SIZE, AST_STATE, UFO_TYPE } from './constants.js';
import { createMasterAudioChain, getSavedMuted, setSavedMuted } from '../../../shared/audio/cabinetAudio.js';
import { RetroMusicEngine } from '../../../shared/audio/retroMusic.js';

const AST_SFX_FILES = {
  explode: '../../shared/assets/sfx/bomb_explode.wav',
  chain: '../../shared/assets/sfx/bomb_chain.wav',
  death: '../../shared/assets/sfx/death_hit.wav',
  extra_life: '../../shared/assets/sfx/extra_life.wav',
  pause_in: '../../shared/assets/sfx/pause_in.wav',
  pause_out: '../../shared/assets/sfx/pause_out.wav',
  menu_select: '../../shared/assets/sfx/menu_select.wav',
  warp: '../../shared/assets/sfx/warp.wav',
};

export class AsteroidsSoundManager {
  constructor(engine) {
    this.engine = engine;
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.loadingStarted = false;
    this.muted = getSavedMuted();
    this.music = new RetroMusicEngine();
    this._waveResumeTimer = null;

    // Continuous thruster rumble & UFO siren nodes
    this.thrustGain = null;
    this.ufoOsc = null;
    this.ufoLfo = null;
    this.ufoLfoGain = null;
    this.ufoGain = null;
    this.noiseBuffer = null;

    this.bindEngineEvents();
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = createMasterAudioChain(this.ctx, this.muted ? 0 : 0.70);
      this.initContinuousSynths();
    }
    this.music.attachContext(this.ctx);
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      this.preloadSamples();
    }
  }

  initContinuousSynths() {
    if (!this.ctx) return;

    // 1. Looping filtered white noise buffer for thruster rumble & explosion crackle
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    const thrustSrc = this.ctx.createBufferSource();
    thrustSrc.buffer = buf;
    thrustSrc.loop = true;

    const thrustFilter = this.ctx.createBiquadFilter();
    thrustFilter.type = 'bandpass';
    thrustFilter.frequency.value = 185;
    thrustFilter.Q.value = 0.85;

    this.thrustGain = this.ctx.createGain();
    this.thrustGain.gain.value = 0;

    thrustSrc.connect(thrustFilter);
    thrustFilter.connect(this.thrustGain);
    this.thrustGain.connect(this.masterGain);
    thrustSrc.start();

    // 2. Classic warbling UFO Saucer FM Siren
    this.ufoOsc = this.ctx.createOscillator();
    this.ufoLfo = this.ctx.createOscillator();
    this.ufoLfoGain = this.ctx.createGain();
    this.ufoGain = this.ctx.createGain();

    this.ufoOsc.type = 'triangle';
    this.ufoOsc.frequency.value = 440;
    this.ufoLfo.type = 'sine';
    this.ufoLfo.frequency.value = 6.5;
    this.ufoLfoGain.gain.value = 95;
    this.ufoGain.gain.value = 0;

    this.ufoLfo.connect(this.ufoLfoGain);
    this.ufoLfoGain.connect(this.ufoOsc.frequency);
    this.ufoOsc.connect(this.ufoGain);
    this.ufoGain.connect(this.masterGain);

    this.ufoOsc.start();
    this.ufoLfo.start();
  }

  async preloadSamples() {
    if (!this.ctx) return;
    await Promise.all(
      Object.entries(AST_SFX_FILES).map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(arr);
          this.buffers.set(key, buf);
        } catch {
          // fallback to Web Audio synthesis
        }
      })
    );
  }

  toggleMute() {
    this.muted = !this.muted;
    setSavedMuted(this.muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.70, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  playSample(key, volume = 0.5, rate = 1.0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
    const buf = this.buffers.get(key);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.masterGain);
    src.start();
    return true;
  }

  playTone(f0, f1, dur, type = 'square', vol = 0.14, delay = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.008, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // Iconic Atari two-tone bass heartbeat pulse!
  playHeartbeat(high) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const freq = high ? 96 : 82;
    this.playTone(freq, freq * 0.88, 0.095, 'triangle', 0.30, 0);
  }

  // Crisp retro laser plasma shot
  playLaser(isUfo = false) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (isUfo) {
      this.playTone(760, 260, 0.11, 'sawtooth', 0.11, 0);
    } else {
      this.playTone(1380, 240, 0.11, 'square', 0.14, 0);
      this.playTone(690, 140, 0.09, 'triangle', 0.10, 0);
    }
  }

  // Layered rock explosion scaled by Large / Medium / Small size
  playRockBoom(size) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const isLarge = size === AST_SIZE.LARGE;
    const isMed = size === AST_SIZE.MEDIUM;
    const rate = isLarge ? 0.78 : isMed ? 1.05 : 1.38;
    const vol = isLarge ? 0.56 : isMed ? 0.44 : 0.34;
    this.playSample(isLarge ? 'explode' : 'chain', vol, rate + (Math.random() - 0.5) * 0.1);

    // Sub-bass crunch reinforcement
    const f0 = isLarge ? 112 : isMed ? 155 : 215;
    const dur = isLarge ? 0.34 : isMed ? 0.22 : 0.14;
    this.playTone(f0, 32, dur, 'sine', isLarge ? 0.38 : 0.25, 0);
  }

  playWaveFanfare() {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      this.playTone(f, f, i === 3 ? 0.24 : 0.09, 'square', 0.11, i * 0.08);
    });
  }

  playUiClick() {
    this.unlock();
    if (!this.playSample('menu_select', 0.34, 1.06)) {
      this.playTone(540, 820, 0.04, 'square', 0.12, 0);
    }
  }

  update() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const activePlay = !this.muted && this.engine.state === AST_STATE.PLAYING;

    // Smooth thruster roar
    if (this.thrustGain) {
      const wantThrust = activePlay && this.engine.ship.alive && this.engine.ship.thrusting;
      this.thrustGain.gain.setTargetAtTime(wantThrust ? 0.26 : 0, now, wantThrust ? 0.03 : 0.07);
    }

    // Continuous warbling UFO saucer siren
    if (this.ufoGain && this.ufoOsc && this.ufoLfo) {
      const u = activePlay ? this.engine.ufo : null;
      if (u) {
        const isSmall = u.type === UFO_TYPE.SMALL;
        this.ufoOsc.frequency.setTargetAtTime(isSmall ? 690 : 410, now, 0.05);
        this.ufoLfo.frequency.setTargetAtTime(isSmall ? 9.5 : 5.8, now, 0.05);
        this.ufoLfoGain.gain.setTargetAtTime(isSmall ? 145 : 85, now, 0.05);
        this.ufoGain.gain.setTargetAtTime(0.11, now, 0.06);
      } else {
        this.ufoGain.gain.setTargetAtTime(0, now, 0.06);
      }
    }
  }

  bindEngineEvents() {
    this.engine.on('gameStart', () => {
      if (this._waveResumeTimer) { clearTimeout(this._waveResumeTimer); this._waveResumeTimer = null; }
      this.music.setIntensity(0);
      this.music.play('asteroids', { restart: true });
      this.playWaveFanfare();
    });
    this.engine.on('ufoSpawned', ({ isDemo }) => { if (!isDemo) this.music.setIntensity(1); });
    this.engine.on('ufoExited', () => this.music.setIntensity(0));
    this.engine.on('heartbeat', ({ high, isDemo }) => !isDemo && this.playHeartbeat(high));
    this.engine.on('laserFired', ({ isDemo }) => !isDemo && this.playLaser(false));
    this.engine.on('ufoFired', ({ isDemo }) => !isDemo && this.playLaser(true));
    this.engine.on('asteroidDestroyed', ({ size, isDemo }) => !isDemo && this.playRockBoom(size));
    this.engine.on('asteroidBounce', ({ intensity, isDemo }) => {
      if (isDemo) return;
      const vol = 0.09 + (intensity || 0.4) * 0.14;
      this.playTone(190 + Math.random() * 55, 78, 0.075, 'triangle', vol, 0);
    });
    this.engine.on('ufoDestroyed', ({ isDemo }) => {
      if (isDemo) return;
      this.music.setIntensity(0);
      this.playSample('explode', 0.62, 1.12);
      this.playTone(580, 75, 0.34, 'sawtooth', 0.18, 0);
    });
    this.engine.on('shipDestroyed', ({ isDemo }) => {
      if (isDemo) return;
      // Massive multi-stage arcade ship detonation!
      this.playSample('explode', 0.72, 0.68);
      this.playSample('death', 0.56, 0.82);
      this.playTone(175, 24, 0.92, 'sine', 0.42, 0);
      this.playTone(320, 42, 0.62, 'sawtooth', 0.22, 0.02);

      // Long decaying filtered blast roar + delayed secondary hull crackle
      if (this.ctx && this.noiseBuffer && this.ctx.state === 'running') {
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(1900, now);
        filt.frequency.exponentialRampToValueAtTime(140, now + 1.15);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.36, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        src.start(now);
        src.stop(now + 1.25);

        // Secondary hull rupture crackle
        setTimeout(() => {
          this.playSample('chain', 0.48, 0.84);
          this.playTone(130, 30, 0.45, 'triangle', 0.26, 0);
        }, 180);
      }
    });
    this.engine.on('shipRespawn', ({ isDemo }) => {
      if (isDemo) return;
      this.playTone(320, 960, 0.16, 'triangle', 0.13, 0);
      this.playTone(640, 1280, 0.14, 'square', 0.08, 0.06);
    });
    this.engine.on('hyperspace', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('warp', 0.38, 1.25);
      this.playTone(280, 1480, 0.18, 'triangle', 0.14, 0);
    });
    this.engine.on('extraLife', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('extra_life', 0.58, 1.0);
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.playTone(f, f, 0.10, 'square', 0.11, i * 0.065);
      });
    });
    this.engine.on('waveClear', ({ isDemo }) => {
      if (isDemo) return;
      this.playWaveFanfare();
      this.music.playStinger('clear', 'asteroids');
      const token = this.music.sessionToken;
      if (this._waveResumeTimer) clearTimeout(this._waveResumeTimer);
      this._waveResumeTimer = setTimeout(() => {
        this._waveResumeTimer = null;
        if (this.music.sessionToken === token && this.engine.state === AST_STATE.PLAYING) {
          this.music.setIntensity(0);
          this.music.play('asteroids', { restart: true });
        }
      }, 1150);
    });
    this.engine.on('gameOver', ({ isDemo }) => {
      if (isDemo) return;
      if (this._waveResumeTimer) { clearTimeout(this._waveResumeTimer); this._waveResumeTimer = null; }
      this.music.playStinger('gameover', 'asteroids');
      [392.0, 349.23, 311.13, 246.94].forEach((f, i) => {
        this.playTone(f, f * 0.92, 0.19, 'sawtooth', 0.13, i * 0.16);
      });
    });
    this.engine.on('pauseChanged', ({ paused }) => {
      this.music.setPaused(paused);
      this.playSample(paused ? 'pause_in' : 'pause_out', 0.42, 1.0);
    });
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

  dispose() {
    if (this._waveResumeTimer) { clearTimeout(this._waveResumeTimer); this._waveResumeTimer = null; }
    this.music.dispose();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
