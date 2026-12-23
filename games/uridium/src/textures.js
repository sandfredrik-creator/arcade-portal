// Bitmap Brothers-Style Detailed Metallic Chrome Tile & Sprite Atlas Generator
// Pre-renders riveted gunmetal, specular chrome gradients, beveled armor walls,
// ventilated cooling grates, conduit pipes, and multi-bank Manta starfighter sprites!

import { DTILE, TILE } from './constants.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Classic Bitmap Brothers banded chrome reflection gradient!
function makeChromeGrad(ctx, x0, y0, x1, y1, pal) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0.00, pal.wallSpec);
  g.addColorStop(0.18, pal.wallLight);
  g.addColorStop(0.46, pal.wallMid);
  g.addColorStop(0.54, pal.wallDark);
  g.addColorStop(0.76, pal.wallMid);
  g.addColorStop(0.92, pal.wallLight);
  g.addColorStop(1.00, pal.wallDark);
  return g;
}

function drawRivet(ctx, x, y, r, lightCol, darkCol) {
  ctx.fillStyle = darkCol;
  ctx.beginPath();
  ctx.arc(x + 0.8, y + 0.8, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lightCol;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - r * 0.4, y - r * 0.4, 1.3, 1.3);
}

function drawBevelRect(ctx, x, y, w, h, hi, lo, width = 2) {
  ctx.strokeStyle = hi;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();

  ctx.strokeStyle = lo;
  ctx.beginPath();
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.stroke();
}

