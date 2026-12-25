// SPACE INVADERS 3D — Authentic 1978 Taito Voxel Matrices, Tilted Arena Geometry & Scoring

export const ARENA_W = 13.6;
export const ARENA_D = 16.4; // Z from 0 (far/UFO rail) to ARENA_D (near/player baseline)

export const UFO_Z = 1.05;
export const INVADER_START_Z = 2.65;
export const SHIELD_Z = 12.85;
export const PLAYER_Z = 14.95;
export const INVASION_LINE_Z = 14.35;

export const INVADER_ROWS = 5;
export const INVADER_COLS = 11;
export const INVADER_COL_SPACING = 0.96;
export const INVADER_ROW_SPACING = 0.92;

export const PLAYER_SPEED = 9.4;
export const PLAYER_BULLET_SPEED = 24.5;
export const ALIEN_BULLET_SPEED = 7.4;

export const HI_SCORE_KEY = 'iso_invaders_hiscore_v1';
export const EXTRA_LIFE_FIRST = 1500;
export const EXTRA_LIFE_EVERY = 10000;

// Authentic 1978 Space Invaders 15-shot UFO Mystery Score Table!
export const UFO_SCORE_TABLE = [
  100, 50, 50, 100, 150, 100, 100, 50, 300, 100, 100, 100, 50, 150, 100,
];

// Row definitions (top -> bottom): Squid (30), Crab (20), Crab (20), Octopus (10), Octopus (10)
export const INVADER_TYPES = {
  squid: {
    id: 'squid',
    points: 30,
    color: 0xff46b8,
    emissive: 0x6e0a4a,
    accent: 0xffb3e6,
    voxelSize: 0.072,
    frames: [
      [
        '...##...',
        '..####..',
        '.######.',
        '##.##.##',
        '########',
        '..#..#..',
        '.#.##.#.',
        '#.#..#.#',
      ],
      [
        '...##...',
        '..####..',
        '.######.',
        '##.##.##',
        '########',
        '.#.##.#.',
        '#......#',
        '.#....#.',
      ],
    ],
  },
  crab: {
    id: 'crab',
    points: 20,
    color: 0x2de8ff,
    emissive: 0x085c75,
    accent: 0xb8f9ff,
    voxelSize: 0.066,
    frames: [
      [
        '..#.....#..',
        '...#...#...',
        '..#######..',
        '.##.###.##.',
        '###########',
        '#.#######.#',
        '#.#.....#.#',
        '...##.##...',
      ],
      [
        '..#.....#..',
        '#..#...#..#',
        '#.#######.#',
        '###.###.###',
        '###########',
        '.#########.',
        '..#.....#..',
        '.#.......#.',
      ],
    ],
  },
  octopus: {
    id: 'octopus',
    points: 10,
    color: 0x4bff72,
    emissive: 0x0c6322,
    accent: 0xc2ffd0,
    voxelSize: 0.062,
    frames: [
      [
        '....####....',
        '.##########.',
        '############',
        '###..##..###',
        '############',
        '...##..##...',
        '..##.##.##..',
        '##........##',
      ],
      [
        '....####....',
        '.##########.',
        '############',
        '###..##..###',
        '############',
        '..###..###..',
        '.##..##..##.',
        '..##....##..',
      ],
    ],
  },
};

export const ROW_KIND = ['squid', 'crab', 'crab', 'octopus', 'octopus'];

// Classic 16x11 arched bunker shield voxel blueprint
export const SHIELD_BLUEPRINT = [
  '....########....',
  '...##########...',
  '..############..',
  '.##############.',
  '################',
  '################',
  '################',
  '################',
  '#####......#####',
  '####........####',
  '####........####',
];

export const SHIELD_VOXEL_W = 0.095;
export const SHIELD_VOXEL_D = 0.088;
export const SHIELD_VOXEL_H = 0.42;
