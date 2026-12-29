import { C, darker, lighter, metal, primary, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt } from '../kit/sculpt';
import { bus } from './vehicles';

/** What people hide behind on the field at the Paint Works, and a great deal of paint. The factory round it is in paintWorks.ts. */

export const PAINTS = [0xe5383b, 0x2f7ff0, 0xffc914, 0x9a4be0, 0x22b573];

/** A splat on something upright. `turn` is the way it faces, 0 towards +z. */
export function splat(s: Sculpt, x: number, y: number, z: number, turn: number, size: number, c: Paint, seed: number, lean = 0) {
  const r = rng(seed * 17 + 3);
  s.at(x, y, z, () => {
    s.ball(0, 0, 0, [size, size * 0.92, 0.035], c, { seg: s.fine ? 12 : 8 });
    if (!s.mid) return;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + r(), d = size * (0.95 + r() * 0.5), k = size * (0.2 + r() * 0.2);
      s.ball(Math.sin(a) * d, Math.cos(a) * d, 0, [k, k, 0.025], c, { seg: 7 });
    }
    // Some of it runs down.
    if (s.fine) for (const k of [-0.35, 0.2]) s.tube([[size * k, 0, 0.012], [size * k, -size * (1.3 + r() * 0.9), 0.006]], [size * 0.13, size * 0.09], c, { seg: 6 });
  }, { ry: turn, rx: lean });
}

/** Splats round something that is as good as round. `at` gives its radius at a height. */
function splats(s: Sculpt, v: number, many: number, from: number, to: number, at: (y: number) => number, lean = 0) {
  const r = rng(v * 31 + 7);
  for (let i = 0; i < many; i++) {
    const a = r() * Math.PI * 2, y = from + r() * (to - from), d = at(y) + 0.005;
    splat(s, Math.sin(a) * d, y, Math.cos(a) * d, a, 0.1 + r() * 0.12, PAINTS[(i + v) % 5], v * 10 + i, lean);
  }
}

/** The landmark in the middle: a paint can as tall as a house, with all the colours running over the rim. */
export function paintCan(s: Sculpt) {
  const R = 1.6, H = 4;
  s.lathe(0, 0, 0, [[0, 0], [R, 0], [R + 0.07, 0.05], [R + 0.07, 0.17], [R, 0.22], [R, H - 0.22], [R + 0.07, H - 0.17], [R + 0.07, H - 0.03], [R, H], [R - 0.12, H], [R - 0.12, H - 0.3], [0, H - 0.3]], metal(0xc3ccd2, 0.5), { seg: 36 });
  // A label all the way round, with a splat for a name.
  s.cyl(0, 0.75, 0, R + 0.02, R + 0.02, 2.1, C.cream, { seg: 36, bevel: 0 });
  s.cyl(0, 0.75, 0, R + 0.03, R + 0.03, 0.12, C.ink, { seg: 36, bevel: 0 });
  s.cyl(0, 2.73, 0, R + 0.03, R + 0.03, 0.12, C.ink, { seg: 36, bevel: 0 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    splat(s, Math.sin(a) * (R + 0.02), 1.8, Math.cos(a) * (R + 0.02), a, 0.5, PAINTS[i], i);
  }
  // Paint up to the rim, a wedge of each colour, and long drips over it.
  for (let i = 0; i < 5; i++) {
    const from = (i / 5) * Math.PI * 2;
    s.lathe(0, H - 0.32, 0, [[R - 0.13, 0], [R - 0.13, 0.2], [0.01, 0.2]], { c: PAINTS[i], shine: 0.5 }, { seg: 8, arc: (Math.PI * 2) / 5, from });
    for (let k = 0; k < 3; k++) {
      const a = from + ((k + 0.5) / 3) * ((Math.PI * 2) / 5), long = 0.5 + ((i * 7 + k * 5) % 6) * 0.17, x = Math.sin(a), z = Math.cos(a);
      s.tube([[x * (R - 0.16), H - 0.1, z * (R - 0.16)], [x * (R - 0.02), H + 0.05, z * (R - 0.02)], [x * (R + 0.1), H - 0.08, z * (R + 0.1)], [x * (R + 0.09), H - 0.3, z * (R + 0.09)], [x * (R + 0.06), H - long, z * (R + 0.06)]], [0.12, 0.14, 0.13, 0.11, 0.14], { c: PAINTS[i], shine: 0.5 }, { seg: 8, smooth: 12 });
    }
  }
  // The handle has dropped to one side.
  s.tube([[-R - 0.08, H - 0.55, 0], [-R * 0.8, H - 1.2, R * 0.95], [0, H - 1.6, R + 0.32], [R * 0.8, H - 1.2, R * 0.95], [R + 0.08, H - 0.55, 0]], 0.045, metal(C.steelDark, 0.6), { seg: 6, smooth: 18 });
  for (const x of [-R - 0.05, R + 0.05]) s.ball(x, H - 0.55, 0, 0.13, metal(C.steelDark, 0.6), { seg: 8 });
  // A puddle round the foot of it, no thicker than it has to be.
  const r = rng(5);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; s.ball(Math.sin(a) * (R + 0.1), 0, Math.cos(a) * (R + 0.1), [0.45 + r() * 0.35, 0.03, 0.4 + r() * 0.3], { c: PAINTS[i % 5], shine: 0.4 }, { seg: 10 }); }
}

