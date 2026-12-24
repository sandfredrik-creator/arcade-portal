// MARBLE MADNESS — All 6 Authentic 1984 Arcade Courses (Heightfield Tiles, Slopes, Hazards & Waypoints)

import { COURSE_PALETTES, TILE_TYPES } from './constants.js';

const {
  VOID, NORMAL, START, GOAL, ICE, ACID, WAVE,
  CATAPULT, VACUUM, VANISH,
  ARROW_X, ARROW_Z, ARROW_NX, ARROW_NZ, BUMPER,
} = TILE_TYPES;

class CourseBuilder {
  constructor(index, width, depth) {
    this.index = index;
    this.palette = COURSE_PALETTES[index];
    this.width = width;
    this.depth = depth;
    this.tiles = new Array(width * depth).fill(null);
    this.enemies = [];
    this.waypoints = [];
    this.checkpoints = [];
    this.vacuums = [];
    this.catapults = [];
    this.bumpers = [];
    this.startPos = { x: 2.5, z: 2.5 };
    this.rivalStartPos = { x: 3.5, z: 2.5 };
    this.goalRect = { x0: 0, z0: 0, x1: 0, z1: 0 };
  }

  _idx(x, z) {
    return z * this.width + x;
  }

  inBounds(x, z) {
    return x >= 0 && x < this.width && z >= 0 && z < this.depth;
  }

  getTile(x, z) {
    if (!this.inBounds(x, z)) return null;
    return this.tiles[this._idx(x, z)];
  }

  setTile(x, z, h00, h10, h01, h11, type = NORMAL, extra = {}) {
    if (!this.inBounds(x, z)) return;
    this.tiles[this._idx(x, z)] = {
      x, z,
      h00, h10, h01, h11,
      type,
      waveWeight: extra.waveWeight ?? (type === WAVE ? 1 : 0),
      vanishPhase: extra.vanishPhase ?? 0,
      vanishPeriod: extra.vanishPeriod ?? 4.6,
      vanishDuty: extra.vanishDuty ?? 0.64,
      catapult: extra.catapult || null,
      baseDepth: extra.baseDepth ?? 3.6,
    };
  }

