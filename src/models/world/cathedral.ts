import { TILE } from '../fine/tiles';
import { C, darker, lighter, lit, metal, mix, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';

/**
 * The Harvest Cathedral: a ruin in the middle of the fields. Two rows of pillars with pointed arches, what is left of the wall over
 * them, a front between two towers of which one wears a scarecrow's hat, and a wall with a huge round window. Most of it comes in
 * bays of 9 m that repeat. How they are put together is in src/engine/sim/places/crowField.ts.
 */

const STONE = 0xf2dcae, PALE = 0xfff2d6, SHADE = 0xd2b684, DARK = 0x9a8260, MOSS = 0x86a04e, IVY = 0x4f8a48, THATCH = 0xc99a45, BAND = 0x8f3f38, PUMPKIN = 0xf09a3a;
/** Half the thickness of the walls over the pillars. */
const THICK = 0.8;
const STONES = [PALE, SHADE, mix(STONE, SHADE, 0.5), mix(STONE, PALE, 0.5), mix(STONE, MOSS, 0.3)];

/** A pointed arch `a` wide to either side, from its left foot over the top to its right foot. `n` steps a side. */
function pointed(a: number, n: number, y = 0, x = 0): V2[] {
  const left: V2[] = Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI - (i / n) * (Math.PI / 3); return [x + a + 2 * a * Math.cos(t), y + 2 * a * Math.sin(t)]; });
  return [...left, ...left.slice(0, -1).reverse().map(([px, py]): V2 => [2 * x - px, py])];
}
/** How high such an arch is. */
const APEX = Math.sqrt(3);
const steps = (s: Sculpt, n: number) => (s.fine ? n : s.mid ? Math.ceil(n / 2) : 3);

/** Single stones that stand out of a wall a little, on both sides of it. `on` says where there is wall. */
function stones(s: Sculpt, seed: number, many: number, x0: number, x1: number, y0: number, y1: number, z: number, on: (x: number, y: number) => boolean = () => true, faces: readonly number[] = [1, -1], big = 1) {
  if (!s.mid) return;
  const r = rng(seed);
  for (let i = 0; i < (s.fine ? many : many / 2.5); i++) {
    const w = (0.7 + r() * 0.7) * big, tall = 0.46 * big, course = 0.5 * big, y = y0 + Math.floor((r() * (y1 - y0)) / course) * course, x = x0 + w / 2 + r() * (x1 - x0 - w), c = r.pick(STONES), face = r.pick(faces);
    if (on(x - w / 2, y) && on(x + w / 2, y) && on(x - w / 2, y + tall) && on(x + w / 2, y + tall)) s.box(x, y, face * z, w, tall, 0.1 * big, c, { bevel: 0 });
  }
}

/** A border of stones along a pointed arch, by turns light and dark, on both sides of a wall. */
function border(s: Sculpt, a: number, y: number, z: number, wide: number, from = 0, to = 1, x = 0, small = false) {
  if (!s.mid && small) return;
  if (!s.mid) { for (const f of [1, -1]) s.tube(pointed(a + wide / 2, 2, y, x).map(([px, py]): V3 => [px, py, f * z]), wide / 2, PALE, { seg: 4, caps: 'none' }); return; }
  const n = Math.max(4, Math.round((a * 2.1) / 0.62)), turn = Math.PI / 3;
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n, whole = side < 0 ? k / 2 : 1 - k / 2;
    if (whole < from || whole > to) continue;
    const t = k * turn, R = 2 * a + wide / 2, px = x + side * (-a + R * Math.cos(t)), py = y + R * Math.sin(t);
    for (const f of s.fine && !small ? [1, -1] : [0]) s.at(px, py, f * z, () => s.box(0, 0, 0, wide, (R * turn) / n - 0.04, f ? 0.3 : z * 2 + 0.28, i % 2 ? PALE : SHADE, { centre: true, bevel: s.fine && !small ? 0.04 : 0 }), { rz: side * t });
  }
}

/** Leaves that climb up something, in tufts. */
function ivy(s: Sculpt, seed: number, many: number, at: (r: () => number) => V3, size = 0.45) {
  const r = rng(seed), leaves = s.fine ? 4 : s.mid ? 2 : 1, round = s.fine && size < 0.7;
  for (let i = 0; i < (s.mid ? many : many / 2); i++) {
    const [x, y, z] = at(r), c = r.pick([IVY, IVY, mix(IVY, MOSS, 0.5), darker(IVY, 0.12)]);
    for (let q = 0; q < leaves; q++) {
      const k = size * (0.55 + r() * 0.45) * (s.fine ? 0.95 : s.mid ? 1.25 : 1.7), far = q ? size * 1.5 : 0;
      s.of(TILE.leaf, () => s.blob(x + (r() - 0.5) * far, y - r() * far * 1.4, z + (r() - 0.5) * far * 0.3, [k, k * 0.9, k * 0.5], q % 2 ? lighter(c, 0.08) : c, { seed: seed + i * 7 + q, detail: round ? 1 : 0, shade: [0.68, 1.12] }));
    }
  }
}

/** A knob in the shape of a pumpkin, as other churches have crosses. */
function finial(s: Sculpt, x: number, y: number, z: number, k: number, c: number = PALE) {
  s.cyl(x, y - 0.1 * k, z, 0.16 * k, 0.12 * k, 0.4 * k, SHADE, { seg: 6 });
  if (s.mid) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; s.ball(x + Math.sin(a) * 0.2 * k, y + 0.55 * k, z + Math.cos(a) * 0.2 * k, [0.22 * k, 0.3 * k, 0.22 * k], i % 2 ? c : darker(c, 0.08), { seg: 7 }); }
  else s.ball(x, y + 0.55 * k, z, [0.4 * k, 0.3 * k, 0.4 * k], c, { seg: 8 });
  s.cyl(x, y + 0.8 * k, z, 0.06 * k, 0.04 * k, 0.28 * k, C.leafDark, { seg: 5 });
}

/** A square little spire, on top of whatever is at y. */
function pinnacle(s: Sculpt, x: number, y: number, z: number, w: number, h: number) {
  s.box(x, y, z, w, h * 0.36, w, STONE, { bevel: 0.05 });
  s.box(x, y + h * 0.36, z, w * 1.25, h * 0.05, w * 1.25, PALE, { bevel: 0.04 });
  s.cyl(x, y + h * 0.41, z, w * 0.62, 0.08, h * 0.5, SHADE, { seg: 4 * (s.lod === 0 ? 1 : s.lod === 1 ? 2 : 3) });
  if (s.fine) for (let i = 0; i < 3; i++) for (const k of [-1, 1]) { const at = 1 - i * 0.27; s.ball(x + k * w * 0.5 * at, y + h * (0.47 + i * 0.13), z, 0.1, PALE, { seg: 6 }); s.ball(x, y + h * (0.47 + i * 0.13), z + k * w * 0.5 * at, 0.1, PALE, { seg: 6 }); }
  finial(s, x, y + h * 0.9, z, w * 0.8);
}

