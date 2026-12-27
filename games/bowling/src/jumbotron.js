// BOWLING PRO 3D — Animated Overhead Alley Jumbotron LED Screen
// Renders cartoon alley-screen special effects on Strikes, Turkeys, Spares, Splits & Gutter Balls!

import * as THREE from '../../../shared/vendor/three.module.min.js';

const EVENT_CONFIG = {
  four_bagger: { duration: 4.4, title: 'ON FIRE!! 4X+', sub: 'UNSTOPPABLE!', color: '#ff5e29' },
  turkey: { duration: 4.2, title: 'TURKEY!! XXX', sub: 'THREE IN A ROW!', color: '#ffd43b' },
  double: { duration: 3.6, title: 'DOUBLE!! XX', sub: 'BACK-TO-BACK!', color: '#38bdf8' },
  strike: { duration: 3.5, title: 'STRIKE!!', sub: 'ALL 10 DOWN!', color: '#fbbf24' },
  split_convert: { duration: 3.8, title: 'CLUTCH SPARE!', sub: 'SPLIT PICKED UP!', color: '#34d399' },
  spare: { duration: 3.2, title: 'SPARE!', sub: 'CLEAN FRAME!', color: '#34d399' },
  gutter: { duration: 3.4, title: 'GUTTER BALL!', sub: 'TURTLE SAYS HI...', color: '#fb7185' },
  miss: { duration: 3.0, title: 'WHIFF!! ZERO!', sub: 'BREEZE ONLY!', color: '#fb7185' },
  split_710: { duration: 3.5, title: '7-10 BEDPOSTS!', sub: 'IMPOSSIBLE SPLIT!', color: '#e879f9' },
  split: { duration: 2.8, title: 'TRICKY SPLIT!', sub: 'AIM FOR THE CORNER', color: '#c084fc' },
  weak_hit: { duration: 2.5, title: 'TIMID TAP...', sub: 'PUT SOME MUSCLE IN IT!', color: '#94a3b8' },
  nice_pocket: { duration: 2.5, title: 'GREAT POCKET!', sub: 'FINISH THE SPARE!', color: '#60a5fa' },
};

export class BowlingJumbotron {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    this.time = 0;
    this.event = null; // { type, timer, duration, title, sub, color, pins }
    this.liveStats = {
      playerName: 'PLAYER 1',
      frameNum: 1,
      score: 0,
      lastSpeedKmh: 0,
      lastRpm: 0,
      cosmic: false,
      standingCount: 10,
    };

