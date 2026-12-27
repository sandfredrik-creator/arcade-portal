// BOWLING PRO 3D — 240Hz Sub-Stepped 10-Pin Bowling & Hook Physics Engine

import {
  BALL_RADIUS,
  FOUL_Z,
  GUTTER_WIDTH,
  LANE_LENGTH,
  LANE_WIDTH,
  PIN_BASE_RADIUS,
  PIN_HEIGHT,
  PIN_LAYOUT,
  PIN_MAX_RADIUS,
  PIT_Z,
} from './constants.js';

const BALL_MASS = 16.0;
const PIN_MASS = 1.45;
const HALF_LANE = LANE_WIDTH * 0.5;
const GUTTER_CENTER_X = HALF_LANE + GUTTER_WIDTH * 0.5;
const KICKBACK_HALF_W = HALF_LANE + 0.04;
const DECK_START_Z = -LANE_LENGTH + 0.35;
const PIN_COM_Y = 0.172;
const TIP_THRESHOLD = 0.245; // rad (~14 deg stability cone)

export class BowlingPhysics {
  constructor(callbacks = {}) {
    this.cb = callbacks;

    this.ball = {
      active: false,
      x: 0,
      y: BALL_RADIUS,
      z: 1.8,
      vx: 0,
      vy: 0,
      vz: 0,
      spinY: 0, // Side-axis hook angular velocity (rad/s)
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      inGutter: false,
      dropped: false,
      enteredDeck: false,
      inPit: false,
      speedKmh: 0,
      rpm: 0,
    };

    this.pins = PIN_LAYOUT.map((p) => ({
      id: p.id,
      homeX: p.x,
      homeZ: p.z,
      x: p.x,
      y: PIN_COM_Y,
      z: p.z,
      vx: 0,
      vy: 0,
      vz: 0,
      tiltAngle: 0, // 0 = upright, PI/2 = flat
      tiltVel: 0,
      tiltDirX: 0,
      tiltDirZ: -1,
      yaw: (Math.random() - 0.5) * 0.4,
      yawVel: 0,
      standing: true,
      knockedThisRoll: false,
      removed: false,
      hitSoundCooldown: 0,
    }));

    this.rollTimer = 0;
    this.postDeckTimer = 0;
    this.settleDone = false;
    this.deckCrashPlayed = false;
    this.rollSpeedPeak = 0;
  }

  resetRack() {
    for (const p of this.pins) {
      p.x = p.homeX;
      p.y = PIN_COM_Y;
      p.z = p.homeZ;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.tiltAngle = 0;
      p.tiltVel = 0;
      p.tiltDirX = 0;
      p.tiltDirZ = -1;
      p.yaw = (Math.random() - 0.5) * 0.35;
      p.yawVel = 0;
      p.standing = true;
      p.knockedThisRoll = false;
      p.removed = false;
      p.hitSoundCooldown = 0;
    }
  }

  clearFallenPins() {
    for (const p of this.pins) {
      if (!p.standing || p.knockedThisRoll) {
        p.removed = true;
        p.standing = false;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
      } else {
        // Re-settle slightly wobbled standing pins upright for ball #2
        p.tiltAngle = 0;
        p.tiltVel = 0;
        p.vx = 0;
        p.vz = 0;
      }
      p.knockedThisRoll = false;
    }
  }

  getStandingPinIds() {
    return this.pins.filter((p) => p.standing && !p.removed).map((p) => p.id);
  }

  placeBallAtStance(x) {
    this.ball.active = false;
    this.ball.x = Math.max(-0.46, Math.min(0.46, x));
    this.ball.y = BALL_RADIUS;
    this.ball.z = 1.65;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.spinY = 0;
    this.ball.inGutter = false;
    this.ball.dropped = false;
    this.ball.enteredDeck = false;
    this.ball.inPit = false;
  }

  launchBall({ startX = 0, aimAngle = 0, power = 0.8, spin = 0 }) {
    const clampedPower = Math.max(0.28, Math.min(1.0, power));
    // Heavy 16-lb ball speed ~ 7.4 m/s to 15.0 m/s forward drive
    const speed = 7.4 + clampedPower * 7.6;

    this.ball.active = true;
    this.ball.x = Math.max(-0.46, Math.min(0.46, startX));
    this.ball.y = BALL_RADIUS + 0.042;
    this.ball.z = 0.35;
    this.ball.vx = Math.sin(aimAngle) * speed;
    this.ball.vy = 0.22;
    this.ball.vz = -Math.cos(aimAngle) * speed;
    this.ball.spinY = Math.max(-24, Math.min(24, spin));
    this.ball.inGutter = false;
    this.ball.dropped = false;
    this.ball.enteredDeck = false;
    this.ball.inPit = false;
    this.ball.speedKmh = speed * 3.6;
    this.ball.rpm = Math.round(Math.abs(this.ball.spinY) * 18);

    this.rollTimer = 0;
    this.postDeckTimer = 0;
    this.settleDone = false;
    this.deckCrashPlayed = false;
    this.rollSpeedPeak = speed;
    for (const p of this.pins) p.knockedThisRoll = false;
  }