// --- What repeats down the sides ---------------------------------------------

/** A bundle of columns, 9 m to the top of its capital. Variant 1 is overgrown, and 2 has lost a piece. */
export function cathedralPier(s: Sculpt, v: number) {
  s.cyl(0, 0, 0, 1.42, 1.36, 0.45, SHADE, { seg: 8, bevel: 0.08 });
  s.cyl(0, 0.45, 0, 1.2, 1.02, 0.4, PALE, { seg: 8, bevel: 0.08 });
  s.cyl(0, 0.8, 0, 0.82, 0.8, 7.4, STONE, { seg: 12, bevel: 0, shade: [0.74, 1.04] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2, x = Math.sin(a) * 0.8, z = Math.cos(a) * 0.8, short = v === 2 && i === 1;
    s.cyl(x, 0.8, z, 0.3, 0.27, short ? 4.6 : 7.3, PALE, { seg: 8, bevel: 0.02, shade: [0.78, 1.04] });
    if (s.mid) for (const y of [0.85, 4.2]) s.cyl(x, y, z, 0.37, 0.37, 0.2, SHADE, { seg: 8, bevel: 0.04 });
  }
  // A capital of leaves, with ears of wheat between them.
  s.lathe(0, 8, 0, [[1, 0], [1.05, 0.14], [0.96, 0.24], [1.02, 0.4], [1.34, 0.76], [1.34, 0.98], [0, 1]], PALE, { seg: 8 });
  if (s.mid) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; s.ball(Math.sin(a) * 1.12, 8.45, Math.cos(a) * 1.12, [0.2, 0.36, 0.2], i % 2 ? SHADE : THATCH, { seg: 5 }); }
  if (v === 1) ivy(s, 5, 26, (r) => { const y = r() ** 1.5 * 7.6, a = r() * 6.3; return [Math.sin(a) * 1.02, y + 0.3, Math.cos(a) * 1.02]; });
  if (v === 2) s.blob(0.3, 0.6, 1.5, [0.6, 0.4, 0.5], STONE, { facet: true, detail: 1, seed: 4 });
}

/** The inside of an arch over one bay. */
const OPEN = 3.4;
/** How far up the edge of the arch the wall begins, at some distance from the middle of the bay. */
const archAt = (x: number, a = OPEN) => (Math.abs(x) >= a ? 0 : Math.sqrt(Math.max(0, 4 * a * a - (Math.abs(x) + a) ** 2)));

/** From capital to capital, with the wall over it up to a ledge. The origin is on top of the capitals. */
export function cathedralArch(s: Sculpt, v: number) {
  const arc = pointed(OPEN, steps(s, 9));
  s.slab(0, 0, 0, [...arc, [4.5, 0], [4.5, 8], [-4.5, 8], [-4.5, 0]], THICK * 2, STONE, { bevel: 0.05, shade: [0.84, 1.03] });
  border(s, OPEN, 0, THICK, 0.62);
  s.box(0, 8, 0, 9, 0.24, 2.05, SHADE, { bevel: 0.04 });
  s.box(0, 8.22, 0, 9, 0.2, 2.3, PALE, { bevel: 0.05 });
  // A blind arcade under the ledge.
  if (s.mid) for (let i = 0; i < 5; i++) for (const f of [1, -1]) { const x = -3.6 + i * 1.8; if (archAt(x, OPEN) < 6.2 || Math.abs(x) > 3) s.at(x, 6.75, f * THICK, () => { s.box(0, 0, 0, 0.86, 0.55, 0.12, DARK, { bevel: 0.02 }); s.slab(0, 0.55, 0, [[-0.43, 0], ...pointed(0.43, 3).slice(1, -1), [0.43, 0]], 0.12, DARK, { bevel: 0.02 }); }); }
  stones(s, v * 13 + 3, 30, -4.4, 4.4, 0.1, 6.2, THICK, (x, y) => y > archAt(x) + 0.75 || Math.abs(x) > OPEN + 0.65);
  if (v === 1) ivy(s, 11, 30, (r) => { const x = -4.3 + r() * 3.2; return [x, 8.5 - r() * (2 + (x < -3 ? 4 : 0)), (r() < 0.5 ? -1 : 1) * (THICK + 0.1)]; });
  if (v === 2) ivy(s, 17, 14, (r) => [-1 + r() * 5, 8.5 + r() * 0.1, (r() - 0.5) * 1.6], 0.4);
}

/** Half of that. What was on the +x side lies on the ground. The origin is on top of the capitals. */
export function cathedralArchBroken(s: Sculpt, v: number) {
  const arc = pointed(OPEN, steps(s, 9)), half = arc.slice(0, Math.ceil(arc.length * 0.42)), [ex, ey] = half.at(-1)!;
  const edge: V2[] = [[ex + 0.55, ey + 0.4], [ex + 0.35, ey + 1.1], [ex - 0.4, ey + 1.2], [ex - 0.35, ey + 1.9], [ex - 1.2, ey + 2], [ex - 1.25, 7.4], [-3, 7.5], [-3.05, 8], [-4.5, 8]].map(([x, y]): V2 => [Math.max(-4.4, x), Math.min(8.2, y)]);
  s.slab(0, 0, 0, [...half, ...edge.slice(0, -1), [-4.5, 8], [-4.5, 0]], THICK * 2, STONE, { bevel: 0.06, shade: [0.84, 1.03] });
  border(s, OPEN, 0, THICK, 0.62, 0, 0.42);
  s.box(-3.8, 8, 0, 1.4, 0.4, 2.2, PALE, { bevel: 0.06 });
  // The other foot of it.
  s.slab(0, 0, 0, [[4.5, 0], [4.5, 2.6], [4.1, 2.5], [4, 1.9], [3.62, 1.8], [3.4, 1.1], [OPEN, 0]], THICK * 2, STONE, { bevel: 0.06 });
  stones(s, v * 7 + 29, 14, -4.4, -1, 0.1, 6.5, THICK, (x, y) => y > archAt(x) + 0.75 && y < 5.4 && x < ex - 0.4);
  ivy(s, 23 + v, 12, (r) => [-4.3 + r() * 2.6, 8.4 - r() * 3 * r(), (r() < 0.5 ? -1 : 1) * (THICK + 0.05)], 0.4);
}

