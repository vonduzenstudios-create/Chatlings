import { CELL, CORNERS, cornerX, cornerZ, heights, PEAK, ROYALE, SIDE } from './land';

/**
 * Where people can walk on Last Laugh Island, and how they find their way through it. Cliffs and deep water are closed, square
 * by square. For everything near, people walk straight. For the way to somewhere far off, `Trail` works out once how far every
 * square is from there, and everybody just walks downhill on that.
 */

/** The steepest that anybody walks, as metres up for every metre along, and the deepest water. */
const STEEP = 0.95, DEEP = -0.85;
const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]] as const;

/** How many squares away a way round a corner is looked for, and how many squares long it may be. */
const WINDOW = 9, LONG_WAY = 15;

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

  /** Squares full of something large, such as a house. People can get in there, but nobody plans a way through. */
  private readonly full = new Uint8Array(SIDE * SIDE);
  avoid(things: readonly (Place & { r: number })[]) {
    for (const { x, z, r } of things) for (let dx = -r - CELL; dx <= r + CELL; dx += CELL) for (let dz = -r - CELL; dz <= r + CELL; dz += CELL) {
      const cell = this.cellOf(x + dx, z + dz), at = this.middleOf(cell);
      if (Math.hypot(at.x - x, at.z - z) < r + 0.9) this.full[cell] = 1;
    }
    this.known.clear();
  }
  /** What a step into this square costs on top of its length, in squares. */
  trouble(cell: number) { return this.full[cell] * 3; }

  /** Can somebody walk straight from one place to the other? */
  straight(a: Place, b: Place): boolean {
    const length = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(length / 1.5), from = this.cellOf(a.x, a.z), to = this.cellOf(b.x, b.z);
    for (let k = 1; k <= steps; k++) {
      const cell = this.cellOf(a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps);
      if (!this.free[cell] || (this.full[cell] && cell !== from && cell !== to)) return false;
    }
    return true;
  }

  /** Puts somebody who has run into a cliff or the sea back at the edge of the nearest open square. */
  keepIn(at: Place) {
    if (this.openAt(at.x, at.z)) return;
    const cell = this.cellOf(at.x, at.z), i = cell % SIDE, j = Math.floor(cell / SIDE);
    for (let out = 1; out < 30; out++) {
      let best = Infinity, bx = 0, bz = 0;
      for (let b = -out; b <= out; b++) for (let a = -out; a <= out; a++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== out || !this.open(i + a, j + b)) continue;
        const x = Math.min(cornerX(i + a + 1) - 0.05, Math.max(cornerX(i + a) + 0.05, at.x)), z = Math.min(cornerZ(j + b + 1) - 0.05, Math.max(cornerZ(j + b) + 0.05, at.z)), d = Math.hypot(x - at.x, z - at.z);
        if (d < best) { best = d; bx = x; bz = z; }
      }
      if (best < Infinity) { at.x = bx; at.z = bz; return; }
    }
  }

  // --- Round a corner -------------------------------------------------------

  private known = new Map<number, number>();
  private far = new Float32Array((WINDOW * 2 + 1) ** 2);

  /** Could somebody get there without a long way round? */
  near(a: Place, b: Place): boolean { return this.straight(a, b) || this.detour(a, b) !== null; }

  /** Where to walk to first for a place nearby that isn't straight ahead. Null if it is a long way round. */
  detour(from: Place, to: Place): Place | null {
    const a = this.cellOf(from.x, from.z), b = this.cellOf(to.x, to.z);
    if (a === b) return to;
    const key = a * SIDE * SIDE + b;
    let turn = this.known.get(key);
    if (turn === undefined) {
      if (this.known.size > 20000) this.known.clear();
      this.known.set(key, (turn = this.search(a, b)));
    }
    return turn < 0 ? null : this.middleOf(turn);
  }

  /** Spreads out from `b` until it gets to `a`. Returns the square to head for, or -1. */
  private search(a: number, b: number): number {
    const bi = b % SIDE, bj = Math.floor(b / SIDE), ai = a % SIDE - bi + WINDOW, aj = Math.floor(a / SIDE) - bj + WINDOW, WIDE = WINDOW * 2 + 1, { far } = this;
    if (ai < 0 || aj < 0 || ai >= WIDE || aj >= WIDE || !this.free[a] || !this.free[b]) return -1;
    const open = (i: number, j: number) => i >= 0 && j >= 0 && i < WIDE && j < WIDE && this.open(bi + i - WINDOW, bj + j - WINDOW);
    far.fill(Infinity);
    const line = [WINDOW * WIDE + WINDOW], goal = aj * WIDE + ai;
    far[line[0]] = 0;
    for (let n = 0; n < line.length; n++) {
      const c = line[n], i = c % WIDE, j = Math.floor(c / WIDE), here = far[c];
      if (here >= far[goal] || here > LONG_WAY) continue;
      for (const [di, dj, d] of AROUND) {
        const to = c + dj * WIDE + di;
        if (!open(i + di, j + dj) || (di && dj && !(open(i + di, j) && open(i, j + dj)))) continue;
        const now = here + d + this.trouble((bj + j + dj - WINDOW) * SIDE + bi + i + di - WINDOW);
        if (now >= far[to] - 0.001) continue;
        far[to] = now;
        line.push(to);
      }
    }
    if (far[goal] === Infinity) return -1;
    let at = goal, turn = a;
    const start = this.middleOf(a);
    for (let k = 0; k < 7; k++) {
      const i = at % WIDE, j = Math.floor(at / WIDE);
      let best = at;
      for (const [di, dj] of AROUND) if (open(i + di, j + dj) && !(di && dj && !(open(i + di, j) && open(i, j + dj))) && far[at + dj * WIDE + di] < far[best]) best = at + dj * WIDE + di;
      if (best === at) break;
      at = best;
      const cell = (Math.floor(at / WIDE) - WINDOW + bj) * SIDE + (at % WIDE) - WINDOW + bi;
      if (k && !this.straight(start, this.middleOf(cell))) break;
      turn = cell;
    }
    return turn;
  }
}
export const WALK = new Walk();