/** A bus that came for a round of paintball and never left. */
export function splatBus(s: Sculpt, v: number) {
  bus(s);
  const r = rng(v + 77);
  for (let i = 0; i < (s.mid ? 26 : 12); i++) {
    const c = PAINTS[i % 5], size = 0.18 + r() * 0.26, y = 0.7 + r() * 1.6;
    if (i % 6 < 5) { const side = i % 2 ? 1 : -1; splat(s, side * 1.2, y, -3 + r() * 6, (side * Math.PI) / 2, size, c, i); }
    else splat(s, -0.8 + r() * 1.6, y, (i % 4 ? 1 : -1) * 3.42, i % 4 ? 0 : Math.PI, size, c, i);
  }
}

/** A run of paint that dried before it got to the ground, `long` metres down from y. */
export const drip = (s: Sculpt, x: number, y: number, z: number, long: number, r: number, c: Paint) => s.tube([[x, y, z], [x, y - long, z]], [r * 0.75, r], c, { seg: 6 });

/** A paint tin of any size: steel, with a label round it. The paint comes up to just under the rim. */
export function tin(s: Sculpt, x: number, y: number, z: number, r: number, h: number, { label = C.cream, paint, seg = 16 }: { label?: Paint; paint?: Paint; seg?: number } = {}) {
  const t = Math.min(0.06 * r, 0.25), rim = r + t * 0.8;
  s.lathe(x, y, z, [[0, 0], [rim, 0], [rim, t * 2], [r, t * 3], [r, h - t * 3], [rim, h - t * 2], [rim, h], [r - t, h], [r - t, h - t * 2.5], [0, h - t * 2.5]], metal(0xb9c2c9, 0.5), { seg });
  s.cyl(x, y + h * 0.17, z, r + t * 0.3, r + t * 0.3, h * 0.62, label, { seg, open: true });
  if (paint !== undefined) s.cyl(x, y + h - t * 3, z, r - t, r - t, t * 2, paint, { seg, bevel: 0 });
}

const BRICK = 0xb0604a;