/** What is left on the ground of a wall that came down. */
export function cathedralRubble(s: Sculpt, v: number) {
  const r = rng(v * 31 + 8);
  for (let i = 0; i < (s.mid ? 9 : 5); i++) {
    const a = r() * 6.3, d = r() * 1.7, k = 0.35 + r() * 0.55;
    s.at(Math.sin(a) * d, k * 0.35, Math.cos(a) * d * 0.7, () => s.box(0, 0, 0, k * 1.7, k, k * 1.1, r.pick(STONES), { centre: true, bevel: 0.07 }), { ry: r() * 6, rz: (r() - 0.5) * 0.7, rx: (r() - 0.5) * 0.4 });
  }
  // One stone of an arch still has its edge.
  s.at(0.4, 0.7, 0.2, () => s.cyl(0, -0.7, 0, 0.3, 0.3, 1.5, PALE, { seg: 8 }), { rz: 1.2, ry: v });
  ivy(s, 41 + v, 5, (q) => [(q() - 0.5) * 3, 0.2, (q() - 0.5) * 2], 0.4);
}

/** Panes that somebody has forgotten to break. */
const PANES = [0xe5573f, 0xf2a93b, 0x3f86c9, 0x5fb07a, 0x8a5bc0];

/** A pointed window with a stone in the middle and a ring on top. `left` is the share of its glass that is still in it. */
function tracery(s: Sculpt, a: number, y: number, tall: number, z: number, left: number, seed: number) {
  const r = rng(seed), top = y + tall, ring = a * 0.42;
  const bar = 0.17;
  s.box(0, y, z, bar * 1.6, tall + a * 0.12, 0.3, PALE, { bevel: 0.03 });
  const at = top + a * 0.86;
  s.tube(Array.from({ length: s.fine ? 14 : 8 }, (_, i, l = s.fine ? 14 : 8): V3 => [Math.sin((i / l) * Math.PI * 2) * ring, at + Math.cos((i / l) * Math.PI * 2) * ring, z]), bar, PALE, { closed: true, seg: 6 });
  for (const k of [-1, 1]) s.tube(pointed(a / 2, s.fine ? 5 : 3, top - a * 0.3, (k * a) / 2).map(([px, py]): V3 => [px, py, z]), bar * 0.8, PALE, { seg: 6, caps: 'flat' });
  if (!s.mid || !left) return;
  for (const k of [-1, 1]) for (let i = 0; i < 6; i++) if (r() < left) s.box((k * a) / 2 + (i % 2 ? 1 : -1) * a * 0.22, y + 0.1 + Math.floor(i / 2) * (tall / 3), z, a * 0.42, tall / 3 - 0.06, 0.07, lit(r.pick(PANES)), { bevel: 0.01 });
}

/** The upper wall over one bay, 12.6 m of it, with a window. The origin is on the ledge. */
export function cathedralUpper(s: Sculpt, v: number) {
  const a = 2.3, sill = 1.7, tall = 5, springs = sill + tall, H = 12.2;
  s.box(0, 0, 0, 9, sill, THICK * 1.8, STONE, { bevel: 0.04 });
  s.both(() => s.box(a + (4.5 - a) / 2, sill, 0, 4.5 - a, tall, THICK * 1.8, STONE, { bevel: 0.04 }));
  s.slab(0, springs, 0, [...pointed(a, steps(s, 7)), [4.5, 0], [4.5, H - springs], [-4.5, H - springs], [-4.5, 0]], THICK * 1.8, STONE, { bevel: 0.05 });
  border(s, a, springs, THICK * 0.9, 0.45);
  tracery(s, a, sill, tall, 0, 0.55, v * 3 + 1);
  s.box(0, H, 0, 9, 0.36, 2.1, PALE, { bevel: 0.06 });
  if (s.mid) for (let i = 0; i < 9; i++) for (const f of [1, -1]) s.box(-4 + i, H - 0.35, f * 0.85, 0.36, 0.36, 0.34, SHADE, { bevel: 0.05 });
  stones(s, v * 19 + 5, 26, -4.4, 4.4, 0.1, H - 0.5, THICK * 0.9, (x, y) => (Math.abs(x) > a + 0.6 && y < springs) || y > springs + a * APEX + 0.6 || y < sill - 0.5);
  if (v === 1) ivy(s, 57, 16, (r) => [2.6 + r() * 1.8, r() * 7, (r() < 0.5 ? -1 : 1) * 0.8], 0.42);
}

/** The -x end of that: the edge of the window and a tooth of wall. */
export function cathedralUpperBroken(s: Sculpt, v: number) {
  const outline: V2[] = [[-4.5, 0], [4.5, 0], [4.5, 0.8], [3.4, 0.9], [3.2, 1.7], [1.2, 1.7], [1.1, 1.2], [-0.4, 1.3], [-0.5, 1.7], [-2.3, 1.7], [-2.3, 6.7], [-2.05, 8], [-1.5, 8.9], [-1.55, 9.6], [-2.4, 9.7], [-2.45, 10.6], [-3.4, 10.7], [-3.5, 11.2], [-4.5, 11.2]];
  s.slab(0, 0, 0, outline, THICK * 1.8, STONE, { bevel: 0.06, shade: [0.92, 1.04] });
  stones(s, v * 23 + 9, 18, -4.4, -2.5, 0.1, 9, THICK * 0.9);
  if (s.mid) s.box(-1.4, 1.7, 0, 0.26, 2.2, 0.3, PALE, { bevel: 0.04 });
  ivy(s, 61 + v, 16, (r) => [-4.3 + r() * (r() < 0.5 ? 8 : 2), 0.5 + r() * 1.4, (r() < 0.5 ? -1 : 1) * 0.75], 0.42);
}

/** A pier outside the aisle, 4 m behind the origin, and the arch that leans from it against the upper wall in front. */
export const cathedralButtress = (s: Sculpt, v: number) => s.at(0, 0, -4, () => buttress(s, v));
export const cathedralButtressBroken = (s: Sculpt, v: number) => buttress(s, v, true);

