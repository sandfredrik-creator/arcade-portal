// Core constants, tuning & 6 metallic Dreadnought definitions for URIDIUM

export const VIEW_H = 540;          // Logical vertical playfield units (scales cleanly to any aspect ratio)
export const DECK_TOP = 112;        // Top edge of dreadnought hull in world Y
export const DECK_BOTTOM = 456;     // Bottom edge of dreadnought hull in world Y
export const DECK_H = DECK_BOTTOM - DECK_TOP; // 344px deck height
export const TILE = 43;             // 8 vertical deck lanes (8 * 43 = 344!)
export const DECK_LANES = 8;

export const HIGH_SCORE_KEY = 'iso_uridium_hiscore_v1';
export const EXTRA_LIFE_STEP = 15000;

export const SHIP = {
  HIT_RX: 17,
  HIT_RY: 10,
  MAX_SPEED: 540,
  MIN_CRUISE: 115,
  ACCEL: 980,
  VERT_SPEED: 315,
  FIRE_INTERVAL: 0.115,
  BULLET_SPEED: 1080,
  RESPAWN_DELAY: 1.75,
  INVULN_TIME: 2.5,
};

// Tile types on the Dreadnought 8-lane grid
export const DTILE = {
  DECK_FLAT: 0,       // Recessed brushed hull plating (fly over freely)
  DECK_GRATE: 1,      // Ventilated cooling grate (fly over freely)
  DECK_PIPE: 2,       // Recessed chrome conduit pipe (fly over freely)
  DECK_RUNWAY: 3,     // Stern illuminated landing runway strip (fly over / land here!)
  WALL_BLOCK: 4,      // Raised beveled chrome armor bulkhead (COLLIDABLE!)
  WALL_TOWER: 5,      // Raised tall radar/armor bastion (COLLIDABLE!)
  WALL_SPINE: 6,      // Raised armored central ridge with rivets (COLLIDABLE!)
};

export function isWallTile(t) {
  return t === DTILE.WALL_BLOCK || t === DTILE.WALL_TOWER || t === DTILE.WALL_SPINE;
}

