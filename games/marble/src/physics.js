// MARBLE MADNESS — 3D Rolling-Sphere Physics, Hazards, Enemies & Waypoint AI

import { MARBLE_RADIUS, PHYSICS, TILE_TYPES } from './constants.js';
import { getTileCornersAtTime, getVanishState } from './courses.js';

const {
  NORMAL, START, GOAL, ICE, ACID, WAVE,
  CATAPULT, VACUUM, VANISH,
} = TILE_TYPES;

export function sampleSurface(course, x, z, time) {
  const gx = Math.floor(x);
  const gz = Math.floor(z);
  if (gx < 0 || gx >= course.width || gz < 0 || gz >= course.depth) return null;
  const tile = course.tiles[gz * course.width + gx];
  if (!tile) return null;

  if (tile.type === VANISH) {
    const vs = getVanishState(tile, time);
    if (!vs.solid) return null;
  }

  const corners = getTileCornersAtTime(tile, time);
  const u = x - gx;
  const v = z - gz;
  let h, dhdx, dhdz;
  if (u >= v) {
    h = corners.h00 + (corners.h10 - corners.h00) * u + (corners.h11 - corners.h10) * v;
    dhdx = corners.h10 - corners.h00;
    dhdz = corners.h11 - corners.h10;
  } else {
    h = corners.h00 + (corners.h11 - corners.h01) * u + (corners.h01 - corners.h00) * v;
    dhdx = corners.h11 - corners.h01;
    dhdz = corners.h01 - corners.h00;
  }

  const invLen = 1 / Math.hypot(-dhdx, 1, -dhdz);
  return {
    tile,
    gx,
    gz,
    h,
    nx: -dhdx * invLen,
    ny: invLen,
    nz: -dhdz * invLen,
    type: tile.type,
  };
}

export function createMarble(id, x, z, course, time = 0) {
  const surf = sampleSurface(course, x, z, time);
  const y = (surf ? surf.h : course.maxH) + MARBLE_RADIUS;
  return {
    id, // 'p1' | 'rival' | 'steelie'
    x, y, z,
    vx: 0, vy: 0, vz: 0,
    grounded: true,
    onIce: false,
    state: 'active', // 'active' | 'respawning' | 'finished'
    deathReason: null,
    respawnTimer: 0,
    invulnTimer: 0.6,
    dizzyTimer: 0,
    catapultCooldown: 0,
    catapultGrace: 0,
    deaths: 0,
    checkpointIdx: 0,
    spawnX: x,
    spawnZ: z,
    waypointIdx: 0,
    rollQuat: [0, 0, 0, 1], // [x, y, z, w]
    lastSurfaceType: NORMAL,
    speed: 0,
    mass: id === 'steelie' ? 1.45 : 1.0,
    finishedTime: null,
  };
}

function mulQuat(q, ax, ay, az, angle) {
  const half = angle * 0.5;
  const s = Math.sin(half);
  const c = Math.cos(half);
  const rx = ax * s, ry = ay * s, rz = az * s, rw = c;
  // q_new = r * q
  const [qx, qy, qz, qw] = q;
  q[0] = rw * qx + rx * qw + ry * qz - rz * qy;
  q[1] = rw * qy - rx * qz + ry * qw + rz * qx;
  q[2] = rw * qz + rx * qy - ry * qx + rz * qw;
  q[3] = rw * qw - rx * qx - ry * qy - rz * qz;
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  q[0] /= len; q[1] /= len; q[2] /= len; q[3] /= len;
}

export function killMarble(marble, reason, events, course) {
  if (marble.state !== 'active') return;
  marble.state = 'respawning';
  marble.deathReason = reason;
  marble.respawnTimer = PHYSICS.RESPAWN_DELAY;
  marble.deaths++;
  marble.vx = 0;
  marble.vy = 0;
  marble.vz = 0;
  marble.dizzyTimer = 0;

  // Choose checkpoint respawn position
  const cp = course.checkpoints[Math.min(marble.checkpointIdx, course.checkpoints.length - 1)];
  if (cp) {
    const offset = marble.id === 'rival' ? 0.45 : (marble.id === 'p1' ? -0.25 : 0);
    marble.spawnX = cp.x + offset;
    marble.spawnZ = cp.z;
  }

  events.push({
    type: 'death',
    reason,
    marbleId: marble.id,
    x: marble.x,
    y: marble.y,
    z: marble.z,
  });
}