/** Two stacks of tins with a wall of boards in between, and a mast for a flag. It faces +z. Its sizes are in FORT, in games/paintball/field.ts. */
export function fort(s: Sculpt, v: number) {
  const r = rng(v + 40);
  s.both((side) => {
    tin(s, 1.6, 0, 0, 0.72, 1.5, { seg: 18 });
    tin(s, 1.6 + (r() - 0.5) * 0.06, 1.52, 0, 0.7, 1.5, { seg: 18 });
    if (s.mid) for (let i = 0; i < 4; i++) { const a = side * 0.4 + i * 1.57; s.cyl(1.6 + Math.sin(a) * 0.5, 3, Math.cos(a) * 0.5, 0.17, 0.17, 0.36, i % 2 ? C.steel : PAINTS[(i + v) % 5], { seg: 8 }); }
  });
  // The wall, out of whatever was lying about.
  for (let i = 0; i < 6; i++) s.box(-0.9 + i * 0.36, 0, 0.36 + (i % 2) * 0.04, 0.33, 1.08 + r() * 0.2, 0.09, i % 3 ? C.wood : C.woodLight, { bevel: 0.015, shade: [0.72, 1.05] });
  for (const y of [0.25, 0.85]) s.box(0, y, 0.27, 2, 0.12, 0.08, C.woodDark, { bevel: 0.01 });
  if (s.mid) for (const k of [-1, 1]) s.at(k * 0.62, 0, 0.1, () => s.box(0, 0, 0, 0.1, 1.05, 0.1, C.woodDark, { bevel: 0.01 }), { rx: 0.32 });
  // A bridge between the two stacks, with battlements.
  s.box(0, 2.62, 0, 2.2, 0.16, 0.85, C.wood, { bevel: 0.02 });
  for (const x of [-0.72, 0, 0.72]) s.box(x, 2.78, 0.32, 0.42, 0.42, 0.18, C.woodLight, { bevel: 0.02 });
  s.box(0, 2.78, 0.32, 2.1, 0.16, 0.12, C.woodDark, { bevel: 0.01 });
  s.cyl(1.6, 2.9, -0.1, 0.06, 0.045, 3.5, C.white, { seg: 8 });
  s.ball(1.6, 6.45, -0.1, 0.1, C.gold, { seg: 8 });
  // Nobody's yet. A team puts up its own.
  s.moving(Motion.flag, [1.6, 6.05, -0.1], () => s.slab(1.6, 6.05, -0.1, [[0, -0.26], [0, 0.26], [0.95, 0]], 0.02, C.cream, { bevel: 0.004 }));
  for (let i = 0; i < (s.mid ? 6 : 2); i++) { const k = i % 2 ? 1 : -1, a = (r() - 0.5) * 1.8; splat(s, k * 1.6 + Math.sin(a) * 0.75, 0.6 + r() * 1.8, Math.cos(a) * 0.75, a, 0.13 + r() * 0.12, PAINTS[(i + v) % 5], v * 9 + i); }
  s.grounded(0.6);
}

/** An open tank, full to the brim, that somebody has stirred too hard. */
export function paintVat(s: Sculpt, v: number) {
  const R = 1.42, H = 2.3, r = rng(v + 11);
  s.lathe(0, 0, 0, [[R + 0.06, 0], [R + 0.06, 0.14], [R, 0.18], [R, H - 0.16], [R + 0.09, H - 0.12], [R + 0.09, H], [R - 0.08, H], [R - 0.08, H - 0.2]], metal(0x8f9ba6, 0.45), { seg: 24, shade: [0.7, 1.05] });
  for (const y of [0.75, 1.5]) s.lathe(0, y, 0, [[R, 0], [R + 0.05, 0.03], [R + 0.05, 0.1], [R, 0.13]], metal(C.steelDark, 0.4), { seg: 24 });
  s.cyl(0, H - 0.22, 0, R - 0.08, R - 0.08, 0.12, primary(), { seg: 24, bevel: 0 });
  for (let i = 0; i < (s.mid ? 9 : 5); i++) { const a = i * 0.7 + r() * 0.4, d = R + 0.08; s.ball(Math.sin(a) * (R - 0.02), H, Math.cos(a) * (R - 0.02), [0.2, 0.07, 0.2], primary(), { seg: 7 }); drip(s, Math.sin(a) * d, H, Math.cos(a) * d, 0.35 + r() * 1.3, 0.09, primary()); }
  if (s.mid) for (const x of [-0.22, 0.22]) s.box(x, 0, R + 0.17, 0.05, H + 0.35, 0.05, C.yellow, { bevel: 0.01 });
  if (s.mid) for (let i = 0; i < 7; i++) s.box(0, 0.25 + i * 0.32, R + 0.17, 0.44, 0.04, 0.05, C.yellow, { bevel: 0.01 });
  s.tube([[-0.3, H - 0.3, -0.2], [0.35, H + 0.55, 0.15]], 0.05, C.woodLight, { seg: 6 });
  for (let i = 0; i < 5; i++) { const a = r() * 6.3; s.ball(Math.sin(a) * R, 0, Math.cos(a) * R, [0.3 + r() * 0.3, 0.03, 0.28 + r() * 0.2], primary(0.92), { seg: 9 }); }
}