  clearRect(x0, z0, x1, z1) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (this.inBounds(x, z)) this.tiles[this._idx(x, z)] = null;
      }
    }
  }

  fillFlat(x0, z0, x1, z1, h, type = NORMAL, extra = {}) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        this.setTile(x, z, h, h, h, h, type, extra);
      }
    }
  }

  // Smooth ramp sloping along +X from x0..x1 (inclusive)
  fillRampX(x0, z0, x1, z1, hStart, hEnd, type = NORMAL, extra = {}) {
    const span = Math.max(1, x1 - x0 + 1);
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const t0 = (x - x0) / span;
        const t1 = (x + 1 - x0) / span;
        const ha = hStart + (hEnd - hStart) * t0;
        const hb = hStart + (hEnd - hStart) * t1;
        this.setTile(x, z, ha, hb, ha, hb, type, extra);
      }
    }
  }

  // Smooth ramp sloping along +Z from z0..z1 (inclusive)
  fillRampZ(x0, z0, x1, z1, hStart, hEnd, type = NORMAL, extra = {}) {
    const span = Math.max(1, z1 - z0 + 1);
    for (let z = z0; z <= z1; z++) {
      const t0 = (z - z0) / span;
      const t1 = (z + 1 - z0) / span;
      const ha = hStart + (hEnd - hStart) * t0;
      const hb = hStart + (hEnd - hStart) * t1;
      for (let x = x0; x <= x1; x++) {
        this.setTile(x, z, ha, ha, hb, hb, type, extra);
      }
    }
  }

  // Banked U-chute sloping along +Z (outer X edges raised like classic Marble Madness pipes/bowls)
  fillBowlZ(x0, z0, x1, z1, hStart, hEnd, rimRaise = 0.55, type = NORMAL) {
    const spanZ = Math.max(1, z1 - z0 + 1);
    const spanX = Math.max(1, x1 - x0 + 1);
    const midX = (x0 + x1 + 1) * 0.5;
    const halfX = spanX * 0.5;
    const edgeLift = (vx) => {
      const d = Math.abs(vx - midX) / Math.max(0.5, halfX);
      return rimRaise * d * d;
    };
    for (let z = z0; z <= z1; z++) {
      const ha = hStart + (hEnd - hStart) * ((z - z0) / spanZ);
      const hb = hStart + (hEnd - hStart) * ((z + 1 - z0) / spanZ);
      for (let x = x0; x <= x1; x++) {
        const lx0 = edgeLift(x);
        const lx1 = edgeLift(x + 1);
        this.setTile(x, z, ha + lx0, ha + lx1, hb + lx0, hb + lx1, type);
      }
    }
  }

  // Banked U-chute sloping along +X (outer Z edges raised)
  fillBowlX(x0, z0, x1, z1, hStart, hEnd, rimRaise = 0.55, type = NORMAL) {
    const spanX = Math.max(1, x1 - x0 + 1);
    const spanZ = Math.max(1, z1 - z0 + 1);
    const midZ = (z0 + z1 + 1) * 0.5;
    const halfZ = spanZ * 0.5;
    const edgeLift = (vz) => {
      const d = Math.abs(vz - midZ) / Math.max(0.5, halfZ);
      return rimRaise * d * d;
    };
    for (let z = z0; z <= z1; z++) {
      const lz0 = edgeLift(z);
      const lz1 = edgeLift(z + 1);
      for (let x = x0; x <= x1; x++) {
        const ha = hStart + (hEnd - hStart) * ((x - x0) / spanX);
        const hb = hStart + (hEnd - hStart) * ((x + 1 - x0) / spanX);
        this.setTile(x, z, ha + lz0, hb + lz0, ha + lz1, hb + lz1, type);
      }
    }
  }

  // Smooth wave corridor sloping along +Z with tapered entry/exit wave amplitude
  fillWaveZ(x0, z0, x1, z1, hStart, hEnd) {
    const spanZ = Math.max(1, z1 - z0 + 1);
    for (let z = z0; z <= z1; z++) {
      const t0 = (z - z0) / spanZ;
      const t1 = (z + 1 - z0) / spanZ;
      const ha = hStart + (hEnd - hStart) * t0;
      const hb = hStart + (hEnd - hStart) * t1;
      const midT = (t0 + t1) * 0.5;
      const taper = Math.sin(midT * Math.PI);
      for (let x = x0; x <= x1; x++) {
        this.setTile(x, z, ha, ha, hb, hb, WAVE, { waveWeight: 0.25 + 0.75 * taper });
      }
    }
  }

  fillWaveX(x0, z0, x1, z1, hStart, hEnd) {
    const spanX = Math.max(1, x1 - x0 + 1);
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const t0 = (x - x0) / spanX;
        const t1 = (x + 1 - x0) / spanX;
        const ha = hStart + (hEnd - hStart) * t0;
        const hb = hStart + (hEnd - hStart) * t1;
        const midT = (t0 + t1) * 0.5;
        const taper = Math.sin(midT * Math.PI);
        this.setTile(x, z, ha, hb, ha, hb, WAVE, { waveWeight: 0.25 + 0.75 * taper });
      }
    }
  }

  // Raised Escher architectural wall block
  addWall(x0, z0, x1, z1, hTop) {
    this.fillFlat(x0, z0, x1, z1, hTop, NORMAL);
  }

  paintType(x0, z0, x1, z1, type, extra = {}) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const t = this.getTile(x, z);
        if (!t) continue;
        t.type = type;
        if (extra.vanishPhase !== undefined) t.vanishPhase = extra.vanishPhase;
        if (extra.vanishPeriod !== undefined) t.vanishPeriod = extra.vanishPeriod;
        if (extra.vanishDuty !== undefined) t.vanishDuty = extra.vanishDuty;
        if (extra.catapult) t.catapult = extra.catapult;
      }
    }
  }

  setStart(x0, z0, x1, z1) {
    this.paintType(x0, z0, x1, z1, START);
    const cx = (x0 + x1 + 1) * 0.5;
    const cz = (z0 + z1 + 1) * 0.5;
    this.startPos = { x: cx - 0.55, z: cz };
    this.rivalStartPos = { x: cx + 0.55, z: cz };
    this.checkpoints.unshift({ x: cx, z: cz });
  }

  setGoal(x0, z0, x1, z1) {
    this.paintType(x0, z0, x1, z1, GOAL);
    this.goalRect = { x0, z0, x1: x1 + 1, z1: z1 + 1 };
  }

  addCatapult(x, z, targetX, targetZ, flightTime = 1.05) {
    const t = this.getTile(x, z);
    if (!t) return;
    const cat = { x: x + 0.5, z: z + 0.5, targetX, targetZ, flightTime };
    t.type = CATAPULT;
    t.catapult = cat;
    this.catapults.push(cat);
  }

  addVacuum(x, z, radius = 2.6, strength = 11.5) {
    const t = this.getTile(x, z);
    if (t) t.type = VACUUM;
    this.vacuums.push({ x: x + 0.5, z: z + 0.5, radius, strength });
  }

  addBumper(x, z, radius = 0.42, bounce = 11.5) {
    const t = this.getTile(x, z);
    if (t) t.type = BUMPER;
    this.bumpers.push({ x: x + 0.5, z: z + 0.5, radius, bounce });
  }

  addCheckpoint(x, z) {
    this.checkpoints.push({ x, z });
  }

  setWaypoints(pts) {
    this.waypoints = pts.map(([x, z]) => ({ x, z }));
  }

  addEnemy(enemy) {
    this.enemies.push(enemy);
  }

  build() {
    // Compute course bounds & minimum height for void kill plane
    let minH = Infinity;
    let maxH = -Infinity;
    for (const t of this.tiles) {
      if (!t) continue;
      const lo = Math.min(t.h00, t.h10, t.h01, t.h11);
      const hi = Math.max(t.h00, t.h10, t.h01, t.h11);
      if (lo < minH) minH = lo;
      if (hi > maxH) maxH = hi;
    }
    if (!Number.isFinite(minH)) { minH = 0; maxH = 10; }
    return {
      index: this.index,
      name: this.palette.name,
      subtitle: this.palette.subtitle,
      palette: this.palette,
      width: this.width,
      depth: this.depth,
      tiles: this.tiles,
      minH,
      maxH,
      startPos: this.startPos,
      rivalStartPos: this.rivalStartPos,
      goalRect: this.goalRect,
      checkpoints: this.checkpoints,
      waypoints: this.waypoints,
      enemies: this.enemies,
      vacuums: this.vacuums,
      catapults: this.catapults,
      bumpers: this.bumpers,
    };
  }
}