export function stepMarble(marble, course, dt, time, input, events) {
  if (marble.state === 'finished') {
    // Gently slow down inside goal pad
    marble.vx *= Math.max(0, 1 - dt * 5);
    marble.vz *= Math.max(0, 1 - dt * 5);
    marble.x += marble.vx * dt;
    marble.z += marble.vz * dt;
    const surf = sampleSurface(course, marble.x, marble.z, time);
    if (surf) marble.y = surf.h + MARBLE_RADIUS;
    marble.speed = Math.hypot(marble.vx, marble.vz);
    return;
  }

  if (marble.state === 'respawning') {
    marble.respawnTimer -= dt;
    if (marble.respawnTimer <= 0) {
      marble.state = 'active';
      marble.deathReason = null;
      marble.x = marble.spawnX;
      marble.z = marble.spawnZ;
      const surf = sampleSurface(course, marble.x, marble.z, time);
      marble.y = (surf ? surf.h : course.maxH) + MARBLE_RADIUS + 0.65;
      marble.vx = 0;
      marble.vy = 0;
      marble.vz = 0;
      marble.grounded = false;
      marble.invulnTimer = PHYSICS.RESPAWN_INVULN;
      marble.catapultGrace = 0.6;
      // Re-align AI waypoint index to nearest waypoint near respawn
      if (course.waypoints.length > 0) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < course.waypoints.length; i++) {
          const d = Math.hypot(course.waypoints[i].x - marble.x, course.waypoints[i].z - marble.z);
          if (d < bestDist) { bestDist = d; bestIdx = i; }
        }
        marble.waypointIdx = bestIdx;
      }
      events.push({ type: 'respawn', marbleId: marble.id, x: marble.x, y: marble.y, z: marble.z });
    }
    return;
  }

  if (marble.invulnTimer > 0) marble.invulnTimer = Math.max(0, marble.invulnTimer - dt);
  if (marble.dizzyTimer > 0) marble.dizzyTimer = Math.max(0, marble.dizzyTimer - dt);
  if (marble.catapultCooldown > 0) marble.catapultCooldown = Math.max(0, marble.catapultCooldown - dt);
  if (marble.catapultGrace > 0) marble.catapultGrace = Math.max(0, marble.catapultGrace - dt);

  // Convert screen-aligned input (ix: screen right, iz: screen down) into isometric world XZ:
  // Screen Right = (+1, -1)/sqrt2, Screen Down = (+1, +1)/sqrt2
  const SQRT1_2 = Math.SQRT1_2;
  let inX = input ? input.x : 0;
  let inZ = input ? input.z : 0;
  let impX = input ? (input.impulseX || 0) : 0;
  let impZ = input ? (input.impulseZ || 0) : 0;

  // Dizzy wobble distortion (authentic Marble Madness medium-drop stun!)
  if (marble.dizzyTimer > 0) {
    const wob = Math.sin(time * 20) * 0.48;
    const c = Math.cos(wob), s = Math.sin(wob);
    const nx = inX * c - inZ * s;
    const nz = inX * s + inZ * c;
    inX = nx * 0.55;
    inZ = nz * 0.55;
    impX *= 0.4;
    impZ *= 0.4;
  }

  const worldInX = (inX + inZ) * SQRT1_2;
  const worldInZ = (-inX + inZ) * SQRT1_2;
  const worldImpX = (impX + impZ) * SQRT1_2;
  const worldImpZ = (-impX + impZ) * SQRT1_2;

  const surfBefore = sampleSurface(course, marble.x, marble.z, time);
  const onIce = Boolean(marble.grounded && surfBefore && surfBefore.type === ICE);
  marble.onIce = onIce;

  const ctrlScale = !marble.grounded
    ? PHYSICS.AIR_CONTROL
    : (onIce ? PHYSICS.ICE_CONTROL : 1.0);

  // Apply continuous acceleration + trackball flick impulse
  marble.vx += worldInX * PHYSICS.INPUT_ACCEL * ctrlScale * dt + worldImpX * ctrlScale;
  marble.vz += worldInZ * PHYSICS.INPUT_ACCEL * ctrlScale * dt + worldImpZ * ctrlScale;

  // Slope gravity when grounded
  if (marble.grounded && surfBefore) {
    marble.vx += surfBefore.nx * PHYSICS.SLOPE_GRAVITY * dt;
    marble.vz += surfBefore.nz * PHYSICS.SLOPE_GRAVITY * dt;
  }

  // Vacuum suction pull!
  for (const vac of course.vacuums) {
    const dx = vac.x - marble.x;
    const dz = vac.z - marble.z;
    const dist = Math.hypot(dx, dz);
    if (dist < vac.radius) {
      const vacSurf = sampleSurface(course, vac.x, vac.z, time);
      const dy = vacSurf ? Math.abs(marble.y - (vacSurf.h + MARBLE_RADIUS)) : 0;
      if (dy < 2.2) {
        if (dist < 0.42 && marble.invulnTimer <= 0 && marble.id !== 'steelie') {
          killMarble(marble, 'vacuum', events, course);
          return;
        }
        const pull = (1 - dist / vac.radius) * vac.strength;
        const inv = 1 / Math.max(0.08, dist);
        marble.vx += dx * inv * pull * dt;
        marble.vz += dz * inv * pull * dt;
      }
    }
  }

  // Friction / drag
  const drag = !marble.grounded
    ? PHYSICS.AIR_DRAG
    : (onIce ? PHYSICS.ICE_DRAG : PHYSICS.GROUND_DRAG);
  const damp = Math.exp(-drag * dt);
  marble.vx *= damp;
  marble.vz *= damp;

  // Clamp horizontal speed
  const horizSpeed = Math.hypot(marble.vx, marble.vz);
  if (horizSpeed > PHYSICS.MAX_SPEED) {
    const scale = PHYSICS.MAX_SPEED / horizSpeed;
    marble.vx *= scale;
    marble.vz *= scale;
  }

  // Vertical gravity
  marble.vy -= PHYSICS.GRAVITY * dt;

  // Integrate position
  marble.x += marble.vx * dt;
  marble.z += marble.vz * dt;
  marble.y += marble.vy * dt;

  // Wall collision check (8 perimeter points at MARBLE_RADIUS * 0.94)
  const probeR = MARBLE_RADIUS * 0.94;
  let pushX = 0, pushZ = 0, wallHits = 0;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const cx = Math.cos(ang);
    const cz = Math.sin(ang);
    const px = marble.x + cx * probeR;
    const pz = marble.z + cz * probeR;
    const s = sampleSurface(course, px, pz, time);
    if (s && s.h > (marble.y - MARBLE_RADIUS) + PHYSICS.STEP_UP_TOLERANCE) {
      pushX -= cx;
      pushZ -= cz;
      wallHits++;
    }
  }
  if (wallHits > 0) {
    const len = Math.hypot(pushX, pushZ) || 1;
    const nx = pushX / len;
    const nz = pushZ / len;
    marble.x += nx * 0.06;
    marble.z += nz * 0.06;
    const vn = marble.vx * nx + marble.vz * nz;
    if (vn < 0) {
      const impact = -vn;
      marble.vx -= (1 + PHYSICS.WALL_BOUNCE) * vn * nx;
      marble.vz -= (1 + PHYSICS.WALL_BOUNCE) * vn * nz;
      if (impact > 2.2) {
        events.push({ type: 'wall', marbleId: marble.id, speed: impact, x: marble.x, y: marble.y, z: marble.z });
      }
    }
  }

  // Pinball Bumper collisions
  for (const bmp of course.bumpers) {
    const dx = marble.x - bmp.x;
    const dz = marble.z - bmp.z;
    const dist = Math.hypot(dx, dz);
    const minD = MARBLE_RADIUS + bmp.radius;
    if (dist < minD) {
      const bSurf = sampleSurface(course, bmp.x, bmp.z, time);
      if (!bSurf || Math.abs(marble.y - (bSurf.h + MARBLE_RADIUS)) < 1.3) {
        const inv = 1 / Math.max(0.001, dist);
        const nx = dx * inv;
        const nz = dz * inv;
        marble.x = bmp.x + nx * (minD + 0.02);
        marble.z = bmp.z + nz * (minD + 0.02);
        marble.vx = nx * bmp.bounce;
        marble.vz = nz * bmp.bounce;
        events.push({ type: 'bumper', marbleId: marble.id, x: bmp.x, y: marble.y, z: bmp.z });
      }
    }
  }

  // Ground support check
  const surf = sampleSurface(course, marble.x, marble.z, time);
  if (surf) {
    const targetY = surf.h + MARBLE_RADIUS;
    const wasGrounded = marble.grounded;
    if (marble.y <= targetY + (wasGrounded ? 0.16 : 0.04) && marble.y >= targetY - 0.85) {
      const impactVy = -marble.vy;
      marble.y = targetY;
      marble.vy = Math.max(0, marble.vy);
      marble.grounded = true;
      marble.lastSurfaceType = surf.type;

      // Landing impact evaluation (shatter / dizzy / thud)
      if (!wasGrounded && marble.catapultGrace <= 0 && marble.invulnTimer <= 0) {
        if (impactVy >= PHYSICS.SHATTER_IMPACT_VY && marble.id !== 'steelie') {
          killMarble(marble, 'shatter', events, course);
          return;
        } else if (impactVy >= PHYSICS.DIZZY_IMPACT_VY && marble.id !== 'steelie') {
          marble.dizzyTimer = PHYSICS.DIZZY_DURATION;
          events.push({ type: 'dizzy', marbleId: marble.id, x: marble.x, y: marble.y, z: marble.z });
        } else if (impactVy > 3.2) {
          events.push({ type: 'land', marbleId: marble.id, speed: impactVy, x: marble.x, y: marble.y, z: marble.z });
        }
      } else if (!wasGrounded && impactVy > 3.0) {
        events.push({ type: 'land', marbleId: marble.id, speed: impactVy * 0.6, x: marble.x, y: marble.y, z: marble.z });
      }

      // Tile hazard / special triggers
      if (surf.type === ACID && marble.invulnTimer <= 0 && marble.id !== 'steelie') {
        killMarble(marble, 'acid', events, course);
        return;
      }

      if (surf.type === CATAPULT && surf.tile.catapult && marble.catapultCooldown <= 0) {
        const cat = surf.tile.catapult;
        const tSurf = sampleSurface(course, cat.targetX, cat.targetZ, time + cat.flightTime);
        const ty = (tSurf ? tSurf.h : surf.h) + MARBLE_RADIUS + 0.15;
        const T = cat.flightTime;
        marble.vx = (cat.targetX - marble.x) / T;
        marble.vz = (cat.targetZ - marble.z) / T;
        marble.vy = (ty - marble.y + 0.5 * PHYSICS.GRAVITY * T * T) / T;
        marble.grounded = false;
        marble.catapultCooldown = 1.25;
        marble.catapultGrace = T + 0.45;
        events.push({ type: 'catapult', marbleId: marble.id, x: cat.x, y: marble.y, z: cat.z });
      }

      if (surf.type === GOAL && marble.id !== 'steelie') {
        marble.state = 'finished';
        marble.finishedTime = time;
        events.push({ type: 'goal', marbleId: marble.id, x: marble.x, y: marble.y, z: marble.z });
        return;
      }
    } else if (marble.y < targetY - 0.85) {
      // Under cliff overhang — keep falling
      marble.grounded = false;
    } else {
      marble.grounded = false;
    }
  } else {
    marble.grounded = false;
  }

  // Update checkpoints as player advances
  if (marble.grounded && marble.lastSurfaceType !== ACID && marble.lastSurfaceType !== VANISH) {
    for (let i = marble.checkpointIdx + 1; i < course.checkpoints.length; i++) {
      const cp = course.checkpoints[i];
      if (Math.hypot(marble.x - cp.x, marble.z - cp.z) < 2.6) {
        marble.checkpointIdx = i;
        marble.spawnX = cp.x;
        marble.spawnZ = cp.z;
        events.push({ type: 'checkpoint', marbleId: marble.id, index: i, x: cp.x, y: marble.y, z: cp.z });
      }
    }
  }

  // Void fall check
  if (marble.y < course.minH - PHYSICS.VOID_KILL_OFFSET) {
    if (marble.id === 'steelie') {
      marble.state = 'respawning';
      marble.respawnTimer = 4.0;
    } else {
      killMarble(marble, 'fall', events, course);
    }
    return;
  }

  // Quaternion rolling rotation from velocity
  const spd = Math.hypot(marble.vx, marble.vz);
  marble.speed = spd;
  if (spd > 0.01) {
    const rollAxisX = marble.vz / spd;
    const rollAxisZ = -marble.vx / spd;
    const angle = (spd * dt) / MARBLE_RADIUS;
    mulQuat(marble.rollQuat, rollAxisX, 0, rollAxisZ, angle);
  }
}

