// Modernized 2.5D Parallax Neon-Chrome Renderer & Overhead Wrap-Around Scanner for 06 DEFENDER
// Layered cosmic parallax, 2.5D faceted glowing mountain ridges, lustrous metallic Defender ship,
// Williams multi-color plasma beam streaks, abduction edge alerts & classic top radar scanner!

import {
  PLAY_TOP,
  SHIP,
  TERRAIN_SEGMENTS,
  TERRAIN_STEP,
  VIEW_H,
  WORLD_W,
  deltaX,
  wrapX,
} from './constants.js';

export class DefenderRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cssW = 1280;
    this.cssH = 800;
    this.viewW = 864;
    this.scale = 1;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.crtEnabled = false;

    // Pre-seeded 2-layer parallax starfield
    this.stars = [];
    for (let i = 0; i < 150; i++) {
      this.stars.push({
        x: (i * 197.3) % WORLD_W,
        y: PLAY_TOP + 8 + ((i * 83.7) % (VIEW_H - PLAY_TOP - 85)),
        size: i % 5 === 0 ? 2.1 : 1.3,
        layer: i % 3 === 0 ? 0.34 : 0.16,
        twinkle: i * 1.13,
        color: i % 7 === 0 ? '#78e8ff' : i % 11 === 0 ? '#ffe688' : '#e6f0ff',
      });
    }
  }

  resize(cssW, cssH) {
    this.cssW = Math.max(320, Math.floor(cssW));
    this.cssH = Math.max(240, Math.floor(cssH));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.cssW * this.dpr);
    this.canvas.height = Math.floor(this.cssH * this.dpr);
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;

    this.scale = this.cssH / VIEW_H;
    this.viewW = Math.max(540, Math.min(1300, Math.floor(this.cssW / this.scale)));
    return this.viewW;
  }

  // Convert world X into screen X relative to camera left edge (returns null if far off-screen)
  _toScreenX(worldX, camX, pad = 160) {
    const half = this.viewW * 0.5;
    const camCenter = wrapX(camX + half);
    const dx = deltaX(camCenter, worldX);
    if (Math.abs(dx) > half + pad) return null;
    return half + dx;
  }

  render(state) {
    const ctx = this.ctx;
    const world = state.spec.world;

    ctx.save();
    ctx.scale(this.dpr * this.scale, this.dpr * this.scale);

    // Subtle screen shake
    let shakeX = 0;
    let shakeY = 0;
    if (state.shakeTime > 0) {
      const ratio = state.shakeTime / Math.max(0.01, state.shakeMax);
      const amp = state.shakeIntensity * ratio;
      shakeX = (Math.random() - 0.5) * amp * 2;
      shakeY = (Math.random() - 0.5) * amp * 2;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Deep Space Sky, Cosmic Nebula, Ringed Alien Moon & Parallax Starfield
    this._drawSpaceBackdrop(ctx, state, world);

    // 2. Midground & Foreground 2.5D Faceted Neon-Chrome Mountain Terrain
    if (!state.planetDestroyed) {
      this._drawFarMountainLayer(ctx, state, world);
      this._drawForegroundTerrain(ctx, state, world);
    }

    // 3. Humanoids on Surface / Abducted / Falling / Carried
    this._drawHumanoids(ctx, state);

    // 4. Space Mines, Enemy Shots & Blazing Multi-Color Williams Plasma Beams
    this._drawMinesAndShots(ctx, state);
    this._drawPlayerLasers(ctx, state);

    // 5. Sculpted Metallic/Neon Enemy Fleet (Landers, Mutants, Bombers, Pods, Swarmers, Baiters)
    this._drawEnemies(ctx, state);

    // 6. Metallic Chrome Defender Ship + Thruster Flame
    if (state.ship.alive) {
      this._drawDefenderShip(ctx, state);
    }

    // 7. Shockwaves, Pixel-Shard Explosions & Floating Score Popups
    this._drawEffects(ctx, state);

    // 8. Off-Screen Abduction Alert Chevrons (QoL Polish!)
    if (state.phase === 'playing') {
      this._drawAbductionEdgeAlerts(ctx, state);
    }

    // Smart Bomb & Planet Explosion Full-Screen Flash
    if (state.smartFlash > 0) {
      ctx.fillStyle = `rgba(235, 250, 255, ${state.smartFlash * 0.65})`;
      ctx.fillRect(-20, PLAY_TOP, this.viewW + 40, VIEW_H - PLAY_TOP + 20);
    }
    if (state.planetFlash > 0) {
      ctx.fillStyle = `rgba(255, 88, 62, ${state.planetFlash * 0.55})`;
      ctx.fillRect(-20, PLAY_TOP, this.viewW + 40, VIEW_H - PLAY_TOP + 20);
    }

    ctx.restore(); // End world shake

    // 9. Top Overhead Wrap-Around Radar Scanner (strictly below top HUD, zero overlap!)
    this._drawTopScannerBar(ctx, state, world);

    // 10. Wave Intro / Wave Clear / Planet Destroyed Center Banners
    if (state.bannerText && state.phase !== 'title' && state.phase !== 'gameover') {
      this._drawBanner(ctx, state, world);
    }

    // Standalone CRT Scanlines (when not embedded in parent cabinet)
    if (this.crtEnabled) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let y = 0; y < VIEW_H; y += 2.5) {
        ctx.fillRect(0, y, this.viewW, 0.9);
      }
    }

    ctx.restore();
  }

  _drawSpaceBackdrop(ctx, state, world) {
    const speedNorm = Math.min(1, Math.abs(state.ship.vx) / SHIP.MAX_SPEED_X);

    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, world.skyTop);
    sky.addColorStop(0.60, world.skyBot);
    sky.addColorStop(1, '#04050c');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, this.viewW + 40, VIEW_H + 40);

    // Subtle atmospheric cosmic horizon glow wash above mountain line
    const hGlow = ctx.createLinearGradient(0, VIEW_H - 220, 0, VIEW_H - 40);
    hGlow.addColorStop(0, 'rgba(0,0,0,0)');
    hGlow.addColorStop(0.75, world.nebulaB);
    hGlow.addColorStop(1, world.ridgeGlow.replace(/[\d.]+\)$/, '0.20)'));
    ctx.fillStyle = hGlow;
    ctx.fillRect(-20, VIEW_H - 220, this.viewW + 40, 200);

    // Drifting Volumetric Cosmic Nebula Clouds
    const nebOffset = (state.camX * 0.12) % this.viewW;
    for (let i = -1; i <= 1; i++) {
      const nx = i * this.viewW - nebOffset;
      const g1 = ctx.createRadialGradient(nx + this.viewW * 0.30, VIEW_H * 0.36, 15, nx + this.viewW * 0.30, VIEW_H * 0.36, 280);
      g1.addColorStop(0, world.nebulaA);
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(nx, PLAY_TOP, this.viewW, VIEW_H - PLAY_TOP);

      const g2 = ctx.createRadialGradient(nx + this.viewW * 0.74, VIEW_H * 0.56, 12, nx + this.viewW * 0.74, VIEW_H * 0.56, 240);
      g2.addColorStop(0, world.nebulaB);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(nx, PLAY_TOP, this.viewW, VIEW_H - PLAY_TOP);
    }

    // Distant Ringed Alien Moon with 2-pass Planetary Rings & Atmospheric Rim Halo!
    const moonX = ((this.viewW * 0.72 - state.camX * 0.08) % (this.viewW + 240) + (this.viewW + 240)) % (this.viewW + 240) - 120;
    const moonY = PLAY_TOP + 86;
    ctx.save();
    ctx.translate(moonX, moonY);

    // Soft atmospheric outer glow
    const halo = ctx.createRadialGradient(0, 0, 24, 0, 0, 56);
    halo.addColorStop(0, world.ridgeGlow.replace(/[\d.]+\)$/, '0.28)'));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();

    // Pass 1: Back ring arc behind the planet sphere
    ctx.save();
    ctx.rotate(-0.22);
    ctx.strokeStyle = 'rgba(210, 232, 255, 0.24)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 11.5, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 48, 9.5, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Shaded alien moon body with terminator shadow & crescent rim
    const mg = ctx.createRadialGradient(-10, -10, 3, 0, 0, 32);
    mg.addColorStop(0, '#ffffff');
    mg.addColorStop(0.32, world.moonCol);
    mg.addColorStop(0.78, 'rgba(18, 16, 40, 0.94)');
    mg.addColorStop(1, 'rgba(6, 7, 18, 0.98)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 29, Math.PI * 0.9, Math.PI * 1.65);
    ctx.stroke();

    // Pass 2: Front ring arc crossing in front of the planet sphere
    ctx.save();
    ctx.rotate(-0.22);
    ctx.strokeStyle = 'rgba(228, 244, 255, 0.42)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 56, 11.5, 0, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = world.moonCol;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 48, 9.5, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // 2-Layer Twinkling Parallax Starfield with Velocity Warp Streaks!
    const dir = state.ship.vx >= 0 ? -1 : 1;
    for (const st of this.stars) {
      const sx = ((st.x - state.camX * st.layer) % this.viewW + this.viewW) % this.viewW;
      const alpha = 0.42 + 0.58 * Math.abs(Math.sin(state.time * 2.1 + st.twinkle));
      ctx.fillStyle = st.color;
      ctx.globalAlpha = alpha;
      const streak = st.size + speedNorm * (st.layer > 0.25 ? 12 : 6);
      if (streak > st.size + 1.2) {
        ctx.fillRect(dir < 0 ? sx : sx - streak + st.size, st.y, streak, st.size * 0.78);
      } else {
        ctx.fillRect(sx, st.y, st.size, st.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  _drawFarMountainLayer(ctx, state, world) {
    if (!state.farTerrain.length) return;
    const parCam = wrapX(state.camX * 0.45);
    const seg0 = Math.floor(parCam / TERRAIN_STEP) - 1;
    const segCount = Math.ceil(this.viewW / TERRAIN_STEP) + 3;

    ctx.beginPath();
    for (let k = 0; k <= segCount; k++) {
      const idx = ((seg0 + k) % TERRAIN_SEGMENTS + TERRAIN_SEGMENTS) % TERRAIN_SEGMENTS;
      const wx = (seg0 + k) * TERRAIN_STEP;
      const sx = wx - parCam;
      const sy = state.farTerrain[idx];
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.lineTo(this.viewW + TERRAIN_STEP * 2, VIEW_H + 10);
    ctx.lineTo(-TERRAIN_STEP * 2, VIEW_H + 10);
    ctx.closePath();

    const fg = ctx.createLinearGradient(0, VIEW_H - 195, 0, VIEW_H);
    fg.addColorStop(0, world.farRidge);
    fg.addColorStop(1, '#05060f');
    ctx.fillStyle = fg;
    ctx.fill();

    // Subtle atmospheric rim highlight on distant ridge peaks
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k <= segCount; k++) {
      const idx = ((seg0 + k) % TERRAIN_SEGMENTS + TERRAIN_SEGMENTS) % TERRAIN_SEGMENTS;
      const sx = (seg0 + k) * TERRAIN_STEP - parCam;
      const sy = state.farTerrain[idx];
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = world.ridgeGlow.replace(/[\d.]+\)$/, '0.26)');
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Distant silhouetted colony spire towers rising gently off select peaks
    for (let k = 0; k < segCount; k++) {
      const idx = ((seg0 + k) % TERRAIN_SEGMENTS + TERRAIN_SEGMENTS) % TERRAIN_SEGMENTS;
      if (idx % 11 !== 3) continue;
      const sx = (seg0 + k) * TERRAIN_STEP - parCam;
      const sy = state.farTerrain[idx];
      ctx.fillStyle = '#0d1020';
      ctx.fillRect(sx - 2, sy - 16, 4, 18);
      ctx.fillRect(sx + 5, sy - 10, 3, 12);
      ctx.fillStyle = Math.sin(state.time * 3 + idx) > 0 ? world.ridgeStroke : 'rgba(255,255,255,0.25)';
      ctx.fillRect(sx - 1, sy - 18, 2, 2);
    }
    ctx.restore();
  }

  _drawForegroundTerrain(ctx, state, world) {
    if (!state.terrain.length) return;
    const seg0 = Math.floor(state.camX / TERRAIN_STEP) - 1;
    const segCount = Math.ceil(this.viewW / TERRAIN_STEP) + 3;

    // 1. 2.5D Faceted Isometric-Shaded Mountain Polygons (left-facing slopes lit, right-facing slopes shadowed!)
    for (let k = 0; k < segCount; k++) {
      const i0 = ((seg0 + k) % TERRAIN_SEGMENTS + TERRAIN_SEGMENTS) % TERRAIN_SEGMENTS;
      const i1 = (i0 + 1) % TERRAIN_SEGMENTS;
      const x0 = (seg0 + k) * TERRAIN_STEP - state.camX;
      const x1 = x0 + TERRAIN_STEP + 0.5;
      const y0 = state.terrain[i0];
      const y1 = state.terrain[i1];

      const rising = y1 < y0; // slope faces left toward light source!
      const g = ctx.createLinearGradient(0, Math.min(y0, y1), 0, VIEW_H);
      g.addColorStop(0, rising ? world.facetLight : world.facetDark);
      g.addColorStop(0.45, world.facetDark);
      g.addColorStop(1, '#04050c');

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, VIEW_H + 8);
      ctx.lineTo(x0, VIEW_H + 8);
      ctx.closePath();
      ctx.fill();

      // Subtle glowing subterranean strata contours fading downward
      ctx.strokeStyle = world.strata;
      ctx.lineWidth = 0.9;
      for (let d = 16; d <= 52; d += 18) {
        if (y0 + d < VIEW_H && y1 + d < VIEW_H) {
          ctx.beginPath();
          ctx.moveTo(x0, y0 + d);
          ctx.lineTo(x1, y1 + d);
          ctx.stroke();
        }
      }

      // Diagonal 2.5D ridge crease line from each mountain peak downward!
      if (rising) {
        ctx.strokeStyle = world.strata;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + 14, VIEW_H);
        ctx.stroke();
      }

      // Illuminated Colony Outpost Landing Pads & Beacons on calm flat valley segments
      if (i0 % 12 === 4 && Math.abs(y1 - y0) < 12) {
        const px = (x0 + x1) * 0.5;
        const py = (y0 + y1) * 0.5;
        ctx.fillStyle = '#0d1526';
        ctx.fillRect(px - 14, py - 2, 28, 4);
        ctx.fillStyle = Math.sin(state.time * 4.5 + i0) > -0.2 ? '#3ee8ff' : '#185870';
        ctx.fillRect(px - 12, py - 4, 3, 2);
        ctx.fillRect(px + 9, py - 4, 3, 2);
        ctx.fillStyle = '#ffe229';
        ctx.fillRect(px - 3, py - 3, 6, 2);
      }
    }

    // 2. Triple-Pass Blazing Neon-Chrome Mountain Horizon Crest!
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k <= segCount; k++) {
      const idx = ((seg0 + k) % TERRAIN_SEGMENTS + TERRAIN_SEGMENTS) % TERRAIN_SEGMENTS;
      const sx = (seg0 + k) * TERRAIN_STEP - state.camX;
      const sy = state.terrain[idx];
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = world.ridgeGlow;
    ctx.lineWidth = 7.0;
    ctx.lineJoin = 'miter';
    ctx.stroke();

    ctx.strokeStyle = world.ridgeStroke;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();
  }

  _sampleTerrainY(state, worldX) {
    if (state.planetDestroyed || !state.terrain.length) return VIEW_H - 18;
    const wx = wrapX(worldX);
    const f = wx / TERRAIN_STEP;
    const i0 = Math.floor(f) % TERRAIN_SEGMENTS;
    const i1 = (i0 + 1) % TERRAIN_SEGMENTS;
    const t = f - Math.floor(f);
    return state.terrain[i0] * (1 - t) + state.terrain[i1] * t;
  }

  _drawHumanoids(ctx, state) {
    for (const h of state.humanoids) {
      if (!h.alive) continue;
      const sx = this._toScreenX(h.x, state.camX, 30);
      if (sx === null) continue;

      const hasTerrain = !state.planetDestroyed && state.terrain.length > 0;
      const groundY = hasTerrain ? this._sampleTerrainY(state, h.x) : VIEW_H - 18;

      // Shimmering emerald magnetic rescue tether beam while carried by the player ship
      if (h.state === 'carried' && state.ship.alive) {
        const shipSx = this._toScreenX(state.ship.x, state.camX, 80);
        if (shipSx !== null) {
          ctx.save();
          const pulse = 0.65 + 0.35 * Math.sin(state.time * 28);
          ctx.strokeStyle = `rgba(102, 255, 158, ${0.42 * pulse})`;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(shipSx, state.ship.y + 6);
          ctx.lineTo(sx, h.y - 6);
          ctx.stroke();
          ctx.strokeStyle = `rgba(220, 255, 235, ${0.85 * pulse})`;
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 3]);
          ctx.lineDashOffset = -state.time * 42;
          ctx.beginPath();
          ctx.moveTo(shipSx, state.ship.y + 6);
          ctx.lineTo(sx, h.y - 6);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Faint dotted emerald drop-line to ground when falling from lethal height
      const lethalFall = h.state === 'falling' && hasTerrain && (groundY - h.fallStartY >= 155);
      if (lethalFall && groundY > h.y + 10) {
        ctx.save();
        ctx.strokeStyle = 'rgba(102, 255, 158, 0.36)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(sx, h.y + 12);
        ctx.lineTo(sx, groundY);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(sx, h.y);

      const waving = h.state === 'abducted' || h.state === 'falling';
      const waveY = waving ? Math.sin(state.time * 22) * 3 : 0;

      // Glowing beacon ring if falling so player spots rescue catches instantly!
      if (h.state === 'falling') {
        ctx.strokeStyle = '#66ff9e';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, 12 + Math.sin(state.time * 16) * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Pulsing CATCH! micro-tag above lethal falling Humanoid
      if (lethalFall && Math.sin(state.time * 16) > -0.35) {
        ctx.font = '900 9px ui-monospace, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText('CATCH!', 1, -20);
        ctx.fillStyle = '#66ff9e';
        ctx.fillText('CATCH!', 0, -21);
      }

      // Pulsing LAND ▼ micro-cue beneath carried Humanoid when close to terrain
      if (h.state === 'carried' && hasTerrain && groundY - h.y < 75 && groundY > h.y) {
        const landAlpha = 0.65 + 0.35 * Math.sin(state.time * 14);
        ctx.save();
        ctx.globalAlpha = landAlpha;
        ctx.font = '900 9px ui-monospace, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText('LAND ▼', 1, 20);
        ctx.fillStyle = '#ffe229';
        ctx.fillText('LAND ▼', 0, 19);
        ctx.restore();
      }

      // Legs
      ctx.fillStyle = '#38c8ff';
      const stride = h.state === 'walking' ? Math.sin(state.time * 9 + h.id) * 2 : 0;
      ctx.fillRect(-3.5, 3, 2.6, 5 + stride * 0.4);
      ctx.fillRect(0.9, 3, 2.6, 5 - stride * 0.4);

      // Backpack unit
      ctx.fillStyle = '#c8d6ea';
      ctx.fillRect(-5.2, -2.5, 2.2, 4.8);

      // Suit torso
      ctx.fillStyle = '#ff4eb8';
      ctx.fillRect(-3.8, -3, 7.6, 6.5);
      ctx.fillStyle = '#ff98d6';
      ctx.fillRect(-3.2, -2.5, 3.2, 2.2);

      // Arms (raised waving when abducted/falling!)
      ctx.fillStyle = '#ffe875';
      if (waving) {
        ctx.fillRect(-6.5, -7 + waveY * 0.5, 2.5, 6);
        ctx.fillRect(4, -7 - waveY * 0.5, 2.5, 6);
      } else {
        ctx.fillRect(-5.6, -2, 2, 5);
        ctx.fillRect(3.8, -2, 2, 5);
      }

      // Helmeted head with reflective cyan visor
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -5.8, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3ee8ff';
      ctx.fillRect(-1.8, -6.8, 4.0, 1.9);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1.4, -6.6, 1.5, 0.8);

      ctx.restore();
    }
  }

  _drawMinesAndShots(ctx, state) {
    // Twinkling X-shaped Bomber Space Mines
    for (const m of state.mines) {
      const sx = this._toScreenX(m.x, state.camX, 20);
      if (sx === null) continue;
      const pulse = 0.7 + 0.3 * Math.sin(state.time * 18 + m.x);
      ctx.save();
      ctx.translate(sx, m.y);
      ctx.rotate(state.time * 4.5);
      ctx.strokeStyle = pulse > 0.82 ? '#ffffff' : '#3ee8ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, -6); ctx.lineTo(6, 6);
      ctx.moveTo(6, -6); ctx.lineTo(-6, 6);
      ctx.stroke();
      ctx.fillStyle = '#ff44ec';
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    }

    // Enemy Plasma Orbs
    for (const b of state.enemyShots) {
      const sx = this._toScreenX(b.x, state.camX, 20);
      if (sx === null) continue;
      ctx.fillStyle = 'rgba(255, 68, 92, 0.45)';
      ctx.beginPath();
      ctx.arc(sx, b.y, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff5268';
      ctx.beginPath();
      ctx.arc(sx, b.y, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, b.y, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawPlayerLasers(ctx, state) {
    // Iconic Blazing Williams Horizontal Multi-Color Plasma Beam Streaks!
    const segCols = ['#ffffff', '#3ee8ff', '#ffe229', '#ff44ec', '#48ff94'];
    for (const l of state.lasers) {
      const sx = this._toScreenX(l.x, state.camX, l.len + 20);
      if (sx === null) continue;
      const tailX = sx - l.dir * l.len;

      // Luminous outer beam glow
      ctx.strokeStyle = `hsla(${(l.hue + 190) % 360}, 100%, 62%, 0.42)`;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(tailX, l.y);
      ctx.lineTo(sx, l.y);
      ctx.stroke();

      // Multi-segmented iridescent arcade plasma beam!
      const segs = 5;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const x0 = sx - l.dir * l.len * t0;
        const x1 = sx - l.dir * l.len * t1;
        ctx.strokeStyle = segCols[(i + Math.floor(state.time * 40)) % segCols.length];
        ctx.lineWidth = i === 0 ? 3.2 : 2.4 - t0 * 1.1;
        ctx.beginPath();
        ctx.moveTo(x0, l.y);
        ctx.lineTo(x1, l.y);
        ctx.stroke();
      }

      // Hot white spearhead tip
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, l.y, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Low-altitude plasma glow wash cast onto the mountain ridge directly underneath the beam tip
      if (!state.planetDestroyed && state.terrain.length > 0) {
        const groundY = this._sampleTerrainY(state, l.x);
        const dist = groundY - l.y;
        if (dist > 0 && dist < 90) {
          const strength = (1 - dist / 90) * 0.42;
          const glowR = 26 + (1 - dist / 90) * 18;
          const rg = ctx.createRadialGradient(sx, groundY, 2, sx, groundY, glowR);
          rg.addColorStop(0, `hsla(${(l.hue + 190) % 360}, 100%, 72%, ${strength})`);
          rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(sx, groundY, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  _drawEnemies(ctx, state) {
    for (const e of state.enemies) {
      const sx = this._toScreenX(e.x, state.camX, 50);
      if (sx === null) continue;

      ctx.save();
      ctx.translate(sx, e.y);

      // Iconic Williams Shimmering Materialization Beam Warp-In!
      if (e.warpTimer > 0) {
        const spread = e.warpTimer * 95;
        const cols = ['#3ee8ff', '#ffe229', '#48ff94', '#ff44ec'];
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + state.time * 6;
          ctx.fillStyle = cols[k % cols.length];
          ctx.fillRect(Math.cos(a) * spread - 2, Math.sin(a) * spread - 2, 4.5, 4.5);
        }
        ctx.restore();
        continue;
      }

      if (e.kind === 'lander') {
        // Multi-ring animated tractor beam cone when abducting a Humanoid!
        if (e.carryingHumanId) {
          const beam = ctx.createLinearGradient(0, 7, 0, 29);
          beam.addColorStop(0, 'rgba(72, 255, 148, 0.62)');
          beam.addColorStop(1, 'rgba(72, 255, 148, 0.06)');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(-6, 7);
          ctx.lineTo(-15, 29);
          ctx.lineTo(15, 29);
          ctx.lineTo(6, 7);
          ctx.closePath();
          ctx.fill();

          // Rising energy tractor rings
          ctx.strokeStyle = 'rgba(180, 255, 215, 0.72)';
          ctx.lineWidth = 1.2;
          for (let r = 0; r < 3; r++) {
            const p = ((state.time * 2.8 + r / 3) % 1);
            const ry = 28 - p * 20;
            const rw = 13 - p * 6.5;
            ctx.beginPath();
            ctx.moveTo(-rw, ry);
            ctx.lineTo(rw, ry);
            ctx.stroke();
          }
        }

        // Ribbed Metallic Emerald-Chrome Lander Hull + Grasping Pincer Claws
        const lg = ctx.createLinearGradient(0, -14, 0, 9);
        lg.addColorStop(0, '#e6fff0');
        lg.addColorStop(0.38, '#38e87c');
        lg.addColorStop(0.75, '#158245');
        lg.addColorStop(1, '#093820');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(14, -3);
        ctx.lineTo(10, 7);
        ctx.lineTo(-10, 7);
        ctx.lineTo(-14, -3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#d4ffea';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Ribbed armor seam lines
        ctx.strokeStyle = 'rgba(6, 36, 20, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-6, -9); ctx.lineTo(-4, 6);
        ctx.moveTo(6, -9); ctx.lineTo(4, 6);
        ctx.stroke();

        // Pulsing amber visor core
        const glow = 0.75 + 0.25 * Math.sin(state.time * 10 + e.phase);
        ctx.fillStyle = `rgba(255, 226, 41, ${glow})`;
        ctx.fillRect(-5.5, -5, 11, 4.2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-3.5, -4.2, 4, 1.5);

        // Articulated pincer claws
        const sway = Math.sin(state.time * 9 + e.phase) * 1.4;
        ctx.strokeStyle = '#88ffba';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-8, 7); ctx.lineTo(-12 - sway, 13.5);
        ctx.moveTo(0, 7); ctx.lineTo(0, 12.5);
        ctx.moveTo(8, 7); ctx.lineTo(12 + sway, 13.5);
        ctx.stroke();
      } else if (e.kind === 'mutant') {
        // Electric-Magenta Crackling Mutant with Animated Cyan Lightning Arcs!
        const flash = Math.floor(state.time * 24) % 2 === 0;
        const mg = ctx.createLinearGradient(0, -14, 0, 11);
        mg.addColorStop(0, flash ? '#ffffff' : '#ff9cff');
        mg.addColorStop(0.5, '#e622d8');
        mg.addColorStop(1, '#3d065c');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(15, -4);
        ctx.lineTo(9, 8.5);
        ctx.lineTo(-9, 8.5);
        ctx.lineTo(-15, -4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = flash ? '#3ee8ff' : '#ffe229';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Jagged crackling lightning arcs across wings
        ctx.strokeStyle = '#62f2ff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-14, -4);
        ctx.lineTo(-19, -7 + Math.sin(state.time * 40 + e.phase) * 4);
        ctx.moveTo(14, -4);
        ctx.lineTo(19, -7 + Math.cos(state.time * 40 + e.phase) * 4);
        ctx.stroke();

        // Angry twin neon optics
        ctx.fillStyle = '#3ee8ff';
        ctx.fillRect(-6, -5.5, 4.2, 4.2);
        ctx.fillRect(1.8, -5.5, 4.2, 4.2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-5, -4.5, 1.5, 1.5);
        ctx.fillRect(2.8, -4.5, 1.5, 1.5);
      } else if (e.kind === 'bomber') {
        // Counter-Rotating Nested Metallic-Blue & Gold Diamond Gyroscope Frame!
        ctx.save();
        ctx.rotate(state.time * 2.2 + e.phase);
        const bg = ctx.createLinearGradient(-11, -11, 11, 11);
        bg.addColorStop(0, '#3e84ff');
        bg.addColorStop(0.5, '#13285a');
        bg.addColorStop(1, '#09122e');
        ctx.fillStyle = bg;
        ctx.fillRect(-10.5, -10.5, 21, 21);
        ctx.strokeStyle = '#52f0ff';
        ctx.lineWidth = 2.0;
        ctx.strokeRect(-10.5, -10.5, 21, 21);
        ctx.restore();

        ctx.save();
        ctx.rotate(-state.time * 3.1 + e.phase + Math.PI / 4);
        ctx.strokeStyle = '#ffe229';
        ctx.lineWidth = 1.7;
        ctx.strokeRect(-7, -7, 14, 14);
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 3.0 + Math.sin(state.time * 14) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'pod') {
        // Faceted Glowing Crystalline 8-Point Star Pod with Rotating Inner Prism Ring!
        const halo = ctx.createRadialGradient(0, 0, 3, 0, 0, 22);
        halo.addColorStop(0, 'rgba(255, 226, 41, 0.42)');
        halo.addColorStop(1, 'rgba(255, 68, 236, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.rotate(state.time * 3.0 + e.phase);
        const pg = ctx.createRadialGradient(-2, -2, 1, 0, 0, 15);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.4, '#ff44ec');
        pg.addColorStop(1, '#7a129c');
        ctx.fillStyle = pg;
        ctx.strokeStyle = '#ffe229';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let k = 0; k < 16; k++) {
          const r = k % 2 === 0 ? 15 : 5.5;
          const a = (k / 16) * Math.PI * 2;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = '#3ee8ff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 3.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'swarmer') {
        // Armored Crimson-Gold Plasma Wasp!
        const ang = Math.atan2(e.vy, e.vx);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(255, 130, 38, 0.5)';
        ctx.fillRect(-13, -1.5, 8, 3);

        const sg = ctx.createLinearGradient(-7, -7, 10, 7);
        sg.addColorStop(0, '#ff8e38');
        sg.addColorStop(0.5, '#ff2640');
        sg.addColorStop(1, '#6b0a1a');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-7, -7.2);
        ctx.lineTo(-3.5, 0);
        ctx.lineTo(-7, 7.2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffe229';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(2.5, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'baiter') {
        // Sleek Iridescent Chrome Saucer with Tinted Dome & Chasing Strobe Lights!
        const bg = ctx.createLinearGradient(-19, -4, 19, 6);
        bg.addColorStop(0, '#3ee8ff');
        bg.addColorStop(0.5, '#ffffff');
        bg.addColorStop(1, '#ffe229');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.ellipse(0, 1, 19, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0e1628';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Tinted dome
        ctx.fillStyle = 'rgba(62, 232, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(0, -1, 7.5, Math.PI, Math.PI * 2);
        ctx.fill();

        // Chasing perimeter strobes
        for (let i = -2; i <= 2; i++) {
          const lit = ((Math.floor(state.time * 16) + i + 5) % 5) === 0;
          ctx.fillStyle = lit ? '#ff3b4e' : 'rgba(255,255,255,0.45)';
          ctx.fillRect(i * 6.5 - 1.5, 0, 3, 2.5);
        }
      }

      ctx.restore();
    }
  }

  _drawDefenderShip(ctx, state) {
    const sh = state.ship;
    const sx = this._toScreenX(sh.x, state.camX, 70);
    if (sx === null) return;

    const speedNorm = Math.min(1, Math.abs(sh.vx) / SHIP.MAX_SPEED_X);
    const rollScale = 1 - Math.sin((sh.turnAnim || 0) * Math.PI) * 0.48;

    ctx.save();
    ctx.translate(sx, sh.y);

    if (sh.invulnTimer > 0 && Math.floor(state.time * 20) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    ctx.scale(sh.facing, rollScale);
    // Dynamic pitch when climbing/diving!
    ctx.rotate((sh.vy / 325) * 0.14);

    // 1. Dual-Layer Mach Afterburner Plasma Plume + Mach Shock Rings!
    if (sh.thrusting || speedNorm > 0.08) {
      const baseLen = sh.thrusting ? 24 + speedNorm * 32 : 8 + speedNorm * 14;
      const flameLen = baseLen + Math.sin(state.time * 62) * (sh.thrusting ? 10 : 3);
      const fg = ctx.createLinearGradient(-17, 0.5, -17 - flameLen, 0.5);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.28, '#ffe229');
      fg.addColorStop(0.68, '#ff485c');
      fg.addColorStop(1, 'rgba(255, 60, 120, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-16, -5.2);
      ctx.lineTo(-16 - flameLen, 0.5);
      ctx.lineTo(-16, 6.0);
      ctx.closePath();
      ctx.fill();

      // Hot cyan-white inner core flame
      const coreLen = flameLen * 0.58;
      ctx.fillStyle = 'rgba(180, 252, 255, 0.92)';
      ctx.beginPath();
      ctx.moveTo(-16, -2.6);
      ctx.lineTo(-16 - coreLen, 0.5);
      ctx.lineTo(-16, 3.4);
      ctx.closePath();
      ctx.fill();

      // Mach diamond shock rings while accelerating at high speed
      if (sh.thrusting && speedNorm > 0.35) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.1;
        for (let r = 1; r <= 2; r++) {
          const rx = -18 - r * (flameLen * 0.28);
          ctx.beginPath();
          ctx.moveTo(rx, -3.5 + r * 0.7);
          ctx.lineTo(rx, 4.5 - r * 0.7);
          ctx.stroke();
        }
      }
    }

    // 2. Forward-Firing Cyan-White Retro-Brake Jets when decelerating via opposite directional!
    if (sh.braking) {
      const bLen = 22 + Math.sin(state.time * 58) * 7;
      for (const wy of [-6.5, 7.2]) {
        const bg = ctx.createLinearGradient(8, wy, 8 + bLen, wy);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.45, '#52f0ff');
        bg.addColorStop(1, 'rgba(62, 232, 255, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(8, wy - 2.8);
        ctx.lineTo(8 + bLen, wy);
        ctx.lineTo(8, wy + 2.8);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3. Brushed Titanium-Chrome Williams Defender Starfighter!
    const hull = ctx.createLinearGradient(0, -11, 0, 10);
    hull.addColorStop(0, '#ffffff');
    hull.addColorStop(0.32, '#dceaff');
    hull.addColorStop(0.52, '#627c9e');
    hull.addColorStop(0.76, '#c4dbf5');
    hull.addColorStop(1, '#31425e');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(27, 1.2);      // Razor needle laser nose!
    ctx.lineTo(10, -2.8);
    ctx.lineTo(2, -10.0);     // Swept upper dorsal fin
    ctx.lineTo(-14, -10.0);
    ctx.lineTo(-10, -4.2);
    ctx.lineTo(-19, -4.8);    // Rear engine cowling
    ctx.lineTo(-19, 5.8);
    ctx.lineTo(-8, 5.8);
    ctx.lineTo(-13, 10.0);    // Ventral stabilizer
    ctx.lineTo(4, 6.2);
    ctx.lineTo(27, 2.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0c1424';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Dark rear engine cowling nozzle & armor panel seam lines
    ctx.fillStyle = '#253147';
    ctx.fillRect(-19, -4.0, 4.5, 9.0);
    ctx.strokeStyle = 'rgba(18, 28, 48, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(9, -2.2); ctx.lineTo(4, 5.8);
    ctx.moveTo(-4, -3.5); ctx.lineTo(-6, 5.5);
    ctx.stroke();

    // Electric-Cyan Beveled Cockpit Canopy with White Specular Glint
    const cg = ctx.createLinearGradient(0, -8, 0, -1);
    cg.addColorStop(0, '#dcffff');
    cg.addColorStop(0.55, '#1ac0ff');
    cg.addColorStop(1, '#0c5280');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(11.5, -1.6);
    ctx.lineTo(1, -7.2);
    ctx.lineTo(-5.5, -7.2);
    ctx.lineTo(-3, -1.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(-2, -6.2, 4.2, 1.4);

    // Crimson Wing Accent Stripe & Nose Laser Emitter Glow
    ctx.fillStyle = '#ff3b4e';
    ctx.fillRect(-14, -1.0, 14, 2.8);
    ctx.fillStyle = '#3ee8ff';
    ctx.beginPath();
    ctx.arc(26, 2.0, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Bright Radial Nose Muzzle Flash Flare when Firing!
    if (sh.muzzleFlash > 0) {
      const mRad = 9 + (sh.muzzleFlash / 0.075) * 9;
      const mg = ctx.createRadialGradient(27, 2.0, 1, 27, 2.0, mRad);
      mg.addColorStop(0, '#ffffff');
      mg.addColorStop(0.4, '#ffe229');
      mg.addColorStop(1, 'rgba(62, 232, 255, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(27, 2.0, mRad, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawEffects(ctx, state) {
    // Expanding Plasma Shockwaves
    for (const sw of state.shockwaves) {
      const sx = this._toScreenX(sw.x, state.camX, sw.maxR + 20);
      if (sx === null) continue;
      const a = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = a * 0.85;
      ctx.lineWidth = 3 * a + 1;
      ctx.beginPath();
      ctx.arc(sx, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Pixel-Shard Explosions & Thruster Sparks
    for (const pt of state.particles) {
      const sx = this._toScreenX(pt.x, state.camX, 20);
      if (sx === null) continue;
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      const sz = pt.size * (0.4 + 0.6 * a);
      ctx.fillRect(sx - sz * 0.5, pt.y - sz * 0.5, sz, sz);
    }
    ctx.globalAlpha = 1;

    // Crisp Floating Arcade Score & Rescue Callouts
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of state.popups) {
      const sx = this._toScreenX(pop.x, state.camX, 60);
      if (sx === null) continue;
      const a = Math.min(1, (pop.life / pop.maxLife) * 1.5);
      ctx.globalAlpha = a;
      ctx.font = pop.big
        ? '900 13px ui-monospace, Consolas, monospace'
        : '900 11px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#000000';
      ctx.fillText(pop.text, sx + 1.5, pop.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, sx, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  _drawAbductionEdgeAlerts(ctx, state) {
    const half = this.viewW * 0.5;
    const camCenter = wrapX(state.camX + half);
    if (Math.sin(state.time * 14) <= 0) return;

    // Show at most one crisp alert badge per side (pointing to the nearest urgent off-screen abduction!)
    let bestLeft = null;
    let bestRight = null;
    for (const e of state.enemies) {
      if (e.kind !== 'lander' || !e.carryingHumanId) continue;
      const dx = deltaX(camCenter, e.x);
      if (Math.abs(dx) <= half - 20) continue;
      if (dx < 0 && (!bestLeft || Math.abs(dx) < Math.abs(bestLeft.dx))) {
        bestLeft = { dx, y: e.y };
      } else if (dx > 0 && (!bestRight || Math.abs(dx) < Math.abs(bestRight.dx))) {
        bestRight = { dx, y: e.y };
      }
    }

    for (const [isRight, item] of [[false, bestLeft], [true, bestRight]]) {
      if (!item) continue;
      const ax = isRight ? this.viewW - 14 : 14;
      const ay = Math.max(PLAY_TOP + 22, Math.min(VIEW_H - 42, item.y));

      ctx.save();
      ctx.fillStyle = 'rgba(20, 4, 10, 0.86)';
      ctx.strokeStyle = '#ff3b4e';
      ctx.lineWidth = 1.6;
      const bw = 74;
      const bx = isRight ? ax - bw : ax;
      ctx.fillRect(bx, ay - 10, bw, 20);
      ctx.strokeRect(bx, ay - 10, bw, 20);

      ctx.fillStyle = '#ffe229';
      ctx.font = '900 9px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isRight ? 'ABDUCT ▶' : '◀ ABDUCT', bx + bw * 0.5, ay + 0.5);
      ctx.restore();
    }
  }

  _drawTopScannerBar(ctx, state, world) {
    // Dark tactical header strip behind top HUD + centered overhead wrap-around Scanner!
    ctx.fillStyle = 'rgba(4, 7, 18, 0.92)';
    ctx.fillRect(0, 0, this.viewW, PLAY_TOP - 1);

    // Glowing bottom horizon divider line separating Scanner from Playfield
    const divGrad = ctx.createLinearGradient(0, 0, this.viewW, 0);
    divGrad.addColorStop(0, 'rgba(62, 232, 255, 0.15)');
    divGrad.addColorStop(0.25, '#3ee8ff');
    divGrad.addColorStop(0.5, '#ffffff');
    divGrad.addColorStop(0.75, '#3ee8ff');
    divGrad.addColorStop(1, 'rgba(62, 232, 255, 0.15)');
    ctx.fillStyle = divGrad;
    ctx.fillRect(0, PLAY_TOP - 2, this.viewW, 2);

    // Beveled Dark Chrome Overhead Wrap-Around Radar Scanner (strictly below top HUD, y = 48..82)!
    const sw = Math.min(452, Math.floor(this.viewW * 0.58));
    const sh = 34;
    const sx = Math.floor((this.viewW - sw) * 0.5);
    const sy = 48;

    // Outer recessed bezel
    ctx.fillStyle = 'rgba(18, 28, 48, 0.92)';
    ctx.fillRect(sx - 2, sy - 2, sw + 4, sh + 4);
    ctx.fillStyle = 'rgba(2, 6, 16, 0.96)';
    ctx.fillRect(sx, sy, sw, sh);

    // Subtle vertical sector grid ticks
    ctx.strokeStyle = 'rgba(62, 232, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const tx = sx + (sw * i) / 8;
      ctx.beginPath();
      ctx.moveTo(tx, sy);
      ctx.lineTo(tx, sy + sh);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(62, 232, 255, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(sx, sy, sw, sh);

    // Bright chrome corner brackets
    ctx.fillStyle = '#dff7ff';
    for (const [cx, cy] of [[sx - 2, sy - 2], [sx + sw - 4, sy - 2], [sx - 2, sy + sh], [sx + sw - 4, sy + sh]]) {
      ctx.fillRect(cx, cy, 6, 2);
    }

    // Center the Scanner around the player's ship X (just like real 1981 Williams Defender!)
    const centerWorldX = state.ship.x;
    const mapX = (wx) => {
      const rel = deltaX(centerWorldX, wx) / WORLD_W; // -0.5 .. +0.5
      return sx + (0.5 + rel) * sw;
    };
    const mapY = (wy) => {
      const norm = Math.max(0, Math.min(1, (wy - PLAY_TOP) / (VIEW_H - PLAY_TOP)));
      return sy + 3 + norm * (sh - 8);
    };

    // Miniature Glowing Terrain Ridge inside Scanner
    if (!state.planetDestroyed && state.terrain.length) {
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const frac = i / 48;
        const wx = wrapX(centerWorldX + (frac - 0.5) * WORLD_W);
        const segIdx = Math.floor(wx / TERRAIN_STEP) % TERRAIN_SEGMENTS;
        const px = sx + frac * sw;
        const py = mapY(state.terrain[segIdx]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = world.ridgeStroke;
      ctx.globalAlpha = 0.68;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Translucent Cyan-Tinted Active Viewport Window Brackets inside Scanner
    const viewCenterX = wrapX(state.camX + this.viewW * 0.5);
    const vLeft = mapX(wrapX(viewCenterX - this.viewW * 0.5));
    const vW = (this.viewW / WORLD_W) * sw;
    ctx.fillStyle = 'rgba(62, 232, 255, 0.08)';
    ctx.fillRect(vLeft, sy + 1, vW, sh - 4);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(vLeft, sy + 1, vW, sh - 4);

    // Humanoid Blips on Scanner
    for (const h of state.humanoids) {
      if (!h.alive) continue;
      ctx.fillStyle = h.state === 'abducted' ? '#ff3b4e' : '#ffe229';
      ctx.fillRect(mapX(h.x) - 1, mapY(h.y) - 1.5, 2, 3);
    }

    // Color-Coded Enemy Blips + Flashing Red Ring on Active Abductions!
    for (const e of state.enemies) {
      const ex = mapX(e.x);
      const ey = mapY(e.y);
      ctx.fillStyle =
        e.kind === 'lander' ? '#48ff94'
        : e.kind === 'mutant' ? '#ff44ec'
        : e.kind === 'bomber' ? '#3ee8ff'
        : e.kind === 'pod' ? '#ffe229'
        : e.kind === 'baiter' ? '#ffffff'
        : '#ff5252';
      ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);

      if (e.kind === 'lander' && e.carryingHumanId && Math.sin(state.time * 18) > 0) {
        ctx.strokeStyle = '#ff3b4e';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Bright White Defender Ship Blip dead-center!
    if (state.ship.alive) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx + sw * 0.5 - 2.5, mapY(state.ship.y) - 1.5, 5, 3);
    }

    // Sleek 2px Live Speed / Retro-Brake Telemetry Bar along bottom inner edge of Scanner!
    const velRatio = Math.max(-1, Math.min(1, state.ship.vx / SHIP.MAX_SPEED_X));
    if (Math.abs(velRatio) > 0.02) {
      const barW = Math.abs(velRatio) * (sw * 0.48);
      const bx = velRatio >= 0 ? sx + sw * 0.5 : sx + sw * 0.5 - barW;
      ctx.fillStyle = state.ship.braking
        ? (Math.sin(state.time * 40) > 0 ? '#ffffff' : '#52f0ff')
        : (Math.abs(velRatio) > 0.65 ? '#ff9a2e' : '#ffe229');
      ctx.fillRect(bx, sy + sh - 2.5, barW, 2);
    }
  }

  _drawBanner(ctx, state, world) {
    const cx = this.viewW * 0.5;
    const cy = VIEW_H * 0.48;
    const isWaveClear = state.phase === 'wave_clear';
    const boxH = isWaveClear ? 98 : 74;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 8, 22, 0.86)';
    ctx.fillRect(cx - 210, cy - boxH * 0.5, 420, boxH);
    ctx.strokeStyle = world.ridgeStroke;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 210, cy - boxH * 0.5, 420, boxH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#000000';
    ctx.fillText(state.bannerText, cx + 2, cy - (isWaveClear ? 22 : 10) + 2);
    ctx.fillStyle = '#ffe229';
    ctx.fillText(state.bannerText, cx, cy - (isWaveClear ? 22 : 10));

    if (state.bannerSub) {
      ctx.font = '800 12px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#3ee8ff';
      ctx.fillText(state.bannerSub, cx, cy + (isWaveClear ? 4 : 16));
    }

    // Classic Williams Surviving Humanoids Icon Row on Wave Clear!
    if (isWaveClear && state.waveSurvivingHumans > 0) {
      const count = state.waveSurvivingHumans;
      const startX = cx - (count - 1) * 11;
      for (let i = 0; i < count; i++) {
        const hx = startX + i * 22;
        const hy = cy + 28;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy - 5, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff4eb8';
        ctx.fillRect(hx - 3, hy - 2, 6, 5);
        ctx.fillStyle = '#38c8ff';
        ctx.fillRect(hx - 2.5, hy + 3, 2, 4);
        ctx.fillRect(hx + 0.5, hy + 3, 2, 4);
      }
    }

    ctx.restore();
  }
}
