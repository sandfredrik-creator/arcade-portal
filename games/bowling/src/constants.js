// BOWLING PRO 3D — Regulation Dimensions, Colors & Constants

export const LANE_WIDTH = 1.0668; // 42 inches (39 boards)
export const GUTTER_WIDTH = 0.235;
export const FOUL_Z = 0; // Approach ends at Z = 0, pins at -Z
export const APPROACH_LENGTH = 4.6;
export const LANE_LENGTH = 18.288; // 60 ft from foul line to head pin (#1)
export const PIN_DECK_END_Z = -19.25;
export const PIT_Z = -19.85;

export const BALL_RADIUS = 0.1085; // 8.5 in diameter (~21.7 cm)
export const PIN_HEIGHT = 0.381; // 15 in tall
export const PIN_MAX_RADIUS = 0.0603; // 4.75 in diameter belly
export const PIN_BASE_RADIUS = 0.0286; // 2.25 in diameter base
export const PIN_ROW_DZ = 0.263; // 12 in * sqrt(3)/2 ≈ 0.264 m
export const PIN_COL_DX = 0.3048; // 12 in spacing along row

// Standard 10-pin triangle positions (head pin #1 at (0, -18.288))
export const PIN_LAYOUT = [
  { id: 1, row: 0, x: 0, z: -LANE_LENGTH },
  { id: 2, row: 1, x: -0.5 * PIN_COL_DX, z: -LANE_LENGTH - PIN_ROW_DZ },
  { id: 3, row: 1, x: 0.5 * PIN_COL_DX, z: -LANE_LENGTH - PIN_ROW_DZ },
  { id: 4, row: 2, x: -PIN_COL_DX, z: -LANE_LENGTH - PIN_ROW_DZ * 2 },
  { id: 5, row: 2, x: 0, z: -LANE_LENGTH - PIN_ROW_DZ * 2 },
  { id: 6, row: 2, x: PIN_COL_DX, z: -LANE_LENGTH - PIN_ROW_DZ * 2 },
  { id: 7, row: 3, x: -1.5 * PIN_COL_DX, z: -LANE_LENGTH - PIN_ROW_DZ * 3 },
  { id: 8, row: 3, x: -0.5 * PIN_COL_DX, z: -LANE_LENGTH - PIN_ROW_DZ * 3 },
  { id: 9, row: 3, x: 0.5 * PIN_COL_DX, z: -LANE_LENGTH - PIN_ROW_DZ * 3 },
  { id: 10, row: 3, x: 1.5 * PIN_COL_DX, z: -LANE_LENGTH - PIN_ROW_DZ * 3 },
];

export const BALL_STYLES = [
  { id: 'cobalt', name: 'COBALT STORM', primary: '#1d4ed8', swirl: '#60a5fa', accent: '#93c5fd', spec: 0.95 },
  { id: 'crimson', name: 'CRIMSON FURY', primary: '#b91c1c', swirl: '#f87171', accent: '#fca5a5', spec: 0.95 },
  { id: 'emerald', name: 'VENOM EMERALD', primary: '#047857', swirl: '#34d399', accent: '#a7f3d0', spec: 0.95 },
  { id: 'gold', name: '24K GALAXY', primary: '#92400e', swirl: '#fbbf24', accent: '#fef08a', spec: 1.0 },
];

export const AI_PROFILES = {
  easy: {
    label: 'ROOKIE BOT',
    aimJitter: 0.14,
    spinJitter: 1.6,
    powerMin: 0.56,
    powerMax: 0.78,
    hookRange: 1.4,
    colorIdx: 2,
  },
  pro: {
    label: 'PRO BOT',
    aimJitter: 0.048,
    spinJitter: 0.65,
    powerMin: 0.74,
    powerMax: 0.90,
    hookRange: 3.4,
    colorIdx: 1,
  },
  champ: {
    label: 'CHAMP BOT',
    aimJitter: 0.018,
    spinJitter: 0.25,
    powerMin: 0.82,
    powerMax: 0.95,
    hookRange: 4.5,
    colorIdx: 3,
  },
};

export const HI_SCORE_KEY = 'iso_bowling_hiscore_v1';
export const THEME_PREF_KEY = 'iso_bowling_theme_v1';