// Elastic 3D marble-to-marble collision (Player vs Rival, Player vs Steelie)
export function resolveMarbleCollision(a, b, events) {
  if (a.state !== 'active' || b.state !== 'active') return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dy, dz);
  const minD = MARBLE_RADIUS * 2.02;
  if (dist >= minD || dist < 0.0001) return;

  const nx = dx / dist;
  const nz = dz / dist;
  const overlap = minD - dist;
  const totalMass = a.mass + b.mass;
  a.x -= nx * overlap * (b.mass / totalMass);
  a.z -= nz * overlap * (b.mass / totalMass);
  b.x += nx * overlap * (a.mass / totalMass);
  b.z += nz * overlap * (a.mass / totalMass);

  const rvx = b.vx - a.vx;
  const rvz = b.vz - a.vz;
  const vn = rvx * nx + rvz * nz;
  if (vn > 0) return;

  const j = (-(1 + PHYSICS.MARBLE_BOUNCE) * vn) / (1 / a.mass + 1 / b.mass);
  a.vx -= (j / a.mass) * nx;
  a.vz -= (j / a.mass) * nz;
  b.vx += (j / b.mass) * nx;
  b.vz += (j / b.mass) * nz;

  events.push({
    type: 'clack',
    speed: Math.abs(vn),
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
    z: (a.z + b.z) * 0.5,
  });
}

