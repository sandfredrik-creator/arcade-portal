// Retro Arcade WebAudio Sound Engine
// Plays real downloaded CC0 WAV arcade sound effects from assets/sfx/
// Fully compatible with iPad/iPhone iOS Safari, Android Chrome, and Desktop browsers.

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
    this.buffers = new Map();
    this.rawArrayBuffers = new Map();
    this.muted = false;
    this.volume = 0.65;
    this.loaded = false;
    this.loadingPromise = null;
    this.lastPlayed = new Map();

    try {
      const saved = localStorage.getItem('iso_arkanoid_muted');
      if (saved === '1') this.muted = true;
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

  // Must be called from a user gesture (pointerdown / keydown) for iOS Safari / Chrome autoplay policy
  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Play a tiny silent buffer on iOS Safari to guarantee audio hardware wake-up
    try {
      const silent = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = silent;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }

    // Decode any already-fetched raw WAV buffers into AudioBuffers
    for (const [key, ab] of this.rawArrayBuffers.entries()) {
      if (!this.buffers.has(key)) {
        this._decodeKey(key, ab);
      }
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    try {
      localStorage.setItem('iso_arkanoid_muted', this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  play(name, { gain = 1.0, rate = 1.0, minIntervalMs = 28 } = {}) {
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Prevent audio clipping when multiple balls hit simultaneously
    const nowMs = performance.now();
    const prev = this.lastPlayed.get(name) || 0;
    if (nowMs - prev < minIntervalMs) return;
    this.lastPlayed.set(name, nowMs);

    const buf = this.buffers.get(name);
    if (!buf) return;

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.5, Math.min(2.0, rate));

      const g = this.ctx.createGain();
      g.gain.value = Math.max(0, Math.min(1.2, this.volume * gain));

      src.connect(g);
      g.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // ignore playback edge case
    }
  }
}
