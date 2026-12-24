// MARBLE MADNESS — Constants, Physics Tuning & Authentic 1984 Atari Course Palettes

export const TILE_SIZE = 1.0;
export const MARBLE_RADIUS = 0.34;

export const PHYSICS = {
  GRAVITY: 26.0,
  SLOPE_GRAVITY: 19.5,
  INPUT_ACCEL: 24.0,
  TRACKBALL_IMPULSE: 0.055,
  MAX_SPEED: 13.5,
  GROUND_DRAG: 1.45,
  ICE_DRAG: 0.22,
  ICE_CONTROL: 0.42,
  AIR_CONTROL: 0.16,
  AIR_DRAG: 0.18,
  WALL_BOUNCE: 0.56,
  MARBLE_BOUNCE: 0.92,
  STEP_UP_TOLERANCE: 0.24,
  DIZZY_IMPACT_VY: 9.2,
  SHATTER_IMPACT_VY: 14.2,
  DIZZY_DURATION: 0.95,
  RESPAWN_DELAY: 1.15,
  RESPAWN_INVULN: 1.2,
  VOID_KILL_OFFSET: 5.5,
};

export const TILE_TYPES = {
  VOID: 0,
  NORMAL: 1,
  START: 2,
  GOAL: 3,
  ICE: 4,
  ACID: 5,
  WAVE: 6,
  CATAPULT: 7,
  VACUUM: 8,
  VANISH: 9,
  ARROW_X: 10,   // glowing arrow pointing +X (down-right)
  ARROW_Z: 11,   // glowing arrow pointing +Z (down-left)
  ARROW_NX: 12,  // glowing arrow pointing -X (up-left)
  ARROW_NZ: 13,  // glowing arrow pointing -Z (up-right)
  BUMPER: 14,    // raised pinball bumper block
};

export const SCORE = {
  TIME_BONUS_PER_SEC: 100,
  COURSE_CLEAR_BASE: 1000,
  ULTIMATE_CLEAR_BONUS: 10000,
  CLEAN_RUN_BONUS: 2000,
  RIVAL_WIN_BONUS: 1500,
  RIVAL_WIN_TIME: 5,
  CHECKPOINT_BONUS: 250,
  MAX_TIMER: 99,
  START_TIMER: 60,
};

export const HI_SCORE_KEY = 'iso_marble_hiscore_v1';

// Authentic 1984 Atari Games Marble Madness course palettes
// Each course has distinct Escher block shading: bright top checkerboard, sunlit left wall, shadowed right wall, sky backdrop
export const COURSE_PALETTES = [
  {
    // 1. PRACTICE — Iconic turquoise/teal & cream-white Escher courtyard
    name: 'PRACTICE',
    subtitle: 'MASTER THE TRACKBALL',
    timeBonus: 60,
    clearBonus: 1000,
    bgTop: '#061826',
    bgBottom: '#0a2a3f',
    skyColor: 0x071a2b,
    fogColor: 0x071a2b,
    tileA: '#64e5dc',
    tileB: '#46c7be',
    tileEdge: '#b8fff9',
    wallLeft: '#2b9c96',
    wallRight: '#165a5e',
    accent: '#ffe84d',
    ambient: 0x9ce8f0,
    sunColor: 0xfff8e8,
    musicTrack: 0,
  },
  {
    // 2. BEGINNER — Classic coral-rose, warm peach & lavender blocks
    name: 'BEGINNER',
    subtitle: 'WATCH THE WAVE & STEELIES',
    timeBonus: 45,
    clearBonus: 2000,
    bgTop: '#1c0c24',
    bgBottom: '#2d1438',
    skyColor: 0x1a0c24,
    fogColor: 0x1a0c24,
    tileA: '#f28d9e',
    tileB: '#d96c84',
    tileEdge: '#ffd2dc',
    wallLeft: '#9e476e',
    wallRight: '#5a2344',
    accent: '#66f5ff',
    ambient: 0xf4b6d2,
    sunColor: 0xfff0e4,
    musicTrack: 1,
  },
  {
    // 3. INTERMEDIATE — Royal cobalt blue, jade green & amber trim
    name: 'INTERMEDIATE',
    subtitle: 'CATAPULTS & MUNCHERS',
    timeBonus: 45,
    clearBonus: 3000,
    bgTop: '#07122a',
    bgBottom: '#10224a',
    skyColor: 0x08142e,
    fogColor: 0x08142e,
    tileA: '#5f9bff',
    tileB: '#447be0',
    tileEdge: '#b8d7ff',
    wallLeft: '#2a52a8',
    wallRight: '#152c66',
    accent: '#4eff9f',
    ambient: 0x9bc4ff,
    sunColor: 0xf2f7ff,
    musicTrack: 2,
  },
  {
    // 4. AERIAL — High-altitude sky azure, pearl white & sunlit gold
    name: 'AERIAL',
    subtitle: 'MIND THE VACUUM & SKYWALKS',
    timeBonus: 45,
    clearBonus: 4000,
    bgTop: '#0b2242',
    bgBottom: '#1d4878',
    skyColor: 0x0d2648,
    fogColor: 0x0d2648,
    tileA: '#e8effa',
    tileB: '#c5d7f2',
    tileEdge: '#ffffff',
    wallLeft: '#7ba4d8',
    wallRight: '#3c6296',
    accent: '#ffd84a',
    ambient: 0xcce2ff,
    sunColor: 0xfff9e0,
    musicTrack: 3,
  },
  {
    // 5. SILLY — Vibrant 80s pastel violet, mint & lemon Escher optical maze
    name: 'SILLY',
    subtitle: 'ESCHER STAIRS & SLINKIES',
    timeBonus: 50,
    clearBonus: 5000,
    bgTop: '#1a0a2e',
    bgBottom: '#321454',
    skyColor: 0x1b0b30,
    fogColor: 0x1b0b30,
    tileA: '#c48aff',
    tileB: '#9e62e6',
    tileEdge: '#ebd4ff',
    wallLeft: '#6a38b5',
    wallRight: '#3a1a70',
    accent: '#63ffb8',
    ambient: 0xdab8ff,
    sunColor: 0xfff2ff,
    musicTrack: 4,
  },
  {
    // 6. ULTIMATE — Dark obsidian steel, crimson trim & electric gold
    name: 'ULTIMATE',
    subtitle: 'THE FINAL GAUNTLET',
    timeBonus: 55,
    clearBonus: 10000,
    bgTop: '#14060b',
    bgBottom: '#260b14',
    skyColor: 0x12060b,
    fogColor: 0x12060b,
    tileA: '#6c7894',
    tileB: '#525d78',
    tileEdge: '#ff5272',
    wallLeft: '#353e56',
    wallRight: '#1a2030',
    accent: '#ff3d5e',
    ambient: 0xb8a0b8,
    sunColor: 0xffe4d6,
    musicTrack: 5,
  },
];