// ============================================================================
// COURSE 1: PRACTICE — Iconic Turquoise Escher Introductory Course
// ============================================================================
function buildCourse1() {
  const b = new CourseBuilder(0, 22, 34);

  // Start plateau (top-left)
  b.fillFlat(2, 1, 7, 4, 14.0);
  b.setStart(3, 1, 6, 3);
  b.addWall(1, 1, 1, 4, 15.2);
  b.addWall(2, 0, 7, 0, 15.2);

  // First gentle downhill ramp (+Z)
  b.fillRampZ(3, 5, 6, 9, 14.0, 11.8);
  b.paintType(4, 6, 5, 6, ARROW_Z);

  // Corner landing pad with Escher bumper wall on outside
  b.fillFlat(3, 10, 8, 13, 11.8);
  b.addWall(2, 10, 2, 14, 13.0);
  b.addWall(3, 14, 7, 14, 13.0);
  b.paintType(7, 11, 7, 12, ARROW_X);
  b.addCheckpoint(5.5, 11.5);

  // Curved banked bowl chute going +X
  b.fillBowlX(9, 10, 15, 13, 11.8, 9.2, 0.55);

  // Mid courtyard (wide, forgiving)
  b.fillFlat(15, 10, 19, 15, 9.2);
  b.addWall(20, 10, 20, 15, 10.4);
  b.paintType(16, 14, 17, 14, ARROW_Z);
  b.addCheckpoint(17.0, 12.5);

  // Gentle slope down +Z into wide bridge
  b.fillRampZ(15, 16, 18, 18, 9.2, 7.8);

  // Open-air Escher bridge (3 tiles wide — exhilarating over void, fair for Practice!)
  b.fillFlat(15, 19, 17, 23, 7.8);
  b.paintType(16, 20, 16, 20, ARROW_Z);

  // Landing terrace & turn back -X
  b.fillFlat(10, 24, 18, 27, 7.8);
  b.addWall(19, 24, 19, 28, 9.0);
  b.addWall(11, 28, 18, 28, 9.0);
  b.paintType(13, 25, 13, 26, ARROW_NX);
  b.addCheckpoint(14.5, 25.5);

  // Final downhill bowl sprint (+Z) to Goal
  b.fillBowlZ(8, 24, 11, 29, 7.8, 5.2, 0.45);
  b.fillFlat(7, 30, 12, 33, 5.2);
  b.setGoal(8, 31, 11, 32);
  b.addWall(7, 33, 12, 33, 6.4);

  b.setWaypoints([
    [5.0, 3.0],
    [5.0, 7.5],
    [5.2, 11.8],
    [12.0, 11.8],
    [17.0, 12.2],
    [16.5, 17.5],
    [16.5, 22.0],
    [16.0, 25.8],
    [10.0, 25.8],
    [10.0, 29.0],
    [10.0, 31.8],
  ]);

  return b.build();
}

