import * as THREE from 'three';
import { carve, ellipsoid, lumps, melt, rod, type Form } from '../fine/clay';
import { Fine } from '../fine/fine';
import { LISTS, points, SIZES, type Shape } from '../fine/mesh';
import { TILE, type TileId } from '../fine/tiles';
import { Slot, type Paint, type PaintSpec } from '../kit/paint';
import { rng } from '../kit/rng';
import type { Lod, Sculpt, SkinFn, V3 } from '../kit/sculpt';

/** One lump of clay: how far a point of the model is from it, and what it would look like there. */
interface Lump {
  far: Form; paint: PaintSpec; skin: SkinFn; tile: TileId;
  /** A ball round it, to leave it out where it is too far away to matter. */
  at: THREE.Vector3; reach: number;
  limb: number;
}

export interface Fuzz {
  /** How many, and their length and width in metres. */
  count: number; long: number; wide: number;
  /** How far the tips stand off, as a share of the length. */
  lift?: number;
  /** Where they grow, 0 to 1, and how much longer or shorter they are there. */
  where?: (x: number, y: number, z: number) => number;
  /** Which way they lie. Backwards and a little down unless this says something else. */
  way?: (x: number, y: number, z: number) => V3;
  /** Round at the end, like a feather. */
  round?: boolean;
  /** How much lighter the tips are. */
  tips?: number;
}

const p = new THREE.Vector3(), colour = new THREE.Color(), spot = new THREE.Color(), n = new THREE.Vector3(), w = new THREE.Vector3(), side = new THREE.Vector3(), lit = new THREE.Vector3();

const apart = (l: Lump, x: number, y: number, z: number) => { const a = x - l.at.x, b = y - l.at.y, c = z - l.at.z; return Math.sqrt(a * a + b * b + c * c) - l.reach; };

/**
 * The game's modelling kit for animals. Whatever takes its colour from the coat gets fur or feathers by itself.
 * Balls and tubes made inside `melt` run into each other like clay and become one skin, and `fuzz` grows real tufts on it.
 */
export class Pelt extends Fine {
  private lumps: Lump[] | null = null;
  private patches: Lump[] = [];
  private patching = false;
  private limb = 0;
  private limbs = 0;

  /** `grow` is how large the hairs or feathers are, next to those of a dog. */
  constructor(lod: Lod, private hide: TileId = TILE.fur, private grow = 1) { super(lod, true); }

  override seg(n: number) { return this.lod === 0 ? Math.round(n * 1.5) : super.seg(n); }
  protected override tileFor(q: PaintSpec): TileId { return (q.slot === Slot.primary || q.slot === Slot.secondary) && !q.glow && (q.shine ?? 0) < 0.6 ? this.hide : TILE.none; }

  protected override vert(...a: Parameters<Fine['vert']>) {
    // Hair runs along the body, from the nose to the tail.
    this.turn = 2;
    const i = super.vert(...a), at = i * 4;
    if (this.place[at + 3] === this.hide) for (let c = 0; c < 3; c++) this.place[at + c] /= this.grow;
    return i;
  }

  /**
   * Everything round in `fn` becomes one skin. `soft` is how wide the seams are and `cell` how fine it is, in metres.
   * It all has fur or feathers, except what is in `of`. Pieces in `limbPart` melt into the rest but not into each other.
   */
  melt(soft: number, cell: number, fn: () => void, fuzz: Fuzz[] = [], eyes: readonly [V3, number] = [[0, 0, 0], 0]) {
    this.eyes = eyes;
    this.lumps = []; this.patches = []; this.limb = this.limbs = 0;
    const fine = cell * [1, 1.75, 2.7][this.lod];
    this.thin = fine * 0.62;
    fn();
    const all = this.lumps, patches = this.patches;
    this.lumps = null;
    this.cast(all, patches, soft, fine, fuzz);
    return this;
  }
  private thin = 0;
  /** Nothing grows this near to the eyes: a place on the left side of the head, and how far round it. */
  private eyes: readonly [V3, number] = [[0, 0, 0], 0];