/** A tall mixer: as high as a house, and full of one colour. */
export function paintSilo(s: Sculpt, v: number) {
  const r = rng(v + 5);
  s.cyl(0, 0, 0, 1.35, 1.3, 0.5, C.stone, { seg: 20 });
  s.lathe(0, 0.5, 0, [[1.16, 0], [1.16, 4.5], [0.95, 5.05], [0.34, 5.5], [0.34, 5.8], [0, 5.85]], C.cream, { seg: 22, shade: [0.72, 1.05] });
  s.cyl(0, 1.7, 0, 1.19, 1.19, 1.5, primary(), { seg: 22, open: true });
  for (const y of [0.9, 3.7, 4.85]) s.lathe(0, y, 0, [[1.16, 0], [1.24, 0.04], [1.24, 0.14], [1.16, 0.18]], metal(C.steelDark, 0.4), { seg: 22 });
  // It has been running over for years.
  for (let i = 0; i < (s.mid ? 8 : 4); i++) { const a = i * 0.8 + r() * 0.4, x = Math.sin(a), z = Math.cos(a), low = 1.2 + r() * 2.6; s.tube([[x * 0.35, 6.2, z * 0.35], [x * 0.96, 5.58, z * 0.96], [x * 1.22, 4.95, z * 1.22], [x * 1.22, low, z * 1.22]], [0.1, 0.12, 0.13, 0.15], primary(), { seg: 6 }); }
  s.ball(0, 6.32, 0, [0.42, 0.16, 0.42], primary(), { seg: 12 });
  if (s.mid) for (const x of [-0.2, 0.2]) s.box(x, 0.4, 1.3, 0.05, 4.6, 0.05, C.ink, { bevel: 0 });
  if (s.fine) for (let i = 0; i < 13; i++) s.box(0, 0.7 + i * 0.33, 1.3, 0.4, 0.035, 0.04, C.ink, { bevel: 0 });
  splats(s, v, s.mid ? 6 : 3, 0.8, 3.5, () => 1.2);
}

/** Left where it stood, with a tin still up in the air. The forks are at +z. */
export function forklift(s: Sculpt, v: number) {
  const body = v % 2 ? 0xe0852c : 0xd9b32e;
  s.box(0, 0.28, -0.75, 1.15, 0.72, 1.6, body, { bevel: 0.1, shade: [0.8, 1.05] });
  s.box(0, 0.95, -1.2, 1.1, 0.4, 0.65, darker(body, 0.12), { bevel: 0.1 });
  s.both(() => {
    for (const [z, r] of [[-1.15, 0.27], [-0.1, 0.33]] as const) s.at(0.6, r, z, () => s.cyl(0, -0.12, 0, r, r, 0.24, C.ink, { seg: 14 }), { rz: Math.PI / 2 });
    for (const z of [-1.35, -0.15]) s.box(0.5, 0.95, z, 0.07, 1.2, 0.07, C.ink, { bevel: 0.01 });
    s.box(0.3, 0.12, 0.25, 0.1, 2.1, 0.12, C.steelDark, { bevel: 0.01 });
    s.box(0.28, 1.02, 0.7, 0.12, 0.05, 0.9, C.steelDark, { bevel: 0.01 });
  });
  s.box(0, 2.12, -0.75, 1.12, 0.07, 1.3, C.ink, { bevel: 0.02 });
  s.box(0, 0.95, -0.72, 0.5, 0.12, 0.5, C.ink, { bevel: 0.03 });
  tin(s, 0, 1.08, 0.75, 0.42, 0.8, { paint: PAINTS[v % 5] });
  for (let i = 0; i < 3; i++) drip(s, -0.25 + i * 0.25, 1.85, 1.18 - Math.abs(i - 1) * 0.06, 0.3 + i * 0.16, 0.05, PAINTS[v % 5]);
  for (let i = 0; i < (s.mid ? 6 : 2); i++) { const k = i % 2 ? 1 : -1; splat(s, k * 0.585, 0.5 + (i % 3) * 0.18, -1.3 + i * 0.22, (k * Math.PI) / 2, 0.13, PAINTS[(i + v) % 5], v * 7 + i); }
}

