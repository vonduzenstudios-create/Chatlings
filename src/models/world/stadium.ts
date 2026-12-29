import { EAST, EAST_BAY, FINISH, FLAME, GATE, WEST, WEST_BAYS } from '../../engine/run/stadium';
import { C, darker, Glow, lighter, lit, metal, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { neon } from './fair';
import { stopwatch } from './track';

/**
 * The Town Stadium: stands under a roof of white petals, two gates over the track, the arch over the line, and the
 * tower where a flame burns out of a giant golden running shoe. The stands come in slices that stand side by side.
 */

const SHELL = 0xfaf6ea, RED = 0xd8492f, GOLD = 0xf0b63c, CONCRETE = 0xd9d3c4, SEATS = [0x2f8f93, 0x3f9fa0, 0xf5ead2, 0xf0913a];
/** The middle of a slice of the curved stand, from the point that it is curved round. */
export const EAST_MIDDLE = 29.4;
/** And of the straight one, along x. */
export const WEST_MIDDLE = 99;

/** So many points along something, from 0 to 1. */
const points = (n: number, at: (t: number) => V3) => Array.from({ length: n }, (_, i) => at(i / (n - 1)));

/** One petal of the roof. It comes out of the ground behind the stand and curls over it, narrow at the foot and pointed in front. `line` is [away from the middle, up]. */
function petal(s: Sculpt, line: readonly V2[], wide: number, spread: (z: number) => number, spine: Paint) {
  const n = line.length - 1;
  const at = (t: number): V2 => {
    const f = Math.min(n - 1e-6, t * n), k = Math.floor(f), u = f - k, [p, q, r, v] = [line[Math.max(0, k - 1)], line[k], line[k + 1], line[Math.min(n, k + 2)]];
    const mix = (i: 0 | 1) => 0.5 * (2 * q[i] + (r[i] - p[i]) * u + (2 * p[i] - 5 * q[i] + 4 * r[i] - v[i]) * u * u + (3 * q[i] - p[i] - 3 * r[i] + v[i]) * u ** 3);
    return [mix(0), mix(1)];
  };
  /** Half as wide as the slice where it matters, and down to a point. */
  const half = (t: number) => (wide / 2) * (t < 0.45 ? 0.42 + 0.58 * Math.sin((t / 0.45) * (Math.PI / 2)) : t < 0.78 ? 1 : Math.sqrt(Math.max(0.0004, 1 - ((t - 0.78) / 0.22) ** 2)));
  const skin = (lift: number) => (u: number, v: number): V3 => {
    const t = v, [z, y] = at(t), k = u * 2 - 1, x = k * half(t) * spread(z);
    // Hollow, like a real petal: the edges hang lower than the middle.
    return [x, y - k * k * (0.35 + 1.15 * Math.sin(Math.min(1, t * 1.15) * Math.PI)) + lift, z];
  };
  s.cloth(8, 18, skin(0), SHELL, { back: lighter(CONCRETE, 0.35) });
  // Its spine shows on both sides, and carries the lamps in front.
  const along = points(s.fine ? 15 : s.mid ? 9 : 6, (t): V3 => { const [z, y] = at(t * 0.985); return [0, y, z]; });
  s.tube(along, along.map((_, i) => 0.42 - 0.24 * (i / along.length)), spine, { seg: 7 });
  if (s.mid) for (const k of [0, 1]) {
    const edge = points(s.fine ? 11 : 6, (t) => skin(0.02)(k, 0.12 + t * 0.87));
    s.tube(edge, 0.09, GOLD, { seg: 5 });
  }
  const [z, y] = at(0.9);
  for (const k of s.mid ? [-1, 0, 1] : [0]) s.box(k * 1.1, y - 0.75, z, s.mid ? 0.8 : 3, 0.28, 0.4, lit(0xfff3cf), { bevel: 0.04 });
}

/** Rows of seats, as steps. `row` gives the middle of a row and its height. */
function terrace(s: Sculpt, rows: number, row: (i: number) => V2, deep: number, wide: (z: number) => number, out: 1 | -1, from: number) {
  for (let i = 0; i < rows; i++) {
    const [z, y] = row(i), w = wide(z);
    s.box(0, from, z, w, y - from, deep + 0.02, i % 2 ? CONCRETE : lighter(CONCRETE, 0.12), { bevel: 0 });
    // From afar only every other row, twice as high.
    if (s.lod === 2 && i % 2) continue;
    s.box(0, y, z + out * deep * 0.32, w, s.lod === 2 ? 0.45 : 0.3, 0.28, SEATS[Math.floor(i / 3) % 4], { bevel: 0 });
  }
}

/** One slice of the curved stand. It faces -z: the track is that way. */
export function stadiumBay(s: Sculpt) {
  const M = EAST_MIDDLE, wide = (z: number) => (z + M) * EAST_BAY + 0.02, { lower, upper, wall, back } = EAST;
  const slab = (r0: number, r1: number, y0: number, y1: number, paint: Paint) => s.box(0, y0, (r0 + r1) / 2 - M, wide((r0 + r1) / 2 - M), y1 - y0, r1 - r0, paint, { bevel: 0 });
  // The wall in front is low, so that people and cameras see over it.
  slab(wall, wall + 0.36, 0, 1.28, RED);
  slab(wall - 0.06, wall + 0.42, 1.28, 1.42, C.white);
  if (s.mid) for (const k of [-1, 1]) s.box(k * 0.9, 0.36, wall - M - 0.03, 0.9, 0.5, 0.05, C.white, { bevel: 0, lean: [0.25, 0] });
  terrace(s, lower.rows, (i) => [lower.r + i * lower.deep - M, lower.y + i * lower.rise], lower.deep, wide, 1, 0);
  const r2 = lower.r + (lower.rows - 0.5) * lower.deep, deck = lower.y + (lower.rows - 1) * lower.rise;
  // The passage between the tiers, with light in its doorways.
  slab(r2, back - 1, 0, deck, darker(CONCRETE, 0.06));
  slab(31.7, back - 1, deck, upper.y, darker(CONCRETE, 0.18));
  for (const k of s.mid ? [-0.27, 0.27] : []) s.box(k * wide(31.7 - M), deck, 31.7 - M - 0.02, 1.7, 2.2, 0.06, lit(0xffcf87), { bevel: 0 });
  slab(31.5, 31.8, upper.y - 0.55, upper.y + 0.95, RED);
  if (s.mid) slab(31.44, 31.86, upper.y + 0.95, upper.y + 1.06, C.white);
  terrace(s, upper.rows, (i) => [upper.r + i * upper.deep - M, upper.y + i * upper.rise], upper.deep, wide, 1, upper.y - 0.4);
  // The outer wall: tall windows over an open arcade.
  const top = upper.y + upper.rows * upper.rise + 1.4;
  slab(back - 1.3, back - 0.7, upper.y - 0.6, top, CONCRETE);
  slab(back - 0.8, back, deck + 1.4, top - 0.6, 0xf1e8d6);
  for (const k of [-0.36, 0.36]) s.box(k * wide(back - M), 0, back - 0.5 - M, 0.9, deck + 1.6, 1, 0xf1e8d6, { bevel: s.fine ? 0.06 : 0 });
  if (s.mid) for (const k of [-0.32, 0, 0.32]) s.box(k * wide(back - M), deck + 2.6, back + 0.01 - M, 1.25, top - deck - 4.4, 0.08, { c: 0x9fc4cc, glow: Glow.window, shine: 0.4 }, { bevel: 0 });
  slab(back - 1, back + 0.1, deck + 1.1, deck + 1.55, RED);
  const roof: V2[] = [[back + 1.5, -0.6], [back + 2, 7], [back + 1.4, 15], [36.5, 23], [30, 25.5], [EAST.roof.r0, EAST.roof.y0 + 1.6]];
  petal(s, roof.map(([r, y]): V2 => [r - M, y]), EAST_BAY, (z) => z + M, RED);
}

/** The stairs up the middle of a slice, over its seats. */
export function stadiumStairs(s: Sculpt) {
  for (const { r, rows, deep, rise, y } of [EAST.lower, EAST.upper]) for (let i = 0; i < rows; i++) {
    if (s.lod === 2) { s.box(0, y + i * rise, r + i * deep - EAST_MIDDLE, 1.3, 0.33, deep, C.white, { bevel: 0 }); continue; }
    s.box(0, y + i * rise - 0.02, r + (i + 0.26) * deep - EAST_MIDDLE, 1.3, rise * 0.62, deep * 0.5, C.white, { bevel: 0 });
  }
}

/** What closes the curved stand at either end: its outline as a wall, with a flag on it. */
export function stadiumEnd(s: Sculpt) {
  const { lower, upper, wall, back } = EAST, M = EAST_MIDDLE, deck = lower.y + (lower.rows - 1) * lower.rise;
  const outline: V2[] = [[wall, 0], [wall, 1.6], [lower.r - 0.5, 2.3], [31.4, deck + 1.1], [31.4, upper.y + 1.2], [upper.r, upper.y + 1.2], [back - 0.6, upper.y + upper.rows * upper.rise + 1.6], [back, upper.y + upper.rows * upper.rise + 1.6], [back, 0]];
  s.at(0, 0, 0, () => {
    s.slab(0, 0, 0, outline.map(([r, y]): V2 => [r - M, y]), 0.6, 0xf1e8d6, { bevel: 0.05 });
    if (!s.mid) return;
    // A stripe that climbs with the seats.
    for (const z of [-0.33, 0.33]) s.slab(0, 0, z, [[wall + 0.5 - M, 0.5], [31.2 - M, deck - 1], [back - M, deck + 3.2], [back - M, deck + 1.6], [31.2 - M, deck - 2.6], [wall + 4 - M, 0.5]], 0.05, RED, { bevel: 0 });
  }, { ry: -Math.PI / 2 });
  for (const z of [wall + 1 - M, 31.4 - M]) flag(s, 0, z < -5 ? 2.2 : upper.y + 1, z, 5.5, z < -5 ? GOLD : RED);
}

/** One slice of the straight stand. The track is at +z. */
export function stadiumWest(s: Sculpt) {
  const w = (WEST.z1 - WEST.z0) / WEST_BAYS + 0.02, { rows, deep, rise, y } = WEST, front = WEST.front - WEST_MIDDLE, back = WEST.back - WEST_MIDDLE, wide = () => w;
  const slab = (z0: number, z1: number, y0: number, y1: number, paint: Paint) => s.box(0, y0, (z0 + z1) / 2, w, y1 - y0, z1 - z0, paint, { bevel: 0 });
  slab(front - 0.05, front + 0.25, 0, 1.1, RED);
  slab(front - 0.1, front + 0.3, 1.1, 1.22, C.white);
  if (s.mid) for (const k of [-1, 0, 1]) s.box(k * 2.2, 0.3, front + 0.27, 1, 0.5, 0.05, C.white, { bevel: 0, lean: [0.25, 0] });
  terrace(s, rows, (i) => [front - 0.55 - i * deep, y + i * rise], deep, wide, -1, 0);
  const top = WEST.eaves - 0.6, high = y + (rows - 1) * rise;
  slab(back, back + 0.55, 0, top, 0xf1e8d6);
  slab(back - 0.12, back, high - 0.2, high + 0.25, RED);
  if (s.mid) for (const k of [-1, 0, 1]) {
    s.box(k * 2.2, high + 1.1, back - 0.03, 1.1, 1.9, 0.08, { c: 0x9fc4cc, glow: Glow.window, shine: 0.4 }, { bevel: 0 });
    s.box(k * 2.2, 0, back - 0.03, 1.25, 2.5, 0.08, k ? darker(CONCRETE, 0.25) : lit(0xffcf87), { bevel: 0 });
  }
  petal(s, [[back - 0.5, -0.5], [back - 0.95, 5], [back - 0.3, 10.4], [0, WEST.top - 0.1], [front + 0.4, WEST.eaves + 2.3], [front + 1.6, WEST.eaves + 1.3]], w, () => 1, C.teal);
}
export function stadiumWestStairs(s: Sculpt) {
  const { rows, deep, rise, y } = WEST, front = WEST.front - WEST_MIDDLE;
  for (let i = 0; i < rows; i++) s.box(0, y + i * rise - 0.02, front - 0.55 - (i + 0.26) * deep, 1.3, rise * 0.62, deep * 0.5, C.white, { bevel: 0 });
}
export function stadiumWestEnd(s: Sculpt) {
  const { rows, deep, rise, y } = WEST, front = WEST.front - WEST_MIDDLE, back = WEST.back - WEST_MIDDLE, high = y + rows * rise;
  s.at(0, 0, 0, () => s.slab(0, 0, 0, [[front + 0.25, 0], [front + 0.25, 1.5], [front - 0.2, 2], [front - rows * deep, high + 1.1], [front - rows * deep, WEST.eaves - 0.6], [back, WEST.eaves - 0.6], [back, 0]], 0.5, 0xf1e8d6, { bevel: 0.05 }), { ry: -Math.PI / 2 });
  flag(s, 0, 1.6, front - 0.1, 5, GOLD);
}

function flag(s: Sculpt, x: number, y: number, z: number, h: number, paint: Paint, wide = 2) {
  s.cyl(x, y, z, 0.07, 0.05, h, C.white, { seg: 6 });
  s.ball(x, y + h, z, 0.13, GOLD, { seg: 6 });
  s.moving(Motion.flag, [x, y + h - 0.8, z], () => s.slab(x, y + h - 0.8, z, [[0.05, 0.6], [wide, 0.45], [wide * 0.72, 0], [wide, -0.45], [0.05, -0.6]], 0.03, paint, { bevel: 0 }));
}

/** A gate over the track: two towers, 13 m apart, and a bow between them with the name on it. The track runs along z. */
export function stadiumGate(s: Sculpt) {
  const { half: X, tower: w, under, h } = GATE;
  s.both(() => {
    s.box(X, 0, 0, w, 0.9, w, C.stoneLight, { bevel: 0.08 });
    s.box(X, 0.9, 0, w - 0.4, h - 3.2, w - 0.4, SHELL, { taper: 0.82, bevel: 0.12 });
    // Three stripes round it, for gold, silver and bronze.
    for (const [y, c] of [[2.6, RED], [3.5, GOLD], [4.4, C.teal]] as const) s.box(X, y, 0, (w - 0.4) * (1 - ((y - 0.9) / (h - 3.2)) * 0.18) + 0.06, 0.5, (w - 0.4) * (1 - ((y - 0.9) / (h - 3.2)) * 0.18) + 0.06, c, { bevel: 0.03 });
    s.box(X, h - 2.3, 0, w - 0.1, 0.5, w - 0.1, GOLD, { bevel: 0.08 });
    s.cyl(X, h - 1.8, 0, 1, 1.5, 1.2, C.white, { seg: 14 });
    s.ball(X, h - 0.2, 0, 1.05, lit(0xffd98c), { seg: 12 });
    if (s.mid) for (const side of [-1, 1]) {
      // A door in each, the size of a person.
      s.box(X, 0.9, side * (w / 2 - 0.2), 1.05, 2.1, 0.16, C.woodDark, { bevel: 0.03 });
      s.ball(X + 0.95, 2.5, side * (w / 2 - 0.12), 0.14, lit(C.lampLight), { seg: 6 });
    }
    flag(s, X, h + 0.4, 0, 5, RED, 2.6);
  });
  // The bow.
  const n = s.fine ? 18 : s.mid ? 12 : 8, bow = (x: number) => 2.9 * (1 - (x / X) ** 2), xs = Array.from({ length: n + 1 }, (_, i) => -X + 1.2 + (i / n) * (X * 2 - 2.4));
  s.slab(0, under, 0, [...xs.map((x): V2 => [x, bow(x) * 0.45]), ...[...xs].reverse().map((x): V2 => [x, 1.9 + bow(x)])], 0.9, C.navy, { bevel: 0.06 });
  for (const f of [0.45, 1]) s.tube(xs.map((x): V3 => [x, under + (f === 1 ? 1.9 : 0) + bow(x) * f, 0]), 0.24, GOLD, { seg: 7 });
  for (const ry of [0, Math.PI]) s.at(0, 0, 0, () => {
    neon(s, 'TOWN STADIUM', 0, under + 0.75, 0.52, 1.25, () => lit(0xfff0c8, Glow.always), 1.9);
  }, { ry });
}

/** The arch over the start and the finish: 10.4 m free between its posts, and a board on both sides that engine/view/stadium.ts writes on. */
export function finishArch(s: Sculpt) {
  const X = FINISH.post, top = FINISH.under, { w, h } = FINISH.board;
  s.both(() => {
    s.cyl(X, 0, 0, 0.75, 0.62, 0.7, C.stoneLight, { seg: 14 });
    for (let i = 0; i < 9; i++) s.cyl(X, 0.7 + i * 0.6, 0, 0.27, 0.27, 0.6, i % 2 ? C.white : RED, { seg: 12, bevel: 0 });
    s.cyl(X, top + 0.1, 0, 0.42, 0.42, h + 0.5, GOLD, { seg: 12 });
    s.ball(X, top + h + 0.95, 0, 0.5, GOLD, { seg: 12 });
    flag(s, X, top + h + 1.3, 0, 3.4, C.teal, 1.7);
  });
  s.box(0, top, 0, w + 0.5, h + 0.5, 0.62, C.navy, { bevel: 0.08 });
  // Chequered along its foot, and lamps along its top.
  const n = 26, c = (w + 0.4) / n;
  if (s.mid) for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) s.box((i - (n - 1) / 2) * c, top - 0.7 + j * 0.36, 0, c, 0.36, 0.3, (i + j) % 2 ? C.ink : C.white, { bevel: 0 });
  else s.box(0, top - 0.7, 0, w + 0.4, 0.72, 0.3, C.stone, { bevel: 0 });
  for (let i = 0; i < (s.mid ? 11 : 4); i++) for (const z of [-0.36, 0.36]) s.ball(-w / 2 + 0.3 + (i / (s.mid ? 10 : 3)) * (w - 0.6), top + h + 0.42, z, 0.12, lit(C.lampLight), { seg: 6 });
  // The stopwatch, as tall as a house.
  s.box(0, top + h + 0.4, 0, 2.6, 0.5, 1.1, C.woodDark, { bevel: 0.06 });
  s.at(0, top + h + 2.9, 0, () => stopwatch(s), { s: 2.5 });
}

