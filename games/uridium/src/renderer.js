// Bitmap Brothers-Style Detailed Metallic Chrome Renderer for URIDIUM
// Renders parallax deep space, massive riveted chrome Dreadnoughts with cast shadows,
// sculpted turrets/reactors/radar dishes, banking Manta fighter, chrome enemy waves, and tactical scanner.

import {
  DECK_BOTTOM,
  DECK_LANES,
  DECK_TOP,
  TILE,
  VIEW_H,
  isWallTile,
} from './constants.js';
import { createDreadnoughtAtlas, drawMantaFighter } from './textures.js';

export class UridiumRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = 1;
    this.cssW = 960;
    this.cssH = 600;
    this.viewW = 960;
    this.scale = 1;
    this.crtEnabled = false;

    this.atlasCache = new Map();
    this.stars = this._createStars(170);
  }

  _createStars(count) {
    const out = [];
    let seed = 198611;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const layer = i % 3; // 0: far, 1: mid, 2: near
      out.push({
        x: rand() * 2400,
        y: rand() * VIEW_H,
        depth: layer === 0 ? 0.08 : layer === 1 ? 0.18 : 0.34,
        size: layer === 0 ? 1.1 : layer === 1 ? 1.6 : 2.2,
        phase: rand() * Math.PI * 2,
        hue: rand() < 0.25 ? '#9cd8ff' : rand() < 0.42 ? '#ffe4b8' : '#e6f0ff',
      });
    }
    return out;
  }

  _getAtlas(spec) {
    if (this.atlasCache.has(spec.id)) return this.atlasCache.get(spec.id);
    const atlas = createDreadnoughtAtlas(spec.palette);
    this.atlasCache.set(spec.id, atlas);
    return atlas;
  }

  resize(cssW, cssH) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssW = Math.max(160, Math.floor(cssW));
    this.cssH = Math.max(160, Math.floor(cssH));
    this.canvas.width = Math.floor(this.cssW * this.dpr);
    this.canvas.height = Math.floor(this.cssH * this.dpr);

    this.scale = this.cssH / VIEW_H;
    this.viewW = this.cssW / this.scale;
    return this.viewW;
  }

  render(state) {
    const ctx = this.ctx;
    const pal = state.spec.palette;
    const atlas = this._getAtlas(state.spec);

    ctx.save();
    ctx.scale(this.dpr * this.scale, this.dpr * this.scale);

    // Camera shake offset
    let shakeX = 0;
    let shakeY = 0;
    if (state.shakeTime > 0) {
      const mag = state.shakeIntensity * (state.shakeTime / Math.max(0.01, state.shakeMax));
      shakeX = (Math.random() - 0.5) * 2 * mag;
      shakeY = (Math.random() - 0.5) * 2 * mag;
    }

    // 1. Deep Space Backdrop + Multi-Layer Parallax Starfield
    this._drawSpaceBackdrop(ctx, state, pal);

    // 2. World-Space Scrolling Dreadnought & Entities
    ctx.save();
    ctx.translate(-state.camX + shakeX, shakeY);

    this._drawDreadnoughtHull(ctx, state, pal, atlas);
    this._drawGroundTargets(ctx, state, pal);
    this._drawEnemies(ctx, state, pal);
    this._drawBullets(ctx, state, pal);
    this._drawHeroManta(ctx, state);
    this._drawParticlesAndShockwaves(ctx, state);
    this._drawPopups(ctx, state);

    ctx.restore();

    // 3. Screen-Space Tactical Dreadnought Scanner & Mission Banners
    if (state.phase !== 'title') {
      this._drawTacticalScanner(ctx, state, pal);
    }
    if (state.bannerText) {
      this._drawBanner(ctx, state, pal);
    }

    // Optional standalone CRT scanline pass
    if (this.crtEnabled) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let y = 0; y < VIEW_H; y += 3) {
        ctx.fillRect(0, y, this.viewW, 1);
      }
    }

    ctx.restore();
  }

  _drawSpaceBackdrop(ctx, state, pal) {
    const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    bg.addColorStop(0, pal.spaceTop);
    bg.addColorStop(0.5, pal.spaceBot);
    bg.addColorStop(1, pal.spaceTop);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.viewW, VIEW_H);

    // Drifting soft cosmic nebula clouds (far parallax 0.03x - 0.05x)
    const nebSpan = 1600;
    const nebClouds = [
      { bx: 280, by: 96, r: 210, depth: 0.03, color: pal.accent, alpha: 0.09 },
      { bx: 940, by: VIEW_H - 92, r: 240, depth: 0.045, color: pal.core, alpha: 0.07 },
      { bx: 1380, by: 120, r: 175, depth: 0.035, color: pal.accentGlow, alpha: 0.06 },
    ];
    for (const nc of nebClouds) {
      let nx = (nc.bx - state.camX * nc.depth) % nebSpan;
      if (nx < -nc.r) nx += nebSpan;
      if (nx > this.viewW + nc.r) continue;
      const ng = ctx.createRadialGradient(nx, nc.by, 8, nx, nc.by, nc.r);
      ng.addColorStop(0, nc.color);
      ng.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.globalAlpha = nc.alpha;
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, nc.by, nc.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle distant shaded gas giant / alien moon (0.04x parallax)
    const planetSpan = 2600;
    let px = (760 - state.camX * 0.04) % planetSpan;
    if (px < -140) px += planetSpan;
    if (px < this.viewW + 140) {
      const py = 86;
      const pr = 56;
      ctx.save();
      const pg = ctx.createRadialGradient(px - pr * 0.32, py - pr * 0.3, pr * 0.12, px, py, pr);
      pg.addColorStop(0, pal.wallLight);
      pg.addColorStop(0.38, pal.wallMid);
      pg.addColorStop(0.75, pal.spaceBot);
      pg.addColorStop(1, 'rgba(2, 4, 12, 0.92)');
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      // Subtle atmospheric crescent rim highlight
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(px, py, pr + 0.5, Math.PI * 1.05, Math.PI * 1.68);
      ctx.stroke();
      ctx.restore();
    }

    // Parallax scrolling stars with warp-streak elongation at high Manta cruise speed
    const speedRatio = Math.min(1, Math.abs(state.ship.vx) / 540);
    const span = Math.max(2400, this.viewW + 200);
    for (const st of this.stars) {
      let sx = (st.x - state.camX * st.depth) % span;
      if (sx < 0) sx += span;
      if (sx > this.viewW) continue;
      const tw = 0.5 + 0.5 * Math.sin(state.time * 3 + st.phase);
      const streakLen = st.size + speedRatio * (st.depth / 0.34) * 12;
      ctx.globalAlpha = (0.35 + tw * 0.65) * (0.85 + speedRatio * 0.15);
      ctx.fillStyle = st.hue;
      ctx.fillRect(sx - streakLen * 0.5, st.y, streakLen, st.size * (1 - speedRatio * 0.18));
    }
    ctx.globalAlpha = 1;
  }

  _drawDreadnoughtHull(ctx, state, pal, atlas) {
    const cols = state.spec.cols;
    const len = state.dreadLength;
    const minCol = Math.max(0, Math.floor((state.camX - 48) / TILE));
    const maxCol = Math.min(cols - 1, Math.ceil((state.camX + this.viewW + 48) / TILE));
    const detX = state.phase === 'escape' ? state.detonateX : -9999;

    // 1. Massive Deep Underside Shadow Floating Over Space
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.fillRect(Math.max(0, detX), DECK_TOP + 16, Math.max(0, len - Math.max(0, detX)), DECK_BOTTOM - DECK_TOP + 14);

    // 2. Stern Massive Ion Engine Bank (left end of dreadnought)
    if (state.camX < 120 && detX < 0) {
      this._drawSternEngines(ctx, state, pal);
    }

    // 3. Sculpted Upper & Lower Beveled Chrome Hull Rim Flanges
    const rimStart = Math.max(0, minCol * TILE, detX);
    const rimEnd = Math.min(len, (maxCol + 1) * TILE);
    if (rimEnd > rimStart) {
      const rimH = 14;
      // Top beveled chrome rim
      const tg = ctx.createLinearGradient(0, DECK_TOP - rimH, 0, DECK_TOP);
      tg.addColorStop(0, pal.wallSpec);
      tg.addColorStop(0.35, pal.wallLight);
      tg.addColorStop(0.7, pal.wallMid);
      tg.addColorStop(1, pal.wallDark);
      ctx.fillStyle = tg;
      ctx.fillRect(rimStart, DECK_TOP - rimH, rimEnd - rimStart, rimH);

      // Bottom beveled chrome rim
      const bg = ctx.createLinearGradient(0, DECK_BOTTOM, 0, DECK_BOTTOM + rimH);
      bg.addColorStop(0, pal.wallLight);
      bg.addColorStop(0.35, pal.wallMid);
      bg.addColorStop(0.85, pal.wallDark);
      bg.addColorStop(1, '#04070e');
      ctx.fillStyle = bg;
      ctx.fillRect(rimStart, DECK_BOTTOM, rimEnd - rimStart, rimH);

      // Rim armor panel notches
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      for (let c = minCol; c <= maxCol; c++) {
        const x = c * TILE;
        if (x < detX) continue;
        ctx.fillRect(x, DECK_TOP - rimH, 2, rimH);
        ctx.fillRect(x, DECK_BOTTOM, 2, rimH);
      }
    }

    // 4. Bow Armored Prow / Nose Cone (right end of dreadnought)
    if (state.camX + this.viewW > len - 40) {
      this._drawBowProw(ctx, state, pal, len);
    }

    // 5. Flat / Recessed Metallic Deck Tiles (Pass 1)
    for (let c = minCol; c <= maxCol; c++) {
      const x = c * TILE;
      if (x + TILE < detX) continue;
      for (let r = 0; r < DECK_LANES; r++) {
        const t = state.grid[r][c];
        const y = DECK_TOP + r * TILE;
        if (!isWallTile(t)) {
          ctx.drawImage(atlas[t], x, y);
        } else {
          // Draw base deck underneath wall tiles for seamless edge shadows
          ctx.drawImage(atlas[0], x, y);
        }
      }
    }

    // 6. Animated Glowing Stern Landing Runway Chevrons
    const rw = state.runway;
    if (state.camX < rw.x1 + 80 && rw.x1 > detX) {
      const pulse = 0.55 + 0.45 * Math.sin(state.time * (state.landReady ? 14 : 4));
      const color = state.landReady ? '#4eff8a' : pal.accent;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = state.landReady ? 3 : 2;
      ctx.globalAlpha = state.landReady ? 0.95 : 0.45;
      ctx.strokeRect(rw.x0 + 2, rw.y0 + 2, rw.x1 - rw.x0 - 4, rw.y1 - rw.y0 - 4);

      // Animated runway guide chevrons
      const cy = (rw.y0 + rw.y1) * 0.5;
      for (let i = 0; i < 5; i++) {
        const cx = rw.x0 + 36 + i * 58;
        const lit = ((Math.floor(state.time * 8) + i) % 5 === 0) ? 1 : 0.35;
        ctx.globalAlpha = (state.landReady ? 0.95 : 0.4) * lit * pulse + 0.15;
        ctx.beginPath();
        ctx.moveTo(cx + 12, cy - 16);
        ctx.lineTo(cx - 8, cy);
        ctx.lineTo(cx + 12, cy + 16);
        ctx.stroke();
      }

      if (state.landReady && Math.sin(state.time * 12) > -0.2) {
        ctx.globalAlpha = 1;
        ctx.font = '900 13px ui-monospace, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText('LAND HERE', (rw.x0 + rw.x1) * 0.5 + 1, rw.y0 - 11);
        ctx.fillStyle = '#66ff9e';
        ctx.fillText('LAND HERE', (rw.x0 + rw.x1) * 0.5, rw.y0 - 12);
      }
      ctx.restore();
    }

    // 7. Directional Bitmap Brothers Cast Shadows Beneath Raised Walls (Pass 2)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    for (let c = minCol; c <= maxCol; c++) {
      const x = c * TILE;
      if (x + TILE < detX) continue;
      for (let r = 0; r < DECK_LANES; r++) {
        if (isWallTile(state.grid[r][c])) {
          const y = DECK_TOP + r * TILE;
          ctx.fillRect(x + 9, y + 11, TILE, TILE);
        }
      }
    }

    // 8. Raised Beveled Chrome Superstructure Bulkheads (Pass 3)
    for (let c = minCol; c <= maxCol; c++) {
      const x = c * TILE;
      if (x + TILE < detX) continue;
      for (let r = 0; r < DECK_LANES; r++) {
        const t = state.grid[r][c];
        if (isWallTile(t)) {
          const y = DECK_TOP + r * TILE;
          ctx.drawImage(atlas[t], x, y);
        }
      }
    }

    // 9. Blazing Destruction Front during Escape Run!
    if (state.phase === 'escape' && detX > -40 && detX < len + 80) {
      const fg = ctx.createLinearGradient(detX - 95, 0, detX + 35, 0);
      fg.addColorStop(0, 'rgba(255, 60, 10, 0)');
      fg.addColorStop(0.55, 'rgba(255, 115, 25, 0.72)');
      fg.addColorStop(0.85, 'rgba(255, 245, 190, 0.92)');
      fg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(detX - 95, DECK_TOP - 22, 130, DECK_BOTTOM - DECK_TOP + 44);
    }
  }

  _drawSternEngines(ctx, state, pal) {
    const nozzles = [DECK_TOP + 50, DECK_TOP + 132, DECK_TOP + 212, DECK_TOP + 294];
    for (const ny of nozzles) {
      // Roaring stern plasma plume
      const flameLen = 78 + Math.sin(state.time * 32 + ny) * 18;
      const fg = ctx.createLinearGradient(-32, ny, -32 - flameLen, ny);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.35, pal.accent);
      fg.addColorStop(0.75, 'rgba(40, 110, 255, 0.35)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-28, ny - 22);
      ctx.lineTo(-32 - flameLen, ny);
      ctx.lineTo(-28, ny + 22);
      ctx.closePath();
      ctx.fill();

      // Chrome thruster bell housing
      const ng = ctx.createLinearGradient(0, ny - 26, 0, ny + 26);
      ng.addColorStop(0, pal.wallSpec);
      ng.addColorStop(0.3, pal.wallLight);
      ng.addColorStop(0.6, pal.wallDark);
      ng.addColorStop(1, pal.wallMid);
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.moveTo(0, ny - 20);
      ctx.lineTo(-30, ny - 26);
      ctx.lineTo(-30, ny + 26);
      ctx.lineTo(0, ny + 20);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  _drawBowProw(ctx, state, pal, len) {
    const cy = (DECK_TOP + DECK_BOTTOM) * 0.5;
    const pg = ctx.createLinearGradient(len, DECK_TOP, len, DECK_BOTTOM);
    pg.addColorStop(0, pal.wallSpec);
    pg.addColorStop(0.25, pal.wallLight);
    pg.addColorStop(0.5, pal.wallMid);
    pg.addColorStop(0.8, pal.wallDark);
    pg.addColorStop(1, '#080c16');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(len, DECK_TOP - 14);
    ctx.lineTo(len + 128, cy - 58);
    ctx.lineTo(len + 165, cy);
    ctx.lineTo(len + 128, cy + 58);
    ctx.lineTo(len, DECK_BOTTOM + 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#080d18';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing prow spire beacon
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 8);
    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.4 + pulse * 0.6;
    ctx.beginPath();
    ctx.arc(len + 158, cy, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  _drawGroundTargets(ctx, state, pal) {
    const minX = state.camX - 40;
    const maxX = state.camX + this.viewW + 40;
    const detX = state.phase === 'escape' ? state.detonateX : -9999;

    for (const gt of state.groundTargets) {
      if (gt.x < minX || gt.x > maxX || gt.x < detX) continue;

      if (!gt.alive) {
        // Charred metallic blast crater
        ctx.fillStyle = '#07090f';
        ctx.beginPath();
        ctx.arc(gt.x, gt.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 130, 50, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        continue;
      }

      // Drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.arc(gt.x + 4, gt.y + 5, 15, 0, Math.PI * 2);
      ctx.fill();

      if (gt.kind === 'turret') {
        // Octagonal chrome gun housing
        const g = ctx.createRadialGradient(gt.x - 5, gt.y - 5, 2, gt.x, gt.y, 15);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, pal.wallLight);
        g.addColorStop(0.75, pal.wallMid);
        g.addColorStop(1, pal.wallDark);
        ctx.fillStyle = gt.hitFlash > 0.2 ? '#ffffff' : g;
        ctx.beginPath();
        ctx.arc(gt.x, gt.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#070b14';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Rotating metallic barrel
        ctx.save();
        ctx.translate(gt.x, gt.y);
        ctx.rotate(gt.aimAngle);
        ctx.fillStyle = '#e8f2ff';
        ctx.fillRect(2, -4, 15, 3);
        ctx.fillStyle = '#485a75';
        ctx.fillRect(2, -1, 15, 4);
        ctx.fillStyle = '#ff4458';
        ctx.fillRect(15, -3, 3, 6);

        // Pulsing amber-white pre-fire charge glint warning player before shot fires
        if (gt.fireTimer > 0 && gt.fireTimer < 0.34) {
          const charge = 1 - gt.fireTimer / 0.34;
          const glintR = 3.5 + charge * 6.5 + Math.sin(state.time * 52) * 1.4;
          const cg = ctx.createRadialGradient(16, 0, 0.5, 16, 0, glintR);
          cg.addColorStop(0, '#ffffff');
          cg.addColorStop(0.45, '#ffbf3f');
          cg.addColorStop(1, 'rgba(255, 120, 20, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(16, 0, glintR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Glowing turret sensor core
        ctx.fillStyle = '#ff384e';
        ctx.beginPath();
        ctx.arc(gt.x, gt.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (gt.kind === 'core') {
        // Armored Chrome Ring + Pulsing Plasma Reactor Core!
        const pulse = 0.72 + 0.28 * Math.sin(state.time * 7 + gt.phase);
        ctx.fillStyle = pal.wallDark;
        ctx.beginPath();
        ctx.arc(gt.x, gt.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = pal.wallSpec;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        const cg = ctx.createRadialGradient(gt.x - 3, gt.y - 3, 1, gt.x, gt.y, 12);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, pal.core);
        cg.addColorStop(1, 'rgba(0,0,0,0.6)');
        ctx.fillStyle = gt.hitFlash > 0.2 ? '#ffffff' : cg;
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(gt.x, gt.y, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        // Spinning Chrome Radar Dish!
        ctx.fillStyle = pal.wallMid;
        ctx.beginPath();
        ctx.arc(gt.x, gt.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#070b14';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.save();
        ctx.translate(gt.x, gt.y);
        ctx.rotate(state.time * 3.4 + gt.phase);
        const dg = ctx.createLinearGradient(-12, -8, 12, 8);
        dg.addColorStop(0, '#ffffff');
        dg.addColorStop(0.5, pal.wallLight);
        dg.addColorStop(1, pal.wallDark);
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.accent;
        ctx.fillRect(-2, -10, 4, 8);
        ctx.restore();
      }
    }
  }

  _drawEnemies(ctx, state, pal) {
    for (const e of state.enemies) {
      // Deck shadow beneath airborne craft
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(e.x + 12, e.y + 18, e.radius * 0.9, e.radius * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.kind === 'mine') {
        // Spiked Bitmap Brothers Chrome Mine!
        ctx.rotate(state.time * 2.2 + e.phase);
        ctx.strokeStyle = '#d8e6f8';
        ctx.lineWidth = 2.4;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
          ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
          ctx.stroke();
        }
        const mg = ctx.createRadialGradient(-4, -4, 1, 0, 0, 11);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.45, '#687e9e');
        mg.addColorStop(1, '#141c2c');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = Math.sin(state.time * 12 + e.phase) > 0 ? '#ff3850' : '#7a0a18';
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'saucer') {
        // Mirror-Chrome Disc Interceptor
        const sg = ctx.createRadialGradient(-4, -4, 1, 0, 0, 15);
        sg.addColorStop(0, '#ffffff');
        sg.addColorStop(0.35, '#c4d8f2');
        sg.addColorStop(0.7, '#4c6282');
        sg.addColorStop(1, '#151e30');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#070b14';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Spinning rim energy nodes
        for (let i = 0; i < 4; i++) {
          const a = state.time * 6 + (i * Math.PI) / 2;
          ctx.fillStyle = pal.core;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 9, Math.sin(a) * 9, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (e.kind === 'spinner') {
        // 4-Blade Armored Chrome Gyro-Hunter
        ctx.rotate(state.time * 8 + e.phase);
        const bg = ctx.createLinearGradient(-15, -15, 15, 15);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.5, pal.wallLight);
        bg.addColorStop(1, pal.wallDark);
        ctx.fillStyle = bg;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          const r = i % 2 === 0 ? 16 : 6;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#080d18';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#ff3b5c';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Sleek Chrome Twin-Pronged Dart Fighter!
        ctx.scale(e.dir || -1, 1);
        const dg = ctx.createLinearGradient(0, -13, 0, 13);
        dg.addColorStop(0, '#ffffff');
        dg.addColorStop(0.32, '#c8dbf5');
        dg.addColorStop(0.55, '#465c7a');
        dg.addColorStop(0.85, '#8ea8cc');
        dg.addColorStop(1, '#1a2438');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.moveTo(17, 0);
        ctx.lineTo(4, -5);
        ctx.lineTo(-10, -13);
        ctx.lineTo(-15, -8);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-15, 8);
        ctx.lineTo(-10, 13);
        ctx.lineTo(4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#070b14';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.fillStyle = '#ff4458';
        ctx.beginPath();
        ctx.ellipse(2, 0, 5.5, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  _drawBullets(ctx, state, pal) {
    // Player Twin Chrome-Plasma Bolts
    ctx.save();
    for (const b of state.bullets) {
      ctx.fillStyle = pal.accentGlow;
      ctx.fillRect(b.x - 16, b.y - 3, 32, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(b.x - 12, b.y - 1.4, 24, 2.8);
    }

    // Enemy / Turret High-Contrast Glowing Plasma Orbs
    for (const b of state.enemyBullets) {
      ctx.fillStyle = 'rgba(255, 65, 90, 0.45)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff425c';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5b8';
      ctx.beginPath();
      ctx.arc(b.x - 1, b.y - 1, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawHeroManta(ctx, state) {
    const ship = state.ship;
    if (!ship.alive) return;

    const flipDur = Math.max(0.01, ship.flipDuration || 0.44);
    const flipT = ship.flipTimer > 0 ? 1 - ship.flipTimer / flipDur : 0;
    const loopAlt = ship.loopAltitude || 0;

    // Ground-cast shadow below Manta: separates dramatically & softens as the Manta pulls up into a high backloop!
    const landingAlt = ship.scale >= 0.99 ? 1 : (ship.scale - 0.76) / 0.24;
    const totalAlt = landingAlt + loopAlt * 1.45;
    const shadowScale = ship.scale * Math.max(0.68, 1 - loopAlt * 0.24);
    const shadowAlpha = Math.max(0.20, 0.48 - loopAlt * 0.22);

    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha})`;
    ctx.translate(ship.x + 14 * totalAlt, ship.y + 24 * totalAlt);
    // Foreshorten shadow slightly during vertical pull-up / roll so it matches the looping fuselage!
    const shadSx = flipT > 0 && flipT < 0.54
      ? Math.max(0.25, Math.abs(Math.cos((flipT / 0.54) * Math.PI)))
      : 1;
    const shadSy = flipT >= 0.54 && flipT < 1
      ? Math.max(0.32, Math.abs(Math.cos(((flipT - 0.54) / 0.46) * Math.PI)))
      : 1;
    ctx.scale(ship.facing * shadowScale * shadSx, shadowScale * shadSy);
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(10, -7);
    ctx.lineTo(17, -15);
    ctx.lineTo(-12, -13);
    ctx.lineTo(-16, -6);
    ctx.lineTo(-16, 6);
    ctx.lineTo(-12, 13);
    ctx.lineTo(17, 15);
    ctx.lineTo(10, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Manta climbs visually toward the overhead camera during the backloop (scale up to 1.34x + subtle upward arc!)
    const loopScale = 1 + loopAlt * 0.34;
    const liftY = -loopAlt * 16;

    // Sleek tapered cyan-white wingtip slipstream contrails at high cruise speed
    const absVx = Math.abs(ship.vx);
    if (absVx > 280 && ship.flipTimer <= 0) {
      const trailNorm = Math.min(1, (absVx - 280) / 260);
      const trailLen = 28 + trailNorm * 58;
      const dirX = -ship.facing;
      const bankShift = (ship.bank || 0) * 3;
      ctx.save();
      ctx.translate(ship.x, ship.y + liftY);
      ctx.scale(ship.scale, ship.scale);
      for (const wy of [-14 + bankShift * 0.5, 14 + bankShift * 0.5]) {
        const tg = ctx.createLinearGradient(dirX * 10, wy, dirX * (10 + trailLen), wy);
        tg.addColorStop(0, `rgba(220, 248, 255, ${0.52 * trailNorm})`);
        tg.addColorStop(0.35, `rgba(62, 232, 255, ${0.34 * trailNorm})`);
        tg.addColorStop(1, 'rgba(62, 232, 255, 0)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(dirX * 10, wy);
        ctx.lineTo(dirX * (10 + trailLen), wy);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(ship.x, ship.y + liftY);
    ctx.scale(ship.scale * loopScale, ship.scale * loopScale);
    const thrustNorm = Math.min(1, absVx / 540);
    drawMantaFighter(ctx, 0, 0, ship.facing, ship.bank, flipT, thrustNorm, state.time, ship.invulnTimer);
    ctx.restore();
  }

  _drawParticlesAndShockwaves(ctx, state) {
    for (const sw of state.shockwaves) {
      const a = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = a * 0.85;
      ctx.lineWidth = 2.5 * a + 0.8;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      if (p.chrome) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(p.x - p.size * 0.4, p.y - p.size * 0.4, p.size * 0.45, p.size * 0.35);
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawPopups(ctx, state) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of state.popups) {
      const a = Math.min(1, (pop.life / pop.maxLife) * 1.6);
      ctx.globalAlpha = a;
      ctx.font = `900 ${pop.big ? 18 : 13}px ui-monospace, Consolas, monospace`;
      ctx.fillStyle = '#000000';
      ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  // Sleek Retro Arcade Dreadnought Scanner Strip (centered cleanly BELOW the Dreadnought hull, zero overlap with flight lanes!)
  _drawTacticalScanner(ctx, state, pal) {
    const sw = Math.min(340, this.viewW * 0.46);
    const sh = 13;
    const sx = (this.viewW - sw) * 0.5;
    const sy = 492;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 20, 0.82)';
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = state.landReady ? '#66ff9e' : 'rgba(180, 210, 255, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(sx, sy, sw, sh);

    const len = Math.max(1, state.dreadLength);

    // Stern landing runway indicator on scanner
    const rx0 = sx + (state.runway.x0 / len) * sw;
    const rw = Math.max(8, ((state.runway.x1 - state.runway.x0) / len) * sw);
    ctx.fillStyle = state.landReady
      ? (Math.sin(state.time * 14) > 0 ? '#66ff9e' : '#1b7a40')
      : 'rgba(62, 232, 255, 0.38)';
    ctx.fillRect(rx0, sy + 2, rw, sh - 4);

    // Remaining alive ground targets on scanner
    ctx.fillStyle = pal.core;
    for (const gt of state.groundTargets) {
      if (!gt.alive) continue;
      const gx = sx + (gt.x / len) * sw;
      ctx.fillRect(gx - 1, sy + 4, 2, 5);
    }

    // Enemy wave blips
    ctx.fillStyle = '#ff4458';
    for (const e of state.enemies) {
      if (e.x < 0 || e.x > len) continue;
      const ex = sx + (e.x / len) * sw;
      ctx.fillRect(ex - 1, sy + 3, 2, 3);
    }

    // Manta Hero Blip
    const mx = sx + Math.max(0, Math.min(1, state.ship.x / len)) * sw;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx - 3, sy + 2, 6, sh - 4);

    // Defense Progress or Flashing LAND NOW directional beacon cleanly beside scanner (zero overlap with hull!)
    ctx.font = '900 10px ui-monospace, Consolas, monospace';
    ctx.textBaseline = 'middle';
    if (state.landReady && state.phase === 'playing') {
      const goLeft = state.ship.x > state.runway.x1;
      const label = goLeft ? '◀ LAND NOW!' : 'LAND NOW! ▶';
      if (Math.sin(state.time * 12) > -0.3) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#000000';
        ctx.fillText(label, sx + sw + 11, sy + sh * 0.5 + 1);
        ctx.fillStyle = '#66ff9e';
        ctx.fillText(label, sx + sw + 10, sy + sh * 0.5);
      }
    } else if (state.phase === 'playing') {
      const pct = Math.min(100, Math.round((state.kills / Math.max(1, state.targetKills)) * 100));
      ctx.textAlign = 'left';
      ctx.fillStyle = '#9aa8c7';
      ctx.fillText(`${state.spec.name} · ${pct}%`, sx + sw + 10, sy + sh * 0.5);
    }

    ctx.restore();
  }

  _drawBanner(ctx, state, pal) {
    const cx = this.viewW * 0.5;
    const cy = VIEW_H * 0.48;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '900 32px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#000000';
    ctx.fillText(state.bannerText, cx + 3, cy - 8 + 3);
    ctx.fillStyle = state.phase === 'escape' ? '#ff7a29' : state.phase === 'stage_clear' ? '#66ff9e' : '#ffe229';
    ctx.fillText(state.bannerText, cx, cy - 8);

    if (state.bannerSub) {
      ctx.font = '900 13px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#000000';
      ctx.fillText(state.bannerSub, cx + 2, cy + 22 + 2);
      ctx.fillStyle = '#e6f2ff';
      ctx.fillText(state.bannerSub, cx, cy + 22);
    }
    ctx.restore();
  }
}
