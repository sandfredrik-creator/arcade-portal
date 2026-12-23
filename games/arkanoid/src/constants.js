// Authentic 1986 Taito Arkanoid constants, palettes, and rules

export const GRID_COLS = 11;
export const GRID_ROWS = 18; // Top brick zone rows
export const PLAYFIELD_W = 11.0; // Logical units (1 unit = 1 brick width)
export const PLAYFIELD_H = 16.2; // Logical units (classic tall arcade proportion)

export const BRICK_W = 1.0;
export const BRICK_H = 0.56;
export const BRICK_Z = 0.50; // 3D extruded brick height
export const TOP_WALL_OFFSET = 1.25; // Space above first brick row

export const VAUS_Y = 14.95; // Vaus center Y in logical units
export const VAUS_BASE_W = 2.05;
export const VAUS_EXPAND_W = 3.08; // 1.5x Expand
export const VAUS_H = 0.44;
export const VAUS_Z = 0.38;

export const BALL_RADIUS = 0.165;
export const BALL_Z = 0.28;
export const BALL_BASE_SPEED = 10.6; // Snappy 1986 arcade speed (logical units / sec)
export const BALL_MIN_SPEED = 7.0;
export const BALL_MAX_SPEED = 18.2;
export const BALL_ACCEL_DELAY = 6.0; // Seconds in play before speed ramps up
export const BALL_ACCEL_PER_SEC = 0.24; // Logical units/sec² acceleration after delay

export const CAPSULE_W = 0.86;
export const CAPSULE_H = 0.40;
export const CAPSULE_FALL_SPEED = 3.7;

export const LASER_SPEED = 24.0;
export const MAX_LASER_PAIRS = 2; // Original arcade cap: 2 pairs on screen

export const EXTRA_LIFE_FIRST = 20000;
export const EXTRA_LIFE_EVERY = 60000;

// Exact 1986 Taito Arkanoid brick catalog
export const BRICK_TYPES = {
  W: {
    id: 'W',
    name: 'White',
    points: 50,
    top: '#f4f7ff',
    topHi: '#ffffff',
    front: '#b9c6db',
    side: '#8c9bb5',
    rim: '#ffffff',
    glow: '#e4eeff',
    droppable: true,
  },
  O: {
    id: 'O',
    name: 'Orange',
    points: 60,
    top: '#ff8a1f',
    topHi: '#ffd089',
    front: '#c95308',
    side: '#923803',
    rim: '#ffb866',
    glow: '#ff7e1a',
    droppable: true,
  },
  C: {
    id: 'C',
    name: 'Cyan',
    points: 70,
    top: '#1fe8ff',
    topHi: '#b3fbff',
    front: '#009cb8',
    side: '#006a82',
    rim: '#8ef6ff',
    glow: '#00e5ff',
    droppable: true,
  },
  G: {
    id: 'G',
    name: 'Green',
    points: 80,
    top: '#32eb52',
    topHi: '#b3ffbe',
    front: '#129a2c',
    side: '#0a6c1d',
    rim: '#7dff93',
    glow: '#29f04c',
    droppable: true,
  },
  R: {
    id: 'R',
    name: 'Red',
    points: 90,
    top: '#ff3648',
    topHi: '#ff9ea7',
    front: '#b81424',
    side: '#7e0a15',
    rim: '#ff7582',
    glow: '#ff2438',
    droppable: true,
  },
  B: {
    id: 'B',
    name: 'Blue',
    points: 100,
    top: '#2e7bff',
    topHi: '#9ec5ff',
    front: '#1346b5',
    side: '#0a2d7d',
    rim: '#7ab0ff',
    glow: '#2b77ff',
    droppable: true,
  },
  M: {
    id: 'M',
    name: 'Magenta',
    points: 110,
    top: '#f447ff',
    topHi: '#ffbdff',
    front: '#a416b3',
    side: '#6d0c78',
    rim: '#ff94ff',
    glow: '#f03bff',
    droppable: true,
  },
  Y: {
    id: 'Y',
    name: 'Yellow',
    points: 120,
    top: '#ffe424',
    topHi: '#fff7ad',
    front: '#c79a06',
    side: '#8c6900',
    rim: '#fff078',
    glow: '#ffe119',
    droppable: true,
  },
  S: {
    id: 'S',
    name: 'Silver',
    points: 50, // Multiplied by current round number
    top: '#c7d2e0',
    topHi: '#f4f8ff',
    front: '#7b899c',
    side: '#515e70',
    rim: '#e8f0fa',
    glow: '#d8e6f8',
    silver: true,
    droppable: false, // Authentic: Silver bricks never drop capsules
  },
  D: {
    id: 'D',
    name: 'Gold',
    points: 0,
    top: '#ffcf38',
    topHi: '#fff4b5',
    front: '#b8820b',
    side: '#7d5403',
    rim: '#ffe885',
    glow: '#ffd242',
    gold: true,
    indestructible: true,
    droppable: false, // Authentic: Gold bricks never drop capsules
  },
};