/** The tower with the flame: a white column with a running track that winds round it, and a golden shoe with wings on top. The toe points at +z. */
export function flameTower(s: Sculpt) {
  const top = 27.5, at = (t: number) => 2.35 - 1.05 * t ** 0.8;
  s.cyl(0, 0, 0, FLAME.half, FLAME.half - 0.2, 0.5, C.stoneLight, { seg: 24 });
  s.cyl(0, 0.5, 0, FLAME.half - 0.6, FLAME.half - 0.8, 0.5, C.stoneLight, { seg: 24 });
  s.lathe(0, 1, 0, Array.from({ length: 9 }, (_, i): V2 => [at(i / 8) + (i ? 0 : 0.5), (i / 8) * top]), SHELL, { seg: 20, smooth: true });
  // The track up it, with runners' lanes. Four times round.
  const turns = 4, n = s.fine ? 96 : s.mid ? 48 : 24;
  const ramp = (t: number, r: number, up: number): V3 => { const a = t * turns * Math.PI * 2, far = at(Math.min(1, 0.04 + t * 0.92)) + r; return [Math.sin(a) * far, 1.8 + t * (top - 2.6) + up, Math.cos(a) * far]; };
  for (const [r0, r1, up, paint] of [[-0.1, 1.05, 0, RED], [0.42, 0.52, 0.02, C.white]] as const) s.cloth(n, 1, (u, v) => ramp(u, r0 + (r1 - r0) * v, up), paint);
  s.tube(Array.from({ length: n + 1 }, (_, i) => ramp(i / n, 1.05, 0.02)), 0.1, C.white, { seg: 5 });
  if (s.mid) {
    s.box(0, 1, at(0) + 0.35, 1.15, 2.3, 0.4, C.woodDark, { bevel: 0.04 });
    for (const k of [-1, 1]) s.ball(k * 0.95, 2.7, at(0) + 0.5, 0.16, lit(C.lampLight), { seg: 8 });
    for (let i = 0; i < 7; i++) { const t = (i + 0.7) / 7.4, a = t * 9; s.at(0, 1 + t * top, 0, () => s.box(0, 0, at(t) + 0.02, 0.5, 1, 0.08, { c: 0x9fc4cc, glow: Glow.window, shine: 0.4 }, { bevel: 0 }), { ry: a }); }
  }
  // A crown of laurel under the shoe.
  s.cyl(0, top + 0.8, 0, 1.4, 2.7, 1.2, GOLD, { seg: 20 });
  s.cyl(0, top + 2, 0, 2.9, 2.9, 0.3, C.white, { seg: 20 });
  s.at(0, top + 2.2, 0, () => shoe(s), { rx: -0.13 });
}