  step(dt) {
    if (!this.ball.active && this.settleDone) return;

    const substeps = 4;
    const h = Math.min(dt, 0.05) / substeps;
    this.rollTimer += dt;
    if (this.ball.enteredDeck || this.ball.inPit) {
      this.postDeckTimer += dt;
    }

    for (let s = 0; s < substeps; s++) {
      this._stepBall(h);
      this._stepPins(h);
      this._resolveBallPinCollisions();
      this._resolvePinPinCollisions();
    }

    if (this.ball.enteredDeck) {
      const anyPinMoving = this.pins.some(
        (p) => !p.removed && (Math.hypot(p.vx, p.vz) > 0.16 || Math.abs(p.tiltVel) > 0.35)
      );
      if (this.postDeckTimer > 1.75 && !anyPinMoving) {
        this._finishRoll();
      } else if (this.postDeckTimer > 3.2) {
        this._finishRoll();
      }
    } else if (this.rollTimer > 5.4) {
      // Safety finish if an ultra-slow throw stalls before reaching pit
      this._finishRoll();
    }
  }

  _stepBall(h) {
    const b = this.ball;
    if (!b.active) return;

    if (b.hitCooldown > 0) b.hitCooldown -= h;

    // Heavy vertical gravity & solid maple lane drop
    b.vy -= 19.5 * h;
    b.y += b.vy * h;

    const floorY = b.inPit ? BALL_RADIUS - 0.16 : b.inGutter ? BALL_RADIUS - 0.056 : BALL_RADIUS;
    if (b.y <= floorY) {
      if (!b.dropped && b.vy < -0.45) {
        b.dropped = true;
        this.cb.onBallDrop?.(Math.min(1, Math.abs(b.vy) / 3.2), b.x);
      }
      b.y = floorY;
      b.vy = Math.abs(b.vy) > 1.1 ? -b.vy * 0.16 : 0;
    }

    if (!b.inGutter && !b.inPit) {
      // Detect gutter entry past the lane shoulders after passing foul line
      if (b.z < FOUL_Z - 0.3 && Math.abs(b.x) > HALF_LANE - 0.015) {
        b.inGutter = true;
        b.spinY *= 0.2;
        const sideSign = Math.sign(b.x);
        b.x = sideSign * GUTTER_CENTER_X;
        b.vx = 0;
        b.vz = Math.min(-3.2, b.vz * 0.92);
        this.cb.onGutterEnter?.(sideSign);
      } else if (b.z < FOUL_Z) {
        // 2-Zone oil pattern: low oil friction in heads (z > -12), crisp dry backend hook (-12..-18.5)
        const inDryBackend = b.z < -12.0;
        const drag = inDryBackend ? 0.14 : 0.055;
        b.vx *= Math.max(0, 1 - drag * h);
        b.vz *= Math.max(0, 1 - drag * 0.45 * h);

        // Hook curve driven by spinY: subtle arc in oil, strong pocket snap in dry backend!
        const hookGain = inDryBackend ? 0.235 : 0.055;
        const hookAccel = -b.spinY * hookGain;
        b.vx += hookAccel * h;
        b.spinY *= Math.max(0, 1 - (inDryBackend ? 0.48 : 0.08) * h);
      }
    } else if (b.inGutter) {
      // Channeled straight down gutter into pit
      const targetX = Math.sign(b.x || 1) * GUTTER_CENTER_X;
      b.x += (targetX - b.x) * Math.min(1, 18 * h);
      b.vx = 0;
      b.vz *= Math.max(0, 1 - 0.18 * h);
    }

    // Never allow ball forward velocity to reverse (+Z bounce-back) before pit
    if (!b.inPit) {
      b.vz = Math.min(b.vz, -2.2);
    }

    b.x += b.vx * h;
    b.z += b.vz * h;

    // Roll rotation aesthetics
    b.rotX += (b.vz / BALL_RADIUS) * h;
    b.rotZ -= (b.vx / BALL_RADIUS) * h;
    b.rotY += b.spinY * 0.35 * h;

    if (!b.enteredDeck && b.z <= DECK_START_Z) {
      b.enteredDeck = true;
    }

    // Back pit cushion curtain absorbs heavy ball completely — NEVER bounce back onto deck!
    if (b.z <= PIT_Z) {
      if (!b.inPit) {
        b.inPit = true;
        b.vy = -1.6;
        b.vz = 0;
        b.vx *= 0.15;
      }
      b.z = Math.max(PIT_Z - 0.22, Math.min(PIT_Z, b.z));
      b.vz = 0;
      b.vx *= Math.max(0, 1 - 12.0 * h);
      b.active = b.y > BALL_RADIUS - 0.13 || Math.abs(b.vy) > 0.2;
    }
  }

