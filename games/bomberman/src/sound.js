import { BM_STATE } from './constants.js';
import { createMasterAudioChain, getSavedMuted, setSavedMuted } from '../../../shared/audio/cabinetAudio.js';
import { RetroMusicEngine } from '../../../shared/audio/retroMusic.js';

const BM_SFX_FILES = {
  bomb_place: '../../shared/assets/sfx/bomb_place.wav',
  bomb_explode: '../../shared/assets/sfx/bomb_explode.wav',
  bomb_chain: '../../shared/assets/sfx/bomb_chain.wav',
  powerup_pick: '../../shared/assets/sfx/powerup_pick.wav',
  skull_curse: '../../shared/assets/sfx/skull_curse.wav',
  round_win: '../../shared/assets/sfx/round_win.wav',
  death_hit: '../../shared/assets/sfx/death_hit.wav',
  pause_in: '../../shared/assets/sfx/pause_in.wav',
  pause_out: '../../shared/assets/sfx/pause_out.wav',
  menu_select: '../../shared/assets/sfx/menu_select.wav',
  jump: '../../shared/assets/sfx/jump.wav',
};

export class BombermanSoundManager {
  constructor(engine) {
    this.engine = engine;
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this.buffers = new Map();
    this.loadingStarted = false;
    this.muted = getSavedMuted();
    this.music = new RetroMusicEngine();
    this._duckResumeTimer = null;
    this.bindEngineEvents();
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = createMasterAudioChain(this.ctx, this.muted ? 0 : 0.70);
      this.buildNoiseBuffer();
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

  buildNoiseBuffer() {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.55);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.34));
    }
    this.noiseBuffer = buf;
  }

  async preloadSamples() {
    if (!this.ctx) return;
    await Promise.all(
      Object.entries(BM_SFX_FILES).map(async ([key, url]) => {
        try {
          const resp = await fetch(url);
          if (!resp.ok) return;
          const arr = await resp.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(arr);
          this.buffers.set(key, buf);
        } catch {
          // ignore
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
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // Deep sub-bass punch + filtered crackle noise layered under bomb WAV explosions!
  playExplosionPunch(isChain) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Sub-bass impact drop
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isChain ? 135 : 118, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    subG.gain.setValueAtTime(isChain ? 0.34 : 0.42, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.34);

    // 2. Band-passed arcade blast crackle
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(isChain ? 1650 : 1250, now);
      filt.frequency.exponentialRampToValueAtTime(220, now + 0.36);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(isChain ? 0.22 : 0.26, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      nSrc.connect(filt);
      filt.connect(ng);
      ng.connect(this.masterGain);
      nSrc.start(now);
    }
  }

  playRoundStartJingle() {
    [392.0, 493.88, 587.33, 783.99].forEach((f, i) => {
      this.playTone(f, f, i === 3 ? 0.22 : 0.09, 'square', 0.12, 0.04 + i * 0.08);
    });
  }

  playVictoryFanfare() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this.playTone(f, f, i === 4 ? 0.30 : 0.10, 'square', 0.12, i * 0.085);
    });
  }

  playGameOverCue() {
    [392.0, 349.23, 311.13, 261.63].forEach((f, i) => {
      this.playTone(f, f * 0.94, 0.18, 'sawtooth', 0.13, i * 0.16);
    });
  }

  playUiClick() {
    this.unlock();
    if (!this.playSample('menu_select', 0.34, 1.06)) {
      this.playTone(540, 820, 0.04, 'square', 0.12, 0);
    }
  }

  playSuddenDeathAlarm() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    for (let i = 0; i < 3; i++) {
      this.playTone(540, 270, 0.13, 'sawtooth', 0.18, i * 0.16);
    }
  }

  // Dual-formant retro cartoon vocal scream ("WAAAHHH!") on Bomberman knockout
  playBomberScream(isHuman = true, pitchSeed = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const base = isHuman ? 540 : (510 + (Math.abs(pitchSeed) % 3) * 55);

    // Glottal source: two slightly detuned sawtooth oscillators
    const srcMix = ctx.createGain();
    srcMix.gain.value = 0.55;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.detune.setValueAtTime(-8, now);
    osc2.detune.setValueAtTime(8, now);

    // Startled gasp -> frantic high wail -> dramatic tumbling drop
    for (const osc of [osc1, osc2]) {
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.44, now + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.24);
      osc.frequency.exponentialRampToValueAtTime(base * 0.42, now + 0.66);
      osc.connect(srcMix);
    }

    // Panicked throat vibrato LFO (19 Hz, +-30 Hz)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(19, now);
    lfoGain.gain.setValueAtTime(30, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    // Dual parallel bandpass vocal formants ("AAAH!")
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(840, now);
    f1.frequency.exponentialRampToValueAtTime(620, now + 0.66);
    f1.Q.value = 4.2;
    const f1Gain = ctx.createGain();
    f1Gain.gain.value = 0.95;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1620, now);
    f2.frequency.exponentialRampToValueAtTime(1120, now + 0.66);
    f2.Q.value = 4.8;
    const f2Gain = ctx.createGain();
    f2Gain.gain.value = 0.78;

    // Master vocal envelope routed straight into cabinet masterGain
    const env = ctx.createGain();
    const peak = isHuman ? 0.56 : 0.38;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.018);
    env.gain.setValueAtTime(peak * 0.9, now + 0.24);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.70);

    srcMix.connect(f1);
    f1.connect(f1Gain);
    f1Gain.connect(env);

    srcMix.connect(f2);
    f2.connect(f2Gain);
    f2Gain.connect(env);

    // Subtle breathy vocal aspiration layer from cached noise buffer
    if (this.noiseBuffer) {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;
      const breathFilt = ctx.createBiquadFilter();
      breathFilt.type = 'bandpass';
      breathFilt.frequency.setValueAtTime(2100, now);
      breathFilt.Q.value = 2.0;
      const breathGain = ctx.createGain();
      breathGain.gain.value = 0.075;
      noiseSrc.connect(breathFilt);
      breathFilt.connect(breathGain);
      breathGain.connect(env);
      const nDur = Math.min(0.72, this.noiseBuffer.duration);
      noiseSrc.start(now, 0, nDur);
    }

    env.connect(this.masterGain);
    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    const stopAt = now + 0.74;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    lfo.stop(stopAt);
  }

  bindEngineEvents() {
    this.engine.on('gameStart', () => {
      if (this._duckResumeTimer) { clearTimeout(this._duckResumeTimer); this._duckResumeTimer = null; }
      this.music.setIntensity(0);
      this.music.play('bomberman', { restart: true });
      this.playRoundStartJingle();
    });
    this.engine.on('boardReset', ({ isDemo }) => {
      if (this._duckResumeTimer) { clearTimeout(this._duckResumeTimer); this._duckResumeTimer = null; }
      if (isDemo || this.engine.state === BM_STATE.ATTRACT) return;
      this.music.setIntensity(0);
      this.music.play('bomberman', { restart: true });
    });
    this.engine.on('bombPlaced', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('bomb_place', 0.56, 0.92);
      this.playTone(185, 95, 0.07, 'triangle', 0.18, 0);
    });
    this.engine.on('bombKick', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('jump', 0.38, 1.25);
      this.playTone(220, 480, 0.09, 'triangle', 0.12, 0);
    });
    this.engine.on('bombExploded', ({ isDemo, isChain }) => {
      if (isDemo) return;
      this.playSample(isChain ? 'bomb_chain' : 'bomb_explode', isChain ? 0.56 : 0.64, 0.92 + Math.random() * 0.16);
      this.playExplosionPunch(isChain);
    });
    this.engine.on('hardBlockDrop', ({ isDemo }) => {
      if (isDemo) return;
      this.playTone(115, 42, 0.11, 'triangle', 0.22, 0);
    });
    this.engine.on('powerupPicked', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('powerup_pick', 0.52, 1.06);
      this.playTone(587.33, 880, 0.08, 'square', 0.09, 0);
      this.playTone(880, 1174.66, 0.11, 'square', 0.09, 0.06);
    });
    this.engine.on('skullCurse', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('skull_curse', 0.56, 0.95);
      this.playTone(340, 140, 0.22, 'sawtooth', 0.11, 0);
    });
    this.engine.on('playerDied', ({ player, isDemo }) => {
      if (isDemo) return;
      const isHuman = Boolean(player?.isHuman);
      const idStr = String(player?.id || '');
      let seed = 0;
      for (let i = 0; i < idStr.length; i++) seed += idStr.charCodeAt(i);

      this.playSample('death_hit', isHuman ? 0.62 : 0.44, 0.96);
      // Deep impact sub-thud cutting cleanly above bomb blasts
      this.playTone(150, 40, isHuman ? 0.34 : 0.24, 'triangle', isHuman ? 0.40 : 0.26, 0);
      // Unmistakable dual-formant cartoon vocal scream!
      this.playBomberScream(isHuman, seed);
      // Lighter classic descending spiral tucked softly underneath so the scream leads
      const spiral = [880, 740, 622, 523, 392, 220, 110];
      spiral.forEach((freq, i) => {
        const delay = 0.06 + i * 0.088;
        const dur = i === spiral.length - 1 ? 0.24 : 0.085;
        const vol = isHuman ? 0.095 : 0.06;
        this.playTone(freq, freq * 0.86, dur, 'square', vol, delay);
      });
      if (isHuman) {
        this.music.setPaused(true);
        if (this._duckResumeTimer) clearTimeout(this._duckResumeTimer);
        this._duckResumeTimer = setTimeout(() => {
          this._duckResumeTimer = null;
          if (this.engine.state === BM_STATE.PLAYING) {
            this.music.setPaused(false);
          }
        }, 1100);
      }
    });
    this.engine.on('monsterKilled', ({ isDemo }) => {
      if (isDemo) return;
      this.playSample('bomb_chain', 0.34, 1.38);
      this.playTone(420, 840, 0.10, 'triangle', 0.12, 0);
    });
    this.engine.on('roundOver', ({ isDemo }) => {
      if (isDemo) return;
      this.music.playStinger('clear', 'bomberman');
      this.playSample('round_win', 0.55, 1.0);
      this.playVictoryFanfare();
    });
    this.engine.on('stageClear', ({ isDemo }) => {
      if (isDemo) return;
      this.music.playStinger('clear', 'bomberman');
      this.playSample('round_win', 0.6, 1.08);
      this.playVictoryFanfare();
    });
    this.engine.on('matchOver', ({ isDemo }) => {
      if (isDemo) return;
      this.music.playStinger('clear', 'bomberman');
      this.playVictoryFanfare();
    });
    this.engine.on('gameOver', ({ isDemo }) => {
      if (isDemo) return;
      this.music.playStinger('gameover', 'bomberman');
      this.playGameOverCue();
    });
    this.engine.on('suddenDeathStart', ({ isDemo }) => {
      if (isDemo) return;
      this.music.setIntensity(1);
      this.playSuddenDeathAlarm();
    });
    this.engine.on('pauseChanged', ({ paused }) => {
      this.music.setPaused(paused);
      this.playSample(paused ? 'pause_in' : 'pause_out', 0.42, 1.0);
    });
    this.engine.on('continuePromptStart', () => {
      if (this._duckResumeTimer) { clearTimeout(this._duckResumeTimer); this._duckResumeTimer = null; }
      this.music.setPaused(true);
      this.playContinueTick(9);
    });
    this.engine.on('continueTick', ({ digit }) => {
      this.playContinueTick(digit);
    });
    this.engine.on('continueWatch', () => {
      this.music.setPaused(false);
      this.playUiClick();
    });
    this.engine.on('gameStart', () => {
      if (this._duckResumeTimer) { clearTimeout(this._duckResumeTimer); this._duckResumeTimer = null; }
      this.music.setPaused(false);
    });
  }

  playContinueTick(digit) {
    if (digit <= 0) {
      this.playTone(260, 180, 0.22, 'triangle', 0.20, 0);
      return;
    }
    const freq = digit === 1 ? 920 : digit === 2 ? 780 : digit === 3 ? 660 : 520;
    this.playTone(freq, freq * 0.96, 0.085, 'square', digit <= 3 ? 0.16 : 0.11, 0);
  }

  dispose() {
    if (this._duckResumeTimer) { clearTimeout(this._duckResumeTimer); this._duckResumeTimer = null; }
    this.music.dispose();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
