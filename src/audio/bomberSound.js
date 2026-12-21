const BM_SFX_FILES = {
  bomb_place: 'assets/sfx/bomb_place.wav',
  bomb_explode: 'assets/sfx/bomb_explode.wav',
  bomb_chain: 'assets/sfx/bomb_chain.wav',
  powerup_pick: 'assets/sfx/powerup_pick.wav',
  skull_curse: 'assets/sfx/skull_curse.wav',
  round_win: 'assets/sfx/round_win.wav',
  death_hit: 'assets/sfx/death_hit.wav',
  pause_in: 'assets/sfx/pause_in.wav',
  pause_out: 'assets/sfx/pause_out.wav',
  menu_select: 'assets/sfx/menu_select.wav',
  jump: 'assets/sfx/jump.wav',
};

export class BombermanSoundManager {
  constructor(engine) {
    this.engine = engine;
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.loadingStarted = false;
    this.muted = false;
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
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.62, this.ctx.currentTime, 0.02);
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

  playUiClick() {
    this.unlock();
    this.playSample('menu_select', 0.35, 1.05);
  }

  playSuddenDeathAlarm() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.16;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.linearRampToValueAtTime(280, t + 0.12);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  }

  bindEngineEvents() {
    this.engine.on('bombPlaced', ({ isDemo }) => !isDemo && this.playSample('bomb_place', 0.55, 0.9));
    this.engine.on('bombKick', ({ isDemo }) => !isDemo && this.playSample('jump', 0.38, 1.25));
    this.engine.on('bombExploded', ({ isDemo, isChain }) => {
      if (isDemo) return;
      this.playSample(isChain ? 'bomb_chain' : 'bomb_explode', isChain ? 0.55 : 0.62, 0.92 + Math.random() * 0.16);
    });
    this.engine.on('powerupPicked', ({ isDemo }) => !isDemo && this.playSample('powerup_pick', 0.52, 1.06));
    this.engine.on('skullCurse', ({ isDemo }) => !isDemo && this.playSample('skull_curse', 0.55, 0.95));
    this.engine.on('playerDied', ({ isDemo }) => !isDemo && this.playSample('death_hit', 0.42, 1.0));
    this.engine.on('monsterKilled', ({ isDemo }) => !isDemo && this.playSample('bomb_chain', 0.32, 1.35));
    this.engine.on('roundOver', ({ isDemo }) => !isDemo && this.playSample('round_win', 0.55, 1.0));
    this.engine.on('stageClear', ({ isDemo }) => !isDemo && this.playSample('round_win', 0.6, 1.08));
    this.engine.on('suddenDeathStart', ({ isDemo }) => !isDemo && this.playSuddenDeathAlarm());
    this.engine.on('pauseChanged', ({ paused }) => this.playSample(paused ? 'pause_in' : 'pause_out', 0.42, 1.0));
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
