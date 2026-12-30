import { emptyShape, type Shape } from './mesh';

/**
 * Modelling in clay: a form is a function that says how far a point is from its surface (less than 0 is inside).
 * Forms melt into each other, so noses grow out of faces and folds out of sleeves. `carve` turns one into triangles.
 */
export type Form = (x: number, y: number, z: number) => number;
export type P3 = readonly [number, number, number];

/** Joins two forms with a soft transition about k wide. */
export const melt = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** Takes b out of a, with a soft edge. */
export const cut = (a: number, b: number, k: number) => -melt(-a, b, k);
export const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mixf = (a: number, b: number, t: number) => a + (b - a) * t;
export const bell = (x: number, w: number) => Math.exp(-((x / w) ** 2));

export function ellipsoid(x: number, y: number, z: number, c: P3, r: P3): number {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2];
  const e = a / r[0], f = b / r[1], g = d / r[2], k0 = Math.sqrt(a * a + b * b + d * d), k1 = Math.sqrt(e * e + f * f + g * g);
  return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
}
/** A rod with round ends that can get thinner. Sets `along` (0 to 1). */
export let along = 0;
export function rod(x: number, y: number, z: number, a: P3, b: P3, ra: number, rb = ra): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
  along = t;
  const ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, ez = z - a[2] - dz * t;
  return Math.sqrt(ex * ex + ey * ey + ez * ez) - ra - (rb - ra) * t;
}
export function block(x: number, y: number, z: number, h: P3, r: number): number {
  const a = Math.abs(x) - h[0] + r, b = Math.abs(y) - h[1] + r, c = Math.abs(z) - h[2] + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
}
/** Smooth noise between -1 and 1. */
export function lumps(x: number, y: number, z: number): number {
  return (Math.sin(x * 1.7 + 2.1 * Math.sin(y * 1.3 + 0.7)) * Math.cos(y * 1.9 + 1.7 * Math.sin(z * 1.1)) + Math.sin(z * 2.3 + x * 0.9 + 1.3 * Math.cos(y * 2.1))) * 0.5;
}

export interface Look {
  /** Linear colour (a slot's colour is multiplied with it), 0 to 1.5, and shine. */
  c: P3; shine?: number; slot?: number; pattern?: number;
  tile?: number;
  /** Where on the tile, in metres. Without it the tile is laid on from all sides. */
  uv?: readonly [number, number];
  bone: readonly [number, number, number];
}

const BLOCK = 6;

/**
 * Triangles for the surface of a form within a box. `cell` is the size of the finest detail in metres. `shade` is the
 * form that takes light away from corners; usually everything near by. `wrap`: tiles that go round something meet
 * themselves after this many metres.
 */