  limbPart(fn: () => void) { const was = this.limb; this.limb = ++this.limbs; fn(); this.limb = was; return this; }
  /** Pieces in `fn` only colour what they touch: spots, stripes, socks. Later ones go on top. */
  patch(fn: () => void) { if (!this.lumps) return this; this.patching = true; fn(); this.patching = false; return this; }

  private lump(paint: Paint, middle: V3, reach: number, far: (x: number, y: number, z: number) => number) {
    const back = this.m.clone().invert().elements, size = Math.cbrt(Math.abs(this.m.determinant()));
    (this.patching ? this.patches : this.lumps!).push({
      far: (x, y, z) => far(back[0] * x + back[4] * y + back[8] * z + back[12], back[1] * x + back[5] * y + back[9] * z + back[13], back[2] * x + back[6] * y + back[10] * z + back[14]) * size,
      paint: typeof paint === 'number' ? { c: paint } : paint, skin: this.skinFn ?? (() => [0, 0, 0]), tile: this.tile || this.hide, limb: this.limb,
      at: new THREE.Vector3(...middle).applyMatrix4(this.m), reach: reach * size,
    });
    return this;
  }

  override ball(...a: Parameters<Sculpt['ball']>) {
    if (!this.lumps) return super.ball(...a);
    const [x, y, z, r, paint, o = {}] = a, q = typeof r === 'number' ? [r, r, r] : r, thin = this.patching ? 0 : this.thin;
    const size: V3 = [Math.max(q[0], thin), Math.max(q[1], thin), Math.max(q[2], thin)], c: V3 = [x, y, z], pow = o.pow ?? 2;
    return this.lump(paint, c, Math.max(...size) * (pow > 2 ? 1.3 : 1), pow === 2 ? (i, j, k) => ellipsoid(i, j, k, c, size) : (i, j, k) => {
      const u = Math.abs(i - x) / size[0], v = Math.abs(j - y) / size[1], t = Math.abs(k - z) / size[2], l = (u ** pow + v ** pow + t ** pow) ** (1 / pow), round = Math.hypot(u, v, t) || 1;
      return ((l - 1) * Math.hypot(i - x, j - y, k - z)) / Math.max(0.35, round);
    });
  }

