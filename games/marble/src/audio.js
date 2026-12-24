// MARBLE MADNESS — Crisp 1984 YM2151-Inspired FM-Synth Soundtrack, Rolling Hum & Arcade SFX

import {
  createMasterAudioChain,
  getSavedMusicMuted,
  getSavedMuted,
  setSavedMusicMuted,
  setSavedMuted,
} from '../../../shared/audio/cabinetAudio.js';

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// 6 Distinct Quirky 1984 Atari FM-Synth Inspired Course Melodies (16-step or 32-step patterns)
const COURSE_TRACKS = [
  {
    // 0: PRACTICE — Bright, upbeat syncopated marimba-FM groove
    bpm: 132,
    leadRatio: 2.0,
    leadIndex: 110,
    lead: [72, 0, 76, 79, 84, 0, 79, 76, 74, 0, 77, 81, 79, 0, 76, 0, 72, 0, 76, 79, 86, 0, 84, 79, 81, 79, 76, 74, 72, 0, 0, 0],
    bass: [48, 0, 48, 0, 55, 0, 48, 0, 50, 0, 50, 0, 55, 0, 53, 0, 48, 0, 48, 0, 55, 0, 52, 0, 53, 0, 55, 0, 48, 0, 55, 0],
  },
  {
    // 1: BEGINNER — Classic quirky bouncy bass & chromatic synth lead
    bpm: 142,
    leadRatio: 3.0,
    leadIndex: 150,
    lead: [69, 72, 76, 0, 75, 76, 81, 0, 79, 76, 72, 74, 76, 0, 0, 0, 69, 72, 76, 79, 83, 0, 81, 79, 76, 74, 72, 71, 69, 0, 76, 0],
    bass: [45, 0, 57, 45, 52, 0, 45, 52, 48, 0, 55, 48, 52, 0, 50, 48, 45, 0, 57, 45, 53, 0, 52, 0, 50, 0, 52, 0, 45, 0, 52, 0],
  },
  {
    // 2: INTERMEDIATE — Driving syncopated funk-synth with punchy leaps
    bpm: 148,
    leadRatio: 2.0,
    leadIndex: 185,
    lead: [67, 0, 70, 72, 74, 77, 79, 0, 77, 74, 72, 70, 67, 0, 74, 0, 72, 0, 75, 77, 79, 82, 84, 0, 82, 79, 77, 74, 79, 0, 0, 0],
    bass: [43, 43, 0, 50, 43, 0, 46, 48, 43, 43, 0, 50, 48, 46, 43, 0, 48, 48, 0, 55, 48, 0, 51, 53, 50, 0, 55, 50, 43, 0, 50, 0],
  },
  {
    // 3: AERIAL — Floating ethereal sky-bell arpeggios
    bpm: 136,
    leadRatio: 4.0,
    leadIndex: 95,
    lead: [76, 79, 83, 88, 83, 79, 76, 0, 74, 78, 81, 86, 81, 78, 74, 0, 72, 76, 79, 84, 83, 79, 76, 72, 74, 79, 83, 86, 88, 0, 0, 0],
    bass: [52, 0, 59, 0, 52, 0, 59, 0, 50, 0, 57, 0, 50, 0, 57, 0, 48, 0, 55, 0, 48, 0, 55, 0, 47, 0, 55, 0, 52, 0, 59, 0],
  },
  {
    // 4: SILLY — Playful off-kilter Escher ragtime-FM bounce
    bpm: 154,
    leadRatio: 2.5,
    leadIndex: 165,
    lead: [74, 77, 76, 79, 81, 0, 77, 74, 73, 76, 79, 82, 81, 0, 0, 0, 86, 84, 82, 81, 79, 77, 76, 74, 77, 76, 74, 73, 74, 0, 81, 0],
    bass: [50, 0, 57, 0, 53, 0, 57, 0, 49, 0, 55, 0, 57, 0, 52, 0, 50, 0, 57, 0, 55, 0, 53, 0, 52, 0, 49, 0, 50, 57, 50, 0],
  },
  {
    // 5: ULTIMATE — High-stakes minor-key dramatic arcade finale!
    bpm: 162,
    leadRatio: 3.0,
    leadIndex: 230,
    lead: [64, 67, 71, 76, 75, 71, 67, 71, 64, 67, 71, 79, 78, 76, 75, 0, 76, 79, 83, 88, 86, 83, 79, 76, 75, 78, 83, 86, 88, 0, 76, 0],
    bass: [40, 40, 52, 40, 47, 40, 52, 47, 40, 40, 52, 40, 48, 47, 45, 43, 40, 40, 52, 40, 45, 45, 57, 45, 47, 47, 59, 47, 40, 47, 52, 40],
  },
];

