// Authentic 1980 Namco Pac-Man constants, maze layout, level specs, and fruit table

export const COLS = 28;
export const ROWS = 31;

// Tile types
export const TILE = {
  VOID: 0,
  WALL: 1,
  EMPTY: 2,
  DOT: 3,
  POWER: 4,
  DOOR: 5,
  HOUSE: 6,
};

// Classic 28x31 arcade maze (240 dots + 4 power pellets = 244 total)
// Legend: # wall, . dot, o power pellet, - ghost house gate, ' ' corridor/void, H inside ghost house
export const CLASSIC_MAZE_ASCII = [
  '############################', // 00
  '#............##............#', // 01
  '#.####.#####.##.#####.####.#', // 02
  '#o####.#####.##.#####.####o#', // 03
  '#.####.#####.##.#####.####.#', // 04
  '#..........................#', // 05
  '#.####.##.########.##.####.#', // 06
  '#.####.##.########.##.####.#', // 07
  '#......##....##....##......#', // 08
  '######.##### ## #####.######', // 09
  '     #.##### ## #####.#     ', // 10
  '     #.##          ##.#     ', // 11
  '     #.## ###--### ##.#     ', // 12
  '######.## #HHHHHH# ##.######', // 13
  '      .   #HHHHHH#   .      ', // 14 (warp tunnel)
  '######.## #HHHHHH# ##.######', // 15
  '     #.## ######## ##.#     ', // 16
  '     #.##          ##.#     ', // 17 (fruit spawn at 13.5, 17)
  '     #.## ######## ##.#     ', // 18
  '######.## ######## ##.######', // 19
  '#............##............#', // 20
  '#.####.#####.##.#####.####.#', // 21
  '#.####.#####.##.#####.####.#', // 22
  '#o..##.......  .......##..o#', // 23 (Pac-Man spawn at 13.5, 23)
  '###.##.##.########.##.##.###', // 24
  '###.##.##.########.##.##.###', // 25
  '#......##....##....##......#', // 26
  '#.##########.##.##########.#', // 27
  '#.##########.##.##########.#', // 28
  '#..........................#', // 29
  '############################', // 30
];

export const DIR = {
  NONE: { x: 0, y: 0, name: 'none', idx: -1 },
  UP: { x: 0, y: -1, name: 'up', idx: 0 },
  LEFT: { x: -1, y: 0, name: 'left', idx: 1 },
  DOWN: { x: 0, y: 1, name: 'down', idx: 2 },
  RIGHT: { x: 1, y: 0, name: 'right', idx: 3 },
};

// Authentic arcade tie-breaking priority order for ghost pathfinding: UP > LEFT > DOWN > RIGHT
export const DIR_PRIORITY = [DIR.UP, DIR.LEFT, DIR.DOWN, DIR.RIGHT];

// Authentic arcade frightened-mode PRNG clockwise fallback order: UP > RIGHT > DOWN > LEFT
export const FRIGHT_CLOCKWISE_DIRS = [DIR.UP, DIR.RIGHT, DIR.DOWN, DIR.LEFT];

export function oppositeDir(d) {
  if (d === DIR.UP) return DIR.DOWN;
  if (d === DIR.DOWN) return DIR.UP;
  if (d === DIR.LEFT) return DIR.RIGHT;
  if (d === DIR.RIGHT) return DIR.LEFT;
  return DIR.NONE;
}

// 4 tiles where ghosts are prohibited from turning UP (authentic Namco rule)
export const NO_UP_TILES = new Set([
  '12,11',
  '15,11',
  '12,23',
  '15,23',
]);

export const TUNNEL_ROW = 14;
export const PACMAN_START = { x: 13.5, y: 23 };
export const FRUIT_POS = { x: 13.5, y: 17 };
export const HOUSE_EXIT = { x: 13.5, y: 11 };
export const HOUSE_CENTER = { x: 13.5, y: 14 };

export const GHOST_CONFIGS = [
  {
    id: 'blinky',
    name: 'BLINKY',
    nickname: 'SHADOW',
    color: '#ff2a2a',
    glowColor: 0xff2a2a,
    scatterTarget: { x: 25, y: -3 },
    startPos: { x: 13.5, y: 11 },
    homePos: { x: 13.5, y: 14 },
    startDir: DIR.LEFT,
    startInHouse: false,
    dotLimit: 0,
  },
  {
    id: 'pinky',
    name: 'PINKY',
    nickname: 'SPEEDY',
    color: '#ff88d1',
    glowColor: 0xff88d1,
    scatterTarget: { x: 2, y: -3 },
    startPos: { x: 13.5, y: 14 },
    homePos: { x: 13.5, y: 14 },
    startDir: DIR.DOWN,
    startInHouse: true,
    dotLimit: 0,
  },
  {
    id: 'inky',
    name: 'INKY',
    nickname: 'BASHFUL',
    color: '#1ef4ff',
    glowColor: 0x1ef4ff,
    scatterTarget: { x: 27, y: 31 },
    startPos: { x: 11.5, y: 14 },
    homePos: { x: 11.5, y: 14 },
    startDir: DIR.UP,
    startInHouse: true,
    dotLimit: 30,
  },
  {
    id: 'clyde',
    name: 'CLYDE',
    nickname: 'POKEY',
    color: '#ff9d2e',
    glowColor: 0xff9d2e,
    scatterTarget: { x: 0, y: 31 },
    startPos: { x: 15.5, y: 14 },
    homePos: { x: 15.5, y: 14 },
    startDir: DIR.UP,
    startInHouse: true,
    dotLimit: 60,
  },
];

