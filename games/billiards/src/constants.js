// ISO BILLIARDS 3D — Regulation 9-Foot Pool Table & Ball Constants (SI meters)

export const TABLE_LENGTH = 2.54;      // 100 in playing surface (nose-to-nose along X)
export const TABLE_WIDTH = 1.27;       // 50 in playing surface (nose-to-nose along Z)
export const HALF_L = TABLE_LENGTH / 2; // 1.27 m
export const HALF_W = TABLE_WIDTH / 2;  // 0.635 m

export const BALL_RADIUS = 0.028575;   // Standard 2.25 in (57.15 mm) Aramith ball
export const BALL_DIAMETER = BALL_RADIUS * 2;
export const BALL_MASS = 0.17;         // 170 g

// Regulation table spots & lines
export const HEAD_STRING_X = -HALF_L / 2; // -0.635 m (kitchen / baulk line)
export const HEAD_SPOT_X = -HALF_L / 2;
export const FOOT_SPOT_X = HALF_L / 2;    // +0.635 m (apex of 15-ball rack)

// Pocket geometry (tuned for satisfying, authentic championship play)
export const CORNER_POCKET_RADIUS = 0.062; // capture radius (~4.5 in mouth)
export const SIDE_POCKET_RADIUS = 0.066;   // capture radius (~5.0 in mouth)
export const CORNER_GAP = 0.088;           // cushion cutout from corner along each rail
export const SIDE_GAP = 0.072;             // half-width of side pocket cutout along long rail
export const POCKET_JAW_DEPTH = 0.074;     // depth of angled leather/rubber jaws
export const KNUCKLE_RADIUS = 0.011;       // rounded rubber nose at pocket mouth corners

// Rail & cabinet dimensions (for Three.js table construction)
export const CUSHION_HEIGHT = 0.038;       // ~63.5% of ball diameter nose height
export const CUSHION_WIDTH = 0.046;
export const RAIL_WIDTH = 0.125;           // Mahogany top rail border width
export const RAIL_HEIGHT = 0.044;
export const SLATE_THICKNESS = 0.095;
export const APRON_HEIGHT = 0.165;

// Pocket definitions (centers recessed slightly into rail corners & sides)
export const POCKETS = [
  { id: 0, name: 'TOP-LEFT',     x: -HALF_L - 0.016, z: -HALF_W - 0.016, r: CORNER_POCKET_RADIUS, type: 'corner' },
  { id: 1, name: 'TOP-SIDE',     x: 0,               z: -HALF_W - 0.032, r: SIDE_POCKET_RADIUS,   type: 'side'   },
  { id: 2, name: 'TOP-RIGHT',    x:  HALF_L + 0.016, z: -HALF_W - 0.016, r: CORNER_POCKET_RADIUS, type: 'corner' },
  { id: 3, name: 'BOTTOM-LEFT',  x: -HALF_L - 0.016, z:  HALF_W + 0.016, r: CORNER_POCKET_RADIUS, type: 'corner' },
  { id: 4, name: 'BOTTOM-SIDE',  x: 0,               z:  HALF_W + 0.032, r: SIDE_POCKET_RADIUS,   type: 'side'   },
  { id: 5, name: 'BOTTOM-RIGHT', x:  HALF_L + 0.016, z:  HALF_W + 0.016, r: CORNER_POCKET_RADIUS, type: 'corner' },
];

// Target entry points slightly inside the pocket mouth for AI aiming & guide evaluation
export const POCKET_TARGETS = [
  { id: 0, x: -HALF_L + 0.022, z: -HALF_W + 0.022, type: 'corner' },
  { id: 1, x: 0,               z: -HALF_W - 0.004, type: 'side'   },
  { id: 2, x:  HALF_L - 0.022, z: -HALF_W + 0.022, type: 'corner' },
  { id: 3, x: -HALF_L + 0.022, z:  HALF_W - 0.022, type: 'corner' },
  { id: 4, x: 0,               z:  HALF_W + 0.004, type: 'side'   },
  { id: 5, x:  HALF_L - 0.022, z:  HALF_W - 0.022, type: 'corner' },
];

// Physics simulation parameters (real tournament Simonis 860 cloth & Aramith balls)
export const PHYSICS = {
  GRAVITY: 9.81,
  SUBSTEPS: 8,                 // 480 Hz physics substep at 60 fps
  MU_SLIDE: 0.21,              // Cloth sliding friction (drives follow/draw/stun)
  MU_ROLL: 0.0175,             // Rolling resistance on worsted tournament cloth
  MU_SPIN_Z: 0.048,            // Vertical English spin decay on cloth
  BALL_RESTITUTION: 0.945,     // Phenolic resin ball-to-ball elasticity
  BALL_FRICTION: 0.055,        // Throw / spin transfer between balls
  CUSHION_RESTITUTION: 0.80,   // Vulcanized rubber cushion elasticity
  CUSHION_FRICTION: 0.14,      // Rubber cushion spin grip (English rebound angle)
  STOP_SPEED: 0.018,           // Threshold below which ball settles cleanly
  STOP_SPIN: 0.22,
  MAX_SHOT_SPEED: 6.4,         // Full-power break speed (m/s)
  MIN_SHOT_SPEED: 0.28,        // Delicate safety tap speed (m/s)
  MAX_TIP_OFFSET: 0.68,        // Max normalized cue tip offset (avoids miscue)
};