function buttress(s: Sculpt, v: number, broken = false) {
  s.box(0, 0, -0.2, 1.7, 5, 3, STONE, { bevel: 0.06, shade: [0.72, 1] });
  s.box(0, 5, -0.2, 1.9, 0.3, 3.2, PALE, { bevel: 0.05 });
  s.box(0, 5.3, 0, 1.5, 8.2, 2.3, STONE, { bevel: 0.06 });
  s.box(0, 13.5, 0, 1.75, 0.3, 2.55, PALE, { bevel: 0.05 });
  if (broken) {
    // It has nothing left to hold up. Only the beginning of its arch is still there.
    s.at(0, 0, 0, () => s.slab(0, 0, 0, [[1, 9.4], [2, 11.1], [2.9, 11.9], [3, 12.3], [2.1, 12.4], [2.2, 13.2], [1, 13.4]], 0.75, STONE, { bevel: 0.05 }), { ry: -Math.PI / 2 });
    return ivy(s, 73 + v, 18, (r) => [(r() < 0.5 ? -1 : 1) * 0.9, 1 + r() * 12.8, (r() - 0.6) * 2.2]);
  }
  pinnacle(s, 0, 13.8, -0.1, 1.35, 7.5);
  // Two arches, one over the other, over the heads of the people in the pews.
  const n = s.fine ? 8 : s.mid ? 5 : 3;
  for (const [low, high, deep] of [[9.4, 16.6, 1.1], [13, 22.6, 0.9]] as const) s.at(0, 0, 1, () => {
    const under: V2[] = Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [k * 8.6, low + (high - low) * Math.sin((k * Math.PI) / 2) ** 0.85 - deep * 0.2]; });
    s.slab(0, 0, 0, [...under, [8.6, high + deep * 1.35], [0, low + deep * 2.6]], 0.75, STONE, { bevel: 0.05 });
    if (s.mid) s.tube([[0, low + deep * 2.6, 0], [8.6, high + deep * 1.35, 0]], 0.3, PALE, { seg: 5, caps: 'flat' });
  }, { ry: -Math.PI / 2 });
  if (v === 1) ivy(s, 71, 16, (r) => [(r() < 0.5 ? -1 : 1) * 0.9, r() * 7, (r() - 0.6) * 2.4]);
}

/** One bay of the outer wall of the aisle. It never had much of a roof. Its inside faces +z. */
export function cathedralAisle(s: Sculpt, v: number) {
  const a = 1.45, sill = 3.3, tall = 2.2, springs = sill + tall, H = [9, 8.3, 7.2][v];
  const tops: V2[][] = [
    [[4.5, 9], [-4.5, 9]],
    [[4.5, 8.3], [2.2, 8.3], [2.1, 9], [-1.6, 9], [-1.7, 8.4], [-3, 8.4], [-3.1, 7.6], [-4.5, 7.5]],
    [[4.5, 6.2], [3.4, 6.2], [3.3, 7.2], [2, 7.3], [1.9, 8.6], [-0.6, 8.6], [-0.7, 9], [-4.5, 9]],
  ];
  s.box(0, 0, 0, 9, sill, 0.7, STONE, { bevel: 0.04, shade: [0.74, 1] });
  s.both(() => s.box(a + (4.5 - a) / 2, sill, 0, 4.5 - a, tall, 0.7, STONE, { bevel: 0.03 }));
  s.slab(0, springs, 0, [...pointed(a, steps(s, 5)), [4.5, 0], ...tops[v].map(([x, y]): V2 => [x, y - springs]), [-4.5, 0]], 0.7, STONE, { bevel: 0.05 });
  border(s, a, springs, 0.35, 0.35);
  tracery(s, a, sill, tall, 0, 0.7, v * 5 + 2);
  s.box(0, 2.9, 0, 9, 0.22, 0.95, PALE, { bevel: 0.05 });
  stones(s, v * 11 + 7, 18, -4.4, 4.4, 0.2, H - 1.2, 0.35, (x, y) => Math.abs(x) > a + 0.5 || y < 2.4);
  ivy(s, 83 + v * 9, 14, (r) => [(v === 1 ? -4.4 : 1.6) + r() * 2.8, r() * (H - 1), (r() < 0.6 ? 1 : -1) * 0.42]);
}

/** Five rows of pews on stone steps. People look towards +z, the first row has its feet at z 0.12, and there is a way up on both sides. */
export function cathedralPews(s: Sculpt, v: number) {
  const { rows, rise, deep, y } = { rows: 5, rise: 0.42, deep: 0.8, y: 0.35 }, r = rng(v + 91);
  for (let i = 0; i < rows; i++) {
    const z = -i * deep;
    s.box(0, 0, z - 0.05 - (rows - 1 - i) * 0.0, 8.7, y + i * rise, deep + 0.02, i % 2 ? SHADE : STONE, { bevel: 0.03 });
    // The back of the pew in front of them, with a ledge, and the seat behind.
    const up = y + i * rise, c = r.pick([C.wood, C.wood, C.woodDark]);
    if (s.mid) {
      s.box(0, up, z + 0.34, 8.2, 0.52, 0.09, c, { bevel: 0.02 });
      s.box(0, up + 0.5, z + 0.34, 8.3, 0.07, 0.2, lighter(c, 0.1), { bevel: 0.02 });
      s.both(() => s.box(4.12, up, z + 0.2, 0.12, 0.78, 0.5, C.woodDark, { bevel: 0.04 }));
    } else s.box(0, up, z + 0.34, 8.2, 0.55, 0.12, c);
  }
}

// --- The two ends -------------------------------------------------------------

