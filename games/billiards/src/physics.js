// ISO BILLIARDS 3D — 3D Rigid-Body Spin Physics Simulation & Aim Raycaster

import {
  BALL_RADIUS,
  BALL_SPECS,
  FOOT_SPOT_X,
  HALF_L,
  HALF_W,
  HEAD_SPOT_X,
  KNUCKLE_RADIUS,
  PHYSICS,
  POCKETS,
  buildTableSegments,
} from './constants.js';

const {
  GRAVITY,
  SUBSTEPS,
  MU_SLIDE,
  MU_ROLL,
  MU_SPIN_Z,
  BALL_RESTITUTION,
  BALL_FRICTION,
  CUSHION_RESTITUTION,
  CUSHION_FRICTION,
  STOP_SPEED,
  STOP_SPIN,
} = PHYSICS;

const R = BALL_RADIUS;
const R2 = R * 2;
const R2_SQ = R2 * R2;

const TABLE_GEO = buildTableSegments();

// Lightweight unit quaternion multiply & rotation-from-angular-velocity
function integrateQuaternion(q, wx, wy, wz, dt) {
  const wLen = Math.hypot(wx, wy, wz);
  if (wLen < 1e-7) return;
  const halfAngle = 0.5 * wLen * dt;
  const s = Math.sin(halfAngle) / wLen;
  const dqX = wx * s;
  const dqY = wy * s;
  const dqZ = wz * s;
  const dqW = Math.cos(halfAngle);

  // q' = dq * q (world-space angular velocity)
  const qx = q.x;
  const qy = q.y;
  const qz = q.z;
  const qw = q.w;

  q.x = dqW * qx + dqX * qw + dqY * qz - dqZ * qy;
  q.y = dqW * qy - dqX * qz + dqY * qw + dqZ * qx;
  q.z = dqW * qz + dqX * qy - dqY * qx + dqZ * qw;
  q.w = dqW * qw - dqX * qx - dqY * qy - dqZ * qz;

  const inv = 1 / Math.hypot(q.x, q.y, q.z, q.w);
  q.x *= inv;
  q.y *= inv;
  q.z *= inv;
  q.w *= inv;
}

export class BilliardsPhysics {
  constructor() {
    this.balls = [];
    this.segments = TABLE_GEO.segments;
    this.knuckles = TABLE_GEO.knuckles;
    this.shotEvents = null;
    this.resetRack();
  }

  createBall(spec, x, z) {
    // Randomize initial orientation slightly for natural rack look (keep number facing somewhat upward)
    const yaw = (spec.id * 1.37) % (Math.PI * 2);
    return {
      id: spec.id,
      group: spec.group,
      name: spec.name,
      color: spec.color,
      stripe: spec.stripe,
      x,
      y: R,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      wx: 0,
      wy: 0,
      wz: 0,
      quat: { x: 0, y: Math.sin(yaw * 0.5), z: 0, w: Math.cos(yaw * 0.5) },
      pocketed: false,
      dropping: false,
      dropPocketId: -1,
      dropProgress: 0,
    };
  }

