// MISSILE COMMAND — Tactical Cyber-Dusk 2.5D Constants, Biomes & Balance

export const WORLD_W = 1200;
export const WORLD_H = 760;
export const GROUND_Y = 668;
export const MIN_TARGET_Y = 64;
export const MAX_TARGET_Y = 626;

export const SILO_MAX_AMMO = 10;

// Classic 1980 asymmetric battery balance: Center (DELTA) launches fastest ABMs!
export const SILO_CONFIGS = [
  { id: 0, code: 'ALPHA', keyHint: '1', x: 104, y: GROUND_Y - 12, speed: 540, color: '#3ee8ff' },
  { id: 1, code: 'DELTA', keyHint: '2', x: 600, y: GROUND_Y - 16, speed: 840, color: '#2eff8a' },
  { id: 2, code: 'OMEGA', keyHint: '3', x: 1096, y: GROUND_Y - 12, speed: 540, color: '#3ee8ff' },
];

export const CITY_XS = [228, 336, 444, 756, 864, 972];
export const CITY_NAMES = ['ALPHA-1', 'VERDANT', 'HELIOS', 'AEGIS', 'ORION', 'CITADEL'];

// Classic explosion radii & timing (generous & crisp for high-skill play!)
export const ABM_MAX_RADIUS = 64;
export const CHAIN_MAX_RADIUS = 52;
export const CITY_BLAST_RADIUS = 72;
export const EXPLOSION_GROW = 0.52;
export const EXPLOSION_HOLD = 0.24;
export const EXPLOSION_FADE = 0.44;

// Authentic 1980 scoring + wave multiplier progression
export const SCORE_ICBM = 25;
export const SCORE_BOMBER = 100;
export const SCORE_SAT = 100;
export const SCORE_SMART = 125;
export const SCORE_BONUS_MISSILE = 5;
export const SCORE_BONUS_CITY = 100;
export const BONUS_CITY_EVERY = 10000;
export const WAVE_MULTIPLIERS = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6];

export function getWaveMultiplier(wave) {
  const idx = Math.min(WAVE_MULTIPLIERS.length - 1, Math.max(0, wave - 1));
  return WAVE_MULTIPLIERS[idx];
}

// 5 Tactical Cyber-Dusk atmospheric sky biomes (shift every wave!)
export const BIOMES = [
  {
    name: 'TACTICAL DUSK',
    skyTop: '#030816',
    skyMid: '#081a30',
    skyLow: '#112f48',
    horizonGlow: 'rgba(46, 255, 138, 0.22)',
    radarColor: '46, 255, 138',
    ridgeFar: '#0a1626',
    ridgeNear: '#102438',
    ridgeEdge: '#2eff8a',
    groundTop: '#162c42',
    groundBot: '#070f1a',
    cityAccent: '#3ee8ff',
    windowColor: '#a8ffdc',
    icbmTrail: 'rgba(255, 108, 72, 0.92)',
    icbmCore: '#fff3d1',
  },
  {
    name: 'MIDNIGHT NORAD',
    skyTop: '#020512',
    skyMid: '#0a1233',
    skyLow: '#192252',
    horizonGlow: 'rgba(62, 232, 255, 0.24)',
    radarColor: '62, 232, 255',
    ridgeFar: '#0c112a',
    ridgeNear: '#161e42',
    ridgeEdge: '#3ee8ff',
    groundTop: '#1b244a',
    groundBot: '#070b1c',
    cityAccent: '#63d8ff',
    windowColor: '#d9f5ff',
    icbmTrail: 'rgba(255, 168, 48, 0.94)',
    icbmCore: '#fff8d9',
  },
  {
    name: 'CRIMSON ALERT',
    skyTop: '#12040a',
    skyMid: '#2b0918',
    skyLow: '#541428',
    horizonGlow: 'rgba(255, 82, 108, 0.28)',
    radarColor: '255, 120, 96',
    ridgeFar: '#1f0912',
    ridgeNear: '#33101d',
    ridgeEdge: '#ff6a78',
    groundTop: '#3b1523',
    groundBot: '#11040a',
    cityAccent: '#ffae42',
    windowColor: '#ffe4a8',
    icbmTrail: 'rgba(255, 224, 92, 0.94)',
    icbmCore: '#ffffff',
  },
  {
    name: 'ION STORM',
    skyTop: '#070417',
    skyMid: '#180c3b',
    skyLow: '#2b165e',
    horizonGlow: 'rgba(232, 92, 255, 0.26)',
    radarColor: '200, 120, 255',
    ridgeFar: '#150b2f',
    ridgeNear: '#23134a',
    ridgeEdge: '#d96bff',
    groundTop: '#2b1a54',
    groundBot: '#0b051b',
    cityAccent: '#48f2ff',
    windowColor: '#f3d4ff',
    icbmTrail: 'rgba(255, 86, 152, 0.94)',
    icbmCore: '#fff0f7',
  },
  {
    name: 'ORBITAL DAWN',
    skyTop: '#050b18',
    skyMid: '#0d2638',
    skyLow: '#2f424a',
    horizonGlow: 'rgba(255, 200, 92, 0.26)',
    radarColor: '112, 255, 184',
    ridgeFar: '#0d1924',
    ridgeNear: '#172a36',
    ridgeEdge: '#ffc85c',
    groundTop: '#213640',
    groundBot: '#081117',
    cityAccent: '#ffcf5c',
    windowColor: '#e8fff2',
    icbmTrail: 'rgba(255, 102, 122, 0.94)',
    icbmCore: '#fff7de',
  },
];

// Deterministic skyline footprints for the 6 sculpted 2.5D cities
export const CITY_TOWERS = [
  [[-36, 20, 12], [-22, 34, 13], [-6, 48, 15], [11, 30, 12], [25, 22, 11]],
  [[-35, 26, 12], [-19, 44, 14], [-3, 32, 12], [11, 50, 14], [27, 20, 10]],
  [[-34, 18, 11], [-21, 36, 13], [-5, 52, 16], [13, 38, 12], [26, 24, 11]],
  [[-35, 28, 12], [-20, 42, 14], [-3, 46, 14], [13, 28, 12], [27, 32, 10]],
  [[-36, 22, 12], [-22, 48, 14], [-5, 36, 13], [10, 44, 13], [25, 24, 11]],
  [[-34, 30, 12], [-19, 38, 13], [-3, 54, 15], [14, 36, 12], [27, 22, 10]],
];