// ============================================================================
// COURSE 2: BEGINNER — Coral/Lavender, Acid Pool, Steelies, Floor Wave & Ice!
// ============================================================================
function buildCourse2() {
  const b = new CourseBuilder(1, 24, 42);

  // Start terrace
  b.fillFlat(2, 1, 7, 4, 18.0);
  b.setStart(3, 1, 6, 3);
  b.addWall(1, 1, 1, 4, 19.3);
  b.addWall(2, 0, 7, 0, 19.3);

  // Fast downhill ramp +Z
  b.fillRampZ(3, 5, 6, 9, 18.0, 15.0);
  b.paintType(4, 6, 5, 6, ARROW_Z);

  // First plaza with bubbling Acid shoulder & patrolling Black Steelie
  b.fillFlat(2, 10, 11, 14, 15.0);
  b.paintType(2, 12, 3, 13, ACID);
  b.paintType(8, 10, 9, 10, ACID);
  b.addWall(2, 15, 10, 15, 16.2);
  b.paintType(10, 12, 10, 12, ARROW_X);
  b.addCheckpoint(6.0, 12.0);

  // Steelie guarding the plaza
  b.addEnemy({ type: 'steelie', x: 8.5, z: 12.5, patrolRadius: 3.2, aggroRadius: 4.8 });

  // ICONIC FLOOR WAVE CORRIDOR (+X)
  b.fillWaveX(12, 10, 18, 14, 15.0, 13.0);

  // Wave exit deck
  b.fillFlat(19, 10, 22, 16, 13.0);
  b.addWall(23, 10, 23, 16, 14.3);
  b.paintType(20, 15, 21, 15, ARROW_Z);
  b.addCheckpoint(20.5, 13.0);

  // Narrow-ish ledge past Acid Pool (+Z)
  b.fillRampZ(18, 17, 21, 22, 13.0, 10.6);
  b.paintType(18, 19, 18, 20, ACID);

  // Mid arena with 2nd Steelie & Acid Slug
  b.fillFlat(13, 23, 21, 27, 10.6);
  b.addWall(13, 28, 21, 28, 11.8);
  b.paintType(15, 25, 15, 25, ARROW_NX);
  b.addCheckpoint(19.0, 25.0);
  b.addEnemy({ type: 'steelie', x: 16.0, z: 25.5, patrolRadius: 3.0, aggroRadius: 5.0 });
  b.addEnemy({ type: 'slug', x: 14.2, z: 24.0, vx: 1.35, vz: 0, minX: 13.6, maxX: 18.2, minZ: 23.6, maxZ: 24.4 });

  // Sweeping ICE RAMP chute (-X then +Z)
  b.fillRampX(7, 23, 12, 26, 9.2, 10.6, ICE); // slopes DOWN toward -X!
  b.fillFlat(4, 23, 6, 27, 9.2, ICE);
  b.addWall(3, 23, 3, 27, 10.4); // safety catch wall on outside of icy curve!
  b.paintType(5, 26, 5, 26, ARROW_Z);

  // Final fast downhill bowl (+Z) to Goal
  b.fillBowlZ(4, 28, 8, 35, 9.2, 5.4, 0.55);
  b.paintType(6, 30, 6, 30, ARROW_Z);
  b.fillFlat(4, 36, 9, 40, 5.4);
  b.setGoal(5, 37, 8, 39);
  b.addWall(4, 41, 9, 41, 6.6);

  b.setWaypoints([
    [5.0, 3.0],
    [5.0, 8.0],
    [6.5, 12.2],
    [11.0, 12.2],
    [15.5, 12.2],
    [20.5, 12.5],
    [20.2, 19.5],
    [19.5, 25.0],
    [14.0, 25.0],
    [10.0, 24.8],
    [5.5, 25.2],
    [6.2, 32.0],
    [6.8, 38.0],
  ]);

  return b.build();
}