  _stepPins(h) {
    for (const p of this.pins) {
      if (p.removed) continue;
      if (p.hitSoundCooldown > 0) p.hitSoundCooldown -= h;

      p.x += p.vx * h;
      p.z += p.vz * h;
      p.yaw += p.yawVel * h;

      const floorDrag = p.standing ? 5.8 : 2.6;
      p.vx *= Math.max(0, 1 - floorDrag * h);
      p.vz *= Math.max(0, 1 - floorDrag * h);
      p.yawVel *= Math.max(0, 1 - 2.4 * h);

      // Update tilt angle + wobbling vs toppling physics
      if (p.tiltAngle > 0 || Math.abs(p.tiltVel) > 0.01) {
        if (p.standing && p.tiltAngle < TIP_THRESHOLD) {
          // Restoring gravity torque pulls wobbled pin back upright unless pushed past threshold
          p.tiltVel -= Math.sin(p.tiltAngle) * 26.0 * h;
          p.tiltVel *= Math.max(0, 1 - 3.6 * h);
        } else {
          // Tipped past stability cone -> falls onto deck!
          if (p.standing) {
            p.standing = false;
            p.knockedThisRoll = true;
            this.cb.onPinDown?.(p.id);
          }
          p.tiltVel += Math.cos(Math.min(Math.PI * 0.45, p.tiltAngle)) * 22.0 * h;
        }
        p.tiltAngle += p.tiltVel * h;

        const maxTilt = Math.PI * 0.5;
        if (p.tiltAngle >= maxTilt) {
          p.tiltAngle = maxTilt;
          if (p.tiltVel > 1.8) {
            if (p.hitSoundCooldown <= 0) {
              p.hitSoundCooldown = 0.08;
              this.cb.onPinHit?.(Math.min(1, p.tiltVel / 14), p.x, true);
            }
            p.tiltVel = -p.tiltVel * 0.22;
          } else {
            p.tiltVel = 0;
          }
        } else if (p.tiltAngle <= 0) {
          p.tiltAngle = 0;
          p.tiltVel = Math.abs(p.tiltVel) > 0.8 ? -p.tiltVel * 0.35 : 0;
        }
      }

      // Check displacement knocked check even if sliding upright
      if (p.standing && Math.hypot(p.x - p.homeX, p.z - p.homeZ) > 0.14) {
        p.standing = false;
        p.knockedThisRoll = true;
        if (p.tiltAngle < TIP_THRESHOLD + 0.1) p.tiltVel += 6.5;
        this.cb.onPinDown?.(p.id);
      }

      // Side pit kickbacks bounce scattered pins back across the pin deck!
      if (p.z < -LANE_LENGTH + 0.25) {
        if (Math.abs(p.x) > KICKBACK_HALF_W) {
          const sx = Math.sign(p.x);
          p.x = sx * KICKBACK_HALF_W;
          p.vx = -p.vx * 0.65;
          if (p.hitSoundCooldown <= 0 && Math.abs(p.vx) > 0.8) {
            p.hitSoundCooldown = 0.09;
            this.cb.onPinHit?.(0.55, p.x, false);
          }
        }
        if (p.z < PIT_Z) {
          // Dropped off back pit edge
          p.z = Math.max(PIT_Z - 0.32, p.z);
          p.vz *= -0.15;
          p.vx *= 0.4;
          p.y = Math.max(PIN_MAX_RADIUS - 0.14, p.y - 1.2 * h);
        } else {
          // Resting CoM height blends smoothly from upright CoM to lying flat radius
          const cosT = Math.cos(p.tiltAngle);
          p.y = PIN_MAX_RADIUS + (PIN_COM_Y - PIN_MAX_RADIUS) * Math.max(0, cosT);
        }
      }
    }
  }