/** The front, from one tower to the other. People come in through an arch that 20 of them fit through side by side. */
export function cathedralFront(s: Sculpt) {
  const a = 10, up = 10.5, apex = up + a * APEX, D = 2.6;
  // Three arches, each one inside and behind the other.
  for (const [i, wide] of [2.9, 1.9, 0.9].entries()) {
    const out = pointed(a + wide, steps(s, 12), up), in_ = pointed(a + wide - 1, steps(s, 12), up).reverse(), half = Math.floor(out.length / 2);
    const paint = [STONE, PALE, SHADE][i], deep = D - i * 0.75;
    // In two halves, so that neither has a hole in it.
    s.slab(0, 0, 0, [...out.slice(0, half + 1), ...in_.slice(half)], deep, paint, { bevel: 0.06 });
    s.slab(0, 0, 0, [...out.slice(half), ...in_.slice(0, half + 1)], deep, paint, { bevel: 0.06 });
    s.both(() => { s.box(a + wide - 0.5, 0, 0, 1, up, deep, paint, { bevel: 0.05, shade: [0.76, 1] }); if (s.mid) for (const f of [1, -1]) { s.cyl(a + wide - 0.9, 0.6, (f * deep) / 2, 0.24, 0.22, up - 1.1, PALE, { seg: 8 }); s.lathe(a + wide - 0.9, up - 0.6, (f * deep) / 2, [[0.24, 0], [0.42, 0.42], [0.42, 0.6], [0, 0.6]], THATCH, { seg: 8 }); s.cyl(a + wide - 0.9, 0, (f * deep) / 2, 0.42, 0.34, 0.6, SHADE, { seg: 8 }); } });
  }
  // The wall on either side of it, with a gable over the top that has lost its eastern half.
  const outer = pointed(a + 2.8, steps(s, 12), up), mid = Math.floor(outer.length / 2), W = 23.4;
  s.slab(0, 0, 0, [[-W, 0], [-a - 2.8, 0], ...outer.slice(0, mid + 1), [0, apex + 9.6], [-1.6, apex + 8.6], [-9, 29.5], [-10, 27.6], [-W, 27.6]], 1.9, STONE, { bevel: 0.08, shade: [0.8, 1.03] });
  s.slab(0, 0, 0, [[W, 0], [a + 2.8, 0], ...outer.slice(mid).reverse(), [0, apex + 9.6], [1.2, apex + 9.2], [1.3, apex + 7.4], [2.6, apex + 7.2], [2.8, apex + 5], [4.6, apex + 4.8], [5, 28.6], [8.4, 28.2], [8.8, 24.4], [12, 24], [12.4, 21.5], [17, 21.3], [17.6, 23], [W, 23.2]].reverse() as V2[], 1.9, STONE, { bevel: 0.08, shade: [0.8, 1.03] });
  s.box(-16.6, 27.5, 0, 13, 0.5, 2.6, PALE, { bevel: 0.06 });
  s.tube([[-9.4, 29.6, 0], [-1, apex + 9.3, 0]], 0.42, PALE, { seg: 5, caps: 'flat' });
  finial(s, 0, apex + 9.5, 0, 2.6, PUMPKIN);
  s.box(0, apex + 4.9, 0, 0.9, 4.6, 2.5, PALE, { bevel: 0.08 });
  s.both((k) => {
    const X = 18.1;
    s.box(X, 11.6, 0, 9.8, 0.4, 2.5, PALE, { bevel: 0.06 });
    // Niches with stone crows in them, where others have saints.
    for (const f of s.mid ? [1, -1] : [1]) for (const dx of [-2.6, 0, 2.6]) s.at(X + dx, 13.4, f * 0.95, () => {
      s.box(0, 0, 0, 1.7, 3.4, 0.14, DARK, { bevel: 0.02 });
      s.slab(0, 3.4, 0, [[-0.85, 0], ...pointed(0.85, 4).slice(1, -1), [0.85, 0]], 0.14, DARK, { bevel: 0.02 });
      border(s, 0.85, 3.4, 0.1, 0.26, 0, 1, 0, true);
      s.box(0, -0.3, f * 0.35, 1.3, 0.3, 0.8, PALE, { bevel: 0.05 });
      if (s.mid && (dx + k + f) % 2) stoneCrow(s, 0, 0, f * 0.35, 1.5, f > 0 ? 0 : Math.PI);
    });
    // A low blind arcade that is as high as people.
    if (s.mid) for (let i = 0; i < 5; i++) for (const f of [1, -1]) s.at(X - 4 + i * 2, 1.2, f * 0.95, () => { s.box(0, 0, 0, 1.3, 2.6, 0.1, SHADE, { bevel: 0.02 }); s.slab(0, 2.6, 0, [[-0.65, 0], ...pointed(0.65, 4).slice(1, -1), [0.65, 0]], 0.1, SHADE, { bevel: 0.02 }); border(s, 0.65, 2.6, 0.06, 0.2, 0, 1, 0, true); });
  });
  stones(s, 301, 420, -23, 23, 0.3, 26, 0.95, (x, y) => (Math.abs(x) > a + 3.3 || y > up + Math.sqrt(Math.max(0, (2 * (a + 2.8)) ** 2 - (Math.abs(x) + a + 2.8) ** 2)) + 0.8) && (y < 10.8 || y > 12.4) && (y < 12.6 || y > 19) && (x < 8 || y < 20.5) && (x < 2 || y < 27) && y > 5.2, [1, -1], 1.5);
  ivy(s, 307, 60, (r) => { const right = r() < 0.6; return [right ? 13 + r() * 10 : -23 + r() * 5, r() ** 1.4 * (right ? 20 : 12), (r() < 0.6 ? 1 : -1) * 1]; }, 0.75);
}

function stoneCrow(s: Sculpt, x: number, y: number, z: number, k: number, ry = 0) {
  s.at(x, y, z, () => {
    s.ball(0, 0.62, 0, [0.3, 0.42, 0.34], SHADE, { seg: 9 });
    s.ball(0, 1.12, 0.08, 0.24, SHADE, { seg: 9 });
    s.cyl(0, 0, 0, 0.12, 0.14, 0.3, SHADE, { seg: 6 });
    s.at(0, 1.1, 0.24, () => s.cyl(0, 0, 0, 0.1, 0.01, 0.36, PALE, { seg: 6 }), { rx: Math.PI / 2 + 0.15 });
    s.box(0, 0.25, -0.34, 0.26, 0.5, 0.12, SHADE, { bevel: 0.03, lean: [0, 0.2] });
  }, { s: k, ry });
}

/** The lower part that both towers have, up to 27 m, with a door for people of ordinary size. */
function towerFoot(s: Sculpt, seed: number) {
  const W = 8;
  s.box(0, 0, 0, W + 1, 1.2, W + 1, SHADE, { bevel: 0.1, shade: [0.72, 1] });
  s.box(0, 1.2, 0, W, 25.6, W, STONE, { bevel: 0.08, shade: [0.84, 1.03] });
  for (const y of [11.4, 26.6]) s.box(0, y, 0, W + 0.9, 0.5, W + 0.9, PALE, { bevel: 0.08 });
  for (const kx of [-1, 1]) for (const kz of [-1, 1]) {
    s.box(kx * (W / 2), 0, kz * (W / 2), 1.7, 17, 1.7, STONE, { bevel: 0.08, shade: [0.76, 1.02] });
    s.box(kx * (W / 2), 17, kz * (W / 2), 1.2, 9.6, 1.2, STONE, { bevel: 0.08, taper: 0.9 });
    s.box(kx * (W / 2), 16.9, kz * (W / 2), 1.9, 0.3, 1.9, PALE, { bevel: 0.05 });
  }
  for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => {
    const z = W / 2;
    // Tall blind windows, two on each side, and one that light falls through.
    for (const dx of [-1.6, 1.6]) { s.box(dx, 13.6, z, 1.9, 7, 0.14, DARK, { bevel: 0.02 }); s.slab(dx, 20.6, z, [[-0.95, 0], ...pointed(0.95, steps(s, 5)).slice(1, -1), [0.95, 0]], 0.14, DARK, { bevel: 0.02 }); if (s.mid) { s.at(0, 0, z, () => border(s, 0.95, 20.6, 0.05, 0.3, 0, 1, dx, true)); s.box(dx, 13.6, z + 0.08, 0.18, 7.6, 0.18, PALE, { bevel: 0.02 }); } }
    if (i !== 0) return;
    if (s.mid) {
      s.box(0, 0, z + 0.7, 2.6, 0.24, 1.6, PALE, { bevel: 0.04 });
      s.box(0, 0.2, z + 0.42, 1.25, 2.1, 0.2, C.woodDark, { bevel: 0.03 });
      s.slab(0, 2.3, z + 0.42, [[-0.62, 0], ...pointed(0.62, 5).slice(1, -1), [0.62, 0]], 0.2, C.woodDark, { bevel: 0.03 });
      s.at(0, 0, z + 0.45, () => border(s, 0.62, 2.3, 0.05, 0.28));
      s.both(() => s.box(0.78, 0.2, z + 0.5, 0.3, 2.1, 0.3, PALE, { bevel: 0.04 }));
      s.box(1.5, 2.3, z + 0.7, 0.24, 0.4, 0.24, lit(C.lampLight), { bevel: 0.04 });
    }
    // A round window high over the door.
    s.at(0, 7.2, z, () => { s.at(0, 0, 0, () => s.cyl(0, 0, 0, 1.6, 1.6, 0.1, lit(0xf2a93b), { seg: 20 }), { rx: Math.PI / 2 }); s.tube(Array.from({ length: 16 }, (_, q): V3 => [Math.sin((q / 16) * 6.2832) * 1.7, Math.cos((q / 16) * 6.2832) * 1.7, 0.1]), 0.26, PALE, { closed: true, seg: 6 }); if (s.mid) for (let q = 0; q < 4; q++) s.at(0, 0, 0.12, () => s.box(0, 0, 0, 3.3, 0.14, 0.16, PALE, { centre: true, bevel: 0.02 }), { rz: (q * Math.PI) / 4 }); });
  }, { ry: (i * Math.PI) / 2 });
  for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => stones(s, seed + i, 60, -3.2, 3.2, 1.6, 25.5, W / 2, (x, y) => (y < 10.6 && (i > 0 || Math.abs(x) > 2.2 || y < 5) && (i > 0 || Math.abs(x) > 1.2)) || (y > 22.6 && y < 26), [1], 1.25), { ry: (i * Math.PI) / 2 });
}

