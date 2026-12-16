import { COLS, ROWS, TILE } from '../game/constants.js';
import { GHOST_STATE } from '../game/ghosts.js';

export class TacticalMiniMap {
  constructor(canvas, engine, scene = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.scene = scene;
    this.scale = 5;
    this.pad = 4;

    canvas.width = COLS * this.scale + this.pad * 2;
    canvas.height = ROWS * this.scale + this.pad * 2;
  }

  render(time) {
    const ctx = this.ctx;
    const s = this.scale;
    const pad = this.pad;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const maze = this.engine.maze;

    ctx.clearRect(0, 0, w, h);

    // Dark glassy radar backdrop
    ctx.fillStyle = 'rgba(5, 10, 28, 0.88)';
    ctx.fillRect(0, 0, w, h);

    // Maze walls, ghost door, dots, and power pellets
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const t = maze.grid[y][x];
        const px = pad + x * s;
        const py = pad + y * s;

        if (t === TILE.WALL) {
          const themeWall = this.scene?.getActiveTheme?.()?.minimapWall || '#265cff';
          ctx.fillStyle = this.engine.frightTimer > 0 ? '#5b44e0' : themeWall;
          ctx.fillRect(px + 0.5, py + 0.5, s - 1, s - 1);
        } else if (t === TILE.DOOR) {
          ctx.fillStyle = '#ff6fd2';
          ctx.fillRect(px, py + s * 0.35, s, s * 0.3);
        } else if (t === TILE.DOT) {
          ctx.fillStyle = 'rgba(255, 224, 150, 0.8)';
          ctx.fillRect(px + s * 0.36, py + s * 0.36, s * 0.28, s * 0.28);
        } else if (t === TILE.POWER) {
          const pulse = 0.65 + Math.sin(time * 9) * 0.35;
          ctx.fillStyle = `rgba(255, 232, 92, ${pulse})`;
          ctx.beginPath();
          ctx.arc(px + s / 2, py + s / 2, s * 0.44, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Active Bonus Fruit
    if (this.engine.fruit) {
      const fx = pad + (this.engine.fruit.x + 0.5) * s;
      const fy = pad + (this.engine.fruit.y + 0.5) * s;
      ctx.fillStyle = this.engine.fruit.color;
      ctx.beginPath();
      ctx.arc(fx, fy, s * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ghosts
    for (const g of this.engine.ghosts) {
      const gx = pad + (g.x + 0.5) * s;
      const gy = pad + (g.y + 0.5) * s;

      if (g.state === GHOST_STATE.EATEN || g.state === GHOST_STATE.ENTERING) {
        ctx.fillStyle = '#9cf2ff';
        ctx.beginPath();
        ctx.arc(gx, gy, s * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const isFright =
          g.state === GHOST_STATE.FRIGHTENED ||
          ((g.state === GHOST_STATE.HOUSE || g.state === GHOST_STATE.EXITING) &&
            this.engine.frightTimer > 0);
        ctx.fillStyle = isFright
          ? (g.frightenedFlash ? '#ffffff' : '#3a6aff')
          : g.color;
        ctx.beginPath();
        ctx.arc(gx, gy, s * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pac-Man (bright glowing yellow radar marker + directional vision cone in FPV!)
    const pacX = pad + (this.engine.pacman.x + 0.5) * s;
    const pacY = pad + (this.engine.pacman.y + 0.5) * s;

    if (this.scene?.isFpvMode?.()) {
      const f = this.engine.pacman.facing;
      const angle = Math.atan2(f.y, f.x);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 234, 80, 0.28)';
      ctx.beginPath();
      ctx.moveTo(pacX, pacY);
      ctx.arc(pacX, pacY, s * 3.8, angle - 0.55, angle + 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.shadowColor = '#ffe629';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ffe938';
    ctx.beginPath();
    ctx.arc(pacX, pacY, s * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