  _resolveBallPinCollisions() {
    const b = this.ball;
    if (!b.active || b.inGutter || b.z > DECK_START_Z + 0.5) return;

    const minDist = BALL_RADIUS + PIN_MAX_RADIUS;
    for (const p of this.pins) {
      if (p.removed) continue;
      const dx = p.x - b.x;
      const dz = p.z - b.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= minDist || dist < 1e-5) continue;

      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = minDist - dist;

      // Separate almost entirely by knocking the pin clear — heavy ball is never pushed backward
      const invBM = 1 / BALL_MASS;
      const invPM = 1 / PIN_MASS;
      const invSum = invBM + invPM;
      p.x += nx * overlap * 0.96;
      p.z += nz * overlap * 0.96;
      b.x -= nx * overlap * 0.04;

      const rvx = p.vx - b.vx;
      const rvz = p.vz - b.vz;
      const relN = rvx * nx + rvz * nz;
      if (relN < 0) {
        const restitution = 0.82;
        const j = (-(1 + restitution) * relN) / invSum;
        const pinScale = 1.12 + Math.abs(b.spinY) * 0.015;
        p.vx += j * nx * invPM * pinScale;
        p.vz += j * nz * invPM * pinScale;

        // Heavy ball plows straight through: subtle lateral nudge only, guaranteed strong forward momentum
        b.vx -= j * nx * invBM * 0.32;
        b.vz = Math.min(b.vz + Math.max(0, -j * nz * invBM * 0.16), -Math.max(3.5, this.rollSpeedPeak * 0.62));

        // Add tangential pin spin/scatter from ball curve
        const tx = -nz;
        const tz = nx;
        const spinKick = b.spinY * 0.065;
        p.vx += tx * spinKick;
        p.vz += tz * spinKick;
        p.yawVel += (Math.random() - 0.5) * 20 + b.spinY * 0.5;

        const impactSpeed = Math.abs(relN);
        p.tiltDirX = nx;
        p.tiltDirZ = nz;
        p.tiltVel += Math.min(20, impactSpeed * 2.35);

        if (!this.deckCrashPlayed && impactSpeed > 1.2) {
          this.deckCrashPlayed = true;
          this.cb.onDeckCrash?.(Math.min(1, impactSpeed / 12), b.x);
        } else if (p.hitSoundCooldown <= 0 && impactSpeed > 0.45) {
          p.hitSoundCooldown = 0.07;
          this.cb.onPinHit?.(Math.min(1, impactSpeed / 11), p.x, false);
        }
      }
    }
  }

  _resolvePinPinCollisions() {
    const r = PIN_MAX_RADIUS * 1.92;
    const count = this.pins.length;
    for (let i = 0; i < count; i++) {
      const a = this.pins[i];
      if (a.removed) continue;
      for (let k = i + 1; k < count; k++) {
        const c = this.pins[k];
        if (c.removed) continue;

        const dx = c.x - a.x;
        const dz = c.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist >= r || dist < 1e-5) continue;

        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (r - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        c.x += nx * overlap;
        c.z += nz * overlap;

        const rvx = c.vx - a.vx;
        const rvz = c.vz - a.vz;
        const relN = rvx * nx + rvz * nz;
        if (relN < 0) {
          const e = 0.74;
          const imp = -(1 + e) * relN * 0.5;
          a.vx -= imp * nx;
          a.vz -= imp * nz;
          c.vx += imp * nx;
          c.vz += imp * nz;

          // Propagate domino tipping impulse between colliding pins
          const mag = Math.abs(relN);
          if (mag > 0.35) {
            if (a.tiltAngle < 1.2) {
              a.tiltDirX = -nx;
              a.tiltDirZ = -nz;
              a.tiltVel += Math.min(13, mag * 2.2);
            }
            if (c.tiltAngle < 1.2) {
              c.tiltDirX = nx;
              c.tiltDirZ = nz;
              c.tiltVel += Math.min(13, mag * 2.2);
            }
            a.yawVel += (Math.random() - 0.5) * 14;
            c.yawVel += (Math.random() - 0.5) * 14;

            if (a.hitSoundCooldown <= 0 && mag > 0.75) {
              a.hitSoundCooldown = 0.08;
              this.cb.onPinHit?.(Math.min(0.95, mag / 9), (a.x + c.x) * 0.5, false);
            }
          }
        }
      }
    }
  }

  _finishRoll() {
    if (this.settleDone) return;
    this.settleDone = true;
    this.ball.active = false;
    const knockedCount = this.pins.filter((p) => p.knockedThisRoll).length;
    const standingAfter = this.getStandingPinIds();
    this.cb.onSettle?.({
      knockedCount,
      gutter: this.ball.inGutter,
      standingAfter,
      speedKmh: this.ball.speedKmh,
      rpm: this.ball.rpm,
    });
  }
}