/** The tower that still stands, 58 m tall. Its roof is a straw hat, bent at the tip like the scarecrow's. */
export function cathedralTower(s: Sculpt) {
  towerFoot(s, 401);
  const W = 7.4, y = 27.1;
  // Open on all sides, so that one can see the bell.
  for (const kx of [-1, 1]) for (const kz of [-1, 1]) s.box((kx * (W - 1.5)) / 2, y, (kz * (W - 1.5)) / 2, 1.5, 6.6, 1.5, STONE, { bevel: 0.06 });
  for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => {
    const a = (W - 3) / 2;
    s.slab(0, y + 4, W / 2 - 0.5, [...pointed(a, steps(s, 6)), [a + 0.01, 5.6], [-a - 0.01, 5.6]], 1, STONE, { bevel: 0.05 });
    s.at(0, 0, W / 2 - 0.5, () => border(s, a, y + 4, 0.5, 0.36));
  }, { ry: (i * Math.PI) / 2 });
  s.box(0, y + 9.2, 0, W + 0.02, 0.6, W + 0.02, STONE, { bevel: 0.05 });
  s.box(0, y + 6.55, 0, W, 2.7, W, STONE, { bevel: 0.05 });
  s.box(0, y + 6.2, 0, 0.3, 0.4, W - 2, C.woodDark);
  s.lathe(0, y + 3.2, 0, [[1.35, 0], [1.2, 0.35], [0.85, 1.5], [0.7, 2.4], [0.3, 2.8], [0, 2.85]], metal(C.brass, 0.7), { seg: 16, smooth: true });
  s.ball(0, y + 3.1, 0, 0.3, metal(C.steelDark), { seg: 8 });
  // Somebody still climbs up to light it.
  s.box(0, y, 0, 1.2, 1.1, 1.2, lit(C.lampLight), { bevel: 0.2 });
  const top = y + 9.8;
  s.box(0, top, 0, W + 1.2, 0.5, W + 1.2, PALE, { bevel: 0.08 });
  for (const kx of [-1, 1]) for (const kz of [-1, 1]) pinnacle(s, kx * 3.8, top + 0.4, kz * 3.8, 1.1, 5);
  // Crows look down from the corners, where others have gargoyles.
  if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => stoneCrow(s, 0, 26.9, 4.8, 1.3), { ry: (i * Math.PI) / 2 });
  // The hat: a brim, a band, and a crown that leans over.
  s.lathe(0, top + 0.5, 0, [[3.6, 0.5], [5.6, -0.25], [5.75, 0.05], [3.4, 1.1]], THATCH, { seg: 20, smooth: true, shade: [0.8, 1.05] });
  s.lathe(0, top + 1.3, 0, [[3.5, 0], [3.55, 0.5], [3.15, 1.8]], BAND, { seg: 20 });
  s.tube([[0, top + 2.6, 0], [0.05, top + 7, 0], [0.1, top + 11.4, 0.05], [0.8, top + 15.2, 0.3], [2.5, top + 18, 0.9], [4.4, top + 18.7, 1.5]], [3.25, 2.45, 1.7, 1.15, 0.62, 0.16], THATCH, { seg: 14, smooth: 16 });
  if (s.mid) {
    for (const [a, h, w, c] of [[0.7, 6.5, 1.5, 0x5f8a62], [3.4, 9.6, 1.2, BAND], [5.2, 4.8, 1.7, 0x4d6a7c]] as const) { const d = 3.25 - (h - 2.6) * 0.182; s.at(Math.sin(a) * d, top + h, Math.cos(a) * d, () => { s.box(0, 0, 0, w, w * 0.9, 0.16, c, { centre: true, bevel: 0.04 }); if (s.fine) for (let q = 0; q < 4; q++) s.at(0, 0, 0.08, () => { for (const k of [-0.3, 0, 0.3]) s.box(k * w, w * 0.45, 0, 0.09, w * 0.22, 0.08, C.cream, { centre: true }); }, { rz: (q * Math.PI) / 2 }); }, { ry: a, rx: -0.18 }); }
    // Rows of straw.
    const r = rng(9);
    for (let i = 0; i < (s.fine ? 90 : 36); i++) { const a = r() * 6.3, h = 2.9 + r() * 9, d = 3.2 - (h - 2.6) * 0.178, k = 0.9 + r(); s.tube([[Math.sin(a) * d, top + h + k, Math.cos(a) * d], [Math.sin(a) * (d + 0.34), top + h, Math.cos(a) * (d + 0.34)]], [0.13, 0.06], i % 3 ? darker(THATCH, 0.12) : lighter(THATCH, 0.18), { seg: 4, caps: 'flat' }); }
    for (let i = 0; i < (s.fine ? 40 : 18); i++) { const a = r() * 6.3; s.tube([[Math.sin(a) * 5.4, top + 0.45, Math.cos(a) * 5.4], [Math.sin(a + 0.06) * 6.3, top - 0.2 - r() * 0.5, Math.cos(a + 0.06) * 6.3]], [0.11, 0.05], THATCH, { seg: 4 }); }
  }
}

