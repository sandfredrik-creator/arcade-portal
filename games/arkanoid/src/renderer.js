// High-Craft Isometric Arcade Renderer
// Renders gleaming 3D beveled sprites, chrome arena pipes, patterned metal floors,
// rotating pill capsules, Vaus craft modes, enemies, energy balls, and crisp arcade FX.

import {
  PLAYFIELD_W,
  PLAYFIELD_H,
  BRICK_W,
  BRICK_H,
  BRICK_Z,
  VAUS_Y,
  VAUS_H,
  VAUS_Z,
  BALL_RADIUS,
  BALL_Z,
  CAPSULE_W,
  CAPSULE_H,
  BRICK_TYPES,
  CAPSULES,
  ARENA_THEMES,
} from './constants.js';

export class IsoRenderer {
  constructor(canvas, projection) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.proj = projection;
    this.dpr = 1;
    this.width = 800;
    this.height = 600;
    this.stars = this._createStars(95);
    this.crtEnabled = false;
  }

  _createStars(count) {
    const stars = [];
    let seed = 198607;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rand(),
        y: rand(),
        r: 0.6 + rand() * 1.4,
        phase: rand() * Math.PI * 2,
        speed: 0.8 + rand() * 2.2,
        hue: rand() < 0.25 ? '#9fd8ff' : rand() < 0.4 ? '#ffe2b8' : '#e6f0ff',
      });
    }
    return stars;
  }

  resize(cssW, cssH) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.width = Math.max(100, Math.floor(cssW));
    this.height = Math.max(100, Math.floor(cssH));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.proj.fit(this.width, this.height, 14, 14, 12);
  }

  // Helper to fill a projected quad from 4 world-space points
  _quad(ctx, p0, p1, p2, p3, fillStyle, strokeStyle = null, lineWidth = 1) {
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  // Draw a generic 3D axis-aligned beveled arcade box in isometric perspective
  _drawBox3D(ctx, x0, y0, x1, y1, z0, z1, colors, options = {}) {
    const P = this.proj;
    const camX = P.getCameraWorldX();
    const cx = (x0 + x1) * 0.5;

    // 8 projected corners
    const bTL = P.project(x0, y0, z0);
    const bTR = P.project(x1, y0, z0);
    const bBR = P.project(x1, y1, z0);
    const bBL = P.project(x0, y1, z0);

    const tTL = P.project(x0, y0, z1);
    const tTR = P.project(x1, y0, z1);
    const tBR = P.project(x1, y1, z1);
    const tBL = P.project(x0, y1, z1);

    // 1. Visible side face (inner face toward camera X)
    if (cx < camX - 0.02) {
      // Brick is left of camera -> right face is visible
      const sg = ctx.createLinearGradient(tTR.x, tTR.y, bBR.x, bBR.y);
      sg.addColorStop(0, colors.side);
      sg.addColorStop(1, '#090d18');
      this._quad(ctx, tTR, tBR, bBR, bTR, colors.side, 'rgba(0,0,0,0.42)', 0.9);
      // Subtle specular edge on upper corner
      ctx.beginPath();
      ctx.moveTo(tTR.x, tTR.y);
      ctx.lineTo(tBR.x, tBR.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (cx > camX + 0.02) {
      // Brick is right of camera -> left face is visible
      this._quad(ctx, tTL, tBL, bBL, bTL, colors.side, 'rgba(0,0,0,0.42)', 0.9);
      ctx.beginPath();
      ctx.moveTo(tTL.x, tTL.y);
      ctx.lineTo(tBL.x, tBL.y);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 2. Front face (always facing the player!)
    const fg = ctx.createLinearGradient(tBL.x, tBL.y, bBL.x, bBL.y);
    fg.addColorStop(0, colors.front);
    fg.addColorStop(0.55, colors.front);
    fg.addColorStop(1, colors.side);
    this._quad(ctx, tBL, tBR, bBR, bBL, fg, 'rgba(0,0,0,0.52)', 1);

    // Crisp upper specular ridge along front face top lip
    ctx.beginPath();
    ctx.moveTo(tBL.x, tBL.y);
    ctx.lineTo(tBR.x, tBR.y);
    ctx.strokeStyle = colors.rim || 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3. Top face (bright glossy arcade enamel)
    const tg = ctx.createLinearGradient(tTL.x, tTL.y, tBR.x, tBR.y);
    tg.addColorStop(0, colors.topHi);
    tg.addColorStop(0.32, colors.top);
    tg.addColorStop(1, colors.front);
    this._quad(ctx, tTL, tTR, tBR, tBL, tg, 'rgba(0,0,0,0.48)', 1);

    // Crisp arcade top-face inner glossy bevel (gives true Taito shiny brick look!)
    const pad = 0.14;
    const ix0 = x0 + (x1 - x0) * pad;
    const ix1 = x1 - (x1 - x0) * pad;
    const iy0 = y0 + (y1 - y0) * (pad * 1.35);
    const iy1 = y1 - (y1 - y0) * (pad * 1.35);
    const iTL = P.project(ix0, iy0, z1);
    const iTR = P.project(ix1, iy0, z1);
    const iBR = P.project(ix1, iy1, z1);
    const iBL = P.project(ix0, iy1, z1);

    // Upper-left bright specular highlight L-bevel
    ctx.beginPath();
    ctx.moveTo(tBL.x, tBL.y);
    ctx.lineTo(tTL.x, tTL.y);
    ctx.lineTo(tTR.x, tTR.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 1.35;
    ctx.stroke();

    // Inner glossy candy-shell sheen
    const sheenG = ctx.createLinearGradient(iTL.x, iTL.y, iBR.x, iBR.y);
    sheenG.addColorStop(0, 'rgba(255,255,255,0.48)');
    sheenG.addColorStop(0.42, 'rgba(255,255,255,0.10)');
    sheenG.addColorStop(1, 'rgba(0,0,0,0.14)');
    this._quad(ctx, iTL, iTR, iBR, iBL, sheenG);

    // Specular glint pip in top-left corner (projected in 3D space so it aligns cleanly at any angle!)
    if (!options.noPip) {
      const px0 = ix0 + (ix1 - ix0) * 0.08;
      const px1 = ix0 + (ix1 - ix0) * 0.30;
      const py0 = iy0 + (iy1 - iy0) * 0.12;
      const py1 = iy0 + (iy1 - iy0) * 0.36;
      const p0 = P.project(px0, py0, z1);
      const p1 = P.project(px1, py0, z1);
      const p2 = P.project(px1, py1, z1);
      const p3 = P.project(px0, py1, z1);
      this._quad(ctx, p0, p1, p2, p3, 'rgba(255,255,255,0.72)');
    }

    // Animated diagonal metallic sheen sweep (for Silver & Gold bricks!)
    if (options.sheenPhase !== undefined && options.sheenPhase >= 0 && options.sheenPhase <= 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(tTL.x, tTL.y);
      ctx.lineTo(tTR.x, tTR.y);
      ctx.lineTo(tBR.x, tBR.y);
      ctx.lineTo(bBR.x, bBR.y);
      ctx.lineTo(bBL.x, bBL.y);
      ctx.lineTo(tBL.x, tBL.y);
      ctx.closePath();
      ctx.clip();

      const bandPos = options.sheenPhase * 1.6 - 0.3;
      const sx = tTL.x + (tTR.x - tTL.x) * bandPos;
      const bandW = Math.max(6, (tTR.x - tTL.x) * 0.32);
      const sg = ctx.createLinearGradient(sx - bandW, tTL.y, sx + bandW, bBR.y);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, options.gold ? 'rgba(255,252,210,0.88)' : 'rgba(255,255,255,0.9)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(tTL.x - 10, tTL.y - 10, (tTR.x - tTL.x) + 30, (bBR.y - tTL.y) + 30);
      ctx.restore();
    }

    // Silver brick metallic rivets & damage fracture crack
    if (options.silver) {
      ctx.fillStyle = 'rgba(25,35,55,0.65)';
      const r1 = P.project(x0 + 0.12, y0 + 0.12, z1);
      const r2 = P.project(x1 - 0.12, y0 + 0.12, z1);
      const r3 = P.project(x0 + 0.12, y1 - 0.12, z1);
      const r4 = P.project(x1 - 0.12, y1 - 0.12, z1);
      for (const r of [r1, r2, r3, r4]) {
        ctx.fillRect(r.x - 1, r.y - 1, 2, 2);
      }

      if (options.damaged) {
        // Crisp arcade fracture lines across top & front face
        const c1 = P.project(x0 + 0.28, y0 + 0.08, z1);
        const c2 = P.project(x0 + 0.52, y0 + 0.30, z1);
        const c3 = P.project(x0 + 0.44, y1 - 0.04, z1);
        const c4 = P.project(x0 + 0.55, y1, z0 + (z1 - z0) * 0.35);
        const c5 = P.project(x0 + 0.72, y0 + 0.24, z1);
        ctx.beginPath();
        ctx.moveTo(c1.x, c1.y);
        ctx.lineTo(c2.x, c2.y);
        ctx.lineTo(c3.x, c3.y);
        ctx.lineTo(c4.x, c4.y);
        ctx.moveTo(c2.x, c2.y);
        ctx.lineTo(c5.x, c5.y);
        ctx.strokeStyle = 'rgba(15, 22, 38, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(c1.x + 1, c1.y + 0.5);
        ctx.lineTo(c2.x + 1, c2.y + 0.5);
        ctx.lineTo(c3.x + 1, c3.y + 0.5);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // Brief specular hit flash overlay
    if (options.hitFlash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, options.hitFlash);
      this._quad(ctx, tTL, tTR, tBR, tBL, '#ffffff');
      this._quad(ctx, tBL, tBR, bBR, bBL, '#ffffff');
      ctx.restore();
    }
  }

  render(state, alpha = 1) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Subtle arcade camera shake on impacts/explosions
    if (state.shakeTime > 0) {
      const mag = state.shakeIntensity * (state.shakeTime / Math.max(0.01, state.shakeMax));
      const sx = (Math.random() - 0.5) * 2 * mag;
      const sy = (Math.random() - 0.5) * 2 * mag;
      ctx.translate(sx, sy);
    }

    // 1. Deep arcade space backdrop & crisp starfield
    this._drawBackdrop(ctx, state.time);

    // 2. Recessed tilted metallic patterned floor
    const theme = ARENA_THEMES[state.themeIndex % ARENA_THEMES.length];
    this._drawArenaFloor(ctx, theme, state);

    // 3. Far top wall (behind everything)
    this._drawTopWall(ctx, state);

    // 4. Brick ground shadows (all rendered cleanly on the floor before 3D bricks)
    this._drawBrickShadows(ctx, state.bricks);

    // 5. Left & right wall inner floor shadows
    this._drawWallShadows(ctx);

    // 6. Ball, capsule, enemy, and Vaus floor shadows
    this._drawEntityShadows(ctx, state, alpha);

    // 7. Painter's-algorithm sorted 3D bricks (back-to-front by row, outer-to-inner by camera X)
    this._drawBricks(ctx, state.bricks, state.time);

    // 8. Laser bolts
    this._drawLasers(ctx, state.lasers);

    // 9. Classic Arkanoid enemies
    this._drawEnemies(ctx, state.enemies, state.time);

    // 10. Falling rotating 3D power-up capsules
    this._drawCapsules(ctx, state.capsules, state.time);

    // 11. Left and Right 3D chrome tubular walls (with Break warp gate on lower-right!)
    this._drawSideWalls(ctx, state);

    // 12. Energy Ball(s) & motion trails
    this._drawBalls(ctx, state.balls, state.time, alpha);

    // 13. The Vaus spacecraft
    if (state.vausAlive) {
      this._drawVaus(ctx, state.vaus, state.time, alpha);
    }

    // 14. Crisp arcade particles & debris cubes
    this._drawParticles(ctx, state.particles);

    // 15. Floating arcade score & power-up popups
    this._drawPopups(ctx, state.popups);

    // 16. In-canvas arcade round intro banner ("PLAYER 1 / ROUND X / READY")
    if (state.phase === 'round_intro') {
      this._drawRoundBanner(ctx, state);
    } else if (state.phase === 'round_clear' || state.phase === 'warping') {
      this._drawClearBanner(ctx, state);
    }

    // Optional subtle CRT arcade scanline polish
    if (this.crtEnabled) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
      for (let y = 0; y < this.height; y += 3) {
        ctx.fillRect(0, y, this.width, 1);
      }
    }

    ctx.restore();
  }

  _drawBackdrop(ctx, time) {
    const bg = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.38,
      20,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.78
    );
    bg.addColorStop(0, '#0a132c');
    bg.addColorStop(0.55, '#050914');
    bg.addColorStop(1, '#02040a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Crisp arcade stars
    for (const s of this.stars) {
      const tw = 0.45 + 0.55 * Math.sin(time * s.speed + s.phase);
      ctx.globalAlpha = tw * 0.75;
      ctx.fillStyle = s.hue;
      const sx = Math.floor(s.x * this.width);
      const sy = Math.floor(s.y * this.height);
      const sz = s.r > 1.55 ? 2 : 1.5;
      ctx.fillRect(sx, sy, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  _drawArenaFloor(ctx, theme, state) {
    const P = this.proj;
    const fTL = P.project(0, 0, 0);
    const fTR = P.project(PLAYFIELD_W, 0, 0);
    const fBR = P.project(PLAYFIELD_W, PLAYFIELD_H, 0);
    const fBL = P.project(0, PLAYFIELD_H, 0);

    // Subtle outer neon underglow beneath the floating arcade tabletop
    ctx.save();
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = 28;
    const baseGrad = ctx.createLinearGradient(fTL.x, fTL.y, fBL.x, fBL.y);
    baseGrad.addColorStop(0, theme.floorB);
    baseGrad.addColorStop(0.45, theme.floorA);
    baseGrad.addColorStop(1, theme.floorB);
    this._quad(ctx, fTL, fTR, fBR, fBL, baseGrad);
    ctx.restore();

    // Clip to floor quad for perspective-projected geometric arcade tile pattern
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(fTL.x, fTL.y);
    ctx.lineTo(fTR.x, fTR.y);
    ctx.lineTo(fBR.x, fBR.y);
    ctx.lineTo(fBL.x, fBL.y);
    ctx.closePath();
    ctx.clip();

    // Alternating subtle metallic floor grid cells in perspective
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 11; col++) {
        if ((row + col) % 2 === 0) {
          const a = P.project(col, row * 1.02, 0);
          const b = P.project(col + 1, row * 1.02, 0);
          const c = P.project(col + 1, (row + 1) * 1.02, 0);
          const d = P.project(col, (row + 1) * 1.02, 0);
          this._quad(ctx, a, b, c, d, 'rgba(255,255,255,0.032)');
        }
      }
    }

    // Theme-specific crisp arcade geometric tiling (projected directly in 3D space!)
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.55;

    if (theme.pattern === 'hex' || theme.pattern === 'honeycomb') {
      const stepX = 1.5;
      const stepY = 1.3;
      for (let gy = 0.5; gy < PLAYFIELD_H; gy += stepY) {
        const shift = (Math.floor(gy / stepY) % 2) * (stepX * 0.5);
        for (let gx = shift; gx < PLAYFIELD_W + 1; gx += stepX) {
          const r = 0.52;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = (Math.PI / 3) * k + Math.PI / 6;
            const pt = P.project(gx + Math.cos(ang) * r, gy + Math.sin(ang) * r, 0);
            if (k === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    } else if (theme.pattern === 'diamonds') {
      for (let gy = 0.6; gy < PLAYFIELD_H; gy += 1.2) {
        for (let gx = 0.6; gx < PLAYFIELD_W; gx += 1.2) {
          const p0 = P.project(gx, gy - 0.45, 0);
          const p1 = P.project(gx + 0.45, gy, 0);
          const p2 = P.project(gx, gy + 0.45, 0);
          const p3 = P.project(gx - 0.45, gy, 0);
          this._quad(ctx, p0, p1, p2, p3, null, theme.line, 1);
        }
      }
    } else {
      // Circuit matrix
      for (let x = 1; x < PLAYFIELD_W; x++) {
        const a = P.project(x, 0, 0);
        const b = P.project(x, PLAYFIELD_H, 0);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (let y = 1; y < PLAYFIELD_H; y += 1.1) {
        const a = P.project(0, y, 0);
        const b = P.project(PLAYFIELD_W, y, 0);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;

    // Subtle Vaus rail guide line on the floor (makes timing bounces effortless!)
    const rL = P.project(0.05, VAUS_Y, 0);
    const rR = P.project(PLAYFIELD_W - 0.05, VAUS_Y, 0);
    ctx.beginPath();
    ctx.moveTo(rL.x, rL.y);
    ctx.lineTo(rR.x, rR.y);
    ctx.strokeStyle = 'rgba(90, 210, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle specular overhead spotlight sheen across the center of the arena
    const spot = ctx.createRadialGradient(
      (fTL.x + fBR.x) * 0.5,
      fTL.y + (fBL.y - fTL.y) * 0.35,
      10,
      (fTL.x + fBR.x) * 0.5,
      fTL.y + (fBL.y - fTL.y) * 0.45,
      (fBR.x - fBL.x) * 0.65
    );
    spot.addColorStop(0, 'rgba(130, 195, 255, 0.11)');
    spot.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, this.width, this.height);

    // Near bottom abyss energy fade (shows where losing a ball occurs!)
    const dTL = P.project(0, PLAYFIELD_H - 0.55, 0);
    const dTR = P.project(PLAYFIELD_W, PLAYFIELD_H - 0.55, 0);
    const dGrad = ctx.createLinearGradient(dTL.x, dTL.y, fBL.x, fBL.y);
    dGrad.addColorStop(0, 'rgba(255, 45, 85, 0)');
    dGrad.addColorStop(1, 'rgba(255, 35, 75, 0.24)');
    this._quad(ctx, dTL, dTR, fBR, fBL, dGrad);

    // If Break gate is open, cast vibrant magenta warp light onto lower-right floor
    if (state.breakGateOpen) {
      const gPos = P.project(PLAYFIELD_W, VAUS_Y, 0);
      const pulse = 0.65 + 0.35 * Math.sin(state.time * 9);
      const wg = ctx.createRadialGradient(gPos.x, gPos.y, 4, gPos.x, gPos.y, gPos.s * 2.5);
      wg.addColorStop(0, `rgba(255, 80, 255, ${0.65 * pulse})`);
      wg.addColorStop(0.5, `rgba(60, 230, 255, ${0.26 * pulse})`);
      wg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(gPos.x - gPos.s * 3, gPos.y - gPos.s * 2, gPos.s * 3.5, gPos.s * 4);
    }

    ctx.restore();

    // Front thickness lip of the floating arcade table (makes the tilted board look super solid!)
    const lipH = -0.34;
    const uBL = P.project(0, PLAYFIELD_H, lipH);
    const uBR = P.project(PLAYFIELD_W, PLAYFIELD_H, lipH);
    const lipGrad = ctx.createLinearGradient(fBL.x, fBL.y, uBL.x, uBL.y);
    lipGrad.addColorStop(0, '#2e4675');
    lipGrad.addColorStop(0.45, '#131d38');
    lipGrad.addColorStop(1, '#070b17');
    this._quad(ctx, fBL, fBR, uBR, uBL, lipGrad, 'rgba(120,180,255,0.28)', 1);
  }

  _drawWallShadows(ctx) {
    const P = this.proj;
    // Classic Taito inner drop shadow cast by left & top chrome pipes onto the playfield floor
    const sW = 0.38;
    const sH = 0.32;
    this._quad(
      ctx,
      P.project(0, 0, 0),
      P.project(PLAYFIELD_W, 0, 0),
      P.project(PLAYFIELD_W, sH, 0),
      P.project(0, sH, 0),
      'rgba(0,0,0,0.42)'
    );
    this._quad(
      ctx,
      P.project(0, 0, 0),
      P.project(sW, 0, 0),
      P.project(sW, PLAYFIELD_H, 0),
      P.project(0, PLAYFIELD_H, 0),
      'rgba(0,0,0,0.42)'
    );
  }

  _drawChromePipe(ctx, x0, y0, x1, y1, z0, z1, orientation, segments = 1) {
    const chrome = {
      top: '#b9c8dc',
      topHi: '#f7fbff',
      front: '#697c96',
      side: '#3c4a5e',
      rim: '#eef6ff',
    };
    this._drawBox3D(ctx, x0, y0, x1, y1, z0, z1, chrome, { noPip: true });

    // Segmented metallic joint rings (iconic Arkanoid pipe collars!)
    const P = this.proj;
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      if (orientation === 'h') {
        const jx = x0 + (x1 - x0) * t;
        const a = P.project(jx, y0, z1 + 0.01);
        const b = P.project(jx, y1, z1 + 0.01);
        const c = P.project(jx, y1, z0);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.strokeStyle = 'rgba(12, 22, 40, 0.82)';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Cyan energy collar ring
        ctx.beginPath();
        ctx.moveTo(a.x + 1.5, a.y);
        ctx.lineTo(b.x + 1.5, b.y);
        ctx.strokeStyle = 'rgba(95, 215, 255, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else {
        const jy = y0 + (y1 - y0) * t;
        const a = P.project(x0, jy, z1 + 0.01);
        const b = P.project(x1, jy, z1 + 0.01);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = 'rgba(12, 22, 40, 0.82)';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(a.x, a.y + 1.5);
        ctx.lineTo(b.x, b.y + 1.5);
        ctx.strokeStyle = 'rgba(95, 215, 255, 0.65)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
  }

  _drawTopWall(ctx, state) {
    const wallT = 0.52;
    const wallZ = 0.62;
    // Left top section, hatch 1 bay, middle section, hatch 2 bay, right section
    this._drawChromePipe(ctx, -wallT, -wallT, 2.0, 0, 0, wallZ, 'h', 2);
    this._drawHatch(ctx, 2.0, -wallT, 4.0, 0, wallZ, state.hatchOpen[0], state.time);
    this._drawChromePipe(ctx, 4.0, -wallT, 7.0, 0, 0, wallZ, 'h', 3);
    this._drawHatch(ctx, 7.0, -wallT, 9.0, 0, wallZ, state.hatchOpen[1], state.time);
    this._drawChromePipe(ctx, 9.0, -wallT, PLAYFIELD_W + wallT, 0, 0, wallZ, 'h', 2);

    // Glowing corner conduits
    this._drawCornerCap(ctx, -wallT, -wallT, 0, 0, wallZ + 0.06, state.time);
    this._drawCornerCap(ctx, PLAYFIELD_W, -wallT, PLAYFIELD_W + wallT, 0, wallZ + 0.06, state.time);
  }

  _drawHatch(ctx, x0, y0, x1, y1, z1, openAmt, time) {
    const P = this.proj;
    // Dark recessed bay glowing amber/orange when opening for enemy spawn
    const bTL = P.project(x0, y0, 0);
    const bTR = P.project(x1, y0, 0);
    const bBR = P.project(x1, y1, 0);
    const bBL = P.project(x0, y1, 0);
    const glowColor = openAmt > 0.05
      ? `rgba(255, 145, 35, ${0.45 + 0.45 * openAmt})`
      : '#090e1c';
    this._quad(ctx, bTL, bTR, bBR, bBL, glowColor, '#1f3252', 1);

    // Sliding twin steel bay doors
    const mid = (x0 + x1) * 0.5;
    const half = (x1 - x0) * 0.5;
    const doorW = half * (1 - openAmt * 0.86);
    const hatchColors = {
      top: '#607696',
      topHi: '#a4bcdb',
      front: '#3a4b66',
      side: '#222d40',
      rim: '#bfe3ff',
    };
    if (doorW > 0.06) {
      this._drawBox3D(ctx, x0, y0 + 0.04, x0 + doorW, y1 - 0.04, 0.05, z1 * 0.86, hatchColors);
      this._drawBox3D(ctx, x1 - doorW, y0 + 0.04, x1, y1 - 0.04, 0.05, z1 * 0.86, hatchColors);
    }

    // Subtle status light on top of bay
    const lamp = P.project(mid, y0 + 0.14, z1 * 0.9);
    ctx.fillStyle = openAmt > 0.05
      ? (Math.sin(time * 24) > 0 ? '#ff6a1f' : '#ffe45c')
      : '#24d4ff';
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, Math.max(2, lamp.s * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  _drawCornerCap(ctx, x0, y0, x1, y1, z1, time) {
    const pulse = 0.7 + 0.3 * Math.sin(time * 4);
    const cap = {
      top: '#32b8ff',
      topHi: '#c4f1ff',
      front: '#1264b5',
      side: '#0a3c75',
      rim: `rgba(180, 245, 255, ${pulse})`,
    };
    this._drawBox3D(ctx, x0, y0, x1, y1, 0, z1, cap);
  }

  _drawSideWalls(ctx, state) {
    const wallT = 0.52;
    const wallZ = 0.62;

    // Left chrome pipe wall (full length)
    this._drawChromePipe(ctx, -wallT, 0, 0, PLAYFIELD_H, 0, wallZ, 'v', 8);

    // Right chrome pipe wall — has the iconic BREAK warp gate at lower right!
    const gateTop = VAUS_Y - 1.15;
    const gateBot = VAUS_Y + 0.95;

    this._drawChromePipe(ctx, PLAYFIELD_W, 0, PLAYFIELD_W + wallT, gateTop, 0, wallZ, 'v', 6);

    if (state.breakGateOpen) {
      // Swirling dimensional magenta/cyan warp portal!
      const P = this.proj;
      const g0 = P.project(PLAYFIELD_W, gateTop, 0);
      const g1 = P.project(PLAYFIELD_W, gateBot, 0);
      const g2 = P.project(PLAYFIELD_W, gateBot, wallZ * 1.1);
      const g3 = P.project(PLAYFIELD_W, gateTop, wallZ * 1.1);
      const pulse = 0.72 + 0.28 * Math.sin(state.time * 12);

      ctx.save();
      ctx.shadowColor = '#ff44ff';
      ctx.shadowBlur = 18;
      const vg = ctx.createLinearGradient(g0.x, g0.y, g2.x, g2.y);
      vg.addColorStop(0, `rgba(255, 65, 255, ${0.95 * pulse})`);
      vg.addColorStop(0.5, '#6bf7ff');
      vg.addColorStop(1, `rgba(255, 65, 255, ${0.95 * pulse})`);
      this._quad(ctx, g0, g1, g2, g3, vg, '#ffffff', 1.6);

      // Animated warp chevrons pointing right on the floor near gate
      for (let i = 0; i < 3; i++) {
        const shift = ((state.time * 2.4 + i * 0.33) % 1);
        const cx = PLAYFIELD_W - 1.35 + shift * 1.15;
        const pTip = P.project(cx + 0.22, VAUS_Y, 0.04);
        const pTop = P.project(cx, VAUS_Y - 0.34, 0.04);
        const pBot = P.project(cx, VAUS_Y + 0.34, 0.04);
        ctx.beginPath();
        ctx.moveTo(pTop.x, pTop.y);
        ctx.lineTo(pTip.x, pTip.y);
        ctx.lineTo(pBot.x, pBot.y);
        ctx.strokeStyle = `rgba(255, 130, 255, ${(1 - shift) * 0.95})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Sealed bulkhead hatch door on the right wall
      const doorColors = {
        top: '#8798b2',
        topHi: '#c8d6eb',
        front: '#50617a',
        side: '#323f54',
        rim: '#b6c9e6',
      };
      this._drawBox3D(ctx, PLAYFIELD_W, gateTop, PLAYFIELD_W + wallT, gateBot, 0, wallZ * 0.92, doorColors, { noPip: true });
    }

    // Short bottom-right chrome wall cap below gate
    this._drawChromePipe(ctx, PLAYFIELD_W, gateBot, PLAYFIELD_W + wallT, PLAYFIELD_H, 0, wallZ, 'v', 1);
  }

  _drawBrickShadows(ctx, bricks) {
    const P = this.proj;
    // Classic Taito light source from upper-left -> crisp shadow offset right & down on floor
    const sx = 0.24;
    const sy = 0.22;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    for (const b of bricks) {
      if (!b.alive) continue;
      const p0 = P.project(b.x + sx, b.y + sy, 0);
      const p1 = P.project(b.x + BRICK_W + sx, b.y + sy, 0);
      const p2 = P.project(b.x + BRICK_W + sx, b.y + BRICK_H + sy, 0);
      const p3 = P.project(b.x + sx, b.y + BRICK_H + sy, 0);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawBricks(ctx, bricks, time) {
    const camX = this.proj.getCameraWorldX();
    // Exact 3D painter's order: far rows (small y) first, then outer columns toward camera X
    const sorted = bricks
      .filter((b) => b.alive)
      .sort((a, b) => {
        if (Math.abs(a.y - b.y) > 0.01) return a.y - b.y;
        const da = Math.abs(a.x + BRICK_W * 0.5 - camX);
        const db = Math.abs(b.x + BRICK_W * 0.5 - camX);
        return db - da;
      });

    const gapX = 0.035;
    const gapY = 0.032;

    for (const b of sorted) {
      const def = BRICK_TYPES[b.type];
      if (!def) continue;

      let sheenPhase = -1;
      if (b.sheenTimer > 0) {
        sheenPhase = 1 - b.sheenTimer / 0.42;
      } else if (def.silver || def.gold) {
        // Periodic synced diagonal metallic shimmer across all silver & gold bricks!
        const wave = ((time * 0.55 - b.col * 0.07 - b.row * 0.04) % 3.6 + 3.6) % 3.6;
        if (wave < 0.45) {
          sheenPhase = wave / 0.45;
        }
      }

      // Slight vertical lift animation when round intro drops bricks in
      const liftZ = b.dropZ || 0;

      this._drawBox3D(
        ctx,
        b.x + gapX,
        b.y + gapY,
        b.x + BRICK_W - gapX,
        b.y + BRICK_H - gapY,
        liftZ,
        liftZ + BRICK_Z,
        def,
        {
          silver: !!def.silver,
          gold: !!def.gold,
          damaged: def.silver && b.hp < b.maxHp,
          sheenPhase,
          hitFlash: b.hitFlash,
        }
      );
    }
  }

  _drawEntityShadows(ctx, state, alpha = 1) {
    const P = this.proj;

    // Vaus floor shadow
    if (state.vausAlive) {
      const v = state.vaus;
      const vx = v.prevX !== undefined ? v.prevX + (v.x - v.prevX) * alpha : v.x;
      const half = v.width * 0.5;
      const c = P.project(vx + 0.12, VAUS_Y + 0.16, 0);
      const l = P.project(vx - half + 0.12, VAUS_Y + 0.16, 0);
      const r = P.project(vx + half + 0.12, VAUS_Y + 0.16, 0);
      const rx = Math.hypot(r.x - l.x, r.y - l.y) * 0.52;
      const ry = Math.max(4, c.s * 0.22);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ball floor shadows + crisp cyan exact-position reticle ring (makes isometric aiming 100% accurate!)
    for (const ball of state.balls) {
      const bx = ball.prevX !== undefined ? ball.prevX + (ball.x - ball.prevX) * alpha : ball.x;
      const by = ball.prevY !== undefined ? ball.prevY + (ball.y - ball.prevY) * alpha : ball.y;
      const sp = P.project(bx, by, 0);
      const rad = Math.max(3, sp.s * BALL_RADIUS * 1.05);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, rad * 1.1, rad * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(80, 235, 255, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    // Capsule floor shadows
    for (const cap of state.capsules) {
      const sp = P.project(cap.x + 0.1, cap.y + 0.14, 0);
      const rx = Math.max(5, sp.s * CAPSULE_W * 0.52);
      const ry = Math.max(3, sp.s * CAPSULE_H * 0.42);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemy floor shadows
    for (const e of state.enemies) {
      const sp = P.project(e.x + 0.12, e.y + 0.16, 0);
      const rx = Math.max(5, sp.s * e.radius * 1.15);
      const ry = Math.max(3, sp.s * e.radius * 0.68);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawVaus(ctx, vaus, time, alpha = 1) {
    const P = this.proj;
    const vx = vaus.prevX !== undefined ? vaus.prevX + (vaus.x - vaus.prevX) * alpha : vaus.x;
    const half = vaus.width * 0.5;
    const yCenter = VAUS_Y + (vaus.recoil || 0) * 0.16;
    const y0 = yCenter - VAUS_H * 0.5;
    const y1 = yCenter + VAUS_H * 0.5;
    const z0 = 0.08;
    const z1 = VAUS_Z;

    ctx.save();
    if (vaus.spawnTimer > 0) {
      ctx.globalAlpha = Math.min(1, 1 - vaus.spawnTimer * 0.7) * (0.65 + 0.35 * Math.sin(time * 45));
    }

    // End-cap width
    const capW = 0.34;
    const bodyLeft = vx - half + capW;
    const bodyRight = vx + half - capW;

    // Thruster aft glow beneath the Vaus
    const aftL = P.project(vx - half * 0.62, y1 + 0.14, z0 + 0.08);
    const aftR = P.project(vx + half * 0.62, y1 + 0.14, z0 + 0.08);
    const glowR = Math.max(6, aftL.s * 0.28);
    for (const pt of [aftL, aftR]) {
      const tg = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, glowR);
      tg.addColorStop(0, 'rgba(120, 240, 255, 0.85)');
      tg.addColorStop(0.5, 'rgba(30, 140, 255, 0.35)');
      tg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Left & Right iconic crimson/orange rounded bumper end-caps (or Laser red/silver!)
    const capColors = vaus.mode === 'L'
      ? {
          top: '#ff3448',
          topHi: '#ffb0b8',
          front: '#b51022',
          side: '#750612',
          rim: '#ff8a96',
        }
      : {
          top: '#ff5d26',
          topHi: '#ffc796',
          front: '#c2290a',
          side: '#7d1504',
          rim: '#ffaa78',
        };

    // Main gleaming metallic fuselage
    const hullColors = vaus.mode === 'L'
      ? {
          top: '#dce6f5',
          topHi: '#ffffff',
          front: '#8b9db8',
          side: '#596a85',
          rim: '#ffffff',
        }
      : {
          top: '#cdd9eb',
          topHi: '#ffffff',
          front: '#7b8da8',
          side: '#4b5a73',
          rim: '#f0f7ff',
        };

    // Draw left cap, center chrome body, right cap in proper 3D order relative to camera X
    const camX = P.getCameraWorldX();
    if (vx < camX) {
      this._drawBox3D(ctx, vx - half, y0 + 0.02, bodyLeft, y1 - 0.02, z0, z1, capColors, { noPip: true });
      this._drawBox3D(ctx, bodyLeft, y0, bodyRight, y1, z0, z1 + 0.04, hullColors, { noPip: true });
      this._drawBox3D(ctx, bodyRight, y0 + 0.02, vx + half, y1 - 0.02, z0, z1, capColors, { noPip: true });
    } else {
      this._drawBox3D(ctx, bodyRight, y0 + 0.02, vx + half, y1 - 0.02, z0, z1, capColors, { noPip: true });
      this._drawBox3D(ctx, bodyLeft, y0, bodyRight, y1, z0, z1 + 0.04, hullColors, { noPip: true });
      this._drawBox3D(ctx, vx - half, y0 + 0.02, bodyLeft, y1 - 0.02, z0, z1, capColors, { noPip: true });
    }

    // Glowing cobalt-cyan cockpit strip along center of top deck
    const coreInset = 0.16;
    const cTL = P.project(bodyLeft + coreInset, y0 + 0.12, z1 + 0.05);
    const cTR = P.project(bodyRight - coreInset, y0 + 0.12, z1 + 0.05);
    const cBR = P.project(bodyRight - coreInset, y1 - 0.12, z1 + 0.05);
    const cBL = P.project(bodyLeft + coreInset, y1 - 0.12, z1 + 0.05);
    const pulse = 0.78 + 0.22 * Math.sin(time * 8);
    const coreColor =
      vaus.mode === 'L'
        ? `rgba(255, 65, 85, ${pulse})`
        : vaus.mode === 'C'
        ? `rgba(45, 255, 110, ${pulse})`
        : vaus.mode === 'E'
        ? `rgba(55, 170, 255, ${pulse})`
        : `rgba(45, 215, 255, ${pulse})`;
    this._quad(ctx, cTL, cTR, cBR, cBL, coreColor, 'rgba(255,255,255,0.8)', 1);

    // Laser Mode: Twin gleaming 3D laser cannons protruding forward!
    if (vaus.mode === 'L') {
      const gunOffset = half * 0.58;
      const gunColors = {
        top: '#ff4757',
        topHi: '#ffc2c7',
        front: '#a81222',
        side: '#6e0813',
        rim: '#ffe0e3',
      };
      for (const side of [-1, 1]) {
        const gx = vx + side * gunOffset;
        this._drawBox3D(ctx, gx - 0.09, y0 - 0.28, gx + 0.09, y0 + 0.08, z0 + 0.10, z1 + 0.14, gunColors, { noPip: true });
        // Muzzle charge glow
        const tip = P.project(gx, y0 - 0.30, z1 + 0.06);
        ctx.fillStyle = '#fff0a8';
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, Math.max(2.2, tip.s * 0.08), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Catch Mode: Shimmering emerald magnetic field arc along front edge!
    if (vaus.mode === 'C') {
      const mL = P.project(vx - half * 0.92, y0 - 0.08, z1 * 0.85);
      const mM = P.project(vx, y0 - 0.24, z1 * 0.95);
      const mR = P.project(vx + half * 0.92, y0 - 0.08, z1 * 0.85);
      ctx.save();
      ctx.shadowColor = '#32ff7e';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(mL.x, mL.y);
      ctx.quadraticCurveTo(mM.x, mM.y, mR.x, mR.y);
      ctx.strokeStyle = `rgba(110, 255, 160, ${0.7 + 0.3 * Math.sin(time * 16)})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  _drawBalls(ctx, balls, time, alpha = 1) {
    const P = this.proj;

    for (const ball of balls) {
      const bx = ball.prevX !== undefined ? ball.prevX + (ball.x - ball.prevX) * alpha : ball.x;
      const by = ball.prevY !== undefined ? ball.prevY + (ball.y - ball.prevY) * alpha : ball.y;

      // Crisp tapered neon motion ribbon trail
      if (ball.trail && ball.trail.length > 1) {
        const bpNow = P.project(bx, by, BALL_Z);
        for (let i = 0; i < ball.trail.length; i++) {
          const t = (i + 1) / (ball.trail.length + 1);
          const pt = P.project(ball.trail[i].x, ball.trail[i].y, BALL_Z);
          const r = Math.max(1.5, pt.s * BALL_RADIUS * t * 0.88);
          ctx.fillStyle = `rgba(75, 225, 255, ${t * 0.34})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        const lastPt = P.project(ball.trail[ball.trail.length - 1].x, ball.trail[ball.trail.length - 1].y, BALL_Z);
        ctx.beginPath();
        ctx.moveTo(lastPt.x, lastPt.y);
        ctx.lineTo(bpNow.x, bpNow.y);
        ctx.strokeStyle = 'rgba(110, 235, 255, 0.35)';
        ctx.lineWidth = Math.max(2, bpNow.s * BALL_RADIUS * 1.1);
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Gleaming 3D chrome-plasma Energy Ball
      const bp = P.project(bx, by, BALL_Z);
      const r = Math.max(4.5, bp.s * BALL_RADIUS * 1.15);

      ctx.save();
      ctx.shadowColor = '#3ce8ff';
      ctx.shadowBlur = 12;

      const grad = ctx.createRadialGradient(
        bp.x - r * 0.34,
        bp.y - r * 0.36,
        r * 0.08,
        bp.x,
        bp.y,
        r
      );
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.28, '#e3fbff');
      grad.addColorStop(0.65, '#4acbff');
      grad.addColorStop(1, '#124b9e');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Crisp specular highlight rim
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Tiny crisp specular dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bp.x - r * 0.3, bp.y - r * 0.3, Math.max(1.2, r * 0.22), 0, Math.PI * 2);
      ctx.fill();

      // Aiming laser guide line when ball is caught on Vaus!
      if (ball.stuck) {
        const len = 2.1;
        const aimX = bx + Math.cos(ball.aimAngle) * len;
        const aimY = by + Math.sin(ball.aimAngle) * len;
        const a0 = P.project(bx, by, BALL_Z);
        const a1 = P.project(aimX, aimY, BALL_Z);
        ctx.shadowBlur = 0;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -time * 28;
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(a1.x, a1.y);
        ctx.strokeStyle = 'rgba(130, 255, 210, 0.8)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    }
  }

  _drawCapsules(ctx, capsules, time) {
    const P = this.proj;

    for (const cap of capsules) {
      const def = CAPSULES[cap.type];
      if (!def) continue;

      const hoverZ = 0.28 + Math.sin(time * 7 + cap.phase) * 0.05;
      const p = P.project(cap.x, cap.y, hoverZ);
      const w = Math.max(24, p.s * CAPSULE_W * 1.12);
      const h = Math.max(12, p.s * CAPSULE_H * 1.15);
      const r = h * 0.5;
      const x = p.x - w * 0.5;
      const y = p.y - h * 0.5;

      ctx.save();
      ctx.shadowColor = def.glow;
      ctx.shadowBlur = 12;

      // Pill silhouette path
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(x + r, y + h);
      ctx.arc(x + r, y + r, r, Math.PI / 2, -Math.PI / 2);
      ctx.closePath();

      // Rotating cylindrical arcade barrel shading (signature 1986 spinning capsule!)
      const spin = ((time * 2.6 + cap.phase) % 1);
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      const hiStop = Math.max(0.12, Math.min(0.84, spin));
      grad.addColorStop(0, def.dark);
      grad.addColorStop(Math.max(0.05, hiStop - 0.18), def.body);
      grad.addColorStop(hiStop, def.hi);
      grad.addColorStop(Math.min(0.95, hiStop + 0.18), def.body);
      grad.addColorStop(1, def.dark);

      ctx.fillStyle = grad;
      ctx.fill();

      // Chrome end-cap bands
      ctx.save();
      ctx.clip();
      const capBand = Math.max(4, w * 0.17);
      const chromeG = ctx.createLinearGradient(x, y, x, y + h);
      chromeG.addColorStop(0, '#5a6b85');
      chromeG.addColorStop(0.38, '#ffffff');
      chromeG.addColorStop(0.75, '#8b9db8');
      chromeG.addColorStop(1, '#313d52');
      ctx.fillStyle = chromeG;
      ctx.fillRect(x, y, capBand, h);
      ctx.fillRect(x + w - capBand, y, capBand, h);

      // Divider grooves
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x + capBand, y, 1.2, h);
      ctx.fillRect(x + w - capBand - 1.2, y, 1.2, h);
      ctx.restore();

      // Crisp bright outer rim
      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Bold embossed arcade capsule letter (S, C, E, L, D, B, P)
      ctx.shadowBlur = 0;
      const fontSize = Math.max(10, Math.round(h * 0.78));
      ctx.font = `900 ${fontSize}px "Orbitron", "Courier New", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillText(def.id, p.x + 1, p.y + 1.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(def.id, p.x, p.y + 0.5);

      ctx.restore();
    }
  }

  _drawLasers(ctx, lasers) {
    const P = this.proj;
    ctx.save();
    ctx.shadowColor = '#ff2a40';
    ctx.shadowBlur = 10;

    for (const l of lasers) {
      const pHead = P.project(l.x, l.y - 0.36, 0.34);
      const pTail = P.project(l.x, l.y + 0.24, 0.34);

      ctx.beginPath();
      ctx.moveTo(pTail.x, pTail.y);
      ctx.lineTo(pHead.x, pHead.y);
      ctx.strokeStyle = '#ff384c';
      ctx.lineWidth = Math.max(3, pHead.s * 0.12);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pTail.x, pTail.y);
      ctx.lineTo(pHead.x, pHead.y);
      ctx.strokeStyle = '#fff5b8';
      ctx.lineWidth = Math.max(1.4, pHead.s * 0.055);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawEnemies(ctx, enemies, time) {
    const P = this.proj;

    for (const e of enemies) {
      const hoverZ = 0.38 + Math.sin(time * 6 + e.phase) * 0.07;
      const center = P.project(e.x, e.y, hoverZ);
      const r = Math.max(9, center.s * e.radius * 1.15);
      const rot = time * 2.8 + e.phase;

      ctx.save();
      ctx.translate(center.x, center.y);

      if (e.kind === 'harmonies') {
        // Faceted crimson-orange 3D double-cone / bipyramid
        ctx.shadowColor = '#ff5024';
        ctx.shadowBlur = 10;
        const top = { x: 0, y: -r * 1.05 };
        const bot = { x: 0, y: r * 1.05 };
        const pts = [];
        for (let i = 0; i < 4; i++) {
          const a = rot + (i * Math.PI) / 2;
          pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.38 });
        }
        for (let i = 0; i < 4; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % 4];
          const shade = i % 2 === 0 ? '#ff6933' : '#c92312';
          const hiShade = i % 2 === 0 ? '#ffc478' : '#ff4726';
          ctx.beginPath();
          ctx.moveTo(top.x, top.y);
          ctx.lineTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.closePath();
          ctx.fillStyle = hiShade;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 0.9;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(bot.x, bot.y);
          ctx.lineTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.closePath();
          ctx.fillStyle = shade;
          ctx.fill();
        }
      } else if (e.kind === 'pyramids') {
        // Gleaming turquoise-gold 3D pyramid/octahedron
        ctx.shadowColor = '#1ff0d8';
        ctx.shadowBlur = 10;
        const pts = [];
        for (let i = 0; i < 3; i++) {
          const a = rot + (i * Math.PI * 2) / 3;
          pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.55 + r * 0.32 });
        }
        const apex = { x: 0, y: -r * 1.05 };
        for (let i = 0; i < 3; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % 3];
          ctx.beginPath();
          ctx.moveTo(apex.x, apex.y);
          ctx.lineTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.closePath();
          ctx.fillStyle = i === 0 ? '#6effef' : i === 1 ? '#12b5a4' : '#08756a';
          ctx.fill();
          ctx.strokeStyle = '#d9fffa';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      } else if (e.kind === 'molecules') {
        // Orbiting magenta-chrome tri-sphere cluster
        ctx.shadowColor = '#f542ff';
        ctx.shadowBlur = 10;
        for (let i = 0; i < 3; i++) {
          const a = rot + (i * Math.PI * 2) / 3;
          const ox = Math.cos(a) * r * 0.55;
          const oy = Math.sin(a) * r * 0.42;
          const sr = r * 0.48;
          const g = ctx.createRadialGradient(ox - sr * 0.3, oy - sr * 0.3, 1, ox, oy, sr);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.35, '#ff8cff');
          g.addColorStop(1, '#850e94');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ox, oy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Emerald-gold spinning metallic crystal cube
        ctx.shadowColor = '#32ff6a';
        ctx.shadowBlur = 10;
        ctx.rotate(rot * 0.7);
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#c8ffd6');
        g.addColorStop(0.45, '#2ae85c');
        g.addColorStop(1, '#096e26');
        ctx.fillStyle = g;
        ctx.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
        ctx.strokeStyle = '#e0ffe8';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
      }

      ctx.restore();
    }
  }

  _drawParticles(ctx, particles) {
    const P = this.proj;
    for (const pt of particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      const sp = P.project(pt.x, pt.y, Math.max(0, pt.z));
      const sz = Math.max(2, sp.s * pt.size * (0.4 + 0.6 * alpha));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sp.x, sp.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
      // Crisp specular pip on tumbling debris
      if (pt.shiny && sz > 3) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(-sz * 0.45, -sz * 0.45, sz * 0.45, sz * 0.35);
      }
      ctx.restore();
    }
  }

  _drawPopups(ctx, popups) {
    const P = this.proj;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const pop of popups) {
      const alpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
      const sp = P.project(pop.x, pop.y, pop.z);
      const size = Math.max(12, Math.round(sp.s * (pop.big ? 0.54 : 0.36)));

      ctx.globalAlpha = alpha;
      ctx.font = `900 ${size}px "Orbitron", "Courier New", monospace`;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillText(pop.text, sp.x + 1.5, sp.y + 2);
      ctx.fillStyle = pop.color || '#ffffff';
      ctx.fillText(pop.text, sp.x, sp.y);
    }

    ctx.restore();
  }

  _drawRoundBanner(ctx, state) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.54;
    const base = Math.max(14, Math.min(28, this.width * 0.036));

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Crisp translucent arcade ribbon
    ctx.fillStyle = 'rgba(4, 10, 26, 0.78)';
    ctx.fillRect(0, cy - base * 2.5, this.width, base * 5.0);
    ctx.fillStyle = 'rgba(70, 210, 255, 0.65)';
    ctx.fillRect(0, cy - base * 2.5, this.width, 2);
    ctx.fillRect(0, cy + base * 2.5 - 2, this.width, 2);

    ctx.font = `900 ${Math.round(base * 0.82)}px "Orbitron", monospace`;
    ctx.fillStyle = '#50e0ff';
    ctx.fillText(`PLAYER 1  •  ROUND ${state.round}`, cx, cy - base * 1.15);

    ctx.font = `700 ${Math.round(base * 0.58)}px "Orbitron", monospace`;
    ctx.fillStyle = '#b9d6ff';
    ctx.fillText(state.roundName, cx, cy - base * 0.08);

    if (Math.sin(state.time * 12) > -0.3) {
      ctx.font = `900 ${Math.round(base * 1.05)}px "Orbitron", monospace`;
      ctx.fillStyle = '#ffe94d';
      ctx.fillText('READY', cx, cy + base * 1.25);
    }

    ctx.restore();
  }

  _drawClearBanner(ctx, state) {
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const base = Math.max(15, Math.min(30, this.width * 0.04));

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(4, 12, 30, 0.82)';
    ctx.fillRect(0, cy - base * 2.0, this.width, base * 4.0);
    ctx.fillStyle = state.phase === 'warping' ? '#ff55ff' : '#3cff88';
    ctx.fillRect(0, cy - base * 2.0, this.width, 2);
    ctx.fillRect(0, cy + base * 2.0 - 2, this.width, 2);

    ctx.font = `900 ${Math.round(base * 1.05)}px "Orbitron", monospace`;
    ctx.fillStyle = state.phase === 'warping' ? '#ff8cff' : '#6bffa4';
    ctx.fillText(
      state.phase === 'warping' ? 'WARP BREAK!' : `ROUND ${state.round} CLEAR!`,
      cx,
      cy - base * 0.45
    );

    ctx.font = `700 ${Math.round(base * 0.6)}px "Orbitron", monospace`;
    ctx.fillStyle = '#ffe966';
    ctx.fillText(
      state.phase === 'warping' ? '+10,000 WARP BONUS' : 'PREPARE FOR NEXT STAGE',
      cx,
      cy + base * 0.85
    );

    ctx.restore();
  }
}
