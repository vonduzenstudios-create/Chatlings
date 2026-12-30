import * as THREE from 'three';
import type { PaintSpec, Paint } from '../kit/paint';
import { Sculpt, type BoxOpts, type Lod, type V3 } from '../kit/sculpt';
import { emptyShape, type Shape } from './mesh';
import { TILE, type TileId } from './tiles';

export interface SlabOpts extends BoxOpts {
  /** Pushes the points about by this much, in metres, so that nothing is quite straight. */
  worn?: number;
  /** Cuts large faces into squares of this size, so that they can take shade and dents. */
  cells?: number;
  /** How round the edges are: 1 or 2 steps. */
  round?: 1 | 2;
  /** Leaves out the bottom, when nobody will ever see it. */
  open?: boolean;
}

const wave = (x: number, y: number, z: number, k: number) => Math.sin(x * 5.1 + k) * Math.cos(y * 4.3 - k * 1.7) * 0.6 + Math.sin(z * 6.7 + y * 3.1 + k * 2.3) * 0.4;

/** The game's own modelling kit, with surfaces from tiles.ts, properly rounded edges and a little wear. */
export class Fine extends Sculpt {
  private tile: TileId = TILE.none;
  private place: number[] = [];
  private face: number[] = [];
  private shift: V3 = [0, 0, 0];
  private turn: 0 | 1 | 2 = 1;
  private count = 0;

  constructor(lod: Lod = 0, skinned = false) { super(lod, skinned); }

  /** Everything made in `fn` has this surface. The grain runs along the longest side of a box, and up everything else. */
  of(tile: TileId, fn: () => void) {
    const was = this.tile;
    this.tile = tile;
    fn();
    this.tile = was;
    return this;
  }

  /** The surface of whatever isn't given one with `of`. */
  protected tileFor(_p: PaintSpec): TileId { return TILE.none; }