/** The other one came down long ago, and something has begun to grow in it. */
export function cathedralStump(s: Sculpt) {
  towerFoot(s, 431);
  const W = 7.4, y = 27.1, wall = (ry: number, outline: V2[]) => s.at(0, 0, 0, () => s.slab(0, y, W / 2 - 0.6, outline, 1.2, STONE, { bevel: 0.08 }), { ry }), h = W / 2;
  wall(0, [[-h, 0], [h, 0], [h, 1.2], [2.4, 1.3], [2.2, 2.2], [1, 2.3], [0.8, 0.9], [-0.7, 0.8], [-0.9, 3.2], [-2.3, 3.4], [-2.4, 5.8], [-h, 6]]);
  wall(-Math.PI / 2, [[-h, 0], [h, 0], [h, 6], [2.6, 6.1], [2.5, 8.2], [1.2, 8.3], [1.1, 5], [-0.4, 4.8], [-0.5, 2.4], [-2, 2.2], [-2.1, 1], [-h, 0.9]]);
  wall(Math.PI, [[-h, 0], [h, 0], [h, 0.9], [1.4, 1], [1.3, 1.8], [-0.4, 1.9], [-0.6, 0.6], [-h, 0.6]]);
  wall(Math.PI / 2, [[-h, 0], [h, 0], [h, 0.8], [1.9, 0.9], [1.7, 1.9], [0.2, 2], [0, 0.7], [-h, 0.7]]);
  s.blob(0, 27.4, 0, [3, 1.2, 3], MOSS, { seed: 3 });
  ivy(s, 443, 70, (r) => { const k = Math.floor(r() * 4), a = (k * Math.PI) / 2, x = (r() - 0.5) * 7.6, z = 4.15; return [Math.cos(a) * x + Math.sin(a) * z, 27.5 - r() ** 1.6 * 22, -Math.sin(a) * x + Math.cos(a) * z]; }, 0.75);
}

/** The wall behind the scarecrow. The window is 26 m across, its middle 21 m up. The view draws the glass, because it lights up. */
export function cathedralRose(s: Sculpt) {
  const Y = 21, R = 13, W = 25.4, n = s.fine ? 24 : s.mid ? 14 : 8, D = 2;
  const round = (from: number, to: number, r = R): V2[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [Math.sin(a) * r, Y + Math.cos(a) * r]; });
  // Two halves that meet over and under the window.
  s.slab(0, 0, 0, [[0, 0], [0, Y - R], ...round(Math.PI, Math.PI * 2).slice(1, -1), [0, Y + R], [0, 47], [-1.2, 47], [-W + 1.6, 28.4], [-W + 1.6, 27], [-W, 27], [-W, 0]], D, STONE, { bevel: 0.08, shade: [0.8, 1.03] });
  s.slab(0, 0, 0, [[0, 0], [0, Y - R], ...round(Math.PI, 0).slice(1, -1), [0, Y + R], [0, 47], [1.2, 47], [6.2, 43.1], [6.4, 41.4], [8.6, 41.2], [9, 38.6], [11.4, 38.2], [11.8, 36.6], [16.6, 33.4], [17, 30.4], [19.4, 30], [19.8, 27], [W, 27], [W, 0]], D, STONE, { bevel: 0.08, shade: [0.8, 1.03] });
  const hoop = (r: number, z: number, thick: number, c: Paint, many = 40) => { const l = s.fine ? many : s.mid ? Math.round(many * 0.7) : 18; s.tube(Array.from({ length: l }, (_, i): V3 => [Math.sin((i / l) * Math.PI * 2) * r, Y + Math.cos((i / l) * Math.PI * 2) * r, z]), thick, c, { closed: true, seg: 6 }); };
  for (const f of [1, -1]) { hoop(R + 0.3, f * 1, 0.55, PALE); hoop(R + 1.5, f * 0.95, 0.3, SHADE); }
  // Light and dark stones all the way round.
  if (s.mid) for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; for (const f of [1, -1]) s.at(Math.sin(a) * (R + 0.95), Y + Math.cos(a) * (R + 0.95), f, () => s.box(0, 0, 0, 1.6, 0.9, 0.2, i % 2 ? STONE : SHADE, { centre: true, bevel: 0.03 }), { rz: -a + Math.PI / 2 + Math.PI / 2 }); }
  // Twelve petals with a ring at the end of each, all in stone.
  hoop(3.6, 0, 0.36, PALE, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.at(0, Y, 0, () => {
      s.box(0, 3.6, 0, 0.42, 6, 0.6, PALE, { bevel: 0.05 });
      const b = Math.PI / 12;
      // The tip of the petal between this spoke and the next.
      const at = (q: number, d: number): V3 => [Math.sin(q) * d, Math.cos(q) * d, 0];
      s.tube([at(0, 9.4), at(b * 0.45, 10.4), at(b, 10.7), at(b * 1.55, 10.4), at(b * 2, 9.4)], 0.22, PALE, { seg: 6, smooth: 8, caps: 'none' });
      if (s.mid) { const c = at(0, 11.5), l = s.fine ? 12 : 8; s.tube(Array.from({ length: l }, (_, q): V3 => [c[0] + Math.sin((q / l) * 6.2832) * 1.15, c[1] + Math.cos((q / l) * 6.2832) * 1.15, 0]), 0.2, PALE, { closed: true, seg: 6 }); }
    }, { rz: -a });
  }
  // A row of blind arches under it, and a ledge.
  s.box(0, 6.4, 0, W * 2, 0.5, 2.7, PALE, { bevel: 0.08 });
  for (let i = 0; i < 14; i++) for (const f of s.mid ? [1, -1] : [1]) s.at(-22.1 + i * 3.4, 0.9, f * 1, () => { s.box(0, 0, 0, 2.2, 3.1, 0.12, DARK, { bevel: 0.02 }); s.slab(0, 3.1, 0, [[-1.1, 0], ...pointed(1.1, steps(s, 5)).slice(1, -1), [1.1, 0]], 0.12, DARK, { bevel: 0.02 }); if (s.mid) { border(s, 1.1, 3.1, 0.08, 0.3, 0, 1, 0, true); s.box(1.7, -0.9, f * 0.1, 0.5, 4.2, 0.5, PALE, { bevel: 0.05 }); } });
  // Buttresses at the corners and what crowns them.
  s.both((k) => {
    s.box(W - 1, 0, 0, 3, 27, 4.2, STONE, { bevel: 0.1, shade: [0.78, 1.02] });
    s.box(W - 1, 27, 0, 3.4, 0.5, 4.6, PALE, { bevel: 0.08 });
    if (k < 0) pinnacle(s, W - 1, 27.5, 0, 2.4, 14);
    else pinnacle(s, W - 1, 27.5, 0, 2.2, 7);
  });
  s.tube([[-W + 1.8, 28.5, 0], [-1, 47, 0]], 0.5, PALE, { seg: 5, caps: 'flat' });
  if (s.fine) for (let i = 1; i < 9; i++) { const q = i / 9; s.ball(-W + 1.8 + (W - 2.8) * q, 28.9 + 18.5 * q, 0, 0.42, SHADE, { seg: 7 }); }
  // A shaft over the window and under it, up to the pumpkin.
  s.box(0, Y + R + 1.6, 0, 1.1, 11.6, 2.6, PALE, { bevel: 0.08 });
  finial(s, 0, 47, 0, 3.4, PUMPKIN);
  stones(s, 501, 460, -24, 24, 7, 44, 1, (x, y) => Math.hypot(x, y - Y) > R + 2.3 && Math.hypot(x, y + 0.5 - Y) > R + 2.3 && (x < 0 ? y < 45 + x * 0.8 - 1.2 : y < 42 - x * 0.95) && Math.abs(x) < 22.4 && Math.abs(x) > 0.8, [1, -1], 1.5);
  ivy(s, 509, 70, (r) => { const east = r() < 0.6; return [east ? 24 - r() * 8 * r() : -24 + r() * 5 * r(), 0.5 + r() ** 1.3 * (east ? 27 : 14), (r() < 0.6 ? 1 : -1) * (r() < 0.4 ? 2.1 : 1.15)]; }, 0.85);
}

