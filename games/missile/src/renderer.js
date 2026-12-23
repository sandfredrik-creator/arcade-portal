// MISSILE COMMAND — Tactical Cyber-Dusk 2.5D Canvas Renderer
// Holographic sweeping radar, sculpted neon cities, armored hillside silos with live missile racks,
// volumetric plasma shockwaves, glowing contrails, dynamic sky illumination, and smooth DPI scaling.

import {
  WORLD_W,
  WORLD_H,
  GROUND_Y,
  BIOMES,
  CITY_TOWERS,
  getWaveMultiplier,
} from './constants.js';

export class MissileRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = WORLD_W;
    this.height = WORLD_H;
    this.dpr = 1;
    this.scale = 1;
    this.offsetX = 0;
    this.offsetY = 0;
    this.crtEnabled = false;

    this.stars = this._createStars(140);
    this.ridgeFar = this._createRidge(18, GROUND_Y - 82, 48, 17);
    this.ridgeNear = this._createRidge(22, GROUND_Y - 40, 26, 43);
  }

  _createStars(count) {
    const out = [];
    let seed = 918273;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      out.push({
        x: rand() * WORLD_W,
        y: rand() * (GROUND_Y - 90),
        r: 0.7 + rand() * 1.6,
        tw: 1.5 + rand() * 3.5,
        phase: rand() * Math.PI * 2,
      });
    }
    return out;
  }

  _createRidge(segments, baseY, amp, seedOffset) {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = t * WORLD_W;
      // Flatten gently around the 3 silo bases and city skyline corridor
      const n = Math.sin(i * 1.7 + seedOffset) * 0.6 + Math.cos(i * 2.9 + seedOffset * 0.5) * 0.4;
      const dipCenter = Math.abs(t - 0.5) < 0.08 ? 0.35 : 1.0;
      const y = baseY + n * amp * dipCenter;
      pts.push({ x, y });
    }
    return pts;
  }

  resize(cssWidth, cssHeight) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.width = cssWidth;
    this.height = cssHeight;
    this.canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(cssHeight * dpr));

    // Fit full 1200x760 tactical arena cleanly with slight side/vertical margin
    const sx = cssWidth / WORLD_W;
    const sy = cssHeight / WORLD_H;
    this.scale = Math.min(sx, sy);
    this.offsetX = (cssWidth - WORLD_W * this.scale) * 0.5;
    this.offsetY = (cssHeight - WORLD_H * this.scale) * 0.5;
  }

  screenToWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    return {
      x: (lx - this.offsetX) / this.scale,
      y: (ly - this.offsetY) / this.scale,
    };
  }

  render(state) {
    const ctx = this.ctx;
    const biome = BIOMES[state.biomeIndex % BIOMES.length];

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Outer matte behind letterboxed tactical viewport
    ctx.fillStyle = '#02050c';
    ctx.fillRect(0, 0, this.width, this.height);

    // World transform + micro screen shake
    let sx = 0;
    let sy = 0;
    if (state.shakeTime > 0) {
      const mag = state.shakeIntensity * (state.shakeTime / Math.max(0.01, state.shakeMax));
      sx = (Math.random() - 0.5) * 2 * mag;
      sy = (Math.random() - 0.5) * 2 * mag;
    }

    ctx.save();
    ctx.translate(this.offsetX + sx * this.scale, this.offsetY + sy * this.scale);
    ctx.scale(this.scale, this.scale);

    // Clip cleanly to tactical frame
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_W, WORLD_H);
    ctx.clip();

    // 1. Cyber-Dusk Sky Gradient + Starfield + Dynamic Blast Flash
    this._drawSky(ctx, biome, state);

    // 2. Subtle Holographic NORAD Radar Grid, Range Arcs & Rotating Sweep Beam
    this._drawRadarOverlay(ctx, biome, state);

    // 3. Layered Mountain Horizon Ridges
    this._drawRidges(ctx, biome);

    // 4. Tactical Ground Deck
    this._drawGround(ctx, biome);

    // 5. 6 Sculpted 2.5D Neon-Lit Cities (or smoking ruins)
    this._drawCities(ctx, biome, state);

    // 6. 3 Armored Hillside Silos with Live Stacked Missile Racks
    this._drawSilos(ctx, biome, state);

    // 7. Outgoing ABM Contrails & Target-X Lock Markers
    this._drawPlayerMissiles(ctx, state);

    // 8. Incoming Enemy ICBMs & Reentry Warheads
    this._drawEnemyMissiles(ctx, biome, state);

    // 9. Bombers & Killer Satellites
    this._drawFlyers(ctx, state);

    // 10. Dodging Smart Bombs
    this._drawSmartBombs(ctx, state);

    // 11. Volumetric Layered Plasma Explosions
    this._drawExplosions(ctx, state);

    // 12. Sparks & Debris Particles
    this._drawParticles(ctx, state);

    // 13. Floating Score & Chain Callouts
    this._drawPopups(ctx, state);

    // 14. Tactical Reticle Crosshair (active gameplay)
    if (state.phase === 'playing') {
      this._drawReticle(ctx, state);
    }

    // 15. Phase Banners (WAVE INTRO / BONUS TALLY / THE END)
    if (state.phase === 'wave_intro') {
      this._drawWaveIntroBanner(ctx, state, biome);
    } else if (state.phase === 'wave_tally') {
      this._drawTallyBanner(ctx, state);
    } else if (state.phase === 'ending') {
      this._drawEndingBanner(ctx, state);
    }

    // Subtle crisp frame bezel around tactical screen
    ctx.strokeStyle = `rgba(${biome.radarColor}, 0.25)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, WORLD_W - 2, WORLD_H - 2);

    ctx.restore();

    // Optional standalone CRT scanline pass
    if (this.crtEnabled) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      for (let y = 0; y < this.height; y += 3) {
        ctx.fillRect(0, y, this.width, 1);
      }
    }

    ctx.restore();
  }

  _drawSky(ctx, biome, state) {
    const grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    grad.addColorStop(0, biome.skyTop);
    grad.addColorStop(0.55, biome.skyMid);
    grad.addColorStop(1, biome.skyLow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, GROUND_Y + 4);

    // Horizon atmospheric bloom
    const hGlow = ctx.createRadialGradient(WORLD_W * 0.5, GROUND_Y, 40, WORLD_W * 0.5, GROUND_Y, WORLD_W * 0.65);
    hGlow.addColorStop(0, biome.horizonGlow);
    hGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = hGlow;
    ctx.fillRect(0, 0, WORLD_W, GROUND_Y + 4);

    // Twinkling stars
    for (const s of this.stars) {
      const a = 0.3 + 0.65 * (0.5 + 0.5 * Math.sin(state.time * s.tw + s.phase));
      ctx.fillStyle = `rgba(225, 240, 255, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dynamic explosion illumination flash in sky
    if (state.skyFlash > 0.01) {
      ctx.fillStyle = `rgba(${state.skyFlashColor}, ${(state.skyFlash * 0.32).toFixed(3)})`;
      ctx.fillRect(0, 0, WORLD_W, GROUND_Y);
    }
  }

  _drawRadarOverlay(ctx, biome, state) {
    const cx = WORLD_W * 0.5;
    const cy = GROUND_Y - 10;
    const rc = biome.radarColor;

    ctx.save();
    // Faint vertical coordinate lines
    ctx.strokeStyle = `rgba(${rc}, 0.045)`;
    ctx.lineWidth = 1;
    for (let x = 100; x < WORLD_W; x += 100) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, GROUND_Y);
      ctx.stroke();
    }

    // Concentric tactical range arcs centered on Delta battery
    ctx.strokeStyle = `rgba(${rc}, 0.08)`;
    for (const r of [200, 380, 560]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, 0, false);
      ctx.stroke();
    }

    // Slow sweeping holographic radar beam
    const beamAngle = Math.PI + (state.radarAngle % Math.PI);
    const len = 640;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(beamAngle);
    const beamGrad = ctx.createLinearGradient(0, -14, 0, 14);
    beamGrad.addColorStop(0, `rgba(${rc}, 0)`);
    beamGrad.addColorStop(0.5, `rgba(${rc}, 0.14)`);
    beamGrad.addColorStop(1, `rgba(${rc}, 0)`);
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, len, -0.14, 0.02);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = `rgba(${rc}, 0.22)`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _drawRidges(ctx, biome) {
    // Far silhouette mountain range
    ctx.fillStyle = biome.ridgeFar;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (const p of this.ridgeFar) ctx.lineTo(p.x, p.y);
    ctx.lineTo(WORLD_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Near mountain range with subtle neon edge rim
    ctx.fillStyle = biome.ridgeNear;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (const p of this.ridgeNear) ctx.lineTo(p.x, p.y);
    ctx.lineTo(WORLD_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = biome.ridgeEdge;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    this.ridgeNear.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  _drawGround(ctx, biome) {
    const gGrad = ctx.createLinearGradient(0, GROUND_Y, 0, WORLD_H);
    gGrad.addColorStop(0, biome.groundTop);
    gGrad.addColorStop(1, biome.groundBot);
    ctx.fillStyle = gGrad;
    ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);

    // Crisp glowing tactical horizon strip
    ctx.strokeStyle = biome.ridgeEdge;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(WORLD_W, GROUND_Y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Perspective tactical deck grid lines on ground apron
    ctx.strokeStyle = `rgba(${biome.radarColor}, 0.11)`;
    ctx.lineWidth = 1;
    for (let y = GROUND_Y + 20; y < WORLD_H; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
      ctx.stroke();
    }
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(WORLD_W * 0.5 + i * 75, GROUND_Y);
      ctx.lineTo(WORLD_W * 0.5 + i * 135, WORLD_H);
      ctx.stroke();
    }
  }

  _drawCities(ctx, biome, state) {
    for (let i = 0; i < state.cities.length; i++) {
      const city = state.cities[i];
      const towers = CITY_TOWERS[i % CITY_TOWERS.length];

      if (!city.alive) {
        // Smoking ruined city silhouette
        ctx.fillStyle = '#0c131d';
        ctx.beginPath();
        ctx.moveTo(city.x - 42, GROUND_Y);
        ctx.lineTo(city.x - 32, GROUND_Y - 12);
        ctx.lineTo(city.x - 16, GROUND_Y - 6);
        ctx.lineTo(city.x - 4, GROUND_Y - 16);
        ctx.lineTo(city.x + 12, GROUND_Y - 5);
        ctx.lineTo(city.x + 28, GROUND_Y - 13);
        ctx.lineTo(city.x + 42, GROUND_Y);
        ctx.closePath();
        ctx.fill();

        // Glowing hot ember cracks in rubble
        const pulse = 0.5 + 0.5 * Math.sin(state.time * 6 + i);
        ctx.fillStyle = `rgba(255, 92, 42, ${(0.35 + pulse * 0.35).toFixed(2)})`;
        ctx.fillRect(city.x - 18, GROUND_Y - 4, 8, 2);
        ctx.fillRect(city.x + 6, GROUND_Y - 5, 10, 2);
        continue;
      }

      // Bonus city reconstruction energy beam!
      if (city.rebuildAnim > 0) {
        const a = Math.min(1, city.rebuildAnim);
        const bg = ctx.createLinearGradient(city.x - 36, 0, city.x + 36, 0);
        bg.addColorStop(0, 'rgba(62,232,255,0)');
        bg.addColorStop(0.5, `rgba(62,232,255,${(0.42 * a).toFixed(2)})`);
        bg.addColorStop(1, 'rgba(62,232,255,0)');
        ctx.fillStyle = bg;
        ctx.fillRect(city.x - 42, 0, 84, GROUND_Y);
      }

      // Subtle base city dome energy glow
      const glow = ctx.createRadialGradient(city.x, GROUND_Y - 10, 4, city.x, GROUND_Y - 10, 56);
      glow.addColorStop(0, `rgba(${biome.radarColor}, 0.22)`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(city.x - 60, GROUND_Y - 64, 120, 68);

      // Sculpted 2.5D towers with beveled lit side & glowing windows
      for (const [ox, h, w] of towers) {
        const bx = city.x + ox;
        const by = GROUND_Y - h;

        const bodyGrad = ctx.createLinearGradient(bx, by, bx + w, by);
        bodyGrad.addColorStop(0, '#0f2035');
        bodyGrad.addColorStop(0.65, '#1a3856');
        bodyGrad.addColorStop(1, '#2b5882');
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(bx, by, w, h);

        // Crisp neon roofline edge
        ctx.fillStyle = biome.cityAccent;
        ctx.fillRect(bx, by, w, 2);

        // Lit window grid
        ctx.fillStyle = biome.windowColor;
        for (let wy = by + 6; wy < GROUND_Y - 6; wy += 6) {
          for (let wx = bx + 2; wx < bx + w - 2; wx += 4) {
            if (((wx * 7 + wy * 13 + i * 5) % 11) > 2) {
              ctx.globalAlpha = 0.78;
              ctx.fillRect(wx, wy, 2, 3);
            }
          }
        }
        ctx.globalAlpha = 1;

        // Antenna spire on tallest tower
        if (h >= 46) {
          ctx.strokeStyle = biome.cityAccent;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(bx + w * 0.5, by);
          ctx.lineTo(bx + w * 0.5, by - 9);
          ctx.stroke();
          const blink = Math.sin(state.time * 4 + i) > 0.2;
          if (blink) {
            ctx.fillStyle = '#ff4757';
            ctx.beginPath();
            ctx.arc(bx + w * 0.5, by - 9, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Armored city foundation pad
      ctx.fillStyle = '#203b58';
      ctx.fillRect(city.x - 42, GROUND_Y - 3, 84, 5);
    }
  }

  _drawSilos(ctx, biome, state) {
    for (const silo of state.silos) {
      const { x, alive, ammo, muzzleFlash, warnFlash, code, keyHint, color } = silo;

      // Armored sloped hillside bunker mound
      const bunkerGrad = ctx.createLinearGradient(x, GROUND_Y - 28, x, GROUND_Y + 6);
      bunkerGrad.addColorStop(0, alive ? '#3b5878' : '#261b22');
      bunkerGrad.addColorStop(1, alive ? '#132234' : '#0f0a0e');
      ctx.fillStyle = bunkerGrad;
      ctx.beginPath();
      ctx.moveTo(x - 56, GROUND_Y + 2);
      ctx.lineTo(x - 36, GROUND_Y - 22);
      ctx.lineTo(x + 36, GROUND_Y - 22);
      ctx.lineTo(x + 56, GROUND_Y + 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = warnFlash > 0 ? '#ff3b4e' : alive ? color : '#523840';
      ctx.lineWidth = warnFlash > 0 ? 2.5 : 1.6;
      ctx.stroke();

      // Launch bay muzzle flash
      if (muzzleFlash > 0) {
        const a = muzzleFlash / 0.16;
        const mg = ctx.createRadialGradient(x, GROUND_Y - 24, 2, x, GROUND_Y - 24, 46);
        mg.addColorStop(0, `rgba(255,255,255,${a.toFixed(2)})`);
        mg.addColorStop(0.4, `rgba(62,232,255,${(a * 0.7).toFixed(2)})`);
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg;
        ctx.fillRect(x - 50, GROUND_Y - 72, 100, 62);
      }

      // Live visual stacked missile rack (classic 4-3-2-1 pyramid inside apron!)
      if (alive && ammo > 0) {
        const rows = [
          { count: 4, y: GROUND_Y + 28, dx: 12 },
          { count: 3, y: GROUND_Y + 18, dx: 12 },
          { count: 2, y: GROUND_Y + 8, dx: 12 },
          { count: 1, y: GROUND_Y - 2, dx: 12 },
        ];
        let drawn = 0;
        for (let r = rows.length - 1; r >= 0; r--) {
          const row = rows[r];
          const startX = x - ((row.count - 1) * row.dx) * 0.5;
          for (let c = 0; c < row.count; c++) {
            if (drawn >= ammo) break;
            const mx = startX + c * row.dx;
            const my = row.y;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(mx, my - 8);
            ctx.lineTo(mx + 3.2, my);
            ctx.lineTo(mx - 3.2, my);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(mx - 1.4, my - 2, 2.8, 3);
            drawn++;
          }
        }
      }

      // Crisp tactical silo label + LOW / OUT status badge
      ctx.font = '800 10px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = !alive ? '#ff4d5d' : ammo === 0 ? '#ff4d5d' : ammo <= 3 ? '#ffe229' : '#c7e4ff';
      const status = !alive ? 'DOWN' : ammo === 0 ? 'OUT' : ammo <= 3 ? `LOW (${ammo})` : `${ammo}`;
      ctx.fillText(`[${keyHint}] ${code} · ${status}`, x, GROUND_Y + 52);
    }
  }

  _drawPlayerMissiles(ctx, state) {
    for (const pm of state.playerMissiles) {
      // Glowing interceptor contrail ribbon
      ctx.save();
      ctx.strokeStyle = pm.color;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(pm.sx, pm.sy);
      ctx.lineTo(pm.x, pm.y);
      ctx.stroke();

      // White-hot engine tip
      ctx.globalAlpha = 1;
      ctx.shadowColor = pm.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pm.x, pm.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Pulsing target-X lock marker
      const pulse = 0.7 + 0.3 * Math.sin(state.time * 22);
      ctx.save();
      ctx.strokeStyle = pm.color;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pm.tx - 6, pm.ty - 6);
      ctx.lineTo(pm.tx + 6, pm.ty + 6);
      ctx.moveTo(pm.tx + 6, pm.ty - 6);
      ctx.lineTo(pm.tx - 6, pm.ty + 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawEnemyMissiles(ctx, biome, state) {
    for (const em of state.enemyMissiles) {
      ctx.save();
      // Glowing reentry contrail
      const grad = ctx.createLinearGradient(em.sx, em.sy, em.x, em.y);
      grad.addColorStop(0, 'rgba(255, 80, 50, 0.16)');
      grad.addColorStop(0.75, biome.icbmTrail);
      grad.addColorStop(1, '#ffffff');
      ctx.strokeStyle = grad;
      ctx.lineWidth = em.willSplit ? 2.6 : 1.9;
      ctx.beginPath();
      ctx.moveTo(em.sx, em.sy);
      ctx.lineTo(em.x, em.y);
      ctx.stroke();

      // Fiery warhead tip
      ctx.shadowColor = em.willSplit ? '#ffe229' : '#ff4d4d';
      ctx.shadowBlur = 12;
      ctx.fillStyle = em.willSplit ? '#ffe229' : biome.icbmCore;
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.willSplit ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawFlyers(ctx, state) {
    for (const f of state.flyers) {
      ctx.save();
      ctx.translate(f.x, f.y);
      if (f.vx < 0) ctx.scale(-1, 1);

      if (f.kind === 'bomber') {
        // Sleek swept-wing cyber bomber
        ctx.shadowColor = '#ff5c38';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#2c3d54';
        ctx.strokeStyle = '#ff6a42';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(24, 0);
        ctx.lineTo(4, -7);
        ctx.lineTo(-14, -14);
        ctx.lineTo(-22, -4);
        ctx.lineTo(-18, 0);
        ctx.lineTo(-22, 4);
        ctx.lineTo(-14, 14);
        ctx.lineTo(4, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Engine glow
        ctx.fillStyle = '#ffe229';
        ctx.beginPath();
        ctx.arc(-20, 0, 3.2 + Math.sin(f.phase * 5) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Golden orbital killer satellite
        ctx.rotate(f.phase * 0.4);
        ctx.shadowColor = '#3ee8ff';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#1b3552';
        ctx.strokeStyle = '#3ee8ff';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-20, -4, 40, 8);
        ctx.strokeRect(-20, -4, 40, 8);
        ctx.fillStyle = '#ffe229';
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff3b4e';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawSmartBombs(ctx, state) {
    for (const sb of state.smartBombs) {
      ctx.save();
      ctx.translate(sb.x, sb.y);
      const pulse = 1 + Math.sin(sb.phase * 3) * 0.18;
      ctx.scale(pulse, pulse);
      ctx.shadowColor = '#ff4dff';
      ctx.shadowBlur = 16;

      // Spinning diamond energy warhead
      ctx.fillStyle = '#ff4dff';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(9, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(4.5, 0);
      ctx.lineTo(0, 5);
      ctx.lineTo(-4.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _drawExplosions(ctx, state) {
    for (const ex of state.explosions) {
      if (ex.radius <= 0.5) continue;
      const total = ex.growDur + ex.holdDur + ex.fadeDur;
      const fadeAlpha = ex.elapsed > ex.growDur + ex.holdDur
        ? Math.max(0, 1 - (ex.elapsed - ex.growDur - ex.holdDur) / ex.fadeDur)
        : 1;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fadeAlpha;

      const grad = ctx.createRadialGradient(ex.x, ex.y, ex.radius * 0.08, ex.x, ex.y, ex.radius);
      grad.addColorStop(0, ex.palette.core);
      grad.addColorStop(0.45, ex.palette.mid);
      grad.addColorStop(0.84, ex.palette.outer);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.radius, 0, Math.PI * 2);
      ctx.fill();

      // Crisp plasma shockwave rim ring
      ctx.strokeStyle = ex.palette.core;
      ctx.globalAlpha = fadeAlpha * 0.62;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.radius * 0.94, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  _drawParticles(ctx, state) {
    for (const p of state.particles) {
      const a = Math.max(0, Math.min(1, p.life / Math.max(0.05, p.maxLife)));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawPopups(ctx, state) {
    ctx.save();
    ctx.textAlign = 'center';
    for (const pop of state.popups) {
      const a = Math.max(0, Math.min(1, pop.life / pop.maxLife));
      ctx.globalAlpha = a;
      ctx.font = pop.big ? '900 18px ui-monospace, Consolas, monospace' : '800 13px ui-monospace, Consolas, monospace';
      ctx.fillStyle = '#000000';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 2);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  _drawReticle(ctx, state) {
    const { x, y } = state.reticle;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#2eff8a';
    ctx.shadowColor = '#2eff8a';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.8;

    // Outer tactical lock ring
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair ticks
    ctx.beginPath();
    ctx.moveTo(-22, 0); ctx.lineTo(-8, 0);
    ctx.moveTo(8, 0); ctx.lineTo(22, 0);
    ctx.moveTo(0, -22); ctx.lineTo(0, -8);
    ctx.moveTo(0, 8); ctx.lineTo(0, 22);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawWaveIntroBanner(ctx, state, biome) {
    const mult = getWaveMultiplier(state.wave);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(2, 8, 18, 0.45)';
    ctx.fillRect(0, WORLD_H * 0.34, WORLD_W, 130);

    ctx.font = '900 44px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#000000';
    ctx.fillText(`WAVE ${String(state.wave).padStart(2, '0')}`, WORLD_W * 0.5 + 2, WORLD_H * 0.42 + 3);
    ctx.fillStyle = '#2eff8a';
    ctx.fillText(`WAVE ${String(state.wave).padStart(2, '0')}`, WORLD_W * 0.5, WORLD_H * 0.42);

    ctx.font = '800 18px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#ffe229';
    ctx.fillText(`${biome.name}  ·  ${mult}× BONUS`, WORLD_W * 0.5, WORLD_H * 0.475);
    ctx.restore();
  }

  _drawTallyBanner(ctx, state) {
    const t = state.tally;
    ctx.save();
    ctx.fillStyle = 'rgba(3, 9, 20, 0.72)';
    ctx.strokeStyle = 'rgba(46, 255, 138, 0.5)';
    ctx.lineWidth = 2;
    ctx.fillRect(WORLD_W * 0.5 - 230, 190, 460, 210);
    ctx.strokeRect(WORLD_W * 0.5 - 230, 190, 460, 210);

    ctx.textAlign = 'center';
    ctx.font = '900 28px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#2eff8a';
    ctx.fillText(`WAVE ${String(state.wave).padStart(2, '0')} CLEAR`, WORLD_W * 0.5, 236);

    ctx.font = '800 18px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#c8f0ff';
    ctx.fillText(`MISSILES   ${String(t.missilesCounted).padStart(2, '0')}   +${t.missilePoints}`, WORLD_W * 0.5, 290);
    ctx.fillStyle = '#ffe229';
    ctx.fillText(`CITIES     ${String(t.citiesCounted).padStart(2, '0')}   +${t.cityPoints}`, WORLD_W * 0.5, 330);
    if (t.rebuiltCity) {
      ctx.fillStyle = '#3ee8ff';
      ctx.fillText('★ BONUS CITY REBUILT ★', WORLD_W * 0.5, 372);
    }
    ctx.restore();
  }

  _drawEndingBanner(ctx, state) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 68px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#000000';
    ctx.fillText('THE END', WORLD_W * 0.5 + 3, WORLD_H * 0.45 + 4);
    ctx.fillStyle = '#ff3b4e';
    ctx.fillText('THE END', WORLD_W * 0.5, WORLD_H * 0.45);
    ctx.restore();
  }
}
