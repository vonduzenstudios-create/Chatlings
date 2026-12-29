import { C, darker, lighter, lit, metal, primary } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import { bus } from './vehicles';

/** Splatter Park, the paintball field: things to hide behind, the net round it, the gate, and a great deal of paint. */

const PAINTS = [0xe5383b, 0x2f7ff0, 0xffc914, 0x9a4be0, 0x22b573];

/** A splat on something upright. `turn` is the way it faces, 0 towards +z. */
function splat(s: Sculpt, x: number, y: number, z: number, turn: number, size: number, c: number, seed: number, lean = 0) {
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

const cloth = (shade = 1) => primary(shade);

/** Blown up like a bouncy castle: a fat standing roll. */
export function bunkerCan(s: Sculpt, v: number) {
  const seams: [number, number][] = [[0, 0], [0.6, 0]];
  for (let i = 0; i < 4; i++) { const y = i * 0.45; seams.push([0.67, y + 0.1], [0.71, y + 0.22], [0.67, y + 0.35], [0.61, y + 0.45]); }
  s.lathe(0, 0, 0, [...seams, [0.42, 1.92], [0, 1.94]], cloth(), { seg: 20, smooth: true, shade: [0.72, 1.06] });
  splats(s, v, s.mid ? 7 : 4, 0.35, 1.6, () => 0.69);
}

/** Three-sided and pointed, like a tent for one. */
export function bunkerWedge(s: Sculpt, v: number) {
  const R = 0.98, H = 1.95, corner = (i: number, y: number): V3 => { const a = (i / 3) * Math.PI * 2, d = R * (1 - (y / H) * 0.86); return [Math.sin(a) * d, y, Math.cos(a) * d]; };
  for (let i = 0; i < 3; i++) {
    s.tube([corner(i, 0.14), corner(i, H - 0.1)], [0.19, 0.12], cloth(0.86), { seg: 9 });
    s.tube([corner(i, 0.16), corner(i + 1, 0.16)], 0.19, cloth(0.8), { seg: 9 });
    // Between the rolls, tight cloth.
    s.sheet(corner(i, 0.1), corner(i + 1, 0.1), corner(i + 1, H - 0.1), corner(i, H - 0.1), cloth(), { shade: [0.75, 1.05] });
  }
  s.ball(0, H - 0.1, 0, 0.2, cloth(0.86), { seg: 10 });
  const r = rng(v * 7 + 1);
  for (let i = 0; i < (s.mid ? 6 : 3); i++) {
    const side = ((i % 3) + 0.5) * ((Math.PI * 2) / 3), y = 0.45 + r() * 0.8, d = R * 0.5 * (1 - (y / H) * 0.86) + 0.03;
    splat(s, Math.sin(side) * d + Math.cos(side) * (r() - 0.5) * 0.4, y, Math.cos(side) * d - Math.sin(side) * (r() - 0.5) * 0.4, side, 0.1 + r() * 0.1, PAINTS[(i + v) % 5], v * 9 + i, -0.22);
  }
}

/** Shoulder high and two metres wide. */
export function bunkerBrick(s: Sculpt, v: number) {
  s.box(0, 0, 0, 2.05, 1.28, 0.92, cloth(), { bevel: 0.2, shade: [0.72, 1.06] });
  if (s.mid) for (const x of [-0.5, 0, 0.5]) for (const k of [1, -1]) s.box(x, 0.12, k * 0.455, 0.05, 1.04, 0.03, cloth(0.78), { bevel: 0.01 });
  const r = rng(v * 5 + 2);
  for (let i = 0; i < (s.mid ? 7 : 4); i++) { const k = i % 2 ? 1 : -1; splat(s, (r() - 0.5) * 1.6, 0.3 + r() * 0.75, k * 0.465, k > 0 ? 0 : Math.PI, 0.1 + r() * 0.12, PAINTS[(i + v) % 5], v * 8 + i); }
}

/** A long roll to crawl along. */
export function bunkerSnake(s: Sculpt, v: number) {
  for (let i = 0; i < 5; i++) s.ball(-1.8 + i * 0.9, 0.5, 0, [0.52, 0.52, 0.5], cloth(i % 2 ? 0.88 : 1), { seg: 16, shade: [0.7, 1.06] });
  s.tube([[-1.8, 0.48, 0], [1.8, 0.48, 0]], 0.44, cloth(0.94), { seg: 14 });
  const r = rng(v * 3 + 9);
  for (let i = 0; i < (s.mid ? 7 : 4); i++) { const k = i % 2 ? 1 : -1; splat(s, -1.8 + Math.floor(r() * 5) * 0.9 + (r() - 0.5) * 0.2, 0.5 + r() * 0.2, k * 0.49, k > 0 ? 0 : Math.PI, 0.1 + r() * 0.09, PAINTS[(i + v) % 5], v * 6 + i, -0.2); }
}

/** Four metres of the net that keeps the paint inside. */
export function splatNet(s: Sculpt, v: number) {
  const H = 3.4;
  s.cyl(-2, 0, 0, 0.09, 0.07, H + 0.15, C.woodDark, { seg: 8 });
  s.ball(-2, H + 0.18, 0, 0.11, PAINTS[v % 5], { seg: 8 });
  for (const y of [0.12, H]) s.tube([[-2, y, 0], [2, y, 0]], 0.022, C.ink, { seg: 4 });
  if (!s.mid) return;
  const n = s.fine ? 10 : 6;
  for (let i = 1; i < n; i++) s.box(-2 + (i / n) * 4, 0.12, 0, 0.014, H - 0.12, 0.014, C.ink, { bevel: 0 });
  for (let i = 1; i < n * 0.85; i++) s.box(0, 0.12 + (i / (n * 0.85)) * (H - 0.12), 0, 4, 0.014, 0.014, C.ink, { bevel: 0 });
}

/** The way in: two posts like paint tubes that have been squeezed, and a board with a splat of every colour. It faces +z. */
export function splatGate(s: Sculpt) {
  const X = 4.6, top = 4.3;
  s.both((k) => {
    s.cyl(X, 0, 0, 0.42, 0.42, 0.5, C.ink, { seg: 16, bevel: 0.05 });
    s.lathe(X, 0.5, 0, [[0.3, 0], [0.3, 2.9], [0.36, 3.1], [0.36, 3.4], [0, 3.42]], C.white, { seg: 16 });
    s.cyl(X, 1.1, 0, 0.32, 0.32, 1.5, PAINTS[k > 0 ? 0 : 1], { seg: 16, bevel: 0 });
    // What came out on top.
    s.ball(X, 4.15, 0, [0.5, 0.36, 0.45], { c: PAINTS[k > 0 ? 0 : 1], shine: 0.4 }, { seg: 14 });
    s.ball(X + 0.05, 4.5, 0, [0.3, 0.26, 0.28], { c: PAINTS[k > 0 ? 0 : 1], shine: 0.4 }, { seg: 12 });
    s.at(X, 0.6, 0, () => s.ball(0, 3.1, 0.3, 0.09, lit(0xfff3cf), { seg: 8 }));
  });
  s.box(0, top - 0.6, 0, X * 2 - 0.6, 0.2, 0.22, C.woodDark, { bevel: 0.04 });
  s.at(0, top + 0.35, 0, () => {
    s.box(0, -0.75, 0, 5.6, 1.5, 0.16, C.cream, { bevel: 0.05 });
    for (const face of [0, Math.PI]) s.at(0, 0, 0, () => {
      for (let i = 0; i < 5; i++) splat(s, (i - 2) * 1.02, (i % 2) * 0.16 - 0.06, 0.09, 0, 0.36, PAINTS[i], i + 20);
    }, { ry: face });
  }, { rz: 0.03 });
  if (s.mid) s.both(() => s.moving(Motion.flag, [X, 4.9, 0], () => { s.cyl(X, 4.6, 0, 0.03, 0.02, 1.4, C.woodDark, { seg: 6 }); s.slab(X, 5.7, 0, [[0, -0.25], [0, 0.25], [0.95, 0]], 0.02, PAINTS[2], { bevel: 0.004 }); }));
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
/** Inflatables are plain, so that the shirts stand out against them. */
export const INFLATED = [0x42566b, 0x5f7488, 0xe9e2cf, 0x37424d, 0xc8b28b];
