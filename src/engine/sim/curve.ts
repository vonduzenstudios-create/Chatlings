import type { Vec3 } from '../../shared';

/** A smooth line through a list of points: a winding road, or the railway. Points in a row give a straight piece. */

export interface CurvePoint extends Vec3 { /** Metres from the start. */ s: number }
export interface OnCurve extends CurvePoint { /** Which way it runs here, as a yaw: 0 is towards +z. */ heading: number }
export interface Near extends OnCurve { /** How far away it is. */ d: number; /** 1 on its right-hand side, -1 on its left. */ side: 1 | -1 }

const STEP = 1.5;
const CELL = 12;

export class Curve {
  readonly points: CurvePoint[] = [];
  readonly length: number;
  /** Which samples lie in each square of a coarse grid, so that finding the nearest stays quick. */
  private cells = new Map<number, number[]>();

  constructor(through: readonly Vec3[], readonly closed = false) {
    const n = through.length;
    const at = (i: number) => (closed ? through[(i + n) % n] : through[Math.max(0, Math.min(n - 1, i))]);
    const raw: Vec3[] = [];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const steps = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / STEP));
      for (let k = 0; k < steps; k++) raw.push(between(a, b, c, d, k / steps));
    }
    raw.push(closed ? raw[0] : { ...through[n - 1] });
    let s = 0;
    raw.forEach((p, i) => {
      if (i) s += Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z);
      this.points.push({ x: p.x, y: p.y, z: p.z, s });
    });
    this.length = s;
    for (let i = 1; i < this.points.length; i++) {
      const p = this.points[i - 1], key = cellOf(p.x, p.z);
      const cell = this.cells.get(key);
      if (cell) cell.push(i - 1);
      else this.cells.set(key, [i - 1]);
    }
  }

  at(s: number): OnCurve {
    s = this.closed ? ((s % this.length) + this.length) % this.length : Math.max(0, Math.min(this.length, s));
    let lo = 0, hi = this.points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.points[mid].s <= s) lo = mid;
      else hi = mid;
    }
    const a = this.points[lo], b = this.points[hi];
    const t = (s - a.s) / (b.s - a.s || 1);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, s, heading: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  /** The nearest point of the line, or null when that is further away than `within`. */
  nearest(x: number, z: number, within: number): Near | null {
    let best: Near | null = null, bestD = within;
    const reach = Math.ceil((within + STEP) / CELL);
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (const k of this.cells.get(keyOf(cx + i, cz + j)) ?? []) {
      const a = this.points[k], b = this.points[k + 1];
      const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
      if (d >= bestD) continue;
      bestD = d;
      best = { x: px, z: pz, y: a.y + (b.y - a.y) * t, s: a.s + (b.s - a.s) * t, heading: Math.atan2(dx, dz), d, side: dx * (z - a.z) - dz * (x - a.x) > 0 ? 1 : -1 };
    }
    return best;
  }
}

const keyOf = (i: number, j: number) => i * 4096 + j;
const cellOf = (x: number, z: number) => keyOf(Math.floor(x / CELL), Math.floor(z / CELL));

/** Centripetal Catmull-Rom, which never loops back on itself. Heights go smoothly from point to point. */
function between(a: Vec3, b: Vec3, c: Vec3, d: Vec3, t: number): Vec3 {
  const gap = (p: Vec3, q: Vec3) => Math.sqrt(Math.hypot(q.x - p.x, q.z - p.z)) || 1;
  const t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d);
  const u = t1 + (t2 - t1) * t;
  const mix = (p: number, q: number, from: number, to: number) => p + ((q - p) * (u - from)) / (to - from);
  const one = (k: 'x' | 'y' | 'z') => {
    const p = mix(a[k], b[k], 0, t1), q = mix(b[k], c[k], t1, t2), r = mix(c[k], d[k], t2, t3);
    return mix(mix(p, q, 0, t2), mix(q, r, t1, t3), t1, t2);
  };
  return { x: one('x'), y: one('y'), z: one('z') };
}