export function carve(form: Form, lo: P3, hi: P3, cell: number, look: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => Look, o: { shade?: Form; wrap?: number; reach?: number; /** Half the work, for things that are made while the game loads. */ quick?: boolean } = {}): Shape {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell / BLOCK) * BLOCK + 1);
  const [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz).fill(1e3);
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const half = (Math.sqrt(3) * BLOCK * cell) / 2;
  for (let c = 0; c < nz - 1; c += BLOCK) for (let b = 0; b < ny - 1; b += BLOCK) for (let a = 0; a < nx - 1; a += BLOCK) {
    const d = form(lo[0] + (a + BLOCK / 2) * cell, lo[1] + (b + BLOCK / 2) * cell, lo[2] + (c + BLOCK / 2) * cell);
    if (Math.abs(d) > half * 1.6) {
      if (d < 0) for (let k = c; k <= c + BLOCK; k++) for (let j = b; j <= b + BLOCK; j++) for (let i = a; i <= a + BLOCK; i++) if (field[at(i, j, k)] === 1e3) field[at(i, j, k)] = -1e3;
      continue;
    }
    for (let k = c; k <= c + BLOCK; k++) for (let j = b; j <= b + BLOCK; j++) for (let i = a; i <= a + BLOCK; i++) {
      const q = at(i, j, k);
      if (Math.abs(field[q]) === 1e3) field[q] = form(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
    }
  }
  const s = emptyShape(), id = new Int32Array(nx * ny * nz).fill(-1);
  const grad = (x: number, y: number, z: number, e: number) => {
    const gx = form(x + e, y, z) - form(x - e, y, z), gy = form(x, y + e, z) - form(x, y - e, z), gz = form(x, y, z + e) - form(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l, l / (2 * e)] as const;
  };
  const shade = o.shade ?? form, reach = o.reach ?? 1;
  const STEPS = [0.008, 0.02, 0.045, 0.09, 0.16].map((v) => v * reach);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, m = 0;
    const v: number[] = [];
    for (let q = 0; q < 8; q++) v.push(field[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]);
    const inside = v.filter((d) => d < 0).length;
    if (!inside || inside === 8) continue;
    for (let q = 0; q < 8; q++) for (const bit of [1, 2, 4]) if (!(q & bit) && v[q] < 0 !== v[q | bit] < 0) {
      const t = v[q] / (v[q] - v[q | bit]);
      x += (q & 1) + (bit === 1 ? t : 0); y += ((q >> 1) & 1) + (bit === 2 ? t : 0); z += (q >> 2) + (bit === 4 ? t : 0); m++;
    }
    x = lo[0] + (i + x / m) * cell; y = lo[1] + (j + y / m) * cell; z = lo[2] + (k + z / m) * cell;
    for (let r = o.quick ? 1 : 0; r < 2; r++) {
      const g = grad(x, y, z, cell * 0.3), d = Math.max(-0.5 * cell, Math.min(0.5 * cell, form(x, y, z) / Math.max(0.3, g[3])));
      x -= g[0] * d; y -= g[1] * d; z -= g[2] * d;
    }
    const g = grad(x, y, z, cell * 0.45), l = look(x, y, z, g[0], g[1], g[2]);
    let dark = 0, w = 1;
    for (const t of STEPS) { dark += Math.max(0, t - shade(x + g[0] * t, y + g[1] * t, z + g[2] * t)) / t * w; w *= 0.75; }
    id[at(i, j, k)] = s.pos.length / 3;
    s.pos.push(x, y, z);
    s.nor.push(g[0], g[1], g[2]);
    s.col.push(...l.c, l.shine ?? 0);
    s.mat.push(l.slot ?? 0, 0, l.pattern ?? 0, 0);
    s.bone.push(l.bone[0], l.bone[1], Math.round(l.bone[2] * 255), 0);
    s.anim.push(0, 0, 0, 0);
    s.loc.push(...(l.uv ? [l.uv[0], l.uv[1], 0] : [x, y, z]), l.tile ?? 0);
    s.locN.push(...(l.uv ? [0, 0, 1] : [g[0], g[1], g[2]]), Math.max(0.12, 1 - dark * 0.36));
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) s.idx.push(a, c, b, a, d, c); else s.idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[at(i, j, k)] < 0;
    if (here !== field[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !here);
    if (here !== field[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !here);
    if (here !== field[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !here);
  }
  if (o.wrap) seam(s, o.wrap);
  return s;
}

/** Where a tile that goes round something meets itself, the points need two places on it. */
function seam(s: Shape, wrap: number) {
  const twin = new Map<number, number>();
  for (let i = 0; i < s.idx.length; i += 3) {
    const t = [0, 1, 2].map((c) => s.idx[i + c]), u = t.map((q) => s.loc[q * 4]), hi = Math.max(...u);
    if (hi - Math.min(...u) < wrap / 2) continue;
    t.forEach((q, c) => {
      if (hi - u[c] < wrap / 2) return;
      let w = twin.get(q);
      if (w === undefined) {
        twin.set(q, (w = s.pos.length / 3));
        for (const [list, size] of [[s.pos, 3], [s.nor, 3], [s.col, 4], [s.mat, 4], [s.bone, 4], [s.anim, 4], [s.loc, 4], [s.locN, 4]] as const) for (let e = 0; e < size; e++) list.push(list[q * size + e]);
        s.loc[w * 4] += wrap;
      }
      s.idx[i + c] = w;
    });
  }
}