// ============================================================================
// COURSE 3: INTERMEDIATE — Cobalt/Jade, Munchers, Hammers, Catapult & Slinkies!
// ============================================================================
function buildCourse3() {
  const b = new CourseBuilder(2, 26, 46);

  // High start block
  b.fillFlat(2, 1, 7, 4, 21.0);
  b.setStart(3, 1, 6, 3);
  b.addWall(1, 1, 1, 4, 22.3);
  b.addWall(2, 0, 7, 0, 22.3);

  // Steep entry chute (+Z)
  b.fillRampZ(3, 5, 6, 8, 21.0, 18.2);

  // Narrow sky bridge (2 tiles wide!) over void
  b.fillFlat(4, 9, 5, 13, 18.2);
  b.paintType(4, 10, 5, 10, ARROW_Z);

  // Marble Muncher Plaza!
  b.fillFlat(2, 14, 10, 20, 18.2);
  b.addWall(1, 14, 1, 20, 19.4);
  b.paintType(9, 17, 9, 17, ARROW_X);
  b.addCheckpoint(5.0, 15.5);
  b.addEnemy({ type: 'muncher', x: 6.5, z: 17.5, vx: 2.3, vz: 0, minX: 2.8, maxX: 9.2, minZ: 15.0, maxZ: 19.5 });
  b.addEnemy({ type: 'muncher', x: 5.5, z: 19.0, vx: 0, vz: -2.1, minX: 2.8, maxX: 9.2, minZ: 15.2, maxZ: 19.6 });

  // Piston Hammer Corridor (+X)
  b.fillRampX(11, 15, 18, 19, 18.2, 15.8);
  b.paintType(14, 15, 15, 15, ACID);
  b.addEnemy({ type: 'hammer', x: 13.5, z: 15.6, axis: 'z', range: 2.6, speed: 2.4, phase: 0 });
  b.addEnemy({ type: 'hammer', x: 16.5, z: 18.4, axis: 'z', range: 2.6, speed: 2.6, phase: Math.PI });
  b.addEnemy({ type: 'slug', x: 12.2, z: 18.8, vx: 1.4, vz: 0, minX: 11.6, maxX: 17.6, minZ: 18.4, maxZ: 19.2 });

  // Catapult Launch Pad!
  b.fillFlat(19, 15, 22, 19, 15.8);
  b.addWall(23, 15, 23, 19, 17.0);
  b.addCheckpoint(20.5, 17.0);
  b.addCatapult(20, 18, 20.5, 25.5, 1.05);
  b.addCatapult(21, 18, 20.5, 25.5, 1.05);

  // Chasm gap (z = 20..23 is dramatic VOID!)

  // Landing Terrace across the chasm
  b.fillFlat(18, 24, 23, 28, 14.5);
  b.addWall(24, 24, 24, 28, 15.8);
  b.addCheckpoint(20.5, 26.0);
  b.paintType(19, 26, 19, 26, ARROW_NX);

  // Escher Slinky Staircase (-X) — stepped downhill ramps with hopping Slinkies!
  b.fillRampX(12, 24, 17, 28, 11.2, 14.5); // slopes DOWN toward -X
  b.addEnemy({ type: 'slinky', x: 16.2, z: 25.2, dirX: -1, dirZ: 0, startX: 17.2, endX: 11.2, startZ: 25.2, endZ: 25.2, speed: 2.2 });
  b.addEnemy({ type: 'slinky', x: 14.2, z: 27.4, dirX: -1, dirZ: 0, startX: 17.2, endX: 11.2, startZ: 27.4, endZ: 27.4, speed: 2.5 });

  // Slinky landing plaza + Ice sprint to Goal
  b.fillFlat(7, 24, 11, 29, 11.2);
  b.addWall(6, 24, 6, 29, 12.5);
  b.addCheckpoint(9.0, 26.5);
  b.paintType(9, 28, 9, 28, ARROW_Z);

  // Fast Ice + Bowl finish (+Z)
  b.fillBowlZ(7, 30, 11, 37, 11.2, 6.8, 0.5, ICE);
  b.addEnemy({ type: 'steelie', x: 9.5, z: 39.5, patrolRadius: 2.5, aggroRadius: 4.5 });

  // Goal Terrace
  b.fillFlat(6, 38, 12, 44, 6.8);
  b.setGoal(8, 41, 10, 43);
  b.addWall(6, 45, 12, 45, 8.0);

  b.setWaypoints([
    [5.0, 3.0],
    [5.0, 11.0],
    [5.0, 16.0],
    [9.5, 17.0],
    [15.0, 17.2],
    [20.5, 17.5],
    [20.5, 18.5], // triggers catapult!
    [20.5, 26.0],
    [14.5, 26.3],
    [9.0, 26.5],
    [9.5, 34.0],
    [9.5, 42.0],
  ]);

  return b.build();
}

// ============================================================================
// COURSE 4: AERIAL — High-Altitude Skywalks, Vacuum Funnel, Dual Catapults!
// ============================================================================
function buildCourse4() {
  const b = new CourseBuilder(3, 26, 48);

  // Sky-high start platform
  b.fillFlat(2, 1, 7, 4, 24.0);
  b.setStart(3, 1, 6, 3);
  b.addWall(2, 0, 7, 0, 25.2);

  // Skywalk #1 (+Z) with sweeping Hammer
  b.fillRampZ(4, 5, 6, 11, 24.0, 21.4);
  b.addEnemy({ type: 'hammer', x: 5.5, z: 8.5, axis: 'x', range: 1.5, speed: 2.6, phase: 0 });

  // ICONIC VACUUM FUNNEL PLAZA!
  b.fillFlat(3, 12, 12, 18, 21.4);
  b.addCheckpoint(5.5, 13.5);
  b.addVacuum(7, 15, 3.1, 13.5);
  b.paintType(11, 15, 11, 15, ARROW_X);

  // Narrow aerial bridge (+X)
  b.fillFlat(13, 14, 17, 16, 21.4);
  b.paintType(15, 15, 15, 15, ARROW_X);

  // Catapult Pad #1 (launches +Z across sky chasm)
  b.fillFlat(18, 13, 21, 17, 21.4);
  b.addCheckpoint(19.5, 15.0);
  b.addCatapult(19, 16, 19.5, 23.5, 1.1);
  b.addCatapult(20, 16, 19.5, 23.5, 1.1);

  // Sky Island #2 with Ice Banked Chute
  b.fillFlat(17, 22, 22, 26, 19.5);
  b.addWall(23, 22, 23, 26, 20.8);
  b.addCheckpoint(19.5, 24.0);
  b.fillBowlX(10, 22, 16, 26, 16.5, 19.5, 0.65, ICE); // slopes DOWN toward -X!

  // Catch Island + Steelie guard
  b.fillFlat(5, 22, 9, 28, 16.5);
  b.addWall(4, 22, 4, 28, 17.8);
  b.addCheckpoint(7.5, 25.0);
  b.addEnemy({ type: 'steelie', x: 7.0, z: 26.5, patrolRadius: 2.2, aggroRadius: 4.5 });

  // Catapult Pad #2 (diagonal leap +Z!)
  b.addCatapult(7, 27, 7.5, 34.0, 1.05);
  b.addCatapult(8, 27, 7.5, 34.0, 1.05);

  // High-speed Aerial Descent (+Z)
  b.fillFlat(5, 32, 10, 36, 14.8);
  b.addCheckpoint(7.5, 34.0);
  b.fillRampZ(6, 37, 9, 41, 14.8, 11.4);
  b.addEnemy({ type: 'hammer', x: 7.5, z: 39.2, axis: 'x', range: 1.7, speed: 3.1, phase: 1.2 });

  // Sky Goal Pad
  b.fillFlat(5, 42, 11, 46, 11.4);
  b.setGoal(7, 43, 9, 45);
  b.addWall(5, 47, 11, 47, 12.6);

  b.setWaypoints([
    [5.0, 3.0],
    [5.5, 9.0],
    [5.5, 13.0],
    [10.5, 13.0],
    [15.0, 15.5],
    [19.5, 15.5],
    [19.5, 16.5], // catapult 1
    [19.5, 24.5],
    [13.0, 24.5],
    [7.5, 24.8],
    [7.5, 27.5], // catapult 2
    [7.5, 34.5],
    [7.8, 39.5],
    [8.5, 44.5],
  ]);

  return b.build();
}