// Authentic Aramith Tournament ball colors & metadata
export const BALL_SPECS = [
  { id: 0,  group: 'cue',    name: 'CUE', color: '#f6f2e6', stripe: false },
  { id: 1,  group: 'solids', name: '1',   color: '#e8b61e', stripe: false }, // Warm Yellow
  { id: 2,  group: 'solids', name: '2',   color: '#1b479e', stripe: false }, // Royal Blue
  { id: 3,  group: 'solids', name: '3',   color: '#c92622', stripe: false }, // Crimson Red
  { id: 4,  group: 'solids', name: '4',   color: '#4e277a', stripe: false }, // Deep Purple
  { id: 5,  group: 'solids', name: '5',   color: '#de5b18', stripe: false }, // Burnt Orange
  { id: 6,  group: 'solids', name: '6',   color: '#17663a', stripe: false }, // Forest Green
  { id: 7,  group: 'solids', name: '7',   color: '#7a1f24', stripe: false }, // Burgundy Maroon
  { id: 8,  group: 'eight',  name: '8',   color: '#141518', stripe: false }, // Glossy Black
  { id: 9,  group: 'stripes', name: '9',  color: '#e8b61e', stripe: true  },
  { id: 10, group: 'stripes', name: '10', color: '#1b479e', stripe: true  },
  { id: 11, group: 'stripes', name: '11', color: '#c92622', stripe: true  },
  { id: 12, group: 'stripes', name: '12', color: '#4e277a', stripe: true  },
  { id: 13, group: 'stripes', name: '13', color: '#de5b18', stripe: true  },
  { id: 14, group: 'stripes', name: '14', color: '#17663a', stripe: true  },
  { id: 15, group: 'stripes', name: '15', color: '#7a1f24', stripe: true  },
];

// Build exact 2D collision segments for cushions & beveled pocket jaws
// Each segment has { ax, az, bx, bz, nx, nz, isJaw } where (nx, nz) points INTO the playing surface
export function buildTableSegments() {
  const L = HALF_L;
  const W = HALF_W;
  const cg = CORNER_GAP;
  const sg = SIDE_GAP;
  const jd = POCKET_JAW_DEPTH;

  const segs = [];
  const addSeg = (ax, az, bx, bz, inwardRefX, inwardRefZ, isJaw = false) => {
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return;
    let nx = -dz / len;
    let nz = dx / len;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    if (nx * (inwardRefX - mx) + nz * (inwardRefZ - mz) < 0) {
      nx = -nx;
      nz = -nz;
    }
    segs.push({ ax, az, bx, bz, nx, nz, len, isJaw });
  };

  // 6 primary rubber cushion faces
  // Top rail (z = -W): left half and right half
  addSeg(-L + cg, -W, -sg, -W, 0, 0, false);
  addSeg(sg, -W, L - cg, -W, 0, 0, false);
  // Bottom rail (z = +W): left half and right half
  addSeg(-L + cg, W, -sg, W, 0, 0, false);
  addSeg(sg, W, L - cg, W, 0, 0, false);
  // Left rail (x = -L)
  addSeg(-L, -W + cg, -L, W - cg, 0, 0, false);
  // Right rail (x = +L)
  addSeg(L, -W + cg, L, W - cg, 0, 0, false);

  // 12 beveled pocket jaw walls (angled outward into each pocket mouth for realistic rattles)
  const jawC = jd * 0.72;
  const jawS = jd * 0.36;

  // Top-left corner pocket jaws
  addSeg(-L + cg, -W, -L + cg - jawC * 0.65, -W - jawC, -L - 0.1, -W - 0.1, true);
  addSeg(-L, -W + cg, -L - jawC, -W + cg - jawC * 0.65, -L - 0.1, -W - 0.1, true);
  // Top-right corner pocket jaws
  addSeg(L - cg, -W, L - cg + jawC * 0.65, -W - jawC, L + 0.1, -W - 0.1, true);
  addSeg(L, -W + cg, L + jawC, -W + cg - jawC * 0.65, L + 0.1, -W - 0.1, true);
  // Bottom-left corner pocket jaws
  addSeg(-L + cg, W, -L + cg - jawC * 0.65, W + jawC, -L - 0.1, W + 0.1, true);
  addSeg(-L, W - cg, -L - jawC, W - cg + jawC * 0.65, -L - 0.1, W + 0.1, true);
  // Bottom-right corner pocket jaws
  addSeg(L - cg, W, L - cg + jawC * 0.65, W + jawC, L + 0.1, W + 0.1, true);
  addSeg(L, W - cg, L + jawC, W - cg + jawC * 0.65, L + 0.1, W + 0.1, true);

  // Top-side pocket jaws
  addSeg(-sg, -W, -sg + jawS * 0.32, -W - jd, 0, -W - 0.15, true);
  addSeg(sg, -W, sg - jawS * 0.32, -W - jd, 0, -W - 0.15, true);
  // Bottom-side pocket jaws
  addSeg(-sg, W, -sg + jawS * 0.32, W + jd, 0, W + 0.15, true);
  addSeg(sg, W, sg - jawS * 0.32, W + jd, 0, W + 0.15, true);

  // 12 rounded rubber knuckles (exact cushion-to-jaw transition corners)
  const knuckles = [
    { x: -L + cg, z: -W },
    { x: -sg,     z: -W },
    { x:  sg,     z: -W },
    { x:  L - cg, z: -W },
    { x: -L + cg, z:  W },
    { x: -sg,     z:  W },
    { x:  sg,     z:  W },
    { x:  L - cg, z:  W },
    { x: -L,      z: -W + cg },
    { x: -L,      z:  W - cg },
    { x:  L,      z: -W + cg },
    { x:  L,      z:  W - cg },
  ];

  return { segments: segs, knuckles };
}