// ============================================================================
// ENEMY RUNTIME INSTANCES & UPDATE
// ============================================================================
export function createEnemyStates(course, time = 0) {
  return course.enemies.map((spec, idx) => {
    const base = {
      id: `enemy_${idx}`,
      type: spec.type,
      spec,
      x: spec.x,
      z: spec.z,
      y: 0,
      vx: spec.vx || 0,
      vz: spec.vz || 0,
      phase: spec.phase || idx * 1.1,
      hopPhase: 0,
      chompPhase: 0,
      walkPhase: 0,
      aggro: false,
      lookX: 0,
      lookZ: 1,
      stepFromX: spec.x,
      stepFromY: 0,
      stepFromZ: spec.z,
      stepToX: spec.x,
      stepToY: 0,
      stepToZ: spec.z,
      stepFrac: 0,
      homeX: spec.x,
      homeZ: spec.z,
      marble: null,
    };
    const surf = sampleSurface(course, spec.x, spec.z, time);
    base.y = surf ? surf.h : course.maxH;
    base.stepFromY = base.y;
    base.stepToY = base.y;

    if (spec.type === 'steelie') {
      base.marble = createMarble('steelie', spec.x, spec.z, course, time);
      base.marble.spawnX = spec.x;
      base.marble.spawnZ = spec.z;
    }
    return base;
  });
}

