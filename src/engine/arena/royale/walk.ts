import { CELL, CORNERS, cornerX, cornerZ, heights, PEAK, ROYALE, SIDE } from './land';

/**
 * Where people can walk on Last Laugh Island, and how they find their way through it. Cliffs and deep water are closed, square
 * by square. For everything near, people walk straight. For the way to somewhere far off, `Trail` works out once how far every
 * square is from there, and everybody just walks downhill on that.
 */

/** The steepest that anybody walks, as metres up for every metre along, and the deepest water. */
const STEEP = 0.95, DEEP = -0.85;
const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]] as const;

interface Place { x: number; z: number }

class Walk {
  /** 1 where people can walk. */
  readonly free = new Uint8Array(SIDE * SIDE);
  count = 0;

  constructor() {
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const at = j * CORNERS + i, h = [heights[at], heights[at + 1], heights[at + CORNERS], heights[at + CORNERS + 1]];
      const slope = Math.max(Math.hypot(h[1] - h[0], h[2] - h[0]), Math.hypot(h[3] - h[2], h[3] - h[1])) / CELL;
      this.free[j * SIDE + i] = slope < STEEP && Math.min(...h) > DEEP ? 1 : 0;
    }
    // Whatever can't be reached from the summit, such as the flat top of a rock, is closed too.
    const reached = new Uint8Array(SIDE * SIDE), line = [this.cellOf(ROYALE.x + PEAK.x, ROYALE.z + PEAK.z)];
    reached[line[0]] = 1;
    for (let c = line.pop(); c !== undefined; c = line.pop()) for (const [di, dj] of AROUND.slice(0, 4)) {
      const i = (c % SIDE) + di, j = Math.floor(c / SIDE) + dj, n = j * SIDE + i;
      if (i >= 0 && j >= 0 && i < SIDE && j < SIDE && this.free[n] && !reached[n]) { reached[n] = 1; line.push(n); }
    }
    this.free.set(reached);
    this.count = reached.reduce((a, b) => a + b, 0);
  }

  cellOf(x: number, z: number): number {
    const i = Math.min(SIDE - 1, Math.max(0, Math.floor((x - cornerX(0)) / CELL))), j = Math.min(SIDE - 1, Math.max(0, Math.floor((z - cornerZ(0)) / CELL)));
    return j * SIDE + i;
  }
  middleOf(cell: number): Place { return { x: cornerX(cell % SIDE) + CELL / 2, z: cornerZ(Math.floor(cell / SIDE)) + CELL / 2 }; }
  open(i: number, j: number) { return i >= 0 && j >= 0 && i < SIDE && j < SIDE && this.free[j * SIDE + i] === 1; }
  openAt(x: number, z: number) { return this.free[this.cellOf(x, z)] === 1; }

  /** Can somebody walk straight from one place to the other? */
  straight(a: Place, b: Place): boolean {
    const length = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(length / 1.5);
    for (let k = 1; k <= steps; k++) if (!this.openAt(a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps)) return false;
    return true;
  }
}
export const WALK = new Walk();

/** How far it is to one place from everywhere on the island, on foot. */
export class Trail {
  readonly metres = new Float32Array(SIDE * SIDE).fill(Infinity);

  constructor(readonly to: Place) {
    const { metres } = this;
    // Squares by the distance they were found at, in steps of a metre. Quicker than a heap, and near enough.
    const rows: number[][] = [];
    const add = (c: number, d: number) => { metres[c] = d; (rows[Math.floor(d)] ??= []).push(c); };
    add(WALK.cellOf(to.x, to.z), 0);
    for (let k = 0; k < rows.length; k++) for (const c of rows[k] ?? []) {
      const here = metres[c];
      if (Math.floor(here) !== k) continue;
      const i = c % SIDE, j = Math.floor(c / SIDE);
      for (const [di, dj, far] of AROUND) {
        if (!WALK.open(i + di, j + dj)) continue;
        // Not across the corner of a cliff.
        if (di && dj && !(WALK.open(i + di, j) && WALK.open(i, j + dj))) continue;
        const n = (j + dj) * SIDE + i + di, d = here + far * CELL;
        if (d < metres[n] - 0.01) add(n, d);
      }
    }
  }

  from(p: Place) { return this.metres[WALK.cellOf(p.x, p.z)]; }

  /** Where to walk to next: as far along the way as somebody can go straight. */
  next(p: Place): Place {
    let cell = WALK.cellOf(p.x, p.z), best = WALK.middleOf(cell);
    for (let k = 0; k < 9; k++) {
      const i = cell % SIDE, j = Math.floor(cell / SIDE);
      let to = cell;
      for (const [di, dj] of AROUND) {
        const n = (j + dj) * SIDE + i + di;
        if (!WALK.open(i + di, j + dj) || (di && dj && !(WALK.open(i + di, j) && WALK.open(i, j + dj)))) continue;
        if (this.metres[n] < this.metres[to]) to = n;
      }
      if (to === cell) return k ? best : this.to;
      const at = WALK.middleOf(to);
      if (k && !WALK.straight(p, at)) break;
      best = at;
      cell = to;
    }
    return best;
  }
}