// ============================================================================
// COURSE 5: SILLY — Pastel Escher Maze, Uphill Illusion, Vanishing Bridges, Bumpers!
// ============================================================================
function buildCourse5() {
  const b = new CourseBuilder(4, 26, 46);

  // Start terrace (actually slightly LOWER to start — classic Silly uphill-start surprise!)
  b.fillFlat(2, 1, 7, 4, 15.5);
  b.setStart(3, 1, 6, 3);
  b.addWall(1, 1, 1, 4, 16.8);

  // Cheeky uphill ramp (+Z) -> Escher summit!
  b.fillRampZ(3, 5, 6, 8, 15.5, 17.4);
  b.paintType(4, 6, 5, 6, ARROW_Z);

  // Pinball Bumper Plaza with Mini-Marbles!
  b.fillFlat(2, 9, 11, 15, 17.4);
  b.addWall(1, 9, 1, 15, 18.6);
  b.addCheckpoint(5.0, 11.5);
  b.addBumper(5, 12, 0.44, 12.0);
  b.addBumper(8, 11, 0.44, 12.0);
  b.addBumper(8, 14, 0.44, 12.0);
  b.addEnemy({ type: 'muncher', x: 6.5, z: 14.0, vx: 2.5, vz: 0, minX: 2.8, maxX: 10.2, minZ: 10.0, maxZ: 14.8 });
  b.addEnemy({ type: 'slinky', x: 9.5, z: 12.5, dirX: -1, dirZ: 0, startX: 10.2, endX: 3.0, startZ: 12.5, endZ: 12.5, speed: 2.7 });

  // VANISHING BRIDGE (+X) — timed translucent tiles!
  b.fillFlat(12, 11, 17, 13, 17.4);
  for (let x = 12; x <= 17; x++) {
    const phase = (x - 12) * 0.14;
    b.paintType(x, 11, x, 13, VANISH, { vanishPhase: phase, vanishPeriod: 5.2, vanishDuty: 0.74 });
  }

  // Checkerboard Acid/Muncher Escher Square
  b.fillFlat(18, 10, 23, 17, 17.4);
  b.addWall(24, 10, 24, 17, 18.6);
  b.addCheckpoint(20.5, 12.5);
  b.paintType(19, 14, 19, 14, ACID);
  b.paintType(22, 15, 22, 15, ACID);
  b.addEnemy({ type: 'muncher', x: 20.5, z: 16.0, vx: 2.2, vz: 0, minX: 18.6, maxX: 22.8, minZ: 11.0, maxZ: 16.8 });

  // Steep Silly Zigzag Ramps (+Z then -X) with Slinkies
  b.fillRampZ(19, 18, 22, 23, 17.4, 14.0);
  b.fillFlat(18, 24, 23, 28, 14.0);
  b.addWall(24, 24, 24, 28, 15.2);
  b.addCheckpoint(20.5, 26.0);
  b.fillRampX(10, 24, 17, 28, 10.6, 14.0, ICE);
  b.addEnemy({ type: 'slinky', x: 15.5, z: 25.5, dirX: -1, dirZ: 0, startX: 17.0, endX: 10.5, startZ: 25.5, endZ: 25.5, speed: 2.8 });
  b.addEnemy({ type: 'steelie', x: 12.0, z: 27.0, patrolRadius: 2.5, aggroRadius: 5.0 });

  // Second Vanishing Step + Bumpers before Goal
  b.fillFlat(5, 24, 9, 29, 10.6);
  b.addWall(4, 24, 4, 29, 11.8);
  b.addCheckpoint(7.5, 26.5);
  b.fillFlat(6, 30, 8, 33, 10.6);
  for (let z = 30; z <= 33; z++) {
    b.paintType(6, z, 8, z, VANISH, { vanishPhase: (z - 30) * 0.12, vanishPeriod: 5.0, vanishDuty: 0.74 });
  }

  // Final downward bowl to Goal
  b.fillBowlZ(5, 34, 9, 39, 10.6, 7.2, 0.5);
  b.addBumper(7, 37, 0.42, 11.0);
  b.fillFlat(4, 40, 10, 44, 7.2);
  b.setGoal(6, 41, 8, 43);
  b.addWall(4, 45, 10, 45, 8.4);

  b.setWaypoints([
    [5.0, 3.0],
    [5.0, 7.5],
    [4.5, 11.0],
    [10.5, 12.5],
    [15.0, 12.5],
    [20.5, 12.5],
    [20.8, 17.5],
    [20.8, 25.5],
    [14.0, 26.0],
    [7.5, 26.5],
    [7.5, 32.0],
    [6.2, 37.0],
    [7.5, 42.5],
  ]);

  return b.build();
}

