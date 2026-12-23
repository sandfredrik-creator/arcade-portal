// Constants, tuning & 6 deep-space sector themes for ISO ASTEROIDS 3D

export const AST_W = 32;
export const AST_H = 22;
export const AST_HALF_W = AST_W * 0.5;
export const AST_HALF_H = AST_H * 0.5;

export const AST_STATE = {
  ATTRACT: 'attract',
  WAVE_INTRO: 'wave_intro',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAME_OVER: 'game_over',
};

export const AST_SIZE = {
  LARGE: 'large',
  MEDIUM: 'medium',
  SMALL: 'small',
};

export const AST_RADIUS = {
  [AST_SIZE.LARGE]: 1.42,
  [AST_SIZE.MEDIUM]: 0.88,
  [AST_SIZE.SMALL]: 0.50,
};

export const AST_POINTS = {
  [AST_SIZE.LARGE]: 20,
  [AST_SIZE.MEDIUM]: 50,
  [AST_SIZE.SMALL]: 100,
};

export const UFO_TYPE = {
  LARGE: 'large',
  SMALL: 'small',
};

export const UFO_SPEC = {
  [UFO_TYPE.LARGE]: { radius: 0.92, speed: 4.4, points: 200, fireInterval: 1.55, aimSpread: 0.65 },
  [UFO_TYPE.SMALL]: { radius: 0.58, speed: 6.2, points: 1000, fireInterval: 1.12, aimSpread: 0.14 },
};

export const SHIP_SPEC = {
  RADIUS: 0.58,
  TURN_SPEED: 4.4,     // rad/s
  THRUST_ACCEL: 17.5,  // units/s^2
  MAX_SPEED: 14.5,
  DRAG: 1.0,           // Pure zero-G inertia: ship retains velocity until counter-thrust!
  FIRE_COOLDOWN: 0.16,
  MAX_BULLETS: 5,
  BULLET_SPEED: 25.5,
  BULLET_LIFE: 1.45,
  RESPAWN_DELAY: 2.35,
  GAME_OVER_DELAY: 2.35,
  INVULN_TIME: 2.6,
  HYPERSPACE_COOLDOWN: 2.2,
};

export const EXTRA_LIFE_STEP = 10000;

export const AST_HIGH_SCORE_KEY = 'iso_asteroids_3d_highscore_v1';

// 6 Deep-Space Isometric Sector Themes (matching the 6-world variety of Pac-Man & Bomberman!)
export const AST_THEMES = [
  {
    id: 'neon',
    name: 'NEON SECTOR',
    shortLabel: 'NEON',
    bgHex: 0x040714,
    fogDensity: 0.011,
    ambientHex: 0x4f6ec8,
    ambientIntensity: 0.95,
    dirHex: 0xd8ecff,
    dirIntensity: 1.45,
    gridLine: 'rgba(62, 180, 255, 0.22)',
    gridNode: 'rgba(232, 92, 255, 0.45)',
    borderHex: 0xe85cff,
    borderEmissive: 0xb024d4,
    rockBase: '#8a9bb8',
    rockCrater: '#425270',
    rockVein: '#5ce8ff',
    rockColorHex: 0x8ea6cc,
    rockEmissiveHex: 0x162448,
    rockEdgeHex: 0x62e8ff,
    starColor: 0x9ac8ff,
  },
  {
    id: 'crystal',
    name: 'CRYO BELT',
    shortLabel: 'CRYO',
    bgHex: 0x051122,
    fogDensity: 0.011,
    ambientHex: 0x7bc2ff,
    ambientIntensity: 1.05,
    dirHex: 0xe8f7ff,
    dirIntensity: 1.5,
    gridLine: 'rgba(130, 224, 255, 0.24)',
    gridNode: 'rgba(210, 248, 255, 0.52)',
    borderHex: 0x62f2ff,
    borderEmissive: 0x18a8d4,
    rockBase: '#a8dcff',
    rockCrater: '#4d82b0',
    rockVein: '#ffffff',
    rockColorHex: 0x9cd8ff,
    rockEmissiveHex: 0x16426e,
    rockEdgeHex: 0xd8f8ff,
    starColor: 0xd8f4ff,
  },
  {
    id: 'magma',
    name: 'SOLAR FLARE',
    shortLabel: 'SOLAR',
    bgHex: 0x140606,
    fogDensity: 0.012,
    ambientHex: 0xc96844,
    ambientIntensity: 0.95,
    dirHex: 0xffd6b0,
    dirIntensity: 1.5,
    gridLine: 'rgba(255, 118, 48, 0.24)',
    gridNode: 'rgba(255, 210, 72, 0.48)',
    borderHex: 0xff7024,
    borderEmissive: 0xc83400,
    rockBase: '#78635e',
    rockCrater: '#331e18',
    rockVein: '#ff7a24',
    rockColorHex: 0x94766c,
    rockEmissiveHex: 0x3b1206,
    rockEdgeHex: 0xff8a30,
    starColor: 0xffb878,
  },
  {
    id: 'cyber',
    name: 'CYBER MATRIX',
    shortLabel: 'CYBER',
    bgHex: 0x040e10,
    fogDensity: 0.011,
    ambientHex: 0x4db8a6,
    ambientIntensity: 0.95,
    dirHex: 0xd4fff6,
    dirIntensity: 1.4,
    gridLine: 'rgba(0, 240, 181, 0.24)',
    gridNode: 'rgba(84, 255, 210, 0.5)',
    borderHex: 0x00f0b5,
    borderEmissive: 0x009e78,
    rockBase: '#6f8e94',
    rockCrater: '#263c42',
    rockVein: '#00ffd0',
    rockColorHex: 0x7da4ab,
    rockEmissiveHex: 0x0c3438,
    rockEdgeHex: 0x26ffd2,
    starColor: 0x7effe4,
  },
  {
    id: 'relic',
    name: 'GOLD NEBULA',
    shortLabel: 'GOLD',
    bgHex: 0x0e0a04,
    fogDensity: 0.011,
    ambientHex: 0xc29e58,
    ambientIntensity: 1.0,
    dirHex: 0xfff0c8,
    dirIntensity: 1.5,
    gridLine: 'rgba(255, 212, 72, 0.22)',
    gridNode: 'rgba(255, 240, 150, 0.48)',
    borderHex: 0xffd638,
    borderEmissive: 0xa87600,
    rockBase: '#b8a074',
    rockCrater: '#594624',
    rockVein: '#ffe466',
    rockColorHex: 0xc7ae7c,
    rockEmissiveHex: 0x382808,
    rockEdgeHex: 0xffe466,
    starColor: 0xffe9a6,
  },
  {
    id: 'void',
    name: 'HYPER VOID',
    shortLabel: 'VOID',
    bgHex: 0x0b0416,
    fogDensity: 0.011,
    ambientHex: 0x9b58d8,
    ambientIntensity: 0.98,
    dirHex: 0xf0d8ff,
    dirIntensity: 1.45,
    gridLine: 'rgba(216, 86, 255, 0.25)',
    gridNode: 'rgba(110, 240, 255, 0.52)',
    borderHex: 0xff48e0,
    borderEmissive: 0xa814b8,
    rockBase: '#8f72ad',
    rockCrater: '#3b2454',
    rockVein: '#ff6eff',
    rockColorHex: 0x9b7cc0,
    rockEmissiveHex: 0x2c0e4a,
    rockEdgeHex: 0xff70ff,
    starColor: 0xe6a8ff,
  },
];

export function getAstThemeForWave(wave) {
  return AST_THEMES[(Math.max(1, wave) - 1) % AST_THEMES.length];
}