/** From every square, the up to eight it leads to, or -1, and how many metres each step counts for. */
let known: { steps: Int32Array; tolls: Float32Array } | null = null;
function ways() {
  if (known) return known;
  const steps = new Int32Array(SIDE * SIDE * 8).fill(-1), tolls = new Float32Array(SIDE * SIDE * 8);
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) AROUND.forEach(([di, dj, far], k) => {
    // Not across the corner of a cliff.
    if (!WALK.open(i + di, j + dj) || (di && dj && !(WALK.open(i + di, j) && WALK.open(i, j + dj)))) return;
    const n = (j + dj) * SIDE + i + di, e = (j * SIDE + i) * 8 + k;
    steps[e] = n;
    tolls[e] = (far + WALK.trouble(n)) * CELL;
  });
  return (known = { steps, tolls });
}

/** How far it is to one place from everywhere on the island, on foot. */
export class Trail {
  readonly metres = new Float32Array(SIDE * SIDE).fill(Infinity);

  constructor(readonly to: Place) {
    const { metres } = this;
    // Squares by the distance they were found at, in steps of a metre. Quicker than a heap, and near enough.
    const rows: number[][] = [[WALK.cellOf(to.x, to.z)]], { steps, tolls } = ways();
    metres[rows[0][0]] = 0;
    for (let k = 0; k < rows.length; k++) for (const c of rows[k] ?? []) {
      const here = metres[c];
      if (Math.floor(here) !== k) continue;
      for (let e = c * 8; e < c * 8 + 8; e++) {
        const n = steps[e], d = here + tolls[e];
        if (n < 0 || d >= metres[n] - 0.01) continue;
        metres[n] = d;
        (rows[Math.floor(d)] ??= []).push(n);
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