export function createDreadnoughtAtlas(pal) {
  const S = TILE;
  const tiles = {};

  // 1. DECK_FLAT: Recessed dark brushed armor plate with subtle corner rivets & seam
  {
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, pal.hullMid);
    g.addColorStop(0.15, pal.hullDark);
    g.addColorStop(0.85, pal.hullDark);
    g.addColorStop(1, '#080c14');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    // Subtle horizontal brushed-steel micro-lines
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let y = 3; y < S; y += 5) ctx.fillRect(2, y, S - 4, 1);

    drawBevelRect(ctx, 1, 1, S - 2, S - 2, 'rgba(255,255,255,0.16)', 'rgba(0,0,0,0.68)', 1.5);
    drawRivet(ctx, 5.5, 5.5, 1.7, pal.hullLight, '#05080f');
    drawRivet(ctx, S - 5.5, 5.5, 1.7, pal.hullLight, '#05080f');
    drawRivet(ctx, 5.5, S - 5.5, 1.7, pal.hullLight, '#05080f');
    drawRivet(ctx, S - 5.5, S - 5.5, 1.7, pal.hullLight, '#05080f');
    tiles[DTILE.DECK_FLAT] = c;
  }

  // 2. DECK_GRATE: Recessed ventilated heat-sink grill with inner glow hint
  {
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    ctx.fillStyle = pal.hullDark;
    ctx.fillRect(0, 0, S, S);
    drawBevelRect(ctx, 1, 1, S - 2, S - 2, 'rgba(255,255,255,0.18)', 'rgba(0,0,0,0.75)', 1.5);

    // Deep recessed grill cavity
    ctx.fillStyle = '#05070d';
    ctx.fillRect(5, 5, S - 10, S - 10);

    // Metallic horizontal cooling louvers
    for (let y = 7; y < S - 7; y += 5) {
      const lg = ctx.createLinearGradient(0, y, 0, y + 3);
      lg.addColorStop(0, pal.hullLight);
      lg.addColorStop(0.5, pal.hullMid);
      lg.addColorStop(1, '#090d16');
      ctx.fillStyle = lg;
      ctx.fillRect(6, y, S - 12, 3);
    }
    // Subtle inner core seam reflection
    ctx.fillStyle = pal.accentGlow;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(S * 0.44, 6, S * 0.12, S - 12);
    ctx.globalAlpha = 1;
    tiles[DTILE.DECK_GRATE] = c;
  }

  // 3. DECK_PIPE: Gleaming horizontal ribbed chrome conduit pipe along recessed channel
  {
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    ctx.fillStyle = pal.hullDark;
    ctx.fillRect(0, 0, S, S);
    drawBevelRect(ctx, 1, 1, S - 2, S - 2, 'rgba(255,255,255,0.14)', 'rgba(0,0,0,0.68)', 1.5);

    // Recessed pipe channel
    ctx.fillStyle = '#070b13';
    ctx.fillRect(0, 10, S, S - 20);

    // Cylindrical specular pipe body
    const pg = ctx.createLinearGradient(0, 12, 0, S - 12);
    pg.addColorStop(0.0, '#101622');
    pg.addColorStop(0.24, pal.pipe);
    pg.addColorStop(0.38, '#ffffff');
    pg.addColorStop(0.55, pal.hullMid);
    pg.addColorStop(0.82, pal.hullDark);
    pg.addColorStop(1.0, '#05080f');
    ctx.fillStyle = pg;
    ctx.fillRect(0, 12, S, S - 24);

    // Chrome pipe collars / ribs
    for (const rx of [9, 21, 33]) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(rx, 11, 2, S - 22);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(rx + 2, 12, 1.5, S - 24);
    }
    tiles[DTILE.DECK_PIPE] = c;
  }

  // 4. DECK_RUNWAY: Stern landing strip with dark tarmac & luminous guidance rails
  {
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0e1524';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let x = 0; x < S; x += 8) ctx.fillRect(x, 0, 2, S);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, S - 1, S - 1);

    // Center runway dashes
    ctx.fillStyle = pal.accent;
    ctx.fillRect(6, S * 0.5 - 2, S - 12, 4);
    tiles[DTILE.DECK_RUNWAY] = c;
  }

  // 5. WALL_BLOCK: High-contrast raised Bitmap Brothers beveled chrome armor bulkhead (COLLIDABLE!)
  {
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');

    // Outer chrome skirt
    ctx.fillStyle = makeChromeGrad(ctx, 0, 0, 0, S, pal);
    ctx.fillRect(0, 0, S, S);

    // Deep raised bevel faces (3D pyramidal bevel look!)
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(S, 0); ctx.lineTo(S - 6, 6); ctx.lineTo(6, 6); ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(6, 6); ctx.lineTo(6, S - 6); ctx.lineTo(0, S); ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.moveTo(0, S); ctx.lineTo(6, S - 6); ctx.lineTo(S - 6, S - 6); ctx.lineTo(S, S); ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.moveTo(S, 0); ctx.lineTo(S, S); ctx.lineTo(S - 6, S - 6); ctx.lineTo(S - 6, 6); ctx.closePath();
    ctx.fill();

    // Inner gleaming embossed plate
    const ig = makeChromeGrad(ctx, 6, 6, S - 6, S - 6, pal);
    ctx.fillStyle = ig;
    ctx.fillRect(6, 6, S - 12, S - 12);
    drawBevelRect(ctx, 6, 6, S - 12, S - 12, '#ffffff', '#090e1a', 1.4);

    // Corner rivets + bright specular center strip
    drawRivet(ctx, 10, 10, 2.0, '#ffffff', '#090e1a');
    drawRivet(ctx, S - 10, 10, 2.0, '#ffffff', '#090e1a');
    drawRivet(ctx, 10, S - 10, 2.0, '#ffffff', '#090e1a');
    drawRivet(ctx, S - 10, S - 10, 2.0, '#ffffff', '#090e1a');

    // Accent strip along upper edge for unmistakable readability at 500px/sec!
    ctx.fillStyle = pal.accent;
    ctx.fillRect(12, S * 0.5 - 2, S - 24, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, S * 0.5 - 1, S - 28, 1.5);

    tiles[DTILE.WALL_BLOCK] = c;
  }

  // 6. WALL_TOWER: Tall cylindrical/octagonal chrome armored bastion dome (COLLIDABLE!)
  {
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    ctx.drawImage(tiles[DTILE.WALL_BLOCK], 0, 0);

    const cx = S * 0.5;
    const cy = S * 0.5;
    const r = S * 0.36;

    // Cast shadow under dome
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.beginPath();
    ctx.arc(cx + 3, cy + 4, r, 0, Math.PI * 2);
    ctx.fill();

    // Gleaming spherical chrome turret dome
    const dg = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.38, 1.5, cx, cy, r);
    dg.addColorStop(0.0, '#ffffff');
    dg.addColorStop(0.28, pal.wallSpec);
    dg.addColorStop(0.55, pal.wallMid);
    dg.addColorStop(0.84, pal.wallDark);
    dg.addColorStop(1.0, pal.wallLight);
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Glowing sensor eye in center
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 1.2, cy - 1.2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    tiles[DTILE.WALL_TOWER] = c;
  }

  // 7. WALL_SPINE: Armored chrome bulkhead with yellow/accent hazard notch & bolted ridge (COLLIDABLE!)
  {
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    ctx.fillStyle = makeChromeGrad(ctx, 0, 0, 0, S, pal);
    ctx.fillRect(0, 0, S, S);
    drawBevelRect(ctx, 1, 1, S - 2, S - 2, '#ffffff', '#050810', 2);

    // Ribbed armored spine bars
    for (let x = 5; x < S - 5; x += 8) {
      const rg = ctx.createLinearGradient(x, 4, x + 5, 4);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.5, pal.wallMid);
      rg.addColorStop(1, pal.wallDark);
      ctx.fillStyle = rg;
      ctx.fillRect(x, 5, 5, S - 10);
    }

    // Crisp neon caution edge bar
    ctx.fillStyle = pal.core;
    ctx.fillRect(3, 3, S - 6, 3);
    ctx.fillRect(3, S - 6, S - 6, 3);
    tiles[DTILE.WALL_SPINE] = c;
  }

  return tiles;
}

