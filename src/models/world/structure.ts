import * as THREE from 'three';
import { C, Glow, Slot, type Paint, type PaintSpec } from '../kit/paint';
import { rng } from '../kit/rng';
import type { Lod, Sculpt, V3 } from '../kit/sculpt';
import { Fine } from '../fine/fine';
import { TILE, type TileId } from '../fine/tiles';

/** What the three colours that every copy of a model picks for itself are painted on. */
export interface Surfaces { /** What everything is that has no surface of its own. */ other?: TileId; primary?: TileId; secondary?: TileId; accent?: TileId; /** What its browns, greys and pale sandy colours are, where that isn't wood, stone and nothing special. */ brown?: TileId; grey?: TileId; sand?: TileId }

/** The surfaces of the game's own colours. */
const KNOWN = new Map<number, TileId>([
  ...[C.wood, C.woodDark, C.woodLight].map((c) => [c, TILE.wood] as const), [C.bark, TILE.bark], [C.brick, TILE.clay],
  ...[C.stone, C.stoneDark, C.stoneLight].map((c) => [c, TILE.stone] as const),
  ...[C.leaf, C.leafDark, C.leafLight, C.grass, C.pine].map((c) => [c, TILE.leaf] as const),
]);

/** Most colours are the game's own, a bit lighter or darker, so what something is made of shows in its hue. */
type Look = 'brown' | 'grey' | 'sand' | TileId;
function looksLike(c: number): Look {
  const known = KNOWN.get(c);
  if (known !== undefined) return known;
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), light = (hi + lo) / 510, sat = hi ? (hi - lo) / hi : 0;
  if (sat < 0.17) return light > 0.36 && light < 0.8 ? 'grey' : TILE.none;
  const hue = hi === r ? (((g - b) / (hi - lo)) * 60 + 360) % 360 : hi === g ? 120 + ((b - r) / (hi - lo)) * 60 : 240 + ((r - g) / (hi - lo)) * 60;
  if (hue > 16 && hue < 40 && light > 0.13 && light < 0.63 && sat > 0.25 && sat < 0.72) return 'brown';
  if (hue > 20 && hue < 52 && light >= 0.5 && light < 0.85 && sat < 0.45) return 'sand';
  return TILE.none;
}
const seen = new Map<number, Look>();
const USUAL = { brown: TILE.wood, grey: TILE.stone, sand: TILE.none } as const;

/** Everything in the world that is not a person: the game's own shapes with a surface that suits their colour. */
export class Structure extends Fine {
  private clumps: THREE.Matrix4[] = [];
  private foliage: { clump: number; at: V3; from: number; to: number }[] = [];
  private big: number;

  /** `size` is how large the whole model is in metres: big trees get bigger leaves, and so fewer. */
  constructor(lod: Lod, private made: Surfaces = {}, size = 4, skinned = false) {
    super(lod, skinned);
    this.big = Math.min(2.4, Math.max(1, Math.sqrt(size / 5)));
  }
  override seg(n: number) { return this.lod === 0 ? Math.round(n * 1.4) : super.seg(n); }
  protected override tileFor(p: PaintSpec): TileId {
    if ((p.glow && p.glow !== Glow.bare && p.glow !== Glow.flood) || (p.shine ?? 0) >= 0.4) return TILE.none;
    if (p.slot === Slot.primary) return this.made.primary ?? TILE.none;
    if (p.slot === Slot.secondary) return this.made.secondary ?? TILE.none;
    if (p.slot === Slot.accent) return this.made.accent ?? TILE.none;
    let t = seen.get(p.c);
    if (t === undefined) seen.set(p.c, (t = looksLike(p.c)));
    return (typeof t === 'string' ? (this.made[t] ?? USUAL[t]) : t) || (this.made.other ?? TILE.none);
  }

  /** Every lump on a tree is leaves, whatever its colour. */
  private leafy(paint: Paint) {
    const p = typeof paint === 'number' ? { c: paint } : paint;
    return this.tile === TILE.leaf || this.made.primary === TILE.leaf ? !p.glow : this.tileFor(p) === TILE.leaf;
  }