export function stepEnemies(enemies, marbles, course, dt, time, events) {
  const p1 = marbles[0];

  for (const en of enemies) {
    if (en.type === 'steelie' && en.marble) {
      const m = en.marble;
      let tx = en.homeX + Math.cos(time * 1.1 + en.phase) * (en.spec.patrolRadius || 2.2) * 0.55;
      let tz = en.homeZ + Math.sin(time * 0.9 + en.phase) * (en.spec.patrolRadius || 2.2) * 0.55;
      en.aggro = false;

      // Aggressive ramming if P1 is nearby & not far from home
      if (p1 && p1.state === 'active') {
        const dPlayer = Math.hypot(p1.x - m.x, p1.z - m.z);
        const dHome = Math.hypot(p1.x - en.homeX, p1.z - en.homeZ);
        if (dPlayer < (en.spec.aggroRadius || 4.8) && dHome < (en.spec.patrolRadius || 3.2) + 2.4) {
          tx = p1.x;
          tz = p1.z;
          en.aggro = true;
        }
      }

      const dx = tx - m.x;
      const dz = tz - m.z;
      const d = Math.hypot(dx, dz) || 1;
      const push = en.aggro ? 0.68 : 0.48;
      // Convert world direction back to screen-aligned input for stepMarble
      const wx = (dx / d) * push;
      const wz = (dz / d) * push;
      const ix = (wx - wz) * Math.SQRT1_2;
      const iz = (wx + wz) * Math.SQRT1_2;

      stepMarble(m, course, dt, time, { x: ix, z: iz }, events);
      en.x = m.x;
      en.y = m.y;
      en.z = m.z;

      for (const target of marbles) {
        resolveMarbleCollision(target, m, events);
      }
    } else if (en.type === 'muncher') {
      en.chompPhase += dt * 7.8;
      en.walkPhase += dt * 9.5;
      en.x += en.vx * dt;
      en.z += en.vz * dt;
      if (en.x < en.spec.minX) { en.x = en.spec.minX; en.vx = Math.abs(en.vx); }
      if (en.x > en.spec.maxX) { en.x = en.spec.maxX; en.vx = -Math.abs(en.vx); }
      if (en.z < en.spec.minZ) { en.z = en.spec.minZ; en.vz = Math.abs(en.vz); }
      if (en.z > en.spec.maxZ) { en.z = en.spec.maxZ; en.vz = -Math.abs(en.vz); }
      const surf = sampleSurface(course, en.x, en.z, time);
      en.y = surf ? surf.h : en.y;

      // Track Player 1 with hooded eyes when nearby!
      if (p1 && p1.state === 'active' && Math.hypot(p1.x - en.x, p1.z - en.z) < 5.5) {
        en.lookX = p1.x - en.x;
        en.lookZ = p1.z - en.z;
      } else {
        en.lookX = en.vx;
        en.lookZ = en.vz;
      }

      for (const m of marbles) {
        if (m.state !== 'active' || m.invulnTimer > 0) continue;
        const dist = Math.hypot(m.x - en.x, m.z - en.z);
        if (dist < 0.62 && Math.abs(m.y - (en.y + MARBLE_RADIUS)) < 0.75) {
          killMarble(m, 'muncher', events, course);
        }
      }
    } else if (en.type === 'slinky') {
      // Discrete step-by-step slinky somersault strides along the ramp/staircase!
      const spd = (en.spec.speed || 2.4) * 0.62;
      en.hopPhase += dt * spd;
      const spanX = (en.spec.endX - en.spec.startX);
      const spanZ = (en.spec.endZ - en.spec.startZ);
      const totalDist = Math.hypot(spanX, spanZ) || 1;
      const numSteps = Math.max(3, Math.round(totalDist / 1.15));
      const cycle = en.hopPhase % numSteps;
      const stepIdx = Math.floor(cycle);
      const frac = cycle - stepIdx; // 0..1 within current somersault flip
      const t0 = stepIdx / numSteps;
      const t1 = Math.min(1, (stepIdx + 1) / numSteps);

      en.stepFromX = en.spec.startX + spanX * t0;
      en.stepFromZ = en.spec.startZ + spanZ * t0;
      en.stepToX = en.spec.startX + spanX * t1;
      en.stepToZ = en.spec.startZ + spanZ * t1;
      const s0 = sampleSurface(course, en.stepFromX, en.stepFromZ, time);
      const s1 = sampleSurface(course, en.stepToX, en.stepToZ, time);
      en.stepFromY = s0 ? s0.h : en.y;
      en.stepToY = s1 ? s1.h : en.stepFromY;
      en.stepFrac = frac;

      // Center collision position tracks landing foot during impact phase
      const activeX = en.stepFromX + (en.stepToX - en.stepFromX) * frac;
      const activeZ = en.stepFromZ + (en.stepToZ - en.stepFromZ) * frac;
      const baseH = en.stepFromY + (en.stepToY - en.stepFromY) * frac;
      const hopArc = Math.sin(frac * Math.PI);
      en.x = activeX;
      en.z = activeZ;
      en.y = baseH + hopArc * 0.95;

      // Slinky squashes marble when planting down on a tile
      if (hopArc < 0.45) {
        for (const m of marbles) {
          if (m.state !== 'active' || m.invulnTimer > 0) continue;
          const dist = Math.hypot(m.x - en.x, m.z - en.z);
          if (dist < 0.56 && Math.abs(m.y - (baseH + MARBLE_RADIUS)) < 0.78) {
            killMarble(m, 'slinky', events, course);
          }
        }
      }
    } else if (en.type === 'slug') {
      // Iconic Marble Madness undulating toxic Acid Slug!
      en.walkPhase += dt * 5.2;
      en.x += en.vx * dt;
      en.z += en.vz * dt;
      if (en.x < en.spec.minX) { en.x = en.spec.minX; en.vx = Math.abs(en.vx); }
      if (en.x > en.spec.maxX) { en.x = en.spec.maxX; en.vx = -Math.abs(en.vx); }
      if (en.z < en.spec.minZ) { en.z = en.spec.minZ; en.vz = Math.abs(en.vz); }
      if (en.z > en.spec.maxZ) { en.z = en.spec.maxZ; en.vz = -Math.abs(en.vz); }
      const surf = sampleSurface(course, en.x, en.z, time);
      en.y = surf ? surf.h : en.y;

      for (const m of marbles) {
        if (m.state !== 'active' || m.invulnTimer > 0) continue;
        const dist = Math.hypot(m.x - en.x, m.z - en.z);
        if (dist < 0.58 && Math.abs(m.y - (en.y + MARBLE_RADIUS)) < 0.65) {
          killMarble(m, 'acid', events, course);
        }
      }
    } else if (en.type === 'hammer') {
      const osc = Math.sin(time * (en.spec.speed || 2.5) + (en.spec.phase || 0));
      const offset = osc * (en.spec.range || 2.2) * 0.5;
      en.x = en.homeX + (en.spec.axis === 'x' ? offset : 0);
      en.z = en.homeZ + (en.spec.axis === 'z' ? offset : 0);
      const surf = sampleSurface(course, en.x, en.z, time);
      en.y = surf ? surf.h : en.y;

      const velOsc = Math.cos(time * (en.spec.speed || 2.5) + (en.spec.phase || 0)) * (en.spec.speed || 2.5) * (en.spec.range || 2.2) * 0.5;
      for (const m of marbles) {
        if (m.state !== 'active') continue;
        const dx = m.x - en.x;
        const dz = m.z - en.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.72 && Math.abs(m.y - (en.y + MARBLE_RADIUS)) < 0.9) {
          const inv = 1 / Math.max(0.01, dist);
          m.x = en.x + dx * inv * 0.75;
          m.z = en.z + dz * inv * 0.75;
          m.vx += (en.spec.axis === 'x' ? velOsc * 1.45 : dx * inv * 6.5);
          m.vz += (en.spec.axis === 'z' ? velOsc * 1.45 : dz * inv * 6.5);
          events.push({ type: 'bumper', marbleId: m.id, x: en.x, y: en.y + 0.4, z: en.z });
        }
      }
    }
  }
}