// Exact 7 original 1986 Taito Arkanoid power-up capsules
export const CAPSULES = {
  S: {
    id: 'S',
    name: 'SLOW',
    desc: 'Slows energy ball',
    body: '#ff8a1f',
    hi: '#ffd7a1',
    dark: '#a84200',
    glow: '#ff9024',
    weight: 18,
  },
  C: {
    id: 'C',
    name: 'CATCH',
    desc: 'Magnetic catch & aim',
    body: '#29de4e',
    hi: '#b5ffc3',
    dark: '#0c7c24',
    glow: '#32f25b',
    weight: 18,
  },
  E: {
    id: 'E',
    name: 'EXPAND',
    desc: 'Widens Vaus craft',
    body: '#2c7eff',
    hi: '#a8ceff',
    dark: '#0f3c9c',
    glow: '#3d8bff',
    weight: 22,
  },
  L: {
    id: 'L',
    name: 'LASER',
    desc: 'Twin laser cannons',
    body: '#ff3044',
    hi: '#ffadb5',
    dark: '#9c0d1c',
    glow: '#ff384c',
    weight: 19,
  },
  D: {
    id: 'D',
    name: 'DISRUPT',
    desc: 'Splits ball into 3',
    body: '#16e2ff',
    hi: '#b8faff',
    dark: '#007d94',
    glow: '#24ebff',
    weight: 17,
  },
  B: {
    id: 'B',
    name: 'BREAK',
    desc: 'Opens right warp gate',
    body: '#f042ff',
    hi: '#ffc2ff',
    dark: '#8c0f99',
    glow: '#f454ff',
    weight: 6,
  },
  P: {
    id: 'P',
    name: 'PLAYER',
    desc: 'Extra Vaus (1-UP)',
    body: '#c8d4e3',
    hi: '#ffffff',
    dark: '#677487',
    glow: '#e4eefc',
    weight: 5,
  },
};

// Classic 4 Arkanoid arena floor themes (cycle across rounds)
export const ARENA_THEMES = [
  {
    name: 'Cobalt Hex',
    floorA: '#0b2259',
    floorB: '#081a45',
    line: '#1b479e',
    accent: '#2f72e0',
    pattern: 'hex',
  },
  {
    name: 'Emerald Matrix',
    floorA: '#083834',
    floorB: '#052926',
    line: '#136b63',
    accent: '#23a699',
    pattern: 'circuit',
  },
  {
    name: 'Crimson Forge',
    floorA: '#3e0e25',
    floorB: '#2d081a',
    line: '#731e46',
    accent: '#b5316c',
    pattern: 'diamonds',
  },
  {
    name: 'Indigo Vault',
    floorA: '#1d144f',
    floorB: '#140d3a',
    line: '#402c99',
    accent: '#684be0',
    pattern: 'honeycomb',
  },
];