/** Six metres of pipe that fell from somewhere, lying along x, with its paint still coming out. */
export function bigPipe(s: Sculpt, v: number) {
  const R = 1, L = 3.05;
  s.at(0, R + 0.04, 0, () => s.lathe(0, -L, 0, [[R - 0.1, 0], [R + 0.12, 0], [R + 0.12, 0.2], [R, 0.24], [R, L * 2 - 0.24], [R + 0.12, L * 2 - 0.2], [R + 0.12, L * 2], [R - 0.1, L * 2], [R - 0.1, 0]], metal(v % 2 ? 0x7f9aa0 : 0xa8765c, 0.3), { seg: 20 }), { rz: Math.PI / 2 });
  if (s.mid) for (const k of [-1, 1]) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; s.ball(k * (L - 0.24), R + 0.04 + Math.cos(a) * 1.07, Math.sin(a) * 1.07, 0.05, C.steelDark, { seg: 5 }); }
  s.box(1.3, 0, 0, 0.4, 0.22, 2, C.woodDark, { bevel: 0.03 });
  s.box(-1.3, 0, 0, 0.4, 0.22, 2, C.woodDark, { bevel: 0.03 });
  // What was in it.
  s.ball(L - 0.1, 0.32, 0, [0.7, 0.28, 0.72], primary(), { seg: 14, shade: [0.85, 1.05] });
  s.ball(L + 0.45, 0.02, 0.1, [0.85, 0.07, 0.85], primary(), { seg: 14 });
  s.ball(L + 0.5, 0.02, -0.7, [0.4, 0.05, 0.35], primary(), { seg: 9 });
  s.tube([[-0.4, R * 2 + 0.03, 0.1], [-0.4, R + 0.65, 0.86], [-0.42, R - 0.2, 1.02]], [0.16, 0.14, 0.13], primary(), { seg: 6, smooth: 6 });
  const r = rng(v * 3 + 2);
  for (let i = 0; i < (s.mid ? 7 : 3); i++) { const k = i % 2 ? 1 : -1; splat(s, -2.3 + r() * 4.4, 0.75 + r() * 0.6, k * 1.02, k > 0 ? 0 : Math.PI, 0.13 + r() * 0.14, PAINTS[(i + v) % 5], v * 9 + i); }
}

/** What is left of a wall along x: head high at one end, and good to crouch behind at the other. */
export function brickCorner(s: Sculpt, v: number) {
  const tops = [2.7, 2.3, 1.38, 1.28, 1.15], r = rng(v + 91);
  tops.forEach((h, i) => {
    const x = -1.6 + i * 0.8;
    s.box(x, 0, 0, 0.82, h - 0.12, 0.6, BRICK, { bevel: 0.02, shade: [0.72, 1.04] });
    s.box(x - 0.18, h - 0.14, 0, 0.44, 0.12 + r() * 0.12, 0.56, lighter(BRICK, 0.08), { bevel: 0.02 });
    // Bricks in other shades, for lack of a texture.
    if (s.mid) for (let k = 0; k < 4 + h * 2; k++) { const side = k % 2 ? 1 : -1; s.box(x - 0.28 + r() * 0.56, 0.12 + Math.floor((r() * (h - 0.5)) / 0.16) * 0.16, side * 0.3, 0.26, 0.12, 0.03, r() < 0.5 ? darker(BRICK, 0.16) : lighter(BRICK, 0.16), { bevel: 0 }); }
  });
  s.box(-1.72, 0, -0.55, 0.58, 1.5, 0.6, darker(BRICK, 0.06), { bevel: 0.02, shade: [0.72, 1.02] });
  if (s.mid) for (let i = 0; i < 5; i++) s.box(-1.2 + r() * 3.3, 0, (r() < 0.5 ? 1 : -1) * (0.42 + r() * 0.25), 0.28, 0.13, 0.15, lighter(BRICK, 0.1), { bevel: 0.02 });
  for (let i = 0; i < (s.mid ? 7 : 3); i++) { const k = i % 2 ? 1 : -1, x = -1.8 + r() * 3.4; splat(s, x, 0.35 + r() * (x < -0.8 ? 1.7 : 0.6), k * 0.32, k > 0 ? 0 : Math.PI, 0.14 + r() * 0.16, PAINTS[(i + v) % 5], v * 8 + i); }
}