  protected override vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, p: PaintSpec, rand: number) {
    const i = super.vert(x, y, z, nx, ny, nz, p, rand);
    // Turned so that the grain, which runs up the tile, follows the piece.
    const a = this.turn === 1 ? [x, y, z, nx, ny, nz] : this.turn === 0 ? [y, x, z, ny, nx, nz] : [x, z, y, nx, nz, ny];
    this.place.push(a[0] + this.shift[0], a[1] + this.shift[1], a[2] + this.shift[2], this.tile || this.tileFor(p));
    this.face.push(a[3], a[4], a[5], 1);
    return i;
  }

  protected override piece(paint: Paint, o: Parameters<Sculpt['piece']>[1], fn: (p: PaintSpec, rand: number) => void) {
    // Every plank and stone comes from another part of the tile.
    const k = ++this.count, r = (n: number) => { const v = Math.sin(k * 12.9898 + n * 78.233) * 43758.5453; return (v - Math.floor(v)) * 3; };
    this.shift = [r(1), r(2), r(3)];
    return super.piece(paint, o, fn);
  }

  /** A box whose edges are really round. */
  override box(x: number, y: number, z: number, w: number, h: number, d: number, paint: Paint, o: SlabOpts = {}) {
    this.turn = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    this.rounded(x, o.centre ? y : y + h / 2, z, [w / 2, h / 2, d / 2], paint, o);
    this.turn = 1;
    return this;
  }

  private rounded(x: number, y: number, z: number, half: V3, paint: Paint, o: SlabOpts) {
    const h = half[1] * 2, small = Math.min(...half), r = Math.min(o.bevel ?? Math.min(small * 0.28, 0.08), small * 0.98);
    const soft = r > 0.0005 && this.lod !== 2 && !(this.lod === 1 && small < 0.045);
    const [tx, tz] = typeof o.taper === 'number' ? [o.taper, o.taper] : (o.taper ?? [1, 1]), [lx, lz] = o.lean ?? [0, 0];
    // Flat sides, joined by a narrow strip along every edge. The light runs smoothly over the strip, so it looks round.
    const e = soft ? r : 0, ticks = half.map((q, axis) => {
      const lo = -q + (o.open && axis === 1 ? 0 : e), hi = q - e, n = Math.max(1, Math.round((hi - lo) / (this.lod === 0 ? (o.cells ?? 9) : 9)));
      return Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
    });
    // Large round edges get one more step in the middle.
    const middle = soft && this.lod === 0 && r > 0.03 && o.round !== 1, seed = this.count * 1.618;
    this.piece(paint, o, (p, rand) => {
      const put = (q: number[], n: number[]) => {
        if (o.worn && this.lod === 0) { const w = wave(x + q[0], y + q[1], z + q[2], seed) * o.worn; for (let i = 0; i < 3; i++) q[i] += (n[i] || Math.sign(q[i]) * 0.5) * w; }
        const t = (q[1] + half[1]) / h;
        return this.vert(x + q[0] * (1 + (tx - 1) * t) + lx * t, y + q[1], z + q[2] * (1 + (tz - 1) * t) + lz * t, n[0], n[1] + (Math.abs(n[0]) * half[0] * (1 - tx) + Math.abs(n[2]) * half[2] * (1 - tz)) / h, n[2], p, rand);
      };
      const face = new Map<string, number[][]>(), sides = (axis: number) => (o.open && axis === 1 ? [1] : [-1, 1]);
      for (let a = 0; a < 3; a++) for (const side of sides(a)) {
        const b = (a + 1) % 3, c = (a + 2) % 3;
        const rows = ticks[b].map((u) => ticks[c].map((v) => { const q = [0, 0, 0], n = [0, 0, 0]; q[a] = side * half[a]; q[b] = u; q[c] = v; n[a] = side; return put(q, n); }));
        face.set(`${a}${side}`, rows);
        for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[0].length - 1; j++) this.quadIdx(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
      }
      if (!soft) return;
      const end = <T,>(l: T[], side: number) => (side < 0 ? l[0] : l[l.length - 1]);
      for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3, c = (a + 2) % 3;
        // The edge along c, between the sides that face a and b.
        for (const sa of sides(a)) for (const sb of sides(b)) {
          const one = end(face.get(`${a}${sa}`)!, sb), two = face.get(`${b}${sb}`)!.map((row) => end(row, sa));
          const mid = middle ? ticks[c].map((v) => { const q = [0, 0, 0], n = [0, 0, 0]; n[a] = sa * Math.SQRT1_2; n[b] = sb * Math.SQRT1_2; q[a] = sa * (half[a] - r + r * Math.SQRT1_2); q[b] = sb * (half[b] - r + r * Math.SQRT1_2); q[c] = v; return put(q, n); }) : null;
          for (const [f, g] of mid ? [[one, mid], [mid, two]] : [[one, two]]) for (let i = 0; i < f.length - 1; i++) this.quadIdx(f[i], g[i], g[i + 1], f[i + 1]);
          if (!mid) continue;
          for (const sc of sides(c)) this.tri(end(one, sc), end(mid, sc), end(face.get(`${c}${sc}`)!, sa).at(sb < 0 ? 0 : -1)!), this.tri(end(mid, sc), end(two, sc), end(face.get(`${c}${sc}`)!, sa).at(sb < 0 ? 0 : -1)!);
        }
      }
      if (!middle) for (const sx of [-1, 1]) for (const sy of sides(1)) for (const sz of [-1, 1])
        this.tri(end(face.get(`0${sx}`)!, sy).at(sz < 0 ? 0 : -1)!, end(face.get(`1${sy}`)!, sz).at(sx < 0 ? 0 : -1)!, end(face.get(`2${sz}`)!, sx).at(sy < 0 ? 0 : -1)!);
    });
  }

  /** A tube whose points, place on the tile and shade are all given: v runs along it, u around. */
  strip(nv: number, nu: number, f: (v: number, u: number) => { at: V3; uv: readonly [number, number]; shade: number }, slot: number, tile: TileId, shine: number) {
    const q = Array.from({ length: nv + 1 }, (_, i) => Array.from({ length: nu + 1 }, (_, j) => f(i / nv, j / nu)));
    this.of(tile, () => this.piece({ c: 0xffffff, slot: slot as never, shine }, undefined, (p, rand) => {
      const ids = q.map((row, i) => row.map((e, j) => {
        const a = q[Math.max(0, i - 1)][j].at, b = q[Math.min(nv, i + 1)][j].at, c = row[(j + nu - 1) % nu].at, d = row[(j + 1) % nu].at;
        const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
        const n = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]], mid = row[Math.floor(nu / 4)].at, far = row[Math.floor((nu * 3) / 4)].at;
        // Facing away from the middle of the tube.
        const s = Math.sign(n[0] * (e.at[0] - (mid[0] + far[0]) / 2) + n[1] * (e.at[1] - (mid[1] + far[1]) / 2) + n[2] * (e.at[2] - (mid[2] + far[2]) / 2)) || 1;
        const v = this.vert(...e.at, n[0] * s, n[1] * s, n[2] * s, p, rand);
        for (let k = 0; k < 3; k++) this.col[v * 4 + k] *= e.shade;
        this.place.splice(v * 4, 3, e.uv[0], e.uv[1], 0);
        this.face.splice(v * 4, 4, 0, 0, 1, Math.min(1, 0.45 + 0.55 * e.shade));
        return v;
      }));
      for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) this.quadIdx(ids[i][j], ids[i][j + 1], ids[i + 1][j + 1], ids[i + 1][j]);
    }));
    return this;
  }

  /** A leaf, bent along its middle, that is lit as part of the whole clump. It lies along `out`, `up` is its upper side. */
  leaf(at: V3, out: V3, up: V3, lit: V3, long: number, wide: number, paint: Paint) {
    const s: V3 = [out[1] * up[2] - out[2] * up[1], out[2] * up[0] - out[0] * up[2], out[0] * up[1] - out[1] * up[0]];
    this.piece(paint, undefined, (p, rand) => {
      const rows: [number, number, number][] = this.lod === 0 ? [[0, 0, 0], [0.36, 1, 0.1], [0.72, 0.74, 0.08], [1, 0, -0.06]] : [[0, 0, 0], [0.48, 1, 0.08], [1, 0, -0.04]];
      const ids = rows.map(([t, w, lift]) => (!w ? [0] : this.lod === 0 ? [-1, 0, 1] : [-1, 1]).map((k) => {
        const e = (k * w * wide) / 2, l = lift * long + Math.abs(k) * w * wide * 0.16;
        const i = this.vert(at[0] + out[0] * t * long + s[0] * e + up[0] * l, at[1] + out[1] * t * long + s[1] * e + up[1] * l, at[2] + out[2] * t * long + s[2] * e + up[2] * l, lit[0] + s[0] * k * 0.25, lit[1] + s[1] * k * 0.25, lit[2] + s[2] * k * 0.25, p, rand);
        // Its picture runs from the stalk to the tip.
        this.place.splice(i * 4, 3, (k * 0.45 + 0.5) * 0.35, t * 0.35, 0);
        this.face.splice(i * 4, 3, 0, 0, 1);
        return i;
      }));
      // Seen from both sides.
      const both = (a: number, b: number, c: number) => this.idx.push(a, b, c, a, c, b);
      for (let i = 0; i < ids.length - 1; i++) {
        const f = ids[i], g = ids[i + 1];
        for (let j = 0; j < Math.max(f.length, g.length) - 1; j++) {
          if (f.length === 1) both(f[0], g[j + 1], g[j]);
          else if (g.length === 1) both(f[j], f[j + 1], g[0]);
          else { both(f[j], f[j + 1], g[j + 1]); both(f[j], g[j + 1], g[j]); }
        }
      }
    });
    return this;
  }

  /** As a shape to draw, with what the material needs to know about its surface. */
  override build(): THREE.BufferGeometry {
    const g = super.build(), faces = new Int8Array(this.face.length);
    for (let i = 0; i < faces.length; i++) faces[i] = Math.round(this.face[i] * 127);
    g.setAttribute('aLoc', new THREE.BufferAttribute(new Float32Array(this.place), 4));
    g.setAttribute('aLocN', new THREE.BufferAttribute(faces, 4, true));
    return g;
  }

  shape(): Shape {
    const s = emptyShape(), n = this.pos.length / 3;
    s.pos = this.pos; s.nor = this.nor; s.col = this.col; s.mat = this.mat; s.anim = this.anim; s.loc = this.place; s.locN = this.face; s.idx = this.idx;
    s.bone = this.skinned ? this.bones : new Array(n * 4).fill(0);
    return s;
  }
}
