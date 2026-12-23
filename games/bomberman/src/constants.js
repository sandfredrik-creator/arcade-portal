// Classic Isometric 3D Bomberman constants, grid dimensions, power-ups, and roster

export const BM_COLS = 15;
export const BM_ROWS = 13;

export const BM_TILE = {
  EMPTY: 0,
  HARD: 1,
  SOFT: 2,
};

export const BM_DIR = {
  NONE: { x: 0, y: 0, name: 'none' },
  UP: { x: 0, y: -1, name: 'up' },
  DOWN: { x: 0, y: 1, name: 'down' },
  LEFT: { x: -1, y: 0, name: 'left' },
  RIGHT: { x: 1, y: 0, name: 'right' },
};

export const BM_DIRS = [BM_DIR.UP, BM_DIR.DOWN, BM_DIR.LEFT, BM_DIR.RIGHT];

export const BM_STATE = {
  ATTRACT: 'ATTRACT',       // Live silent AI battle preview until player starts
  ROUND_INTRO: 'ROUND_INTRO',
  PLAYING: 'PLAYING',
  ROUND_OVER: 'ROUND_OVER',
  MATCH_OVER: 'MATCH_OVER',
  STAGE_CLEAR: 'STAGE_CLEAR',
  CONTINUE_PROMPT: 'CONTINUE_PROMPT',
  GAME_OVER: 'GAME_OVER',
  PAUSED: 'PAUSED',
};

export const POWERUP = {
  BOMB: 'bomb',
  FIRE: 'fire',
  SPEED: 'speed',
  KICK: 'kick',
  REMOTE: 'remote',
  PIERCE: 'pierce',
  SKULL: 'skull',
};

export const POWERUP_META = {
  [POWERUP.BOMB]: { label: '+BOMB', color: '#3b82ff', badge: 'B', weight: 28 },
  [POWERUP.FIRE]: { label: '+FIRE', color: '#ff6a1a', badge: 'F', weight: 28 },
  [POWERUP.SPEED]: { label: 'SPEED', color: '#24e8ff', badge: 'S', weight: 20 },
  [POWERUP.KICK]: { label: 'KICK', color: '#38e66d', badge: 'K', weight: 10 },
  [POWERUP.REMOTE]: { label: 'REMOTE', color: '#ff3d77', badge: 'R', weight: 6 },
  [POWERUP.PIERCE]: { label: 'PIERCE', color: '#ffd829', badge: 'P', weight: 5 },
  [POWERUP.SKULL]: { label: 'SKULL!', color: '#b44cff', badge: '☠', weight: 4 },
};

export const SKULL_CURSES = ['SLOW', 'TURBO', 'AUTOBOMB', 'REVERSE'];

export const PLAYER_ROSTER = [
  {
    id: 'p1',
    name: 'WHITE',
    bodyColor: '#f4f7ff',
    accentColor: '#2a7bff',
    visorColor: '#1ee8ff',
    antennaColor: '#ff4286',
    spawn: { x: 1, y: 1 },
    isHuman: true,
  },
  {
    id: 'ai1',
    name: 'RED',
    bodyColor: '#ff3442',
    accentColor: '#261428',
    visorColor: '#ffe038',
    antennaColor: '#ffca28',
    spawn: { x: BM_COLS - 2, y: BM_ROWS - 2 },
    isHuman: false,
  },
  {
    id: 'ai2',
    name: 'BLUE',
    bodyColor: '#2474ff',
    accentColor: '#101d4a',
    visorColor: '#76ff9e',
    antennaColor: '#3ceeff',
    spawn: { x: BM_COLS - 2, y: 1 },
    isHuman: false,
  },
  {
    id: 'ai3',
    name: 'GOLD',
    bodyColor: '#ffbe1a',
    accentColor: '#3b2008',
    visorColor: '#ff5268',
    antennaColor: '#fff275',
    spawn: { x: 1, y: BM_ROWS - 2 },
    isHuman: false,
  },
];

export const MONSTER_TYPES = {
  balloom: {
    id: 'balloom',
    name: 'BALLOOM',
    color: '#ff7a29',
    speed: 2.35,
    points: 100,
    chaseChance: 0.15,
  },
  onil: {
    id: 'onil',
    name: 'ONIL',
    color: '#3c9aff',
    speed: 3.15,
    points: 200,
    chaseChance: 0.55,
  },
  minvo: {
    id: 'minvo',
    name: 'MINVO',
    color: '#ff3666',
    speed: 3.85,
    points: 400,
    chaseChance: 0.82,
  },
};

export const BATTLE_WINS_TARGET = 3;
export const BATTLE_ROUND_SECONDS = 120;
export const SUDDEN_DEATH_SECONDS = 32;
export const BOMB_FUSE_TIME = 2.35;
export const REMOTE_SAFETY_FUSE = 6.0;
export const FLAME_DURATION = 0.48;
export const FLAME_LETHAL_TIME = 0.34;
export const BOMB_SLIDE_SPEED = 11.5;