  override tube(...a: Parameters<Sculpt['tube']>) {
    if (!this.lumps) return super.tube(...a);
    const [pts, radius, paint, o = {}] = a, rad = typeof radius === 'number' ? pts.map(() => radius) : radius, thin = this.patching ? 0 : this.thin;
    const steps = o.smooth ? Math.max(pts.length, 7) : pts.length, curve = o.smooth ? new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'centripetal') : null;
    const line = Array.from({ length: steps }, (_, i): { at: V3; r: number } => {
      const t = i / (steps - 1), f = t * (rad.length - 1), k = Math.min(rad.length - 2, Math.floor(f)), q = curve?.getPoint(t);
      return { at: q ? [q.x, q.y, q.z] : pts[i], r: Math.max(thin, rad[k] + (rad[k + 1] - rad[k]) * (f - k)) };
    });
    const middle = [0, 1, 2].map((c) => line.reduce((s, q) => s + q.at[c], 0) / steps) as unknown as V3;
    const reach = Math.max(...line.map((q) => Math.hypot(q.at[0] - middle[0], q.at[1] - middle[1], q.at[2] - middle[2]) + q.r));
    return this.lump(paint, middle, reach, (x, y, z) => {
      let d = Infinity;
      for (let i = 1; i < steps; i++) d = Math.min(d, rod(x, y, z, line[i - 1].at, line[i].at, line[i - 1].r, line[i].r));
      return d;
    });
  }

  private cast(all: Lump[], patches: Lump[], soft: number, cell: number, fuzz: Fuzz[]) {
    const limbs = [...new Set(all.map((l) => l.limb))].filter((l) => l).map((l) => all.filter((q) => q.limb === l)), trunk = all.filter((l) => !l.limb);
    const join = (list: Lump[], x: number, y: number, z: number, d: number) => {
      for (const l of list) {
        const least = apart(l, x, y, z);
        if (least < d + soft) d = d === Infinity ? l.far(x, y, z) : melt(d, l.far(x, y, z), soft);
      }
      return d;
    };
    const form: Form = (x, y, z) => {
      const body = join(trunk, x, y, z, 1e3);
      let d = body;
      for (const limb of limbs) { const own = join(limb, x, y, z, 1e3); if (own < d + soft) d = Math.min(d, melt(body, own, soft)); }
      return d;
    };
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const l of all) [l.at.x, l.at.y, l.at.z].forEach((v, c) => { lo[c] = Math.min(lo[c], v - l.reach - cell * 2); hi[c] = Math.max(hi[c], v + l.reach + cell * 2); });
    // The middle of the animal lies between two points, so that both halves are the same.
    lo[0] = -Math.ceil(-lo[0] / cell) * cell - cell / 2;
    const bare = this.hide !== TILE.fur && this.hide !== TILE.feather;
    const shape = carve(form, lo as unknown as V3, hi as unknown as V3, cell, (x, y, z, _nx, ny) => {
      let best = Infinity, on = all[0];
      const near: [Lump, number][] = [], ragged = this.lod === 2 || bare ? 0 : lumps(x * 160 / this.grow, y * 90 / this.grow, z * 160 / this.grow) * 0.012 * this.grow;
      for (const l of all) { if (apart(l, x, y, z) > soft * 2) continue; const d = l.far(x, y, z); near.push([l, d]); if (d < best) { best = d; on = l; } }
      if (!bare) for (const l of patches) if (apart(l, x, y, z) < 0.05 && l.far(x, y, z) + ragged < 0) on = l;
      const pull = new Map<number, number>();
      for (const [l, d] of near) {
        const k = Math.exp((best - d) / (soft * 0.45));
        if (k < 0.02) continue;
        const [a, b, t] = l.skin(x, y, z);
        pull.set(a, (pull.get(a) ?? 0) + k * (1 - t));
        if (t) pull.set(b, (pull.get(b) ?? 0) + k * t);
      }
      const [one, two] = [...pull].sort((a, b) => b[1] - a[1]);
      const { paint, tile } = on;
      colour.setHex(paint.c, THREE.SRGBColorSpace);
      // Spots on bare skin have soft edges.
      if (bare) for (const l of patches) {
        if (apart(l, x, y, z) > cell) continue;
        const k = Math.min(1, Math.max(0, 0.5 - l.far(x, y, z) / (cell * 2)));
        if (k) colour.lerp(spot.setHex(l.paint.c, THREE.SRGBColorSpace), k * k * (3 - 2 * k));
      }
      // A little darker underneath.
      const under = 1 - 0.16 * Math.max(0, -ny);
      return { c: [colour.r * under, colour.g * under, colour.b * under], shine: paint.shine, slot: paint.slot, tile, bone: two ? [one[0], two[0], two[1] / (one[1] + two[1])] : [one[0], one[0], 0] };
    }, { reach: Math.min(2.5, Math.max(0.3, cell * 60)), quick: true });
    this.part(shape);
    this.add(shape);
    if (this.lod < 2) fuzz.forEach((f, i) => this.tufts(shape, f, i));
  }

  /** Fur and bare skin can't share a triangle, because the number of the surface would be mixed on the way. */
  private part(s: Shape) {
    const twins = new Map<number, number>();
    for (let i = 0; i < s.idx.length; i += 3) {
      const tile = Math.max(...[0, 1, 2].map((c) => s.loc[s.idx[i + c] * 4 + 3]));
      for (let c = i; c < i + 3; c++) {
        const v = s.idx[c];
        if (s.loc[v * 4 + 3] === tile) continue;
        let twin = twins.get(v);
        if (twin === undefined) {
          twins.set(v, (twin = points(s)));
          for (const k of LISTS) for (let e = 0; e < SIZES[k]; e++) s[k].push(s[k][v * SIZES[k] + e]);
          s.loc[twin * 4 + 3] = tile;
        }
        s.idx[c] = twin;
      }
    }
  }

  private add(s: Shape) {
    const from = this.pos.length / 3, count = points(s);
    for (const [to, own] of [[this.pos, s.pos], [this.nor, s.nor], [this.col, s.col], [this.mat, s.mat], [this.bones, s.bone], [this.anim, s.anim], [this.idx, s.idx.map((i) => i + from)]]) for (const v of own) to.push(v);
    for (let i = 0; i < count; i++) {
      const g = s.loc[i * 4 + 3] === this.hide ? this.grow : 1;
      this.localY.push(s.pos[i * 3 + 1]);
      this.place.push(s.pos[i * 3] / g, s.pos[i * 3 + 2] / g, s.pos[i * 3 + 1] / g, s.loc[i * 4 + 3]);
      this.face.push(s.nor[i * 3], s.nor[i * 3 + 2], s.nor[i * 3 + 1], s.locN[i * 4 + 3]);
    }
  }

  /** Tufts that grow out of the skin where a random point of it is. They move and are coloured like that point. */
  private tufts(s: Shape, f: Fuzz, seed: number) {
    const r = rng(seed * 71 + 5), total = points(s), count = Math.round(f.count * (this.lod ? 0.3 : 1)), big = this.lod ? 1.7 : 1;
    for (let i = 0; i < count; i++) {
      const v = Math.floor(r() * total), k = r(), jitter = r() - 0.5, turn = r() - 0.5;
      p.fromArray(s.pos, v * 3);
      const here = f.where ? f.where(p.x, p.y, p.z) : 1;
      if (s.loc[v * 4 + 3] !== this.hide || here < 0.05 || here < r() * 0.6 || Math.hypot(Math.abs(p.x) - this.eyes[0][0], p.y - this.eyes[0][1], p.z - this.eyes[0][2]) < this.eyes[1]) continue;
      n.fromArray(s.nor, v * 3);
      w.set(...(f.way?.(p.x, p.y, p.z) ?? [0, -0.35, -1])).normalize();
      w.addScaledVector(n, -w.dot(n));
      if (w.lengthSq() < 0.03) continue;
      side.crossVectors(n, w.normalize()).normalize();
      w.addScaledVector(side, jitter * 0.7).normalize();
      side.crossVectors(n, w).normalize();
      const long = f.long * (0.7 + k * 0.6) * (0.4 + 0.6 * here) * big, wide = f.wide * (0.8 + turn * 0.4) * big, lift = (f.lift ?? 0.25) * long, tone = 0.94 + k * 0.1, tip = 1 + (f.tips ?? 0.14);
      const rows: [t: number, width: number, up: number, tone: number][] = f.round ? [[-0.2, 0.7, -0.04, 0.8], [0.45, 1, 0.75, 1], [0.85, 0.7, 0.95, tip], [1, 0, 0.95, tip]] : [[-0.15, 0.75, -0.1, 0.96], [0.35, 1, 0.6, 1], [1, 0, 1, tip]];
      let before: number[] = [];
      for (const [t, width, up, shade] of rows) {
        const ids = (width ? [-1, 1] : [0]).map((e) => {
          const q = this.pos.length / 3, x = p.x + w.x * t * long + side.x * e * width * wide * 0.5 + n.x * lift * up, y = p.y + w.y * t * long + side.y * e * width * wide * 0.5 + n.y * lift * up, z = p.z + w.z * t * long + side.z * e * width * wide * 0.5 + n.z * lift * up;
          this.pos.push(x, y, z);
          // Lit nearly like the skin below it, a little rounded.
          lit.copy(n).addScaledVector(side, e * 0.45).addScaledVector(w, 0.2).normalize();
          this.nor.push(lit.x, lit.y, lit.z);
          for (let c = 0; c < 3; c++) this.col.push(Math.min(1.4, s.col[v * 4 + c] * tone * shade));
          this.col.push(s.col[v * 4 + 3]);
          for (let c = 0; c < 4; c++) { this.mat.push(s.mat[v * 4 + c]); this.bones.push(s.bone[v * 4 + c]); this.anim.push(0); }
          this.localY.push(y);
          this.place.push(x / this.grow, z / this.grow, y / this.grow, f.round ? TILE.none : this.hide);
          this.face.push(n.x, n.z, n.y, s.locN[v * 4 + 3] * (t < 0 ? 0.9 : 1));
          return q;
        });
        if (before.length === 2) { this.tri(before[0], before[1], ids[ids.length - 1]); if (ids.length === 2) this.tri(before[0], ids[1], ids[0]); }
        before = ids;
      }
    }
  }
}