// --- What stands on the floor -------------------------------------------------

/** Three round steps with the altar behind the scarecrow, laden with what the fields gave, and with a great many candles. It faces +z. */
export function cathedralAltar(s: Sculpt) {
  for (const [i, d] of [5.6, 4.9, 4.2].entries()) s.box(0, i * 0.24, 0, d * 2.2, 0.24, d, i % 2 ? PALE : STONE, { bevel: 0.05 });
  s.box(0, 0.72, 0, 4.4, 1.05, 1.3, STONE, { bevel: 0.05 });
  s.box(0, 1.75, 0, 5, 0.22, 1.7, PALE, { bevel: 0.05 });
  s.box(0, 1.98, 0, 2, 0.03, 1.74, BAND, { bevel: 0.01 });
  const r = rng(77);
  for (const [x, k] of [[-1.7, 1.1], [1.5, 1.4], [0.5, 0.8]] as const) { const n = s.mid ? 7 : 4; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; s.ball(x + Math.sin(a) * 0.2 * k, 1.96 + 0.26 * k, Math.cos(a) * 0.2 * k, [0.23 * k, 0.28 * k, 0.23 * k], i % 2 ? PUMPKIN : darker(PUMPKIN, 0.08), { seg: 8 }); } }
  s.ball(-0.5, 2.1, 0.2, [0.42, 0.2, 0.26], 0xc98a45, { seg: 9 });
  s.both((k) => s.at(k * 4.2, 0.72, 0.3, () => { for (let i = 0; i < 5; i++) s.tube([[0, 0, 0], [(i - 2) * 0.22, 1.7, (i % 2) * 0.2]], [0.16, 0.1], THATCH, { seg: 5 }); s.cyl(0, 0.75, 0, 0.3, 0.3, 0.16, BAND, { seg: 8 }); }));
  for (let i = 0; i < (s.mid ? 44 : 16); i++) {
    const x = (r() - 0.5) * 11.5, row = Math.floor(r() * 3), z = 2.7 - row * 0.36 - r() * 0.1, h = 0.18 + r() * 0.42, y = 0.24 * (row + 1);
    s.cyl(x, y, z, 0.06, 0.055, h, C.cream, { seg: 6, bevel: 0 });
    s.ball(x, y + h + 0.07, z, [0.045, 0.09, 0.045], lit(0xffc25a), { seg: 6 });
  }
}

/** A pumpkin with a face, on a block of stone. It is lit from within at night. It faces +z. */
export function jackLantern(s: Sculpt, v: number) {
  if (v < 2) { s.box(0, 0, 0, 0.9, 0.55, 0.8, STONE, { bevel: 0.06 }); s.box(0, 0.55, 0, 1.05, 0.12, 0.95, PALE, { bevel: 0.04 }); }
  const y = v < 2 ? 0.66 : 0, n = s.mid ? 9 : 6, c = [0xf09a3a, 0xe8842c, 0xf0a94a][v];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; s.ball(Math.sin(a) * 0.22, y + 0.38, Math.cos(a) * 0.22, [0.28, 0.38, 0.28], i % 2 ? c : darker(c, 0.07), { seg: 10, shade: [0.72, 1.05] }); }
  s.tube([[0, y + 0.7, 0], [0.03, y + 0.86, 0], [0.14, y + 0.94, 0.04]], [0.07, 0.055, 0.045], C.leafDark, { seg: 5 });
  const glow = lit(0xffb52e);
  const tri = (x: number, py: number, w: number, h: number, up = 1) => s.at(x, y + py, 0.475 - Math.abs(x) * 0.22, () => s.slab(0, 0, 0, [[-w, up > 0 ? 0 : h], [w, up > 0 ? 0 : h], [0, up > 0 ? h : 0]], 0.06, glow, { bevel: 0.01 }), { ry: x * 1.4 });
  tri(-0.17, 0.42, 0.09, 0.14);
  tri(0.17, 0.42, 0.09, 0.14);
  tri(0, 0.34, 0.045, 0.08);
  for (let i = 0; i < 5; i++) tri(-0.24 + i * 0.12, 0.17 + Math.abs(i - 2) * 0.035, 0.065, 0.1, i % 2 ? 1 : -1);
}

/** A clump of ripe wheat. */
export function wheat(s: Sculpt, v: number) {
  const r = rng(v * 17 + 2), n = s.fine ? 38 : s.mid ? 14 : 8;
  s.moving(Motion.sway, [0, 0, 0], () => {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * 0.62, x = Math.sin(a) * d, z = Math.cos(a) * d, h = 0.62 + r() * 0.26, lx = (r() - 0.5) * 0.24, lz = (r() - 0.5) * 0.24, thick = s.mid ? 1 : 1.9;
      s.tube([[x, 0, z], [x + lx, h, z + lz]], [0.022 * thick, 0.018 * thick], i % 3 ? 0xd9b355 : 0xbfa04a, { seg: 3, caps: 'none' });
      s.tube([[x + lx, h - 0.04, z + lz], [x + lx * 1.9, h + 0.2, z + lz * 1.9]], [0.04 * thick, 0.022 * thick], i % 2 ? 0xeac566 : 0xdca63f, { seg: 4 });
    }
  });
}