    this._redraw(0);
  }

  triggerEvent(type, extra = {}) {
    const cfg = EVENT_CONFIG[type];
    if (!cfg) return;
    this.event = {
      type,
      timer: 0,
      duration: cfg.duration,
      title: cfg.title,
      sub: cfg.sub,
      color: cfg.color,
      pins: extra.pins ?? 0,
      speedKmh: extra.speedKmh ?? 0,
    };
  }

  setLiveStats(stats) {
    Object.assign(this.liveStats, stats);
  }

  update(dt) {
    this.time += dt;
    if (this.event) {
      this.event.timer += dt;
      if (this.event.timer >= this.event.duration) {
        this.event = null;
      }
    }
    this._redraw(this.time);
    this.texture.needsUpdate = true;
  }

  _redraw(t) {
    const ctx = this.ctx;
    const W = 1024;
    const H = 512;

    // LED screen dark slate backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (this.liveStats.cosmic) {
      grad.addColorStop(0, '#09031c');
      grad.addColorStop(1, '#18083a');
    } else {
      grad.addColorStop(0, '#071426');
      grad.addColorStop(1, '#0d223d');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle LED pixel scan grid
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < H; y += 8) ctx.fillRect(0, y, W, 1);

    if (this.event) {
      this._drawEventAnimation(ctx, W, H, t, this.event);
    } else {
      this._drawLiveScoreboard(ctx, W, H, t);
    }

    // Crisp outer LED bezel glow frame
    ctx.strokeStyle = this.event ? this.event.color : (this.liveStats.cosmic ? '#d946ef' : '#38bdf8');
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);
  }

  _drawLiveScoreboard(ctx, W, H, t) {
    const s = this.liveStats;
    const accent = s.cosmic ? '#e879f9' : '#38bdf8';

    // Top lane banner
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(24, 24, W - 48, 84);
    ctx.font = '900 38px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'left';
    ctx.fillText('LANE 02  ·  BOWLING PRO 3D', 48, 79);

    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.fillText(`FRAME ${s.frameNum} / 10`, W - 48, 79);

    // Left panel: Animated bowler ball & pin formation indicator
    const ballX = 160 + Math.sin(t * 2.2) * 18;
    const ballY = 278;
    const ballGrad = ctx.createRadialGradient(ballX - 24, ballY - 24, 12, ballX, ballY, 82);
    ballGrad.addColorStop(0, '#93c5fd');
    ballGrad.addColorStop(0.45, '#2563eb');
    ballGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(ballX, ballY, 82, 0, Math.PI * 2);
    ctx.fill();
    // Finger holes rotating slightly
    ctx.fillStyle = '#071426';
    for (const [hx, hy] of [[-14, -26], [12, -26], [0, -6]]) {
      ctx.beginPath();
      ctx.arc(ballX + hx + Math.cos(t * 2.2) * 6, ballY + hy, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center hero stats
    ctx.textAlign = 'left';
    ctx.font = '800 44px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(s.playerName.toUpperCase(), 300, 196);

    ctx.font = '900 104px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(String(s.score).padStart(3, '0'), 300, 312);

    ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    const spdStr = s.lastSpeedKmh > 1 ? `${s.lastSpeedKmh.toFixed(1)} KM/H  ·  ${s.lastRpm} RPM` : 'READY TO BOWL · SWIPE OR PRESS SPACE';
    ctx.fillText(spdStr, 300, 370);

    // Bottom ticker
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(24, H - 72, W - 48, 44);
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.fillText(`PINS STANDING: ${s.standingCount}  ·  ${s.cosmic ? 'COSMIC BLACKLIGHT NIGHT' : 'CLASSIC TOURNAMENT ALLEY'}`, W / 2, H - 42);
  }

  _drawEventAnimation(ctx, W, H, t, ev) {
    const p = ev.timer / ev.duration;
    const pulse = 1 + Math.sin(t * 14) * 0.05;

    // Animated radial burst rays for Strikes / Turkeys / Spares
    if (['strike', 'double', 'turkey', 'four_bagger', 'spare', 'split_convert'].includes(ev.type)) {
      ctx.save();
      ctx.translate(W / 2, H * 0.45);
      ctx.rotate(t * 0.85);
      const rays = 16;
      for (let i = 0; i < rays; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 191, 36, 0.16)' : 'rgba(56, 189, 248, 0.11)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        const a0 = (i / rays) * Math.PI * 2;
        const a1 = ((i + 0.55) / rays) * Math.PI * 2;
        ctx.lineTo(Math.cos(a0) * 640, Math.sin(a0) * 640);
        ctx.lineTo(Math.cos(a1) * 640, Math.sin(a1) * 640);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Animated tumbling cartoon pins & confetti around sides
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2 + t * 2.4;
        const radius = 140 + p * 260;
        const px = W / 2 + Math.cos(angle) * radius * 1.45;
        const py = H * 0.48 + Math.sin(angle) * radius * 0.65;
        this._drawCartoonPin(ctx, px, py, angle * 1.8, 0.72, false);
      }

      // Extra strutting dancing Turkey mascot or flames!
      if (ev.type === 'turkey' || ev.type === 'four_bagger') {
        this._drawCartoonTurkey(ctx, W * 0.17, H * 0.62, t, ev.type === 'four_bagger');
        this._drawCartoonTurkey(ctx, W * 0.83, H * 0.62, t + 1.2, ev.type === 'four_bagger');
      }
    } else if (ev.type === 'gutter' || ev.type === 'miss' || ev.type === 'weak_hit') {
      // Hilarious cartoon Gutter / Whiff animation: sad dizzy pin / gutter splash
      ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
      ctx.fillRect(0, 0, W, H);
      // Animated gutter trough across bottom
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(60, H - 140, W - 120, 90);
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 4;
      ctx.strokeRect(60, H - 140, W - 120, 90);

      // Embarrassed bowling ball rolling slowly along bottom trough + dizzy crying pin!
      const gx = 140 + ((t * 210) % (W - 280));
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.arc(gx, H - 96, 34, 0, Math.PI * 2);
      ctx.fill();

      // Tiny laughing/shocked cartoon pins on left and right
      this._drawCartoonPin(ctx, 155, H * 0.46, Math.sin(t * 7) * 0.25, 1.05, true);
      this._drawCartoonPin(ctx, W - 155, H * 0.46, -Math.sin(t * 7) * 0.25, 1.05, true);
    } else if (ev.type === 'split_710' || ev.type === 'split') {
      // Two cartoon pins waving at each other across a canyon!
      this._drawCartoonPin(ctx, 145, H * 0.50, Math.sin(t * 5) * 0.15, 1.15, false);
      this._drawCartoonPin(ctx, W - 145, H * 0.50, -Math.sin(t * 5) * 0.15, 1.15, false);
      ctx.strokeStyle = '#e879f9';
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(220, H * 0.52);
      ctx.lineTo(W - 220, H * 0.52);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Center Neon Headline & Subtitle
    ctx.save();
    ctx.translate(W / 2, H * 0.42);
    ctx.scale(pulse, pulse);
    ctx.textAlign = 'center';
    ctx.font = '900 106px "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#090d16';
    ctx.strokeText(ev.title, 0, 0);
    ctx.fillStyle = ev.color;
    ctx.fillText(ev.title, 0, 0);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.font = '800 38px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(ev.sub, W / 2, H * 0.62);

    if (ev.speedKmh > 1) {
      ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`BALL SPEED: ${ev.speedKmh.toFixed(1)} KM/H  ·  PINS KNOCKED: ${ev.pins}`, W / 2, H * 0.74);
    }
  }

  _drawCartoonPin(ctx, x, y, rot, scale = 1, dizzy = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    // Pin silhouette
    ctx.fillStyle = '#f8f5ec';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 22, 22, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -18, 12, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Classic red neck bands
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-11, -12, 22, 5);
    ctx.fillRect(-11, -3, 22, 5);

    // Goofy cartoon face (happy vs dizzy/shocked!)
    ctx.fillStyle = '#0f172a';
    if (dizzy) {
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('X  X', 0, -20);
      ctx.beginPath();
      ctx.arc(0, -10, 6, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-5, -22, 2.5, 0, Math.PI * 2);
      ctx.arc(5, -22, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -16, 6, 0, Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawCartoonTurkey(ctx, x, y, t, onFire) {
    const hop = Math.abs(Math.sin(t * 7)) * 18;
    ctx.save();
    ctx.translate(x, y - hop);

    // Colorful fanned turkey tail feathers
    const featherCols = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#ec4899'];
    for (let i = 0; i < 5; i++) {
      const a = -0.85 + i * 0.425;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = featherCols[i];
      ctx.beginPath();
      ctx.ellipse(0, -48, 12, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Round brown body
    ctx.fillStyle = onFire ? '#dc2626' : '#92400e';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    // Head + cool shades + orange beak
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(0, -34, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-15, -42, 30, 8); // Cool sunglasses!
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-5, -31);
    ctx.lineTo(5, -31);
    ctx.lineTo(0, -21);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}