// ============================================================================
// COURSE 6: ULTIMATE — Dark Steel & Crimson Grand Finale Combining All Hazards!
// ============================================================================
function buildCourse6() {
  const b = new CourseBuilder(5, 28, 52);

  // Dramatic dark-steel start summit
  b.fillFlat(2, 1, 7, 4, 26.0);
  b.setStart(3, 1, 6, 3);
  b.addWall(1, 1, 1, 4, 27.4);
  b.addWall(2, 0, 7, 0, 27.4);

  // Steep ICE drop into FLOOR WAVE!
  b.fillRampZ(3, 5, 6, 9, 26.0, 22.4, ICE);
  b.fillWaveZ(3, 10, 6, 15, 22.4, 20.2);

  // Checkpoint + Vacuum + Hammer Gauntlet (+X)
  b.fillFlat(3, 16, 9, 20, 20.2);
  b.addCheckpoint(5.5, 18.0);
  b.addVacuum(6, 18, 2.8, 13.0);
  b.fillRampX(10, 16, 17, 20, 20.2, 17.6);
  b.addEnemy({ type: 'hammer', x: 12.5, z: 16.6, axis: 'z', range: 2.8, speed: 3.0, phase: 0 });
  b.addEnemy({ type: 'hammer', x: 15.5, z: 19.4, axis: 'z', range: 2.8, speed: 3.2, phase: Math.PI });
  b.paintType(13, 20, 14, 20, ACID);

  // Vanishing Chasm Bridge (+X)
  b.fillFlat(18, 16, 20, 20, 17.6);
  b.addCheckpoint(19.0, 18.0);
  b.fillFlat(21, 17, 24, 19, 17.6);
  for (let x = 21; x <= 24; x++) {
    b.paintType(x, 17, x, 19, VANISH, { vanishPhase: (x - 21) * 0.14, vanishPeriod: 5.0, vanishDuty: 0.72 });
  }

  // Far East Catapult Tower
  b.fillFlat(24, 20, 26, 24, 17.6);
  b.addWall(27, 20, 27, 24, 18.8);
  b.addCatapult(25, 23, 22.5, 29.5, 1.05);
  b.addCatapult(25, 22, 22.5, 29.5, 1.05);

  // Steelie & Muncher Ambush Plaza!
  b.fillFlat(17, 28, 25, 34, 15.8);
  b.addWall(26, 28, 26, 34, 17.0);
  b.addCheckpoint(22.0, 30.0);
  b.paintType(19, 32, 20, 33, ACID);
  b.addEnemy({ type: 'steelie', x: 20.0, z: 30.0, patrolRadius: 3.2, aggroRadius: 5.5 });
  b.addEnemy({ type: 'muncher', x: 22.0, z: 33.0, vx: -2.6, vz: 0, minX: 17.6, maxX: 24.4, minZ: 28.8, maxZ: 33.4 });
  b.addEnemy({ type: 'slug', x: 18.6, z: 31.2, vx: 1.5, vz: 0, minX: 17.6, maxX: 23.8, minZ: 30.8, maxZ: 31.6 });

  // Slinky Ice Chute (-X)
  b.fillBowlX(9, 28, 16, 32, 12.2, 15.8, 0.65, ICE);
  b.addEnemy({ type: 'slinky', x: 14.5, z: 30.2, dirX: -1, dirZ: 0, startX: 16.0, endX: 9.2, startZ: 30.2, endZ: 30.2, speed: 3.1 });

  // Final Checkpoint Terrace before the Iconic Razor-Thin Ultimate Ridge!
  b.fillFlat(5, 28, 8, 33, 12.2);
  b.addWall(4, 28, 4, 33, 13.5);
  b.addCheckpoint(6.8, 30.5);
  b.paintType(6, 32, 7, 32, ARROW_Z);

  // CLASSIC ULTIMATE NARROW RIDGE (2 tiles wide downhill over the abyss!)
  b.fillRampZ(6, 34, 7, 43, 12.2, 7.6);
  b.paintType(6, 36, 7, 36, ARROW_Z);
  b.paintType(6, 40, 7, 40, ARROW_Z);

  // GRAND ULTIMATE GOAL PLATFORM!
  b.fillFlat(4, 44, 10, 50, 7.6);
  b.setGoal(6, 46, 8, 48);
  b.addWall(4, 51, 10, 51, 9.0);

  b.setWaypoints([
    [5.0, 3.0],
    [5.0, 12.5],
    [4.5, 16.8],
    [9.0, 16.8],
    [14.0, 18.0],
    [19.0, 18.2],
    [22.5, 18.2],
    [25.2, 20.5],
    [25.5, 22.8], // catapult!
    [22.5, 29.8],
    [18.0, 30.0],
    [12.5, 30.2],
    [6.8, 30.8],
    [7.0, 39.0],
    [7.5, 47.5],
  ]);

  return b.build();
}