  resetRack() {
    this.balls = [];
    // Cue ball at head spot
    this.balls.push(this.createBall(BALL_SPECS[0], HEAD_SPOT_X, 0));

    // Official WPA 8-ball triangle rack:
    // Row 0 (apex at foot spot): 1-ball
    // Row 2 center (index 4): 8-ball
    // Back corners (indices 10 and 14): one solid and one stripe!
    // Remaining slots alternate solids & stripes cleanly
    const rackOrder = [
      1,              // row 0: apex
      9, 2,           // row 1
      3, 8, 10,       // row 2: 8-ball in exact center
      11, 4, 12, 5,   // row 3
      6, 13, 7, 14, 15, // row 4: solid (6) in one corner, stripe (15) in the other
    ];

    const spacing = BALL_RADIUS * 2.006; // Tiny realistic gap (~0.17 mm) for clean break impulse propagation
    const rowDx = spacing * Math.sqrt(3) * 0.5;

    let idx = 0;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col <= row; col++) {
        const ballId = rackOrder[idx++];
        const spec = BALL_SPECS[ballId];
        // Tiny sub-millimeter rack jitter makes every break organically unique
        const jitterX = (Math.random() - 0.5) * 0.0005;
        const jitterZ = (Math.random() - 0.5) * 0.0005;
        const x = FOOT_SPOT_X + row * rowDx + jitterX;
        const z = (col - row * 0.5) * spacing + jitterZ;
        this.balls.push(this.createBall(spec, x, z));
      }
    }
    this.resetShotEvents();
  }

  getCueBall() {
    return this.balls[0];
  }

  getBallById(id) {
    return this.balls.find((b) => b.id === id) || null;
  }

  resetShotEvents() {
    this.shotEvents = {
      firstBallHit: null,
      pocketedBalls: [],
      railHitsAfterContact: new Set(),
      allRailHits: new Set(),
      cueHitRail: false,
      anyBallHit: false,
    };
  }

  // Strike cue ball with realistic 3D follow / draw / English spin
  // spinX in [-1, 1] (+ right English, - left English)
  // spinY in [-1, 1] (+ top/follow, - back/draw)
  strikeCueBall(dirX, dirZ, power01, spinX = 0, spinY = 0) {
    const cue = this.getCueBall();
    if (!cue || cue.pocketed || cue.dropping) return 0;

    const len = Math.hypot(dirX, dirZ);
    if (len < 1e-6) return 0;
    const ux = dirX / len;
    const uz = dirZ / len;

    const p = Math.max(0, Math.min(1, power01));
    // Slightly non-linear power curve gives fine touch on soft shots AND booming breaks at 100%
    const speed = PHYSICS.MIN_SHOT_SPEED + Math.pow(p, 1.38) * (PHYSICS.MAX_SHOT_SPEED - PHYSICS.MIN_SHOT_SPEED);

    // Clamp tip offset to safe circular miscue envelope
    let sx = Math.max(-1, Math.min(1, spinX));
    let sy = Math.max(-1, Math.min(1, spinY));
    const sMag = Math.hypot(sx, sy);
    if (sMag > 1) {
      sx /= sMag;
      sy /= sMag;
    }
    const maxTip = PHYSICS.MAX_TIP_OFFSET;
    const h = sy * maxTip; // vertical offset / R
    const a = sx * maxTip; // horizontal offset / R

    // Realistic tiny cue-ball squirt (deflection) with heavy English
    const squirtAngle = -a * 0.018 * (0.4 + 0.6 * p);
    const cosS = Math.cos(squirtAngle);
    const sinS = Math.sin(squirtAngle);
    const vxDir = ux * cosS - uz * sinS;
    const vzDir = ux * sinS + uz * cosS;

    cue.vx = vxDir * speed;
    cue.vz = vzDir * speed;
    cue.vy = 0;

    // Solid sphere I = 2/5 m R^2 => omega = (5/2) * (offset / R) * (v / R)
    // Natural rolling angular velocity for velocity (vx, vz) is (vz/R, 0, -vx/R)
    const spinFactor = 2.5 * h;
    cue.wx = (cue.vz / R) * spinFactor;
    cue.wz = (-cue.vx / R) * spinFactor;
    cue.wy = 2.5 * a * (speed / R);

    this.resetShotEvents();
    return speed;
  }

  isValidCuePlacement(x, z, behindHeadString = false) {
    const minX = -HALF_L + R + 0.004;
    const maxX = behindHeadString ? HEAD_SPOT_X - 0.002 : HALF_L - R - 0.004;
    const minZ = -HALF_W + R + 0.004;
    const maxZ = HALF_W - R - 0.004;

    if (x < minX || x > maxX || z < minZ || z > maxZ) return false;

    // Keep out of pocket wells
    for (const p of POCKETS) {
      if (Math.hypot(x - p.x, z - p.z) < p.r + R * 0.35) return false;
    }

    // No overlap with any active ball
    const minDist = R2 + 0.003;
    for (const b of this.balls) {
      if (b.id === 0 || b.pocketed || b.dropping) continue;
      if (Math.hypot(x - b.x, z - b.z) < minDist) return false;
    }
    return true;
  }

  // Clamp & nudge a desired position to the nearest valid cue-ball spot
  findNearestValidCueSpot(targetX, targetZ, behindHeadString = false) {
    const minX = -HALF_L + R + 0.006;
    const maxX = behindHeadString ? HEAD_SPOT_X - 0.004 : HALF_L - R - 0.006;
    const minZ = -HALF_W + R + 0.006;
    const maxZ = HALF_W - R - 0.006;

    const cx = Math.max(minX, Math.min(maxX, targetX));
    const cz = Math.max(minZ, Math.min(maxZ, targetZ));

    if (this.isValidCuePlacement(cx, cz, behindHeadString)) {
      return { x: cx, z: cz, valid: true };
    }

    // Radial spiral search around cursor so ball-in-hand glides smoothly around obstacles
    for (let rad = 0.015; rad <= 0.35; rad += 0.015) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const tx = Math.max(minX, Math.min(maxX, cx + Math.cos(ang) * rad));
        const tz = Math.max(minZ, Math.min(maxZ, cz + Math.sin(ang) * rad));
        if (this.isValidCuePlacement(tx, tz, behindHeadString)) {
          return { x: tx, z: tz, valid: true };
        }
      }
    }
    return { x: HEAD_SPOT_X, z: 0, valid: false };
  }

  placeCueBall(x, z) {
    const cue = this.getCueBall();
    cue.x = x;
    cue.y = R;
    cue.z = z;
    cue.vx = 0;
    cue.vy = 0;
    cue.vz = 0;
    cue.wx = 0;
    cue.wy = 0;
    cue.wz = 0;
    cue.pocketed = false;
    cue.dropping = false;
    cue.dropPocketId = -1;
    cue.dropProgress = 0;
  }

  areBallsMoving() {
    for (const b of this.balls) {
      if (b.pocketed) continue;
      if (b.dropping) return true;
      if (Math.hypot(b.vx, b.vz) > STOP_SPEED) return true;
      if (Math.hypot(b.wx, b.wy, b.wz) > STOP_SPIN * 1.5) return true;
    }
    return false;
  }

  // Advance physics by dt seconds; returns list of audio/VFX impact events for this frame
  step(dt) {
    const events = [];
    const clampedDt = Math.min(dt, 0.04);
    const subDt = clampedDt / SUBSTEPS;

    for (let s = 0; s < SUBSTEPS; s++) {
      this._substep(subDt, events);
    }

    return events;
  }

  _substep(dt, events) {
    const balls = this.balls;
    const n = balls.length;

    // 1. Integrate positions, cloth friction, spin transition, and pocket drops
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.pocketed) continue;

      if (b.dropping) {
        const p = POCKETS[b.dropPocketId];
        b.dropProgress += dt * 4.4;
        // Pull softly toward pocket well center while falling under gravity
        b.x += (p.x - b.x) * Math.min(1, dt * 14);
        b.z += (p.z - b.z) * Math.min(1, dt * 14);
        b.vy -= GRAVITY * dt * 1.15;
        b.y += b.vy * dt;
        integrateQuaternion(b.quat, b.wx, b.wy, b.wz, dt);
        b.wx *= Math.max(0, 1 - dt * 4);
        b.wy *= Math.max(0, 1 - dt * 4);
        b.wz *= Math.max(0, 1 - dt * 4);
        if (b.y <= -R * 3.1 || b.dropProgress >= 1.25) {
          b.pocketed = true;
          b.dropping = false;
          b.vx = b.vy = b.vz = 0;
          b.wx = b.wy = b.wz = 0;
        }
        continue;
      }

      // Advance position
      b.x += b.vx * dt;
      b.z += b.vz * dt;

      // Cloth contact velocity (relative slip of bottom of ball against felt)
      // r_contact = (0, -R, 0) => omega x r_contact = (wz * R, 0, -wx * R)
      const slipX = b.vx + b.wz * R;
      const slipZ = b.vz - b.wx * R;
      const slipSpeed = Math.hypot(slipX, slipZ);

      if (slipSpeed > 0.008) {
        // SLIDING REGIME: cloth kinetic friction drives ball toward pure rolling
        const maxSlipDelta = (7 / 2) * MU_SLIDE * GRAVITY * dt;
        const ux = slipX / slipSpeed;
        const uz = slipZ / slipSpeed;

        if (maxSlipDelta >= slipSpeed) {
          // Exact transition to pure rolling within this substep!
          const frac = slipSpeed / maxSlipDelta;
          const dv = MU_SLIDE * GRAVITY * dt * frac;
          b.vx -= ux * dv;
          b.vz -= uz * dv;
          // Lock angular velocity to exact pure roll
          b.wx = b.vz / R;
          b.wz = -b.vx / R;
        } else {
          const dv = MU_SLIDE * GRAVITY * dt;
          b.vx -= ux * dv;
          b.vz -= uz * dv;
          // Torque from sliding friction: d(omega)/dt = (5 / 2R) * (mu_s * g) * (+uz, 0, -ux)
          const dw = (2.5 * dv) / R;
          b.wx += uz * dw;
          b.wz -= ux * dw;
        }
      } else {
        // PURE ROLLING REGIME
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > STOP_SPEED) {
          const drop = MU_ROLL * GRAVITY * dt;
          const nextSpeed = Math.max(0, speed - drop);
          const ratio = nextSpeed / speed;
          b.vx *= ratio;
          b.vz *= ratio;
          b.wx = b.vz / R;
          b.wz = -b.vx / R;
        } else {
          b.vx = 0;
          b.vz = 0;
          b.wx = 0;
          b.wz = 0;
        }
      }

      // Subtle swerve from heavy English while sliding
      if (Math.abs(b.wy) > 2.5 && slipSpeed > 0.15) {
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > 0.1) {
          const swerveAccel = b.wy * 0.0014;
          const rx = -b.vz / speed;
          const rz = b.vx / speed;
          b.vx += rx * swerveAccel * dt;
          b.vz += rz * swerveAccel * dt;
        }
      }

      // Vertical spin (English) decay from felt friction
      if (Math.abs(b.wy) > STOP_SPIN) {
        const spinDecel = (5 * MU_SPIN_Z * GRAVITY) / (2 * R) * dt;
        if (Math.abs(b.wy) <= spinDecel) {
          b.wy = 0;
        } else {
          b.wy -= Math.sign(b.wy) * spinDecel;
        }
      } else {
        b.wy = 0;
      }

      // Update visual 3D rolling quaternion directly from physical omega
      integrateQuaternion(b.quat, b.wx, b.wy, b.wz, dt);
    }

    // 2. Ball-to-ball collisions (2 solver iterations handles tight 15-ball break clusters cleanly)
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < n; i++) {
        const a = balls[i];
        if (a.pocketed || a.dropping) continue;
        for (let j = i + 1; j < n; j++) {
          const b = balls[j];
          if (b.pocketed || b.dropping) continue;

          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const distSq = dx * dx + dz * dz;
          if (distSq >= R2_SQ || distSq < 1e-12) continue;

          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;

          // Separate overlapping spheres equally
          const overlap = R2 - dist;
          const halfSep = overlap * 0.502;
          a.x -= nx * halfSep;
          a.z -= nz * halfSep;
          b.x += nx * halfSep;
          b.z += nz * halfSep;

          // Relative velocity along collision normal
          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const vn = rvx * nx + rvz * nz;
          if (vn >= 0) continue; // separating

          // Record shot rule telemetry
          if (this.shotEvents) {
            if (a.id === 0 && this.shotEvents.firstBallHit === null) {
              this.shotEvents.firstBallHit = b.id;
              this.shotEvents.anyBallHit = true;
            } else if (b.id === 0 && this.shotEvents.firstBallHit === null) {
              this.shotEvents.firstBallHit = a.id;
              this.shotEvents.anyBallHit = true;
            }
          }

          // Elastic normal impulse (equal masses -> j = -(1+e) * vn / 2)
          const jn = -(1 + BALL_RESTITUTION) * vn * 0.5;
          a.vx -= jn * nx;
          a.vz -= jn * nz;
          b.vx += jn * nx;
          b.vz += jn * nz;

          // Realistic tangential throw & spin transfer at contact patch
          const tx = -nz;
          const tz = nx;
          // Contact patch tangential velocity of b minus a: (v_b + w_b x (-Rn)) - (v_a + w_a x (+Rn))
          const vt = (b.vx - a.vx) * tx + (b.vz - a.vz) * tz + (a.wy + b.wy) * R;
          const maxJt = BALL_FRICTION * Math.abs(jn);
          const jt = Math.max(-maxJt, Math.min(maxJt, -vt * 0.22));
          a.vx -= jt * tx;
          a.vz -= jt * tz;
          b.vx += jt * tx;
          b.vz += jt * tz;

          // Spin exchange from tangential impulse
          const dWy = (2.5 * jt) / R;
          a.wy += dWy * 0.35;
          b.wy += dWy * 0.35;

          const impactSpeed = Math.abs(vn);
          if (iter === 0 && impactSpeed > 0.04) {
            events.push({
              type: 'ball',
              speed: impactSpeed,
              x: (a.x + b.x) * 0.5,
              z: (a.z + b.z) * 0.5,
            });
          }
        }
      }
    }

    // 3. Pocket capture check (before cushion jaws trap a ball already over the drop well)
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.pocketed || b.dropping) continue;

      for (let pIdx = 0; pIdx < POCKETS.length; pIdx++) {
        const p = POCKETS[pIdx];
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const dist = Math.hypot(dx, dz);

        // Gentle pocket-rim gravity pull when ball center overhangs the drop edge
        if (dist < p.r * 1.18 && dist > p.r * 0.78) {
          const pull = 2.6 * dt;
          b.vx -= (dx / dist) * pull;
          b.vz -= (dz / dist) * pull;
        }

        if (dist < p.r * 0.94) {
          b.dropping = true;
          b.dropPocketId = pIdx;
          b.dropProgress = 0;
          b.vy = -0.35;
          b.vx *= 0.35;
          b.vz *= 0.35;

          if (this.shotEvents) {
            this.shotEvents.pocketedBalls.push(b.id);
          }
          events.push({
            type: 'pocket',
            ballId: b.id,
            pocketId: pIdx,
            speed: Math.hypot(b.vx, b.vz) + 0.5,
            x: p.x,
            z: p.z,
          });
          break;
        }
      }
    }

    // 4. Cushion rail segments & rounded pocket-jaw knuckles
    const segs = this.segments;
    const knuckles = this.knuckles;

    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.pocketed || b.dropping) continue;

      // Primary cushions and pocket jaw walls
      for (let s = 0; s < segs.length; s++) {
        const seg = segs[s];
        const apx = b.x - seg.ax;
        const apz = b.z - seg.az;
        const abx = seg.bx - seg.ax;
        const abz = seg.bz - seg.az;
        const t = Math.max(0, Math.min(1, (apx * abx + apz * abz) / (seg.len * seg.len)));
        const cx = seg.ax + abx * t;
        const cz = seg.az + abz * t;

        const dx = b.x - cx;
        const dz = b.z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq >= R * R || distSq < 1e-12) continue;

        const dist = Math.sqrt(distSq);
        // Use segment normal on interior of cushion, radial normal at segment endpoints
        let nx = dx / dist;
        let nz = dz / dist;
        if (t > 0.01 && t < 0.99) {
          if (dx * seg.nx + dz * seg.nz >= 0) {
            nx = seg.nx;
            nz = seg.nz;
          }
        }

        // Push ball out of cushion
        const pen = R - dist;
        b.x += nx * (pen + 0.0002);
        b.z += nz * (pen + 0.0002);

        const vn = b.vx * nx + b.vz * nz;
        if (vn >= 0) continue;

        const rest = seg.isJaw ? CUSHION_RESTITUTION * 0.72 : CUSHION_RESTITUTION;
        const jn = -(1 + rest) * vn;
        b.vx += jn * nx;
        b.vz += jn * nz;

        // Cushion English / sidespin rebound effect!
        // Contact point at cushion is r = -R*n; (wy*Y) x (-R*n) = +wy*R*(-nz, 0, nx) = +wy*R*t
        const tx = -nz;
        const tz = nx;
        const vSurfT = b.vx * tx + b.vz * tz + b.wy * R;
        const maxJt = CUSHION_FRICTION * Math.abs(jn);
        const jt = Math.max(-maxJt, Math.min(maxJt, -vSurfT * 0.42));

        b.vx += jt * tx;
        b.vz += jt * tz;
        // Cushion friction converts spin to lateral deflection and slightly damps rolling spin into cushion
        b.wy += (2.5 * jt) / R * 0.55;
        b.wx *= 0.88;
        b.wz *= 0.88;

        if (this.shotEvents) {
          this.shotEvents.allRailHits.add(b.id);
          if (b.id === 0) this.shotEvents.cueHitRail = true;
          if (this.shotEvents.anyBallHit) {
            this.shotEvents.railHitsAfterContact.add(b.id);
          }
        }

        const impactSpeed = Math.abs(vn);
        if (impactSpeed > 0.05) {
          events.push({
            type: seg.isJaw ? 'jaw' : 'cushion',
            speed: impactSpeed,
            x: cx,
            z: cz,
          });
        }
      }

      // Rounded rubber pocket knuckles (realistic rim rattles!)
      const kSum = R + KNUCKLE_RADIUS;
      const kSumSq = kSum * kSum;
      for (let k = 0; k < knuckles.length; k++) {
        const kn = knuckles[k];
        const dx = b.x - kn.x;
        const dz = b.z - kn.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= kSumSq || distSq < 1e-12) continue;

        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;

        b.x += nx * (kSum - dist + 0.0002);
        b.z += nz * (kSum - dist + 0.0002);

        const vn = b.vx * nx + b.vz * nz;
        if (vn >= 0) continue;

        const jn = -(1 + CUSHION_RESTITUTION * 0.74) * vn;
        b.vx += jn * nx;
        b.vz += jn * nz;

        if (this.shotEvents) {
          this.shotEvents.allRailHits.add(b.id);
          if (b.id === 0) this.shotEvents.cueHitRail = true;
          if (this.shotEvents.anyBallHit) {
            this.shotEvents.railHitsAfterContact.add(b.id);
          }
        }

        if (Math.abs(vn) > 0.06) {
          events.push({ type: 'jaw', speed: Math.abs(vn), x: kn.x, z: kn.z });
        }
      }

      // Safety clamp: never let a ball escape outside the slate frame
      const maxBoundX = HALF_L + 0.09;
      const maxBoundZ = HALF_W + 0.09;
      if (Math.abs(b.x) > maxBoundX || Math.abs(b.z) > maxBoundZ) {
        // Snap into nearest pocket if it shot deep into a pocket mouth
        let nearestP = 0;
        let bestD = Infinity;
        for (let pIdx = 0; pIdx < POCKETS.length; pIdx++) {
          const d = Math.hypot(b.x - POCKETS[pIdx].x, b.z - POCKETS[pIdx].z);
          if (d < bestD) {
            bestD = d;
            nearestP = pIdx;
          }
        }
        if (bestD < 0.16) {
          b.dropping = true;
          b.dropPocketId = nearestP;
          b.dropProgress = 0;
          b.vy = -0.4;
          if (this.shotEvents) this.shotEvents.pocketedBalls.push(b.id);
          events.push({ type: 'pocket', ballId: b.id, pocketId: nearestP, speed: 1.0, x: POCKETS[nearestP].x, z: POCKETS[nearestP].z });
        } else {
          b.x = Math.max(-HALF_L + R, Math.min(HALF_L - R, b.x));
          b.z = Math.max(-HALF_W + R, Math.min(HALF_W - R, b.z));
          b.vx *= -0.5;
          b.vz *= -0.5;
        }
      }
    }
  }

  // Exact swept-circle raycast for the subtle ghost-ball aim guide & AI line-of-sight
  castAimRay(originX, originZ, dirX, dirZ, ignoreBallId = 0) {
    const len = Math.hypot(dirX, dirZ);
    if (len < 1e-6) return null;
    const ux = dirX / len;
    const uz = dirZ / len;

    let bestT = Infinity;
    let hitBall = null;
    let hitNormalX = 0;
    let hitNormalZ = 0;
    let hitType = 'cushion';

    // 1. Check swept sphere-sphere against all active balls
    for (const b of this.balls) {
      if (b.id === ignoreBallId || b.pocketed || b.dropping) continue;
      const ocX = b.x - originX;
      const ocZ = b.z - originZ;
      const proj = ocX * ux + ocZ * uz;
      if (proj <= 0) continue;
      const perpSq = ocX * ocX + ocZ * ocZ - proj * proj;
      if (perpSq >= R2_SQ) continue;
      const thc = Math.sqrt(R2_SQ - perpSq);
      const t = proj - thc;
      if (t >= 0 && t < bestT) {
        bestT = t;
        hitBall = b;
        hitType = 'ball';
        const gx = originX + ux * t;
        const gz = originZ + uz * t;
        const d = Math.hypot(b.x - gx, b.z - gz) || 1;
        hitNormalX = (b.x - gx) / d;
        hitNormalZ = (b.z - gz) / d;
      }
    }

    // 2. Check swept circle against cushion bounding box (clean stop at cushions)
    const minX = -HALF_L + R;
    const maxX = HALF_L - R;
    const minZ = -HALF_W + R;
    const maxZ = HALF_W - R;

    if (ux > 1e-6) {
      const t = (maxX - originX) / ux;
      if (t > 0 && t < bestT) { bestT = t; hitBall = null; hitType = 'cushion'; hitNormalX = -1; hitNormalZ = 0; }
    } else if (ux < -1e-6) {
      const t = (minX - originX) / ux;
      if (t > 0 && t < bestT) { bestT = t; hitBall = null; hitType = 'cushion'; hitNormalX = 1; hitNormalZ = 0; }
    }
    if (uz > 1e-6) {
      const t = (maxZ - originZ) / uz;
      if (t > 0 && t < bestT) { bestT = t; hitBall = null; hitType = 'cushion'; hitNormalX = 0; hitNormalZ = -1; }
    } else if (uz < -1e-6) {
      const t = (minZ - originZ) / uz;
      if (t > 0 && t < bestT) { bestT = t; hitBall = null; hitType = 'cushion'; hitNormalX = 0; hitNormalZ = 1; }
    }

    if (!Number.isFinite(bestT)) return null;

    const ghostX = originX + ux * bestT;
    const ghostZ = originZ + uz * bestT;

    // Compute cue-ball tangent departure direction on ball contact
    let cueDeflectX = 0;
    let cueDeflectZ = 0;
    if (hitBall) {
      const dot = ux * hitNormalX + uz * hitNormalZ;
      cueDeflectX = ux - dot * hitNormalX;
      cueDeflectZ = uz - dot * hitNormalZ;
      const dLen = Math.hypot(cueDeflectX, cueDeflectZ);
      if (dLen > 1e-4) {
        cueDeflectX /= dLen;
        cueDeflectZ /= dLen;
      }
    }

    return {
      t: bestT,
      hitType,
      hitBall,
      ghostX,
      ghostZ,
      objDirX: hitNormalX,
      objDirZ: hitNormalZ,
      cueDeflectX,
      cueDeflectZ,
    };
  }
}