  /** A lump of leaves gets real ones all over it. */
  override blob(...a: Parameters<Sculpt['blob']>) {
    const [x, y, z, r, paint, o = {}] = a;
    if (o.facet || !this.leafy(paint)) return super.blob(...a);
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r, mean = Math.cbrt(rx * ry * rz);
    const from = this.pos.length / 3;
    this.of(TILE.leaf, () => super.blob(x, y, z, [rx * 0.86, ry * 0.86, rz * 0.86], paint, { ...o, shade: undefined, detail: Math.min(1, o.detail ?? 1) }));
    const deep = this.lod === 0 ? 0.5 : 0.66;
    this.tint(from, (_, h) => deep + 0.12 * h);
    this.clumps.push(this.m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(rx * 0.84, ry * 0.84, rz * 0.84))).invert());
    this.leaves((o.seed ?? 0) * 31 + Math.round((x * 7 + y * 13 + z * 17) * 10), 12.57 * mean * mean, mean, paint, (h, a, k) => {
      const q = Math.sqrt(Math.max(0, 1 - h * h)), n: V3 = [Math.cos(a) * q, h, Math.sin(a) * q], lump = k * (1 + (o.lumps ?? 0.12) * 0.8 * Math.sin(n[0] * 5 + n[2] * 4) * Math.cos(n[1] * 5));
      return { at: [x + n[0] * rx * lump, y + n[1] * ry * lump, z + n[2] * rz * lump], n };
    }, o.shade);
    return this;
  }

  /** Leaves over a surface of so many square metres. `where` gives a place on it for a height from -1 to 1, an angle and how far out. */
  private leaves(seed: number, area: number, size: number, paint: Paint, where: (h: number, a: number, k: number) => { at: V3; n: V3 }, shade: readonly [number, number] = [0.7, 1.08]) {
    const r = rng(seed), long = Math.min(0.3, Math.max(0.09, 0.3 * Math.sqrt(size))) * this.big * (this.lod === 0 ? 1 : 2);
    const count = Math.max(8, Math.round((area * (this.lod === 0 ? 1.05 : 0.85)) / (0.36 * long * long)));
    for (let i = 0; i < count; i++) {
      const h = 1 - (2 * (i + 0.5)) / count;
      if (h < -0.86) continue;
      const k = 0.8 + r() * 0.24, { at, n } = where(h, i * 2.39996 + r() * 0.5, k);
      // Out and down a little, like roof tiles.
      const out = unit([n[0] + (r() - 0.5) * 1.4, n[1] * 0.4 - 0.35 + (r() - 0.5), n[2] + (r() - 0.5) * 1.4]), d = n[0] * out[0] + n[1] * out[1] + n[2] * out[2];
      const up = unit([n[0] - out[0] * d, n[1] - out[1] * d + 0.05, n[2] - out[2] * d]), from = this.pos.length / 3, first = this.idx.length, l = long * (0.8 + r() * 0.4);
      this.of(TILE.leaf, () => this.leaf(at, out, up, unit([n[0], n[1] + 0.35, n[2]]), l, l * 0.64, paint));
      const lightness = (shade[0] + ((shade[1] - shade[0]) * (h + 1)) / 2) * (0.62 + ((k - 0.8) / 0.24) * 0.42) * (0.92 + r() * 0.16) * 1.08;
      this.tint(from, () => lightness);
      const p = new THREE.Vector3(...at).applyMatrix4(this.m);
      this.foliage.push({ clump: this.clumps.length - 1, at: [p.x, p.y, p.z], from: first, to: this.idx.length });
    }
  }

  /** Leaves that ended up deep inside another clump are never seen. */
  private prune() {
    const p = new THREE.Vector3(), hidden = this.foliage.filter((l) => this.clumps.some((c, i) => i !== l.clump && p.set(...l.at).applyMatrix4(c).lengthSq() < 0.94));
    if (!hidden.length) return;
    const idx: number[] = [], old = this.idx, named = new Map<number, number>();
    let next = 0;
    for (const l of [...hidden, { from: old.length, to: 0 }]) { for (let i = next; i < l.from; i++) idx.push(old[i]); next = l.to; }
    for (let i = 0; i < idx.length; i++) { let n = named.get(idx[i]); if (n === undefined) named.set(idx[i], (n = named.size)); idx[i] = n; }
    const kept = [...named.keys()], pick = (list: number[], size: number) => { const out = new Array<number>(kept.length * size); kept.forEach((k, i) => { for (let c = 0; c < size; c++) out[i * size + c] = list[k * size + c]; }); return out; };
    this.idx = idx;
    this.pos = pick(this.pos, 3); this.nor = pick(this.nor, 3); this.localY = pick(this.localY, 1);
    this.col = pick(this.col, 4); this.mat = pick(this.mat, 4); this.anim = pick(this.anim, 4); this.place = pick(this.place, 4); this.face = pick(this.face, 4);
    this.foliage = [];
  }

  override build() { this.prune(); return super.build(); }

  private tint(from: number, by: (i: number, h: number) => number) {
    const n = this.pos.length / 3;
    for (let i = from; i < n; i++) { const k = by(i, this.nor[i * 3 + 1]); for (let c = 0; c < 3; c++) this.col[i * 4 + c] *= k; }
  }
}
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
