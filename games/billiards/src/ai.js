// ISO BILLIARDS 3D — Realistic House AI Opponent (Geometry, Cut Evaluation, Safeties & Ball-in-Hand)

import {
  BALL_RADIUS,
  FOOT_SPOT_X,
  HALF_L,
  HALF_W,
  HEAD_SPOT_X,
  POCKET_TARGETS,
} from './constants.js';

const R = BALL_RADIUS;
const R2 = R * 2;

function isPathClear(balls, ax, az, bx, bz, ignoreIds, clearanceRadius = R2 * 0.96) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return true;
  const len = Math.sqrt(lenSq);
  const ux = dx / len;
  const uz = dz / len;
  const clrSq = clearanceRadius * clearanceRadius;

  for (const b of balls) {
    if (b.pocketed || b.dropping || ignoreIds.has(b.id)) continue;
    const ocX = b.x - ax;
    const ocZ = b.z - az;
    const proj = ocX * ux + ocZ * uz;
    if (proj <= 0.004 || proj >= len - 0.004) continue;
    const perpSq = ocX * ocX + ocZ * ocZ - proj * proj;
    if (perpSq < clrSq) return false;
  }
  return true;
}

function isInsidePlayable(x, z, margin = R + 0.008) {
  return Math.abs(x) <= HALF_L - margin && Math.abs(z) <= HALF_W - margin;
}

