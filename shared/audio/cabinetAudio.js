// Shared Arcade Cabinet preferences & classic coin-op UI audio cues

export const CABINET_PREFS = {
  MUTED_KEY: 'iso_arcade_muted_v1',
  MUSIC_KEY: 'iso_arcade_music_v1',
  CRT_KEY: 'iso_arcade_crt_v1',
};

export function getSavedMusicMuted() {
  try {
    return localStorage.getItem(CABINET_PREFS.MUSIC_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSavedMusicMuted(muted) {
  try {
    localStorage.setItem(CABINET_PREFS.MUSIC_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function getSavedMuted() {
  try {
    return localStorage.getItem(CABINET_PREFS.MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSavedMuted(muted) {
  try {
    localStorage.setItem(CABINET_PREFS.MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function getSavedCrt() {
  try {
    const v = localStorage.getItem(CABINET_PREFS.CRT_KEY);
    return v === null ? true : v === '1'; // Authentic subtle CRT scanlines ON by default!
  } catch {
    return true;
  }
}

export function setSavedCrt(enabled) {
  try {
    localStorage.setItem(CABINET_PREFS.CRT_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export function applyCabinetCrtClass(enabled) {
  document.body.classList.toggle('crt-on', Boolean(enabled));
}

export function createMasterAudioChain(ctx, initialGain = 0.68) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 18;
  comp.ratio.value = 6;
  comp.attack.value = 0.004;
  comp.release.value = 0.14;

  // Subtle arcade cabinet speaker warmth (gentle high-frequency tame + punchy low-mid)
  const warmth = ctx.createBiquadFilter();
  warmth.type = 'lowpass';
  warmth.frequency.value = 11500;
  warmth.Q.value = 0.6;

  const master = ctx.createGain();
  master.gain.value = initialGain;

  master.connect(warmth);
  warmth.connect(comp);
  comp.connect(ctx.destination);
  return master;
}

export class CabinetMenuAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = getSavedMuted();
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = createMasterAudioChain(this.ctx, this.muted ? 0 : 0.52);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    setSavedMuted(this.muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.52, this.ctx.currentTime, 0.02);
    }
  }

  // Crisp retro arcade cursor tick
  playMove() {
    this.muted = getSavedMuted();
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.038);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  // Classic two-tone arcade COIN INSERT chime (B5 -> E6)
  playCoin() {
    this.muted = getSavedMuted();
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [
      [987.77, 0.0, 0.085],  // B5
      [1318.51, 0.085, 0.28], // E6
    ];
    for (const [freq, off, dur] of notes) {
      const osc = this.ctx.createOscillator();
      const harm = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      harm.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + off);
      harm.frequency.setValueAtTime(freq * 2, now + off);

      g.gain.setValueAtTime(0.001, now + off);
      g.gain.linearRampToValueAtTime(0.18, now + off + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);

      osc.connect(g);
      harm.connect(g);
      g.connect(this.master);
      osc.start(now + off);
      harm.start(now + off);
      osc.stop(now + off + dur + 0.02);
      harm.stop(now + off + dur + 0.02);
    }
  }
}
