// BOWLING PRO 3D — CC0 Sound Effects Library + Velocity-Mapped Lane Audio

import {
  createMasterAudioChain,
  getSavedMusicMuted,
  getSavedMuted,
  setSavedMusicMuted,
  setSavedMuted,
} from '../../../shared/audio/cabinetAudio.js';

const SFX_FILES = {
  bowlRoll: 'bowl_roll.ogg',
  bowlStrike: ['bowling_strike_0.wav', 'bowling_strike_1.wav', 'bowling_strike_2.wav'],
  rollRumble: 'roll_rumble.wav',
  laneSlide: 'lane_slide.wav',
  ballDrop: 'ball_drop.wav',
  gutterThud: 'gutter_thud.wav',
  pinsetterLatch: 'pinsetter_latch.wav',
  pinsetterSweep: 'pinsetter_sweep.wav',
  applauseBig: 'applause_big.wav',
  fireworks: 'fireworks.wav',
  confetti: 'confetti.wav',
  strikeFanfare: 'strike_fanfare.wav',
  spareSparkle: 'spare_sparkle.wav',
  failDeflate: 'fail_deflate.wav',
  failWobble: 'fail_wobble.wav',
};

const LOUNGE_GROOVE = [
  // Upbeat jazzy bowling lounge bass & electric piano chord progression
  { bass: 45, chord: [57, 60, 64, 67] },
  { bass: 0, chord: null },
  { bass: 45, chord: [57, 60, 64, 67] },
  { bass: 48, chord: null },
  { bass: 50, chord: [57, 62, 65, 69] },
  { bass: 0, chord: null },
  { bass: 50, chord: [57, 62, 65, 69] },
  { bass: 43, chord: null },
  { bass: 43, chord: [55, 59, 62, 65] },
  { bass: 0, chord: null },
  { bass: 43, chord: [55, 59, 62, 65] },
  { bass: 47, chord: null },
  { bass: 48, chord: [55, 60, 64, 67] },
  { bass: 0, chord: null },
  { bass: 52, chord: [56, 59, 64, 68] },
  { bass: 40, chord: null },
];

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export class BowlingAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.bgmGain = null;

    this.muted = getSavedMuted();
    this.musicMuted = getSavedMusicMuted();

    this.buffers = new Map();
    this.loadStarted = false;

    this.rollSource = null;
    this.rollFilter = null;
    this.rollGain = null;
    this.realRollSource = null;
    this.realRollGain = null;
    this.isRollActive = false;
    this.lastDeckCrashTime = 0;
    this.lastPinHitTime = 0;

    this.bgmRunning = false;
    this.bgmStep = 0;
    this.bgmTimer = null;
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = createMasterAudioChain(this.ctx, 0.78);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0 : 0.92;
      this.sfxGain.connect(this.master);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.musicMuted ? 0 : 0.22;
      this.bgmGain.connect(this.master);

      this._initRollLoop();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.loadStarted) {
      this.loadStarted = true;
      this._preloadAll();
    }
  }

  async _preloadAll() {
    const base = new URL('../assets/sfx/', import.meta.url).toString();
    const list = [];
    for (const val of Object.values(SFX_FILES)) {
      if (Array.isArray(val)) list.push(...val);
      else list.push(val);
    }
    await Promise.all(
      list.map(async (file) => {
        try {
          const resp = await fetch(base + file);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(arr);
          this.buffers.set(file, buf);
        } catch {
          // Graceful fallback if single asset unavailable
        }
      })
    );
  }

  _initRollLoop() {
    // Low-pass filtered sub-bass noise + wood resonance for realistic rolling lane hum
    const len = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      data[i] = last * 3.0;
    }

    this.rollSource = this.ctx.createBufferSource();
    this.rollSource.buffer = noiseBuf;
    this.rollSource.loop = true;

    this.rollFilter = this.ctx.createBiquadFilter();
    this.rollFilter.type = 'lowpass';
    this.rollFilter.frequency.value = 110;
    this.rollFilter.Q.value = 2.4;

    this.rollGain = this.ctx.createGain();
    this.rollGain.gain.value = 0;

    this.rollSource.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.sfxGain);
    this.rollSource.start();
  }

  _startRealRollTrack() {
    if (this.realRollSource || !this.ctx || !this.buffers.has(SFX_FILES.bowlRoll)) return;
    const buf = this.buffers.get(SFX_FILES.bowlRoll);
    this.realRollSource = this.ctx.createBufferSource();
    this.realRollSource.buffer = buf;
    this.realRollSource.loop = true;
    this.realRollGain = this.ctx.createGain();
    this.realRollGain.gain.value = 0;
    this.realRollSource.connect(this.realRollGain);
    this.realRollGain.connect(this.sfxGain);
    this.realRollSource.start();
  }

  updateRollHum(active, speed = 0, inGutter = false) {
    if (!this.ctx || !this.rollGain || this.muted || this.ctx.state !== 'running') {
      if (this.rollGain && this.ctx) {
        this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
      if (this.realRollGain && this.ctx) {
        this.realRollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
      return;
    }

    if (!this.realRollSource && this.buffers.has(SFX_FILES.bowlRoll)) {
      this._startRealRollTrack();
    }

    const now = this.ctx.currentTime;
    if (!active || speed < 0.8) {
      this.rollGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.realRollGain) this.realRollGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const norm = Math.min(1, speed / 14.5);
    if (this.realRollGain && this.realRollSource) {
      // Blend real recorded alley rolling audio + subtle sub-bass heavy resonance
      this.realRollSource.playbackRate.setTargetAtTime(0.84 + norm * 0.34, now, 0.06);
      this.realRollGain.gain.setTargetAtTime((inGutter ? 0.28 : 0.68) * norm, now, 0.04);
      this.rollFilter.frequency.setTargetAtTime(95 + norm * 110, now, 0.05);
      this.rollGain.gain.setTargetAtTime((inGutter ? 0.14 : 0.22) * norm, now, 0.04);
    } else {
      this.rollFilter.frequency.setTargetAtTime(inGutter ? 90 + norm * 140 : 120 + norm * 240, now, 0.05);
      this.rollGain.gain.setTargetAtTime((inGutter ? 0.16 : 0.26) * norm, now, 0.04);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    setSavedMuted(this.muted);
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 0.92, this.ctx.currentTime, 0.02);
    }
  }

  setMusicMuted(muted) {
    this.musicMuted = Boolean(muted);
    setSavedMusicMuted(this.musicMuted);
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.22, this.ctx.currentTime, 0.04);
    }
  }

  playBuffer(file, { gain = 0.65, rate = 1.0, pan = 0, delay = 0, offset = 0, duration = null } = {}) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const buf = this.buffers.get(file);
    if (!buf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.5, Math.min(2.0, rate));

    const g = this.ctx.createGain();
    g.gain.value = gain;

    const startTime = this.ctx.currentTime + delay;
    if (duration !== null) {
      g.gain.setValueAtTime(gain, startTime);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    }
    if (this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      src.connect(g);
      g.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      src.connect(g);
      g.connect(this.sfxGain);
    }
    if (duration !== null) {
      src.start(startTime, offset, duration);
    } else {
      src.start(startTime, offset);
    }
  }

  playBallDrop(intensity = 0.7, x = 0) {
    this.playBuffer(SFX_FILES.ballDrop, {
      gain: 0.42 + intensity * 0.35,
      rate: 0.88 + Math.random() * 0.14,
      pan: x * 0.7,
    });
    this.playBuffer(SFX_FILES.rollRumble, {
      gain: 0.25 + intensity * 0.15,
      rate: 0.95,
      pan: x * 0.5,
    });
  }

  playGutterEnter(sideSign = 1) {
    this.playBuffer(SFX_FILES.gutterThud, {
      gain: 0.68,
      rate: 0.94 + Math.random() * 0.1,
      pan: sideSign * 0.72,
    });
  }

  playDeckStrikeCrash(intensity = 0.85, x = 0) {
    this.lastDeckCrashTime = performance.now();
    const pan = Math.max(-0.6, Math.min(0.6, x * 1.0));
    const idx = intensity > 0.72 ? (Math.random() > 0.45 ? 2 : 1) : intensity > 0.45 ? 1 : 0;
    this.playBuffer(SFX_FILES.bowlStrike[idx], {
      gain: 0.55 + Math.min(1, intensity) * 0.4,
      rate: 0.95 + Math.random() * 0.1,
      pan,
    });
  }

  playPinHit(intensity = 0.7, x = 0, isFloorDrop = false) {
    // Do not layer synthetic/stick floor drops on top of real recorded pin strike scatter
    if (isFloorDrop) return;
    const now = performance.now();
    if (now - this.lastDeckCrashTime < 380 || now - this.lastPinHitTime < 140) return;
    this.lastPinHitTime = now;

    const pan = Math.max(-0.65, Math.min(0.65, x * 1.0));
    this.playBuffer(SFX_FILES.bowlStrike[0], {
      gain: 0.18 + Math.min(1, intensity) * 0.22,
      rate: 0.96 + Math.random() * 0.14,
      pan,
      offset: 0.02,
      duration: 0.26,
    });
  }

  playPinsetterSweep() {
    this.playBuffer(SFX_FILES.pinsetterLatch, { gain: 0.36, rate: 0.98 });
    this.playBuffer(SFX_FILES.pinsetterSweep, { gain: 0.32, rate: 1.0, delay: 0.16 });
  }

  playOutcomeReaction(eventType) {
    if (eventType === 'strike' || eventType === 'double' || eventType === 'turkey' || eventType === 'four_bagger') {
      this.playBuffer(SFX_FILES.strikeFanfare, { gain: 0.72, rate: 1.0 });
      this.playBuffer(SFX_FILES.applauseBig, { gain: 0.58, rate: 1.0, delay: 0.15 });
      if (eventType !== 'strike') {
        this.playBuffer(SFX_FILES.fireworks, { gain: 0.52, rate: 1.0, delay: 0.2 });
        this.playBuffer(SFX_FILES.confetti, { gain: 0.45, rate: 1.05, delay: 0.05 });
      }
    } else if (eventType === 'spare' || eventType === 'split_convert') {
      this.playBuffer(SFX_FILES.spareSparkle, { gain: 0.62, rate: 1.0 });
      this.playBuffer(SFX_FILES.confetti, { gain: 0.38, rate: 1.02, delay: 0.1 });
      if (eventType === 'split_convert') {
        this.playBuffer(SFX_FILES.applauseBig, { gain: 0.5, rate: 1.0, delay: 0.18 });
      }
    } else if (eventType === 'gutter' || eventType === 'miss') {
      this.playBuffer(SFX_FILES.failDeflate, { gain: 0.65, rate: 0.98, delay: 0.1 });
    } else if (eventType === 'weak_hit' || eventType === 'split_710') {
      this.playBuffer(SFX_FILES.failWobble, { gain: 0.52, rate: 1.0, delay: 0.12 });
    }
  }

  startBgm() {
    if (this.bgmRunning) return;
    this.bgmRunning = true;
    const stepMs = 240;
    const tick = () => {
      if (!this.bgmRunning) return;
      if (this.ctx && this.ctx.state === 'running' && !this.musicMuted) {
        const s = LOUNGE_GROOVE[this.bgmStep % LOUNGE_GROOVE.length];
        const now = this.ctx.currentTime;
        if (s.bass > 0) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(midiToHz(s.bass), now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.24, now + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
          osc.connect(g);
          g.connect(this.bgmGain);
          osc.start(now);
          osc.stop(now + 0.34);
        }
        if (s.chord) {
          for (const note of s.chord) {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(midiToHz(note), now);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.065, now + 0.03);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
            osc.connect(g);
            g.connect(this.bgmGain);
            osc.start(now);
            osc.stop(now + 0.45);
          }
        }
        this.bgmStep++;
      }
      this.bgmTimer = setTimeout(tick, stepMs);
    };
    tick();
  }

  stopBgm() {
    this.bgmRunning = false;
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