// Authentic fruit progression table
export const FRUIT_TABLE = [
  { id: 'cherry', name: 'CHERRY', points: 100, color: '#ff2b4a' },
  { id: 'strawberry', name: 'STRAWBERRY', points: 300, color: '#ff425e' },
  { id: 'orange', name: 'ORANGE', points: 500, color: '#ff9624' },
  { id: 'orange', name: 'ORANGE', points: 500, color: '#ff9624' },
  { id: 'apple', name: 'APPLE', points: 700, color: '#ff3434' },
  { id: 'apple', name: 'APPLE', points: 700, color: '#ff3434' },
  { id: 'melon', name: 'MELON', points: 1000, color: '#45e662' },
  { id: 'melon', name: 'MELON', points: 1000, color: '#45e662' },
  { id: 'galaxian', name: 'GALAXIAN', points: 2000, color: '#3bc4ff' },
  { id: 'galaxian', name: 'GALAXIAN', points: 2000, color: '#3bc4ff' },
  { id: 'bell', name: 'BELL', points: 3000, color: '#ffd93b' },
  { id: 'bell', name: 'BELL', points: 3000, color: '#ffd93b' },
  { id: 'key', name: 'KEY', points: 5000, color: '#4be8ff' },
];

export function getFruitForLevel(level) {
  const idx = Math.min(level - 1, FRUIT_TABLE.length - 1);
  return FRUIT_TABLE[idx];
}

// Authentic 1980 Pac-Man Dossier personal ghost-house dot limits per level
export function getGhostHouseDotLimits(level) {
  if (level === 1) return { pinky: 0, inky: 30, clyde: 60 };
  if (level === 2) return { pinky: 0, inky: 0, clyde: 50 };
  return { pinky: 0, inky: 0, clyde: 0 };
}

// Authentic 1980 Pac-Man Dossier Cruise Elroy remaining-dot thresholds
function getElroyDots(level) {
  if (level === 1) return { elroy1Dots: 20, elroy2Dots: 10 };
  if (level === 2) return { elroy1Dots: 30, elroy2Dots: 15 };
  if (level <= 5) return { elroy1Dots: 40, elroy2Dots: 20 };
  if (level <= 8) return { elroy1Dots: 50, elroy2Dots: 25 };
  if (level <= 11) return { elroy1Dots: 60, elroy2Dots: 30 };
  if (level <= 14) return { elroy1Dots: 80, elroy2Dots: 40 };
  if (level <= 18) return { elroy1Dots: 100, elroy2Dots: 50 };
  return { elroy1Dots: 120, elroy2Dots: 60 };
}

// Base speed in tiles per second (100% arcade speed ~ 9.45 tiles/sec -> crisp 9.2 tiles/s feel)
export const BASE_SPEED = 9.2;

export function getLevelSpec(level) {
  const { elroy1Dots, elroy2Dots } = getElroyDots(level);
  if (level === 1) {
    return {
      pacSpeed: 0.80,
      pacFrightSpeed: 0.90,
      ghostSpeed: 0.75,
      ghostTunnelSpeed: 0.40,
      ghostFrightSpeed: 0.50,
      elroy1Dots,
      elroy1Speed: 0.80,
      elroy2Dots,
      elroy2Speed: 0.85,
      frightTime: 6.0,
      frightFlashes: 5,
      scatterChase: [7, 20, 7, 20, 5, 20, 5, Infinity],
    };
  }
  if (level >= 2 && level <= 4) {
    const frightTimes = { 2: 5.0, 3: 4.0, 4: 3.0 };
    return {
      pacSpeed: 0.90,
      pacFrightSpeed: 0.95,
      ghostSpeed: 0.85,
      ghostTunnelSpeed: 0.45,
      ghostFrightSpeed: 0.55,
      elroy1Dots,
      elroy1Speed: 0.90,
      elroy2Dots,
      elroy2Speed: 0.95,
      frightTime: frightTimes[level],
      frightFlashes: 5,
      scatterChase: [7, 20, 7, 20, 5, 1033, 0.02, Infinity],
    };
  }
  const frightByLevel = { 5: 2.0, 6: 5.0, 7: 2.0, 8: 2.0, 9: 1.0, 10: 5.0, 11: 2.0, 12: 1.0, 13: 1.0, 14: 3.0, 15: 1.0, 16: 1.0, 17: 0.0, 18: 1.0 };
  const frightTime = level >= 19 ? 0.0 : (frightByLevel[level] ?? 1.0);
  return {
    pacSpeed: level >= 21 ? 0.90 : 1.0,
    pacFrightSpeed: 1.0,
    ghostSpeed: 0.95,
    ghostTunnelSpeed: 0.50,
    ghostFrightSpeed: 0.60,
    elroy1Dots,
    elroy1Speed: 1.0,
    elroy2Dots,
    elroy2Speed: 1.05,
    frightTime,
    frightFlashes: frightTime > 1.5 ? 5 : 3,
    scatterChase: [5, 20, 5, 20, 5, 1037, 0.02, Infinity],
  };
}

export const SCORE = {
  DOT: 10,
  POWER: 50,
  GHOST_BASE: 200,
  JUMP_BONUS: 50,
  EXTRA_LIFE: 10000,
};

export const GAME_STATE = {
  TITLE: 'TITLE',
  READY: 'READY',
  PLAYING: 'PLAYING',
  GHOST_EATEN_PAUSE: 'GHOST_EATEN_PAUSE',
  DYING: 'DYING',
  LEVEL_CLEAR: 'LEVEL_CLEAR',
  GAME_OVER: 'GAME_OVER',
  PAUSED: 'PAUSED',
};