// 6 Progressive Bitmap Brothers Chrome Dreadnoughts (unique metallic palettes, layouts & difficulty!)
export const DREADNOUGHTS = [
  {
    id: 'ironclad',
    name: 'IRONCLAD',
    element: 'FE-26',
    cols: 124,
    targetKills: 18,
    waveInterval: 4.8,
    waveSize: 4,
    enemySpeed: 215,
    turretFireRate: 2.6,
    mineCount: 0,
    wallDensity: 0.14,
    palette: {
      spaceTop: '#030612',
      spaceBot: '#091229',
      hullDark: '#1b2434',
      hullMid: '#374760',
      hullLight: '#7b92b5',
      hullSpec: '#e6f2ff',
      wallDark: '#232f42',
      wallMid: '#6b80a0',
      wallLight: '#b9cde8',
      wallSpec: '#ffffff',
      accent: '#3ee8ff',
      accentGlow: 'rgba(62, 232, 255, 0.72)',
      pipe: '#8aa4c8',
      trim: '#4e6282',
      core: '#ff8a2b',
    },
  },
  {
    id: 'bronze',
    name: 'BRONZE FORGE',
    element: 'CU-29',
    cols: 138,
    targetKills: 22,
    waveInterval: 4.3,
    waveSize: 5,
    enemySpeed: 245,
    turretFireRate: 2.25,
    mineCount: 3,
    wallDensity: 0.19,
    palette: {
      spaceTop: '#0d0606',
      spaceBot: '#21100b',
      hullDark: '#2a1810',
      hullMid: '#593622',
      hullLight: '#a66d46',
      hullSpec: '#ffe3bf',
      wallDark: '#361f12',
      wallMid: '#945d36',
      wallLight: '#d99e6c',
      wallSpec: '#fff2dc',
      accent: '#ffb238',
      accentGlow: 'rgba(255, 178, 56, 0.75)',
      pipe: '#c98850',
      trim: '#754829',
      core: '#4eff9e',
    },
  },
  {
    id: 'silver',
    name: 'SILVER CITADEL',
    element: 'AG-47',
    cols: 152,
    targetKills: 26,
    waveInterval: 3.9,
    waveSize: 5,
    enemySpeed: 275,
    turretFireRate: 1.95,
    mineCount: 5,
    wallDensity: 0.23,
    palette: {
      spaceTop: '#040814',
      spaceBot: '#0f1c38',
      hullDark: '#26303d',
      hullMid: '#526173',
      hullLight: '#a6b7cc',
      hullSpec: '#ffffff',
      wallDark: '#2e3a4a',
      wallMid: '#8a9eb5',
      wallLight: '#dce8f7',
      wallSpec: '#ffffff',
      accent: '#54b6ff',
      accentGlow: 'rgba(84, 182, 255, 0.78)',
      pipe: '#b8cae0',
      trim: '#697d96',
      core: '#ff4270',
    },
  },
  {
    id: 'titanium',
    name: 'TITANIUM VAULT',
    element: 'TI-22',
    cols: 164,
    targetKills: 30,
    waveInterval: 3.55,
    waveSize: 6,
    enemySpeed: 300,
    turretFireRate: 1.75,
    mineCount: 7,
    wallDensity: 0.26,
    palette: {
      spaceTop: '#030d10',
      spaceBot: '#082229',
      hullDark: '#17282e',
      hullMid: '#315059',
      hullLight: '#6799a6',
      hullSpec: '#d8fcff',
      wallDark: '#1e353d',
      wallMid: '#558491',
      wallLight: '#9fd4e0',
      wallSpec: '#f0ffff',
      accent: '#00f5be',
      accentGlow: 'rgba(0, 245, 190, 0.78)',
      pipe: '#7cb5c2',
      trim: '#3f6b78',
      core: '#ffe229',
    },
  },
  {
    id: 'gold',
    name: 'GOLD SOVEREIGN',
    element: 'AU-79',
    cols: 176,
    targetKills: 34,
    waveInterval: 3.25,
    waveSize: 6,
    enemySpeed: 325,
    turretFireRate: 1.55,
    mineCount: 9,
    wallDensity: 0.29,
    palette: {
      spaceTop: '#0e0a03',
      spaceBot: '#241a08',
      hullDark: '#2e220b',
      hullMid: '#694f1a',
      hullLight: '#bfa049',
      hullSpec: '#fff6c2',
      wallDark: '#3d2d0d',
      wallMid: '#a8832c',
      wallLight: '#edd072',
      wallSpec: '#fffbe0',
      accent: '#ff475c',
      accentGlow: 'rgba(255, 71, 92, 0.78)',
      pipe: '#d6b65a',
      trim: '#87681f',
      core: '#3ee8ff',
    },
  },
  {
    id: 'uridium',
    name: 'URIDIUM PRIME',
    element: 'UR-99',
    cols: 192,
    targetKills: 38,
    waveInterval: 2.95,
    waveSize: 7,
    enemySpeed: 355,
    turretFireRate: 1.38,
    mineCount: 12,
    wallDensity: 0.32,
    palette: {
      spaceTop: '#090312',
      spaceBot: '#1c0830',
      hullDark: '#20162e',
      hullMid: '#463261',
      hullLight: '#8e70b5',
      hullSpec: '#f5e8ff',
      wallDark: '#2b1c40',
      wallMid: '#785a9e',
      wallLight: '#c9afea',
      wallSpec: '#ffffff',
      accent: '#f052ff',
      accentGlow: 'rgba(240, 82, 255, 0.82)',
      pipe: '#a88ad1',
      trim: '#5b4180',
      core: '#4ef6ff',
    },
  },
];

export function getDreadnoughtSpec(level) {
  const idx = (Math.max(1, level) - 1) % DREADNOUGHTS.length;
  const loop = Math.floor((Math.max(1, level) - 1) / DREADNOUGHTS.length);
  const base = DREADNOUGHTS[idx];
  return {
    ...base,
    level,
    loop,
    targetKills: base.targetKills + loop * 6,
    waveInterval: Math.max(2.1, base.waveInterval - loop * 0.35),
    enemySpeed: base.enemySpeed + loop * 32,
    turretFireRate: Math.max(0.95, base.turretFireRate - loop * 0.16),
    mineCount: base.mineCount + loop * 3,
  };
}