// ============================================================================
// WAYPOINT AI STEERING (Attract Demo & VS AI Red Rival)
// ============================================================================
export function computeAiInput(marble, course, enemies, time, skill = 0.88) {
  if (marble.state !== 'active' || !course.waypoints.length) return { x: 0, z: 0 };

  // Advance waypoint when close
  while (marble.waypointIdx < course.waypoints.length - 1) {
    const wp = course.waypoints[marble.waypointIdx];
    const dist = Math.hypot(wp.x - marble.x, wp.z - marble.z);
    if (dist < 1.35) {
      marble.waypointIdx++;
    } else {
      break;
    }
  }

  const wp = course.waypoints[Math.min(marble.waypointIdx, course.waypoints.length - 1)];
  let dx = wp.x - marble.x;
  let dz = wp.z - marble.z;
  const dist = Math.hypot(dx, dz) || 1;

  // Check if next tile ahead is an unsolid vanishing tile -> brake and wait!
  const lookX = marble.x + (dx / dist) * 1.15;
  const lookZ = marble.z + (dz / dist) * 1.15;
  const gx = Math.floor(lookX);
  const gz = Math.floor(lookZ);
  if (gx >= 0 && gx < course.width && gz >= 0 && gz < course.depth) {
    const aheadTile = course.tiles[gz * course.width + gx];
    if (aheadTile && aheadTile.type === VANISH) {
      const vs = getVanishState(aheadTile, time);
      if (!vs.solid || vs.warning) {
        // Brake in place
        const bx = -marble.vx * 0.35;
        const bz = -marble.vz * 0.35;
        return {
          x: (bx - bz) * Math.SQRT1_2,
          z: (bx + bz) * Math.SQRT1_2,
        };
      }
    }
  }

  // Gentle obstacle avoidance for munchers/slinkies/slugs
  let avoidX = 0, avoidZ = 0;
  for (const en of enemies) {
    if (en.type === 'muncher' || en.type === 'slinky' || en.type === 'slug') {
      const ex = marble.x - en.x;
      const ez = marble.z - en.z;
      const ed = Math.hypot(ex, ez);
      if (ed < 1.9 && ed > 0.05) {
        avoidX += (ex / ed) * (1.9 - ed) * 0.65;
        avoidZ += (ez / ed) * (1.9 - ed) * 0.65;
      }
    }
  }

  // PD controller toward waypoint so AI doesn't overshoot corners
  const desiredSpeed = Math.min(7.8 * skill, Math.max(2.8, dist * 2.4));
  const desVx = (dx / dist) * desiredSpeed + avoidX * 2.5;
  const desVz = (dz / dist) * desiredSpeed + avoidZ * 2.5;

  let steerWorldX = (desVx - marble.vx) * 0.42;
  let steerWorldZ = (desVz - marble.vz) * 0.42;
  const mag = Math.hypot(steerWorldX, steerWorldZ);
  if (mag > 1) {
    steerWorldX /= mag;
    steerWorldZ /= mag;
  }

  // Inverse isometric transform (world XZ -> screen input)
  return {
    x: (steerWorldX - steerWorldZ) * Math.SQRT1_2,
    z: (steerWorldX + steerWorldZ) * Math.SQRT1_2,
  };
}
