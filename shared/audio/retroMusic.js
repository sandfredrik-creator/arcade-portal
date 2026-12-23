// High-Quality Zero-Dependency 3-Channel Retro-Pop Music Engine for ISO ARCADE 3D
// Custom band-limited PeriodicWave hardware timbres (25% & 12.5% NES/C64 pulse + warm triangle bass),
// silky 2-op FM bell & 80s brass leads, expressive pitch-scoop/accent/vibrato articulation,
// tempo-synced dotted-8th stereo-warm echo send (cleanly flushed on stop/restart),
// tight lookahead scheduler, warm low-pass + limiter bus, muffled 600 Hz pause ducking,
// and 6 original 24-bar (Verse A / Soaring Chorus B / Bridge C) retro-pop compositions!

export const MUSIC_PREF_KEY = 'iso_arcade_music_v1';

export function getSavedMusicMuted() {
  try {
    return localStorage.getItem(MUSIC_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSavedMusicMuted(muted) {
  try {
    localStorage.setItem(MUSIC_PREF_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage restrictions
  }
}

const NOTE_MAP = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Parse note token supporting optional '~' grace pitch-scoop prefix and '!' accent suffix
function parseToken(raw) {
  if (!raw || raw === '.' || raw === '-') return null;
  let tok = raw;
  let scoop = false;
  let accent = false;
  if (tok.startsWith('~')) {
    scoop = true;
    tok = tok.slice(1);
  }
  if (tok.endsWith('!')) {
    accent = true;
    tok = tok.slice(0, -1);
  }
  const m = /^([A-G][b#]?)(-?\d)$/.exec(tok);
  if (!m) return null;
  const base = NOTE_MAP[m[1]];
  if (base === undefined) return null;
  return {
    midi: (parseInt(m[2], 10) + 1) * 12 + base,
    scoop,
    accent,
  };
}

function noteToMidi(name) {
  const parsed = parseToken(name);
  return parsed ? parsed.midi : null;
}

// Expand a 16-token bar string into structured note events with sustain length, scoop & accent
function expandBar(str) {
  const tokens = str.trim().split(/\s+/);
  const events = [];
  for (let i = 0; i < 16; i++) {
    const tok = tokens[i] || '.';
    if (tok === '.' || tok === '-') continue;
    const parsed = parseToken(tok);
    if (!parsed) continue;
    let len = 1;
    while (i + len < 16 && tokens[i + len] === '-') len++;
    events.push({
      step: i,
      midi: parsed.midi,
      len,
      scoop: parsed.scoop,
      accent: parsed.accent,
    });
  }
  return events;
}

function buildTrack(spec) {
  const leadBars = spec.lead.map(expandBar);
  const harmonyBars = spec.harmony.map(expandBar);
  const bassBars = spec.bass.map(expandBar);
  const drumBars = spec.drums.map((str) => {
    const compact = str.replace(/\s+/g, '');
    const out = [];
    for (let i = 0; i < 16; i++) {
      const ch = compact[i] || '.';
      if (ch !== '.') out.push({ step: i, type: ch });
    }
    return out;
  });

  return {
    id: spec.id,
    name: spec.name,
    key: spec.key,
    bpm: spec.bpm,
    swing: spec.swing ?? 0,
    intensityBpmMul: spec.intensityBpmMul ?? 1.1,
    intensityTranspose: spec.intensityTranspose ?? 0,
    leadStyle: spec.leadStyle || 'pulse25',     // 'pulse25' | 'fm' | 'brass'
    harmonyStyle: spec.harmonyStyle || 'pulse12', // 'pulse12' | 'pulse25'
    bassStyle: spec.bassStyle || 'warmBass',    // 'warmBass' | 'saw'
    leadGain: spec.leadGain ?? 0.24,
    harmonyGain: spec.harmonyGain ?? 0.145,
    bassGain: spec.bassGain ?? 0.34,
    drumGain: spec.drumGain ?? 0.18,
    echoSend: spec.echoSend ?? 0.26,
    bars: leadBars.length,
    leadBars,
    harmonyBars,
    bassBars,
    drumBars,
    stingers: spec.stingers,
  };
}

// ============================================================================
// CUSTOM BAND-LIMITED HARDWARE PERIODIC WAVES (Warm NES / C64 / Arcade Tone)
// ============================================================================
function createPulseWave(ctx, duty, maxHarmonics = 24) {
  const real = new Float32Array(maxHarmonics + 1);
  const imag = new Float32Array(maxHarmonics + 1);
  for (let k = 1; k <= maxHarmonics; k++) {
    // Gentle high-harmonic rolloff prevents harsh digital aliasing while keeping chip sparkle
    const rolloff = Math.exp(-Math.pow(k / (maxHarmonics * 0.92), 2.2));
    imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty) * rolloff;
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function createWarmBassWave(ctx) {
  // Punchy triangle core + gentle 2nd/3rd/5th warmth so basslines sing on small speakers
  const maxH = 12;
  const real = new Float32Array(maxH + 1);
  const imag = new Float32Array(maxH + 1);
  imag[1] = 1.00;
  imag[2] = 0.26;
  imag[3] = 0.22;
  imag[4] = 0.08;
  imag[5] = 0.11;
  imag[7] = 0.05;
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

// ============================================================================
// 6 ORIGINAL 24-BAR (VERSE A / CHORUS B / BRIDGE C) 3-CHANNEL RETRO-POP SONGS
// ============================================================================

// 1. PAC-MAN â€” "Neon Arcade Pop" (F Major / D Minor, 128 BPM, light swing 0.06)
// Ch1: bouncy 25% pulse lead | Ch2: sparkly 12.5% pop stabs & 3rd harmonies | Ch3: disco-pop walking bass
const TRACK_PACMAN = buildTrack({
  id: 'pacman',
  name: 'Neon Arcade Pop',
  key: 'F Major / D Minor',
  bpm: 128,
  swing: 0.06,
  intensityBpmMul: 1.09,
  intensityTranspose: 2,
  leadStyle: 'pulse25',
  harmonyStyle: 'pulse12',
  bassStyle: 'warmBass',
  leadGain: 0.24,
  harmonyGain: 0.145,
  bassGain: 0.34,
  drumGain: 0.17,
  echoSend: 0.24,
  lead: [
    // A1-A8: Playful bouncy verse (F - Dm - Gm - C7)
    'A5 . C6! . A5 . G5 . F5 - . . D5 . F5 .',
    'A5 . G5 . F5 . E5 . D5 - . . . . C5 .',
    'D5 . F5 . Bb5! . A5 . G5 - . . F5 . G5 .',
    'A5 . G5 . E5 . C5 . G5 - - . . . ~A5 G5',
    'A5 . C6! . F6 - . E6 D6 . C6 . A5 . G5 .',
    'F5 . A5 . D6! . C6 . A5 - - . . . F5 G5',
    'Bb5 . A5 . G5 . F5 . E5 . G5 . Bb5! . A5 .',
    'G5 - . F5 E5 . D5 . C5 . E5 . G5 . A5 .',
    // B1-B8: Royal Road Chorus! (Bb - C - Am - Dm)
    'D6! - . C6 . Bb5 . D6 . F6! - . . E6 . D6',
    'E6! - . D6 . C6 . E6 . G6 - . . . F6 E6',
    'C6! - . B5 . A5 . C6 . E6 - . . D6 . C6',
    'F6! . E6 . D6 . C6 . A5 - - . . . G5 A5',
    'Bb5! . D6 . F6 . E6 . D6 . C6 . Bb5 . A5 .',
    'G5! . C6 . E6 . G6 . F6 . E6 . D6 . C6 .',
    'A5 . C6 . F6! - . E6 D6 . C6 . Bb5 . A5 .',
    'G5 - . A5 Bb5 . A5 . G5 - . . . . C6 .',
    // C1-C8: Mischievous retro-pop Bridge (Dm - C - Bb - A7)
    'F5 . A5 . D6! - . C6 A5 - - . . . F5 E5',
    'E5 . G5 . C6! - . Bb5 G5 - - . . . E5 D5',
    'D5 . F5 . Bb5! - . A5 G5 - - . . . F5 G5',
    'A5! - . . C#6 - . . E6 - - . . . D6 C#6',
    'D6 . F6 . A6! - . G6 F6 . E6 . D6 . C6 .',
    'Bb5 . D6 . F6 . E6 . D6 . C6 . Bb5 . A5 .',
    'G5 . Bb5 . D6 . C6 . Bb5 . A5 . G5 . F5 .',
    'E5 . G5 . Bb5 . C6 . E6! - - . . . D6 C6',
  ],
  harmony: [
    // A1-A8: Crisp answering off-beat pop harmonies & pickups
    '. . F5 . . . E5 . C5 - . . . . C5 .',
    '. . D5 . . . C5 . A4 - . . F4 . A4 .',
    '. . Bb4 . . . D5 . Bb4 - . . D5 . Bb4 .',
    '. . E5 . . . C5 . E5 - . . Bb4 . C5 .',
    '. . F5 . C6 - . Bb5 A5 . F5 . . . E5 .',
    '. . D5 . A5 . G5 . F5 - . . D5 . . .',
    '. . D5 . . . D5 . C5 . E5 . G5 . F5 .',
    'E5 - . D5 C5 . Bb4 . G4 . C5 . E5 . F5 .',
    // B1-B8: Soaring 3rds & sparkling broken-chord pop counterline
    'F5 - . E5 . D5 . F5 . Bb5 - . . A5 . F5',
    'G5 - . F5 . E5 . G5 . C6 - . . . A5 G5',
    'E5 - . D5 . C5 . E5 . A5 - . . G5 . E5',
    'A5 . G5 . F5 . E5 . D5 - - . . . C5 D5',
    'D5 . F5 . Bb5 . A5 . G5 . F5 . D5 . C5 .',
    'E5 . G5 . C6 . Bb5 . A5 . G5 . F5 . E5 .',
    'C5 . F5 . A5 - . G5 F5 . E5 . D5 . C5 .',
    'C5 - . D5 E5 . D5 . C5 - . . . . E5 .',
    // C1-C8: Shimmering syncopated arp-counterpoint
    'A4 . D5 . F5 . D5 . F5 . A5 . D5 . F5 .',
    'G4 . C5 . E5 . C5 . E5 . G5 . C5 . E5 .',
    'F4 . Bb4 . D5 . Bb4 . D5 . F5 . Bb4 . D5 .',
    'E4 . A4 . C#5 . E5 . A5 . G5 . E5 . C#5 .',
    'A4 . D5 . F5 . D5 . A4 . D5 . F5 . D5 .',
    'F4 . Bb4 . D5 . Bb4 . F4 . Bb4 . D5 . Bb4 .',
    'Bb4 . D5 . G5 . D5 . Bb4 . D5 . G5 . D5 .',
    'C5 . E5 . G5 . Bb5 . C6 - - . . . G5 E5',
  ],
  bass: [
    'F2 . F3 . F2 . C3 . F2 . F3 . E2 . C2 .',
    'D2 . D3 . D2 . A2 . D2 . D3 . C2 . A1 .',
    'G2 . G3 . G2 . D3 . G2 . G3 . F2 . D2 .',
    'C2 . C3 . C2 . G2 . C2 . D2 . E2 . C2 .',
    'F2 . F3 . F2 . C3 . F2 . A2 . C3 . F2 .',
    'D2 . D3 . D2 . A2 . D2 . F2 . A2 . D2 .',
    'G2 . G3 . G2 . D3 . C2 . C3 . C2 . G2 .',
    'C2 . C3 . G2 . E2 . C2 . D2 . E2 . G2 .',
    'Bb1 . Bb2 . Bb1 . F2 . Bb1 . Bb2 . F2 . D2 .',
    'C2 . C3 . C2 . G2 . C2 . C3 . G2 . E2 .',
    'A1 . A2 . A1 . E2 . A1 . A2 . E2 . C2 .',
    'D2 . D3 . D2 . A2 . D2 . F2 . A2 . D2 .',
    'Bb1 . Bb2 . D2 . F2 . Bb2 . A2 . G2 . F2 .',
    'C2 . C3 . E2 . G2 . C3 . Bb2 . A2 . G2 .',
    'F2 . F3 . A2 . C3 . D2 . D3 . A2 . D2 .',
    'G2 . G3 . C2 . C3 . C2 . E2 . G2 . C3 .',
    'D2 . D3 . F2 . A2 . D2 . D3 . C2 . A1 .',
    'C2 . C3 . E2 . G2 . C2 . C3 . Bb1 . G1 .',
    'Bb1 . Bb2 . D2 . F2 . Bb1 . Bb2 . F2 . D2 .',
    'A1 . A2 . C#2 . E2 . A2 . G2 . E2 . C#2 .',
    'D2 . D3 . F2 . A2 . D2 . A2 . F2 . D2 .',
    'Bb1 . Bb2 . D2 . F2 . Bb1 . F2 . D2 . Bb1 .',
    'G1 . G2 . Bb1 . D2 . G1 . D2 . Bb1 . G1 .',
    'C2 . E2 . G2 . Bb2 . C3 . Bb2 . G2 . E2 .',
  ],
  drums: [
    'K.H.S.H.K.H.S.H.', 'K.H.S.H.K.K.S.O.', 'K.H.S.H.K.H.S.H.', 'K.H.S.H.K.S.S.O.',
    'K.H.S.H.K.H.S.H.', 'K.H.S.H.K.K.S.O.', 'K.H.S.H.K.H.S.H.', 'K.H.S.K.S.S.K.O.',
    'K.O.S.H.K.K.S.H.', 'K.O.S.H.K.H.S.O.', 'K.O.S.H.K.K.S.H.', 'K.H.S.K.S.S.O.S.',
    'K.O.S.H.K.K.S.H.', 'K.O.S.H.K.H.S.O.', 'K.O.S.H.K.K.S.H.', 'K.S.K.S.S.S.O.S.',
    'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.K.S.H.', 'K.H.S.H.K.H.S.O.', 'K.H.S.K.S.S.K.O.',
    'K.O.S.H.K.K.S.H.', 'K.O.S.H.K.H.S.O.', 'K.K.S.H.K.K.S.O.', 'K.S.K.S.S.S.O.S.',
  ],
  stingers: {
    clear: [['F5', 0, 0.09], ['A5', 0.09, 0.09], ['C6', 0.18, 0.10], ['F6', 0.28, 0.16], ['E6', 0.44, 0.09], ['F6', 0.54, 0.46]],
    gameover: [['F5', 0, 0.16], ['E5', 0.16, 0.16], ['D5', 0.32, 0.16], ['C5', 0.48, 0.18], ['Bb4', 0.66, 0.20], ['F4', 0.86, 0.50]],
  },
});

// 2. BOMBERMAN â€” "Bubblegum Blast" (C Major / A Minor, 138 BPM, swing 0.04)
// Ch1: joyful Sunsoft-style pulse25 lead | Ch2: off-beat pop chords & 3rds | Ch3: slapped octave warmBass
const TRACK_BOMBERMAN = buildTrack({
  id: 'bomberman',
  name: 'Bubblegum Blast',
  key: 'C Major / A Minor',
  bpm: 138,
  swing: 0.04,
  intensityBpmMul: 1.12,
  intensityTranspose: 2,
  leadStyle: 'pulse25',
  harmonyStyle: 'pulse12',
  bassStyle: 'warmBass',
  leadGain: 0.24,
  harmonyGain: 0.15,
  bassGain: 0.35,
  drumGain: 0.20,
  echoSend: 0.22,
  lead: [
    // A1-A8: Bouncy classic pop hook (C - G/B - Am - Em - F - C - Dm - G)
    'E5 . G5 . C6! - . B5 A5 . G5 . E5 . G5 .',
    'D5 . G5 . B5! - . A5 G5 - - . . . F5 E5',
    'C5 . E5 . A5! - . G5 F5 . E5 . C5 . E5 .',
    'B4 . E5 . G5! - . F5 E5 - - . . . D5 C5',
    'A4 . C5 . F5! . A5 . G5 . F5 . E5 . D5 .',
    'E5 . G5 . C6! . G5 . E5 - - . . . F5 G5',
    'A5 . F5 . D5 . F5 . A5 . G5 . F5 . E5 .',
    'D5 . G5 . B5 . D6! . G6 - - . . . F6 E6',
    // B1-B8: Explosively catchy Chorus! (F - G - Em - Am - F - G - C - G)
    'F6! - . E6 . D6 . C6 . A5 - . . C6 . D6',
    'E6! - . D6 . C6 . B5 . G5 - . . B5 . C6',
    'D6! . C6 . B5 . A5 . G5 . B5 . E6! - . D6',
    'C6! - . B5 . A5 . E5 . A5 - . . . B5 C6',
    'F6! . E6 . D6 . C6 . A5 . C6 . F6 . E6 .',
    'G6! . F6 . E6 . D6 . B5 . D6 . G6! - . F6',
    'E6! - . D6 . C6 . G5 . C6 - . . . D6 E6',
    'D6 - . C6 B5 . A5 . G5 - - . . . F5 E5',
    // C1-C8: Punchy Bridge (Am - F - C - G - Dm - Em - F - G)
    'A5! . E5 . C6 . A5 . B5 . A5 . G5 . E5 .',
    'F5! . C5 . A5 . F5 . G5 . F5 . E5 . C5 .',
    'E5 . G5 . C6! . E6 . D6 . C6 . B5 . G5 .',
    'B5 . D6 . G6! - . F6 D6 - - . . . C6 B5',
    'A5 . D6 . F6! . E6 . D6 . C6 . A5 . F5 .',
    'B5 . E6 . G6! . F6 . E6 . D6 . B5 . G5 .',
    'C6 . A5 . F5 . A5 . C6! . D6 . E6 . F6 .',
    'G6! . . . F6 . . . D6 . B5 . G5 . ~A5 G5',
  ],
  harmony: [
    // A1-A8: Bouncy off-beat pop harmony stabs + answering fills
    '. . E5 . G5 - . F5 E5 . D5 . C5 . E5 .',
    '. . D5 . G5 - . F5 D5 - - . . . C5 B4',
    '. . C5 . E5 - . D5 C5 . B4 . A4 . C5 .',
    '. . B4 . E5 - . D5 B4 - - . . . B4 A4',
    '. . F4 . C5 . F5 . E5 . D5 . C5 . A4 .',
    '. . C5 . G5 . E5 . C5 - - . . . C5 E5',
    'F5 . D5 . A4 . D5 . F5 . E5 . D5 . C5 .',
    'B4 . D5 . G5 . B5 . D6 - - . . . C6 B5',
    // B1-B8: Soaring pop chorus 3rds below lead!
    'A5 - . G5 . F5 . E5 . F5 - . . A5 . B5',
    'G5 - . F5 . E5 . D5 . D5 - . . G5 . A5',
    'B5 . A5 . G5 . F5 . E5 . G5 . B5 - . A5',
    'E5 - . D5 . C5 . C5 . E5 - . . . G5 A5',
    'A5 . G5 . F5 . E5 . F5 . A5 . C6 . A5 .',
    'B5 . A5 . G5 . F5 . G5 . B5 . D6 - . B5',
    'G5 - . F5 . E5 . E5 . G5 - . . . B5 C6',
    'B5 - . A5 G5 . F5 . D5 - - . . . D5 C5',
    // C1-C8: Sparkling 8th/16th pop chord arps
    'C5 . E5 . A5 . E5 . C5 . E5 . A5 . E5 .',
    'A4 . C5 . F5 . C5 . A4 . C5 . F5 . C5 .',
    'G4 . C5 . E5 . C5 . G4 . C5 . E5 . C5 .',
    'B4 . D5 . G5 . D5 . B4 . D5 . G5 . D5 .',
    'F4 . A4 . D5 . A4 . F4 . A4 . D5 . A4 .',
    'G4 . B4 . E5 . B4 . G4 . B4 . E5 . B4 .',
    'A4 . C5 . F5 . C5 . A4 . C5 . F5 . C5 .',
    'B4 . D5 . G5 . D5 . B5 - - . . . F5 E5',
  ],
  bass: [
    'C2 C3 . C2 G2 . C2 G2 C2 C3 . C2 E2 G2 C3 .',
    'B1 B2 . B1 G2 . B1 G2 B1 B2 . B1 D2 G2 B2 .',
    'A1 A2 . A1 E2 . A1 E2 A1 A2 . A1 C2 E2 A2 .',
    'E2 E3 . E2 B2 . E2 B2 E2 E3 . E2 G2 B2 E3 .',
    'F2 F3 . F2 C3 . F2 C3 F2 F3 . F2 A2 C3 F3 .',
    'C2 C3 . C2 G2 . C2 G2 C2 C3 . C2 E2 G2 C3 .',
    'D2 D3 . D2 A2 . D2 A2 D2 D3 . D2 F2 A2 D3 .',
    'G2 G3 . G2 D3 . G2 D3 G2 F2 E2 D2 C2 B1 A1 G1',
    'F2 F3 . F2 F3 . F2 C3 F2 F3 . F2 A2 C3 F2 .',
    'G2 G3 . G2 G3 . G2 D3 G2 G3 . G2 B2 D3 G2 .',
    'E2 E3 . E2 E3 . E2 B2 E2 E3 . E2 G2 B2 E2 .',
    'A1 A2 . A1 A2 . A1 E2 A1 A2 . A1 C2 E2 A1 .',
    'F2 F3 . F2 F3 . F2 C3 F2 F3 . A2 C3 F3 C3 .',
    'G2 G3 . G2 G3 . G2 D3 G2 G3 . B2 D3 G3 D3 .',
    'C2 C3 . C2 C3 . C2 G2 C2 C3 . E2 G2 C3 G2 .',
    'G2 G3 . G2 D3 . G2 F2 E2 . D2 . C2 . B1 .',
    'A1 A2 . E2 A1 A2 . E2 A1 A2 . C2 E2 A2 E2 .',
    'F1 F2 . C2 F1 F2 . C2 F1 F2 . A1 C2 F2 C2 .',
    'C2 C3 . G2 C2 C3 . G2 C2 C3 . E2 G2 C3 G2 .',
    'G1 G2 . D2 G1 G2 . D2 G1 G2 . B1 D2 G2 D2 .',
    'D2 D3 . A2 D2 D3 . A2 D2 D3 . F2 A2 D3 A2 .',
    'E2 E3 . B2 E2 E3 . B2 E2 E3 . G2 B2 E3 B2 .',
    'F2 F3 . C3 F2 F3 . C3 F2 F3 . A2 C3 F3 C3 .',
    'G2 G3 G2 G3 B1 B2 D2 D3 G2 . F2 . E2 . D2 .',
  ],
  drums: [
    'K.H.S.H.K.K.S.H.', 'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.K.S.H.', 'K.H.S.K.S.S.K.O.',
    'K.H.S.H.K.K.S.H.', 'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.K.S.H.', 'K.S.K.S.S.S.O.S.',
    'K.O.S.H.K.K.S.H.', 'K.O.S.H.K.H.S.O.', 'K.O.S.H.K.K.S.H.', 'K.H.S.S.K.S.O.S.',
    'K.O.S.H.K.K.S.H.', 'K.O.S.H.K.H.S.O.', 'K.K.S.H.K.K.S.H.', 'K.S.K.S.S.S.O.S.',
    'K.H.S.H.K.K.S.O.', 'K.H.S.H.K.K.S.O.', 'K.H.S.H.K.K.S.O.', 'K.S.K.S.S.S.K.O.',
    'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.K.S.O.', 'K.K.S.H.K.K.S.O.', 'K.S.K.S.K.S.S.O.',
  ],
  stingers: {
    clear: [['C5', 0, 0.08], ['E5', 0.08, 0.08], ['G5', 0.16, 0.08], ['C6', 0.25, 0.14], ['B5', 0.39, 0.08], ['C6', 0.48, 0.44]],
    gameover: [['G5', 0, 0.15], ['E5', 0.15, 0.15], ['C5', 0.30, 0.18], ['B4', 0.48, 0.20], ['G4', 0.68, 0.48]],
  },
});

// 3. ARKANOID â€” "Prism City Night" (Eb Major / C Minor, 124 BPM, straight 16ths)
// Ch1: silky 2-op FM City-Pop bell lead | Ch2: sparkling 7th/9th pulse12 counterline | Ch3: funky saw pluck bass
const TRACK_ARKANOID = buildTrack({
  id: 'arkanoid',
  name: 'Prism City Night',
  key: 'Eb Major / C Minor',
  bpm: 124,
  swing: 0,
  intensityBpmMul: 1.09,
  intensityTranspose: 0,
  leadStyle: 'fm',
  harmonyStyle: 'pulse12',
  bassStyle: 'saw',
  leadGain: 0.25,
  harmonyGain: 0.135,
  bassGain: 0.29,
  drumGain: 0.17,
  echoSend: 0.32,
  lead: [
    // A1-A8: Shimmering 80s Japanese City-Pop verse (Cm7 - Abmaj7 - Bb6 - Gm7)
    'G5 - . Bb5 C6! - . Bb5 G5 . F5 . Eb5 - . .',
    'G5 - . Ab5 C6! - . Bb5 Ab5 - - . . . G5 F5',
    'F5 - . Ab5 Bb5! - . Ab5 G5 . F5 . D5 - . .',
    'F5 . G5 . Bb5! - . G5 D5 - - . . . C5 D5',
    'Eb5 . G5 . C6! - . D6 Eb6 . D6 . C6 . Bb5 .',
    'C6! - . Ab5 F5 . Ab5 . G5 - - . . . F5 Eb5',
    'D5 . F5 . Bb5! - . C6 D6 . C6 . Bb5 . Ab5 .',
    'G5 - . F5 Eb5 . F5 . G5 - - . . . . ~Bb5',
    // B1-B8: Soaring Neon Chorus (Abmaj7 - Bb - Gm7 - Cm7 - Fm7 - Bb7 - Eb - G7)
    'C6! - . Bb5 C6! - . Eb6 D6 - - . . C6 . Bb5',
    'D6! - . C6 D6! - . F6 Eb6 - - . . D6 . C6',
    'Bb5! - . G5 Bb5 - . D6 C6! - - . . Bb5 . G5',
    'Eb6! - . D6 C6 . Bb5 . G5 - - . . . Ab5 Bb5',
    'C6! . Bb5 . Ab5 . G5 . F5 . Ab5 . C6! - . Bb5',
    'D6! . C6 . Bb5 . Ab5 . G5 . Bb5 . D6! - . C6',
    'Eb6! - . D6 Bb5 - . G5 Eb5 - - . . . F5 G5',
    'B5! - . G5 F5 . D5 . G5 - - . . . F5 Eb5',
    // C1-C8: Smooth sparkling Bridge (Fm7 - Gm7 - Abmaj7 - Bb7 - Cm7 - Bb - Ab - G7)
    'Ab5 - . C6 Eb6! - . C6 Ab5 - - . . . G5 F5',
    'Bb5 - . D6 F6! - . D6 Bb5 - - . . . Ab5 G5',
    'C6 - . Eb6 G6! - . Eb6 C6 - - . . . Bb5 Ab5',
    'D6! . . . Bb5 . . . F5 - - . . . G5 Ab5',
    'G5 . C6 . Eb6! - . D6 C6 . Bb5 . G5 . Eb5 .',
    'F5 . Bb5 . D6! - . C6 Bb5 . Ab5 . F5 . D5 .',
    'Eb5 . Ab5 . C6! - . Bb5 Ab5 . G5 . Eb5 . C5 .',
    'D5 . G5 . B5! - . D6 G6 - - . . . F6 D6',
  ],
  harmony: [
    // Sparkling City-Pop 7th/9th broken-chord counterline
    'Eb4 . G4 . Bb4 . D5 . Eb4 . G4 . Bb4 . G4 .',
    'C4 . Eb4 . G4 . Bb4 . C4 . Eb4 . G4 . Eb4 .',
    'D4 . F4 . Ab4 . C5 . D4 . F4 . Ab4 . F4 .',
    'D4 . F4 . G4 . Bb4 . D4 . F4 . G4 . Bb4 .',
    'Eb4 . G4 . Bb4 . D5 . Eb4 . G4 . C5 . Bb4 .',
    'C4 . Eb4 . Ab4 . G4 . C4 . Eb4 . Ab4 . Eb4 .',
    'D4 . F4 . Bb4 . Ab4 . D4 . F4 . Bb4 . F4 .',
    'D4 . G4 . Bb4 . D5 . G5 - - . . . D5 Bb4',
    // B1-B8: Wide glowing chorus counter-harmonies
    'Eb4 . Ab4 . C5 . G5 . Eb4 . Ab4 . C5 . G5 .',
    'F4 . Bb4 . D5 . F5 . F4 . Bb4 . D5 . F5 .',
    'D4 . G4 . Bb4 . D5 . D4 . G4 . Bb4 . D5 .',
    'Eb4 . G4 . Bb4 . D5 . Eb4 . G4 . C5 . Bb4 .',
    'C4 . F4 . Ab4 . C5 . C4 . F4 . Ab4 . C5 .',
    'D4 . F4 . Ab4 . Bb4 . D4 . F4 . Ab4 . Bb4 .',
    'Eb4 . G4 . Bb4 . D5 . Eb4 . G4 . Bb4 . D5 .',
    'D4 . F4 . G4 . B4 . D5 . F5 . G5 . F5 .',
    // C1-C8: Ascending glass-chord shimmer
    'C4 . F4 . Ab4 . C5 . Eb5 . C5 . Ab4 . F4 .',
    'D4 . G4 . Bb4 . D5 . F5 . D5 . Bb4 . G4 .',
    'Eb4 . Ab4 . C5 . Eb5 . G5 . Eb5 . C5 . Ab4 .',
    'F4 . Bb4 . D5 . F5 . Ab5 - - . . . F5 D5',
    'Eb4 . G4 . C5 . G4 . Eb4 . G4 . C5 . G4 .',
    'D4 . F4 . Bb4 . F4 . D4 . F4 . Bb4 . F4 .',
    'C4 . Eb4 . Ab4 . Eb4 . C4 . Eb4 . Ab4 . Eb4 .',
    'B3 . D4 . G4 . B4 . D5 . F5 . B5 - . .',
  ],
  bass: [
    'C2 . C3 . C2 G2 C3 . C2 . Bb1 . G1 . C2 .',
    'Ab1 . Ab2 . Ab1 Eb2 Ab2 . Ab1 . G1 . F1 . Ab1 .',
    'Bb1 . Bb2 . Bb1 F2 Bb2 . Bb1 . Ab1 . G1 . Bb1 .',
    'G1 . G2 . G1 D2 G2 . G1 . F1 . D1 . G1 .',
    'C2 . C3 . Eb2 . G2 . C3 . Bb2 . G2 . Eb2 .',
    'Ab1 . Ab2 . C2 . Eb2 . Ab2 . G2 . F2 . Eb2 .',
    'Bb1 . Bb2 . D2 . F2 . Bb2 . Ab2 . F2 . D2 .',
    'G1 . G2 . Bb1 . D2 . G2 . F2 . D2 . B1 .',
    'Ab1 . Ab2 Ab1 . Ab2 . Eb2 Ab1 . Ab2 . Eb2 C2 . .',
    'Bb1 . Bb2 Bb1 . Bb2 . F2 Bb1 . Bb2 . F2 D2 . .',
    'G1 . G2 G1 . G2 . D2 G1 . G2 . D2 Bb1 . .',
    'C2 . C3 C2 . C3 . G2 C2 . C3 . G2 Eb2 . .',
    'F1 . F2 F1 . F2 . C2 F1 . F2 . C2 Ab1 . .',
    'Bb1 . Bb2 Bb1 . Bb2 . F2 Bb1 . Bb2 . F2 D2 . .',
    'Eb2 . Eb3 Eb2 . Eb3 . Bb2 Eb2 . Eb3 . Bb2 G2 . .',
    'G1 . G2 . B1 . D2 . G2 . F2 . D2 . B1 .',
    'F1 . F2 . C2 . F2 . F1 . F2 . Eb2 . C2 .',
    'G1 . G2 . D2 . G2 . G1 . G2 . F2 . D2 .',
    'Ab1 . Ab2 . Eb2 . Ab2 . Ab1 . Ab2 . G2 . Eb2 .',
    'Bb1 . Bb2 . F2 . Bb2 . Bb2 . Ab2 . F2 . D2 .',
    'C2 . C3 . Eb2 . G2 . C3 . Bb2 . G2 . Eb2 .',
    'Bb1 . Bb2 . D2 . F2 . Bb2 . Ab2 . F2 . D2 .',
    'Ab1 . Ab2 . C2 . Eb2 . Ab2 . G2 . Eb2 . C2 .',
    'G1 G2 G1 G2 B1 B2 D2 D3 G2 . F2 . D2 . B1 .',
  ],
  drums: [
    'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.K.S.H.', 'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.S.S.O.',
    'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.K.S.H.', 'K.H.S.H.K.H.S.O.', 'K.H.S.K.S.S.K.O.',
    'K.O.S.H.K.H.S.O.', 'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.H.S.O.', 'K.H.S.H.K.S.O.S.',
    'K.O.S.H.K.H.S.O.', 'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.H.S.O.', 'K.S.K.S.S.S.O.S.',
    'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.H.S.O.', 'K.H.S.K.S.S.O.S.',
    'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.K.S.O.', 'K.S.K.S.K.S.S.O.',
  ],
  stingers: {
    clear: [['Eb5', 0, 0.09], ['G5', 0.09, 0.09], ['Bb5', 0.18, 0.10], ['Eb6', 0.28, 0.16], ['D6', 0.44, 0.09], ['Eb6', 0.54, 0.46]],
    gameover: [['Eb5', 0, 0.16], ['D5', 0.16, 0.16], ['C5', 0.32, 0.16], ['Bb4', 0.48, 0.18], ['Ab4', 0.66, 0.20], ['Eb4', 0.86, 0.52]],
  },
});

// 4. ASTEROIDS â€” "Starlight Electro-Pop" (A Minor / C Major, 116 BPM, straight 16ths)
// Ch1: spacious singing FM lead with lush echo | Ch2: dreamy pulse12 space-pop answers | Ch3: Moog resonant saw bass
const TRACK_ASTEROIDS = buildTrack({
  id: 'asteroids',
  name: 'Starlight Electro-Pop',
  key: 'A Minor / C Major',
  bpm: 116,
  swing: 0,
  intensityBpmMul: 1.10,
  intensityTranspose: 0,
  leadStyle: 'fm',
  harmonyStyle: 'pulse12',
  bassStyle: 'saw',
  leadGain: 0.22,
  harmonyGain: 0.125,
  bassGain: 0.29,
  drumGain: 0.15,
  echoSend: 0.36,
  lead: [
    // A1-A8: Spacious iconic space-pop verse (Am - F - C - G)
    'E5 - - . . . G5 . A5 - - . G5 . E5 .',
    'F5 - - . . . E5 . C5 - - - . . . .',
    'G5 - - . . . E5 . C5 - - . D5 . E5 .',
    'D5 - - . . . B4 . G4 - - - . . . .',
    'E5 - . A5! - . C6 . B5 - - . A5 . G5 .',
    'A5 - - . . . G5 . F5 - - - . . E5 .',
    'G5 - - . . . E5 . D5 - - . E5 . G5 .',
    'E5 - - . . . D5 . B4 - - - - . . ~D5',
    // B1-B8: Wide glowing starlight Chorus (F - G - Em - Am - Dm - G - C - E7)
    'C6! - - . B5 . A5 . F5 - - . A5 . C6 .',
    'D6! - - . C6 . B5 . G5 - - . B5 . D6 .',
    'B5! - - . A5 . G5 . E5 - - . G5 . B5 .',
    'A5! - - . G5 . F5 . E5 - - - . . C6 .',
    'F5 . A5 . D6! - . C6 B5 . A5 . F5 . A5 .',
    'G5 . B5 . D6! - . C6 B5 . A5 . G5 . B5 .',
    'E6! - - . D6 . C6 . G5 - - - . . F5 .',
    'G#5! - - . B5 . E6 . D6 - - . C6 . B5 .',
    // C1-C8: Hypnotic floating Bridge (Dm - Am - F - E7)
    'A5 - - . F5 . D5 . F5 - - . A5 . D6 .',
    'C6 - - . A5 . E5 . E5 - - - . . . .',
    'F5 - - . A5 . C6 . E6! - - . D6 . C6 .',
    'B5 - - . G#5 . E5 . E5 - - - . . ~G#5 B5',
    'D6 - - . C6 . A5 . F5 - - . E5 . D5 .',
    'C6 - - . B5 . G5 . E5 - - . D5 . C5 .',
    'F5 - . A5 . C6 . B5 . A5 - . G5 . F5 .',
    'E5 - . G#5 . B5 . D6! . C6 - . B5 . G#5 .',
  ],
  harmony: [
    // Dreamy sparse celestial arps & answering echoes (plenty of breathing room for UFO/heartbeat SFX)
    '. . C4 . E4 . B4 . . . C4 . E4 . B4 .',
    '. . A3 . C4 . E4 . . . A3 . C4 . G4 .',
    '. . G3 . C4 . E4 . . . G3 . C4 . E4 .',
    '. . G3 . B3 . D4 . . . G3 . B3 . D4 .',
    'A3 . E4 . . . A4 . G4 . E4 . . . C4 .',
    'F3 . C4 . . . F4 . E4 . C4 . . . A3 .',
    'G3 . C4 . E4 . G4 . G3 . B3 . D4 . G4 .',
    'E3 . G#3 . B3 . E4 . G#4 - . . . . . .',
    // B1-B8: Shimmering chorus chords
    'A4 . C5 . F5 . C5 . A4 . C5 . F5 . C5 .',
    'B4 . D5 . G5 . D5 . B4 . D5 . G5 . D5 .',
    'G4 . B4 . E5 . B4 . G4 . B4 . E5 . B4 .',
    'A4 . C5 . E5 . C5 . A4 . C5 . E5 . C5 .',
    'F4 . A4 . D5 . A4 . F4 . A4 . D5 . A4 .',
    'G4 . B4 . D5 . B4 . G4 . B4 . D5 . B4 .',
    'G4 . C5 . E5 . C5 . G4 . C5 . E5 . C5 .',
    'E4 . G#4 . B4 . E5 . G#5 - - . . . E5 D5',
    // C1-C8: Floating space-pop swells
    'F4 - . A4 . . . D5 . . . A4 . F4 . .',
    'E4 - . A4 . . . C5 . . . A4 . E4 . .',
    'A4 - . C5 . . . F5 . . . C5 . A4 . .',
    'E4 - . G#4 . . . B4 . . . G#4 . E4 . .',
    'F4 . A4 . D5 . A4 . F4 . A4 . D5 . A4 .',
    'E4 . G4 . C5 . G4 . E4 . G4 . C5 . G4 .',
    'F4 . A4 . C5 . A4 . F4 . A4 . C5 . A4 .',
    'E4 . G#4 . B4 . E5 . E4 . G#4 . B4 . D5 .',
  ],
  bass: [
    'A1 . . A1 . . E2 . A1 . . A1 . . G1 .',
    'F1 . . F1 . . C2 . F1 . . F1 . . E1 .',
    'C2 . . C2 . . G2 . C2 . . C2 . . B1 .',
    'G1 . . G1 . . D2 . G1 . . G1 . . G#1 .',
    'A1 . . A2 . . A1 . G1 . . G2 . . G1 .',
    'F1 . . F2 . . F1 . F1 . . C2 . . F1 .',
    'C2 . . C3 . . C2 . G1 . . G2 . . G1 .',
    'E1 . . E2 . . G#1 . B1 . . E2 . . D2 .',
    'F1 . F2 . . F1 C2 . F1 . F2 . . F1 C2 .',
    'G1 . G2 . . G1 D2 . G1 . G2 . . G1 D2 .',
    'E1 . E2 . . E1 B1 . E1 . E2 . . E1 B1 .',
    'A1 . A2 . . A1 E2 . A1 . A2 . . A1 E2 .',
    'D1 . D2 . . D1 A1 . D1 . D2 . . D1 A1 .',
    'G1 . G2 . . G1 D2 . G1 . G2 . . G1 D2 .',
    'C2 . C3 . . C2 G2 . C2 . C3 . . C2 G2 .',
    'E1 . E2 . . G#1 B1 . E2 . D2 . B1 . G#1 .',
    'D1 . . D2 . . A1 . D1 . . D2 . . C1 .',
    'A1 . . A2 . . E2 . A1 . . A2 . . G1 .',
    'F1 . . F2 . . C2 . F1 . . F2 . . E1 .',
    'E1 . . E2 . . G#1 . B1 . . E2 . . G#1 .',
    'D1 . D2 . F1 . A1 . D2 . C2 . A1 . F1 .',
    'C2 . C3 . E2 . G2 . C3 . B2 . G2 . E2 .',
    'F1 . F2 . A1 . C2 . F2 . E2 . C2 . A1 .',
    'E1 . G#1 . B1 . D2 . E2 . D2 . B1 . G#1 .',
  ],
  drums: [
    'K...H...S...H...', 'K...H...S..H..H.', 'K...H...S...H...', 'K...H...S.H.K.O.',
    'K...H...S...H...', 'K...H...S..H..H.', 'K...H...S...H...', 'K...S...K.S...O.',
    'K..HH...S..HH...', 'K..HH...S...H.O.', 'K..HH...S..HH...', 'K...S..HS...H.O.',
    'K..HH...S..HH...', 'K..HH...S...H.O.', 'K..HH...S..HH...', 'K.H.S.H.K.S.O.H.',
    'K...H...S...H.O.', 'K...H...S..H..H.', 'K...H...S...H.O.', 'K...S...K.S.H.O.',
    'K..HH...S..HH...', 'K..HH...S...H.O.', 'K..HH...S..HH...', 'K.H.S.H.K.S.S.O.',
  ],
  stingers: {
    clear: [['A4', 0, 0.11], ['C5', 0.11, 0.11], ['E5', 0.22, 0.12], ['A5', 0.34, 0.16], ['B5', 0.50, 0.10], ['A5', 0.60, 0.48]],
    gameover: [['E5', 0, 0.18], ['D5', 0.18, 0.18], ['C5', 0.36, 0.20], ['B4', 0.56, 0.22], ['A4', 0.78, 0.54]],
  },
});

// 5. URIDIUM â€” "Chrome Horizon" (D Minor / F Major, 142 BPM, straight 16ths)
// Ch1: heroic 80s synth-pop brass lead | Ch2: fast C64 SID pulse12 arps & harmonies | Ch3: Italo-pop octave saw bass
const TRACK_URIDIUM = buildTrack({
  id: 'uridium',
  name: 'Chrome Horizon',
  key: 'D Minor / F Major',
  bpm: 142,
  swing: 0,
  intensityBpmMul: 1.12,
  intensityTranspose: 2,
  leadStyle: 'brass',
  harmonyStyle: 'pulse12',
  bassStyle: 'saw',
  leadGain: 0.24,
  harmonyGain: 0.145,
  bassGain: 0.31,
  drumGain: 0.20,
  echoSend: 0.28,
  lead: [
    // A1-A8: Driving metallic Italo-pop verse (Dm - Bb - C - Am)
    'D5! . . F5 A5! . G5 . F5 . D5 . C5 . D5 .',
    'Bb4! . . D5 F5! . E5 . D5 . Bb4 . A4 . Bb4 .',
    'C5! . . E5 G5! . F5 . E5 . C5 . B4 . C5 .',
    'A4! - . C5 E5 . D5 . C#5 - - . . . A4 Bb4',
    'D5 . F5 . A5! . Bb5 . A5 . G5 . F5 . E5 .',
    'Bb4 . D5 . F5! . G5 . F5 . E5 . D5 . C5 .',
    'C5 . E5 . G5! . A5 . G5 . F5 . E5 . D5 .',
    'A4 . C#5 . E5 . A5! . G5 . F5 . E5 . C#5 .',
    // B1-B8: Soaring Heroic Chorus! (Bb - C - F - Dm - Gm - A7 - Dm - C)
    'Bb5! - . A5 G5 . F5 . D5 - - . . . F5 G5',
    'C6! - . Bb5 A5 . G5 . E5 - - . . . G5 A5',
    'A5! - . G5 F5 . A5 . C6! - - . . . Bb5 A5',
    'D6! - . C6 Bb5 . A5 . F5 - - . . . G5 A5',
    'Bb5! . A5 . G5 . D5 . Bb5 . A5 . G5 . F5 .',
    'E5! . G5 . A5 . C#6! . A5 - - . . . G5 F5',
    'D5 . F5 . A5 . D6! . C6 . Bb5 . A5 . G5 .',
    'E5 . G5 . C6! . Bb5 . G5 - - . . . F5 E5',
    // C1-C8: Dramatic Chrome Bridge (Gm - Dm - Bb - C - Gm - A7 - Bb - A7)
    'G5! - . Bb5 D6! . C6 . Bb5 . G5 . F5 . G5 .',
    'A5! - . C6 F6! . E6 . D6 . A5 . G5 . F5 .',
    'Bb5! . F5 . D5 . Bb5 . C6! . Bb5 . A5 . G5 .',
    'E6! - . D6 C6 . Bb5 . A5 - - . . . G5 F5',
    'G5 . Bb5 . D6! . G6 . F6 . D6 . Bb5 . G5 .',
    'A5 . C#6 . E6! . A6 . G6 . E6 . C#6 . A5 .',
    'Bb5! - . A5 G5 . F5 . D5 . F5 . Bb5! . C6 .',
    'C#6! . A5 . E5 . C#5 . A5! - - . . . G5 E5',
  ],
  harmony: [
    // Classic C64 SID shimmering broken chords & chorus counterline
    'D4 . F4 . A4 . D4 . F4 . A4 . D4 . F4 .',
    'Bb3 . D4 . F4 . Bb3 . D4 . F4 . Bb3 . D4 .',
    'C4 . E4 . G4 . C4 . E4 . G4 . C4 . E4 .',
    'A3 . C#4 . E4 . A3 . C#4 . E4 . A3 . C#4 .',
    'D4 . F4 . A4 . D5 . A4 . F4 . D4 . F4 .',
    'Bb3 . D4 . F4 . Bb4 . F4 . D4 . Bb3 . D4 .',
    'C4 . E4 . G4 . C5 . G4 . E4 . C4 . E4 .',
    'A3 . C#4 . E4 . A4 . G4 . E4 . C#4 . E4 .',
    // B1-B8: Wide soaring pop harmonies 3rd/6th below lead
    'D5 - . C5 Bb4 . A4 . Bb4 - - . . . D5 E5',
    'E5 - . D5 C5 . Bb4 . C5 - - . . . E5 F5',
    'F5 - . E5 D5 . F5 . A5 - - . . . G5 F5',
    'F5 - . E5 D5 . C5 . D5 - - . . . E5 F5',
    'D5 . C5 . Bb4 . Bb4 . D5 . C5 . Bb4 . A4 .',
    'C#5 . E5 . G5 . A5 . E5 - - . . . E5 D5',
    'F4 . A4 . D5 . F5 . E5 . D5 . C5 . Bb4 .',
    'C5 . E5 . G5 . E5 . C5 - - . . . C5 Bb4',
    // C1-C8: Tight galloping C64 arps
    'G4 . Bb4 . D5 . Bb4 . G4 . Bb4 . D5 . Bb4 .',
    'F4 . A4 . D5 . A4 . F4 . A4 . D5 . A4 .',
    'F4 . Bb4 . D5 . Bb4 . G4 . C5 . E5 . C5 .',
    'G4 . C5 . E5 . C5 . G4 . C5 . E5 . C5 .',
    'G4 . Bb4 . D5 . Bb4 . G4 . Bb4 . D5 . Bb4 .',
    'A4 . C#5 . E5 . C#5 . A4 . C#5 . E5 . C#5 .',
    'F4 . Bb4 . D5 . Bb4 . F4 . Bb4 . D5 . Bb4 .',
    'A4 . C#5 . E5 . G5 . A5 - - . . . E5 C#5',
  ],
  bass: [
    'D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 C2 C3 D2 .',
    'Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 A1 A2 Bb1 .',
    'C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 B1 B2 C2 .',
    'A1 A2 A1 A2 A1 A2 A1 A2 A1 A2 C#2 E2 A2 G2 F2 E2',
    'D2 D3 D2 D3 F2 F3 D2 D3 D2 D3 D2 D3 C2 C3 D2 .',
    'Bb1 Bb2 Bb1 Bb2 D2 D3 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 A1 A2 Bb1 .',
    'C2 C3 C2 C3 E2 E3 C2 C3 C2 C3 C2 C3 B1 B2 C2 .',
    'A1 A2 C#2 C#3 E2 E3 A2 A2 A2 G2 F2 E2 D2 C#2 A1 .',
    'Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 D2 F2 Bb2 A2 G2 F2',
    'C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 E2 G2 C3 Bb2 A2 G2',
    'F2 F3 F2 F3 F2 F3 F2 F3 F2 F3 A2 C3 F3 E3 D3 C3',
    'D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 F2 A2 D3 C3 Bb2 A2',
    'G1 G2 G1 G2 G1 G2 G1 G2 G1 G2 Bb1 D2 G2 F2 E2 D2',
    'A1 A2 A1 A2 A1 A2 A1 A2 A1 A2 C#2 E2 A2 G2 F2 E2',
    'D2 D3 D2 D3 F2 F3 A2 A3 D3 . C3 . Bb2 . A2 .',
    'C2 C3 C2 C3 E2 E3 G2 G3 C3 . Bb2 . G2 . E2 .',
    'G1 G2 G1 G2 Bb1 Bb2 G1 G2 G1 G2 G1 G2 F1 F2 G1 .',
    'D2 D3 D2 D3 F2 F3 D2 D3 D2 D3 D2 D3 C2 C3 D2 .',
    'Bb1 Bb2 Bb1 Bb2 D2 D3 Bb1 Bb2 C2 C3 C2 C3 E2 E3 C2 .',
    'C2 C3 E2 E3 G2 G3 C3 C3 C3 Bb2 A2 G2 F2 E2 C2 .',
    'G1 G2 G1 G2 Bb1 Bb2 D2 D3 G2 . F2 . D2 . Bb1 .',
    'A1 A2 A1 A2 C#2 C#3 E2 E3 A2 . G2 . E2 . C#2 .',
    'Bb1 Bb2 D2 D3 F2 F3 Bb2 Bb2 Bb2 A2 G2 F2 E2 D2 Bb1 .',
    'A1 A2 C#2 C#3 E2 E3 A2 A2 A2 . G2 . E2 . C#2 .',
  ],
  drums: [
    'K.H.S.H.K.K.S.H.', 'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.K.S.H.', 'K.H.S.K.S.S.K.O.',
    'K.H.S.H.K.K.S.H.', 'K.H.S.H.K.H.S.O.', 'K.H.S.H.K.K.S.H.', 'K.K.S.K.S.S.O.S.',
    'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.K.S.O.', 'K.S.K.S.S.S.K.O.',
    'K.K.S.H.K.K.S.O.', 'K.K.S.H.K.K.S.O.', 'K.K.S.H.K.K.S.O.', 'K.S.K.S.K.S.S.O.',
    'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.K.S.O.', 'K.O.S.H.K.K.S.O.', 'K.S.K.S.S.S.O.S.',
    'K.K.S.H.K.K.S.O.', 'K.K.S.H.K.K.S.O.', 'K.K.S.H.K.K.S.O.', 'K.S.K.S.K.S.S.O.',
  ],
  stingers: {
    clear: [['D5', 0, 0.08], ['F5', 0.08, 0.08], ['A5', 0.16, 0.08], ['D6', 0.25, 0.16], ['A5', 0.42, 0.09], ['D6', 0.51, 0.46]],
    gameover: [['D5', 0, 0.15], ['C#5', 0.15, 0.15], ['C5', 0.30, 0.15], ['Bb4', 0.45, 0.18], ['A4', 0.63, 0.22], ['D4', 0.85, 0.52]],
  },
});

// 6. DEFENDER â€” "Neon Skyway" (E Minor / G Major, 146 BPM, straight 16ths)
// Ch1: urgent new-wave brass lead | Ch2: syncopated pulse12 counter-melody & chorus 3rds | Ch3: driving octave saw bass
const TRACK_DEFENDER = buildTrack({
  id: 'defender',
  name: 'Neon Skyway',
  key: 'E Minor / G Major',
  bpm: 146,
  swing: 0,
  intensityBpmMul: 1.10,
  intensityTranspose: 2,
  leadStyle: 'brass',
  harmonyStyle: 'pulse12',
  bassStyle: 'saw',
  leadGain: 0.24,
  harmonyGain: 0.145,
  bassGain: 0.31,
  drumGain: 0.20,
  echoSend: 0.28,
  lead: [
    // A1-A8: High-velocity new-wave interceptor verse (Em - C - D - Bm)
    'E5! . G5 . B5! . A5 . G5 . E5 . D5 . E5 .',
    'C5! . E5 . G5! . F#5 . E5 . C5 . B4 . C5 .',
    'D5! . F#5 . A5! . G5 . F#5 . D5 . C5 . D5 .',
    'B4! - . D5 F#5 . E5 . D#5 - - . . . B4 C5',
    'E5 . B5 . D6! . C6 . B5 . G5 . E5 . F#5 .',
    'G5 . E5 . C5 . E5 . G5! . F#5 . E5 . D5 .',
    'F#5 . A5 . D6! . C6 . B5 . A5 . G5 . F#5 .',
    'E5! - . F#5 G5 . B5 . A5 . G5 . F#5 . E5 .',
    // B1-B8: Soaring Rescue Chorus! (C - D - G - Em - Am - B7 - Em - D)
    'C6! - . G5 E5 - . C5 E5 . G5 . C6! . B5 .',
    'D6! - . A5 F#5 - . D5 F#5 . A5 . D6! . C6 .',
    'B5! - . G5 D5 . E5 . F#5 . G5 . A5 . B5 .',
    'B5! . A5 . G5 . F#5 . E5 - - . . . G5 A5',
    'C6! . B5 . A5 . G5 . F#5 . A5 . C6! - . B5',
    'D#6! . C6 . B5 . A5 . B5 - - . . . G5 F#5',
    'E5 . G5 . B5 . E6! . D6 . C6 . B5 . A5 .',
    'F#5 . A5 . B5 . D6! . E6 . D6 . B5 . A5 .',
    // C1-C8: Starline Bridge (Am - Em - C - D - C - D - B7)
    'A5! - . C6 E6! . D6 . C6 . A5 . G5 . A5 .',
    'G5! - . B5 E6! . D6 . B5 . G5 . F#5 . G5 .',
    'C6! . G5 . E5 . C6 . D6! . C6 . B5 . A5 .',
    'D6! - . A5 F#5 . A5 . D6! - - . . . C6 B5',
    'E6! . D6 . C6 . B5 . A5 . G5 . F#5 . E5 .',
    'F#6! . E6 . D6 . C6 . B5 . A5 . G5 . F#5 .',
    'D#5! . F#5 . A5 . B5 . D#6! . B5 . A5 . F#5 .',
    'B5! . . . A5 . . . G5 . F#5 . D#5 . F#5 .',
  ],
  harmony: [
    // Syncopated 80s new-wave counter-lines & shimmering chords
    'B4 . E5 . G5 . E5 . B4 . E5 . G5 . E5 .',
    'G4 . C5 . E5 . C5 . G4 . C5 . E5 . C5 .',
    'A4 . D5 . F#5 . D5 . A4 . D5 . F#5 . D5 .',
    'F#4 . B4 . D#5 . B4 . F#4 . B4 . D#5 . B4 .',
    'B4 . E5 . G5 . B5 . G5 . E5 . B4 . E5 .',
    'G4 . C5 . E5 . G5 . E5 . C5 . G4 . C5 .',
    'A4 . D5 . F#5 . A5 . F#5 . D5 . A4 . D5 .',
    'G4 . B4 . E5 . G5 . F#5 . E5 . D5 . B4 .',
    // B1-B8: Bold Chorus 3rds/6ths brass counter-harmony
    'E5 - . C5 G4 - . G4 C5 . E5 . G5 . F#5 .',
    'F#5 - . D5 A4 - . A4 D5 . F#5 . A5 . G5 .',
    'G5 - . D5 B4 . C5 . D5 . E5 . F#5 . G5 .',
    'G5 . F#5 . E5 . D5 . B4 - - . . . E5 F#5',
    'E5 . D5 . C5 . B4 . C5 . E5 . A5 - . G5',
    'F#5 . A5 . F#5 . E5 . F#5 - - . . . E5 D#5',
    'G4 . B4 . E5 . G5 . F#5 . E5 . D5 . C5 .',
    'A4 . D5 . F#5 . A5 . B5 . A5 . F#5 . D5 .',
    // C1-C8: Sparkling urgent bridge arps
    'E4 . A4 . C5 . E5 . A4 . C5 . E5 . C5 .',
    'E4 . G4 . B4 . E5 . G4 . B4 . E5 . B4 .',
    'G4 . C5 . E5 . C5 . A4 . D5 . F#5 . D5 .',
    'A4 . D5 . F#5 . A5 . D6 - - . . . A5 F#5',
    'G4 . C5 . E5 . G5 . C5 . E5 . G5 . E5 .',
    'A4 . D5 . F#5 . A5 . D5 . F#5 . A5 . F#5 .',
    'F#4 . B4 . D#5 . F#5 . B5 . F#5 . D#5 . B4 .',
    'D#5 . F#5 . B5 . A5 . F#5 - - . . . B4 D#5',
  ],
  bass: [
    'E2 E3 E2 E3 E2 E3 E2 E3 E2 E3 E2 E3 D2 D3 E2 .',
    'C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 B1 B2 C2 .',
    'D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 C2 C3 D2 .',
    'B1 B2 B1 B2 B1 B2 B1 B2 B1 B2 D#2 F#2 B2 A2 G2 F#2',
    'E2 E3 E2 E3 G2 G3 E2 E3 E2 E3 E2 E3 D2 D3 E2 .',
    'C2 C3 C2 C3 E2 E3 C2 C3 C2 C3 C2 C3 B1 B2 C2 .',
    'D2 D3 D2 D3 F#2 F#3 D2 D3 D2 D3 D2 D3 C2 C3 D2 .',
    'E2 E3 G2 G3 B2 B3 E3 E3 E3 D3 C3 B2 A2 G2 E2 .',
    'C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 E2 G2 C3 B2 A2 G2',
    'D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 F#2 A2 D3 C3 B2 A2',
    'G1 G2 G1 G2 G1 G2 G1 G2 G1 G2 B1 D2 G2 F#2 E2 D2',
    'E2 E3 E2 E3 G2 B2 E3 E3 E3 D3 C3 B2 A2 G2 E2 .',
    'A1 A2 A1 A2 A1 A2 A1 A2 A1 A2 C2 E2 A2 G2 F#2 E2',
    'B1 B2 B1 B2 B1 B2 B1 B2 B1 B2 D#2 F#2 B2 A2 G2 F#2',
    'E2 E3 E2 E3 G2 G3 B2 B3 E3 . D3 . C3 . B2 .',
    'D2 D3 D2 D3 F#2 F#3 A2 A3 D3 . C3 . A2 . F#2 .',
    'A1 A2 A1 A2 C2 C3 A1 A2 A1 A2 A1 A2 G1 G2 A1 .',
    'E2 E3 E2 E3 G2 G3 E2 E3 E2 E3 E2 E3 D2 D3 E2 .',
    'C2 C3 C2 C3 E2 E3 C2 C3 D2 D3 D2 D3 F#2 F#3 D2 .',
    'D2 D3 F#2 F#3 A2 A3 D3 D3 D3 C3 B2 A2 G2 F#2 D2 .',
    'C2 C3 C2 C3 E2 E3 G2 G3 C3 . B2 . A2 . G2 .',
    'D2 D3 D2 D3 F#2 F#3 A2 A3 D3 . C3 . B2 . A2 .',
    'B1 B2 D#2 D#3 F#2 F#3 B2 B2 B2 A2 G2 F#2 E2 D#2 B1 .',
    'B1 B2 B1 B2 D#2 D#3 F#2 F#3 B2 . A2 . F#2 . D#2 .',
  ],
  drums: [
    'K.HHS.HHK.K.S.HH', 'K.HHS.HHK.H.S.OH', 'K.HHS.HHK.K.S.HH', 'K.H.S.K.S.S.K.O.',
    'K.HHS.HHK.K.S.HH', 'K.HHS.HHK.H.S.OH', 'K.HHS.HHK.K.S.HH', 'K.K.S.K.S.S.O.S.',
    'K.OHS.HHK.K.S.OH', 'K.OHS.HHK.K.S.OH', 'K.OHS.HHK.K.S.OH', 'K.S.K.S.S.S.K.O.',
    'K.K.S.HHK.K.S.OH', 'K.K.S.HHK.K.S.OH', 'K.K.S.HHK.K.S.OH', 'K.S.K.S.K.S.S.O.',
    'K.OHS.HHK.K.S.OH', 'K.OHS.HHK.K.S.OH', 'K.OHS.HHK.K.S.OH', 'K.S.K.S.S.S.O.S.',
    'K.K.S.HHK.K.S.OH', 'K.K.S.HHK.K.S.OH', 'K.K.S.HHK.K.S.OH', 'K.S.K.S.K.S.S.O.',
  ],
  stingers: {
    clear: [['E5', 0, 0.08], ['G5', 0.08, 0.08], ['B5', 0.16, 0.09], ['E6', 0.25, 0.18], ['B5', 0.44, 0.09], ['E6', 0.54, 0.46]],
    gameover: [['E5', 0, 0.14], ['D5', 0.14, 0.14], ['C5', 0.28, 0.14], ['B4', 0.42, 0.18], ['G4', 0.60, 0.22], ['E4', 0.82, 0.52]],
  },
});

const TRACK_MISSILE = buildTrack({
  id: 'missile',
  name: 'NORAD DEFCON',
  key: 'D minor',
  bpm: 112,
  intensityBpmMul: 1.12,
  intensityTranspose: 0,
  leadStyle: 'fm',
  harmonyStyle: 'pulse12',
  bassStyle: 'saw',
  leadGain: 0.22,
  harmonyGain: 0.135,
  bassGain: 0.34,
  drumGain: 0.18,
  echoSend: 0.34,
  lead: [
    // A1-A8: Tense cold-war radar motif in D minor
    'D4 . . . F4 . . . A4 - - . G4 . F4 .',
    'E4 - . . . . . . Bb4 - - . A4 . G4 .',
    'F4 . . . A4 . . . C5 - - . Bb4 . A4 .',
    'G4 . F4 . E4 . D4 . A4 - - - . . . .',
    'D5 . . . C5 . Bb4 . A4 - - . F4 . G4 .',
    'A4 . . . G4 . F4 . E4 - - . C4 . D4 .',
    'Bb4 . . . A4 . G4 . F4 - . . E4 . D4 .',
    'A4 - - . G4 . F4 . E4 - - - . . . .',
    // B1-B8: Soaring synthwave defense chorus
    '~D5! - - . C5 . A4 . F4 - - . . . G4 A4',
    '~Bb4! - - . A4 . F4 . D4 - - . . . E4 F4',
    '~C5! - - . Bb4 . G4 . E4 - - . . . G4 Bb4',
    '~A4! - - - . . G4 F4 E4 - - - . . . .',
    '~D5! - . F5 . E5 . D5 . C5 - - . A4 . G4',
    '~Bb4! - . D5 . C5 . Bb4 . A4 - - . F4 . E4',
    '~G4! . Bb4 . D5 . F5 . E5 - - . D5 . C#5 .',
    'D5! - - - - - . . . . . . . . . .',
    // C1-C8: Tactical radar bridge
    'A4 . . . D5 . . . E5 . . . F5 . . .',
    'E5 . . . D5 . . . C5 . . . Bb4 . . .',
    'A4 . . . C5 . . . D5 . . . E5 . . .',
    'D5 - - . Bb4 - - . G4 - - . . . . .',
    'F4 . . . A4 . . . C5 . . . D5 . . .',
    'Bb4 . . . A4 . . . G4 . . . F4 . . .',
    'E4 . G4 . Bb4 . C#5 . E5 - - . D5 . C#5 .',
    'A4! - - . . . . . C#5! - - . . . . .',
  ],
  harmony: [
    // A1-A8: Pulsing 12.5% sonar arpeggios
    'D4 . F4 . A4 . F4 . D4 . F4 . A4 . F4 .',
    'E4 . G4 . Bb4 . G4 . E4 . G4 . Bb4 . G4 .',
    'F4 . A4 . C5 . A4 . F4 . A4 . C5 . A4 .',
    'E4 . G4 . A4 . C#5 . E4 . G4 . A4 . G4 .',
    'D4 . F4 . A4 . D5 . C4 . E4 . G4 . C5 .',
    'Bb3 . D4 . F4 . Bb4 . A3 . C#4 . E4 . A4 .',
    'G3 . Bb3 . D4 . G4 . A3 . C#4 . E4 . A4 .',
    'A3 . C#4 . E4 . A4 . G3 . B3 . C#4 . E4 .',
    // B1-B8: Wider chorus arps
    'D4 . A4 . F4 . A4 . D4 . A4 . F4 . A4 .',
    'Bb3 . F4 . D4 . F4 . Bb3 . F4 . D4 . F4 .',
    'C4 . G4 . E4 . G4 . C4 . G4 . E4 . G4 .',
    'A3 . E4 . C#4 . E4 . A3 . E4 . C#4 . G4 .',
    'D4 . A4 . F5 . A4 . C4 . G4 . E5 . G4 .',
    'Bb3 . F4 . D5 . F4 . A3 . F4 . C5 . F4 .',
    'G3 . D4 . Bb4 . D4 . A3 . E4 . C#5 . E4 .',
    'D4 . F4 . A4 . D5 . A4 . F4 . D4 . . .',
    // C1-C8: Suspended tension ostinato
    'D4 . A4 . E4 . A4 . F4 . A4 . E4 . A4 .',
    'C4 . G4 . D4 . G4 . E4 . G4 . D4 . G4 .',
    'Bb3 . F4 . C4 . F4 . D4 . F4 . C4 . F4 .',
    'G3 . D4 . Bb3 . D4 . G3 . D4 . A3 . D4 .',
    'F3 . C4 . A3 . C4 . F3 . C4 . A3 . C4 .',
    'G3 . D4 . Bb3 . D4 . G3 . D4 . Bb3 . D4 .',
    'A3 . E4 . C#4 . E4 . A3 . E4 . G4 . E4 .',
    'A3 . C#4 . E4 . A4 . C#5 . A4 . E4 . C#4 .',
  ],
  bass: [
    'D2 D2 D2 D2 D2 D2 D2 D2 D2 D2 D2 D2 C2 D2 . .',
    'E2 E2 E2 E2 E2 E2 E2 E2 E2 E2 E2 E2 D2 E2 . .',
    'F2 F2 F2 F2 F2 F2 F2 F2 F2 F2 F2 F2 E2 F2 . .',
    'A1 A1 A1 A1 A1 A1 A1 A1 A1 A1 C#2 E2 A2 G2 F2 E2',
    'D2 D3 D2 D3 D2 D3 D2 D3 C2 C3 C2 C3 C2 C3 C2 .',
    'Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 A1 A2 A1 A2 A1 A2 A1 .',
    'G1 G2 G1 G2 G1 G2 G1 G2 A1 A2 A1 A2 A1 A2 A1 .',
    'A1 A2 A1 A2 C#2 C#3 E2 E3 A2 . G2 . F2 . E2 .',
    'D2 D3 D2 D3 D2 D3 D2 D3 D2 D3 F2 A2 D3 C3 Bb2 A2',
    'Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 D2 F2 Bb2 A2 G2 F2',
    'C2 C3 C2 C3 C2 C3 C2 C3 C2 C3 E2 G2 C3 Bb2 A2 G2',
    'A1 A2 A1 A2 C#2 E2 A2 A2 A2 G2 F2 E2 D2 C#2 A1 .',
    'D2 D3 D2 D3 F2 F3 D2 D3 C2 C3 C2 C3 E2 E3 C2 .',
    'Bb1 Bb2 Bb1 Bb2 D2 D3 Bb1 Bb2 F1 F2 F1 F2 A1 A2 F1 .',
    'G1 G2 G1 G2 Bb1 Bb2 G1 G2 A1 A2 A1 A2 C#2 C#3 A1 .',
    'D2 D3 D2 D3 F2 F3 A2 A3 D3 . . . . . . .',
    'D2 D2 D3 D2 D2 D2 D3 D2 D2 D2 D3 D2 C2 D2 . .',
    'C2 C2 C3 C2 C2 C2 C3 C2 C2 C2 C3 C2 Bb1 C2 . .',
    'Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1 A1 Bb1 . .',
    'G1 G1 G2 G1 G1 G1 G2 G1 G1 G1 G2 G1 A1 G1 . .',
    'F1 F2 F1 F2 F1 F2 F1 F2 F1 F2 F1 F2 E1 F1 . .',
    'G1 G2 G1 G2 G1 G2 G1 G2 G1 G2 G1 G2 F1 G1 . .',
    'A1 A2 A1 A2 C#2 C#3 E2 E3 A2 G2 F2 E2 D2 C#2 B1 A1',
    'A1 . . . A1 . . . C#2 . . . E2 . . .',
  ],
  drums: [
    'K...S...K.K.S..H', 'K...S...K...S.HH', 'K...S...K.K.S..H', 'K..HS.H.K.S.S.OH',
    'K.HHS.HHK.K.S.HH', 'K.HHS.HHK.H.S.OH', 'K.HHS.HHK.K.S.HH', 'K.K.S.K.S.S.K.O.',
    'K.OHS.HHK.K.S.OH', 'K.OHS.HHK.K.S.OH', 'K.OHS.HHK.K.S.OH', 'K.S.K.S.S.S.K.O.',
    'K.OHS.HHK.K.S.OH', 'K.OHS.HHK.K.S.OH', 'K.OHS.HHK.K.S.OH', 'K.S.K.S.K.S.K...',
    'K..HS..HK..HS..H', 'K..HS..HK..HS..H', 'K..HS..HK..HS..H', 'K.H.S.H.K.S.S.O.',
    'K.HHS.HHK.K.S.HH', 'K.HHS.HHK.K.S.HH', 'K.K.S.K.S.S.S.O.', 'K...K...K...S...',
  ],
  stingers: {
    clear: [['D5', 0, 0.09], ['F5', 0.09, 0.09], ['A5', 0.18, 0.09], ['D6', 0.27, 0.22], ['A5', 0.50, 0.10], ['D6', 0.60, 0.48]],
    gameover: [['D5', 0, 0.16], ['C#5', 0.16, 0.16], ['C5', 0.32, 0.16], ['A4', 0.48, 0.20], ['F4', 0.68, 0.24], ['D4', 0.92, 0.55]],
  },
});

export const TRACKS = {
  pacman: TRACK_PACMAN,
  bomberman: TRACK_BOMBERMAN,
  arkanoid: TRACK_ARKANOID,
  asteroids: TRACK_ASTEROIDS,
  uridium: TRACK_URIDIUM,
  defender: TRACK_DEFENDER,
  missile: TRACK_MISSILE,
};

export class RetroMusicEngine {
  constructor(options = {}) {
    this.ctx = null;
    this.ownsCtx = false;
    this.musicGain = null;
    this.warmthFilter = null;
    this.limiter = null;
    this.echoSend = null;
    this.echoDelay = null;
    this.echoFilter = null;
    this.echoFeedback = null;
    this.echoWet = null;
    this.noiseBuffer = null;
    this.waves = null;

    this.prefKey = options.prefKey || MUSIC_PREF_KEY;
    this.defaultMuted = Boolean(options.defaultMuted);
    this.muted = this._loadMuted();
    this.paused = false;
    this.intensity = 0; // 0 = normal, 1 = tense/boss/escape
    this.playing = false;
    this.trackId = null;
    this.track = null;
    this.step = 0;
    this.nextNoteTime = 0;
    this.timerId = null;
    this.sessionToken = 0;
    this.activeNodes = new Set();
    this.hiddenPaused = false;
    this.disposed = false;

    this.normalGain = 0.21;
    this.pausedGain = 0.08;
    this.normalCutoff = 4200; // Slightly warmer-brighter ceiling to let band-limited 12.5% pulse & FM sparkle cleanly
    this.pausedCutoff = 600;
    this.intervalMs = 25;
    this.lookaheadSec = 0.12;

    this._onVisibility = () => {
      if (document.hidden) {
        this.hiddenPaused = true;
        this._clearTimer();
        this._killActiveNodes();
        this._flushEcho(true);
        this._syncBus(true);
      } else {
        this.hiddenPaused = false;
        this._syncBus(false);
        this._flushEcho(false);
        if (this.playing && !this.disposed && this.ctx && this.ctx.state === 'running') {
          this.nextNoteTime = this.ctx.currentTime + 0.05;
          this._ensureTimer();
        }
      }
    };
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  attachContext(ctx) {
    if (!ctx || this.disposed) return;
    if (this.ctx === ctx && this.musicGain) {
      if (this.ctx.state === 'suspended' && !this.hiddenPaused) {
        this.ctx.resume().catch(() => {});
      }
      this._syncBus(false);
      if (this.playing && !this.hiddenPaused) {
        this._ensureTimer();
      }
      return;
    }
    const wasPlaying = this.playing;
    this._killActiveNodes();
    this._clearTimer();
    this.ctx = ctx;
    this.ownsCtx = false;
    this._buildGraph();
    if (wasPlaying && !this.hiddenPaused) {
      this.nextNoteTime = this.ctx.currentTime + 0.04;
      this._updateEchoTempo();
      this._flushEcho(false);
      this._syncBus(false);
      this._ensureTimer();
    }
  }

  _ensureContext() {
    if (this.disposed) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.ownsCtx = true;
      this._buildGraph();
    }
    if (this.ctx.state === 'suspended' && !this.hiddenPaused) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _buildGraph() {
    const ctx = this.ctx;
    if (!ctx) return;

    this.waves = {
      pulse25: createPulseWave(ctx, 0.25, 24),
      pulse12: createPulseWave(ctx, 0.125, 24),
      warmBass: createWarmBassWave(ctx),
    };

    this.musicGain = ctx.createGain();
    this.warmthFilter = ctx.createBiquadFilter();
    this.warmthFilter.type = 'lowpass';
    this.warmthFilter.frequency.value = this.paused ? this.pausedCutoff : this.normalCutoff;
    this.warmthFilter.Q.value = 0.65;

    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -14;
    this.limiter.knee.value = 16;
    this.limiter.ratio.value = 6;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.12;

    this.musicGain.gain.value = this._targetGain();
    this.musicGain.connect(this.warmthFilter);
    this.warmthFilter.connect(this.limiter);
    this.limiter.connect(ctx.destination);

    // Tempo-synced dotted-8th echo send bus for lush retro-pop stereo width/space
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 1.0;

    this.echoDelay = ctx.createDelay(1.0);
    this.echoDelay.delayTime.value = 0.34;

    this.echoFilter = ctx.createBiquadFilter();
    this.echoFilter.type = 'lowpass';
    this.echoFilter.frequency.value = 2200;

    this.echoFeedback = ctx.createGain();
    this.echoFeedback.gain.value = 0.22;

    this.echoWet = ctx.createGain();
    this.echoWet.gain.value = 0.20;

    this.echoSend.connect(this.echoDelay);
    this.echoDelay.connect(this.echoFilter);
    this.echoFilter.connect(this.echoFeedback);
    this.echoFeedback.connect(this.echoDelay);
    this.echoFilter.connect(this.echoWet);
    this.echoWet.connect(this.musicGain);

    // Cached 1s white noise buffer for snare & hi-hat bursts
    const len = Math.max(1024, Math.floor(ctx.sampleRate * 1.0));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;
  }

  _updateEchoTempo() {
    if (!this.ctx || !this.echoDelay || !this.track) return;
    const bpm = this.track.bpm * (this.intensity ? this.track.intensityBpmMul : 1);
    const stepDur = 60 / bpm / 4;
    const dottedEighth = Math.max(0.15, Math.min(0.45, stepDur * 3));
    this.echoDelay.delayTime.setTargetAtTime(dottedEighth, this.ctx.currentTime, 0.04);
  }

  _flushEcho(mute) {
    if (!this.ctx || !this.echoWet || !this.echoFeedback) return;
    const now = this.ctx.currentTime;
    this.echoWet.gain.cancelScheduledValues(now);
    this.echoFeedback.gain.cancelScheduledValues(now);
    if (mute) {
      this.echoWet.gain.setValueAtTime(0, now);
      this.echoFeedback.gain.setValueAtTime(0, now);
    } else {
      this.echoWet.gain.setTargetAtTime(0.20, now, 0.04);
      this.echoFeedback.gain.setTargetAtTime(0.22, now, 0.04);
    }
  }

  _targetGain() {
    if (this.muted || this.hiddenPaused) return 0;
    return this.paused ? this.pausedGain : this.normalGain;
  }

  _syncBus(immediate = false) {
    if (!this.ctx || !this.musicGain || !this.warmthFilter) return;
    const now = this.ctx.currentTime;
    const g = this._targetGain();
    const f = this.paused ? this.pausedCutoff : this.normalCutoff;
    if (immediate) {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(g, now);
      this.warmthFilter.frequency.cancelScheduledValues(now);
      this.warmthFilter.frequency.setValueAtTime(f, now);
    } else {
      this.musicGain.gain.setTargetAtTime(g, now, 0.03);
      this.warmthFilter.frequency.setTargetAtTime(f, now, 0.05);
    }
  }

  _trackNode(node) {
    this.activeNodes.add(node);
    node.onended = () => {
      this.activeNodes.delete(node);
      try { node.disconnect(); } catch { /* ignore */ }
    };
    return node;
  }

  _killActiveNodes() {
    const nodes = Array.from(this.activeNodes);
    this.activeNodes.clear();
    for (const node of nodes) {
      node.onended = null;
      try { node.stop(); } catch { /* already stopped */ }
      try { node.disconnect(); } catch { /* ignore */ }
    }
  }

  _clearTimer() {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  _ensureTimer() {
    if (this.timerId !== null || !this.playing || this.hiddenPaused || this.disposed) return;
    const token = this.sessionToken;
    this.timerId = setInterval(() => {
      if (this.disposed || !this.playing || this.sessionToken !== token || this.hiddenPaused) {
        this._clearTimer();
        return;
      }
      this._schedulerTick(token);
    }, this.intervalMs);
  }

  _loadMuted() {
    try {
      const v = localStorage.getItem(this.prefKey);
      return v === null ? this.defaultMuted : v === '1';
    } catch {
      return this.defaultMuted;
    }
  }

  _saveMuted(muted) {
    try {
      localStorage.setItem(this.prefKey, muted ? '1' : '0');
    } catch {
      // ignore storage restrictions
    }
  }

  play(trackId, { restart = false } = {}) {
    if (this.disposed) return;
    const track = TRACKS[trackId];
    if (!track) return;

    this.muted = this._loadMuted();

    if (this.playing && this.trackId === trackId && !restart) {
      this._syncBus(false);
      this._flushEcho(false);
      this._ensureTimer();
      return;
    }

    this.stop();
    const ctx = this._ensureContext();
    if (!ctx) return;

    this.trackId = trackId;
    this.track = track;
    this.playing = true;
    this.paused = false;
    this.step = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;
    this._updateEchoTempo();
    this._flushEcho(false);
    this._syncBus(false);
    this._ensureTimer();
  }

  stop() {
    this.sessionToken++;
    this.playing = false;
    this._clearTimer();
    this._killActiveNodes();
    this._flushEcho(true);
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    this._syncBus(false);
  }

  setIntensity(level) {
    const next = level ? 1 : 0;
    if (next !== this.intensity) {
      this.intensity = next;
      this._updateEchoTempo();
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._saveMuted(this.muted);
    this._syncBus(false);
    return this.muted;
  }

  toggleMuted() {
    return this.setMuted(!this.muted);
  }

  playStinger(kind, trackId = this.trackId) {
    if (this.disposed) return;
    this.muted = getSavedMusicMuted();
    this.stop();
    if (this.muted || this.hiddenPaused) return;
    const track = TRACKS[trackId] || TRACKS.pacman;
    const seq = track?.stingers?.[kind];
    if (!seq) return;
    const ctx = this._ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    this._flushEcho(false);
    this._syncBus(true);
    const now = ctx.currentTime + 0.02;
    for (const [noteName, offset, dur] of seq) {
      const midi = noteToMidi(noteName);
      if (midi === null) continue;
      this._playLead(now + offset, { midi, scoop: false, accent: true }, dur, track.leadStyle, track.leadGain * 1.12, 0.24);
      this._playHarmony(now + offset, { midi: midi - 5, scoop: false, accent: false }, dur * 0.9, track.harmonyStyle, track.harmonyGain * 0.72, 0.14);
      this._playBass(now + offset, midi - 12, dur * 0.9, track.bassStyle, track.bassGain * 0.60);
    }
  }

  _schedulerTick(token) {
    const ctx = this.ctx;
    if (!ctx || !this.track || ctx.state !== 'running') return;
    if (this.muted || this.paused) {
      if (this.nextNoteTime < ctx.currentTime) {
        this.nextNoteTime = ctx.currentTime + 0.05;
      }
      return;
    }

    const bpm = this.track.bpm * (this.intensity ? this.track.intensityBpmMul : 1);
    const stepDur = 60 / bpm / 4;

    if (this.nextNoteTime < ctx.currentTime - 0.15) {
      this.nextNoteTime = ctx.currentTime + 0.02;
    }

    while (this.nextNoteTime < ctx.currentTime + this.lookaheadSec) {
      if (this.sessionToken !== token || !this.playing) return;
      const inBar = this.step % 16;
      const swingOffset = (inBar % 2 === 1) ? this.track.swing * stepDur : 0;
      this._scheduleStep(this.step, this.nextNoteTime + swingOffset, stepDur);
      this.step = (this.step + 1) % (this.track.bars * 16);
      this.nextNoteTime += stepDur;
    }
  }

  _scheduleStep(globalStep, time, stepDur) {
    const tr = this.track;
    const barIdx = Math.floor(globalStep / 16) % tr.bars;
    const inBar = globalStep % 16;
    const transpose = this.intensity ? tr.intensityTranspose : 0;

    // Channel 1: Expressive Retro-Pop Lead
    for (const ev of tr.leadBars[barIdx]) {
      if (ev.step === inBar) {
        const gate = ev.len > 1 ? 0.94 : 0.68;
        const dur = Math.max(0.055, ev.len * stepDur * gate);
        this._playLead(time, { ...ev, midi: ev.midi + transpose }, dur, tr.leadStyle, tr.leadGain, tr.echoSend);
      }
    }

    // Channel 2: Harmony / Counter-Melody / Broken-Chord Arps
    for (const ev of tr.harmonyBars[barIdx]) {
      if (ev.step === inBar) {
        const gate = ev.len > 1 ? 0.88 : 0.66;
        const dur = Math.max(0.045, ev.len * stepDur * gate);
        this._playHarmony(time, { ...ev, midi: ev.midi + transpose }, dur, tr.harmonyStyle, tr.harmonyGain, tr.echoSend * 0.78);
      }
    }

    // Channel 3: Funky Plucked Retro-Pop Bass
    for (const ev of tr.bassBars[barIdx]) {
      if (ev.step === inBar) {
        const gate = ev.len > 1 ? 0.84 : 0.72;
        const dur = Math.max(0.05, ev.len * stepDur * gate);
        const vel = ev.accent ? 1.18 : 1.0;
        this._playBass(time, ev.midi + transpose, dur, tr.bassStyle, tr.bassGain * vel);
      }
    }

    // Subtle Pocket Percussion Glue
    for (const ev of tr.drumBars[barIdx]) {
      if (ev.step === inBar) {
        this._playDrum(time, ev.type, tr.drumGain);
      }
    }
  }

  _playLead(time, ev, dur, style, baseGain, echoAmt) {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;

    const gainVal = baseGain * (ev.accent ? 1.22 : 1.0);
    const freq = midiToFreq(ev.midi);
    const startFreq = ev.scoop ? midiToFreq(ev.midi - 2) : freq;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainVal, time + (ev.accent ? 0.008 : 0.012));
    env.gain.setValueAtTime(gainVal * 0.82, time + Math.max(0.018, dur * 0.68));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.032);
    env.connect(this.musicGain);

    if (this.echoSend && echoAmt > 0) {
      const send = ctx.createGain();
      send.gain.value = echoAmt;
      env.connect(send);
      send.connect(this.echoSend);
    }

    if (style === 'fm') {
      // Silky 2-op City-Pop / Space-Pop glass-bell FM lead
      const car = this._trackNode(ctx.createOscillator());
      const mod = this._trackNode(ctx.createOscillator());
      const modGain = ctx.createGain();
      car.type = 'sine';
      mod.type = 'sine';
      car.frequency.setValueAtTime(startFreq, time);
      if (ev.scoop) car.frequency.exponentialRampToValueAtTime(freq, time + 0.028);
      mod.frequency.setValueAtTime(startFreq * 2, time);
      if (ev.scoop) mod.frequency.exponentialRampToValueAtTime(freq * 2, time + 0.028);
      modGain.gain.setValueAtTime(freq * (ev.accent ? 1.85 : 1.35), time);
      modGain.gain.exponentialRampToValueAtTime(freq * 0.18, time + Math.min(dur, 0.28));
      mod.connect(modGain);
      modGain.connect(car.frequency);
      car.connect(env);
      this._attachVibrato(car, time, dur);
      mod.start(time);
      car.start(time);
      mod.stop(time + dur + 0.04);
      car.stop(time + dur + 0.04);
      return;
    }

    const wave = this.waves?.pulse25 || null;
    const osc1 = this._trackNode(ctx.createOscillator());
    const osc2 = this._trackNode(ctx.createOscillator());
    const twinGain = ctx.createGain();
    if (wave) {
      osc1.setPeriodicWave(wave);
      osc2.setPeriodicWave(wave);
    } else {
      osc1.type = 'square';
      osc2.type = 'square';
    }
    osc1.frequency.setValueAtTime(startFreq, time);
    osc2.frequency.setValueAtTime(startFreq, time);
    if (ev.scoop) {
      osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.028);
      osc2.frequency.exponentialRampToValueAtTime(freq, time + 0.028);
    }
    osc1.detune.setValueAtTime(-5, time);
    osc2.detune.setValueAtTime(5, time);
    twinGain.gain.value = 0.52;

    if (style === 'brass') {
      // 80s Synth-Pop Brass Filter Envelope (900 Hz -> 3600 Hz punch!)
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(900, time);
      filt.frequency.exponentialRampToValueAtTime(ev.accent ? 3900 : 3200, time + 0.045);
      filt.frequency.exponentialRampToValueAtTime(1600, time + Math.max(0.08, dur));
      filt.Q.value = 1.6;
      osc1.connect(filt);
      osc2.connect(twinGain);
      twinGain.connect(filt);
      filt.connect(env);
    } else {
      osc1.connect(env);
      osc2.connect(twinGain);
      twinGain.connect(env);
    }

    this._attachVibrato(osc1, time, dur);
    this._attachVibrato(osc2, time, dur);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);
  }

  _playHarmony(time, ev, dur, style, baseGain, echoAmt) {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const freq = midiToFreq(ev.midi);
    const gainVal = baseGain * (ev.accent ? 1.18 : 1.0);

    const osc = this._trackNode(ctx.createOscillator());
    const wave = style === 'pulse25' ? this.waves?.pulse25 : this.waves?.pulse12;
    if (wave) osc.setPeriodicWave(wave);
    else osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime(2.5, time);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainVal, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.02);

    osc.connect(lp);
    lp.connect(env);
    env.connect(this.musicGain);

    if (this.echoSend && echoAmt > 0) {
      const send = ctx.createGain();
      send.gain.value = echoAmt;
      env.connect(send);
      send.connect(this.echoSend);
    }

    this._attachVibrato(osc, time, dur);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  _attachVibrato(osc, time, dur) {
    if (dur < 0.24 || !this.ctx) return;
    const lfo = this._trackNode(this.ctx.createOscillator());
    const lg = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.6, time);
    lg.gain.setValueAtTime(0, time);
    lg.gain.linearRampToValueAtTime(7.0, time + 0.09);
    lfo.connect(lg);
    lg.connect(osc.detune);
    lfo.start(time);
    lfo.stop(time + dur + 0.04);
  }

  _playBass(time, midi, dur, style, gainVal) {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    const freq = midiToFreq(midi);
    const osc = this._trackNode(ctx.createOscillator());
    if (style === 'saw') {
      osc.type = 'sawtooth';
    } else if (this.waves?.warmBass) {
      osc.setPeriodicWave(this.waves.warmBass);
    } else {
      osc.type = 'triangle';
    }
    osc.frequency.setValueAtTime(freq, time);

    // Funky retro-pop resonant pluck filter envelope (950 Hz -> 240 Hz)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(style === 'saw' ? 1050 : 880, time);
    lp.frequency.exponentialRampToValueAtTime(240, time + Math.min(0.085, dur * 0.85));
    lp.Q.value = 1.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainVal, time + 0.006);
    env.gain.setValueAtTime(gainVal * 0.78, time + Math.min(0.04, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.025);

    osc.connect(lp);
    lp.connect(env);
    env.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.035);
  }

  _playDrum(time, type, gainVal) {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;

    if (type === 'K') {
      const osc = this._trackNode(ctx.createOscillator());
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
      env.gain.setValueAtTime(gainVal * 1.25, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
      osc.connect(env);
      env.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.12);
      return;
    }

    if (!this.noiseBuffer) return;

    if (type === 'S') {
      const src = this._trackNode(ctx.createBufferSource());
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1850, time);
      bp.Q.value = 0.95;
      const env = ctx.createGain();
      env.gain.setValueAtTime(gainVal * 0.72, time);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);
      src.connect(bp);
      bp.connect(env);
      env.connect(this.musicGain);
      src.start(time, 0, 0.095);
      return;
    }

    // Airy Closed ('H') or Open ('O') Hi-Hat
    const dur = type === 'O' ? 0.095 : 0.030;
    const src = this._trackNode(ctx.createBufferSource());
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7600, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gainVal * (type === 'O' ? 0.34 : 0.22), time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(hp);
    hp.connect(env);
    env.connect(this.musicGain);
    src.start(time, 0, dur + 0.01);
  }

  getDebugState() {
    return {
      playing: this.playing,
      trackId: this.trackId,
      muted: this.muted,
      paused: this.paused,
      intensity: this.intensity,
      step: this.step,
      sessionToken: this.sessionToken,
      activeVoices: this.activeNodes.size,
      ctxState: this.ctx ? this.ctx.state : 'none',
    };
  }

  dispose() {
    this.disposed = true;
    this.stop();
    document.removeEventListener('visibilitychange', this._onVisibility);
    if (this.ownsCtx && this.ctx) {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.musicGain = null;
    this.warmthFilter = null;
    this.limiter = null;
    this.echoSend = null;
    this.echoDelay = null;
    this.echoFilter = null;
    this.echoFeedback = null;
    this.echoWet = null;
    this.noiseBuffer = null;
    this.waves = null;
  }
}
