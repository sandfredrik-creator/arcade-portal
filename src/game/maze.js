import { CLASSIC_MAZE_ASCII, COLS, ROWS, TILE, TUNNEL_ROW } from './constants.js';

export class Maze {
  constructor() {
    this.cols = COLS;
    this.rows = ROWS;
    this.grid = [];
    this.initialDots = 0;
    this.dotsRemaining = 0;
    this.dotsEaten = 0;
    this.powerPellets = [];
    this.reset();
  }

  reset() {
    this.grid = [];
    this.initialDots = 0;
    this.dotsRemaining = 0;
    this.dotsEaten = 0;
    this.powerPellets = [];

    for (let y = 0; y < ROWS; y++) {
      const rowStr = CLASSIC_MAZE_ASCII[y];
      const row = new Uint8Array(COLS);
      for (let x = 0; x < COLS; x++) {
        const ch = rowStr[x] || ' ';
        let t = TILE.EMPTY;
        if (ch === '#') t = TILE.WALL;
        else if (ch === '.') {
          t = TILE.DOT;
          this.initialDots++;
          this.dotsRemaining++;
        } else if (ch === 'o') {
          t = TILE.POWER;
          this.initialDots++;
          this.dotsRemaining++;
          this.powerPellets.push({ x, y });
        } else if (ch === '-') t = TILE.DOOR;
        else if (ch === 'H') t = TILE.HOUSE;
        else if (ch === ' ') {
          // Distinguish outside-the-maze void pockets from walkable corridors
          if ((y >= 10 && y <= 12 || y >= 16 && y <= 18) && (x <= 4 || x >= 23)) {
            t = TILE.VOID;
          } else {
            t = TILE.EMPTY;
          }
        }
        row[x] = t;
      }
      this.grid.push(row);
    }
  }

  getTile(col, row) {
    if (row === TUNNEL_ROW && (col < 0 || col >= COLS)) {
      return TILE.EMPTY;
    }
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) {
      return TILE.WALL;
    }
    return this.grid[row][col];
  }

  isWall(col, row) {
    const t = this.getTile(col, row);
    return t === TILE.WALL || t === TILE.VOID;
  }

  isWalkableForPacman(col, row) {
    const t = this.getTile(col, row);
    return t === TILE.EMPTY || t === TILE.DOT || t === TILE.POWER;
  }

  isWalkableForGhost(col, row, allowDoor = false) {
    const t = this.getTile(col, row);
    if (t === TILE.EMPTY || t === TILE.DOT || t === TILE.POWER) return true;
    if (allowDoor && (t === TILE.DOOR || t === TILE.HOUSE)) return true;
    return false;
  }

  isTunnel(col, row) {
    return row === TUNNEL_ROW && (col <= 5 || col >= 22);
  }

  eatAt(col, row) {
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return TILE.EMPTY;
    const t = this.grid[row][col];
    if (t === TILE.DOT || t === TILE.POWER) {
      this.grid[row][col] = TILE.EMPTY;
      this.dotsRemaining--;
      this.dotsEaten++;
      return t;
    }
    return TILE.EMPTY;
  }
}
