// Core Constants, Physics & Progressive Alien Worlds for 06 DEFENDER
// True to Williams 1981 Defender with modernized directional flight & 2.5D neon-chrome visuals!

export const WORLD_W = 4800;          // Seamless wrap-around cylindrical planet circumference
export const VIEW_H = 540;            // Logical viewport height (width adapts dynamically to aspect ratio)
export const SCANNER_H = 66;          // Reserved top band for unified HUD + overhead wrap-around radar scanner
export const PLAY_TOP = 88;           // Upper flight ceiling below scanner
export const PLAY_BOTTOM = VIEW_H - 18;
export const TERRAIN_SEGMENTS = 96;   // 96 segments * 50px = 4800px world
export const TERRAIN_STEP = WORLD_W / TERRAIN_SEGMENTS;

export const HIGH_SCORE_KEY = 'iso_defender_hiscore_v1';
export const BONUS_STEP = 10000;      // Classic Williams 10,000 pt extra ship + smart bomb!

export const SHIP = {
  MAX_SPEED_X: 760,
  ACCEL_X: 1580,
  BRAKE_X: 2550,
  FLIP_SPEED_THRESHOLD: 95, // Speed at which braking cleanly flips facing to the opposite direction
  COAST_DRAG_X: 0.990,      // Low space drag so releasing Left/Right glides smoothly!
  SPEED_Y: 325,
  FIRE_INTERVAL: 0.10,
  LASER_SPEED: 1680,
  LASER_LENGTH: 155,
  LASER_LIFE: 0.42,
  RADIUS: 14,
  INVULN_TIME: 2.3,
  RESPAWN_DELAY: 2.0,
  HYPERSPACE_COOLDOWN: 1.4,
  START_LIVES: 3,
  START_BOMBS: 3,
  MAX_BOMBS: 6,
};

export const SCORES = {
  LANDER: 150,
  MUTANT: 150,
  BOMBER: 250,
  POD: 1000,
  SWARMER: 150,
  BAITER: 200,
  HUMANOID_DROP_SAFE: 250,
  HUMANOID_CATCH: 500,
  HUMANOID_LANDED: 500,
  WAVE_HUMANOID_BONUS: 500,
};

// Shortest signed horizontal delta on the cylindrical wrap-around planet (-WORLD_W/2 .. +WORLD_W/2)
export function wrapX(x) {
  let r = x % WORLD_W;
  if (r < 0) r += WORLD_W;
  return r;
}

export function deltaX(fromX, toX) {
  let d = wrapX(toX) - wrapX(fromX);
  if (d > WORLD_W * 0.5) d -= WORLD_W;
  else if (d < -WORLD_W * 0.5) d += WORLD_W;
  return d;
}

// 5 Distinct Modernized 2.5D Neon-Chrome Alien Planet Worlds!
export const WORLDS = [
  {
    id: 'ember_ridge',
    name: 'EMBER RIDGE',
    skyTop: '#040614',
    skyBot: '#130924',
    nebulaA: 'rgba(110, 38, 190, 0.22)',
    nebulaB: 'rgba(255, 115, 38, 0.14)',
    farRidge: '#241438',
    ridgeStroke: '#ff9a2e',
    ridgeGlow: 'rgba(255, 145, 38, 0.65)',
    facetLight: '#6b341c',
    facetDark: '#261214',
    strata: 'rgba(255, 155, 62, 0.16)',
    moonCol: '#ff7a3d',
  },
  {
    id: 'cobalt_canyon',
    name: 'COBALT CANYON',
    skyTop: '#030816',
    skyBot: '#091b33',
    nebulaA: 'rgba(32, 160, 255, 0.20)',
    nebulaB: 'rgba(92, 62, 255, 0.16)',
    farRidge: '#102442',
    ridgeStroke: '#3ee8ff',
    ridgeGlow: 'rgba(62, 232, 255, 0.65)',
    facetLight: '#1c4d70',
    facetDark: '#0c1d30',
    strata: 'rgba(62, 232, 255, 0.16)',
    moonCol: '#4ef2ff',
  },
  {
    id: 'crimson_caldera',
    name: 'CRIMSON CALDERA',
    skyTop: '#0b030c',
    skyBot: '#240814',
    nebulaA: 'rgba(225, 38, 86, 0.20)',
    nebulaB: 'rgba(255, 168, 42, 0.12)',
    farRidge: '#36101e',
    ridgeStroke: '#ff4264',
    ridgeGlow: 'rgba(255, 66, 100, 0.68)',
    facetLight: '#691c2e',
    facetDark: '#240914',
    strata: 'rgba(255, 82, 112, 0.17)',
    moonCol: '#ff5272',
  },
  {
    id: 'emerald_matrix',
    name: 'EMERALD MATRIX',
    skyTop: '#030c0e',
    skyBot: '#08241d',
    nebulaA: 'rgba(36, 215, 128, 0.18)',
    nebulaB: 'rgba(52, 145, 255, 0.14)',
    farRidge: '#0e2e26',
    ridgeStroke: '#48ff94',
    ridgeGlow: 'rgba(72, 255, 148, 0.65)',
    facetLight: '#1c5942',
    facetDark: '#0a211a',
    strata: 'rgba(72, 255, 148, 0.15)',
    moonCol: '#66ffa8',
  },
  {
    id: 'omega_spire',
    name: 'OMEGA SPIRE',
    skyTop: '#070414',
    skyBot: '#1c0c30',
    nebulaA: 'rgba(218, 72, 255, 0.20)',
    nebulaB: 'rgba(255, 224, 62, 0.13)',
    farRidge: '#2a1242',
    ridgeStroke: '#e666ff',
    ridgeGlow: 'rgba(230, 102, 255, 0.68)',
    facetLight: '#582278',
    facetDark: '#1c0a2b',
    strata: 'rgba(232, 110, 255, 0.17)',
    moonCol: '#f08cff',
  },
];

export function getWaveSpec(waveNum) {
  const w = Math.max(1, waveNum);
  const world = WORLDS[(w - 1) % WORLDS.length];
  return {
    waveNum: w,
    world,
    landersTotal: Math.min(28, 10 + w * 2),
    bombersCount: w === 1 ? 2 : Math.min(8, 2 + w),
    podsCount: w === 1 ? 1 : Math.min(6, Math.floor(w * 0.9) + 1),
    landerSpeed: Math.min(185, 88 + w * 11),
    mutantSpeed: Math.min(310, 185 + w * 14),
    fireInterval: Math.max(0.85, 2.35 - w * 0.16),
    baiterDelay: Math.max(24, 42 - w * 2.2),
  };
}