/** A running shoe, 12 m long, with a wing on either side. Its toe points at +z, and the flame comes out where an ankle would go in. */
function shoe(s: Sculpt) {
  const gold = metal(0xf4bd3b, 0.75), deep = metal(0xd99a24, 0.6);
  // The sole, wider in front, and turned up at the toe.
  const sole = (grow: number): V2[] => [[-1.45, -4.6], [-1.25, -1], [-1.85, 2.6], [-1.6, 5], [0, 6.1], [1.6, 5], [1.85, 2.6], [1.25, -1], [1.45, -4.6], [0, -5.4]].map(([x, z]): V2 => [x * grow, z * grow * 0.99]);
  s.at(0, 0.45, 0, () => s.slab(0, 0, 0, sole(1.06), 0.55, C.white, { bevel: 0.16, smooth: true }), { rx: Math.PI / 2 });
  s.at(0, 0.95, 0, () => s.slab(0, 0, 0, sole(1.02), 0.5, RED, { bevel: 0.12, smooth: true }), { rx: Math.PI / 2 });
  if (s.mid) for (let i = 0; i < 9; i++) s.box(0, -0.02, -4.4 + i * 1.1, 2.7, 0.3, 0.5, C.white, { bevel: 0.05 });
  // The upper: low over the toes, high at the heel.
  s.tube([[0, 1.75, 4.7], [0, 2.1, 3.2], [0, 2.6, 1.4], [0, 3.15, -0.6], [0, 3.3, -2.6], [0, 3, -3.9]], [1.05, 1.5, 1.6, 1.85, 1.95, 1.55], gold, { seg: 18, smooth: 16 });
  s.ball(0, 1.75, 4.5, [1.55, 1.1, 1.35], deep, { seg: 16 });
  // Where the foot goes in.
  s.lathe(0, 3.2, -2.6, [[1.95, 0], [1.75, 1.8], [1.95, 3.2], [2.1, 3.5], [1.7, 3.55], [1.45, 2.6], [0, 2.4]], gold, { seg: 20, smooth: true });
  s.tube(Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [Math.sin(a) * 2, 6.7, -2.6 + Math.cos(a) * 2]; }), 0.28, RED, { seg: 7, closed: true });
  s.cyl(0, 5.75, -2.6, 1.55, 1.55, 0.12, lit(0xff9a3d, Glow.always), { seg: 16 });
  // Laces, and a bow.
  if (s.mid) for (let i = 0; i < 5; i++) { const z = 3.3 - i * 0.95, y = 3.35 + i * 0.36; s.tube([[-1.15, y - 0.35, z], [0, y + 0.35, z - 0.1], [1.15, y - 0.35, z]], 0.16, C.white, { seg: 6, smooth: 6 }); }
  s.both(() => {
    s.tube([[0.1, 5.25, -0.35], [1.2, 6, 0.2], [1.5, 5.2, 0.5], [0.2, 5.05, -0.1]], 0.17, C.white, { seg: 6, smooth: 8 });
    // A star on the side.
    s.at(1.86, 2.9, 0.6, () => s.slab(0, 0, 0, Array.from({ length: 10 }, (_, i): V2 => { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.42 : 1; return [Math.sin(a) * r, Math.cos(a) * r]; }), 0.35, C.white, { bevel: 0.05 }), { ry: Math.PI / 2, rx: -0.08 });
    // The wing: feathers in three rows, the longest on top.
    s.at(1.75, 3.9, -2.4, () => {
      for (let row = 0; row < (s.mid ? 3 : 2); row++) for (let i = 0; i < 5 - row; i++) {
        const long = (6.4 - i * 0.85) * (1 - row * 0.27), up = 1.05 - i * 0.24 - row * 0.05;
        s.at(row * 0.14, i * -0.18, 0, () => s.slab(0, 0, 0, [[0, -0.34], [long * 0.55, -0.5], [long * 0.92, -0.28], [long, 0.12], [long * 0.7, 0.42], [0, 0.4]], 0.2, row ? (row === 1 ? 0xffe9b0 : gold) : C.white, { bevel: 0.05 }), { ry: Math.PI / 2 - 0.8, rz: up });
      }
      s.ball(0, -0.1, 0, [0.5, 0.95, 0.95], gold, { seg: 12 });
    });
  });
}