// Compute best shot for the AI given current physics & 8-ball rules
export function computeAiShot(physics, rules) {
  const balls = physics.balls;
  const cue = physics.getCueBall();
  const legalIds = new Set(rules.getLegalTargetIds(balls));

  // === 1. BREAK SHOT ===
  if (rules.isBreakShot) {
    const aimX = FOOT_SPOT_X - cue.x;
    const aimZ = (Math.random() - 0.5) * 0.014 - cue.z;
    return {
      placePos: null,
      angle: Math.atan2(aimZ, aimX),
      power: 0.92 + Math.random() * 0.07,
      spinX: 0,
      spinY: 0.22,
    };
  }

  // === 2. BALL-IN-HAND PLACEMENT (pick optimal cue-ball position for best legal shot) ===
  let chosenCueX = cue.x;
  let chosenCueZ = cue.z;
  let placePos = null;

  if (rules.ballInHand) {
    let bestPlacementScore = -Infinity;
    let bestSpot = { x: HEAD_SPOT_X, z: 0 };

    const targets = balls.filter((b) => legalIds.has(b.id) && !b.pocketed && !b.dropping);
    for (const tb of targets) {
      for (const pk of POCKET_TARGETS) {
        const toPkX = pk.x - tb.x;
        const toPkZ = pk.z - tb.z;
        const distPk = Math.hypot(toPkX, toPkZ);
        if (distPk < 0.03) continue;
        const px = toPkX / distPk;
        const pz = toPkZ / distPk;

        if (!isPathClear(balls, tb.x, tb.z, pk.x, pk.z, new Set([0, tb.id]), R2 * 0.95)) continue;

        // Try placing cue ball directly behind the object ball at comfortable shooting distances
        for (const backDist of [0.28, 0.42, 0.58]) {
          const cx = tb.x - px * (R2 + backDist);
          const cz = tb.z - pz * (R2 + backDist);
          if (!physics.isValidCuePlacement(cx, cz, rules.behindHeadString)) continue;
          if (!isPathClear(balls, cx, cz, tb.x - px * R2, tb.z - pz * R2, new Set([0, tb.id]), R2 * 0.96)) continue;

          const score = 100 - distPk * 26 - Math.abs(backDist - 0.36) * 20;
          if (score > bestPlacementScore) {
            bestPlacementScore = score;
            bestSpot = { x: cx, z: cz };
          }
        }
      }
    }

    if (bestPlacementScore === -Infinity) {
      const fallback = physics.findNearestValidCueSpot(HEAD_SPOT_X, 0, rules.behindHeadString);
      bestSpot = { x: fallback.x, z: fallback.z };
    }

    chosenCueX = bestSpot.x;
    chosenCueZ = bestSpot.z;
    placePos = bestSpot;
  }

  // === 3. EVALUATE ALL DIRECT POTTING SHOTS ===
  const targets = balls.filter((b) => legalIds.has(b.id) && !b.pocketed && !b.dropping);
  let bestShot = null;
  let bestScore = -Infinity;

  for (const tb of targets) {
    for (const pk of POCKET_TARGETS) {
      const toPkX = pk.x - tb.x;
      const toPkZ = pk.z - tb.z;
      const distObjToPk = Math.hypot(toPkX, toPkZ);
      if (distObjToPk < 0.025) continue;
      const uPkX = toPkX / distObjToPk;
      const uPkZ = toPkZ / distObjToPk;

      // Exact ghost ball position at contact
      const ghostX = tb.x - uPkX * R2;
      const ghostZ = tb.z - uPkZ * R2;
      if (!isInsidePlayable(ghostX, ghostZ, R * 0.85)) continue;

      const toGhostX = ghostX - chosenCueX;
      const toGhostZ = ghostZ - chosenCueZ;
      const distCueToGhost = Math.hypot(toGhostX, toGhostZ);
      if (distCueToGhost < 0.01) continue;
      const uCueX = toGhostX / distCueToGhost;
      const uCueZ = toGhostZ / distCueToGhost;

      // Cut angle cosine (1.0 = dead straight, 0.0 = impossible 90° cut)
      const cutDot = uCueX * uPkX + uCueZ * uPkZ;
      if (cutDot < 0.24) continue;

      // Reject side-pocket shots approaching from too shallow an angle along the rail
      if (pk.type === 'side') {
        const railApproach = Math.abs(uPkZ);
        if (railApproach < 0.42) continue;
      }

      // Check line-of-sight clearance on both legs
      const ignore = new Set([0, tb.id]);
      if (!isPathClear(balls, chosenCueX, chosenCueZ, ghostX, ghostZ, ignore, R2 * 0.98)) continue;
      if (!isPathClear(balls, tb.x, tb.z, pk.x, pk.z, ignore, R2 * 0.96)) continue;

      // Check cue-ball tangent departure scratch risk
      let scratchPenalty = 0;
      const defX = uCueX - cutDot * uPkX;
      const defZ = uCueZ - cutDot * uPkZ;
      const defLen = Math.hypot(defX, defZ);
      if (defLen > 0.12) {
        const dx = defX / defLen;
        const dz = defZ / defLen;
        for (const sp of POCKET_TARGETS) {
          const toSpX = sp.x - ghostX;
          const toSpZ = sp.z - ghostZ;
          const dSp = Math.hypot(toSpX, toSpZ);
          if (dSp > 0.08 && dSp < 1.35) {
            const align = (toSpX / dSp) * dx + (toSpZ / dSp) * dz;
            if (align > 0.96) scratchPenalty += 38;
          }
        }
      }

      // Score shot quality (prefer clean straight/moderate cuts and shorter distances)
      const cutQuality = Math.pow(cutDot, 1.55) * 78;
      const distPenalty = distCueToGhost * 14 + distObjToPk * 19;
      const sideBonus = pk.type === 'side' ? 4 : 0;
      const score = cutQuality - distPenalty + sideBonus - scratchPenalty;

      if (score > bestScore) {
        bestScore = score;
        // Estimate clean power needed for distance + cut angle
        const rawPower = 0.24 + distCueToGhost * 0.14 + distObjToPk * 0.19 + (1 - cutDot) * 0.14;
        const power = Math.max(0.24, Math.min(0.76, rawPower));

        // Choose natural positional spin (subtle draw if scratch risk on tangent, gentle follow otherwise)
        let spinY = 0;
        if (scratchPenalty > 0) {
          spinY = -0.45;
        } else if (cutDot > 0.85 && distObjToPk < 0.7) {
          spinY = -0.18;
        } else if (cutDot < 0.65) {
          spinY = 0.20;
        }

        bestShot = {
          placePos,
          angle: Math.atan2(uCueZ, uCueX),
          power,
          spinX: 0,
          spinY,
        };
      }
    }
  }

  // === 4. IF NO DIRECT POT, TRY A SAFE LEGAL CONTACT SHOT (avoiding fouls!) ===
  if (!bestShot) {
    let bestSafeScore = -Infinity;
    for (const tb of targets) {
      const dx = tb.x - chosenCueX;
      const dz = tb.z - chosenCueZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.01) continue;
      const ux = dx / dist;
      const uz = dz / dist;

      // Test direct center hit and slight left/right edge glances
      for (const offsetAng of [0, 0.035, -0.035]) {
        const ang = Math.atan2(uz, ux) + offsetAng;
        const tx = Math.cos(ang);
        const tz = Math.sin(ang);
        const hit = physics.castAimRay(chosenCueX, chosenCueZ, tx, tz, 0);
        if (!hit || hit.hitType !== 'ball' || !hit.hitBall) continue;
        if (!legalIds.has(hit.hitBall.id)) continue;

        const safeScore = 50 - dist * 16 - Math.abs(offsetAng) * 80;
        if (safeScore > bestSafeScore) {
          bestSafeScore = safeScore;
          bestShot = {
            placePos,
            angle: ang,
            power: Math.max(0.38, Math.min(0.68, 0.36 + dist * 0.15)),
            spinX: 0,
            spinY: 0,
          };
        }
      }
    }
  }

  // === 5. LAST RESORT: 1-CUSHION KICK TOWARD A LEGAL BALL ===
  if (!bestShot && targets.length > 0) {
    const tb = targets[0];
    // Mirror target across top & bottom rails to kick around snookers
    const mirrors = [
      { x: tb.x, z: -2 * HALF_W - tb.z },
      { x: tb.x, z:  2 * HALF_W - tb.z },
      { x: -2 * HALF_L - tb.x, z: tb.z },
      { x:  2 * HALF_L - tb.x, z: tb.z },
    ];
    let pick = mirrors[0];
    let bestDist = Infinity;
    for (const m of mirrors) {
      const d = Math.hypot(m.x - chosenCueX, m.z - chosenCueZ);
      if (d < bestDist) {
        bestDist = d;
        pick = m;
      }
    }
    bestShot = {
      placePos,
      angle: Math.atan2(pick.z - chosenCueZ, pick.x - chosenCueX),
      power: 0.62,
      spinX: 0,
      spinY: 0,
    };
  }

  // Add subtle natural human variance (~±0.65 degrees, ±4% power) so AI feels authentic & beatable
  if (bestShot) {
    const jitterAng = (Math.random() - 0.5) * 0.022;
    const jitterPow = (Math.random() - 0.5) * 0.06;
    bestShot.angle += jitterAng;
    bestShot.power = Math.max(0.18, Math.min(0.95, bestShot.power + jitterPow));
  }

  return bestShot || { placePos, angle: 0, power: 0.45, spinX: 0, spinY: 0 };
}