/** Three drums with a fourth on top. */
export function drumStack(s: Sculpt, v: number) {
  const drum = (x: number, y: number, z: number, c: Paint) => {
    s.lathe(x, y, z, [[0, 0], [0.37, 0], [0.37, 0.28], [0.4, 0.31], [0.37, 0.34], [0.37, 0.6], [0.4, 0.63], [0.37, 0.66], [0.37, 0.93], [0.33, 0.93], [0.33, 0.9], [0, 0.9]], c, { seg: 14, shade: [0.76, 1.05] });
  };
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; drum(Math.sin(a) * 0.44, 0, Math.cos(a) * 0.44, i === v % 3 ? C.steel : i ? 0x55636f : 0x6f7f8a); }
  drum(0.02, 0.94, 0, primary());
  const r = rng(v + 3);
  for (let i = 0; i < (s.mid ? 5 : 2); i++) { const a = r() * 6.3; drip(s, Math.sin(a) * 0.38, 1.88, Math.cos(a) * 0.38, 0.25 + r() * 0.6, 0.055, PAINTS[(v + 2) % 5]); }
  s.cyl(0.02, 1.83, 0, 0.33, 0.33, 0.04, PAINTS[(v + 2) % 5], { seg: 12, bevel: 0 });
  splats(s, v, s.mid ? 5 : 2, 0.3, 0.8, () => 0.8);
}

/** Two layers of tins, chest high. */
export function tinPile(s: Sculpt, v: number) {
  for (let i = 0; i < 4; i++) for (const z of [-0.3, 0.3]) if (s.mid || z > 0) tin(s, -0.9 + i * 0.6, 0, z, 0.28, 0.62, { label: (i + v) % 3 ? C.cream : PAINTS[(i + v) % 5], seg: 12 });
  if (!s.mid) s.box(0, 0, -0.2, 2.2, 0.6, 0.7, C.steel);
  for (let i = 0; i < 3; i++) tin(s, -0.6 + i * 0.6, 0.63, (i % 2) * 0.12 - 0.06, 0.28, 0.62, { label: PAINTS[(i + v + 1) % 5], paint: PAINTS[(i + v + 1) % 5], seg: 12 });
  const r = rng(v + 8);
  for (let i = 0; i < 3; i++) drip(s, -0.6 + i * 0.6 + (r() - 0.5) * 0.2, 1.22, (i % 2) * 0.12 + 0.22, 0.2 + r() * 0.3, 0.045, PAINTS[(i + v + 1) % 5]);
}

/** The tins never got to the end of it. It runs along x. */
export function conveyor(s: Sculpt, v: number) {
  s.box(0, 0.78, 0, 5.5, 0.14, 0.86, C.ink, { bevel: 0.05 });
  s.both(() => { s.at(2.7, 0.8, 0, () => s.cyl(0, -0.45, 0, 0.16, 0.16, 0.9, C.steelDark, { seg: 12 }), { rx: Math.PI / 2 }); });
  for (const z of [-0.46, 0.46]) s.box(0, 0.62, z, 5.5, 0.24, 0.08, C.yellow, { bevel: 0.02 });
  for (const x of [-2.2, 0, 2.2]) for (const z of [-0.4, 0.4]) s.box(x, 0, z, 0.12, 0.7, 0.12, C.steelDark, { bevel: 0.01 });
  // Sheets below the belt, so that nobody can be seen behind it.
  for (const x of [-1.1, 1.1]) s.box(x, 0.08, 0, 2, 0.6, 0.08, metal(C.steelDark, 0.3), { bevel: 0.01 });
  for (let i = 0; i < 5; i++) if ((i + v) % 5 !== 3) tin(s, -2.1 + i * 1.02, 0.92, 0, 0.2, 0.36, { label: PAINTS[(i + v) % 5], seg: 10 });
  const r = rng(v + 6);
  for (let i = 0; i < (s.mid ? 6 : 3); i++) { const k = i % 2 ? 1 : -1; splat(s, -2.4 + r() * 4.8, 0.35 + r() * 0.35, k * 0.51, k > 0 ? 0 : Math.PI, 0.12 + r() * 0.1, PAINTS[(i + v) % 5], v * 6 + i); }
}

/** Dried paint on the ground. */
export function paintSplat(s: Sculpt, v: number) {
  const r = rng(v * 13 + 1), c = primary();
  s.ball(0, 0, 0, [0.42, 0.018, 0.36], c, { seg: 12 });
  for (let i = 0; i < (s.mid ? 8 : 4); i++) {
    const a = r() * 6.3, d = 0.38 + r() * 0.36, k = 0.07 + r() * 0.13;
    s.ball(Math.sin(a) * d, 0, Math.cos(a) * d, [k, 0.015, k * (0.7 + r() * 0.5)], c, { seg: 8 });
  }
}

/** Every colour that the dried paint comes in. */
export const DRIED = PAINTS.map((c) => darker(lighter(c, 0.05), 0.12));