// Draw the iconic Bitmap Brothers mirror-chrome MANTA starfighter directly onto ctx
// facing: +1 (right) or -1 (left), bank: -1..+1 (up/down roll),
// flipT: 0..1 (authentic Uridium Immelmann backloop pull-up + 180° axial roll-out!)
export function drawMantaFighter(ctx, x, y, facing, bank, flipT, thrustLevel, time, invuln) {
  ctx.save();
  ctx.translate(x, y);

  // Subtle invulnerability flicker
  if (invuln > 0 && Math.floor(time * 22) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  let scaleX = facing;
  let scaleY = 1;
  let extraBank = 0;
  let isInverted = false;
  let chromeGlint = 0;
  let pitchFore = 1;

  if (flipT > 0 && flipT < 1) {
    // Authentic 2-stage Uridium Immelmann Backloop + Axial Roll:
    // Stage 1 (0.00 -> 0.54): Steep vertical half-loop pulling up over the top into inverted flight
    // Stage 2 (0.54 -> 1.00): Sleek 180° axial aileron roll from inverted belly back to upright chrome deck!
    if (flipT < 0.54) {
      const p = flipT / 0.54;
      const pitchCos = Math.cos(p * Math.PI); // +1 (old heading) -> 0 (vertical nose-up) -> -1 (new heading, inverted)
      pitchFore = Math.abs(pitchCos);
      // Old heading is -facing, new heading is +facing: -pitchCos transitions smoothly from -facing to +facing!
      const dirSign = pitchCos >= 0 ? -facing : facing;
      scaleX = dirSign * Math.max(0.20, pitchFore);
      // Wings flare slightly wider as the nose pitches up toward the overhead camera
      scaleY = 1 + Math.sin(p * Math.PI) * 0.16;
      isInverted = p > 0.5;
      chromeGlint = Math.sin(p * Math.PI);
    } else {
      const r = (flipT - 0.54) / 0.46;
      const rollCos = Math.cos(r * Math.PI); // +1 (inverted) -> 0 (knife-edge) -> -1 (upright)
      scaleX = facing;
      // Knife-edge axial roll foreshortens wing span smoothly through the 90° roll peak!
      scaleY = Math.max(0.24, Math.abs(rollCos));
      isInverted = r < 0.5;
      extraBank = Math.sin(r * Math.PI) * 0.65;
      chromeGlint = Math.sin(r * Math.PI) * 0.95;
    }
  }

  ctx.scale(scaleX, scaleY);

  // Banking squeeze for authentic 3D roll feel when climbing/diving!
  const effectiveBank = Math.max(-1, Math.min(1, bank + extraBank));
  const tiltY = effectiveBank * 0.24;
  ctx.rotate(effectiveBank * 0.14);

  // Twin Rear Ion Thruster Exhaust Plumes (flare bright on loop roll-out!)
  const loopBoost = flipT > 0.45 ? Math.sin(((flipT - 0.45) / 0.55) * Math.PI) * 15 : 0;
  const jetLen = 13 + thrustLevel * 22 + loopBoost + Math.sin(time * 48) * 4;
  for (const py of [-5.2, 5.2]) {
    const jg = ctx.createLinearGradient(-16, py, -16 - jetLen, py);
    jg.addColorStop(0, '#ffffff');
    jg.addColorStop(0.30, flipT > 0 ? '#78faff' : '#4ef6ff');
    jg.addColorStop(0.68, 'rgba(35, 130, 255, 0.48)');
    jg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = jg;
    ctx.beginPath();
    ctx.moveTo(-15, py - 2.8);
    ctx.lineTo(-16 - jetLen, py);
    ctx.lineTo(-15, py + 2.8);
    ctx.closePath();
    ctx.fill();
  }

  // === ICONIC 1986 URIDIUM "MANTA" CRESCENT FORWARD-SWEPT CHROME HULL ===
  const topSpan = 19.5 - tiltY * 5.5;
  const botSpan = 19.5 + tiltY * 5.5;

  const wingGrad = ctx.createLinearGradient(0, -topSpan, 0, botSpan);
  if (isInverted) {
    // Darker machined titanium underside with bright horizon reflection band
    wingGrad.addColorStop(0.0, '#c8dcf5');
    wingGrad.addColorStop(0.24, '#546885');
    wingGrad.addColorStop(0.50, '#141c2c');
    wingGrad.addColorStop(0.76, '#6880a3');
    wingGrad.addColorStop(1.0, '#2a3850');
  } else {
    wingGrad.addColorStop(0.0, '#ffffff');
    wingGrad.addColorStop(0.18, '#d4e4f8');
    wingGrad.addColorStop(0.44, '#5a7090');
    wingGrad.addColorStop(0.50, '#182236');
    wingGrad.addColorStop(0.70, '#96b2d6');
    wingGrad.addColorStop(0.88, '#eef6ff');
    wingGrad.addColorStop(1.0, '#3a4d6b');
  }

  // Authentic Uridium Manta outline:
  // Central nose -> recessed inner crescent bays -> sharp forward-swept twin manta wing-horns ->
  // sculpted rounded outer manta fins -> twin notched stern thruster pods!
  ctx.beginPath();
  ctx.moveTo(23, 0);                               // Central nose needle
  ctx.lineTo(13, -4.5);
  ctx.quadraticCurveTo(6, -7.2, 10, -11.8);        // Upper inner crescent notch
  ctx.lineTo(18.5, -topSpan * 0.80);               // Upper forward-swept Manta horn tip!
  ctx.quadraticCurveTo(10, -topSpan * 1.06, -3, -topSpan * 0.94); // Swept outer manta arc
  ctx.lineTo(-14, -topSpan * 0.62);                // Rear wing shoulder
  ctx.lineTo(-11, -8.2);                           // Inner engine notch
  ctx.lineTo(-17, -7.6);                           // Upper thruster housing
  ctx.lineTo(-17, -2.8);
  ctx.lineTo(-13.5, 0);                            // Rear central tail notch
  ctx.lineTo(-17, 2.8);
  ctx.lineTo(-17, 7.6);                            // Lower thruster housing
  ctx.lineTo(-11, 8.2);
  ctx.lineTo(-14, botSpan * 0.62);                 // Lower rear wing shoulder
  ctx.quadraticCurveTo(10, botSpan * 1.06, 18.5, botSpan * 0.80); // Lower outer manta arc -> forward horn!
  ctx.lineTo(10, 11.8);                            // Lower inner crescent notch
  ctx.quadraticCurveTo(6, 7.2, 13, 4.5);
  ctx.closePath();
  ctx.fillStyle = wingGrad;
  ctx.fill();

  ctx.lineWidth = 1.45;
  ctx.strokeStyle = '#080d1a';
  ctx.stroke();

  // Engraved Bitmap Brothers Chrome Wing-Root Panel Seams & Specular Leading Edges
  ctx.strokeStyle = isInverted ? 'rgba(185, 210, 240, 0.45)' : 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(17, -topSpan * 0.79);
  ctx.quadraticCurveTo(8, -topSpan * 0.96, -3, -topSpan * 0.86);
  ctx.moveTo(17, botSpan * 0.79);
  ctx.quadraticCurveTo(8, botSpan * 0.96, -3, botSpan * 0.86);
  ctx.stroke();

  // Twin Forward Manta Horn Laser Emitters (glowing crimson/cyan weapon tips!)
  for (const sy of [-topSpan * 0.80, botSpan * 0.80]) {
    ctx.fillStyle = '#ff4238';
    ctx.fillRect(12.5, sy - 1.5, 6.2, 3.0);
    ctx.fillStyle = '#fff0d4';
    ctx.fillRect(15.5, sy - 0.8, 3.2, 1.5);
  }

  // Sculpted Central Chrome Fuselage Spine
  const bodyGrad = ctx.createLinearGradient(0, -6.5, 0, 6.5);
  bodyGrad.addColorStop(0, isInverted ? '#98b0cf' : '#ffffff');
  bodyGrad.addColorStop(0.35, isInverted ? '#4d6180' : '#d6e8ff');
  bodyGrad.addColorStop(0.62, '#2c3d58');
  bodyGrad.addColorStop(1, '#0e1626');
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(10, -5.2);
  ctx.lineTo(-14, -6.2);
  ctx.lineTo(-14, 6.2);
  ctx.lineTo(10, 5.2);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = '#090e1c';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Wing-root recessed metallic air intakes
  ctx.fillStyle = '#090f1d';
  ctx.fillRect(-6, -11.5, 9, 2.6);
  ctx.fillRect(-6, 8.9, 9, 2.6);
  ctx.fillStyle = isInverted ? '#3ee8ff' : '#96b4d8';
  ctx.fillRect(-4, -11.0, 5, 1.2);
  ctx.fillRect(-4, 9.5, 5, 1.2);

  if (isInverted) {
    // Ventral glowing intake vents & chrome keel ridge visible at the top of the backloop!
    ctx.fillStyle = '#3ee8ff';
    ctx.fillRect(-7, -3.2, 10, 2.0);
    ctx.fillRect(-7, 1.2, 10, 2.0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4, -0.7, 20, 1.4);
  } else {
    // Classic Uridium Armored Cockpit Canopy nestled cleanly in the central spine
    const canGrad = ctx.createRadialGradient(4, -1.4, 1, 2, 0, 9.5);
    canGrad.addColorStop(0, '#ffffff');
    canGrad.addColorStop(0.30, '#5cf6ff');
    canGrad.addColorStop(0.72, '#1488e8');
    canGrad.addColorStop(1, '#082563');
    ctx.fillStyle = canGrad;
    ctx.beginPath();
    ctx.ellipse(2.5, 0, 8.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dffaff';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  // Sweeping Bitmap Brothers specular chrome glint flash during the backloop & roll!
  if (chromeGlint > 0.08) {
    ctx.save();
    ctx.globalAlpha = chromeGlint * 0.56;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(15, -topSpan * 0.76);
    ctx.lineTo(-10, -topSpan * 0.65);
    ctx.lineTo(-10, botSpan * 0.65);
    ctx.lineTo(15, botSpan * 0.76);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Protective energy aura during spawn invulnerability
  if (invuln > 0) {
    ctx.strokeStyle = `rgba(78, 246, 255, ${0.45 + 0.35 * Math.sin(time * 18)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(2, 0, 29, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