export class MarbleAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.muted = getSavedMuted();
    this.musicMuted = getSavedMusicMuted();

    // Continuous velocity-mapped rolling marble hum
    this.rollOsc = null;
    this.rollFilter = null;
    this.rollGain = null;

    // FM sequencer state
    this.bgmRunning = false;
    this.bgmTrackIdx = 0;
    this.bgmStep = 0;
    this.bgmTimer = null;
    this.bgmTempoMult = 1.0;

    this.lastPlayed = new Map();
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = createMasterAudioChain(this.ctx, 0.72);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0 : 0.85;
      this.sfxGain.connect(this.master);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.musicMuted ? 0 : 0.34;
      this.bgmGain.connect(this.master);

      this._initRollingSynth();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _initRollingSynth() {
    if (!this.ctx || this.rollOsc) return;
    // Smooth resonant filtered triangle+noise rolling marble rumble
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 85;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 190;
    filter.Q.value = 2.2;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start();

    this.rollOsc = osc;
    this.rollFilter = filter;
    this.rollGain = gain;
  }

  updateRollHum(speed, grounded, onIce, active) {
    if (!this.ctx || !this.rollGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (!active || !grounded || speed < 0.35 || this.muted) {
      this.rollGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }
    const norm = Math.min(1, speed / 11.5);
    const freq = (onIce ? 160 : 75) + norm * (onIce ? 260 : 175);
    const filterFreq = (onIce ? 620 : 180) + norm * (onIce ? 900 : 520);
    const vol = (onIce ? 0.055 : 0.095) * Math.pow(norm, 0.85);
    this.rollOsc.frequency.setTargetAtTime(freq, now, 0.03);
    this.rollFilter.frequency.setTargetAtTime(filterFreq, now, 0.03);
    this.rollGain.gain.setTargetAtTime(vol, now, 0.03);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    setSavedMuted(this.muted);
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
    if (this.muted && this.rollGain && this.ctx) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setMusicMuted(muted) {
    this.musicMuted = Boolean(muted);
    setSavedMusicMuted(this.musicMuted);
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(this.musicMuted ? 0 : 0.34, this.ctx.currentTime, 0.03);
    }
    return this.musicMuted;
  }

  toggleMusic() {
    this.unlock();
    return this.setMusicMuted(!this.musicMuted);
  }

  // =========================================================================
  // 2-OP FM SYNTH VOICE (Authentic 1984 Atari YM2151 arcade tone!)
  // =========================================================================
  _fmNote(freq, dur, { ratio = 2.0, modIndex = 120, vol = 0.18, dest = null, delay = 0, attack = 0.006 } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const out = dest || this.bgmGain;
    if (!out) return;
    const t = this.ctx.currentTime + delay;

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    carrier.type = 'sine';
    mod.type = 'sine';
    carrier.frequency.setValueAtTime(freq, t);
    mod.frequency.setValueAtTime(freq * ratio, t);

    modGain.gain.setValueAtTime(modIndex, t);
    modGain.gain.exponentialRampToValueAtTime(Math.max(4, modIndex * 0.14), t + dur);

    env.gain.setValueAtTime(0.0008, t);
    env.gain.linearRampToValueAtTime(vol, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(out);

    carrier.start(t);
    mod.start(t);
    carrier.stop(t + dur + 0.03);
    mod.stop(t + dur + 0.03);
  }

  _percHat(vol = 0.05, dur = 0.035) {
    if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmGain);
    src.start(now);
  }

  startMusic(trackIdx = 0) {
    this.bgmTrackIdx = Math.max(0, Math.min(COURSE_TRACKS.length - 1, trackIdx));
    this.bgmStep = 0;
    this.bgmTempoMult = 1.0;
    this.bgmRunning = true;
    this._scheduleBgmLoop();
  }

  setMusicUrgency(isLowTime) {
    this.bgmTempoMult = isLowTime ? 1.18 : 1.0;
  }

  stopMusic() {
    this.bgmRunning = false;
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _scheduleBgmLoop() {
    if (this.bgmTimer) clearTimeout(this.bgmTimer);
    if (!this.bgmRunning) return;

    const tr = COURSE_TRACKS[this.bgmTrackIdx] || COURSE_TRACKS[0];
    const stepMs = (60000 / (tr.bpm * this.bgmTempoMult)) / 2; // 8th-note steps

    if (this.ctx && this.ctx.state === 'running' && !this.musicMuted) {
      const idx = this.bgmStep % tr.lead.length;
      const leadMidi = tr.lead[idx];
      const bassMidi = tr.bass[idx % tr.bass.length];
      const noteDur = (stepMs / 1000) * 0.92;

      if (leadMidi > 0) {
        this._fmNote(midiToHz(leadMidi), noteDur * 1.15, {
          ratio: tr.leadRatio,
          modIndex: tr.leadIndex,
          vol: 0.22,
          dest: this.bgmGain,
        });
      }
      if (bassMidi > 0) {
        this._fmNote(midiToHz(bassMidi), noteDur * 0.85, {
          ratio: 1.0,
          modIndex: 95,
          vol: 0.28,
          dest: this.bgmGain,
        });
      }
      // Crisp arcade percussion pulse
      if (idx % 4 === 2) {
        this._percHat(0.06, 0.045);
      } else if (idx % 2 === 1) {
        this._percHat(0.025, 0.022);
      }
    }

    this.bgmStep++;
    this.bgmTimer = setTimeout(() => this._scheduleBgmLoop(), stepMs);
  }

  // =========================================================================
  // CRISP PROCEDURAL ARCADE SFX
  // =========================================================================
  _throttle(key, ms) {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) || 0;
    if (now - prev < ms) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  _tone(f0, f1, dur, type = 'triangle', vol = 0.16, delay = 0) {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.008, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, filterFreq, filterType = 'bandpass', vol = 0.22, delay = 0) {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
  }

  playClack(speed = 5) {
    if (!this._throttle('clack', 45)) return;
    const v = Math.min(0.32, 0.10 + speed * 0.024);
    this._fmNote(1280 + Math.random() * 220, 0.055, { ratio: 2.76, modIndex: 600, vol: v, dest: this.sfxGain, attack: 0.002 });
    this._tone(2100, 900, 0.035, 'triangle', v * 0.55);
  }

  playWallHit(speed = 4) {
    if (!this._throttle('wall', 55)) return;
    const v = Math.min(0.24, 0.07 + speed * 0.018);
    this._tone(260, 110, 0.06, 'triangle', v);
    this._fmNote(680, 0.04, { ratio: 1.9, modIndex: 280, vol: v * 0.65, dest: this.sfxGain, attack: 0.002 });
  }

  playLand(speed = 5) {
    if (!this._throttle('land', 75)) return;
    const v = Math.min(0.22, 0.06 + speed * 0.015);
    this._tone(180, 72, 0.08, 'sine', v);
  }

  playBumper() {
    if (!this._throttle('bumper', 60)) return;
    this._fmNote(880, 0.12, { ratio: 2.5, modIndex: 320, vol: 0.24, dest: this.sfxGain });
    this._tone(520, 1180, 0.09, 'square', 0.12);
  }

  playCatapult() {
    if (!this._throttle('catapult', 200)) return;
    // Classic twangy spring launch!
    this._tone(180, 960, 0.26, 'sawtooth', 0.18);
    this._fmNote(320, 0.28, { ratio: 3.5, modIndex: 420, vol: 0.2, dest: this.sfxGain });
  }

  playDizzy() {
    if (!this._throttle('dizzy', 250)) return;
    for (let i = 0; i < 4; i++) {
      this._tone(680 + (i % 2 ? 220 : -140), 540, 0.09, 'sine', 0.15, i * 0.085);
    }
  }

  playShatter() {
    // Crisp shattering glass/ceramic cascade!
    this._noise(0.32, 3400, 'highpass', 0.34, 0);
    for (let i = 0; i < 6; i++) {
      this._fmNote(1600 + Math.random() * 2400, 0.11, {
        ratio: 2.9,
        modIndex: 550,
        vol: 0.14,
        dest: this.sfxGain,
        delay: i * 0.025,
        attack: 0.002,
      });
    }
  }

  playAcid() {
    // Sizzling dissolving acid hiss!
    this._noise(0.55, 2200, 'bandpass', 0.32, 0);
    this._tone(420, 120, 0.45, 'sawtooth', 0.12);
  }

  playFall() {
    // Iconic Marble Madness descending fall whistle!
    this._tone(1080, 165, 0.62, 'sine', 0.22);
    this._tone(540, 95, 0.62, 'triangle', 0.11);
  }

  playMuncher() {
    // Double arcade chomp!
    this._tone(240, 80, 0.11, 'sawtooth', 0.24, 0);
    this._noise(0.10, 900, 'bandpass', 0.22, 0.02);
    this._tone(210, 70, 0.12, 'sawtooth', 0.22, 0.11);
  }

  playSlinky() {
    this._tone(460, 140, 0.22, 'sawtooth', 0.2);
    this._tone(140, 380, 0.18, 'triangle', 0.16, 0.12);
  }

  playVacuum() {
    this._noise(0.42, 720, 'bandpass', 0.28, 0);
    this._tone(640, 180, 0.36, 'sine', 0.16);
  }

  playRespawn() {
    if (!this._throttle('respawn', 180)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._fmNote(f, 0.11, { ratio: 2.0, modIndex: 110, vol: 0.14, dest: this.sfxGain, delay: i * 0.045 });
    });
  }

  playCheckpoint() {
    if (!this._throttle('cp', 350)) return;
    this._fmNote(659.25, 0.09, { ratio: 2.0, modIndex: 90, vol: 0.13, dest: this.sfxGain, delay: 0 });
    this._fmNote(987.77, 0.16, { ratio: 2.0, modIndex: 90, vol: 0.15, dest: this.sfxGain, delay: 0.07 });
  }

  playLowTimeTick() {
    if (!this._throttle('lowtime', 450)) return;
    this._tone(1180, 1180, 0.065, 'square', 0.14);
  }

  playCountdown(isGo = false) {
    if (isGo) {
      this._fmNote(1046.5, 0.28, { ratio: 2.0, modIndex: 180, vol: 0.24, dest: this.sfxGain });
      this._fmNote(1318.5, 0.28, { ratio: 2.0, modIndex: 140, vol: 0.18, dest: this.sfxGain, delay: 0.04 });
    } else {
      this._fmNote(523.25, 0.14, { ratio: 2.0, modIndex: 120, vol: 0.18, dest: this.sfxGain });
    }
  }

  playGoalFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51];
    const times = [0, 0.09, 0.18, 0.28, 0.42, 0.52, 0.64];
    const durs = [0.11, 0.11, 0.11, 0.16, 0.11, 0.12, 0.48];
    notes.forEach((f, i) => {
      this._fmNote(f, durs[i], { ratio: 2.0, modIndex: 160, vol: 0.24, dest: this.sfxGain, delay: times[i] });
    });
  }

  playTallyTick() {
    if (!this._throttle('tally', 35)) return;
    this._tone(920, 1240, 0.03, 'square', 0.1);
  }

  playGameOver() {
    const notes = [440, 415.3, 392, 349.23, 311.13, 261.63];
    notes.forEach((f, i) => {
      this._fmNote(f, i === 5 ? 0.55 : 0.14, { ratio: 2.5, modIndex: 190, vol: 0.22, dest: this.sfxGain, delay: i * 0.13 });
    });
  }

  playUiClick() {
    if (this.muted) return;
    this.unlock();
    this._tone(580, 880, 0.04, 'triangle', 0.11);
  }
}