export const COURSE_BUILDERS = [
  buildCourse1,
  buildCourse2,
  buildCourse3,
  buildCourse4,
  buildCourse5,
  buildCourse6,
];

export function createCourse(index) {
  const clamped = Math.max(0, Math.min(COURSE_BUILDERS.length - 1, index));
  return COURSE_BUILDERS[clamped]();
}

// Deterministic dynamic helpers shared by both physics.js and renderer.js
export function getWaveDelta(x, z, weight, time) {
  if (!weight) return 0;
  return Math.sin(time * 2.8 - (x * 0.52 + z * 0.58)) * 0.44 * weight;
}

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

// Smooth mechanical retracting bridge state (zero binary flicker!)
// Returns { solid, extend (0..1), warnGlow (0..1), warning }
export function getVanishState(tile, time) {
  if (!tile || tile.type !== VANISH) {
    return { solid: true, extend: 1, warnGlow: 0, warning: false, opacity: 1 };
  }
  const period = tile.vanishPeriod || 5.0;
  const duty = tile.vanishDuty || 0.72;
  const phase = ((time + (tile.vanishPhase || 0)) % period + period) % period;
  const solidDur = period * duty;
  const warnDur = 0.68;
  const retractDur = 0.36;
  const extendDur = 0.34;

  // 1. Rising smoothly back into solid lock (0 -> extendDur)
  if (phase < extendDur) {
    const k = smoothstep(phase / extendDur);
    return { solid: k >= 0.42, extend: k, warnGlow: 0, warning: false, opacity: 1 };
  }
  // 2. Fully locked solid
  if (phase < solidDur - warnDur) {
    return { solid: true, extend: 1, warnGlow: 0, warning: false, opacity: 1 };
  }
  // 3. Smooth amber warning glow + subtle pre-retract dip (no strobe flicker!)
  if (phase < solidDur) {
    const t = (phase - (solidDur - warnDur)) / warnDur;
    const warnGlow = smoothstep(t) * (0.65 + 0.35 * Math.sin(t * Math.PI * 2));
    const extend = 1.0 - 0.08 * smoothstep(t);
    return { solid: true, extend, warnGlow, warning: true, opacity: 1 };
  }
  // 4. Smoothly retracting downward into its architectural socket
  if (phase < solidDur + retractDur) {
    const t = (phase - solidDur) / retractDur;
    const k = 1 - smoothstep(t);
    return { solid: k >= 0.38, extend: k * 0.92, warnGlow: k * 0.8, warning: true, opacity: 1 };
  }
  // 5. Fully retracted (open chasm!)
  return { solid: false, extend: 0, warnGlow: 0, warning: false, opacity: 0 };
}

export function getTileCornersAtTime(tile, time) {
  if (!tile) return null;
  if (tile.type !== WAVE) {
    return { h00: tile.h00, h10: tile.h10, h01: tile.h01, h11: tile.h11 };
  }
  const w = tile.waveWeight || 1;
  return {
    h00: tile.h00 + getWaveDelta(tile.x, tile.z, w, time),
    h10: tile.h10 + getWaveDelta(tile.x + 1, tile.z, w, time),
    h01: tile.h01 + getWaveDelta(tile.x, tile.z + 1, w, time),
    h11: tile.h11 + getWaveDelta(tile.x + 1, tile.z + 1, w, time),
  };
}
